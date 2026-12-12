import { useId } from 'react';

interface FitaOrbProps {
  size?: number;
  isThinking?: boolean;
  className?: string;
}

export function FitaOrb({
  size = 32,
  isThinking = false,
  className = '',
}: FitaOrbProps) {
  const uid = useId().replace(/:/g, '');
  const gradPrimary = `fita-grad-primary-${uid}`;
  const gradSecondary = `fita-grad-secondary-${uid}`;
  const glowId = `fita-glow-${uid}`;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <div
        className="absolute inset-0 rounded-full blur-md transition-opacity duration-300"
        style={{
          background:
            'radial-gradient(circle, rgba(99,102,241,0.45) 0%, rgba(139,92,246,0.25) 55%, transparent 75%)',
          opacity: isThinking ? 0.95 : 0.55,
        }}
      />
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative"
      >
        <defs>
          <linearGradient id={gradPrimary} x1="10" y1="10" x2="90" y2="90" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="38%" stopColor="#4F46E5" />
            <stop offset="72%" stopColor="#8B5CF6" />
            <stop offset="100%" stopColor="#C084FC" />
          </linearGradient>
          <linearGradient id={gradSecondary} x1="88" y1="14" x2="14" y2="86" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#60A5FA" />
            <stop offset="50%" stopColor="#7C3AED" />
            <stop offset="100%" stopColor="#312E81" />
          </linearGradient>
          <filter id={glowId} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <g className={isThinking ? 'fita-orb-spin-fast origin-center' : 'fita-orb-spin origin-center'} style={{ transformOrigin: '50px 50px' }}>
          <circle
            cx="50"
            cy="50"
            r="38"
            stroke={`url(#${gradPrimary})`}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray="190 48"
            filter={`url(#${glowId})`}
          />
        </g>

        <g className="fita-orb-spin-reverse origin-center" style={{ transformOrigin: '50px 50px' }}>
          <circle
            cx="50"
            cy="50"
            r="27"
            stroke={`url(#${gradSecondary})`}
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray="115 55"
            opacity="0.88"
          />
        </g>

        <circle
          cx="50"
          cy="50"
          r="9"
          fill={`url(#${gradPrimary})`}
          opacity={isThinking ? 1 : 0.85}
        />
      </svg>
    </div>
  );
}
