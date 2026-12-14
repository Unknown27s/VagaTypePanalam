'use client';

/**
 * VangaTypePanalam — Virtual Keyboard Component
 *
 * Full keyboard visualization matching Keybr's style:
 * - All rows including number row, modifiers, space bar
 * - Dual labels (shift character on top)
 * - Finger-color-coded backgrounds
 * - Highlights the next expected key
 */

import { memo, useMemo, useState, useEffect } from 'react';
import { QWERTY_LAYOUT, type KeyData } from '@/data/keyboards/qwerty';
import { TAMIL99_LAYOUT } from '@/data/keyboards/tamil99';
import { OW_TAMIL_LAYOUT, OW_SHIFT_VARIANT_TO_BASE } from '@/data/keyboards/owTamil';
import { QWERTY_TO_OW } from '@/data/keyboards/owTamilInputMap';
import { translateToTamil } from '@/data/keyboards/tamilInputMap';
import { useTypingStore } from '@/store/typingStore';
import { useUIStore } from '@/store/uiStore';
import '@/styles/keyboard.css';

interface VirtualKeyboardProps {
  unlockedKeys?: string[];
  showFingerColors?: boolean;
  language?: string;
  heatmapData?: Map<string, { accuracy: number; frequency: number }>;
}

function visualKeyFor(key: string, language: string, isOWTamil: boolean): string {
  if (key === "'" || key === '"') {
    return language === 'ta' && !isOWTamil ? translateToTamil("'") ?? "'" : "'";
  }
  return (isOWTamil ? OW_SHIFT_VARIANT_TO_BASE[key] : undefined) ?? key.toLowerCase();
}

/**
 * A single keyboard key. Memoized so the per-keystroke updates from the
 * parent (expected / pressed / flash key) only re-render the keys whose
 * state actually changed instead of the whole keyboard on every keypress.
 */
const VirtualKey = memo(function VirtualKey({
  keyData,
  highlighted,
  pressed,
  flashType,
  locked,
  fingerColors,
  heatmapStat,
}: {
  keyData: KeyData;
  highlighted: boolean;
  pressed: boolean;
  flashType: 'correct' | 'error' | null;
  locked: boolean;
  fingerColors: boolean;
  heatmapStat?: { accuracy: number; frequency: number };
}) {
  const classes = ['key'];

  if (keyData.width && keyData.width !== 1) {
    classes.push('key-wide');
  }
  if (keyData.isModifier) {
    classes.push('key-modifier');
  }
  if (fingerColors && !keyData.isModifier) {
    classes.push(`finger-${keyData.finger}`);
  }
  if (keyData.key === ' ') {
    classes.push('space-key');
    if (fingerColors) {
      classes.push('finger-thumb');
    }
  }
  if (keyData.key === 'f' || keyData.key === 'j') {
    classes.push('home-key');
  }
  if (highlighted) {
    classes.push('highlighted');
  }
  if (pressed) {
    classes.push('pressed');
  }
  if (flashType === 'correct') {
    classes.push('correct-flash');
  } else if (flashType === 'error') {
    classes.push('error-flash');
  }
  if (locked) {
    classes.push('locked');
  }

  const style = useMemo<React.CSSProperties | undefined>(() => {
    const keyStyle: React.CSSProperties = {};

    if (keyData.width && keyData.width !== 1) {
      keyStyle.width = `calc(${keyData.width} * var(--key-size) + ${(keyData.width - 1) * 2}px)`;
    }

    if (heatmapStat && !keyData.isModifier && heatmapStat.frequency >= 3) {
      const accPct = Math.round(heatmapStat.accuracy * 100);
      if (accPct < 70) {
        const intensity = Math.min((70 - accPct) / 30, 1);
        keyStyle.backgroundColor = `rgba(248, 113, 113, ${0.1 + intensity * 0.4})`;
        keyStyle.boxShadow = `0 0 ${10 * intensity}px rgba(248, 113, 113, ${0.2 + intensity * 0.3})`;
        keyStyle.borderColor = `rgba(248, 113, 113, ${0.3 + intensity * 0.5})`;
      } else if (accPct >= 85) {
        const intensity = Math.min((accPct - 85) / 15, 1);
        keyStyle.backgroundColor = `rgba(238, 194, 36, ${0.1 + intensity * 0.3})`;
        keyStyle.boxShadow = `0 0 ${8 * intensity}px rgba(238, 194, 36, ${0.15 + intensity * 0.25})`;
        keyStyle.borderColor = `rgba(238, 194, 36, ${0.3 + intensity * 0.5})`;
      }
    }

    return Object.keys(keyStyle).length > 0 ? keyStyle : undefined;
  }, [keyData, heatmapStat]);

  return (
    <div className={classes.join(' ')} style={style}>
      {keyData.shiftLabel && (
        <span className="key-shift-label">{keyData.shiftLabel}</span>
      )}
      <span className={keyData.shiftLabel ? 'key-main-label' : 'key-label-only'}>
        {keyData.label}
      </span>
    </div>
  );
});

export default memo(function VirtualKeyboard({
  unlockedKeys,
  showFingerColors = true,
  language = 'en',
  heatmapData,
}: VirtualKeyboardProps) {
  const expectedKey = useTypingStore((s) => s.expectedKey);
  const [pressedKey, setPressedKey] = useState<string | null>(null);
  const [flashState, setFlashState] = useState<{
    key: string;
    type: 'correct' | 'error';
  } | null>(null);
  const [fingerColors, setFingerColors] = useState(showFingerColors);

  const kbLayout = useUIStore((s) => s.keyboardLayout);
  const keyboardSize = useUIStore((s) => s.keyboardSize);
  const setKeyboardSize = useUIStore((s) => s.setKeyboardSize);

  // Sync fingerColors when prop changes
  useEffect(() => {
    setFingerColors(showFingerColors);
  }, [showFingerColors]);

  const isOWTamil = language === 'ta' && kbLayout === 'phonetic';
  const layoutToUse = isOWTamil ? OW_TAMIL_LAYOUT : (language === 'ta' ? TAMIL99_LAYOUT : QWERTY_LAYOUT);

  // Listen for physical key presses for visual feedback
  useEffect(() => {
    let flashTimer: ReturnType<typeof setTimeout>;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key.length !== 1 || e.ctrlKey || e.altKey || e.metaKey
        || !(e.target instanceof HTMLInputElement) || !e.target.classList.contains('hidden-input')) return;

      const expected = useTypingStore.getState().expectedKey;
      const mapped = isOWTamil ? QWERTY_TO_OW[e.key] : language === 'ta' ? translateToTamil(e.key) : null;
      const typed = e.key === expected ? e.key : mapped ?? e.key;
      const visualKey = visualKeyFor(typed, language, isOWTamil);
      setPressedKey(visualKey);
      if (expected) {
        setFlashState({ key: visualKey, type: typed === expected ? 'correct' : 'error' });
        clearTimeout(flashTimer);
        flashTimer = setTimeout(() => setFlashState(null), 200);
      }
    };

    const handleKeyUp = () => {
      setPressedKey(null);
    };

    // Read the expected key before the input handler advances the tracker.
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('keyup', handleKeyUp);
      clearTimeout(flashTimer);
    };
  }, [isOWTamil, language]);

  // Unlocked keys for lessons, normalized for OW shift variants.
  const unlockedSet = useMemo(
    () => (unlockedKeys
      ? new Set(unlockedKeys.map((k) => (isOWTamil ? OW_SHIFT_VARIANT_TO_BASE[k] ?? k : k)))
      : null),
    [unlockedKeys, isOWTamil]
  );
  const expectedVisualKey = expectedKey ? visualKeyFor(expectedKey, language, isOWTamil) : null;

  return (
    <div className="virtual-keyboard-wrapper">
      {/* Keyboard */}
      <div className={`virtual-keyboard size-${keyboardSize}`} role="img" aria-label="Virtual keyboard">
        {/* Keyboard Toolbar Controls */}
        <div className="keyboard-toolbar">
          <div className="kb-toolbar-left">
            <span className="kb-layout-pill">
              {language === 'ta' ? (kbLayout === 'phonetic' ? 'OW Phonetic' : 'Tamil99') : 'QWERTY'}
            </span>
            <div className="kb-size-selector" title="Keyboard Size">
              {(['sm', 'md', 'lg'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`kb-size-btn ${keyboardSize === s ? 'active' : ''}`}
                  onClick={() => setKeyboardSize(s)}
                  title={`Size ${s.toUpperCase()}`}
                >
                  {s.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="kb-toolbar-right">
            <button
              type="button"
              className={`kb-toggle-btn ${fingerColors ? 'active' : ''}`}
              onClick={() => setFingerColors((v) => !v)}
              title="Toggle Finger Colors"
            >
              🎨 Colors
            </button>
          </div>
        </div>

        {layoutToUse.map((row, rowIndex) => (
          <div key={rowIndex} className="keyboard-row">
            {row.map((keyData, keyIndex) => (
              <VirtualKey
                key={`${keyData.key}-${keyIndex}`}
                keyData={keyData}
                highlighted={expectedVisualKey !== null && !keyData.isModifier && keyData.key === expectedVisualKey}
                pressed={pressedKey === keyData.key}
                flashType={flashState?.key === keyData.key ? flashState.type : null}
                locked={unlockedSet !== null && !keyData.isModifier && !unlockedSet.has(keyData.key)}
                fingerColors={fingerColors}
                heatmapStat={heatmapData?.get(keyData.key.toLowerCase())}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
});
