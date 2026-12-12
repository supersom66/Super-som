export interface PhotoEditSpec {
  brightness: number;
  contrast: number;
  saturate: number;
  warmth: number;
  clarity: number;
  vignette: number;
  glow: number;
  hueRotate: number;
  sepia: number;
  accentColor: string;
  overlaySvg?: string;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image data.'));
    img.src = src;
  });
}

function normalizeSvgDimensions(svgMarkup: string, width: number, height: number): string {
  let clean = svgMarkup.replace(/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)/g, '&amp;').trim();
  if (!/xmlns=/.test(clean)) {
    clean = clean.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  if (!/viewBox=/.test(clean)) {
    clean = clean.replace('<svg', `<svg viewBox="0 0 ${width} ${height}"`);
  }
  return clean;
}

export async function svgToPngDataUrl(
  svgMarkup: string,
  width: number,
  height: number
): Promise<{ pngDataUrl: string; base64: string }> {
  const safeSvg = normalizeSvgDimensions(svgMarkup, width, height);
  const svgBlob = new Blob([safeSvg], {
    type: 'image/svg+xml;charset=utf-8',
  });
  const blobUrl = URL.createObjectURL(svgBlob);

  try {
    let img: HTMLImageElement;
    try {
      img = await loadImageElement(blobUrl);
    } catch {
      const fallbackDataUrl = createSvgDataUrl(safeSvg);
      img = await loadImageElement(fallbackDataUrl);
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);

    const pngDataUrl = canvas.toDataURL('image/png', 1.0);
    const commaIdx = pngDataUrl.indexOf(',');
    const base64 = commaIdx === -1 ? '' : pngDataUrl.slice(commaIdx + 1);
    return { pngDataUrl, base64 };
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

export function createSvgDataUrl(svgMarkup: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
}

function applyFastSharpen(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  amount: number
) {
  if (amount <= 0.05 || width * height > 2_600_000) return;

  const imgData = ctx.getImageData(0, 0, width, height);
  const src = imgData.data;
  const out = new Uint8ClampedArray(src);
  const strength = Math.min(0.65, amount * 0.55);

  for (let y = 1; y < height - 1; y++) {
    const rowOffset = y * width;
    for (let x = 1; x < width - 1; x++) {
      const i = (rowOffset + x) * 4;
      const top = i - width * 4;
      const bottom = i + width * 4;
      const left = i - 4;
      const right = i + 4;

      for (let c = 0; c < 3; c++) {
        const center = src[i + c];
        const blur =
          (src[top + c] + src[bottom + c] + src[left + c] + src[right + c]) * 0.25;
        out[i + c] = center + (center - blur) * strength;
      }
    }
  }

  imgData.data.set(out);
  ctx.putImageData(imgData, 0, 0);
}

export async function renderEditedPhotoDataUrl(
  sourceDataUrl: string,
  spec: PhotoEditSpec,
  maxDimension = 2048
): Promise<{ pngDataUrl: string; base64: string; width: number; height: number }> {
  const sourceImg = await loadImageElement(sourceDataUrl);
  const natW = sourceImg.naturalWidth || 1024;
  const natH = sourceImg.naturalHeight || 1024;

  const scale =
    Math.max(natW, natH) < maxDimension
      ? Math.min(2.2, maxDimension / Math.max(natW, natH))
      : maxDimension / Math.max(natW, natH);

  const width = Math.max(256, Math.round(natW * scale));
  const height = Math.max(256, Math.round(natH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const filterParts = [
    `brightness(${spec.brightness.toFixed(2)})`,
    `contrast(${spec.contrast.toFixed(2)})`,
    `saturate(${spec.saturate.toFixed(2)})`,
    `hue-rotate(${Math.round(spec.hueRotate)}deg)`,
    `sepia(${spec.sepia.toFixed(2)})`,
  ];
  ctx.filter = filterParts.join(' ');
  ctx.drawImage(sourceImg, 0, 0, width, height);
  ctx.filter = 'none';

  // Warmth / Cool color grading pass
  if (Math.abs(spec.warmth) > 1) {
    ctx.save();
    ctx.globalCompositeOperation = spec.warmth > 0 ? 'soft-light' : 'color';
    ctx.globalAlpha = Math.min(0.28, Math.abs(spec.warmth) / 110);
    ctx.fillStyle = spec.warmth > 0 ? '#ffb347' : '#38bdf8';
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // Dreamy HD bloom glow
  if (spec.glow > 0.02) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = Math.min(0.35, spec.glow);
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.38,
      width * 0.04,
      width * 0.5,
      height * 0.45,
      Math.max(width, height) * 0.72
    );
    grad.addColorStop(0, spec.accentColor || '#ffffff');
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // Crisp clarity unsharp pass (kept fast)
  if (spec.clarity > 0.05) {
    applyFastSharpen(ctx, width, height, spec.clarity);
  }

  // Optional AI SVG lighting/bokeh overlay
  if (spec.overlaySvg && spec.overlaySvg.includes('<svg')) {
    try {
      const normalizedOverlay = normalizeSvgDimensions(spec.overlaySvg, 1000, 1000);
      const overlayUrl = createSvgDataUrl(normalizedOverlay);
      const overlayImg = await loadImageElement(overlayUrl);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.85;
      ctx.drawImage(overlayImg, 0, 0, width, height);
      ctx.restore();
    } catch {
      // Ignore invalid overlay SVG safely
    }
  }

  // Cinematic vignette
  if (spec.vignette > 0.02) {
    ctx.save();
    const vig = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      Math.min(width, height) * 0.3,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.75
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(2,4,14,${Math.min(0.75, spec.vignette)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  const pngDataUrl = canvas.toDataURL('image/png', 1.0);
  const commaIdx = pngDataUrl.indexOf(',');
  const base64 = commaIdx === -1 ? '' : pngDataUrl.slice(commaIdx + 1);
  return { pngDataUrl, base64, width, height };
}
