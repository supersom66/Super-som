export interface MusicScore {
  title: string;
  genre: string;
  scale: string;
  bpm: number;
  instrumentLead: 'pad' | 'bell' | 'pluck' | 'lead' | string;
  drumStyle: 'electronic' | 'lofi' | 'cinematic' | 'ambient' | string;
  lyrics: string;
  chords: number[][];
  melody: Array<{ step: number; midi: number; durationSteps: number }>;
  bassline: Array<{ step: number; midi: number }>;
}

function midiToFreq(midi: number): number {
  const clamped = Math.max(24, Math.min(108, midi));
  return 440 * Math.pow(2, (clamped - 69) / 12);
}

function encodeWavFromAudioBuffer(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(
        offset,
        sample < 0 ? sample * 0x8000 : sample * 0x7fff,
        true
      );
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export async function synthesizeMusicToWav(
  score: MusicScore,
  targetDurationSeconds = 30,
  options?: {
    vocalAudioBase64?: string | null;
  }
): Promise<{
  blob: Blob;
  url: string;
  durationSeconds: number;
}> {
  const bpm = Math.max(66, Math.min(145, Number(score.bpm) || 104));
  const stepDur = 60 / bpm / 4; // 16th note
  const loopSteps = 32; // 2 bars
  const safeTarget = Math.max(10, Math.min(185, Number(targetDurationSeconds) || 30));
  const loopDuration = loopSteps * stepDur;
  const loops = Math.max(1, Math.ceil(safeTarget / loopDuration));
  const totalDuration = safeTarget;
  const sampleRate = safeTarget > 65 ? 22050 : 44100;

  let decodedVocal: AudioBuffer | null = null;
  if (options?.vocalAudioBase64) {
    try {
      const binary = atob(options.vocalAudioBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const decodeCtx = new AudioContext();
      try {
        decodedVocal = await decodeCtx.decodeAudioData(bytes.buffer.slice(0));
      } finally {
        await decodeCtx.close().catch(() => undefined);
      }
    } catch {
      decodedVocal = null;
    }
  }

  const ctx = new OfflineAudioContext(2, Math.ceil(totalDuration * sampleRate), sampleRate);

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.01, 0);
  master.gain.linearRampToValueAtTime(0.88, 0.8);
  master.gain.setValueAtTime(0.88, Math.max(0.85, totalDuration - 2.2));
  master.gain.linearRampToValueAtTime(0.001, totalDuration);
  master.connect(ctx.destination);

  // Duck instrumental slightly while vocals are singing
  const musicBus = ctx.createGain();
  const vocalStart = 4.2;
  const vocalEnd = decodedVocal
    ? Math.min(totalDuration - 4, vocalStart + decodedVocal.duration)
    : 0;
  if (decodedVocal && vocalEnd > vocalStart) {
    musicBus.gain.setValueAtTime(1.0, 0);
    musicBus.gain.setValueAtTime(1.0, Math.max(0, vocalStart - 0.5));
    musicBus.gain.linearRampToValueAtTime(0.62, vocalStart + 0.35);
    musicBus.gain.setValueAtTime(0.62, Math.max(vocalStart + 0.4, vocalEnd - 0.5));
    musicBus.gain.linearRampToValueAtTime(0.96, Math.min(totalDuration, vocalEnd + 0.8));

    const vocalSrc = ctx.createBufferSource();
    vocalSrc.buffer = decodedVocal;
    const vocalFilter = ctx.createBiquadFilter();
    vocalFilter.type = 'highpass';
    vocalFilter.frequency.setValueAtTime(95, vocalStart);
    const vocalGain = ctx.createGain();
    vocalGain.gain.setValueAtTime(0.01, vocalStart);
    vocalGain.gain.linearRampToValueAtTime(1.05, vocalStart + 0.25);
    vocalGain.gain.setValueAtTime(1.05, Math.max(vocalStart + 0.3, vocalEnd - 0.6));
    vocalGain.gain.linearRampToValueAtTime(0.001, Math.min(totalDuration, vocalEnd + 0.1));

    vocalSrc.connect(vocalFilter);
    vocalFilter.connect(vocalGain);
    vocalGain.connect(master);
    vocalSrc.start(vocalStart, 0, Math.max(0.1, vocalEnd - vocalStart));
  } else {
    musicBus.gain.setValueAtTime(0.95, 0);
  }
  musicBus.connect(master);

  // Noise buffer for snares & hats
  const noiseBuffer = ctx.createBuffer(1, Math.floor(sampleRate * 0.4), sampleRate);
  const noiseData = noiseBuffer.getChannelData(0);
  for (let i = 0; i < noiseData.length; i++) {
    noiseData[i] = Math.random() * 2 - 1;
  }

  const chords =
    Array.isArray(score.chords) && score.chords.length > 0
      ? score.chords
      : [
          [57, 60, 64],
          [53, 57, 60],
          [60, 64, 67],
          [55, 59, 62],
        ];

  // Schedule chords, bass, melody, and gentle arrangement dynamics across loops
  for (let loop = 0; loop < loops; loop++) {
    const isIntroOrOutro = loop === 0 || loop >= loops - 1;
    for (let barHalf = 0; barHalf < 2; barHalf++) {
      const startTime = (loop * loopSteps + barHalf * 16) * stepDur;
      if (startTime >= totalDuration) continue;
      const chordIdx = (loop * 2 + barHalf) % chords.length;
      const chordNotes = chords[chordIdx] ?? [57, 60, 64];
      const dur = Math.min(16 * stepDur, totalDuration - startTime);
      if (dur <= 0.05) continue;

      for (const midi of chordNotes) {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(midiToFreq(midi), startTime);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1050, startTime);

        gain.gain.setValueAtTime(0.0001, startTime);
        gain.gain.linearRampToValueAtTime(0.06, startTime + Math.min(0.16, dur * 0.4));
        gain.gain.setValueAtTime(0.055, Math.max(startTime + 0.01, startTime + dur - 0.18));
        gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(musicBus);

        osc.start(startTime);
        osc.stop(Math.min(totalDuration, startTime + dur + 0.02));
      }
    }

    // Bassline
    if (!isIntroOrOutro || loops <= 3) {
      for (const b of score.bassline ?? []) {
        const step = Math.max(0, Math.min(31, Number(b.step) || 0));
        const startTime = (loop * loopSteps + step) * stepDur;
        if (startTime >= totalDuration) continue;
        const dur = Math.min(stepDur * 2.5, totalDuration - startTime);
        if (dur <= 0.03) continue;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(midiToFreq(Number(b.midi) || 40), startTime);
        gain.gain.setValueAtTime(0.001, startTime);
        gain.gain.linearRampToValueAtTime(0.2, startTime + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
        osc.connect(gain);
        gain.connect(musicBus);
        osc.start(startTime);
        osc.stop(Math.min(totalDuration, startTime + dur + 0.02));
      }
    }

    // Lead melody
    const leadWave: OscillatorType =
      score.instrumentLead === 'bell'
        ? 'sine'
        : score.instrumentLead === 'lead'
          ? 'square'
          : 'triangle';

    for (const m of score.melody ?? []) {
      const step = Math.max(0, Math.min(31, Number(m.step) || 0));
      const durSteps = Math.max(1, Math.min(6, Number(m.durationSteps) || 2));
      const startTime = (loop * loopSteps + step) * stepDur;
      if (startTime >= totalDuration) continue;
      const dur = Math.min(durSteps * stepDur, totalDuration - startTime);
      if (dur <= 0.03) continue;

      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = leadWave;
      osc.frequency.setValueAtTime(midiToFreq(Number(m.midi) || 69), startTime);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2200, startTime);

      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.linearRampToValueAtTime(0.12, startTime + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(musicBus);

      osc.start(startTime);
      osc.stop(Math.min(totalDuration, startTime + dur + 0.02));
    }

    // Drums
    if (score.drumStyle !== 'ambient' && !isIntroOrOutro) {
      for (let s = 0; s < loopSteps; s++) {
        const t = (loop * loopSteps + s) * stepDur;
        if (t >= totalDuration - 0.05) break;
        if (s % 8 === 0 || (score.drumStyle === 'electronic' && (s === 10 || s === 26))) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(135, t);
          osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
          gain.gain.setValueAtTime(0.34, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
          osc.connect(gain);
          gain.connect(musicBus);
          osc.start(t);
          osc.stop(Math.min(totalDuration, t + 0.2));
        }
        if (s % 8 === 4) {
          const noise = ctx.createBufferSource();
          noise.buffer = noiseBuffer;
          const filter = ctx.createBiquadFilter();
          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(1600, t);
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.13, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
          noise.connect(filter);
          filter.connect(gain);
          gain.connect(musicBus);
          noise.start(t);
          noise.stop(Math.min(totalDuration, t + 0.13));
        }
        if (s % 2 === 0) {
          const noise = ctx.createBufferSource();
          noise.buffer = noiseBuffer;
          const filter = ctx.createBiquadFilter();
          filter.type = 'highpass';
          filter.frequency.setValueAtTime(6500, t);
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.038, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
          noise.connect(filter);
          filter.connect(gain);
          gain.connect(musicBus);
          noise.start(t);
          noise.stop(Math.min(totalDuration, t + 0.05));
        }
      }
    }
  }

  const rendered = await ctx.startRendering();
  const blob = encodeWavFromAudioBuffer(rendered);
  const url = URL.createObjectURL(blob);
  return { blob, url, durationSeconds: rendered.duration };
}
