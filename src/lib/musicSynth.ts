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
  targetDurationSeconds = 30
): Promise<{
  blob: Blob;
  url: string;
  durationSeconds: number;
}> {
  const bpm = Math.max(68, Math.min(145, Number(score.bpm) || 104));
  const stepDur = 60 / bpm / 4; // 16th note
  const loopSteps = 32; // 2 bars
  const safeTarget = Math.max(10, Math.min(120, Number(targetDurationSeconds) || 30));
  const loopDuration = loopSteps * stepDur;
  const loops = Math.max(1, Math.ceil(safeTarget / loopDuration));
  const totalDuration = safeTarget;
  const sampleRate = 44100;

  const ctx = new OfflineAudioContext(2, Math.ceil(totalDuration * sampleRate), sampleRate);

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.85, 0);
  master.gain.setValueAtTime(0.85, Math.max(0, totalDuration - 1.5));
  master.gain.linearRampToValueAtTime(0.001, totalDuration);
  master.connect(ctx.destination);

  // Noise buffer for snares & hats
  const noiseBuffer = ctx.createBuffer(1, sampleRate * 0.4, sampleRate);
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

  // Schedule chords (2 bars = 32 steps, each chord lasts 16 steps across loops)
  for (let loop = 0; loop < loops; loop++) {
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
        filter.frequency.setValueAtTime(1100, startTime);

        gain.gain.setValueAtTime(0.0001, startTime);
        gain.gain.linearRampToValueAtTime(0.065, startTime + Math.min(0.14, dur * 0.4));
        gain.gain.setValueAtTime(0.06, Math.max(startTime + 0.01, startTime + dur - 0.18));
        gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(master);

        osc.start(startTime);
        osc.stop(Math.min(totalDuration, startTime + dur + 0.02));
      }
    }

    // Bassline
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
      gain.gain.linearRampToValueAtTime(0.22, startTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(startTime);
      osc.stop(Math.min(totalDuration, startTime + dur + 0.02));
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
      filter.frequency.setValueAtTime(2400, startTime);

      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.linearRampToValueAtTime(0.14, startTime + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(master);

      osc.start(startTime);
      osc.stop(Math.min(totalDuration, startTime + dur + 0.02));
    }

    // Drums
    if (score.drumStyle !== 'ambient') {
      for (let s = 0; s < loopSteps; s++) {
        const t = (loop * loopSteps + s) * stepDur;
        if (t >= totalDuration - 0.05) break;
        // Kick on 0, 8, 16, 24 (plus syncopation on 10 / 26 for electronic)
        if (s % 8 === 0 || (score.drumStyle === 'electronic' && (s === 10 || s === 26))) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(135, t);
          osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
          gain.gain.setValueAtTime(0.38, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
          osc.connect(gain);
          gain.connect(master);
          osc.start(t);
          osc.stop(Math.min(totalDuration, t + 0.2));
        }
        // Snare on 4, 12, 20, 28
        if (s % 8 === 4) {
          const noise = ctx.createBufferSource();
          noise.buffer = noiseBuffer;
          const filter = ctx.createBiquadFilter();
          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(1600, t);
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.15, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
          noise.connect(filter);
          filter.connect(gain);
          gain.connect(master);
          noise.start(t);
          noise.stop(Math.min(totalDuration, t + 0.13));
        }
        // Hi-hat on even 16th notes
        if (s % 2 === 0) {
          const noise = ctx.createBufferSource();
          noise.buffer = noiseBuffer;
          const filter = ctx.createBiquadFilter();
          filter.type = 'highpass';
          filter.frequency.setValueAtTime(6500, t);
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.045, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
          noise.connect(filter);
          filter.connect(gain);
          gain.connect(master);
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
