import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Mic,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { auth } from '../firebase';
import { FitaOrb } from './FitaOrb';
import {
  FITA_VOICES,
  SUPPORTED_LANGUAGES,
  getLanguageVoiceLabel,
  type FitaVoiceName,
  type VoiceGender,
} from '../types/chat';

interface VoiceModeOverlayProps {
  isOpen: boolean;
  isStreaming: boolean;
  isSpeaking: boolean;
  languagePreference: string;
  voiceGender: VoiceGender;
  voiceName: FitaVoiceName;
  lastUserText: string;
  lastAssistantText: string;
  onChangeLanguage: (language: string) => void;
  onChangeVoiceGender: (gender: VoiceGender) => void;
  onChangeVoice: (voice: FitaVoiceName) => void;
  onSubmitTranscript: (text: string) => Promise<void>;
  onStopSpeaking: () => void;
  onStopStreaming: () => void;
  onClose: () => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx === -1 ? '' : result.slice(idx + 1));
    };
    reader.onerror = () => reject(new Error('Failed to encode audio'));
    reader.readAsDataURL(blob);
  });
}

export function VoiceModeOverlay({
  isOpen,
  isStreaming,
  isSpeaking,
  languagePreference,
  voiceGender,
  voiceName,
  lastUserText,
  lastAssistantText,
  onChangeLanguage,
  onChangeVoiceGender,
  onChangeVoice,
  onSubmitTranscript,
  onStopSpeaking,
  onStopStreaming,
  onClose,
}: VoiceModeOverlayProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [handsFreeLoop, setHandsFreeLoop] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const cancelRef = useRef(false);
  const prevSpeakingRef = useRef(false);

  const cleanupRecording = useCallback((cancel: boolean) => {
    cancelRef.current = cancel;
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== 'inactive'
    ) {
      mediaRecorderRef.current.stop();
    }
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    setIsRecording(false);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      cleanupRecording(true);
      setError(null);
    }
  }, [cleanupRecording, isOpen]);

  useEffect(() => {
    return () => {
      cleanupRecording(true);
    };
  }, [cleanupRecording]);

  const startListening = useCallback(async () => {
    if (isRecording || isTranscribing || isStreaming) return;
    setError(null);
    if (isSpeaking) {
      onStopSpeaking();
    }

    const mediaSupported =
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== 'undefined';

    if (!mediaSupported) {
      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionInstance;
        webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
      };
      const RecognitionCtor =
        win.SpeechRecognition || win.webkitSpeechRecognition;
      if (!RecognitionCtor) {
        setError('Voice input is not supported in this browser.');
        return;
      }

      const recognition = new RecognitionCtor();
      const selectedLang = SUPPORTED_LANGUAGES.find(
        (l) => l.label === languagePreference
      );
      recognition.lang =
        selectedLang && selectedLang.label !== 'Auto-detect'
          ? selectedLang.speechCode
          : navigator.language || 'en-US';
      recognition.interimResults = false;
      recognition.continuous = false;
      cancelRef.current = false;

      recognition.onresult = (event) => {
        const transcript = Array.from(event.results)
          .map((r) => r[0]?.transcript ?? '')
          .join(' ')
          .trim();
        if (transcript && !cancelRef.current) {
          void onSubmitTranscript(transcript);
        }
      };
      recognition.onerror = () => {
        setError('Could not capture voice input. Please try again.');
        setIsRecording(false);
      };
      recognition.onend = () => setIsRecording(false);
      recognitionRef.current = recognition;
      setIsRecording(true);
      recognition.start();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      cancelRef.current = false;
      chunksRef.current = [];

      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg',
      ];
      const mimeType =
        preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;
        setIsRecording(false);

        if (cancelRef.current) {
          chunksRef.current = [];
          return;
        }

        const recordedType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: recordedType });
        chunksRef.current = [];
        if (blob.size < 256) return;

        setIsTranscribing(true);
        try {
          const audioBase64 = await blobToBase64(blob);
          const headers: Record<string, string> = { 'Content-Type': 'application/json' };
          if (auth.currentUser) {
            const idToken = await auth.currentUser.getIdToken();
            headers.Authorization = `Bearer ${idToken}`;
          }
          const res = await fetch('/api/transcribe', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              audioBase64,
              mimeType: recordedType,
              languagePreference,
            }),
          });
          const data = (await res.json()) as { text?: string; error?: string };
          if (!res.ok) {
            setError(data.error || 'Could not transcribe voice recording.');
            return;
          }
          const transcript = (data.text || '').trim();
          if (transcript) {
            await onSubmitTranscript(transcript);
          } else {
            setError('No speech detected. Tap the microphone and speak clearly.');
          }
        } catch {
          setError('Failed to transcribe voice. Please try again.');
        } finally {
          setIsTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      setError(
        'Microphone access was denied. Click the lock/settings icon in your browser address bar -> Microphone -> Allow, then tap the mic again.'
      );
    }
  }, [
    isRecording,
    isSpeaking,
    isStreaming,
    isTranscribing,
    languagePreference,
    onStopSpeaking,
    onSubmitTranscript,
  ]);

  useEffect(() => {
    if (!isOpen) {
      prevSpeakingRef.current = false;
      return;
    }
    if (
      prevSpeakingRef.current &&
      !isSpeaking &&
      !isStreaming &&
      !isRecording &&
      !isTranscribing &&
      handsFreeLoop &&
      !error
    ) {
      const timer = setTimeout(() => {
        void startListening();
      }, 450);
      prevSpeakingRef.current = isSpeaking;
      return () => clearTimeout(timer);
    }
    prevSpeakingRef.current = isSpeaking;
  }, [
    error,
    handsFreeLoop,
    isOpen,
    isRecording,
    isSpeaking,
    isStreaming,
    isTranscribing,
    startListening,
  ]);

  if (!isOpen) return null;

  const stopAndSendRecording = () => {
    cleanupRecording(false);
  };

  const statusText = isRecording
    ? 'Listening... Tap button when finished speaking'
    : isTranscribing
      ? 'Understanding your voice...'
      : isStreaming
        ? 'Super SOM is thinking...'
        : isSpeaking
          ? 'Super SOM is speaking...'
          : 'Tap the microphone to talk with Super SOM';

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-between bg-[#050817]/95 p-6 backdrop-blur-xl sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-label="Super SOM Voice Mode"
    >
      <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-display text-sm font-bold tracking-[0.08em] text-white whitespace-nowrap">
            SUPER SOM VOICE
          </span>

          <select
            aria-label="Select language"
            value={languagePreference}
            onChange={(e) => onChangeLanguage(e.target.value)}
            className="h-9 max-w-[175px] rounded-xl border border-indigo-400/25 bg-[#0D132E] px-2.5 text-xs font-medium text-slate-100 focus:border-indigo-400/60 focus:outline-none"
          >
            {SUPPORTED_LANGUAGES.map((lang) => (
              <option key={lang.label} value={lang.label}>
                {lang.label === 'Auto-detect'
                  ? 'Auto-detect (All)'
                  : `${lang.label} — ${lang.nativeName}`}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-xl border border-indigo-400/20 bg-[#0D132E] p-0.5">
            <button
              type="button"
              onClick={() => onChangeVoiceGender('male')}
              aria-pressed={voiceGender === 'male'}
              className={`h-8 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                voiceGender === 'male'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Male
            </button>
            <button
              type="button"
              onClick={() => onChangeVoiceGender('female')}
              aria-pressed={voiceGender === 'female'}
              className={`h-8 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                voiceGender === 'female'
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Female
            </button>
          </div>

          <select
            aria-label="Select voice"
            value={voiceName}
            onChange={(e) => onChangeVoice(e.target.value as FitaVoiceName)}
            className="h-9 rounded-xl border border-indigo-400/25 bg-[#0D132E] px-2.5 text-xs font-medium text-slate-100 focus:border-indigo-400/60 focus:outline-none"
          >
            <option value={voiceName}>
              {getLanguageVoiceLabel(languagePreference, voiceGender)} — {voiceName}
            </option>
            {FITA_VOICES.filter((v) => v.name !== voiceName).map((v) => (
              <option key={v.name} value={v.name}>
                {v.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => {
            cleanupRecording(true);
            onStopSpeaking();
            onClose();
          }}
          aria-label="Exit voice mode"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-400/20 bg-[#0D132E] text-slate-300 transition-colors hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="mx-auto flex w-full max-w-2xl flex-col items-center justify-center text-center">
        <div className="relative flex items-center justify-center py-6">
          <FitaOrb
            size={148}
            isThinking={isRecording || isTranscribing || isStreaming || isSpeaking}
          />
        </div>

        <h2 className="mt-4 font-display text-xl font-semibold text-white sm:text-2xl">
          {statusText}
        </h2>

        {(lastUserText || lastAssistantText) && (
          <div className="mt-5 w-full space-y-2 rounded-2xl border border-indigo-400/15 bg-[#0B1028]/85 p-4 text-left">
            {lastUserText && (
              <p className="line-clamp-2 text-xs text-slate-400">
                <span className="font-semibold text-indigo-300">You:</span>{' '}
                {lastUserText}
              </p>
            )}
            {lastAssistantText && (
              <p className="line-clamp-4 text-sm leading-relaxed text-slate-100">
                {lastAssistantText}
              </p>
            )}
          </div>
        )}

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-400/30 bg-rose-950/40 px-4 py-2.5 text-xs text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}
      </div>

      <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-4 pb-2">
        <div className="flex items-center gap-4">
          {isRecording ? (
            <>
              <button
                type="button"
                onClick={() => cleanupRecording(true)}
                className="inline-flex h-12 items-center rounded-2xl border border-indigo-400/25 bg-[#0D132E] px-5 text-sm font-medium text-slate-200 hover:text-white whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={stopAndSendRecording}
                className="inline-flex h-14 items-center gap-2 rounded-full bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-7 text-sm font-semibold text-white shadow-lg shadow-indigo-950/70 whitespace-nowrap"
              >
                <Square className="h-4 w-4 fill-current" />
                <span>Send speech</span>
              </button>
            </>
          ) : isTranscribing || isStreaming ? (
            <button
              type="button"
              onClick={() => {
                onStopStreaming();
                cleanupRecording(true);
              }}
              className="inline-flex h-14 items-center gap-2.5 rounded-full border border-indigo-400/30 bg-[#0D132E] px-7 text-sm font-semibold text-white whitespace-nowrap"
            >
              <Loader2 className="h-4 w-4 animate-spin text-violet-300" />
              <span>Stop</span>
            </button>
          ) : isSpeaking ? (
            <button
              type="button"
              onClick={() => {
                onStopSpeaking();
                void startListening();
              }}
              className="inline-flex h-14 items-center gap-2.5 rounded-full bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 px-7 text-sm font-semibold text-white shadow-lg shadow-indigo-950/70 whitespace-nowrap"
            >
              <Volume2 className="h-5 w-5" />
              <span>Interrupt & speak</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void startListening()}
              className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-tr from-blue-600 via-indigo-500 to-violet-500 text-white shadow-xl shadow-indigo-950/80 transition-transform hover:scale-105"
              aria-label="Start speaking"
            >
              <Mic className="h-7 w-7" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setHandsFreeLoop((v) => !v)}
          aria-pressed={handsFreeLoop}
          className="text-xs text-slate-400 transition-colors hover:text-slate-200"
        >
          Hands-free auto-listen: {handsFreeLoop ? 'On' : 'Off'}
        </button>
      </div>
    </div>
  );
}
