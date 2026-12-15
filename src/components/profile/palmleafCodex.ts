import type { BadgeId } from '@/engine/gamification';

export const CODEX_CARDS = {
  "first-steps": {
    "title": "Rune Apprentice",
    "tier": "Beginner",
    "art": "rune",
    "accent": "#d3aa78",
    "shade": "49,29,15",
    "quote": "Every great spell begins with one steady keystroke.",
    "kural": 391
  },
  "tamil-typist": {
    "title": "Tamil Scribe",
    "tier": "Beginner",
    "art": "scroll",
    "accent": "#91dbb7",
    "shade": "18,60,49",
    "quote": "Letters are the keys to worlds unseen.",
    "kural": 392
  },
  "sharpshooter": {
    "title": "Crystal Quill",
    "tier": "Skilled",
    "art": "quill",
    "accent": "#b5b7fb",
    "shade": "38,36,72",
    "quote": "A single careful stroke is worth a hundred hurried ones.",
    "kural": 391
  },
  "speed-demon": {
    "title": "Windrunner",
    "tier": "Skilled",
    "art": "wind",
    "accent": "#86ddea",
    "shade": "18,51,69",
    "quote": "Find your rhythm, and let speed follow.",
    "kural": null
  },
  "on-fire": {
    "title": "Ember Keeper",
    "tier": "Advanced",
    "art": "flame",
    "accent": "#ffaf77",
    "shade": "69,31,20",
    "quote": "A flame stays alive because someone tends it every day.",
    "kural": 619
  },
  "century": {
    "title": "Storm Archivist",
    "tier": "Expert",
    "art": "storm",
    "accent": "#e0baff",
    "shade": "59,31,79",
    "quote": "The storm is not faster than the hands that know its rhythm.",
    "kural": 396
  },
  "iron-fingers": {
    "title": "Eternal Scribe",
    "tier": "Legendary",
    "art": "crown",
    "accent": "#f2d183",
    "shade": "63,43,11",
    "quote": "A month of small strokes can fill an entire codex.",
    "kural": 619
  }
} as const satisfies Partial<Record<BadgeId, { title: string; tier: string; art: string; accent: string; shade: string; quote: string; kural: number | null }>>;

export const KURALS = {
  "391": [
    "கற்க கசடறக் கற்பவை கற்றபின்",
    "நிற்க அதற்குத் தக.",
    "Learn thoroughly what is worth learning, then live by what you learn.",
    "https://www.tamilvu.org/ta/courses-diploma-d031-d0313-html-d0313112-42199"
  ],
  "392": [
    "எண்ணென்ப ஏனை எழுத்தென்ப இவ்விரண்டும்",
    "கண்ணென்ப வாழும் உயிர்க்கு.",
    "Numbers and letters are the two eyes of human life.",
    "https://www.tamilvu.org/library/tvk_books/thirukural_arabic.pdf#page=87"
  ],
  "396": [
    "தொட்டனைத் தூறும் மணற்கேணி மாந்தர்க்குக்",
    "கற்றனைத் தூறும் அறிவு.",
    "As water rises the deeper you dig a sandy well, knowledge grows the more you learn.",
    "https://www.tamilvu.org/ta/courses-degree-d031-d0312-html-d0312112-20241"
  ],
  "619": [
    "தெய்வத்தான் ஆகா தெனினும் முயற்சிதன்",
    "மெய்வருத்தக் கூலி தரும்.",
    "Even when fate stands in the way, effort yields its reward.",
    "https://www.tamilvu.org/slet/l2100/l2100pd1.jsp?auth_pub_id=35&bookid=31&pno=146"
  ]
} as const;

type CodexId = keyof typeof CODEX_CARDS;
export function getCodexCard(id: BadgeId) {
  return Object.prototype.hasOwnProperty.call(CODEX_CARDS, id) ? CODEX_CARDS[id as CodexId] : undefined;
}

export function getCodexKural(id: BadgeId, language: string) {
  const card = getCodexCard(id);
  return card?.kural && (language === 'ta' || id === 'tamil-typist')
    ? { number: card.kural, lines: KURALS[card.kural] }
    : null;
}
