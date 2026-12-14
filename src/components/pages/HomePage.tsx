'use client';

/**
 * VangaTypePanalam — Home Page (Practice)
 *
 * 3-column layout:
 * Left: Daily progress, streaks, critical keys
 * Center: Typing interface with inline metrics + keyboard
 * Right: Live analytics, milestones
 */

import TypingArea from '@/components/typing/TypingArea';
import VirtualKeyboard from '@/components/keyboard/VirtualKeyboard';
import LeftSidebar from '@/components/ui/LeftSidebar';
import RightSidebar from '@/components/ui/RightSidebar';
import { useUIStore } from '@/store/uiStore';
import { useEffect, useState } from 'react';
import { FileText, X, Zap, BookOpen } from 'lucide-react';
import { getKeyStatsByLanguage } from '@/db/keyStats';
import { loadWeeklyBook } from '@/lib/loadWeeklyBook';
import type { WeeklyBook } from '@/lib/practiceBook';

export default function HomePage() {
  const language = useUIStore((s) => s.language);
  const showKeyboard = useUIStore((s) => s.showKeyboard);
  const isOnline = useUIStore((s) => s.isOnline);
  const [practiceMode, setPracticeMode] = useState<'adaptive' | 'weekly-book' | 'custom'>('adaptive');
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customDraft, setCustomDraft] = useState('');
  const [activeCustomText, setActiveCustomText] = useState<string | undefined>(undefined);
  const [weeklyBook, setWeeklyBook] = useState<WeeklyBook | null>(null);
  const [bookStatus, setBookStatus] = useState<'loading' | 'unavailable'>('loading');
  const [bookRetry, setBookRetry] = useState(0);
  const [instanceKey, setInstanceKey] = useState(0);
  const [heatmapData, setHeatmapData] = useState<Map<string, { accuracy: number; frequency: number }>>();

  useEffect(() => {
    if (!showKeyboard) return;
    let cancelled = false;
    async function loadHeatmap() {
      try {
        const stats = await getKeyStatsByLanguage(language);
        const map = new Map<string, { accuracy: number; frequency: number }>();
        stats.forEach((s) => {
          map.set(s.char.toLowerCase(), { accuracy: s.accuracy, frequency: s.totalAttempts });
        });
        if (!cancelled) setHeatmapData(map);
      } catch { /* The keyboard can still render without history. */ }
    }
    void loadHeatmap();
    window.addEventListener('typing-progress-updated', loadHeatmap);
    return () => {
      cancelled = true;
      window.removeEventListener('typing-progress-updated', loadHeatmap);
    };
  }, [language, showKeyboard]);

  useEffect(() => {
    if (practiceMode !== 'weekly-book' || weeklyBook) return;
    const controller = new AbortController();
    setBookStatus('loading');
    void loadWeeklyBook(controller.signal).then((book) => {
      if (controller.signal.aborted) return;
      if (book) setWeeklyBook(book);
      else setBookStatus('unavailable');
    }).catch(() => {
      if (!controller.signal.aborted) setBookStatus('unavailable');
    });
    return () => controller.abort();
  }, [practiceMode, weeklyBook, isOnline, bookRetry]);

  const handleSubmitCustomText = () => {
    const trimmed = customDraft.trim();
    if (!trimmed) return;
    setActiveCustomText(trimmed);
    setShowCustomInput(false);
    setInstanceKey((k) => k + 1);
  };

  const handleClearCustom = () => {
    setActiveCustomText(undefined);
    setCustomDraft('');
    setShowCustomInput(false);
    setInstanceKey((k) => k + 1);
  };

  return (
    <>
      <main className="three-col-layout practice-layout">
        <div className="center-column">
          <h1 className="practice-title">Typing Practice</h1>

          {/* ── Practice Mode Segmented selector ── */}
          <div className="practice-mode-selector" role="group" aria-label="Practice mode">
            <button
              className={`mode-btn ${practiceMode === 'adaptive' ? 'active' : ''}`}
              aria-pressed={practiceMode === 'adaptive'}
              onClick={() => {
                setPracticeMode('adaptive');
              }}
            >
              <Zap size={14} />
              <span>Adaptive Practice</span>
            </button>

            <button
              className={`mode-btn ${practiceMode === 'weekly-book' ? 'active' : ''}`}
              aria-pressed={practiceMode === 'weekly-book'}
              onClick={() => {
                setPracticeMode('weekly-book');
              }}
            >
              <BookOpen size={14} />
              <span>Weekly Book</span>
            </button>

            <button
              className={`mode-btn ${practiceMode === 'custom' ? 'active' : ''}`}
              aria-pressed={practiceMode === 'custom'}
              onClick={() => {
                setPracticeMode('custom');
                setShowCustomInput(true);
              }}
            >
              <FileText size={14} />
              <span>Custom Text</span>
            </button>
          </div>

          {/* Custom Text Input Panel */}
          {practiceMode === 'custom' && showCustomInput && !activeCustomText && (
            <div className="custom-panel">
              <label htmlFor="custom-text-input">Text to practice</label>
              <textarea
                className="custom-textarea"
                placeholder="Paste or type any text here…"
                value={customDraft}
                onChange={(e) => setCustomDraft(e.target.value)}
                rows={4}
                autoFocus
                id="custom-text-input"
              />
              <div className="custom-panel-actions">
                <button
                  className="btn btn-primary"
                  onClick={handleSubmitCustomText}
                  disabled={!customDraft.trim()}
                  id="custom-text-submit"
                >
                  Start Practicing →
                </button>
                <button
                  className="btn btn-ghost"
                  onClick={() => {
                    setShowCustomInput(false);
                    setPracticeMode('adaptive');
                  }}
                >
                  Cancel
                </button>
                <span className="char-count">{customDraft.trim().length} chars</span>
              </div>
            </div>
          )}

          {/* Custom Text Indicator Badge */}
          {practiceMode === 'custom' && activeCustomText && (
            <div className="custom-toolbar">
              <button className="custom-badge" onClick={() => {
                handleClearCustom();
                setShowCustomInput(true);
              }} aria-label="Replace custom text">
                <FileText size={14} />
                <span>Custom text active</span>
                <X size={14} />
              </button>
            </div>
          )}

          {/* Weekly Book Info Banner */}
          {practiceMode === 'weekly-book' && weeklyBook && (
            <div className="weekly-book-banner">
              <span className="banner-badge">BOOK OF THE WEEK</span>
              <span className="banner-title">{weeklyBook.title}</span>
              {weeklyBook.description && (
                <span className="banner-desc">{weeklyBook.description}</span>
              )}
              <span className="quote-hint">Use the regular <kbd>&apos;</kbd> and <kbd>&quot;</kbd> keys for quotes.</span>
            </div>
          )}

          {practiceMode === 'weekly-book' && !weeklyBook && (
            <div className="book-status">
              <p role="status">{bookStatus === 'loading'
                ? 'Loading the weekly book…'
                : isOnline ? 'The weekly book is unavailable.' : 'Go online to download this week’s book.'}</p>
              {bookStatus === 'unavailable' && isOnline && (
                <button className="btn btn-secondary" onClick={() => setBookRetry((value) => value + 1)}>Try again</button>
              )}
            </div>
          )}

          {(practiceMode === 'adaptive' || (practiceMode === 'custom' && activeCustomText)
            || (practiceMode === 'weekly-book' && weeklyBook)) && (
            <TypingArea
              key={`${practiceMode}-${instanceKey}`}
              language={language}
              mode="practice"
              autoFocus
              customText={practiceMode === 'custom' ? activeCustomText : undefined}
              weeklyBookWords={practiceMode === 'weekly-book' ? weeklyBook?.words : undefined}
              bookId={practiceMode === 'weekly-book' ? weeklyBook?.id : undefined}
            />
          )}

          {showKeyboard && (
            <div className="keyboard-section">
              <VirtualKeyboard showFingerColors={true} language={language} heatmapData={heatmapData} />
            </div>
          )}
        </div>

        <div className="progress-column"><LeftSidebar language={language} /></div>
        <div className="analytics-column"><RightSidebar /></div>
        <a href="https://github.com/Unknown27s/VagaTypePanalam/issues" target="_blank" rel="noopener noreferrer" className="practice-feedback">
          Send beta feedback
        </a>

        <style jsx>{`
        .practice-layout {
          grid-template-areas: 'progress practice analytics' '. feedback .';
          align-content: start;
        }

        .progress-column { grid-area: progress; min-width: 0; }
        .analytics-column { grid-area: analytics; min-width: 0; }
        .practice-feedback {
          grid-area: feedback;
          justify-self: center;
          color: var(--text-secondary);
          font-size: var(--text-sm);
        }

        .center-column {
          grid-area: practice;
          display: flex;
          flex-direction: column;
          min-width: 0;
        }

        .practice-title {
          margin-bottom: var(--space-sm);
          text-align: center;
          font-size: var(--text-2xl);
        }

        .practice-mode-selector {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          background: rgba(255, 255, 255, 0.02);
          border: 1px solid var(--border-subtle);
          padding: 4px;
          border-radius: var(--radius-full);
          margin-bottom: var(--space-md);
          width: fit-content;
          margin-left: auto;
          margin-right: auto;
          box-shadow: var(--shadow-sm);
        }

        .mode-btn {
          display: flex;
          align-items: center;
          gap: var(--space-sm);
          padding: 6px 14px;
          font-size: var(--text-sm);
          font-weight: 600;
          color: var(--text-muted);
          background: transparent;
          border: none;
          border-radius: var(--radius-full);
          cursor: pointer;
          transition: all 0.2s ease;
        }

        .mode-btn:hover {
          color: var(--text-primary);
        }

        .mode-btn.active {
          color: var(--color-primary-light);
          background: rgba(165, 180, 252, 0.12);
        }

        .weekly-book-banner {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: center;
          gap: var(--space-md);
          background: linear-gradient(90deg, rgba(165, 180, 252, 0.08) 0%, rgba(244, 63, 94, 0.03) 100%);
          border: 1px solid var(--border-subtle);
          border-radius: var(--radius-lg);
          padding: 8px 16px;
          margin-bottom: var(--space-md);
          animation: fade-in 0.3s ease;
        }

        .quote-hint, .book-status { color: var(--text-secondary); font-size: var(--text-sm); }
        .book-status { padding: var(--space-lg); text-align: center; }
        .book-status button { margin-top: var(--space-sm); }

        .banner-badge {
          font-size: 0.65rem;
          font-weight: 800;
          color: var(--color-accent);
          border: 1px solid rgba(244, 63, 94, 0.3);
          background: rgba(244, 63, 94, 0.1);
          padding: 2px 6px;
          border-radius: var(--radius-sm);
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }

        .banner-title {
          font-size: var(--text-sm);
          font-weight: 700;
          color: var(--text-primary);
        }

        .banner-desc {
          font-size: var(--text-xs);
          color: var(--text-muted);
          border-left: 1px solid var(--border-subtle);
          padding-left: var(--space-md);
        }

        .custom-toolbar {
          display: flex;
          justify-content: center;
          margin-bottom: var(--space-sm);
          flex-shrink: 0;
        }

        .custom-badge {
          display: flex;
          align-items: center;
          gap: 0.4rem;
          background: var(--color-primary-glow);
          border: 1px solid var(--color-primary);
          border-radius: var(--radius-full);
          padding: 0.3rem 0.9rem;
          font-size: var(--text-sm);
          color: var(--color-primary-light);
          cursor: pointer;
          font-weight: 600;
        }

        .custom-panel {
          background: var(--bg-surface);
          border: 1px solid var(--border-default);
          border-radius: var(--radius-lg);
          padding: var(--space-md);
          margin-bottom: var(--space-sm);
          display: flex;
          flex-direction: column;
          gap: var(--space-sm);
          flex-shrink: 0;
        }

        .custom-textarea {
          width: 100%;
          resize: vertical;
          background: var(--bg-overlay);
          border: 1px solid var(--border-subtle);
          border-radius: var(--radius-sm);
          padding: var(--space-sm);
          font-family: var(--font-sans);
          font-size: var(--text-sm);
          color: var(--text-primary);
          line-height: var(--leading-relaxed);
          outline: none;
          transition: border-color 0.15s;
        }

        .custom-textarea:focus {
          border-color: var(--color-primary);
        }

        .custom-panel-actions {
          display: flex;
          align-items: center;
          gap: var(--space-sm);
        }

        .char-count {
          margin-left: auto;
          font-size: var(--text-xs);
          color: var(--text-muted);
          font-family: var(--font-mono);
        }

        .keyboard-section {
          margin-top: var(--space-md);
          flex-shrink: 0;
          display: flex;
          justify-content: center;
          width: 100%;
        }

        .keyboard-section :global(.virtual-keyboard-wrapper) {
          width: 100%;
          display: flex;
          flex-direction: column;
          align-items: center;
        }

        @media (max-width: 1024px) {
          .practice-layout {
            grid-template-areas: 'practice' 'progress' 'analytics' 'feedback';
          }
        }

        @media (max-width: 640px) {
          .practice-mode-selector { width: 100%; }
          .mode-btn { flex: 1; justify-content: center; min-height: 44px; padding: 4px 6px; }
          .mode-btn svg { display: none; }
          .keyboard-section { margin-top: 0; }
          .custom-panel-actions { flex-wrap: wrap; }
        }
      `}</style>
      </main>
    </>
  );
}
