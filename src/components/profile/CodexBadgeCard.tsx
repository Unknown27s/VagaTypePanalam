'use client';

import { useId, useRef, useState, type CSSProperties } from 'react';
import { ArrowLeftRight, X } from 'lucide-react';
import type { Badge, BadgeProgress } from '@/engine/gamification';
import { getCodexCard, getCodexKural } from './palmleafCodex';
import styles from './CodexBadgeCard.module.css';

type CodexCard = NonNullable<ReturnType<typeof getCodexCard>>;
const artPaths: Record<CodexCard['art'], string> = {
  rune: 'M64 29 88 66 64 104 40 66Z M64 44 75 66 64 85 53 66Z',
  scroll: 'M26 54q35-13 76-5l-4 27q-40-5-73 7Z M28 59q32-9 68-5 M43 53l-2 27m45-30-2 24 M52 66q6-6 12-2t12 0 M45 83l1 8m34-16 2 10',
  quill: 'M31 91c9-38 29-54 69-59-9 35-28 59-57 55m-12 19 58-63m-40 33 25-3m-13-10 2-13',
  wind: 'M26 57h57c15 0 17-17 4-17-5 0-9 3-9 7 M22 69h74c12 0 14 14 2 16-5 0-9-2-10-6 M33 81h40c14 0 12 16 1 16-5 0-7-3-7-6',
  flame: 'M65 33c6 16-6 20 4 35 6-6 8-10 8-14 18 18 19 44-12 46-29 1-37-23-21-43 0 8 3 13 8 15 4-9 1-19 13-39Z M63 82c13 9 8 16 1 16-9 0-10-9-1-16Z',
  storm: 'M67 32 42 72h20l-5 30 29-47H66Z M29 53 18 65m80 21 10-11',
  crown: 'M32 51 52 66l12-22 13 22 19-15-8 38H40Z M40 80h48m-27-6 3-4 4 4-4 4Z',
};

function CardArt({ art }: { art: CodexCard['art'] }) {
  return (
    <svg viewBox="0 0 128 128" className={styles.art} aria-hidden="true">
      <circle cx="64" cy="64" r="55" strokeDasharray="2 4" />
      <circle cx="64" cy="64" r="47" opacity=".45" />
      <path d="M64 13 114 64 64 115 14 64Z" opacity=".30" />
      <path d="M24 34v9m-5-4.5h10M104 87v11m-5.5-5.5h11M98 27v8m-4-4h8" />
      <path d={artPaths[art]} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CodexBadgeCard({ badge, earned, progress, card, language }: {
  badge: Badge; earned: boolean; progress?: BadgeProgress; card: CodexCard; language: string;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const headingId = useId();
  const [back, setBack] = useState(false);
  const kural = getCodexKural(badge.id, language);
  const theme = { '--ink': card.accent, '--shade': card.shade } as CSSProperties;
  const progressLabel = earned ? 'Unlocked' : progress && progress.target > 0
    ? `${Math.min(progress.current, progress.target)} / ${progress.target}`
    : 'Locked';
  const open = () => {
    setBack(false);
    modal.current?.showModal();
  };
  const close = () => modal.current?.close();

  return <>
    <button ref={trigger} type="button" className={styles.tile} style={theme} onClick={open}
      aria-haspopup="dialog" data-earned={earned}>
      <CardArt art={card.art} />
      <span className={styles.tier}>{card.tier}</span>
      <span className={styles.name}>{card.title}</span>
      <span className={styles.progress}>{progressLabel}</span>
    </button>
    <dialog ref={modal} className={styles.dialog} style={theme} aria-labelledby={headingId}
      onClose={() => trigger.current?.focus()}
      onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
      <div className={styles.face} data-side={back ? 'back' : 'front'}>
        <button type="button" className={styles.close} onClick={close} aria-label="Close achievement card"><X size={18} /></button>
        <p className={styles.series}>The Palmleaf Codex</p>
        <h3 id={headingId} className={styles.title}>{card.title}</h3>
        {back ? (
          <div className={styles.backBody}>
            {kural ? (
              <figure className={styles.reading}>
                <blockquote lang="ta">
                  {kural.lines[0]}<br />{kural.lines[1]}
                </blockquote>
                <figcaption>
                  <a href={kural.lines[3]} target="_blank" rel="noreferrer" lang="ta">திருவள்ளுவர் · திருக்குறள் {kural.number}</a>
                </figcaption>
                <p className={styles.meaning}><strong>English meaning:</strong> {kural.lines[2]}</p>
              </figure>
            ) : (
              <figure className={styles.reading}>
                <blockquote>“{card.quote}”</blockquote>
                <figcaption>Original Palmleaf Codex quote</figcaption>
              </figure>
            )}
          </div>
        ) : (
          <div className={styles.frontBody}>
            <CardArt art={card.art} />
            <p className={styles.tier}>{card.tier}</p>
            <p className={styles.requirement}>{badge.description}.</p>
            <p className={styles.progress}>{progressLabel}</p>
          </div>
        )}
        <button type="button" className={styles.flip} onClick={() => setBack(previous => !previous)}>
          <ArrowLeftRight size={15} aria-hidden="true" /> {back ? 'Show front' : 'Read the back'}
        </button>
      </div>
    </dialog>
  </>;
}
