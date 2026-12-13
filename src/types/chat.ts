export type WorkspaceMode =
  | 'chat'
  | 'history'
  | 'code'
  | 'image'
  | 'video'
  | 'music'
  | 'library'
  | 'customize'
  | 'projects'
  | 'finances'
  | 'admin_inbox'
  | 'support'
  | 'explore';

export type CodeTaskMode = 'make' | 'fix' | 'teach' | 'files';

export interface GeneratedCodeFile {
  path: string;
  language: string;
  purpose: string;
  content: string;
}

export type PlanTier = 'free' | 'pro';
export type BillingCycle = 'monthly' | 'yearly';

export type PaymentMethodType = string;

export type PaymentOrderStatus = 'pending' | 'verified' | 'failed';

export const OWNER_ADMIN_EMAIL = 'saadlalat444@gmail.com';

export interface PaymentOrder {
  orderId: string;
  ownerId: string;
  userEmail: string;
  userName: string;
  countryCode: string;
  billingCycle: BillingCycle;
  methodId: string;
  methodLabel: string;
  amountLabel: string;
  transactionRef: string;
  hasScreenshot?: boolean;
  screenshotProofId?: string;
  screenshotMimeType?: string;
  buyerNote?: string;
  status: PaymentOrderStatus;
  failureReason: string;
  verifiedBy: string;
  createdAt: number;
  updatedAt: number;
}

export interface PaymentSubmission {
  method: PaymentMethodType;
  methodLabel: string;
  countryCode: string;
  referenceId: string;
  senderInfo: string;
  receiverAccount: string;
  amountLabel: string;
  proEntitlementToken?: string;
}

export type ChatPersonaId =
  | 'universal'
  | 'thinker'
  | 'coder'
  | 'writer'
  | 'tutor';

export interface ChatPersonaOption {
  id: ChatPersonaId;
  label: string;
  description: string;
}

export const CHAT_PERSONAS: ChatPersonaOption[] = [
  {
    id: 'universal',
    label: 'Super SOM Universal',
    description: 'All-in-one assistant across all world & cosmic knowledge',
  },
  {
    id: 'thinker',
    label: 'Deep Thinker',
    description: 'Step-by-step analysis, logic, science & problem solving',
  },
  {
    id: 'coder',
    label: 'Code Architect',
    description: 'Production software engineering, debugging & system design',
  },
  {
    id: 'writer',
    label: 'Creative Writer',
    description: 'Stories, essays, scripts, marketing & expressive prose',
  },
  {
    id: 'tutor',
    label: 'Tutor',
    description: 'Patient explanations, analogies & interactive study help',
  },
];

export type VoiceGender = 'male' | 'female';

export type FitaVoiceName =
  | 'Charon'
  | 'Aoede'
  | 'Puck'
  | 'Leda'
  | 'Fenrir'
  | 'Kore'
  | 'Zephyr';

export interface VoiceProfile {
  name: FitaVoiceName;
  language: string;
  gender: VoiceGender;
  label: string;
  tone: string;
}

export const QUICK_VOICE_LANGUAGES = ['Urdu', 'Hindi', 'English'] as const;

export const FITA_VOICES: VoiceProfile[] = [
  {
    name: 'Charon',
    language: 'Urdu',
    gender: 'male',
    label: 'Deep & Warm Male (Charon)',
    tone: 'Deep, calm & resonant male voice',
  },
  {
    name: 'Aoede',
    language: 'Urdu',
    gender: 'female',
    label: 'Warm & Graceful Female (Aoede)',
    tone: 'Warm, graceful & expressive female voice',
  },
  {
    name: 'Puck',
    language: 'Hindi',
    gender: 'male',
    label: 'Expressive Male (Puck)',
    tone: 'Upbeat & expressive melodic male voice',
  },
  {
    name: 'Leda',
    language: 'Hindi',
    gender: 'female',
    label: 'Melodic Female (Leda)',
    tone: 'Sweet & melodic female voice',
  },
  {
    name: 'Fenrir',
    language: 'English',
    gender: 'male',
    label: 'Crisp Male (Fenrir)',
    tone: 'Crisp, clear & energetic male voice',
  },
  {
    name: 'Kore',
    language: 'English',
    gender: 'female',
    label: 'Clear Female (Kore)',
    tone: 'Warm & articulate female voice',
  },
  {
    name: 'Zephyr',
    language: 'Japanese',
    gender: 'female',
    label: 'Bright Female (Zephyr)',
    tone: 'Bright, natural & smooth female voice',
  },
];

export interface LanguageOption {
  label: string;
  nativeName: string;
  speechCode: string;
  maleVoice: FitaVoiceName;
  femaleVoice: FitaVoiceName;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { label: 'Auto-detect', nativeName: 'All languages', speechCode: 'en-US', maleVoice: 'Fenrir', femaleVoice: 'Kore' },
  { label: 'Urdu', nativeName: 'اردو', speechCode: 'ur-PK', maleVoice: 'Charon', femaleVoice: 'Aoede' },
  { label: 'Hindi', nativeName: 'हिन्दी', speechCode: 'hi-IN', maleVoice: 'Puck', femaleVoice: 'Leda' },
  { label: 'English', nativeName: 'English', speechCode: 'en-US', maleVoice: 'Fenrir', femaleVoice: 'Kore' },
  { label: 'Arabic', nativeName: 'العربية', speechCode: 'ar-SA', maleVoice: 'Charon', femaleVoice: 'Aoede' },
  { label: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ / پنجابی', speechCode: 'pa-IN', maleVoice: 'Charon', femaleVoice: 'Aoede' },
  { label: 'Pashto', nativeName: 'پښتو', speechCode: 'ps-AF', maleVoice: 'Charon', femaleVoice: 'Aoede' },
  { label: 'Sindhi', nativeName: 'سنڌي', speechCode: 'sd-PK', maleVoice: 'Charon', femaleVoice: 'Aoede' },
  { label: 'Balochi', nativeName: 'بلوچی', speechCode: 'bal-PK', maleVoice: 'Charon', femaleVoice: 'Aoede' },
  { label: 'Saraiki', nativeName: 'سرائیکی', speechCode: 'skr-PK', maleVoice: 'Charon', femaleVoice: 'Aoede' },
  { label: 'Bengali', nativeName: 'বাংলা', speechCode: 'bn-BD', maleVoice: 'Puck', femaleVoice: 'Leda' },
  { label: 'Tamil', nativeName: 'தமிழ்', speechCode: 'ta-IN', maleVoice: 'Puck', femaleVoice: 'Leda' },
  { label: 'Telugu', nativeName: 'తెలుగు', speechCode: 'te-IN', maleVoice: 'Puck', femaleVoice: 'Leda' },
  { label: 'Marathi', nativeName: 'मराठी', speechCode: 'mr-IN', maleVoice: 'Puck', femaleVoice: 'Leda' },
  { label: 'Gujarati', nativeName: 'ગુજરાતી', speechCode: 'gu-IN', maleVoice: 'Puck', femaleVoice: 'Leda' },
  { label: 'Persian', nativeName: 'فارسی', speechCode: 'fa-IR', maleVoice: 'Charon', femaleVoice: 'Aoede' },
  { label: 'Turkish', nativeName: 'Türkçe', speechCode: 'tr-TR', maleVoice: 'Charon', femaleVoice: 'Aoede' },
  { label: 'French', nativeName: 'Français', speechCode: 'fr-FR', maleVoice: 'Fenrir', femaleVoice: 'Kore' },
  { label: 'Spanish', nativeName: 'Español', speechCode: 'es-ES', maleVoice: 'Fenrir', femaleVoice: 'Kore' },
  { label: 'German', nativeName: 'Deutsch', speechCode: 'de-DE', maleVoice: 'Fenrir', femaleVoice: 'Kore' },
  { label: 'Italian', nativeName: 'Italiano', speechCode: 'it-IT', maleVoice: 'Fenrir', femaleVoice: 'Kore' },
  { label: 'Portuguese', nativeName: 'Português', speechCode: 'pt-BR', maleVoice: 'Fenrir', femaleVoice: 'Kore' },
  { label: 'Russian', nativeName: 'Русский', speechCode: 'ru-RU', maleVoice: 'Fenrir', femaleVoice: 'Kore' },
  { label: 'Chinese', nativeName: '中文', speechCode: 'zh-CN', maleVoice: 'Puck', femaleVoice: 'Zephyr' },
  { label: 'Japanese', nativeName: '日本語', speechCode: 'ja-JP', maleVoice: 'Puck', femaleVoice: 'Zephyr' },
  { label: 'Korean', nativeName: '한국어', speechCode: 'ko-KR', maleVoice: 'Puck', femaleVoice: 'Zephyr' },
  { label: 'Indonesian', nativeName: 'Bahasa Indonesia', speechCode: 'id-ID', maleVoice: 'Puck', femaleVoice: 'Leda' },
  { label: 'Malay', nativeName: 'Bahasa Melayu', speechCode: 'ms-MY', maleVoice: 'Puck', femaleVoice: 'Leda' },
  { label: 'Thai', nativeName: 'ไทย', speechCode: 'th-TH', maleVoice: 'Puck', femaleVoice: 'Leda' },
  { label: 'Vietnamese', nativeName: 'Tiếng Việt', speechCode: 'vi-VN', maleVoice: 'Puck', femaleVoice: 'Leda' },
];

export function findLanguageOption(languagePreference: string): LanguageOption | undefined {
  const norm = (languagePreference || '').trim().toLowerCase();
  if (!norm) return undefined;
  return SUPPORTED_LANGUAGES.find(
    (item) =>
      item.label.toLowerCase() === norm ||
      item.speechCode.toLowerCase() === norm ||
      item.speechCode.split('-')[0].toLowerCase() === norm
  );
}

export function detectLanguageFromText(textSample: string): string {
  const s = textSample || '';
  if (/[\u0600-\u06FF]/.test(s)) {
    if (/[\u0679\u0688\u0691\u06BA\u06C1\u06D2]/.test(s)) return 'Urdu';
    if (/[\u067C\u0689\u069A\u06AB\u06CD\u06D0]/.test(s)) return 'Pashto';
    if (/[\u067B\u0680\u0683\u0684\u068A\u068F\u06FD]/.test(s)) return 'Sindhi';
    if (/[\u067E\u0686\u0698\u06AF\u06CC]/.test(s)) return 'Persian';
    return 'Arabic';
  }
  if (/[\u0900-\u097F]/.test(s)) return 'Hindi';
  if (/[\u0A00-\u0A7F]/.test(s)) return 'Punjabi';
  if (/[\u0980-\u09FF]/.test(s)) return 'Bengali';
  if (/[\u0B80-\u0BFF]/.test(s)) return 'Tamil';
  if (/[\u0C00-\u0C7F]/.test(s)) return 'Telugu';
  if (/[\u0A80-\u0AFF]/.test(s)) return 'Gujarati';
  if (/[\u0400-\u04FF]/.test(s)) return 'Russian';
  if (/[\u3040-\u30FF]/.test(s)) return 'Japanese';
  if (/[\uAC00-\uD7AF\u1100-\u11FF]/.test(s)) return 'Korean';
  if (/[\u4E00-\u9FFF]/.test(s)) return 'Chinese';
  if (/[\u0E00-\u0E7F]/.test(s)) return 'Thai';
  return 'English';
}

export function resolveVoiceForLanguageAndGender(
  languagePreference: string,
  gender: VoiceGender,
  textSample?: string
): FitaVoiceName {
  const matched = findLanguageOption(languagePreference);
  if (matched && matched.label !== 'Auto-detect') {
    return gender === 'female' ? matched.femaleVoice : matched.maleVoice;
  }

  const detectedLabel = detectLanguageFromText(textSample || '');
  const detectedOpt = findLanguageOption(detectedLabel);
  if (detectedOpt) {
    return gender === 'female' ? detectedOpt.femaleVoice : detectedOpt.maleVoice;
  }

  return gender === 'female' ? 'Kore' : 'Fenrir';
}

export function getLanguageVoiceLabel(
  languagePreference: string,
  gender: VoiceGender
): string {
  const langLabel =
    languagePreference && languagePreference !== 'Auto-detect'
      ? languagePreference
      : 'Auto';
  return `${langLabel} ${gender === 'male' ? 'Male' : 'Female'}`;
}

export function getLanguageAndGenderFromVoice(voice: FitaVoiceName): {
  language: string;
  gender: VoiceGender;
} {
  switch (voice) {
    case 'Charon':
      return { language: 'Urdu', gender: 'male' };
    case 'Aoede':
      return { language: 'Urdu', gender: 'female' };
    case 'Puck':
      return { language: 'Hindi', gender: 'male' };
    case 'Leda':
      return { language: 'Hindi', gender: 'female' };
    case 'Fenrir':
      return { language: 'English', gender: 'male' };
    case 'Zephyr':
      return { language: 'Japanese', gender: 'female' };
    case 'Kore':
    default:
      return { language: 'English', gender: 'female' };
  }
}

export const FREE_DAILY_CODE_LIMIT = 5;
export const FITA_PRO_MONTHLY_PRICE = 5;
export const FITA_PRO_YEARLY_PRICE = 50;

export interface UserSubscriptionState {
  preferredLanguage: string;
  plan: PlanTier;
  billingCycle: BillingCycle;
  dailyMessageCount: number;
  dailyMessageDate: string;
  dailyImageCount: number;
  dailyImageDate: string;
  dailyCodeCount: number;
  dailyCodeDate: string;
  subscriptionRenewAt: string;
  cardLast4: string;
  paymentMethod?: PaymentMethodType;
  paymentMethodLabel?: string;
  paymentCountry?: string;
  paymentReference?: string;
  paymentReceiver?: string;
}

export type ChatToolMode =
  | 'none'
  | 'canvas'
  | 'deep_research'
  | 'guided_learning';

export interface ChatImage {
  mimeType: string;
  data: string;
  previewUrl: string;
  name?: string;
}

export interface ChatAttachment {
  name: string;
  mimeType: string;
  sizeLabel?: string;
  textContent?: string;
  base64Data?: string;
  source: 'local' | 'drive';
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface SongTrackScore {
  bpm: number;
  instrumentLead: string;
  drumStyle: string;
  chords: number[][];
  melody: Array<{ step: number; midi: number; durationSteps: number }>;
  bassline: Array<{ step: number; midi: number }>;
}

export interface SongTrackData {
  status: 'generating' | 'ready' | 'error';
  title: string;
  subtitle?: string;
  mood: string;
  genre?: string;
  language?: string;
  lyrics: string;
  coverImageUrl?: string;
  audioUrl?: string;
  audioMimeType?: string;
  durationSeconds: number;
  voiceName?: string;
  score?: SongTrackScore;
  error?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  createdAt: number;
  image?: ChatImage | null;
  attachment?: ChatAttachment | null;
  toolMode?: ChatToolMode;
  sources?: GroundingSource[];
  songTrack?: SongTrackData;
  isError?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  messages: ChatMessage[];
  messagesLoaded?: boolean;
  updatedAt: number;
  createdAt: number;
}

export type SupportMessageKind =
  | 'text'
  | 'image'
  | 'video'
  | 'voice'
  | 'document'
  | 'sticker';

export type SupportMessageStatus = 'sent' | 'delivered' | 'seen';

export type SupportSenderRole = 'user' | 'admin';

export interface SupportReplyRef {
  messageId: string;
  senderName: string;
  senderRole: SupportSenderRole;
  kind: SupportMessageKind;
  previewText: string;
}

export interface SupportMessage {
  messageId: string;
  threadId: string;
  senderId: string;
  senderRole: SupportSenderRole;
  senderName: string;
  kind: SupportMessageKind;
  text: string;
  mediaId?: string;
  mediaMimeType?: string;
  mediaName?: string;
  mediaSize?: number;
  voiceDurationSec?: number;
  stickerId?: string;
  replyTo?: SupportReplyRef;
  status: SupportMessageStatus;
  deleted: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface SupportThread {
  threadId: string;
  userId: string;
  userName: string;
  userEmail: string;
  userPhotoURL: string;
  lastMessagePreview: string;
  lastMessageType: SupportMessageKind | 'deleted';
  lastMessageAt: number;
  lastSenderRole: '' | SupportSenderRole;
  userUnreadCount: number;
  adminUnreadCount: number;
  userOnline: boolean;
  userLastActiveAt: number;
  userTyping: boolean;
  adminOnline: boolean;
  adminLastActiveAt: number;
  adminTyping: boolean;
  createdAt: number;
  updatedAt: number;
}


