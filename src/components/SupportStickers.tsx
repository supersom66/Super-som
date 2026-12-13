import type { ReactNode } from 'react';

export interface StickerDef {
  id: string;
  label: string;
  bgFrom: string;
  bgTo: string;
  badgeText: string;
  renderGraphic: () => ReactNode;
}

export const WHATSAPP_EMOJI_GROUPS: Array<{ label: string; emojis: string[] }> = [
  {
    label: 'Smileys',
    emojis: [
      '😀', '😃', '😄', '😁', '😂', '🤣', '😊', '😇',
      '🥰', '😍', '🤩', '😘', '😋', '😎', '🥳', '🤗',
      '🤔', '😌', '😔', '😢', '😭', '😤', '🤯', '😴',
    ],
  },
  {
    label: 'Gestures',
    emojis: [
      '👍', '👎', '👌', '✌️', '🤞', '🤝', '👏', '🙌',
      '🙏', '💪', '👋', '🫶', '🫡', '✍️', '☝️', '👉',
    ],
  },
  {
    label: 'Hearts & Vibe',
    emojis: [
      '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍',
      '💖', '💯', '🔥', '✨', '⭐', '🎉', '🎊', '👑',
      '🎵', '🎶', '🎧', '📸', '🎬', '📄', '✅', '🚀',
    ],
  },
];

export const SUPPORT_STICKERS: StickerDef[] = [
  {
    id: 'som_hi',
    label: 'Salam / Hi',
    bgFrom: '#0ea5e9',
    bgTo: '#2563eb',
    badgeText: 'SALAM!',
    renderGraphic: () => (
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-md">
        <defs>
          <linearGradient id="stHi" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#4f46e5" />
          </linearGradient>
        </defs>
        <circle cx="60" cy="56" r="40" fill="url(#stHi)" stroke="#ffffff" strokeWidth="4" />
        <circle cx="47" cy="48" r="4.5" fill="#ffffff" />
        <circle cx="73" cy="48" r="4.5" fill="#ffffff" />
        <path d="M44 63 Q60 77 76 63" fill="none" stroke="#ffffff" strokeWidth="4.5" strokeLinecap="round" />
        <rect x="24" y="88" width="72" height="22" rx="11" fill="#facc15" stroke="#ffffff" strokeWidth="2.5" />
        <text x="60" y="103" textAnchor="middle" fontSize="11" fontWeight="900" fill="#0f172a">
          SALAM!
        </text>
      </svg>
    ),
  },
  {
    id: 'som_thumbsup',
    label: 'Done / OK',
    bgFrom: '#10b981',
    bgTo: '#059669',
    badgeText: 'DONE ✓',
    renderGraphic: () => (
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-md">
        <defs>
          <linearGradient id="stOk" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#34d399" />
            <stop offset="100%" stopColor="#059669" />
          </linearGradient>
        </defs>
        <circle cx="60" cy="54" r="39" fill="url(#stOk)" stroke="#ffffff" strokeWidth="4" />
        <path
          d="M42 56 L55 68 L80 40"
          fill="none"
          stroke="#ffffff"
          strokeWidth="8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="24" y="88" width="72" height="22" rx="11" fill="#ffffff" />
        <text x="60" y="103" textAnchor="middle" fontSize="11" fontWeight="900" fill="#065f46">
          ALL SET!
        </text>
      </svg>
    ),
  },
  {
    id: 'som_love',
    label: 'Love',
    bgFrom: '#f43f5e',
    bgTo: '#db2777',
    badgeText: 'LOVE',
    renderGraphic: () => (
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-md">
        <defs>
          <linearGradient id="stLove" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fb7185" />
            <stop offset="100%" stopColor="#e11d48" />
          </linearGradient>
        </defs>
        <path
          d="M60 96 C26 74 16 52 16 37 C16 22 28 13 41 13 C50 13 56 18 60 24 C64 18 70 13 79 13 C92 13 104 22 104 37 C104 52 94 74 60 96 Z"
          fill="url(#stLove)"
          stroke="#ffffff"
          strokeWidth="4"
        />
        <circle cx="44" cy="40" r="4" fill="#ffffff" />
        <circle cx="76" cy="40" r="4" fill="#ffffff" />
        <path d="M48 54 Q60 64 72 54" fill="none" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'som_fire',
    label: 'Super',
    bgFrom: '#f97316',
    bgTo: '#dc2626',
    badgeText: 'SUPER!',
    renderGraphic: () => (
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-md">
        <defs>
          <linearGradient id="stFire" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fde047" />
            <stop offset="55%" stopColor="#f97316" />
            <stop offset="100%" stopColor="#dc2626" />
          </linearGradient>
        </defs>
        <path
          d="M62 12 C76 30 96 42 94 69 C92 90 78 103 60 103 C40 103 26 89 26 68 C26 49 38 38 45 27 C47 36 53 40 53 40 C53 26 57 18 62 12 Z"
          fill="url(#stFire)"
          stroke="#ffffff"
          strokeWidth="4"
        />
        <rect x="22" y="88" width="76" height="22" rx="11" fill="#0f172a" stroke="#ffffff" strokeWidth="2.5" />
        <text x="60" y="103" textAnchor="middle" fontSize="11" fontWeight="900" fill="#fde047">
          SUPER SOM
        </text>
      </svg>
    ),
  },
  {
    id: 'som_pray',
    label: 'Shukriya',
    bgFrom: '#8b5cf6',
    bgTo: '#6366f1',
    badgeText: 'THANKS',
    renderGraphic: () => (
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-md">
        <circle cx="60" cy="54" r="39" fill="#6366f1" stroke="#ffffff" strokeWidth="4" />
        <path d="M40 58 Q60 28 60 28 Q60 28 80 58 L70 76 L50 76 Z" fill="#fde68a" stroke="#ffffff" strokeWidth="3" />
        <line x1="60" y1="29" x2="60" y2="75" stroke="#b45309" strokeWidth="2.5" />
        <rect x="20" y="88" width="80" height="22" rx="11" fill="#ffffff" />
        <text x="60" y="103" textAnchor="middle" fontSize="10.5" fontWeight="900" fill="#4338ca">
          SHUKRIYA
        </text>
      </svg>
    ),
  },
  {
    id: 'som_crown',
    label: 'Pro VIP',
    bgFrom: '#eab308',
    bgTo: '#b45309',
    badgeText: 'PRO VIP',
    renderGraphic: () => (
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-md">
        <path
          d="M20 78 L16 34 L42 54 L60 24 L78 54 L104 34 L100 78 Z"
          fill="#facc15"
          stroke="#ffffff"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <rect x="20" y="88" width="80" height="22" rx="11" fill="#1e1b4b" stroke="#facc15" strokeWidth="2.5" />
        <text x="60" y="103" textAnchor="middle" fontSize="11" fontWeight="900" fill="#fef08a">
          PRO ACTIVE
        </text>
      </svg>
    ),
  },
  {
    id: 'som_laugh',
    label: 'Haha',
    bgFrom: '#f59e0b',
    bgTo: '#ea580c',
    badgeText: 'HAHA!',
    renderGraphic: () => (
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-md">
        <circle cx="60" cy="54" r="39" fill="#fbbf24" stroke="#ffffff" strokeWidth="4" />
        <path d="M40 44 L48 49 L40 54" fill="none" stroke="#1e293b" strokeWidth="4" strokeLinecap="round" />
        <path d="M80 44 L72 49 L80 54" fill="none" stroke="#1e293b" strokeWidth="4" strokeLinecap="round" />
        <path d="M40 60 Q60 82 80 60 Z" fill="#ffffff" stroke="#1e293b" strokeWidth="3" />
        <rect x="26" y="88" width="68" height="22" rx="11" fill="#ffffff" />
        <text x="60" y="103" textAnchor="middle" fontSize="11" fontWeight="900" fill="#c2410c">
          HAHAHA!
        </text>
      </svg>
    ),
  },
  {
    id: 'som_100',
    label: '100% Real',
    bgFrom: '#06b6d4',
    bgTo: '#0284c7',
    badgeText: '100%',
    renderGraphic: () => (
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-md">
        <rect x="16" y="18" width="88" height="68" rx="20" fill="#0284c7" stroke="#ffffff" strokeWidth="4" />
        <text x="60" y="61" textAnchor="middle" fontSize="34" fontWeight="900" fill="#ffffff">
          100%
        </text>
        <rect x="22" y="88" width="76" height="22" rx="11" fill="#22d3ee" stroke="#ffffff" strokeWidth="2.5" />
        <text x="60" y="103" textAnchor="middle" fontSize="10.5" fontWeight="900" fill="#083344">
          VERIFIED
        </text>
      </svg>
    ),
  },
  {
    id: 'som_party',
    label: 'Congrats',
    bgFrom: '#ec4899',
    bgTo: '#8b5cf6',
    badgeText: 'CONGRATS',
    renderGraphic: () => (
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-md">
        <polygon points="30,84 48,26 88,66" fill="#f472b6" stroke="#ffffff" strokeWidth="4" strokeLinejoin="round" />
        <circle cx="78" cy="28" r="6" fill="#fde047" />
        <circle cx="94" cy="44" r="5" fill="#34d399" />
        <circle cx="62" cy="18" r="5" fill="#38bdf8" />
        <rect x="18" y="88" width="84" height="22" rx="11" fill="#ffffff" />
        <text x="60" y="103" textAnchor="middle" fontSize="10" fontWeight="900" fill="#9d174d">
          MUBARAK!
        </text>
      </svg>
    ),
  },
  {
    id: 'som_music',
    label: 'Music',
    bgFrom: '#7c3aed',
    bgTo: '#2563eb',
    badgeText: 'VIBE',
    renderGraphic: () => (
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-md">
        <circle cx="60" cy="54" r="39" fill="#4f46e5" stroke="#ffffff" strokeWidth="4" />
        <path d="M50 68 V34 L78 28 V62" fill="none" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="44" cy="68" r="8" fill="#38bdf8" stroke="#ffffff" strokeWidth="3" />
        <circle cx="72" cy="62" r="8" fill="#38bdf8" stroke="#ffffff" strokeWidth="3" />
        <rect x="24" y="88" width="72" height="22" rx="11" fill="#ffffff" />
        <text x="60" y="103" textAnchor="middle" fontSize="10.5" fontWeight="900" fill="#312e81">
          MUSIC ON
        </text>
      </svg>
    ),
  },
  {
    id: 'som_sad',
    label: 'Wait / Sad',
    bgFrom: '#475569',
    bgTo: '#1e293b',
    badgeText: 'PLEASE',
    renderGraphic: () => (
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-md">
        <circle cx="60" cy="54" r="39" fill="#334155" stroke="#ffffff" strokeWidth="4" />
        <circle cx="46" cy="48" r="4.5" fill="#ffffff" />
        <circle cx="74" cy="48" r="4.5" fill="#ffffff" />
        <path d="M44 70 Q60 58 76 70" fill="none" stroke="#ffffff" strokeWidth="4.5" strokeLinecap="round" />
        <circle cx="46" cy="59" r="3.5" fill="#38bdf8" />
        <rect x="24" y="88" width="72" height="22" rx="11" fill="#e2e8f0" />
        <text x="60" y="103" textAnchor="middle" fontSize="10.5" fontWeight="900" fill="#0f172a">
          HELP PLS
        </text>
      </svg>
    ),
  },
  {
    id: 'som_goodnight',
    label: 'Allah Hafiz',
    bgFrom: '#0f172a',
    bgTo: '#312e81',
    badgeText: 'BYE!',
    renderGraphic: () => (
      <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-md">
        <circle cx="60" cy="54" r="39" fill="#1e1b4b" stroke="#ffffff" strokeWidth="4" />
        <path d="M68 28 A22 22 0 1 0 84 64 A17 17 0 1 1 68 28 Z" fill="#fde047" />
        <circle cx="78" cy="36" r="3" fill="#ffffff" />
        <rect x="16" y="88" width="88" height="22" rx="11" fill="#38bdf8" stroke="#ffffff" strokeWidth="2.5" />
        <text x="60" y="103" textAnchor="middle" fontSize="10" fontWeight="900" fill="#082f49">
          ALLAH HAFIZ
        </text>
      </svg>
    ),
  },
];

export function SupportStickerArt({ stickerId }: { stickerId?: string }) {
  const found =
    SUPPORT_STICKERS.find((s) => s.id === stickerId) || SUPPORT_STICKERS[0];
  return <div className="h-28 w-28 select-none">{found.renderGraphic()}</div>;
}
