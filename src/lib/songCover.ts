import { createSvgDataUrl, svgToPngDataUrl } from './imageRenderer';

function buildFallbackCoverSvg(mood: string): string {
  const low = mood.toLowerCase();
  const palette = low.includes('sad')
    ? {
        skyTop: '#070b1a',
        skyMid: '#141e3d',
        skyBottom: '#1f2b4d',
        glow: '#60a5fa',
        accent: '#93c5fd',
        hill1: '#0a1024',
        hill2: '#050814',
      }
    : low.includes('happy')
      ? {
          skyTop: '#1d1247',
          skyMid: '#7c2d73',
          skyBottom: '#f59e0b',
          glow: '#fde68a',
          accent: '#fb923c',
          hill1: '#2d1549',
          hill2: '#140b29',
        }
      : low.includes('love')
        ? {
            skyTop: '#1c0c24',
            skyMid: '#581c4f',
            skyBottom: '#be185d',
            glow: '#fda4af',
            accent: '#f472b6',
            hill1: '#270b2b',
            hill2: '#120516',
          }
        : {
            skyTop: '#080e26',
            skyMid: '#1b265c',
            skyBottom: '#312e81',
            glow: '#a5b4fc',
            accent: '#818cf8',
            hill1: '#0d1438',
            hill2: '#060a1e',
          };

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${palette.skyTop}"/>
        <stop offset="58%" stop-color="${palette.skyMid}"/>
        <stop offset="100%" stop-color="${palette.skyBottom}"/>
      </linearGradient>
      <radialGradient id="orb" cx="50%" cy="38%" r="36%">
        <stop offset="0%" stop-color="${palette.glow}" stop-opacity="0.95"/>
        <stop offset="45%" stop-color="${palette.accent}" stop-opacity="0.35"/>
        <stop offset="100%" stop-color="${palette.skyMid}" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="water" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${palette.hill1}" stop-opacity="0.7"/>
        <stop offset="100%" stop-color="${palette.hill2}" stop-opacity="1"/>
      </linearGradient>
    </defs>
    <rect width="1280" height="720" fill="url(#sky)"/>
    <circle cx="640" cy="270" r="290" fill="url(#orb)"/>
    <circle cx="640" cy="260" r="78" fill="${palette.glow}" opacity="0.88"/>
    <g fill="#ffffff" opacity="0.55">
      <circle cx="190" cy="110" r="2.2"/><circle cx="310" cy="72" r="1.8"/><circle cx="445" cy="145" r="2"/>
      <circle cx="840" cy="95" r="2.4"/><circle cx="980" cy="140" r="1.7"/><circle cx="1110" cy="88" r="2.2"/>
      <circle cx="145" cy="235" r="1.5"/><circle cx="1040" cy="245" r="1.8"/>
    </g>
    <path d="M0,495 Q220,410 470,475 T960,455 T1280,480 L1280,720 L0,720 Z" fill="${palette.hill1}"/>
    <path d="M0,555 Q310,505 640,545 T1280,535 L1280,720 L0,720 Z" fill="url(#water)"/>
    <ellipse cx="640" cy="595" rx="180" ry="18" fill="${palette.glow}" opacity="0.2"/>
    <ellipse cx="640" cy="635" rx="110" ry="10" fill="${palette.glow}" opacity="0.14"/>
  </svg>`;
}

export async function renderSongCoverImageUrl(
  coverSvg: string | undefined,
  mood: string
): Promise<string> {
  const candidateSvg =
    coverSvg && coverSvg.includes('<svg') ? coverSvg : buildFallbackCoverSvg(mood);
  try {
    const { pngDataUrl } = await svgToPngDataUrl(candidateSvg, 1280, 720);
    return pngDataUrl;
  } catch {
    try {
      const fallbackSvg = buildFallbackCoverSvg(mood);
      const { pngDataUrl } = await svgToPngDataUrl(fallbackSvg, 1280, 720);
      return pngDataUrl;
    } catch {
      return createSvgDataUrl(buildFallbackCoverSvg(mood));
    }
  }
}
