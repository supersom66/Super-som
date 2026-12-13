import { auth } from '../firebase';
import {
  detectLanguageFromText,
  findLanguageOption,
  resolveVoiceForLanguageAndGender,
  type FitaVoiceName,
  type VoiceGender,
} from '../types/chat';

let activeAudio: HTMLAudioElement | null = null;
let activeObjectUrl: string | null = null;
let activeRequestController: AbortController | null = null;

function getConfiguredSpeechRate(): number {
  try {
    const raw = localStorage.getItem('supersom_ai_user_settings_v1');
    if (raw) {
      const parsed = JSON.parse(raw) as { speechRate?: string | number };
      const rate = Number(parsed.speechRate);
      if (Number.isFinite(rate) && rate >= 0.5 && rate <= 2.0) {
        return rate;
      }
    }
  } catch {
    // Fallback to default rate
  }
  return 1.0;
}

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

function pickBrowserVoice(
  voices: SpeechSynthesisVoice[],
  langCode: string,
  gender: VoiceGender
): SpeechSynthesisVoice | undefined {
  const shortLang = langCode.split('-')[0].toLowerCase();
  const langMatches = voices.filter((v) =>
    v.lang.toLowerCase().startsWith(shortLang)
  );
  const pool = langMatches.length > 0 ? langMatches : voices;

  const femaleHints =
    /female|woman|girl|lekha|kalpana|heera|swara|neerja|uzma|sara|salma|laila|fatima|noor|maryam|darya|parisa|emel|yelda|amélie|amelie|hortense|celine|monica|paulina|helena|sabina|hedda|elsa|alice|luciana|francisca|irina|milena|ting-ting|tingting|meijia|kyoko|haruka|yuna|sora|seoyeon|damayanti|yasmin|kanya|linh|mai|samantha|zira|karen|victoria|aria|jenny|natasha|veena|tessa|moira/i;
  const maleHints =
    /male|man|boy|ravi|hemant|madhur|prabhat|asad|salman|tarik|maged|hamid|reza|cem|tolga|thomas|henri|jorge|diego|stefan|martin|luca|ricardo|felipe|dmitri|yuri|yunxi|otoya|ichiro|hyun|arman|farid|ahmad|ali|david|mark|daniel|george|guy|ryan|alex|fred/i;

  const matched = pool.find((v) =>
    gender === 'female' ? femaleHints.test(v.name) : maleHints.test(v.name)
  );
  return matched || pool[0];
}

function speakWithBrowserSynthesis(
  text: string,
  languagePreference: string,
  voiceGender: VoiceGender = 'male',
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
  const selected = findLanguageOption(languagePreference);
  const detectedLangCode =
    selected && selected.label !== 'Auto-detect'
      ? selected.speechCode
      : findLanguageOption(detectLanguageFromText(clean))?.speechCode || 'en-US';

  utterance.lang = detectedLangCode;
  const availableVoices = synth.getVoices();
  if (availableVoices.length > 0) {
    const matchedVoice = pickBrowserVoice(availableVoices, detectedLangCode, voiceGender);
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }
  }
  utterance.pitch = voiceGender === 'female' ? 1.1 : 0.9;
  utterance.rate = getConfiguredSpeechRate();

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
    voiceGender?: VoiceGender;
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

  const gender: VoiceGender = callbacks?.voiceGender || 'male';
  const resolvedVoice =
    callbacks?.voiceName ||
    resolveVoiceForLanguageAndGender(languagePreference, gender, clean);
  const speechRate = getConfiguredSpeechRate();

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (auth.currentUser) {
      const idToken = await auth.currentUser.getIdToken();
      headers.Authorization = `Bearer ${idToken}`;
    }

    const res = await fetch('/api/tts', {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        text: clean,
        languagePreference,
        voiceGender: gender,
        voiceName: resolvedVoice,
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
    audio.playbackRate = speechRate;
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
        gender,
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
      gender,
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
