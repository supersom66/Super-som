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

export type FitaVoiceName = 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir';

export const FITA_VOICES: Array<{ name: FitaVoiceName; tone: string }> = [
  { name: 'Fenrir', tone: 'Crisp & energetic (English Male)' },
  { name: 'Charon', tone: 'Deep & calm (Urdu Male)' },
  { name: 'Puck', tone: 'Upbeat & expressive (Hindi Male)' },
  { name: 'Zephyr', tone: 'Bright & conversational' },
  { name: 'Kore', tone: 'Warm & clear' },
];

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

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  createdAt: number;
  image?: ChatImage | null;
  attachment?: ChatAttachment | null;
  toolMode?: ChatToolMode;
  sources?: GroundingSource[];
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

export interface LanguageOption {
  label: string;
  nativeName: string;
  speechCode: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { label: 'Auto-detect', nativeName: 'Any language', speechCode: 'en-US' },
  { label: 'English', nativeName: 'English', speechCode: 'en-US' },
  { label: 'Spanish', nativeName: 'Español', speechCode: 'es-ES' },
  { label: 'French', nativeName: 'Français', speechCode: 'fr-FR' },
  { label: 'Arabic', nativeName: 'العربية', speechCode: 'ar-SA' },
  { label: 'Urdu', nativeName: 'اردو', speechCode: 'ur-PK' },
  { label: 'Hindi', nativeName: 'हिन्दी', speechCode: 'hi-IN' },
  { label: 'Chinese', nativeName: '中文', speechCode: 'zh-CN' },
  { label: 'Japanese', nativeName: '日本語', speechCode: 'ja-JP' },
  { label: 'Korean', nativeName: '한국어', speechCode: 'ko-KR' },
  { label: 'German', nativeName: 'Deutsch', speechCode: 'de-DE' },
  { label: 'Portuguese', nativeName: 'Português', speechCode: 'pt-BR' },
  { label: 'Italian', nativeName: 'Italiano', speechCode: 'it-IT' },
  { label: 'Turkish', nativeName: 'Türkçe', speechCode: 'tr-TR' },
  { label: 'Russian', nativeName: 'Русский', speechCode: 'ru-RU' },
  { label: 'Indonesian', nativeName: 'Bahasa Indonesia', speechCode: 'id-ID' },
];
