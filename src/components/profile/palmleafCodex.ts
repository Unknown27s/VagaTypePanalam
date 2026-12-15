import type { BadgeId } from '@/engine/gamification';

export const ACHIEVEMENT_LEVELS = ['தொடக்க நிலை', 'திறன் நிலை', 'மேம்பட்ட நிலை', 'நிபுணர் நிலை', 'காவிய நிலை'] as const;
export const ACHIEVEMENT_CARDS = {
  "first-steps": {
    "title": "மந்திரச் சீடர்",
    "tier": 0,
    "mission": "முதல் தட்டச்சுப் பயிற்சியை முடிக்கவும்.",
    "art": "rune",
    "accent": "#a75441",
    "reading": 391
  },
  "tamil-typist": {
    "title": "தமிழ் எழுத்தாளர்",
    "tier": 0,
    "mission": "ஐந்து தமிழ்த் தட்டச்சுப் பயிற்சிகளை முடிக்கவும்.",
    "art": "scroll",
    "accent": "#915744",
    "reading": 392
  },
  "sharpshooter": {
    "title": "படிக எழுத்தாணி",
    "tier": 1,
    "mission": "ஒரு பயிற்சியில் 100% துல்லியத்தைப் பெறவும்.",
    "art": "quill",
    "accent": "#65537e",
    "reading": 391
  },
  "speed-demon": {
    "title": "காற்றோடி",
    "tier": 1,
    "mission": "நிமிடத்திற்கு 50 சொற்கள் என்ற வேகத்தை எட்டவும்.",
    "art": "wind",
    "accent": "#316573",
    "reading": [
      "Find your rhythm, and let speed follow.",
      "உங்கள் தாளத்தைக் கண்டறியுங்கள்; வேகம் தானாக வரும்."
    ]
  },
  "on-fire": {
    "title": "தணல் காவலர்",
    "tier": 2,
    "mission": "தொடர்ந்து 7 நாட்கள் பயிற்சி செய்யவும்.",
    "art": "flame",
    "accent": "#a64b36",
    "reading": 619
  },
  "century": {
    "title": "புயல் சுவடிக் காப்பாளர்",
    "tier": 3,
    "mission": "நிமிடத்திற்கு 100 சொற்கள் என்ற வேகத்தை எட்டவும்.",
    "art": "storm",
    "accent": "#654881",
    "reading": 396
  },
  "iron-fingers": {
    "title": "காலம் வென்ற எழுத்தாளர்",
    "tier": 4,
    "mission": "தொடர்ந்து 30 நாட்கள் பயிற்சி செய்யவும்.",
    "art": "crown",
    "accent": "#89642d",
    "reading": 619
  },
  "scholar": {
    "title": "ஓலை அறிஞர்",
    "tier": 1,
    "mission": "10 பாடங்களை முடிக்கவும்.",
    "art": "book",
    "accent": "#796238",
    "reading": 396
  },
  "marathon": {
    "title": "மணற்கடிகாரப் பயணி",
    "tier": 2,
    "mission": "மொத்தம் 60 நிமிடங்கள் பயிற்சி செய்யவும்.",
    "art": "glass",
    "accent": "#94624b",
    "reading": 619
  },
  "comeback-king": {
    "title": "மீண்டெழும் பறவை",
    "tier": 1,
    "mission": "7 நாட்கள் இடைவெளிக்குப் பிறகு மீண்டும் பயிற்சி செய்யவும்.",
    "art": "phoenix",
    "accent": "#a24c4c",
    "reading": 666
  },
  "speed-breaker": {
    "title": "இடியின் தூதர்",
    "tier": 3,
    "mission": "நிமிடத்திற்கு 75 சொற்கள் என்ற வேகத்தை எட்டவும்.",
    "art": "herald",
    "accent": "#445f86",
    "reading": [
      "Let rhythm lead; thunder will follow.",
      "தாளம் வழிகாட்டட்டும்; இடி பின்னால் வரும்."
    ]
  },
  "word-machine": {
    "title": "மந்திர எழுத்துச் சிற்பி",
    "tier": 2,
    "mission": "மொத்தம் 5,000 எழுத்துகளைத் தட்டச்சு செய்யவும்.",
    "art": "forge",
    "accent": "#376e64",
    "reading": [
      "A thousand small strokes can forge something lasting.",
      "ஆயிரம் சிறு தட்டல்கள் நிலைத்த படைப்பை உருவாக்கும்."
    ]
  }
} as const satisfies Partial<Record<BadgeId,{title:string;tier:number;mission:string;art:string;accent:string;reading:number|readonly [string,string]}>>;
export const ACHIEVEMENT_ART = {
  "rune": "M64 29 88 66 64 104 40 66Z M64 44 75 66 64 85 53 66Z",
  "quill": "M31 91c9-38 29-54 69-59-9 35-28 59-57 55m-12 19 58-63m-40 33 25-3m-13-10 2-13",
  "wind": "M26 57h57c15 0 17-17 4-17-5 0-9 3-9 7 M22 69h74c12 0 14 14 2 16-5 0-9-2-10-6 M33 81h40c14 0 12 16 1 16-5 0-7-3-7-6",
  "flame": "M65 33c6 16-6 20 4 35 6-6 8-10 8-14 18 18 19 44-12 46-29 1-37-23-21-43 0 8 3 13 8 15 4-9 1-19 13-39Z M63 82c13 9 8 16 1 16-9 0-10-9-1-16Z",
  "storm": "M67 32 42 72h20l-5 30 29-47H66Z M29 53 18 65m80 21 10-11",
  "crown": "M32 51 52 66l12-22 13 22 19-15-8 38H40Z M40 80h48m-27-6 3-4 4 4-4 4Z",
  "book": "M64 42Q42 26 25 36v58q18-8 39 7 21-15 39-7V36Q84 27 64 42Zm0 0v59m-30-50q13-4 22 3m-22 9q13-4 22 3m16-12q12-7 22-3m-22 15q12-7 22-3 M64 22v10m-5-5h10",
  "glass": "M39 24h50v9H39z M39 97h50v9H39z M44 33q0 16 18 31-18 14-18 33m40-64q0 16-18 31 18 14 18 33 M50 51h29m-16 18v12m-13 15 14-12 14 12",
  "phoenix": "M64 94c-9 0-20-7-24-17-13 0-21-11-21-28 8 9 14 11 26 9-8-8-13-18-10-31 2 11 19 18 29 32 10-14 27-21 29-32 3 13-2 23-10 31 12 2 18 0 26-9 0 17-8 28-21 28-4 10-15 17-24 17Zm0-35q-7-11 3-16l9 4-8 7m-4 33q-14 9-9 22 4-7 9-10 5 3 9 10 5-13-9-22Z",
  "herald": "M27 86 39 65l44-23 11 20-43 24-24 2Zm55-42 7-9q4-5 9 1l10 21q3 6-4 7l-10 1 M48 71q14-3 19 6m-26 1-8-9m58-43 11-9m-3 26 13-3m-11 18 12 6 M51 90l9 9-9 11-8-8Z",
  "forge": "M24 63h78q-5 15-29 17l-5 10h15v10H45V90h13l-2-10Q36 81 24 63Zm15 3 8 11m27-40 13-14 15 14L88 52Zm5 9L60 65 M42 37v14m-7-7h14m-22 9 5 6"
} as const;
export const ACHIEVEMENT_KURALS = {
  "391": [
    "கற்க கசடறக் கற்பவை கற்றபின்",
    "நிற்க அதற்குத் தக.",
    "கற்க வேண்டியவற்றைத் தெளிவாகக் கற்று, கற்றபடி வாழ வேண்டும்.",
    "https://www.tamilvu.org/ta/courses-diploma-d031-d0313-html-d0313112-42199"
  ],
  "392": [
    "எண்ணென்ப ஏனை எழுத்தென்ப இவ்விரண்டும்",
    "கண்ணென்ப வாழும் உயிர்க்கு.",
    "எண்ணும் எழுத்தும் மனித வாழ்வின் இரு கண்கள் போன்றவை.",
    "https://www.tamilvu.org/library/tvk_books/thirukural_arabic.pdf#page=87"
  ],
  "396": [
    "தொட்டனைத் தூறும் மணற்கேணி மாந்தர்க்குக்",
    "கற்றனைத் தூறும் அறிவு.",
    "மணற்கேணியைத் தோண்டத் தோண்ட நீர் ஊறுவது போல, கற்கக் கற்க அறிவு வளரும்.",
    "https://www.tamilvu.org/ta/courses-degree-d031-d0312-html-d0312112-20241"
  ],
  "619": [
    "தெய்வத்தான் ஆகா தெனினும் முயற்சிதன்",
    "மெய்வருத்தக் கூலி தரும்.",
    "விதி துணை நிற்காவிட்டாலும், உழைப்புக்கு உரிய பலன் கிடைக்கும்.",
    "https://www.tamilvu.org/slet/l2100/l2100pd1.jsp?auth_pub_id=35&bookid=31&pno=146"
  ],
  "666": [
    "எண்ணிய எண்ணியாங்கு எய்துப எண்ணியார்",
    "திண்ணியர் ஆகப்பெறின்.",
    "உறுதியுடன் செயல்பட்டால், நினைத்ததை நினைத்தபடியே அடையலாம்.",
    "https://www.tamilvu.org/slet/l2100/l2100pat.jsp?book_id=31&song_no=666"
  ]
} as const;

export function getAchievementCard(id: BadgeId) {
  return Object.prototype.hasOwnProperty.call(ACHIEVEMENT_CARDS, id)
    ? ACHIEVEMENT_CARDS[id as keyof typeof ACHIEVEMENT_CARDS] : undefined;
}
export function getAchievementReading(id: BadgeId) {
  const card = getAchievementCard(id);
  if (!card) return null;
  if (typeof card.reading === 'number') {
    const [first, second, meaning, source] = ACHIEVEMENT_KURALS[card.reading];
    return { type: 'kural' as const, number: card.reading, first, second, meaning, source };
  }
  return { type: 'quote' as const, quote: card.reading[0], meaning: card.reading[1] };
}
