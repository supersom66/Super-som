import { SUPPORTED_LANGUAGES, type FitaVoiceName } from '../types/chat';

let activeAudio: HTMLAudioElement | null = null;
let activeObjectUrl: string | null = null;
let activeRequestController: AbortController | null = null;

export function stopSpeaking() {
  activeRequestController?.abort();
  activeRequestController = null;

  if (activeAudio) {
    activeAudio.pause();
    activeAudio.src = '';
    activeAudio = null;
  }
  if (activeObjectUrl) {
    URL.revokeObjectURL(activeObjectUrl);
    activeObjectUrl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function cleanTextForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[#*_`>~|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function speakWithBrowserSynthesis(
  text: string,
  languagePreference: string,
  onStart?: () => void,
  onEnd?: () => void
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }
  const clean = cleanTextForSpeech(text);
  if (!clean) return false;

  const synth = window.speechSynthesis;
  synth.cancel();

  const utterance = new SpeechSynthesisUtterance(clean);
  const selected = SUPPORTED_LANGUAGES.find(
    (l) => l.label === languagePreference
  );
  if (selected && selected.label !== 'Auto-detect') {
    utterance.lang = selected.speechCode;
  }
  utterance.onstart = () => onStart?.();
  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onEnd?.();

  onStart?.();
  synth.speak(utterance);
  return true;
}

export async function speakWithFita(
  text: string,
  languagePreference: string,
  callbacks?: {
    voiceName?: FitaVoiceName;
    onStart?: () => void;
    onEnd?: () => void;
  }
): Promise<void> {
  stopSpeaking();
  const clean = cleanTextForSpeech(text);
  if (!clean) {
    callbacks?.onEnd?.();
    return;
  }

  const controller = new AbortController();
  activeRequestController = controller;
  callbacks?.onStart?.();

  try {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        text: clean,
        languagePreference,
        voiceName: callbacks?.voiceName || 'Kore',
      }),
    });

    if (!res.ok) {
      throw new Error('TTS service unavailable');
    }

    const data = (await res.json()) as {
      audioBase64?: string;
      mimeType?: string;
    };
    if (!data.audioBase64) {
      throw new Error('Empty audio payload');
    }

    if (controller.signal.aborted) return;

    const binary = atob(data.audioBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
    const url = URL.createObjectURL(blob);
    activeObjectUrl = url;

    const audio = new Audio(url);
    activeAudio = audio;

    audio.onended = () => {
      if (activeObjectUrl === url) {
        URL.revokeObjectURL(url);
        activeObjectUrl = null;
      }
      if (activeAudio === audio) activeAudio = null;
      callbacks?.onEnd?.();
    };
    audio.onerror = () => {
      if (activeObjectUrl === url) {
        URL.revokeObjectURL(url);
        activeObjectUrl = null;
      }
      if (activeAudio === audio) activeAudio = null;
      speakWithBrowserSynthesis(
        clean,
        languagePreference,
        undefined,
        callbacks?.onEnd
      );
    };

    await audio.play();
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      callbacks?.onEnd?.();
      return;
    }
    const fellBack = speakWithBrowserSynthesis(
      clean,
      languagePreference,
      undefined,
      callbacks?.onEnd
    );
    if (!fellBack) {
      callbacks?.onEnd?.();
    }
  } finally {
    if (activeRequestController === controller) {
      activeRequestController = null;
    }
  }
}
