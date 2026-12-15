'use client';

import { useId, useRef, useState, type CSSProperties } from 'react';
import { X } from 'lucide-react';
import type { Badge, BadgeProgress } from '@/engine/gamification';
import { ACHIEVEMENT_ART, ACHIEVEMENT_LEVELS, getAchievementCard, getAchievementReading } from './palmleafCodex';
import styles from './CodexBadgeCard.module.css';

type AchievementCard = NonNullable<ReturnType<typeof getAchievementCard>>;

function Art({name}: {name: AchievementCard['art']}) {
  const id = useId();
  return <svg className={styles.art} viewBox="0 0 160 125" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id={id + '-halo'}><stop stopColor="var(--accent)" stopOpacity=".72"/><stop offset="1" stopColor="var(--accent)" stopOpacity="0"/></radialGradient>
      <linearGradient id={id + '-leaf'} x2=".79" y2="1"><stop stopColor="#fae2ad"/><stop offset="1" stopColor="#ad7646"/></linearGradient>
    </defs>
    <ellipse cx="80" cy="65" rx="76" ry="57" fill={`url(#${id}-halo)`}/>
    <g fill="none" stroke="#efd6a6">
      <ellipse cx="80" cy="62" rx="54" ry="53" opacity=".5" strokeDasharray="1 3"/>
      <ellipse cx="80" cy="62" rx="49" ry="47" opacity=".39"/>
      <path d="M80 10 130 62 80 114 30 62Z M39 77l-15 9m97-9 15 9M39 47l-15-9m97 9 15-9" opacity=".35"/>
      <path d="M29 22q-9 12-17 14 8-1 14-4m105-10q9 12 17 14-8-1-14-4M29 104q-9-12-17-14 8 1 14 4m105 10q9-12 17-14-8 1-14 4" opacity=".62"/>
    </g>
    {name === 'scroll' ? (
      <g transform="translate(0 3) rotate(-12 80 62)" stroke="#ebc48c" strokeLinejoin="round">
        <path d="M38 72q32-11 87-8l9 7-11 12-80 1-8-6Z" fill="#895737"/>
        <path d="M34 61q43-9 91-7l10 7-12 12-86 4-8-7Z" fill="#bb8252"/>
        <path d="M34 49q52-10 88-8l13 8-13 10-91 7-8-7Z" fill={`url(#${id}-leaf)`} stroke="#fcdaa0" strokeWidth="1.4"/>
        <path d="M35 60q36-7 88-11m-82 19 79-9m-68-7q5-5 9-1t8-2m9-1q5-5 9-1t10-2" fill="none" stroke="#77502d" strokeLinecap="round"/>
        <circle cx="43" cy="55" r="3" fill="#6a4229"/><circle cx="118" cy="49" r="3" fill="#6a4229"/>
        <path d="M43 55q-7 15 0 27m75-33q6 14 1 30l8 11" stroke="#ffe4af" strokeWidth="1.8" fill="none"/>
      </g>
    ) : (
      <g transform="translate(26 7) scale(.84)" fill="none" strokeLinejoin="round" strokeLinecap="round">
        <path d={ACHIEVEMENT_ART[name]} stroke="#0a121d" strokeWidth="6" opacity=".55" transform="translate(1 3)"/>
        <path d={ACHIEVEMENT_ART[name]} stroke="#d39347" strokeWidth="5" opacity=".74"/>
        <path d={ACHIEVEMENT_ART[name]} stroke="#fff0c8" strokeWidth="2.25"/>
      </g>
    )}
    <g fill="#f5d1a3"><circle cx="17" cy="61" r="1.4"/><circle cx="143" cy="61" r="1.4"/><circle cx="80" cy="10" r="1.7"/><circle cx="80" cy="114" r="1.7"/></g>
  </svg>;
}

export function CodexBadgeCard({badge,earned,progress,card}: {
  badge: Badge; earned: boolean; progress?: BadgeProgress; card: AchievementCard;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const [back, setBack] = useState(false);
  const reading = getAchievementReading(badge.id);
  const style = {'--accent': card.accent} as CSSProperties;
  const level = ACHIEVEMENT_LEVELS[card.tier];
  const status = earned ? 'பெற்றுவிட்டீர்கள்' : progress && progress.target > 0
    ? `${Math.min(progress.current,progress.target)} / ${progress.target}`
    : 'இன்னும் பெறவில்லை';
  const open = () => {
    setBack(false);
    modal.current?.showModal();
  };
  const close = () => modal.current?.close();

  return <div lang="ta" className={styles.wrap}>
    <button ref={trigger} type="button" style={style} className={styles.tile} aria-haspopup="dialog" onClick={open}>
      <span className={styles.picture}><Art name={card.art}/></span>
      <span className={styles.tier}>{level}</span>
      <span className={styles.name}>{card.title}</span>
      <span className={`${styles.status} ${earned ? styles.earned : ''}`}>{status}</span>
    </button>
    <dialog ref={modal} style={style} className={styles.dialog} aria-labelledby={titleId}
      onClose={() => trigger.current?.focus()}
      onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <div className={styles.inner}>
        <header className={styles.heading}>
          <div><p className={styles.tier}>{level}</p><h3 id={titleId}>{card.title}</h3></div>
          <button type="button" autoFocus className={styles.close} aria-label="அட்டையை மூடவும்" onClick={close}><X size={21} aria-hidden="true"/></button>
        </header>
        <div className={styles.controls} role="group" aria-label="அட்டையின் பக்கம்">
          <button type="button" aria-pressed={!back} onClick={() => setBack(false)}>முன்பக்கம்</button>
          <button type="button" aria-pressed={back} onClick={() => setBack(true)}>பின்பக்கம்</button>
        </div>
        <div className={styles.body}>
          {back && reading ? (
            <figure className={styles.reverse}>
              {reading.type === 'kural' ? <>
                <p className={styles.kuralLabel}>திருக்குறள் {reading.number}</p>
                <blockquote><span>{reading.first}</span><span>{reading.second}</span></blockquote>
                <figcaption><a href={reading.source} target="_blank" rel="noopener noreferrer">திருவள்ளுவர் · மூலம்</a></figcaption>
              </> : <>
                <p className={styles.kuralLabel}>ஆங்கில மேற்கோள்</p>
                <blockquote lang="en">“{reading.quote}”</blockquote>
              </>}
              <p className={styles.meaning}><strong>பொருள்:</strong> {reading.meaning}</p>
            </figure>
          ) : (
            <div className={styles.front}>
              <div className={styles.picture}><Art name={card.art}/></div>
              <p>{card.mission}</p>
              <span className={`${styles.status} ${earned ? styles.earned : ''}`}>{status}</span>
            </div>
          )}
        </div>
      </div>
    </dialog>
  </div>;
}
