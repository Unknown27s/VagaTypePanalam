/**
 * VangaTypePanalam — Session Tracker
 *
 * State machine that manages an active typing session.
 * Coordinates between KeyProfiler, StatsCalculator, and IndexedDB.
 *
 * In 'practice' mode: endless — silently chains new text segments
 * instead of transitioning to 'finished'.
 */

import { KeyProfiler } from './keyProfiler';
import { calculateWPM, calculateRawWPM, calculateAccuracy, calculateKogasa, calculateBurstWPM } from './statsCalculator';
import { generateAdaptiveText, generateLessonText } from './textGenerator';
import { saveSession, generateSessionId } from '@/db/sessions';
import { getKeyStatsByLanguage } from '@/db/keyStats';
import type { Language, Session, SessionMode, KeystrokeRecord } from '@/db/schema';
import {
  IDLE_TIMEOUT_MS,
  MIN_SESSION_CHARS,
  PRACTICE_SEGMENT_LENGTH,
  DERIVED_STATS_TTL_MS,
} from './constants';
import { requestCloudSync } from '@/lib/sync';
import { readBookPosition, saveBookPosition } from '@/lib/bookPosition';

export type SessionState = 'idle' | 'ready' | 'typing' | 'finished';

export interface SessionSnapshot {
  state: SessionState;
  text: string;
  cursorPosition: number;
  correctChars: number;
  errorChars: number;
  totalKeystrokes: number;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  elapsedMs: number;
  isComplete: boolean;
  // Endless practice extras
  segmentsCompleted: number;
  totalWordsTyped: number;
  // Calibration status for the current target key
  isCalibrated: boolean;
  samplesCollected: number;
  // Loose mode / Correction status
  errorIndices: number[];
  typedChars: Record<number, string>;
  // Word-based tracking
  words: string[];
  activeWordIndex: number;
  currentWordInput: string;
  wordInputHistory: string[];
  wordCorrectness: Record<number, boolean>;
  // Analytics
  burstHistory: number[];
  consistency: number;
  slowestDigraphs: { char: string; latency: number }[];
}

export class SessionTracker {
  // Session identity
  private sessionId: string = '';
  private language: Language;
  private mode: SessionMode;
  private level: number;

  // State
  private _state: SessionState = 'idle';
  private text: string = '';
  private cursorPosition: number = 0;
  private correctChars: number = 0;
  private errorChars: number = 0;
  private totalKeystrokes: number = 0;
  private keystrokeLog: KeystrokeRecord[] = [];
  private errorIndices: Set<number> = new Set();

  // Word-based tracking
  private words: string[] = [];
  private activeWordIndex: number = 0;
  private currentWordInput: string = '';
  private wordInputHistory: string[] = [];
  private wordCorrectness: Record<number, boolean> = {};
  private wordStartOffset: number = 0;
  private typedChars: Map<number, string> = new Map();

  // Endless practice tracking
  private segmentsCompleted: number = 0;
  private totalWordsTyped: number = 0;
  private segmentStartCorrectChars: number = 0;
  private segmentStartTime: number = 0;

  // Analytics
  private wordStartTime: number = 0;
  private burstHistory: number[] = []; // Per-word WPMs
  private allLatencies: number[] = []; // All inter-character latencies for Kogasa

  // Target keys (for lesson mode)
  private targetKeys: string[] = [];
  private customText: string | undefined;
  private weeklyBookWords: string[] | undefined;
  private bookPositionIndex: number = 0; // Tracks current position in the book for sequential reading
  private advancingSegment = false;
  private segmentVersion = 0;
  private destroyed = false;

  // Timing
  private startTime: number = 0;
  private lastKeystrokeTime: number = 0;

  // Components
  private keyProfiler: KeyProfiler;

  // Time-gated cache for O(n) derived stats (avoid recomputing per keystroke)
  private derivedStatsCache: {
    at: number;
    consistency: number;
    slowestDigraphs: { char: string; latency: number }[];
  } | null = null;

  // Callbacks
  private onStateChange?: (snapshot: SessionSnapshot) => void;
  private onComplete?: (session: Session) => void;
  private onSegmentComplete?: (segmentNumber: number) => void;

  private bookId?: string;

  constructor(language: Language, mode: SessionMode = 'practice', level: number = 1, bookId?: string) {
    this.language = language;
    this.mode = mode;
    this.level = level;
    this.bookId = bookId;
    this.keyProfiler = new KeyProfiler(language);
  }

  /**
   * Set callbacks.
   */
  setCallbacks(callbacks: {
    onStateChange?: (snapshot: SessionSnapshot) => void;
    onComplete?: (session: Session) => void;
    onSegmentComplete?: (segmentNumber: number) => void;
  }): void {
    this.onStateChange = callbacks.onStateChange;
    this.onComplete = callbacks.onComplete;
    this.onSegmentComplete = callbacks.onSegmentComplete;
  }

  /**
   * Initialize a new session with generated text.
   */
  async init(targetKeys?: string[], customText?: string, weeklyBookWords?: string[], bookId?: string): Promise<string> {
    // Load existing key stats
    const stats = await getKeyStatsByLanguage(this.language);
    this.keyProfiler.loadFromStats(stats);

    this.targetKeys = targetKeys ?? [];
    this.customText = customText?.trim().replace(/\s+/g, ' ');
    this.weeklyBookWords = weeklyBookWords;

    if (weeklyBookWords?.length && bookId) {
      const position = await readBookPosition(bookId);
      this.bookPositionIndex = Number.isSafeInteger(position) && position >= 0 && position < weeklyBookWords.length
        ? position : 0;
    }

    // Generate or use provided text
    this.text = await this.generateNextText();
    this.words = this.text.split(' ');

    // Reset state
    this.sessionId = generateSessionId();
    this.resetSessionState();
    this._state = 'ready';

    this.emitSnapshot();
    return this.text;
  }

  /**
   * Generate the next chunk of text.
   */
  private async generateNextText(length: number = PRACTICE_SEGMENT_LENGTH): Promise<string> {
    if (this.weeklyBookWords && this.weeklyBookWords.length > 0) {
      const selected: string[] = [];
      let currentLength = 0;

      // Sequential reading from book position
      while (currentLength < length && this.bookPositionIndex < this.weeklyBookWords.length) {
        const word = this.weeklyBookWords[this.bookPositionIndex];
        if (word) {
          selected.push(word);
          currentLength += word.length + 1;
          this.bookPositionIndex++;
        }
      }

      // If reached end of book, wrap around to beginning
      if (this.bookPositionIndex >= this.weeklyBookWords.length) {
        this.bookPositionIndex = 0;
      }

      return selected.join(' ');
    }
    if (this.customText) {
      return this.customText;
    }
    if (this.targetKeys.length > 0) {
      return generateLessonText(this.language, this.targetKeys);
    }

    // Try lazy-loaded word cache first, fall back to static
    try {
      const { generateAdaptiveTextAsync } = await import('./textGeneratorAsync');
      const stats = this.keyProfiler.getAllStats();
      const unlockedKeys = this.getDefaultUnlockedKeys();
      return await generateAdaptiveTextAsync(this.language, stats, unlockedKeys, length);
    } catch {
      const stats = this.keyProfiler.getAllStats();
      const unlockedKeys = this.getDefaultUnlockedKeys();
      return generateAdaptiveText(this.language, stats, unlockedKeys, length);
    }
  }

  /**
   * Process a regular character keystroke (not space, not backspace).
   * Returns true if the character was correct, false otherwise.
   */
  processKeystroke(typedChar: string): boolean {
    if (!this.canType(typedChar)) return false;

    // Start timer on first keystroke
    if (this._state === 'ready') {
      this._state = 'typing';
      this.startTime = performance.now();
      this.lastKeystrokeTime = this.startTime;
      this.wordStartTime = this.startTime; // First word starts now
      this.segmentStartTime = this.startTime;
      this.segmentStartCorrectChars = 0;
    }

    const now = performance.now();
    const latency = now - this.lastKeystrokeTime;
    if (latency < IDLE_TIMEOUT_MS) {
      this.allLatencies.push(latency);
    }
    this.lastKeystrokeTime = now;

    // Handle space — completes the current word and advances
    if (typedChar === ' ') {
      return this.processSpace(now, latency);
    }

    const currentWord = this.words[this.activeWordIndex] ?? '';
    const charIndex = this.currentWordInput.length;
    const expectedChar = currentWord[charIndex];
    // If typing beyond the word length, it's always an error (extra char)
    const isExtra = charIndex >= currentWord.length;
    const correct = !isExtra && typedChar === expectedChar;

    this.totalKeystrokes++;
    this.currentWordInput += typedChar;

    // Record in key profiler (skip idle latencies)
    const effectiveLatency = latency > IDLE_TIMEOUT_MS ? 0 : latency;
    if (effectiveLatency > 0 && expectedChar) {
      this.keyProfiler.recordKeystroke(expectedChar, correct, effectiveLatency);
    }

    // Record in keystroke log
    this.keystrokeLog.push({
      char: expectedChar ?? typedChar,
      correct,
      latencyMs: Math.round(effectiveLatency),
    });

    // Track character-level correctness
    this.typedChars.set(this.cursorPosition, typedChar);
    if (correct) {
      if (!this.errorIndices.has(this.cursorPosition)) {
        this.correctChars++;
      }
    } else {
      if (!this.errorIndices.has(this.cursorPosition)) {
        this.errorChars++;
        this.errorIndices.add(this.cursorPosition);
      }
    }

    this.cursorPosition++;

    this.emitSnapshot();
    return correct;
  }

  /**
   * Process space key — completes the current word and advances to the next.
   */
  private processSpace(now: number, latency: number): boolean {
    const currentWord = this.words[this.activeWordIndex] ?? '';

    // Don't allow space if nothing typed yet for this word
    if (this.currentWordInput.length === 0) {
      return false;
    }

    this.totalKeystrokes++;
    this.correctChars++; // Count space as a correct character for accurate accuracy calculation

    // Record space in key profiler
    const effectiveLatency = latency > IDLE_TIMEOUT_MS ? 0 : latency;
    if (effectiveLatency > 0) {
      this.keyProfiler.recordKeystroke(' ', true, effectiveLatency);
    }

    // Determine if the word was typed correctly
    const wordCorrect = this.currentWordInput === currentWord;
    this.wordCorrectness = { ...this.wordCorrectness, [this.activeWordIndex]: wordCorrect };

    // Calculate Burst WPM for this word
    const wordEndTime = now;
    const durationMs = wordEndTime - this.wordStartTime;
    const burstWpm = calculateBurstWPM(this.currentWordInput.length + 1, durationMs); // +1 for the space
    this.burstHistory.push(burstWpm);

    // Push completed word input to history
    this.wordInputHistory.push(this.currentWordInput);
    this.totalWordsTyped++;
    this.currentWordInput = '';
    this.activeWordIndex++;

    this.wordStartOffset += currentWord.length + 1;
    this.cursorPosition = this.wordStartOffset;
    this.wordStartTime = now;

    // Check if all words are completed
    if (this.activeWordIndex >= this.words.length) {
      void this.finishSegment().catch((error) => {
        this.advancingSegment = false;
        if (this._state !== 'finished' && !this.destroyed) this.reset();
        console.error('Could not open the next practice passage:', error);
      });
      return wordCorrect;
    }

    this.emitSnapshot();
    return wordCorrect;
  }

  canType(key: string): boolean {
    return (this._state === 'ready' || this._state === 'typing')
      && !this.advancingSegment && !this.destroyed
      && (key !== ' ' || this.currentWordInput.length > 0);
  }

  getExpectedKey(): string | null {
    const word = this.words[this.activeWordIndex];
    if (!word) return null;
    return word[this.currentWordInput.length] ?? ' ';
  }

  isCurrentWordComplete(): boolean {
    return this.currentWordInput === this.words[this.activeWordIndex];
  }

  /**
   * Move the cursor back by one position within the current word.
   * Does NOT cross word boundaries (Monkeytype behavior).
   */
  backspace(): void {
    if (this._state === 'finished' || this.advancingSegment) return;
    // Don't backspace past the start of the current word
    if (this.currentWordInput.length === 0) return;

    // Remove the last character from current word input
    this.currentWordInput = this.currentWordInput.slice(0, -1);
    this.cursorPosition = this.wordStartOffset + this.currentWordInput.length;

    // Adjust correct/error counts for the position we're removing
    const wasError = this.errorIndices.has(this.cursorPosition);
    if (wasError) {
      this.errorChars = Math.max(0, this.errorChars - 1);
      this.errorIndices.delete(this.cursorPosition);
    } else {
      this.correctChars = Math.max(0, this.correctChars - 1);
    }

    this.typedChars.delete(this.cursorPosition);
    this.emitSnapshot();
  }

  /**
   * Delete the entire current word input (Ctrl+Backspace).
   */
  backspaceWord(): void {
    if (this._state === 'finished' || this.advancingSegment) return;
    if (this.currentWordInput.length === 0) return;

    // Remove all characters of the current word input
    const charsToRemove = this.currentWordInput.length;
    for (let i = 0; i < charsToRemove; i++) {
      const pos = this.cursorPosition - 1 - i;
      const wasError = this.errorIndices.has(pos);
      if (wasError) {
        this.errorChars = Math.max(0, this.errorChars - 1);
        this.errorIndices.delete(pos);
      } else {
        this.correctChars = Math.max(0, this.correctChars - 1);
      }
      this.typedChars.delete(pos);
    }

    this.currentWordInput = '';
    this.cursorPosition = this.wordStartOffset;
    this.emitSnapshot();
  }

  /**
   * Get current snapshot of the session state.
   */
  getSnapshot(): SessionSnapshot {
    const elapsedMs =
      this._state === 'typing' || this._state === 'finished'
        ? this.startTime > 0
          ? performance.now() - this.startTime
          : 0
        : 0;

    // Determine the current expected character for calibration info
    const currentWord = this.words[this.activeWordIndex] ?? '';
    const charIdx = this.currentWordInput.length;
    const currentExpectedChar = charIdx < currentWord.length ? currentWord[charIdx] : null;

    const derived = this.getDerivedStats();

    const snapshot = {
      state: this._state,
      text: this.text,
      cursorPosition: this.cursorPosition,
      correctChars: this.correctChars,
      errorChars: this.errorChars,
      totalKeystrokes: this.totalKeystrokes,
      wpm: calculateWPM(this.correctChars, elapsedMs),
      rawWpm: calculateRawWPM(this.totalKeystrokes, elapsedMs),
      accuracy: calculateAccuracy(this.correctChars, this.totalKeystrokes),
      elapsedMs,
      isComplete: this._state === 'finished',
      segmentsCompleted: this.segmentsCompleted,
      totalWordsTyped: this.totalWordsTyped,
      isCalibrated: currentExpectedChar
        ? this.keyProfiler.isCalibrated(currentExpectedChar)
        : true,
      samplesCollected: currentExpectedChar
        ? this.keyProfiler.getSamples(currentExpectedChar)
        : 0,
      // Word-based tracking
      words: this.words,
      activeWordIndex: this.activeWordIndex,
      currentWordInput: this.currentWordInput,
      // No-copy views — consumers only read/slice these arrays.
      wordInputHistory: this.wordInputHistory,
      wordCorrectness: this.wordCorrectness,
      burstHistory: this.burstHistory,
      consistency: derived.consistency,
      slowestDigraphs: derived.slowestDigraphs,
    } as SessionSnapshot;

    // typedChars/errorIndices are not consumed by any UI today; materialize
    // them lazily so per-keystroke snapshots skip the O(n) copy.
    Object.defineProperty(snapshot, 'typedChars', {
      enumerable: true,
      configurable: true,
      get: () => Object.fromEntries(this.typedChars),
    });
    Object.defineProperty(snapshot, 'errorIndices', {
      enumerable: true,
      configurable: true,
      get: () => Array.from(this.errorIndices),
    });

    return snapshot;
  }

  /**
   * O(n) statistics (consistency, slowest digraphs) are cached behind a short
   * TTL so they aren't recomputed from scratch on every keystroke.
   */
  private getDerivedStats(): {
    consistency: number;
    slowestDigraphs: { char: string; latency: number }[];
  } {
    const now = performance.now();
    const cached = this.derivedStatsCache;
    if (cached && now - cached.at < DERIVED_STATS_TTL_MS) {
      return cached;
    }

    const derived = {
      at: now,
      consistency: calculateKogasa(this.allLatencies),
      slowestDigraphs: this.keyProfiler.getSlowestDigraphs(3).map(s => ({
        char: s.char,
        latency: Math.round(s.avgLatencyMs),
      })),
    };
    this.derivedStatsCache = derived;
    return derived;
  }

  /**
   * Get the current state.
   */
  get state(): SessionState {
    return this._state;
  }

  /**
   * Get the current text.
   */
  getText(): string {
    return this.text;
  }

  /**
   * Get current WPM (calculated on demand — no timers).
   */
  getCurrentWPM(): number {
    if (this._state !== 'typing') return 0;
    const elapsed = performance.now() - this.startTime;
    return calculateWPM(this.correctChars, elapsed);
  }

  /**
   * Reset the session (for retrying same text).
   */
  reset(): void {
    this.segmentVersion++;
    this.advancingSegment = false;
    this.resetSessionState();
    this._state = 'ready';
    this.emitSnapshot();
  }

  /**
   * Internal common reset for state variables.
   */
  private resetSessionState(): void {
    this.resetPassage();
    this.correctChars = 0;
    this.errorChars = 0;
    this.totalKeystrokes = 0;
    this.keystrokeLog = [];
    this.startTime = 0;
    this.lastKeystrokeTime = 0;
    this.wordStartTime = 0;
    this.burstHistory = [];
    this.allLatencies = [];
    this.derivedStatsCache = null;
    this.keyProfiler.resetDigraphState();
    this.segmentsCompleted = 0;
    this.totalWordsTyped = 0;
  }

  private resetPassage(): void {
    this.cursorPosition = 0;
    this.wordStartOffset = 0;
    this.errorIndices = new Set();
    this.typedChars = new Map();
    this.activeWordIndex = 0;
    this.currentWordInput = '';
    this.wordInputHistory = [];
    this.wordCorrectness = {};
  }

  /**
   * Clean up resources.
   */
  async destroy(): Promise<void> {
    this.destroyed = true;
    this.segmentVersion++;
    try {
      await this.keyProfiler.flush();
    } finally {
      this.keyProfiler.destroy();
    }
  }

  /**
   * Get the key profiler for stat queries.
   */
  getKeyProfiler(): KeyProfiler {
    return this.keyProfiler;
  }

  // ── Private Methods ──

  /**
   * Called when cursor reaches end of current text.
   * In practice mode: extend seamlessly.
   * In lesson/test mode: finish the session.
   */
  private async finishSegment(): Promise<void> {
    this.advancingSegment = true;
    if (this.mode === 'practice') {
      this.segmentsCompleted++;
      this.onSegmentComplete?.(this.segmentsCompleted);
      this.saveSegmentAsync();

      if (this.weeklyBookWords?.length && this.bookId) {
        saveBookPosition(this.bookId, this.bookPositionIndex);
      }

      await this.continueToNextSegment();
    } else if (this.mode === 'test') {
      await this.continueToNextSegment();
    } else {
      await this.finish();
    }
  }

  /**
   * Preserve cumulative session state, generate fresh text, and continue.
   * Shared by practice and test modes.
   */
  private async continueToNextSegment(): Promise<void> {
    const version = this.segmentVersion;
    const text = await this.generateNextText();
    if (version !== this.segmentVersion) return;
    this.text = text;
    this.words = this.text.split(' ');

    this.sessionId = generateSessionId();
    this.resetPassage();
    this.keyProfiler.resetDigraphState();
    this.segmentStartCorrectChars = this.correctChars;
    const now = performance.now();
    this.segmentStartTime = now;
    this.wordStartTime = now;
    this.lastKeystrokeTime = now;
    this.advancingSegment = false;
    this.emitSnapshot();
  }

  /**
   * Force the session to finish immediately (e.g. timeout in test mode).
   */
  public async forceFinish(): Promise<void> {
    if (this._state === 'typing') {
      await this.finish();
    }
  }

  private async finish(): Promise<void> {
    this.segmentVersion++;
    this._state = 'finished';
    this.derivedStatsCache = null; // final snapshot must be exact
    const endTime = performance.now();
    const durationMs = endTime - this.startTime;

    // Flush key stats to IDB
    try {
      await this.keyProfiler.flush();
    } catch (error) {
      console.error('Could not save per-key stats:', error);
    }

    // Build session record
    const session: Session = {
      id: this.sessionId,
      language: this.language,
      mode: this.mode,
      startedAt: Date.now() - Math.round(durationMs),
      endedAt: Date.now(),
      durationMs: Math.round(durationMs),
      wpm: calculateWPM(this.correctChars, durationMs),
      rawWpm: calculateRawWPM(this.totalKeystrokes, durationMs),
      accuracy: calculateAccuracy(this.correctChars, this.totalKeystrokes),
      totalChars: this.text.length,
      correctChars: this.correctChars,
      errorChars: this.errorChars,
      text: this.text,
      keystrokeLog: this.keystrokeLog,
      synced: false,
      level: this.level,
    };

    // Only save if meaningful session
    if (this.totalKeystrokes >= MIN_SESSION_CHARS) {
      try {
        await saveSession(session);
        requestCloudSync();
      } catch (error) {
        console.error('Could not save the typing session:', error);
      }
    }

    this.onComplete?.(session);
    this.emitSnapshot();
  }

  /**
   * Fire-and-forget segment save for endless practice mode.
   */
  private saveSegmentAsync(): void {
    const elapsed = performance.now() - this.segmentStartTime;
    const segmentCorrect = this.correctChars - this.segmentStartCorrectChars;
    if (segmentCorrect < MIN_SESSION_CHARS) return;

    const session: Session = {
      id: generateSessionId(),
      language: this.language,
      mode: this.mode,
      startedAt: Date.now() - Math.round(elapsed),
      endedAt: Date.now(),
      durationMs: Math.round(elapsed),
      wpm: calculateWPM(segmentCorrect, elapsed),
      rawWpm: calculateRawWPM(this.totalKeystrokes, performance.now() - this.startTime),
      accuracy: calculateAccuracy(this.correctChars, this.totalKeystrokes),
      totalChars: segmentCorrect,
      correctChars: segmentCorrect,
      errorChars: this.errorChars,
      text: this.text.slice(Math.max(0, this.cursorPosition - segmentCorrect), this.cursorPosition),
      keystrokeLog: [],
      synced: false,
      level: this.level,
    };

    const flush = this.keyProfiler.flush().catch((error) => console.error('Could not save per-key stats:', error));
    void flush.then(() => saveSession(session)).then(() => {
      requestCloudSync();
    }).catch((error) => console.error('Could not save the practice segment:', error));
  }

  private emitSnapshot(): void {
    if (!this.destroyed) this.onStateChange?.(this.getSnapshot());
  }

  private getDefaultUnlockedKeys(): string[] {
    if (this.language === 'en' || this.language === 'tanglish') {
      return 'abcdefghijklmnopqrstuvwxyz'.split('');
    }
    return ['அ', 'ஆ', 'இ', 'ஈ', 'உ', 'ஊ', 'எ', 'ஏ', 'ஐ', 'ஒ', 'ஓ', 'ஔ',
      'க', 'ச', 'ட', 'த', 'ப', 'ற', 'ன', 'ம', 'ங', 'ஞ', 'ண', 'ந',
      'ய', 'ர', 'ல', 'வ', 'ழ', 'ள'];
  }
}
