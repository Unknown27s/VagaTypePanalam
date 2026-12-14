'use client';

/**
 * VangaTypePanalam — TypingArea Component
 *
 * Core typing interface with Keybr-style metrics panel:
 * - Structured metrics block (Speed, Accuracy, Score)
 * - All keys row with per-key badges
 * - Current key indicator
 * - Accuracy streak display
 * - Daily goal progress bar
 */

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { MousePointerClick, RotateCcw } from 'lucide-react';
import { SessionTracker } from '@/engine/sessionTracker';
import type { SessionSnapshot } from '@/engine/sessionTracker';
import type { Language, Session } from '@/db/schema';
import { useTypingStore } from '@/store/typingStore';
import { useUIStore } from '@/store/uiStore';
import { formatAccuracy, formatDuration } from '@/engine/statsCalculator';
import { CARET_SPEED_SLOW, CARET_SPEED_MEDIUM, CARET_SPEED_FAST } from '@/engine/constants';
import { soundEngine } from '@/engine/soundEngine';
import { translateToTamil } from '@/data/keyboards/tamilInputMap';
import { translateToOW } from '@/data/keyboards/owTamilInputMap';
import { resolveBookInput } from '@/lib/practiceBook';
import { getPracticeSummary } from '@/db/sessions';
import '@/styles/typing.css';

interface TypingAreaProps {
  language: Language;
  targetKeys?: string[];
  customText?: string;
  weeklyBookWords?: string[];
  bookId?: string;
  onComplete?: (session: Session) => void;
  onStart?: () => void;
  onRestart?: () => void;
  allowRestart?: boolean;
  mode?: 'practice' | 'test' | 'lesson';
  autoFocus?: boolean;
  forceComplete?: boolean;
  nextLessonId?: string;
  targetWpm?: number;
  targetAccuracy?: number;
}

const PassageWord = memo(function PassageWord({ word, typed = '', active = false, error = false, activeRef }: {
  word: string;
  typed?: string;
  active?: boolean;
  error?: boolean;
  activeRef?: React.Ref<HTMLDivElement>;
}) {
  const letters = [];
  for (let index = 0; index < Math.max(word.length, typed.length); index++) {
    const character = word[index];
    let status = 'upcoming';
    if (index >= word.length) status = 'extra';
    else if (index < typed.length) status = typed[index] === character ? 'correct' : 'error';
    else if (active && index === typed.length) status = 'current';

    letters.push(<span key={index} className={`letter ${status}`}>{character ?? typed[index]}</span>);
  }
  return <div ref={activeRef} className={`word${active ? ' word-active' : ''}${error ? ' word-error' : ''}`}>{letters}</div>;
});

const emptySnapshot: SessionSnapshot = useTypingStore.getState().snapshot;

export default function TypingArea({
  language,
  targetKeys,
  customText,
  weeklyBookWords,
  bookId,
  onComplete,
  onStart,
  onRestart,
  allowRestart = true,
  mode = 'practice',
  autoFocus = false,
  forceComplete = false,
  nextLessonId,
  targetWpm,
  targetAccuracy,
}: TypingAreaProps) {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState(emptySnapshot);
  const [attempt, setAttempt] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);

  const [isFocused, setIsFocused] = useState(false);
  const [liveWpm, setLiveWpm] = useState(0);
  const [isIdle, setIsIdle] = useState(true);
  const [idleStats, setIdleStats] = useState<Awaited<ReturnType<typeof getPracticeSummary>> | null>(null);
  const [segmentFlash, setSegmentFlash] = useState(false);

  const isComposingRef = useRef(false);
  const compositionEcho = useRef<string | null>(null);

  const trackerRef = useRef<SessionTracker | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const activeWordRef = useRef<HTMLDivElement>(null);
  const caretRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const idleTimerRef = useRef<NodeJS.Timeout | null>(null);
  const segmentFlashTimerRef = useRef<NodeJS.Timeout | null>(null);
  // Cached letter positions for the active word, so most keystrokes only
  // write the caret transform instead of forcing a fresh layout read.
  const caretCacheRef = useRef<{
    word: HTMLDivElement;
    width: number;
    height: number;
    letters: { x: number; y: number; width: number }[];
  } | null>(null);
  const soundEnabled = useUIStore((s) => s.soundEnabled);
  const errorMode = useUIStore((s) => s.errorMode);
  const caretSpeed = useUIStore((s) => s.caretSpeed);
  const caretStyle = useUIStore((s) => s.caretStyle);
  const keyboardLayout = useUIStore((s) => s.keyboardLayout);

  // Pick the right Tamil translation function based on layout selection
  const translateKey = useCallback(
    (physicalKey: string): string | null => {
      if (language !== 'ta') return physicalKey;
      return keyboardLayout === 'phonetic'
        ? translateToOW(physicalKey)
        : translateToTamil(physicalKey);
    },
    [language, keyboardLayout]
  );

  const callbacks = useRef({ onComplete, onStart });
  useEffect(() => {
    callbacks.current = { onComplete, onStart };
  }, [onComplete, onStart]);

  useEffect(() => {
    let cancelled = false;
    let lastPublishedAt = -Infinity;
    let lastState: SessionSnapshot['state'] = 'idle';
    let lastSegment = -1;
    setLoadFailed(false);
    setSnapshot(emptySnapshot);
    const { updateSnapshot, setExpectedKey } = useTypingStore.getState();
    updateSnapshot(emptySnapshot);
    setExpectedKey(null);
    const tracker = new SessionTracker(language, mode, undefined, bookId);
    tracker.setCallbacks({
      onStateChange: (snap) => {
        if (cancelled) return;
        setSnapshot(snap);
        setExpectedKey(snap.isComplete ? null : tracker.getExpectedKey());
        const now = performance.now();
        if (mode !== 'practice' || snap.state !== lastState
          || snap.segmentsCompleted !== lastSegment || now - lastPublishedAt >= 250) {
          updateSnapshot(snap);
          lastPublishedAt = now;
          lastState = snap.state;
          lastSegment = snap.segmentsCompleted;
        }
      },
      onComplete: (session) => {
        if (!cancelled) callbacks.current.onComplete?.(session);
      },
      onSegmentComplete: () => {
        // Flash a brief green indicator
        setSegmentFlash(true);
        if (segmentFlashTimerRef.current) clearTimeout(segmentFlashTimerRef.current);
        segmentFlashTimerRef.current = setTimeout(() => setSegmentFlash(false), 600);
      },
    });
    void tracker.init(targetKeys, customText, weeklyBookWords, bookId).then(() => {
      if (!cancelled) trackerRef.current = tracker;
    }).catch((error) => {
      if (cancelled) return;
      console.error('Could not start typing practice:', error);
      setLoadFailed(true);
    });
    return () => {
      cancelled = true;
      trackerRef.current = null;
      void tracker.destroy().catch((error) => console.error('Could not save per-key stats:', error));
      if (segmentFlashTimerRef.current) clearTimeout(segmentFlashTimerRef.current);
    };
  }, [language, targetKeys, customText, weeklyBookWords, bookId, mode, attempt]);

  const ready = snapshot.state === 'idle' || snapshot.state === 'ready';
  useEffect(() => {
    if (mode !== 'practice') return;
    let cancelled = false;
    const refresh = () => {
      void getPracticeSummary().then((summary) => {
        if (!cancelled) setIdleStats(summary);
      }).catch(() => {});
    };
    if (ready) {
      refresh();
      window.addEventListener('typing-progress-updated', refresh);
    }
    return () => {
      cancelled = true;
      window.removeEventListener('typing-progress-updated', refresh);
    };
  }, [mode, ready]);

  // Handle forcing finish from parent (used for timers)
  useEffect(() => {
    if (forceComplete && trackerRef.current?.state === 'typing') {
      trackerRef.current.forceFinish();
    }
  }, [forceComplete]);

  // Live WPM update loop
  useEffect(() => {
    if (snapshot.state !== 'typing' || mode === 'test') {
      setLiveWpm(0);
      return;
    }
    const timer = setInterval(() => setLiveWpm(trackerRef.current?.getCurrentWPM() ?? 0), 250);
    return () => clearInterval(timer);
  }, [snapshot.state, mode]);

  const updateLayout = useCallback((force = false) => {
    const word = activeWordRef.current;
    const caret = caretRef.current;
    const content = contentRef.current;
    if (!caret || !content) return;
    if (!word) {
      caret.style.opacity = '0';
      content.style.transform = '';
      caretCacheRef.current = null;
      return;
    }
    const typedLength = Number(content.dataset.typedLength ?? 0);
    const width = content.clientWidth;
    const height = viewportRef.current?.clientHeight ?? 0;
    const cache = caretCacheRef.current;
    let letters = !force && cache && cache.word === word && cache.width === width
      && cache.height === height && typedLength < cache.letters.length
      ? cache.letters
      : null;
    if (!letters) {
      letters = [];
      for (let index = 0; index < word.children.length; index++) {
        const child = word.children.item(index) as HTMLElement | null;
        if (!child) continue;
        letters.push({
          x: word.offsetLeft + child.offsetLeft,
          y: word.offsetTop + child.offsetTop,
          width: child.offsetWidth,
        });
      }
      caretCacheRef.current = { word, width, height, letters };
    }
    const atEnd = typedLength >= letters.length;
    const letter = atEnd ? letters[letters.length - 1] : letters[typedLength];
    if (!letter) {
      caret.style.opacity = '0';
      return;
    }
    const x = atEnd ? letter.x + letter.width : letter.x;
    const y = letter.y;
    const lineHeight = (viewportRef.current?.clientHeight ?? word.offsetHeight * 3) / 3;
    caret.style.transform = `translate(${x}px, ${y}px)`;
    caret.style.opacity = '1';
    content.style.transform = `translateY(${-Math.max(0, y - lineHeight)}px)`;
  }, []);

  useLayoutEffect(() => {
    updateLayout();
  }, [snapshot.currentWordInput, snapshot.activeWordIndex, snapshot.words, updateLayout]);

  useEffect(() => {
    const remeasure = () => updateLayout(true);
    const observer = new ResizeObserver(remeasure);
    if (viewportRef.current) observer.observe(viewportRef.current);
    if (contentRef.current) observer.observe(contentRef.current);
    document.fonts.addEventListener('loadingdone', remeasure);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', remeasure);
    };
  }, [updateLayout]);

  useEffect(() => {
    setIsIdle(false);
    idleTimerRef.current = setTimeout(() => setIsIdle(true), 1200);
    return () => { if (idleTimerRef.current) clearTimeout(idleTimerRef.current); };
  }, [snapshot.currentWordInput, snapshot.activeWordIndex, isFocused]);

  const restart = useCallback(() => {
    if (onRestart) {
      onRestart();
    } else if (trackerRef.current && trackerRef.current.state !== 'finished') {
      trackerRef.current.reset();
      inputRef.current?.focus();
    } else {
      setAttempt((value) => value + 1);
    }
  }, [onRestart]);

  const typeCharacter = useCallback((raw: string) => {
    const tracker = trackerRef.current;
    if (!tracker) return;
    const expected = tracker.getExpectedKey();
    const mapped = translateKey(raw) ?? raw;
    const character = bookId ? resolveBookInput(raw, mapped, expected) : mapped;
    if (!tracker.canType(character)) return;

    const blocked = character === ' '
      ? errorMode !== 'free' && !tracker.isCurrentWordComplete()
      : errorMode === 'stopOnLetter' && character !== expected;
    if (blocked) {
      if (soundEnabled) soundEngine.playError();
      return;
    }

    const starting = tracker.state === 'ready';
    const correct = tracker.processKeystroke(character);
    if (starting) callbacks.current.onStart?.();
    if (soundEnabled) {
      if (correct) soundEngine.playKeystroke();
      else soundEngine.playError();
    }
  }, [bookId, translateKey, errorMode, soundEnabled]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      const tracker = trackerRef.current;
      if (!tracker || isComposingRef.current || e.nativeEvent.isComposing) return;

      if (e.key === 'Backspace') {
        e.preventDefault();
        if (e.ctrlKey || e.metaKey) {
          tracker.backspaceWord();
        } else {
          tracker.backspace();
        }
        return;
      }

      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key.length !== 1) return;
      e.preventDefault();
      typeCharacter(e.key);
    },
    [typeCharacter]
  );

  // Monkeytype-style: on auto-focus surfaces the user can just start
  // typing as soon as the text is ready — no click needed first.
  useEffect(() => {
    if (!autoFocus || snapshot.state !== 'ready') return;
    const input = inputRef.current;
    if (!input || input.disabled) return;
    // A modal dialog (e.g. the welcome dialog) owns focus while open, and
    // focusing on touch devices would pop the on-screen keyboard unasked.
    if (document.querySelector('dialog[open]')) return;
    if (window.matchMedia('(pointer: coarse)').matches) return;
    input.focus({ preventScroll: true });
  }, [autoFocus, snapshot.state]);

  // If focus is lost (clicked a sidebar, pressed Tab, …), the next
  // character refocuses the input and still counts — nothing is swallowed.
  useEffect(() => {
    if (!autoFocus) return;
    const handleWindowKeyDown = (event: KeyboardEvent) => {
      const input = inputRef.current;
      if (!input || input.disabled || document.activeElement === input) return;
      if (event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return;
      if (document.querySelector('dialog[open]')) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if ((event.key === ' ' || event.key === 'Enter')
        && target?.closest('button, a, [role="button"]')) return;
      if (event.key.length !== 1 && event.key !== 'Backspace') return;
      event.preventDefault();
      input.focus({ preventScroll: true });
      if (event.key === 'Backspace') trackerRef.current?.backspace();
      else typeCharacter(event.key);
    };
    window.addEventListener('keydown', handleWindowKeyDown, true);
    return () => window.removeEventListener('keydown', handleWindowKeyDown, true);
  }, [autoFocus, typeCharacter]);

  useEffect(() => {
    const input = inputRef.current;
    const handleDelete = (event: InputEvent) => {
      if (event.inputType === 'deleteContentBackward' && !isComposingRef.current && event.cancelable) {
        event.preventDefault();
        trackerRef.current?.backspace();
      }
    };
    input?.addEventListener('beforeinput', handleDelete);
    return () => input?.removeEventListener('beforeinput', handleDelete);
  }, []);

  const handleInput = (e: React.FormEvent<HTMLInputElement>) => {
    const event = e.nativeEvent as InputEvent;
    if (isComposingRef.current || event.isComposing) return;
    const input = e.currentTarget;
    const typed = input.value;
    input.value = '';
    const echo = compositionEcho.current;
    compositionEcho.current = null;
    if (echo && (typed === echo || event.inputType === 'insertCompositionText')) return;
    if (event.inputType === 'deleteContentBackward') trackerRef.current?.backspace();
    else for (const character of typed) typeCharacter(character);
  };

  const { words, activeWordIndex, wordInputHistory, wordCorrectness } = snapshot;
  const finishWord = snapshot.state === 'typing' && activeWordIndex === words.length - 1
    && snapshot.currentWordInput === words[activeWordIndex];
  const completedWords = useMemo(() => words.slice(0, activeWordIndex).map((word, index) => (
    <PassageWord key={index} word={word} typed={wordInputHistory[index]} error={wordCorrectness[index] === false} />
  )), [words, activeWordIndex, wordInputHistory, wordCorrectness]);
  const upcomingWords = useMemo(() => words.slice(activeWordIndex + 1).map((word, index) => (
    <PassageWord key={activeWordIndex + index + 1} word={word} />
  )), [words, activeWordIndex]);

  const displayWpm = ready ? idleStats?.wpm : (snapshot.state === 'typing' ? liveWpm : snapshot.wpm);
  const displayAccuracy = ready ? idleStats?.accuracy : snapshot.accuracy;
  const displayElapsedMs = ready ? idleStats?.todayTimeMs : snapshot.elapsedMs;

  // Flash the accuracy value red briefly whenever it drops (error feedback)
  const [accuracyDropped, setAccuracyDropped] = useState(false);
  const prevAccuracyRef = useRef(displayAccuracy);
  useEffect(() => {
    if (displayAccuracy != null && prevAccuracyRef.current != null
      && displayAccuracy < prevAccuracyRef.current - 0.0001) {
      setAccuracyDropped(true);
      const t = setTimeout(() => setAccuracyDropped(false), 320);
      prevAccuracyRef.current = displayAccuracy;
      return () => clearTimeout(t);
    }
    prevAccuracyRef.current = displayAccuracy;
  }, [displayAccuracy]);

  const caretSpeedMs = caretSpeed === 'slow' ? CARET_SPEED_SLOW : caretSpeed === 'fast' ? CARET_SPEED_FAST : CARET_SPEED_MEDIUM;
  const activeCaretStyle = caretStyle === 'outline' ? 'outline' : 'line';

  return (
    <div className="typing-container">
      {mode !== 'test' && <div className={`inline-metrics ${segmentFlash ? 'segment-flash' : ''}`}>
        <div className="im-stat">
          <span className="im-label">WPM</span>
          <span className={`im-value im-primary tnum ${segmentFlash ? 'value-pop' : ''}`}>{displayWpm?.toFixed(0) ?? '—'}</span>
        </div>
        <div className="im-divider" />
        <div className="im-stat">
          <span className="im-label">ACCURACY</span>
          <span className={`im-value tnum ${accuracyDropped ? 'value-drop' : ''}`}>
            {displayAccuracy == null ? '—' : <>{(displayAccuracy * 100).toFixed(1)}<small>%</small></>}
          </span>
        </div>
        <div className="im-divider" />
        <div className="im-stat">
          <span className="im-label">TIME</span>
          <span className="im-value tnum">{displayElapsedMs == null ? '—' : formatDuration(displayElapsedMs)}</span>
        </div>
      </div>}

      {/* ── Text Display ── */}
      <div
        className={`text-display ${isFocused ? 'focused' : ''}${autoFocus ? ' typing-autofocus' : ''}`}
        onClick={() => inputRef.current?.focus()}
      >
        <input
          ref={inputRef}
          className="hidden-input"
          data-typing-input
          type="text"
          aria-label="Typing practice area"
          disabled={snapshot.state === 'idle' || snapshot.isComplete}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          onKeyDown={handleKeyDown}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          onInput={handleInput}
          onCompositionStart={() => {
            isComposingRef.current = true;
          }}
          onCompositionEnd={(e) => {
            isComposingRef.current = false;
            e.currentTarget.value = '';
            if (!e.data) return;
            compositionEcho.current = e.data;
            setTimeout(() => { compositionEcho.current = null; }, 0);
            for (const character of e.data) typeCharacter(character);
          }}
        />

        <div className="text-viewport" ref={viewportRef} lang={language === 'ta' ? 'ta' : 'en'}>
          <div
            ref={contentRef}
            className="text-content"
            data-typed-length={snapshot.currentWordInput.length}
            style={{ '--caret-speed': `${caretSpeedMs}ms` } as React.CSSProperties}
          >
            <div
              className={`caret caret-${activeCaretStyle} ${isIdle ? 'blinking' : ''}`}
              ref={caretRef}
            />
            {completedWords}
            {words[activeWordIndex] != null && (
              <PassageWord key={activeWordIndex} word={words[activeWordIndex]}
                typed={snapshot.currentWordInput} active activeRef={activeWordRef} />
            )}
            {upcomingWords}
          </div>
        </div>

        {/* Focus affordance — auto-focus surfaces (main page) skip the pill
            because typing starts immediately; only a load failure still
            shows so the problem is visible next to the retry button. */}
        {!snapshot.isComplete && (loadFailed || (!autoFocus && !isFocused)) && (
          <div className="focus-hint" role={snapshot.state === 'idle' ? 'status' : undefined}>
            <MousePointerClick size={15} aria-hidden="true" />
            <span>{loadFailed ? 'Could not load the text.' : snapshot.state === 'idle' ? 'Getting your practice text…' : 'Tap or click to start typing'}</span>
          </div>
        )}
      </div>


      {/* ── Results (lesson / test only) ── */}
      {snapshot.isComplete && mode !== 'practice' && (
        <div className="results-overlay">
          <div className="results-card">
            {mode === 'lesson' && targetWpm != null && targetAccuracy != null && (
              <div className={`result-verdict ${snapshot.wpm >= targetWpm && snapshot.accuracy >= targetAccuracy ? 'verdict-pass' : 'verdict-fail'}`}>
                {snapshot.wpm >= targetWpm && snapshot.accuracy >= targetAccuracy ? 'PASS' : 'FAIL'}
              </div>
            )}
            <h2 className="results-title">
              {mode === 'lesson' && snapshot.wpm >= (targetWpm ?? 15) && snapshot.accuracy >= (targetAccuracy ?? 0.9)
                ? 'Lesson Passed!'
                : 'Session Complete!'}
            </h2>

            {mode === 'lesson' && targetWpm != null && targetAccuracy != null && (
              <div className="lesson-progress-bars">
                <div className="lp-row">
                  <span className="lp-label">WPM</span>
                  <div className="lp-track">
                    <div
                      className={`lp-fill ${snapshot.wpm >= targetWpm ? 'lp-pass' : 'lp-fail'}`}
                      style={{ width: `${Math.min(100, (snapshot.wpm / targetWpm) * 100)}%` }}
                    />
                  </div>
                  <span className="lp-value">
                    {snapshot.wpm} / {targetWpm}
                  </span>
                </div>
                <div className="lp-row">
                  <span className="lp-label">Accuracy</span>
                  <div className="lp-track">
                    <div
                      className={`lp-fill ${snapshot.accuracy >= targetAccuracy ? 'lp-pass' : 'lp-fail'}`}
                      style={{ width: `${Math.min(100, (snapshot.accuracy / targetAccuracy) * 100)}%` }}
                    />
                  </div>
                  <span className="lp-value">
                    {formatAccuracy(snapshot.correctChars, snapshot.totalKeystrokes)} / {(targetAccuracy * 100).toFixed(0)}%
                  </span>
                </div>
              </div>
            )}

            <div className="results-grid">
              <div className="result-item">
                <span className="result-value" style={{ color: 'var(--color-primary-light)' }}>
                  {snapshot.wpm}
                </span>
                <span className="result-label">WPM</span>
              </div>
              <div className="result-item">
                <span className="result-value" style={{ color: 'var(--color-success)' }}>
                  {formatAccuracy(snapshot.correctChars, snapshot.totalKeystrokes)}
                </span>
                <span className="result-label">Accuracy</span>
              </div>
              <div className="result-item">
                <span className="result-value" style={{ color: 'var(--color-accent)' }}>
                  {formatDuration(snapshot.elapsedMs)}
                </span>
                <span className="result-label">Time</span>
              </div>
              <div className="result-item">
                <span className="result-value" style={{ color: 'var(--color-error)' }}>
                  {snapshot.errorChars}
                </span>
                <span className="result-label">Errors</span>
              </div>
              <div className="result-item">
                <span className="result-value" style={{ color: 'var(--color-info)' }}>
                  {Math.round(snapshot.consistency * 100)}%
                </span>
                <span className="result-label">Consistency</span>
              </div>
              <div className="result-item">
                <span className="result-value" style={{ color: 'var(--text-muted)' }}>
                  {snapshot.rawWpm}
                </span>
                <span className="result-label">Raw WPM</span>
              </div>
            </div>

            {snapshot.slowestDigraphs && snapshot.slowestDigraphs.length > 0 && (
              <div className="slowest-digraphs-section">
                <h3 className="section-title">Slowest Multi-Keys</h3>
                <div className="digraph-list">
                  {snapshot.slowestDigraphs.map((dg) => (
                    <div key={dg.char} className="digraph-badge">
                      <span className="dg-chars">{dg.char}</span>
                      <span className="dg-latency">{dg.latency}ms</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="results-actions">
              {/* Primary Action: Advance or Retry */}
              {mode === 'lesson' && snapshot.wpm >= (targetWpm ?? 15) && snapshot.accuracy >= (targetAccuracy ?? 0.9) && nextLessonId ? (
                <button
                  className="btn btn-primary btn-lg"
                  onClick={() => router.push(`/lessons/${nextLessonId}`)}
                  style={{ minWidth: '180px' }}
                >
                  Next Lesson →
                </button>
              ) : mode === 'lesson' ? (
                <button
                  className="btn btn-primary btn-lg"
                  onClick={() => setAttempt((value) => value + 1)}
                  style={{ minWidth: '180px' }}
                >
                  Retry Lesson
                </button>
              ) : (
                <button
                  className="btn btn-primary btn-lg"
                  onClick={() => router.push('/')}
                  style={{ minWidth: '180px' }}
                >
                  Next Practice →
                </button>
              )}

              {/* Secondary Actions: Different Text or Same Text */}
              {mode === 'lesson' && (
                <button
                  className="btn btn-secondary btn-lg"
                  onClick={() => nextLessonId ? router.push(`/lessons/${nextLessonId}`) : router.push('/lessons')}
                  style={{ minWidth: '180px' }}
                >
                  Next Practice →
                </button>
              )}

              <button
                className="btn btn-secondary btn-lg"
                onClick={() => trackerRef.current?.reset()}
                style={{ minWidth: '180px' }}
              >
                Retry Same Text
              </button>
            </div>
          </div>
        </div>
      )}

      {allowRestart && !snapshot.isComplete && (snapshot.state !== 'idle' || loadFailed) && (
        <div className="restart-hint">
          {finishWord && <p>Press <kbd>Space</kbd> to finish this passage.</p>}
          <button type="button" className="btn btn-ghost" onClick={restart}>
            <RotateCcw size={14} aria-hidden="true" />
            {loadFailed ? 'Try again' : 'Restart'}
          </button>
        </div>
      )}

      <style jsx>{`
        .inline-metrics.segment-flash {
          border-color: var(--color-success);
          box-shadow: 0 0 0 2px rgba(52,211,153,0.15);
        }
      `}</style>
    </div>
  );
}
