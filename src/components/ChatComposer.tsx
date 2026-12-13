import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
} from 'react';
import {
  AlertCircle,
  ArrowUp,
  AudioLines,
  Camera,
  FileCode2,
  FileText,
  Film,
  Globe,
  GraduationCap,
  HardDrive,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  Mic,
  Music,
  Plus,
  SearchCheck,
  Square,
  UserCircle2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { auth } from '../firebase';
import { AvatarModal } from './AvatarModal';
import { CameraCaptureModal } from './CameraCaptureModal';
import { DrivePickerModal } from './DrivePickerModal';
import {
  CHAT_PERSONAS,
  QUICK_VOICE_LANGUAGES,
  SUPPORTED_LANGUAGES,
  type ChatAttachment,
  type ChatImage,
  type ChatPersonaId,
  type ChatToolMode,
  type FitaVoiceName,
  type VoiceGender,
} from '../types/chat';

interface ChatComposerProps {
  isStreaming: boolean;
  useWebSearch: boolean;
  voiceReplyEnabled: boolean;
  languagePreference: string;
  voiceGender: VoiceGender;
  voiceName: FitaVoiceName;
  persona: ChatPersonaId;
  toolMode: ChatToolMode;
  onChangeLanguage: (language: string) => void;
  onChangeVoiceGender: (gender: VoiceGender) => void;
  onChangePersona: (persona: ChatPersonaId) => void;
  onChangeToolMode: (mode: ChatToolMode) => void;
  onOpenVoiceMode: () => void;
  onOpenImageMaker: () => void;
  onOpenMusicMaker: () => void;
  onOpenVideoMaker: () => void;
  onOpenCanvasPanel: () => void;
  onToggleWebSearch: () => void;
  onToggleVoiceReply: () => void;
  onSend: (
    text: string,
    image: ChatImage | null,
    options?: {
      fromVoice?: boolean;
      attachment?: ChatAttachment | null;
      toolMode?: ChatToolMode;
    }
  ) => void;
  onStop: () => void;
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

function readFileAsChatImage(file: File): Promise<ChatImage> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('Invalid image format'));
        return;
      }
      const data = result.slice(commaIdx + 1);
      resolve({
        mimeType: file.type || 'image/png',
        data,
        previewUrl: result,
        name: file.name,
      });
    };
    reader.onerror = () => reject(new Error('Could not read image'));
    reader.readAsDataURL(file);
  });
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readLocalAttachment(file: File): Promise<ChatAttachment> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    if (file.type === 'application/pdf') {
      reader.onload = () => {
        const result = String(reader.result || '');
        const idx = result.indexOf(',');
        if (idx === -1) {
          reject(new Error('Invalid PDF format'));
          return;
        }
        resolve({
          name: file.name,
          mimeType: 'application/pdf',
          sizeLabel: formatSize(file.size),
          base64Data: result.slice(idx + 1),
          source: 'local',
        });
      };
      reader.onerror = () => reject(new Error('Could not read PDF file'));
      reader.readAsDataURL(file);
      return;
    }

    reader.onload = () => {
      resolve({
        name: file.name,
        mimeType: file.type || 'text/plain',
        sizeLabel: formatSize(file.size),
        textContent: String(reader.result || '').slice(0, 60000),
        source: 'local',
      });
    };
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsText(file);
  });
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

const TOOL_MODE_META: Record<
  Exclude<ChatToolMode, 'none'>,
  { label: string; placeholder: string }
> = {
  canvas: {
    label: 'Canvas',
    placeholder: 'Canvas active: Describe a document, app, or code to build and edit...',
  },
  deep_research: {
    label: 'Deep Research',
    placeholder: 'Deep Research active: Ask any complex question for a thorough report...',
  },
  guided_learning: {
    label: 'Guided Learning',
    placeholder: 'Guided Learning active: Enter a topic to learn step by step...',
  },
};

export function ChatComposer({
  isStreaming,
  useWebSearch,
  voiceReplyEnabled,
  languagePreference,
  voiceGender,
  voiceName,
  persona,
  toolMode,
  onChangeLanguage,
  onChangeVoiceGender,
  onChangePersona,
  onChangeToolMode,
  onOpenVoiceMode,
  onOpenImageMaker,
  onOpenMusicMaker,
  onOpenVideoMaker,
  onOpenCanvasPanel,
  onToggleWebSearch,
  onToggleVoiceReply,
  onSend,
  onStop,
}: ChatComposerProps) {
  const [input, setInput] = useState('');
  const [attachedImage, setAttachedImage] = useState<ChatImage | null>(null);
  const [attachedFile, setAttachedFile] = useState<ChatAttachment | null>(null);
  const [isPlusMenuOpen, setIsPlusMenuOpen] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isAvatarOpen, setIsAvatarOpen] = useState(false);
  const [isDriveOpen, setIsDriveOpen] = useState(false);

  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const plusMenuContainerRef = useRef<HTMLDivElement>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const cancelRecordingRef = useRef(false);

  const mediaRecorderSupported =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';

  const speechRecognitionSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
        (window as unknown as Record<string, unknown>).webkitSpeechRecognition
    );

  const voiceSupported = mediaRecorderSupported || speechRecognitionSupported;

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [input]);

  useEffect(() => {
    return () => {
      cancelRecordingRef.current = true;
      mediaRecorderRef.current?.stop();
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      recognitionRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (!isPlusMenuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        plusMenuContainerRef.current &&
        !plusMenuContainerRef.current.contains(event.target as Node)
      ) {
        setIsPlusMenuOpen(false);
      }
    };
    const handleEsc = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsPlusMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isPlusMenuOpen]);

  const canSend =
    !isStreaming &&
    !isTranscribing &&
    (input.trim().length > 0 || attachedImage !== null || attachedFile !== null);

  const submit = (overrideText?: string, fromVoice = false) => {
    const rawText = (overrideText ?? input).trim();
    const img = attachedImage;
    const file = attachedFile;
    if (isStreaming || (!rawText && !img && !file)) return;

    const text =
      rawText ||
      (file ? `Analyze attached file: ${file.name}` : 'Analyze this image');

    setInput('');
    setAttachedImage(null);
    setAttachedFile(null);
    onSend(text, img, {
      fromVoice,
      attachment: file,
      toolMode,
    });
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  const handlePaste = async (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          try {
            const img = await readFileAsChatImage(file);
            setAttachedImage(img);
          } catch {
            // Ignore unreadable clipboard image
          }
          break;
        }
      }
    }
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const img = await readFileAsChatImage(file);
      setAttachedImage(img);
    } catch {
      setVoiceError('Could not read selected photo.');
    }
  };

  const handleDocumentChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type.startsWith('image/')) {
      try {
        const img = await readFileAsChatImage(file);
        setAttachedImage(img);
      } catch {
        setVoiceError('Could not read image file.');
      }
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setVoiceError('Please select a file smaller than 8 MB.');
      return;
    }
    try {
      const attachment = await readLocalAttachment(file);
      setAttachedFile(attachment);
    } catch {
      setVoiceError('Could not read selected file.');
    }
  };

  const stopRecording = (cancel = false) => {
    cancelRecordingRef.current = cancel;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }
    setIsRecording(false);
  };

  const startBrowserSpeechFallback = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const RecognitionCtor =
      win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!RecognitionCtor) {
      setVoiceError('Voice input is not supported in this browser.');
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

    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((r) => r[0]?.transcript ?? '')
        .join(' ')
        .trim();
      if (transcript && !cancelRecordingRef.current) {
        submit(transcript, true);
      }
    };
    recognition.onerror = (event) => {
      if (event?.error === 'not-allowed') {
        setVoiceError('Microphone permission denied. Please allow mic access.');
      } else {
        setVoiceError('Could not capture voice input. Please try again.');
      }
      setIsRecording(false);
    };
    recognition.onend = () => setIsRecording(false);

    recognitionRef.current = recognition;
    setIsRecording(true);
    recognition.start();
  };

  const toggleVoiceInput = async () => {
    if (!voiceSupported || isStreaming || isTranscribing) return;
    setVoiceError(null);

    if (isRecording) {
      stopRecording(false);
      return;
    }

    if (!mediaRecorderSupported) {
      cancelRecordingRef.current = false;
      startBrowserSpeechFallback();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      cancelRecordingRef.current = false;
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
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;
        setIsRecording(false);

        if (cancelRecordingRef.current) {
          chunksRef.current = [];
          return;
        }

        const recordedType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: recordedType });
        chunksRef.current = [];

        if (blob.size < 256) {
          return;
        }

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
            setVoiceError(data.error || 'Could not transcribe voice recording.');
            return;
          }
          const transcript = (data.text || '').trim();
          if (transcript) {
            submit(transcript, true);
          } else {
            setVoiceError('No speech detected. Please speak clearly and try again.');
          }
        } catch {
          setVoiceError('Failed to transcribe voice recording. Please try again.');
        } finally {
          setIsTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setVoiceError('Microphone access was denied. Please allow microphone permission.');
      } else if (speechRecognitionSupported) {
        startBrowserSpeechFallback();
      } else {
        setVoiceError('Could not access microphone.');
      }
    }
  };

  const activateToolMode = (mode: Exclude<ChatToolMode, 'none'>) => {
    onChangeToolMode(mode);
    if (mode === 'canvas') {
      onOpenCanvasPanel();
    }
    setIsPlusMenuOpen(false);
    setTimeout(() => textareaRef.current?.focus(), 40);
  };

  const placeholderText =
    toolMode !== 'none'
      ? TOOL_MODE_META[toolMode].placeholder
      : languagePreference !== 'Auto-detect'
        ? `Ask Super SOM anything or tap + for tools (${languagePreference})...`
        : 'Ask Super SOM anything or tap + for Photos, Camera, Drive & AI Studios...';

  return (
    <div className="px-4 pt-2 pb-4 sm:px-6 sm:pb-6">
      <div className="mx-auto w-full max-w-3xl">
        {voiceError && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-2xl border border-rose-400/25 bg-rose-950/35 px-3.5 py-2 text-xs text-rose-200">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
              <span>{voiceError}</span>
            </div>
            <button
              type="button"
              onClick={() => setVoiceError(null)}
              aria-label="Dismiss error"
              className="rounded-lg p-1 text-rose-300 hover:bg-rose-500/20"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              aria-label="Language"
              value={languagePreference}
              onChange={(e) => onChangeLanguage(e.target.value)}
              className="h-7 max-w-[165px] cursor-pointer rounded-lg border border-indigo-400/25 bg-[#0D132E] px-2 text-[11px] font-semibold text-slate-100 focus:border-indigo-400/60 focus:outline-none"
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.label} value={lang.label}>
                  {lang.label === 'Auto-detect'
                    ? 'Auto-detect (All)'
                    : `${lang.label} — ${lang.nativeName}`}
                </option>
              ))}
            </select>
            <div className="hidden items-center gap-1 md:flex">
              {QUICK_VOICE_LANGUAGES.map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => onChangeLanguage(lang)}
                  className={`h-7 rounded-lg px-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    languagePreference === lang
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'border border-indigo-400/15 bg-[#0D132E] text-slate-300 hover:border-indigo-400/45 hover:text-white'
                  }`}
                >
                  {lang}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onChangeVoiceGender('male')}
              aria-pressed={voiceGender === 'male'}
              title={`${languagePreference} Male voice (${voiceName})`}
              className={`h-7 rounded-lg px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                voiceGender === 'male'
                  ? 'border border-sky-400/60 bg-sky-500/25 text-sky-100'
                  : 'border border-indigo-400/20 bg-[#0D132E] text-slate-300 hover:text-white'
              }`}
            >
              Male
            </button>
            <button
              type="button"
              onClick={() => onChangeVoiceGender('female')}
              aria-pressed={voiceGender === 'female'}
              title={`${languagePreference} Female voice (${voiceName})`}
              className={`h-7 rounded-lg px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                voiceGender === 'female'
                  ? 'border border-violet-400/60 bg-violet-500/25 text-violet-100'
                  : 'border border-indigo-400/20 bg-[#0D132E] text-slate-300 hover:text-white'
              }`}
            >
              Female
            </button>
            <span className="hidden pl-1 text-[10px] font-mono text-slate-400 sm:inline">
              {voiceName}
            </span>
          </div>
        </div>

        <div className="rounded-3xl border border-indigo-400/25 bg-[#0D132E]/95 p-3 shadow-lg shadow-indigo-950/50 transition-all focus-within:border-indigo-400/55 focus-within:shadow-indigo-900/35">
          {/* Active Mode & Attachments Row */}
          {(attachedImage || attachedFile || toolMode !== 'none') && (
            <div className="mb-2.5 flex flex-wrap items-center gap-2.5 px-1">
              {toolMode !== 'none' && (
                <div className="inline-flex h-8 items-center gap-2 rounded-xl border border-indigo-400/35 bg-indigo-500/20 px-3 text-xs font-semibold text-indigo-100">
                  {toolMode === 'canvas' ? (
                    <FileCode2 className="h-3.5 w-3.5 text-cyan-300" />
                  ) : toolMode === 'deep_research' ? (
                    <SearchCheck className="h-3.5 w-3.5 text-amber-300" />
                  ) : (
                    <GraduationCap className="h-3.5 w-3.5 text-emerald-300" />
                  )}
                  <span>{TOOL_MODE_META[toolMode].label}</span>
                  {toolMode === 'canvas' && (
                    <button
                      type="button"
                      onClick={onOpenCanvasPanel}
                      className="text-[11px] font-medium text-cyan-200 underline hover:text-white"
                    >
                      Open
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onChangeToolMode('none')}
                    aria-label={`Exit ${TOOL_MODE_META[toolMode].label}`}
                    className="rounded-md p-0.5 text-indigo-200 hover:bg-indigo-400/25 hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              )}

              {attachedImage && (
                <div className="flex items-center gap-2.5 rounded-2xl border border-indigo-400/20 bg-[#080D24] p-1.5 pr-3">
                  <img
                    src={attachedImage.previewUrl}
                    alt={attachedImage.name || 'Attached image'}
                    referrerPolicy="no-referrer"
                    className="h-11 w-11 rounded-xl object-cover"
                  />
                  <span className="max-w-[140px] truncate text-xs text-slate-200">
                    {attachedImage.name || 'Photo'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setAttachedImage(null)}
                    aria-label="Remove attached image"
                    className="inline-flex h-6 w-6 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/20 hover:text-rose-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {attachedFile && (
                <div className="flex items-center gap-2.5 rounded-2xl border border-indigo-400/25 bg-[#080D24] px-3 py-2">
                  {attachedFile.source === 'drive' ? (
                    <HardDrive className="h-4 w-4 shrink-0 text-sky-300" />
                  ) : (
                    <FileText className="h-4 w-4 shrink-0 text-amber-300" />
                  )}
                  <div className="min-w-0">
                    <div className="max-w-[160px] truncate text-xs font-medium text-white">
                      {attachedFile.name}
                    </div>
                    <div className="font-mono text-[10px] tabular-nums text-slate-400">
                      {attachedFile.source === 'drive' ? 'Google Drive' : 'File'}
                      {attachedFile.sizeLabel ? ` · ${attachedFile.sizeLabel}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAttachedFile(null)}
                    aria-label="Remove attached file"
                    className="inline-flex h-6 w-6 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/20 hover:text-rose-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          {isRecording ? (
            <div className="flex min-h-[44px] items-center justify-between gap-3 px-2.5 py-2">
              <div className="flex items-center gap-2.5 text-sm text-indigo-100">
                <Mic className="h-4 w-4 text-violet-300" />
                <span>Listening... Tap Done when finished speaking</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => stopRecording(true)}
                  className="inline-flex h-8 items-center rounded-lg px-2.5 text-xs font-medium text-slate-300 transition-colors hover:bg-indigo-500/15 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => stopRecording(false)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 px-3 text-xs font-medium text-white transition-opacity hover:opacity-95"
                >
                  <span>Done</span>
                </button>
              </div>
            </div>
          ) : isTranscribing ? (
            <div className="flex min-h-[44px] items-center gap-2.5 px-2.5 py-2 text-sm text-indigo-200">
              <Loader2 className="h-4 w-4 animate-spin text-violet-300" />
              <span>Transcribing your voice...</span>
            </div>
          ) : (
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              placeholder={placeholderText}
              aria-label="Ask Super SOM anything"
              className="fita-scroll max-h-[180px] min-h-[44px] w-full resize-none bg-transparent px-2.5 py-2 text-[15px] leading-relaxed text-slate-100 placeholder:text-slate-400 focus:outline-none"
            />
          )}

          <div className="mt-1.5 flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-1.5">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoChange}
                className="hidden"
              />
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,.json,.csv,.ts,.tsx,.js,.jsx,.py,.html,.css,.xml,.yaml,.yml,.log,.pdf,image/*"
                onChange={handleDocumentChange}
                className="hidden"
              />

              {/* ALWAYS-VISIBLE GEMINI-STYLE PLUS BUTTON & POPOVER MENU */}
              <div ref={plusMenuContainerRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setIsPlusMenuOpen((prev) => !prev)}
                  aria-expanded={isPlusMenuOpen}
                  aria-haspopup="menu"
                  aria-label="Open Super SOM tools and attachments menu"
                  title="Add Photos, Camera, Avatar, Files, Drive & AI Modes"
                  className={`inline-flex h-10 w-10 items-center justify-center rounded-full border transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 ${
                    isPlusMenuOpen
                      ? 'rotate-45 border-indigo-400 bg-indigo-600 text-white shadow-md shadow-indigo-950/60'
                      : 'border-indigo-400/35 bg-[#131B42] text-white hover:border-indigo-300/70 hover:bg-indigo-600/35'
                  }`}
                >
                  <Plus className="h-5 w-5" />
                </button>

                {isPlusMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Super SOM Plus Menu"
                    className="fita-scroll absolute bottom-full left-0 z-50 mb-3 max-h-[72dvh] w-[min(92vw,450px)] overflow-y-auto rounded-3xl border border-indigo-400/30 bg-[#0A102A]/98 p-3.5 shadow-2xl shadow-black/80 backdrop-blur-xl"
                  >
                    <div className="px-1.5 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Attach &amp; Capture
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsPlusMenuOpen(false);
                          photoInputRef.current?.click();
                        }}
                        className="flex items-center gap-2.5 rounded-2xl border border-indigo-400/10 bg-[#10173B]/80 px-3 py-2.5 text-left transition-colors hover:border-sky-400/45 hover:bg-indigo-500/20"
                      >
                        <ImageIcon className="h-4.5 w-4.5 shrink-0 text-sky-300" />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-white">
                            Photos
                          </div>
                          <div className="truncate text-[10px] text-slate-400">
                            Gallery image
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsPlusMenuOpen(false);
                          setIsCameraOpen(true);
                        }}
                        className="flex items-center gap-2.5 rounded-2xl border border-indigo-400/10 bg-[#10173B]/80 px-3 py-2.5 text-left transition-colors hover:border-emerald-400/45 hover:bg-indigo-500/20"
                      >
                        <Camera className="h-4.5 w-4.5 shrink-0 text-emerald-300" />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-white">
                            Camera
                          </div>
                          <div className="truncate text-[10px] text-slate-400">
                            Take photo
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsPlusMenuOpen(false);
                          setIsAvatarOpen(true);
                        }}
                        className="flex items-center gap-2.5 rounded-2xl border border-indigo-400/10 bg-[#10173B]/80 px-3 py-2.5 text-left transition-colors hover:border-violet-400/45 hover:bg-indigo-500/20"
                      >
                        <UserCircle2 className="h-4.5 w-4.5 shrink-0 text-violet-300" />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-white">
                            Avatar
                          </div>
                          <div className="truncate text-[10px] text-slate-400">
                            AI portrait
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsPlusMenuOpen(false);
                          fileInputRef.current?.click();
                        }}
                        className="flex items-center gap-2.5 rounded-2xl border border-indigo-400/10 bg-[#10173B]/80 px-3 py-2.5 text-left transition-colors hover:border-amber-400/45 hover:bg-indigo-500/20"
                      >
                        <FileText className="h-4.5 w-4.5 shrink-0 text-amber-300" />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-white">
                            Files
                          </div>
                          <div className="truncate text-[10px] text-slate-400">
                            PDF, code, docs
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsPlusMenuOpen(false);
                          setIsDriveOpen(true);
                        }}
                        className="col-span-2 flex items-center gap-2.5 rounded-2xl border border-indigo-400/10 bg-[#10173B]/80 px-3 py-2.5 text-left transition-colors hover:border-blue-400/45 hover:bg-indigo-500/20 sm:col-span-2"
                      >
                        <HardDrive className="h-4.5 w-4.5 shrink-0 text-blue-300" />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-white">
                            Drive
                          </div>
                          <div className="truncate text-[10px] text-slate-400">
                            Google Drive files
                          </div>
                        </div>
                      </button>
                    </div>

                    <div className="mt-3 border-t border-indigo-400/15 pt-3">
                      <div className="px-1.5 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Create &amp; AI Modes
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsPlusMenuOpen(false);
                            onOpenImageMaker();
                          }}
                          className="flex items-center gap-2.5 rounded-2xl border border-indigo-400/10 bg-[#10173B]/80 px-3 py-2.5 text-left transition-colors hover:border-sky-400/45 hover:bg-indigo-500/20"
                        >
                          <ImagePlus className="h-4.5 w-4.5 shrink-0 text-sky-300" />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-white">
                              Create Images
                            </div>
                            <div className="truncate text-[10px] text-emerald-300">
                              Free HD Studio
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsPlusMenuOpen(false);
                            onOpenMusicMaker();
                          }}
                          className="flex items-center gap-2.5 rounded-2xl border border-indigo-400/10 bg-[#10173B]/80 px-3 py-2.5 text-left transition-colors hover:border-pink-400/45 hover:bg-indigo-500/20"
                        >
                          <Music className="h-4.5 w-4.5 shrink-0 text-pink-300" />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-white">
                              Create Music
                            </div>
                            <div className="truncate text-[10px] text-emerald-300">
                              30s Free Tracks
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsPlusMenuOpen(false);
                            onOpenVideoMaker();
                          }}
                          className="flex items-center gap-2.5 rounded-2xl border border-indigo-400/10 bg-[#10173B]/80 px-3 py-2.5 text-left transition-colors hover:border-violet-400/45 hover:bg-indigo-500/20"
                        >
                          <Film className="h-4.5 w-4.5 shrink-0 text-violet-300" />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-white">
                              Create Video
                            </div>
                            <div className="truncate text-[10px] text-emerald-300">
                              5s Free Clips
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => activateToolMode('canvas')}
                          className={`flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition-colors ${
                            toolMode === 'canvas'
                              ? 'border-cyan-400/60 bg-cyan-500/20'
                              : 'border-indigo-400/10 bg-[#10173B]/80 hover:border-cyan-400/45 hover:bg-indigo-500/20'
                          }`}
                        >
                          <FileCode2 className="h-4.5 w-4.5 shrink-0 text-cyan-300" />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-white">
                              Canvas
                            </div>
                            <div className="truncate text-[10px] text-slate-400">
                              Write &amp; edit code
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => activateToolMode('deep_research')}
                          className={`flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition-colors ${
                            toolMode === 'deep_research'
                              ? 'border-amber-400/60 bg-amber-500/20'
                              : 'border-indigo-400/10 bg-[#10173B]/80 hover:border-amber-400/45 hover:bg-indigo-500/20'
                          }`}
                        >
                          <SearchCheck className="h-4.5 w-4.5 shrink-0 text-amber-300" />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-white">
                              Deep Research
                            </div>
                            <div className="truncate text-[10px] text-slate-400">
                              In-depth analysis
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => activateToolMode('guided_learning')}
                          className={`flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition-colors ${
                            toolMode === 'guided_learning'
                              ? 'border-emerald-400/60 bg-emerald-500/20'
                              : 'border-indigo-400/10 bg-[#10173B]/80 hover:border-emerald-400/45 hover:bg-indigo-500/20'
                          }`}
                        >
                          <GraduationCap className="h-4.5 w-4.5 shrink-0 text-emerald-300" />
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-white">
                              Guided Learning
                            </div>
                            <div className="truncate text-[10px] text-slate-400">
                              Step-by-step tutor
                            </div>
                          </div>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {voiceSupported && (
                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  disabled={isStreaming || isTranscribing}
                  aria-label={isRecording ? 'Stop voice recording' : 'Speak to Super SOM'}
                  title={isRecording ? 'Finish speaking' : 'Speak to Super SOM'}
                  className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 whitespace-nowrap shrink-0 ${
                    isRecording
                      ? 'bg-violet-500/30 text-violet-100'
                      : 'text-slate-300 hover:bg-indigo-500/15 hover:text-white'
                  }`}
                >
                  <Mic className="h-4.5 w-4.5 shrink-0" />
                  <span className="hidden sm:inline">
                    {isRecording ? 'Listening' : 'Speak'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={onToggleVoiceReply}
                aria-pressed={voiceReplyEnabled}
                title="Toggle spoken replies from Super SOM"
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 whitespace-nowrap shrink-0 ${
                  voiceReplyEnabled
                    ? 'border border-violet-400/35 bg-violet-500/20 text-violet-100'
                    : 'border border-transparent text-slate-400 hover:bg-indigo-500/10 hover:text-slate-200'
                }`}
              >
                {voiceReplyEnabled ? (
                  <Volume2 className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="hidden sm:inline">Voice reply</span>
              </button>

              <button
                type="button"
                onClick={onToggleWebSearch}
                aria-pressed={useWebSearch}
                title="Search the live web"
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 whitespace-nowrap shrink-0 ${
                  useWebSearch
                    ? 'border border-indigo-400/35 bg-indigo-500/20 text-indigo-100'
                    : 'border border-transparent text-slate-400 hover:bg-indigo-500/10 hover:text-slate-200'
                }`}
              >
                <Globe className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden md:inline">Web search</span>
              </button>

              <select
                aria-label="Assistant mode"
                value={persona}
                onChange={(e) => onChangePersona(e.target.value as ChatPersonaId)}
                className="hidden h-9 rounded-xl border border-indigo-400/20 bg-[#080C22] px-2.5 text-xs font-medium text-slate-200 focus:border-indigo-400/50 focus:outline-none md:inline-block"
              >
                {CHAT_PERSONAS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenVoiceMode}
                aria-label="Open hands-free Voice Mode"
                title="Hands-free Voice Mode"
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-indigo-400/30 bg-[#12193E] px-3 text-xs font-medium text-indigo-100 transition-colors hover:border-violet-400/60 hover:bg-indigo-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 whitespace-nowrap shrink-0"
              >
                <AudioLines className="h-4 w-4 shrink-0 text-violet-300" />
                <span className="hidden sm:inline">Voice</span>
              </button>

              {isStreaming ? (
                <button
                  type="button"
                  onClick={onStop}
                  aria-label="Stop generating"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-500/25 text-white transition-colors hover:bg-indigo-500/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
                >
                  <Square className="h-4 w-4 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => submit()}
                  disabled={!canSend}
                  aria-label="Send message"
                  className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300 ${
                    canSend
                      ? 'bg-gradient-to-tr from-blue-600 via-indigo-500 to-violet-500 text-white shadow-md shadow-indigo-900/50 hover:opacity-95'
                      : 'bg-indigo-950/70 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <ArrowUp className="h-5 w-5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <CameraCaptureModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onCaptureImage={(img) => {
          setAttachedImage(img);
          setTimeout(() => textareaRef.current?.focus(), 40);
        }}
      />

      <AvatarModal
        isOpen={isAvatarOpen}
        languagePreference={languagePreference}
        onClose={() => setIsAvatarOpen(false)}
        onAttachAvatar={(img) => {
          setAttachedImage(img);
          setTimeout(() => textareaRef.current?.focus(), 40);
        }}
      />

      <DrivePickerModal
        isOpen={isDriveOpen}
        onClose={() => setIsDriveOpen(false)}
        onAttachImage={(img) => {
          setAttachedImage(img);
          setTimeout(() => textareaRef.current?.focus(), 40);
        }}
        onAttachFile={(file) => {
          setAttachedFile(file);
          setTimeout(() => textareaRef.current?.focus(), 40);
        }}
      />
    </div>
  );
}
