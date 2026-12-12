export interface VideoScene {
  heading: string;
  caption: string;
  mood: string;
}

export interface VideoPlan {
  title: string;
  motionStyle: 'nebula' | 'waves' | 'particles' | 'orbit' | 'grid' | string;
  bgStart: string;
  bgEnd: string;
  accentColor: string;
  glowColor: string;
  narration: string;
  scenes: VideoScene[];
}

function safeColor(hex: string | undefined, fallback: string): string {
  if (typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex.trim())) {
    return hex.trim();
  }
  return fallback;
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function renderVideoFromPlan(options: {
  plan: VideoPlan;
  voiceoverBase64: string | null;
  aspectRatio: '16:9' | '9:16';
  durationSeconds: number;
  previewCanvas?: HTMLCanvasElement | null;
  onProgress?: (pct: number) => void;
}): Promise<{ blob: Blob; url: string; actualDurationSeconds: number }> {
  const {
    plan,
    voiceoverBase64,
    aspectRatio,
    durationSeconds,
    previewCanvas,
    onProgress,
  } = options;

  const width = aspectRatio === '9:16' ? 720 : 1280;
  const height = aspectRatio === '9:16' ? 1280 : 720;
  const canvas = previewCanvas || document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is not available.');
  }

  const bgStart = safeColor(plan.bgStart, '#060918');
  const bgEnd = safeColor(plan.bgEnd, '#1E1B4B');
  const accent = safeColor(plan.accentColor, '#6366F1');
  const glow = safeColor(plan.glowColor, '#C084FC');
  const scenes =
    Array.isArray(plan.scenes) && plan.scenes.length > 0
      ? plan.scenes
      : [{ heading: plan.title || 'Super SOM Studio', caption: plan.narration || '', mood: 'Cosmic' }];

  const particles = Array.from({ length: 65 }, (_, i) => ({
    x: ((i * 197) % 1000) / 1000,
    y: ((i * 353) % 1000) / 1000,
    r: 1.5 + (i % 4) * 1.1,
    speed: 0.015 + (i % 5) * 0.008,
    phase: (i * 0.7) % (Math.PI * 2),
  }));

  const canvasStream = canvas.captureStream(30);
  let audioCtx: AudioContext | null = null;
  let audioSource: AudioBufferSourceNode | null = null;
  let totalDurationMs = Math.max(5000, durationSeconds * 1000);

  if (voiceoverBase64) {
    try {
      audioCtx = new AudioContext();
      const binary = atob(voiceoverBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const decoded = await audioCtx.decodeAudioData(bytes.buffer.slice(0));

      const dest = audioCtx.createMediaStreamDestination();
      audioSource = audioCtx.createBufferSource();
      audioSource.buffer = decoded;

      if (durationSeconds <= 5) {
        if (decoded.duration > 4.75) {
          audioSource.playbackRate.value = Math.min(
            1.35,
            Math.max(1, decoded.duration / 4.7)
          );
        }
        totalDurationMs = 5000;
      } else {
        totalDurationMs = Math.max(
          totalDurationMs,
          Math.ceil(decoded.duration * 1000) + 500
        );
      }

      audioSource.connect(dest);
      for (const track of dest.stream.getAudioTracks()) {
        canvasStream.addTrack(track);
      }
    } catch {
      audioCtx?.close().catch(() => undefined);
      audioCtx = null;
      audioSource = null;
    }
  }

  const mimeCandidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  const mimeType =
    mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
  const recorder = new MediaRecorder(canvasStream, {
    mimeType,
    videoBitsPerSecond: 2_800_000,
  });

  const recordedChunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) {
      recordedChunks.push(e.data);
    }
  };

  return new Promise((resolve, reject) => {
    recorder.onerror = () => {
      audioCtx?.close().catch(() => undefined);
      reject(new Error('Failed to record rendered video.'));
    };

    recorder.onstop = () => {
      audioCtx?.close().catch(() => undefined);
      const blob = new Blob(recordedChunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      onProgress?.(100);
      resolve({
        blob,
        url,
        actualDurationSeconds: Math.round(totalDurationMs / 100) / 10,
      });
    };

    recorder.start(250);
    if (audioSource && audioCtx) {
      if (audioCtx.state === 'suspended') {
        void audioCtx.resume();
      }
      audioSource.start(audioCtx.currentTime + 0.05);
    }

    const startTime = performance.now();

    const drawFrame = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / totalDurationMs, 1);
      onProgress?.(Math.min(99, Math.round(progress * 100)));

      const t = elapsed / 1000;
      const sceneIndex = Math.min(
        scenes.length - 1,
        Math.floor(progress * scenes.length)
      );
      const sceneProgress = progress * scenes.length - sceneIndex;
      const sceneAlpha =
        sceneProgress < 0.12
          ? sceneProgress / 0.12
          : sceneProgress > 0.88
            ? (1 - sceneProgress) / 0.12
            : 1;
      const activeScene = scenes[sceneIndex];

      // Background gradient
      const bgGrad = ctx.createLinearGradient(0, 0, width, height);
      bgGrad.addColorStop(0, bgStart);
      bgGrad.addColorStop(1, bgEnd);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Ambient glowing orbs
      const cx = width * (0.5 + 0.14 * Math.sin(t * 0.7));
      const cy = height * (0.42 + 0.1 * Math.cos(t * 0.55));
      const radial = ctx.createRadialGradient(cx, cy, 10, cx, cy, width * 0.45);
      radial.addColorStop(0, `${glow}55`);
      radial.addColorStop(0.45, `${accent}2A`);
      radial.addColorStop(1, 'transparent');
      ctx.fillStyle = radial;
      ctx.fillRect(0, 0, width, height);

      // Motion style layer
      ctx.save();
      if (plan.motionStyle === 'waves') {
        ctx.lineWidth = 2.5;
        for (let w = 0; w < 5; w++) {
          ctx.beginPath();
          ctx.strokeStyle = w % 2 === 0 ? `${accent}88` : `${glow}66`;
          for (let x = 0; x <= width; x += 24) {
            const y =
              height * (0.5 + (w - 2) * 0.06) +
              Math.sin(x * 0.008 + t * (1.2 + w * 0.25) + w) * (34 + w * 8);
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      } else if (plan.motionStyle === 'grid') {
        ctx.strokeStyle = `${accent}33`;
        ctx.lineWidth = 1;
        const step = 64;
        const offset = (t * 28) % step;
        for (let x = 0; x < width; x += step) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, height);
          ctx.stroke();
        }
        for (let y = offset; y < height; y += step) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(width, y);
          ctx.stroke();
        }
      } else {
        // Orbit / nebula rings
        ctx.translate(width / 2, height * 0.42);
        for (let r = 1; r <= 3; r++) {
          ctx.save();
          ctx.rotate(t * (0.25 * (r % 2 === 0 ? -1 : 1)));
          ctx.beginPath();
          ctx.strokeStyle = r === 1 ? `${glow}88` : `${accent}55`;
          ctx.lineWidth = r === 1 ? 4 : 2;
          ctx.arc(0, 0, (Math.min(width, height) * 0.16) * r, 0, Math.PI * 1.45);
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();

      // Floating particles
      for (const p of particles) {
        const px = ((p.x + t * p.speed * 0.4) % 1) * width;
        const py = ((p.y + Math.sin(t + p.phase) * 0.03 + 1) % 1) * height;
        ctx.beginPath();
        ctx.fillStyle = `${glow}AA`;
        ctx.arc(px, py, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Bottom scrim for legibility
      const scrim = ctx.createLinearGradient(0, height * 0.5, 0, height);
      scrim.addColorStop(0, 'transparent');
      scrim.addColorStop(1, 'rgba(3, 5, 16, 0.85)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, height * 0.5, width, height * 0.5);

      // Top brand mark
      ctx.save();
      ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
      ctx.font = `600 ${aspectRatio === '9:16' ? 20 : 18}px "Outfit", sans-serif`;
      ctx.fillText('P I T A   S T U D I O', width * 0.06, height * 0.08);

      // Scene heading + caption
      ctx.globalAlpha = Math.max(0.15, Math.min(1, sceneAlpha));
      const padX = width * 0.07;
      const maxTextWidth = width * 0.86;

      ctx.fillStyle = '#FFFFFF';
      const headingSize = aspectRatio === '9:16' ? 46 : 48;
      ctx.font = `700 ${headingSize}px "Outfit", sans-serif`;
      const headingLines = wrapLines(ctx, activeScene.heading, maxTextWidth);
      let cursorY = height * (aspectRatio === '9:16' ? 0.66 : 0.68);
      for (const line of headingLines.slice(0, 2)) {
        ctx.fillText(line, padX, cursorY);
        cursorY += headingSize * 1.18;
      }

      ctx.fillStyle = 'rgba(226, 232, 240, 0.92)';
      const capSize = aspectRatio === '9:16' ? 26 : 24;
      ctx.font = `400 ${capSize}px "Plus Jakarta Sans", sans-serif`;
      const capLines = wrapLines(ctx, activeScene.caption, maxTextWidth);
      cursorY += 8;
      for (const line of capLines.slice(0, 3)) {
        ctx.fillText(line, padX, cursorY);
        cursorY += capSize * 1.4;
      }
      ctx.restore();

      // Subtle progress bar at bottom edge
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(0, height - 5, width, 5);
      ctx.fillStyle = accent;
      ctx.fillRect(0, height - 5, width * progress, 5);

      if (elapsed < totalDurationMs) {
        requestAnimationFrame(drawFrame);
      } else {
        recorder.stop();
      }
    };

    requestAnimationFrame(drawFrame);
  });
}
