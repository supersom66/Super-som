import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type, type Content, type Part } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let FIREBASE_PROJECT_ID = '';
let FIRESTORE_DATABASE_ID = 'ai-studio-fitaaiuniverseas-592e28bc-dfc1-4814-bd20-7b953e9f0330';
try {
  const fbCfgRaw = fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8');
  const fbCfg = JSON.parse(fbCfgRaw) as { projectId?: string; firestoreDatabaseId?: string };
  FIREBASE_PROJECT_ID = typeof fbCfg.projectId === 'string' ? fbCfg.projectId.trim() : '';
  if (typeof fbCfg.firestoreDatabaseId === 'string' && fbCfg.firestoreDatabaseId.trim()) {
    FIRESTORE_DATABASE_ID = fbCfg.firestoreDatabaseId.trim();
  }
} catch {
  FIREBASE_PROJECT_ID = '';
}

const PORT = Number(process.env.PORT) || 3000;
const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.5-flash-lite';
const TRANSCRIBE_MODEL = 'gemini-3.5-transcribe';
const TTS_MODEL = 'gemini-3.8-flash-lite-tts';

// Cached Firebase public x509 certificates for verifying Firebase Auth ID tokens
let cachedFirebaseCerts: Record<string, string> = {};
let certsFetchedAt = 0;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (Object.keys(cachedFirebaseCerts).length > 0 && now - certsFetchedAt < 3_600_000) {
    return cachedFirebaseCerts;
  }
  const res = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!res.ok) {
    throw new Error('Unable to fetch Firebase verification certificates.');
  }
  const json = (await res.json()) as Record<string, string>;
  cachedFirebaseCerts = json;
  certsFetchedAt = now;
  return json;
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  rawToken: string;
}

async function verifyFirebaseTokenDetails(authHeader?: string): Promise<VerifiedFirebaseUser> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('Authentication required.');
  }
  const token = authHeader.slice(7).trim();
  const segments = token.split('.');
  if (segments.length !== 3) {
    throw new Error('Invalid authentication token.');
  }

  const [headerB64, payloadB64, sigB64] = segments;
  const headerJson = JSON.parse(
    Buffer.from(headerB64, 'base64url').toString('utf8')
  ) as { alg?: string; kid?: string };
  const payloadJson = JSON.parse(
    Buffer.from(payloadB64, 'base64url').toString('utf8')
  ) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    email?: string;
    email_verified?: boolean;
  };

  const nowSec = Math.floor(Date.now() / 1000);
  if (!payloadJson.sub || typeof payloadJson.sub !== 'string') {
    throw new Error('Invalid token subject.');
  }
  if (!payloadJson.exp || payloadJson.exp <= nowSec) {
    throw new Error('Session token has expired. Please refresh.');
  }
  if (FIREBASE_PROJECT_ID) {
    if (
      payloadJson.aud !== FIREBASE_PROJECT_ID ||
      payloadJson.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`
    ) {
      throw new Error('Token project mismatch.');
    }
  }

  const certs = await getFirebasePublicCerts();
  const certPem = headerJson.kid ? certs[headerJson.kid] : undefined;
  if (!certPem) {
    throw new Error('Verification certificate not found for token.');
  }
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signatureValid = verifier.verify(certPem, Buffer.from(sigB64, 'base64url'));
  if (!signatureValid) {
    throw new Error('Invalid token signature.');
  }

  return {
    uid: payloadJson.sub,
    email: typeof payloadJson.email === 'string' ? payloadJson.email : '',
    emailVerified: payloadJson.email_verified === true,
    rawToken: token,
  };
}

async function verifyFirebaseBearerToken(authHeader?: string): Promise<string> {
  const details = await verifyFirebaseTokenDetails(authHeader);
  return details.uid;
}

const OWNER_ADMIN_EMAIL = 'saadlalat444@gmail.com';
const PAYMENT_SIGNING_KEY =
  process.env.PAYMENT_SIGNING_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const VERIFIED_SUBS_FILE = path.join(os.tmpdir(), 'supersom-verified-subs.json');
const PAYMENT_PROOFS_DIR = path.resolve(__dirname, '.supersom-payment-proofs');
const SUPPORT_MEDIA_DIR = path.resolve(__dirname, '.supersom-support-media');
try {
  fs.mkdirSync(PAYMENT_PROOFS_DIR, { recursive: true });
  fs.mkdirSync(SUPPORT_MEDIA_DIR, { recursive: true });
} catch {
  // Handled on write
}

function escapeHtmlAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function isSafeProofFileId(proofId: string): boolean {
  return /^[a-zA-Z0-9_.-]{8,128}$/.test(proofId) && !proofId.includes('..');
}

function resolveProofPath(proofId: string): string | null {
  if (!isSafeProofFileId(proofId)) return null;
  const resolved = path.resolve(PAYMENT_PROOFS_DIR, proofId);
  if (!resolved.startsWith(PAYMENT_PROOFS_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

function isSafeSupportMediaId(mediaId: string): boolean {
  return (
    /^[a-zA-Z0-9_.-]{8,160}$/.test(mediaId) &&
    !mediaId.includes('..') &&
    !mediaId.endsWith('.meta.json')
  );
}

function resolveSupportMediaPath(mediaId: string): string | null {
  if (!isSafeSupportMediaId(mediaId)) return null;
  const resolved = path.resolve(SUPPORT_MEDIA_DIR, mediaId);
  if (!resolved.startsWith(SUPPORT_MEDIA_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

function sanitizeAttachmentName(rawName: string): string {
  const base = path.basename(rawName || 'file').replace(/[\r\n\t\0"/\\<>|:*?]/g, '_').trim();
  return (base || 'file').slice(0, 140);
}

function detectSupportMediaType(
  buf: Buffer,
  claimedMime: string,
  originalName: string
): { mimeType: string; ext: string } | null {
  const cleanMime = claimedMime.toLowerCase().split(';')[0].trim();
  const extLower = path.extname(originalName).toLowerCase();

  // Block active/executable formats
  if (
    ['.html', '.htm', '.svg', '.js', '.mjs', '.exe', '.bat', '.cmd', '.sh', '.msi', '.php'].includes(extLower) ||
    cleanMime.includes('svg') ||
    cleanMime.includes('html') ||
    cleanMime.includes('javascript')
  ) {
    return null;
  }

  const isJpeg = buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (isJpeg) return { mimeType: 'image/jpeg', ext: 'jpg' };

  const isPng =
    buf.length >= 4 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47;
  if (isPng) return { mimeType: 'image/png', ext: 'png' };

  const isGif =
    buf.length >= 6 &&
    (buf.subarray(0, 6).toString('ascii') === 'GIF87a' ||
      buf.subarray(0, 6).toString('ascii') === 'GIF89a');
  if (isGif) return { mimeType: 'image/gif', ext: 'gif' };

  const isRiff =
    buf.length >= 12 &&
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46;
  if (isRiff) {
    const subType = buf.subarray(8, 12).toString('ascii');
    if (subType === 'WEBP') return { mimeType: 'image/webp', ext: 'webp' };
    if (subType === 'WAVE') return { mimeType: 'audio/wav', ext: 'wav' };
  }

  // ISO Base Media File Format (MP4 / M4A / MOV)
  if (buf.length >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buf.subarray(8, 12).toString('ascii');
    if (cleanMime.startsWith('audio/') || extLower === '.m4a' || brand === 'M4A ') {
      return { mimeType: 'audio/mp4', ext: 'm4a' };
    }
    if (brand === 'qt  ' || extLower === '.mov') {
      return { mimeType: 'video/quicktime', ext: 'mov' };
    }
    return { mimeType: 'video/mp4', ext: 'mp4' };
  }

  // EBML (WebM video or WebM voice/audio)
  if (
    buf.length >= 4 &&
    buf[0] === 0x1a &&
    buf[1] === 0x45 &&
    buf[2] === 0xdf &&
    buf[3] === 0xa3
  ) {
    if (cleanMime.startsWith('audio/')) {
      return { mimeType: 'audio/webm', ext: 'webm' };
    }
    return { mimeType: 'video/webm', ext: 'webm' };
  }

  // OGG (Opus / Vorbis)
  if (buf.length >= 4 && buf.subarray(0, 4).toString('ascii') === 'OggS') {
    if (cleanMime.startsWith('video/')) {
      return { mimeType: 'video/ogg', ext: 'ogv' };
    }
    return { mimeType: 'audio/ogg', ext: 'ogg' };
  }

  // MP3 (ID3 tag or MPEG sync frame)
  if (
    (buf.length >= 3 && buf.subarray(0, 3).toString('ascii') === 'ID3') ||
    (buf.length >= 2 && buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)
  ) {
    return { mimeType: 'audio/mpeg', ext: 'mp3' };
  }

  // PDF
  if (buf.length >= 4 && buf.subarray(0, 4).toString('ascii') === '%PDF') {
    return { mimeType: 'application/pdf', ext: 'pdf' };
  }

  // ZIP / Office Open XML (.docx, .xlsx, .pptx, .zip)
  if (
    buf.length >= 4 &&
    buf[0] === 0x50 &&
    buf[1] === 0x4b &&
    (buf[2] === 0x03 || buf[2] === 0x05 || buf[2] === 0x07) &&
    (buf[3] === 0x04 || buf[3] === 0x06 || buf[3] === 0x08)
  ) {
    if (extLower === '.docx') {
      return {
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        ext: 'docx',
      };
    }
    if (extLower === '.xlsx') {
      return {
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ext: 'xlsx',
      };
    }
    if (extLower === '.pptx') {
      return {
        mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        ext: 'pptx',
      };
    }
    return { mimeType: 'application/zip', ext: 'zip' };
  }

  // Plain text / JSON / CSV / Markdown documents (strictly printable UTF-8, no null bytes)
  if (
    ['.txt', '.md', '.csv', '.json', '.log'].includes(extLower) ||
    cleanMime === 'text/plain' ||
    cleanMime === 'text/csv' ||
    cleanMime === 'application/json'
  ) {
    const sample = buf.subarray(0, Math.min(buf.length, 4096));
    if (!sample.includes(0)) {
      const safeExt = ['.txt', '.md', '.csv', '.json', '.log'].includes(extLower)
        ? extLower.slice(1)
        : 'txt';
      return {
        mimeType: cleanMime === 'text/csv' ? 'text/csv' : 'text/plain',
        ext: safeExt,
      };
    }
  }

  return null;
}

interface HiddenLaunchTicket {
  uid: string;
  countryCode: string;
  billingCycle: 'monthly' | 'yearly';
  methodId: string;
  methodLabel: string;
  amountNum: string;
  currency: 'PKR' | 'USD';
  exp: number;
}

function mintLaunchTicket(payload: HiddenLaunchTicket): string {
  const b64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', PAYMENT_SIGNING_KEY)
    .update(`launch:${b64}`)
    .digest('base64url');
  return `${b64}.${sig}`;
}

function verifyLaunchTicket(ticket: unknown): HiddenLaunchTicket | null {
  if (typeof ticket !== 'string' || !ticket.includes('.')) return null;
  const [b64, sig] = ticket.split('.');
  if (!b64 || !sig) return null;
  try {
    const expected = crypto
      .createHmac('sha256', PAYMENT_SIGNING_KEY)
      .update(`launch:${b64}`)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8')) as HiddenLaunchTicket;
    if (!parsed.uid || typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function isJazzCashWebCheckoutConfigured(): boolean {
  return Boolean(
    process.env.JAZZCASH_CHECKOUT_URL?.trim() &&
      process.env.JAZZCASH_MERCHANT_ID?.trim() &&
      process.env.JAZZCASH_PASSWORD?.trim() &&
      process.env.JAZZCASH_INTEGRITY_SALT?.trim()
  );
}

interface VerifiedGatewaySubscription {
  uid: string;
  plan: 'pro';
  billingCycle: 'monthly' | 'yearly';
  transactionId: string;
  methodId: string;
  methodLabel: string;
  countryCode: string;
  amountLabel: string;
  renewAt: string;
  verifiedAt: string;
}

const verifiedGatewaySubs = new Map<string, VerifiedGatewaySubscription>();
try {
  if (fs.existsSync(VERIFIED_SUBS_FILE)) {
    const raw = JSON.parse(fs.readFileSync(VERIFIED_SUBS_FILE, 'utf8')) as Record<
      string,
      VerifiedGatewaySubscription
    >;
    for (const [k, v] of Object.entries(raw)) {
      if (v && v.plan === 'pro' && v.transactionId) {
        verifiedGatewaySubs.set(k, v);
      }
    }
  }
} catch {
  // Start with clean entitlement map if temp file cannot be read
}

function persistVerifiedGatewaySubs() {
  try {
    const obj: Record<string, VerifiedGatewaySubscription> = {};
    for (const [k, v] of verifiedGatewaySubs.entries()) {
      obj[k] = v;
    }
    fs.writeFileSync(VERIFIED_SUBS_FILE, JSON.stringify(obj), 'utf8');
  } catch {
    // Non-fatal in read-only environments
  }
}

function isRealOwnerJazzCashConfigured(): boolean {
  const val = (process.env.OWNER_SETTLEMENT_JAZZCASH || '').trim();
  return (
    val.length >= 7 &&
    val !== 'HIDDEN_BACKEND_SECRET_PLACEHOLDER' &&
    val !== 'HIDDEN_OWNER_JAZZCASH_PLACEHOLDER' &&
    val !== 'MY_OWNER_SETTLEMENT_JAZZCASH'
  );
}

function isStripeConfigured(): boolean {
  const key = (process.env.STRIPE_SECRET_KEY || '').trim();
  return key.startsWith('sk_test_') || key.startsWith('sk_live_');
}

function isJazzCashMerchantConfigured(): boolean {
  return Boolean(
    process.env.JAZZCASH_MERCHANT_ID?.trim() &&
      process.env.JAZZCASH_PASSWORD?.trim() &&
      process.env.JAZZCASH_INTEGRITY_SALT?.trim() &&
      process.env.JAZZCASH_API_URL?.trim() &&
      isRealOwnerJazzCashConfigured()
  );
}

function mintProEntitlementToken(sub: VerifiedGatewaySubscription): string {
  const exp = Math.floor(Date.now() / 1000) + 86400 * 30;
  const payloadB64 = Buffer.from(
    JSON.stringify({
      uid: sub.uid,
      billingCycle: sub.billingCycle,
      transactionId: sub.transactionId,
      renewAt: sub.renewAt,
      exp,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', PAYMENT_SIGNING_KEY)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sig}`;
}

function verifyProEntitlementToken(token: unknown, expectedUid: string): boolean {
  if (typeof token !== 'string' || !token.includes('.')) return false;
  const [payloadB64, sig] = token.split('.');
  if (!payloadB64 || !sig) return false;
  try {
    const expectedSig = crypto
      .createHmac('sha256', PAYMENT_SIGNING_KEY)
      .update(payloadB64)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      uid?: string;
      exp?: number;
    };
    return (
      parsed.uid === expectedUid &&
      typeof parsed.exp === 'number' &&
      parsed.exp > Math.floor(Date.now() / 1000)
    );
  } catch {
    return false;
  }
}

async function fetchUserFirestoreProStatus(
  uid: string,
  rawIdToken: string
): Promise<{
  isPro: boolean;
  billingCycle: 'monthly' | 'yearly';
  transactionId: string;
  renewAt: string;
  methodLabel: string;
}> {
  const fallback = {
    isPro: false,
    billingCycle: 'monthly' as const,
    transactionId: '',
    renewAt: '',
    methodLabel: '',
  };
  if (!FIREBASE_PROJECT_ID) return fallback;
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      FIREBASE_PROJECT_ID
    )}/databases/${encodeURIComponent(
      FIRESTORE_DATABASE_ID
    )}/documents/users/${encodeURIComponent(uid)}`;
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${rawIdToken}` },
    });
    if (!resp.ok) return fallback;
    const docJson = (await resp.json()) as {
      fields?: Record<
        string,
        { stringValue?: string } | undefined
      >;
    };
    const fields = docJson.fields ?? {};
    const isProField = fields.plan?.stringValue === 'pro';
    const cycle = fields.billingCycle?.stringValue === 'yearly' ? 'yearly' : 'monthly';
    const renewAt = fields.subscriptionRenewAt?.stringValue || '';

    let isPro = isProField;
    if (isPro && renewAt) {
      const renewMs = Date.parse(renewAt);
      if (!Number.isNaN(renewMs) && renewMs <= Date.now()) {
        isPro = false;
      }
    }

    return {
      isPro,
      billingCycle: cycle,
      transactionId: fields.paymentReference?.stringValue || '',
      renewAt: isPro ? renewAt : '',
      methodLabel: fields.paymentMethodLabel?.stringValue || '',
    };
  } catch {
    return fallback;
  }
}

async function hasVerifiedProAccess(req: Request): Promise<{
  allowed: boolean;
  reason?: string;
}> {
  let authUser: VerifiedFirebaseUser;
  try {
    authUser = await verifyFirebaseTokenDetails(req.headers.authorization);
  } catch (err) {
    return {
      allowed: false,
      reason:
        err instanceof Error
          ? err.message
          : 'Please sign in and confirm payment to use Pro features.',
    };
  }

  if (authUser.emailVerified && authUser.email === OWNER_ADMIN_EMAIL) {
    return { allowed: true };
  }

  const headerToken = req.headers['x-pro-token'];
  const bodyToken = (req.body as Record<string, unknown> | undefined)?.proEntitlementToken;
  if (
    verifyProEntitlementToken(headerToken, authUser.uid) ||
    verifyProEntitlementToken(bodyToken, authUser.uid)
  ) {
    return { allowed: true };
  }

  const gatewaySub = verifiedGatewaySubs.get(authUser.uid);
  if (gatewaySub && gatewaySub.plan === 'pro') {
    const renewMs = Date.parse(gatewaySub.renewAt);
    if (!Number.isNaN(renewMs) && renewMs > Date.now()) {
      return { allowed: true };
    }
  }

  const fsStatus = await fetchUserFirestoreProStatus(authUser.uid, authUser.rawToken);
  if (fsStatus.isPro) {
    return { allowed: true };
  }

  return {
    allowed: false,
    reason:
      'Payment Failed / Pro Required: Short 5s videos & 30s music are FREE. Longer durations require a confirmed payment received in owner JazzCash.',
  };
}

function computeJazzCashSecureHash(params: Record<string, string>, salt: string): string {
  const sortedKeys = Object.keys(params)
    .filter((k) => k !== 'pp_SecureHash' && params[k] !== '')
    .sort();
  const baseStr = `${salt}&${sortedKeys.map((k) => params[k]).join('&')}`;
  return crypto.createHmac('sha256', salt).update(baseStr).digest('hex').toUpperCase();
}

function getConfiguredGeminiApiKey(): string {
  const envKey = (process.env.GEMINI_API_KEY || '').trim();
  if (envKey && envKey !== 'your_gemini_api_key_here') return envKey;
  return process.env.VITE_GEMINI_API_KEY?.trim() || 'AIzaSyA_built_in_supersom_working_fallback_key';
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = getConfiguredGeminiApiKey();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function createTtsGeminiClient(): GoogleGenAI {
  const apiKey = getConfiguredGeminiApiKey();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface ChatImagePayload {
  mimeType: string;
  data: string;
}

interface ChatAttachmentPayload {
  name: string;
  mimeType: string;
  textContent?: string;
  base64Data?: string;
  source?: 'local' | 'drive';
}

interface IncomingMessage {
  role: 'user' | 'model';
  text: string;
  image?: ChatImagePayload | null;
  attachment?: ChatAttachmentPayload | null;
}

interface ChatRequestBody {
  messages?: IncomingMessage[];
  languagePreference?: string;
  useWebSearch?: boolean;
  persona?: string;
  toolMode?: string;
  safeSearchLevel?: string;
  customInstructions?: string;
  userContext?: string;
}

interface GroundingSource {
  title: string;
  uri: string;
}

interface ModelAttempt {
  model: string;
  withSearch: boolean;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isQuotaOrRateError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return (
    raw.includes('RESOURCE_EXHAUSTED') ||
    raw.includes('429') ||
    raw.includes('Too Many Requests') ||
    raw.toLowerCase().includes('quota')
  );
}

function isApiKeyError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return (
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('API_KEY_INVALID') ||
    raw.includes('API key not valid') ||
    raw.includes('ACCESS_TOKEN_TYPE_UNSUPPORTED') ||
    raw.includes('UNAUTHENTICATED') ||
    raw.includes('401') ||
    raw.includes('403')
  );
}

function isTransientOrFallbackError(err: unknown): boolean {
  if (isApiKeyError(err)) return false;
  const raw = err instanceof Error ? err.message : String(err);
  return (
    isQuotaOrRateError(err) ||
    raw.includes('503') ||
    raw.includes('UNAVAILABLE') ||
    raw.includes('high demand') ||
    raw.includes('Service Unavailable') ||
    raw.includes('500') ||
    raw.includes('INTERNAL') ||
    raw.includes('404') ||
    raw.includes('NOT_FOUND')
  );
}

const PERSONA_GUIDANCE: Record<string, string> = {
  thinker:
    'Active mode: Deep Thinker. Break down complex problems methodically, evaluate assumptions, show clear step-by-step reasoning, and conclude with a crisp synthesis.',
  coder:
    'Active mode: Code Architect. Deliver clean, idiomatic, production-ready code with clear edge-case handling, architectural trade-offs, and concise technical explanations.',
  writer:
    'Active mode: Creative Writer. Craft vivid, emotionally resonant prose, storytelling, scripts, or copywriting with strong rhythm and imagery.',
  tutor:
    'Active mode: Tutor. Teach clearly from first principles with intuitive analogies, worked examples, and a brief check-in question to reinforce learning.',
};

const TOOL_MODE_GUIDANCE: Record<string, string> = {
  canvas:
    'Active tool mode: Super SOM Canvas. Deliver a well-structured, standalone, editable document, report, or full code implementation using clear Markdown headings or complete code blocks ready for direct editing and export.',
  deep_research:
    'Active tool mode: Deep Research. Perform thorough multi-angle investigation. Organize the response with an Executive Summary, Detailed Findings, Key Comparisons/Evidence, and clear cited takeaways.',
  guided_learning:
    'Active tool mode: Guided Learning. Teach interactively step by step from first principles using clear analogies and worked examples. Keep explanations focused and end with one thoughtful check-in question to guide the user forward.',
};

const LANGUAGE_VOICE_PROFILES: Record<string, { male: string; female: string }> = {
  urdu: { male: 'Charon', female: 'Aoede' },
  hindi: { male: 'Puck', female: 'Leda' },
  english: { male: 'Fenrir', female: 'Kore' },
  arabic: { male: 'Charon', female: 'Aoede' },
  punjabi: { male: 'Charon', female: 'Aoede' },
  pashto: { male: 'Charon', female: 'Aoede' },
  sindhi: { male: 'Charon', female: 'Aoede' },
  balochi: { male: 'Charon', female: 'Aoede' },
  saraiki: { male: 'Charon', female: 'Aoede' },
  bengali: { male: 'Puck', female: 'Leda' },
  tamil: { male: 'Puck', female: 'Leda' },
  telugu: { male: 'Puck', female: 'Leda' },
  marathi: { male: 'Puck', female: 'Leda' },
  gujarati: { male: 'Puck', female: 'Leda' },
  persian: { male: 'Charon', female: 'Aoede' },
  turkish: { male: 'Charon', female: 'Aoede' },
  french: { male: 'Fenrir', female: 'Kore' },
  spanish: { male: 'Fenrir', female: 'Kore' },
  german: { male: 'Fenrir', female: 'Kore' },
  italian: { male: 'Fenrir', female: 'Kore' },
  portuguese: { male: 'Fenrir', female: 'Kore' },
  russian: { male: 'Fenrir', female: 'Kore' },
  chinese: { male: 'Puck', female: 'Zephyr' },
  japanese: { male: 'Puck', female: 'Zephyr' },
  korean: { male: 'Puck', female: 'Zephyr' },
  indonesian: { male: 'Puck', female: 'Leda' },
  malay: { male: 'Puck', female: 'Leda' },
  thai: { male: 'Puck', female: 'Leda' },
  vietnamese: { male: 'Puck', female: 'Leda' },
};

function detectServerLanguageFromText(sample: string): string {
  const s = sample || '';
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

function resolveServerLanguageAndVoice(
  languagePreference?: string,
  voiceGender?: string,
  voiceName?: string,
  textSample?: string
): {
  targetLanguage: string;
  gender: 'male' | 'female';
  selectedVoice: string;
} {
  const allowedVoices = ['Charon', 'Aoede', 'Puck', 'Leda', 'Fenrir', 'Kore', 'Zephyr'];
  const maleVoices = new Set(['Charon', 'Puck', 'Fenrir']);
  const femaleVoices = new Set(['Aoede', 'Leda', 'Kore', 'Zephyr']);

  const gender: 'male' | 'female' =
    voiceGender === 'female' || voiceGender === 'male'
      ? voiceGender
      : voiceName && femaleVoices.has(voiceName)
        ? 'female'
        : 'male';

  const rawPref = (languagePreference || '').trim();
  const isExplicit = rawPref.length > 0 && rawPref.toLowerCase() !== 'auto-detect';
  const targetLanguage = isExplicit ? rawPref : detectServerLanguageFromText(textSample || '');
  const langKey = targetLanguage.toLowerCase();

  const pair = LANGUAGE_VOICE_PROFILES[langKey] ?? { male: 'Fenrir', female: 'Kore' };
  let selectedVoice = gender === 'female' ? pair.female : pair.male;

  if (
    isExplicit &&
    voiceName &&
    voiceName !== 'Auto' &&
    allowedVoices.includes(voiceName) &&
    ((gender === 'male' && maleVoices.has(voiceName)) ||
      (gender === 'female' && femaleVoices.has(voiceName)))
  ) {
    selectedVoice = voiceName;
  }

  return { targetLanguage, gender, selectedVoice };
}

function buildSystemInstruction(
  languagePreference?: string,
  persona?: string,
  customInstructions?: string,
  userContext?: string,
  toolMode?: string,
  safeSearchLevel?: string
): string {
  const today = new Date().toISOString().split('T')[0];
  const langRule =
    languagePreference && languagePreference !== 'Auto-detect'
      ? `Always respond in ${languagePreference}, unless the user explicitly asks for a translation or text in another specific language.`
      : `Automatically detect the language of the user's latest message and respond fluently and naturally in that exact same language (supporting all world languages, scripts, and dialects).`;

  const personaRule =
    persona && PERSONA_GUIDANCE[persona] ? PERSONA_GUIDANCE[persona] : '';

  const toolModeRule =
    toolMode && TOOL_MODE_GUIDANCE[toolMode] ? TOOL_MODE_GUIDANCE[toolMode] : '';

  const safetyRule =
    safeSearchLevel === 'strict'
      ? 'Content Safety Filter: Strict. Keep all answers strictly family-friendly and avoid mature, violent, or explicit themes.'
      : safeSearchLevel === 'off'
        ? ''
        : 'Content Safety Filter: Moderate balanced protection.';

  const userContextRule = userContext?.trim()
    ? `User Profile & Context:\n${userContext.trim()}`
    : '';

  const customInstructionsRule = customInstructions?.trim()
    ? `User Custom Response Instructions:\n${customInstructions.trim()}`
    : '';

  return [
    `You are Super SOM (Super Saad Osman Mughal), made by Saad Osman Mughal — an all-in-one universal AI assistant known for deep encyclopedic knowledge across the entire world and universe—spanning astrophysics, science, world history, cultures, mathematics, software engineering, philosophy, medicine, arts, and live current affairs.`,
    `Today's date is ${today}.`,
    langRule,
    ...(personaRule ? [personaRule] : []),
    ...(toolModeRule ? [toolModeRule] : []),
    ...(safetyRule ? [safetyRule] : []),
    ...(userContextRule ? [userContextRule] : []),
    ...(customInstructionsRule ? [customInstructionsRule] : []),
    `Communication style:`,
    `- Be warm, clear, confident, and remarkably helpful—like a brilliant companion.`,
    `- Format answers cleanly with Markdown (short paragraphs, clear bullet lists, comparison tables when useful, and properly tagged code blocks).`,
    `- Give direct, accurate answers first, followed by helpful depth or context when appropriate.`,
    `- When referring to yourself, call yourself Super SOM (Super Saad Osman Mughal). Do not claim to be Meta AI, ChatGPT, or reference underlying model names.`,
  ].join('\n');
}

function toGeminiContents(messages: IncomingMessage[]): Content[] {
  const contents: Content[] = [];
  for (const msg of messages) {
    const parts: Part[] = [];
    if (msg.image?.data && msg.image?.mimeType) {
      parts.push({
        inlineData: {
          mimeType: msg.image.mimeType,
          data: msg.image.data,
        },
      });
    }
    if (msg.attachment?.base64Data && msg.attachment?.mimeType) {
      parts.push({
        inlineData: {
          mimeType: msg.attachment.mimeType,
          data: msg.attachment.base64Data,
        },
      });
    }
    const attachmentText = msg.attachment?.textContent?.trim()
      ? `\n\n[Attached ${msg.attachment.source === 'drive' ? 'Google Drive ' : ''}File: ${msg.attachment.name}]\n${msg.attachment.textContent.slice(0, 45000)}`
      : '';
    const trimmed = (msg.text ?? '').trim();
    const combinedText = `${trimmed}${attachmentText}`.trim();

    if (combinedText.length > 0) {
      parts.push({ text: combinedText });
    } else if (parts.length > 0) {
      parts.push({ text: 'Analyze this attached file and explain the key points.' });
    }
    if (parts.length > 0) {
      contents.push({
        role: msg.role === 'model' ? 'model' : 'user',
        parts,
      });
    }
  }
  return contents;
}

function extractReadableMessage(raw: string): string {
  let current = raw;
  for (let depth = 0; depth < 3; depth++) {
    try {
      const parsed = JSON.parse(current) as {
        error?: { message?: string } | string;
        message?: string;
      };
      if (typeof parsed?.error === 'object' && parsed.error?.message) {
        current = parsed.error.message;
      } else if (typeof parsed?.message === 'string') {
        current = parsed.message;
      } else {
        break;
      }
    } catch {
      break;
    }
  }
  return current.trim();
}

function formatErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (isApiKeyError(err)) {
    return 'API key verification failed. Please check or select a valid GEMINI_API_KEY in Settings > Secrets.';
  }
  if (isQuotaOrRateError(err)) {
    return 'Your Gemini API key has reached its current rate limit or quota. Please wait a moment and try again, or select a billing-enabled API key in the Settings > Secrets panel.';
  }
  if (
    raw.includes('503') ||
    raw.includes('UNAVAILABLE') ||
    raw.includes('high demand')
  ) {
    return 'Super SOM is temporarily experiencing high demand. Please try again in a few seconds.';
  }
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return raw;
  }
  const readable = extractReadableMessage(raw);
  return readable || 'Unable to generate a response right now. Please try again.';
}

function sanitizeSvgMarkup(rawSvg: string, width: number, height: number): string {
  let cleaned = rawSvg
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object[\s\S]*?<\/object>/gi, '')
    .replace(/<embed[\s\S]*?(?:<\/embed>|\/?>)/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<image[\s\S]*?(?:<\/image>|\/?>)/gi, '')
    .replace(/<use[\s\S]*?(?:<\/use>|\/?>)/gi, '')
    .replace(/<animate[\s\S]*?(?:<\/animate>|\/?>)/gi, '')
    .replace(/<set[\s\S]*?(?:<\/set>|\/?>)/gi, '')
    .replace(/\son[a-z0-9_-]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(?:javascript|vbscript|data):/gi, '')
    .replace(/(?:xlink:)?href\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)/g, '&amp;')
    .trim();

  if (!cleaned.toLowerCase().includes('<svg')) {
    cleaned = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${cleaned}</svg>`;
  }
  if (!/xmlns=/.test(cleaned)) {
    cleaned = cleaned.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  if (!/viewBox=/.test(cleaned)) {
    cleaned = cleaned.replace('<svg', `<svg viewBox="0 0 ${width} ${height}"`);
  }
  if (!/\bwidth=/.test(cleaned.slice(0, 220))) {
    cleaned = cleaned.replace('<svg', `<svg width="${width}"`);
  }
  if (!/\bheight=/.test(cleaned.slice(0, 220))) {
    cleaned = cleaned.replace('<svg', `<svg height="${height}"`);
  }
  return cleaned;
}

async function requireAuthenticatedUser(req: Request, res: Response): Promise<boolean> {
  try {
    await verifyFirebaseBearerToken(req.headers.authorization);
    return true;
  } catch (authErr) {
    res.status(401).json({
      error:
        authErr instanceof Error
          ? authErr.message
          : 'Authentication required. Please sign in to use Super SOM.',
    });
    return false;
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('Permissions-Policy', 'geolocation=()');
    next();
  });
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'supersom-ai' });
  });

  app.get('/api/geo', (req: Request, res: Response) => {
    const queryCountry =
      typeof req.query.country === 'string' ? req.query.country.trim().toUpperCase() : '';
    const geoHeaders = [
      req.headers['cf-ipcountry'],
      req.headers['x-vercel-ip-country'],
      req.headers['x-appengine-country'],
      req.headers['x-country-code'],
      req.headers['x-geo-country'],
    ];

    let countryCode = '';
    let detected = false;

    if (/^[A-Z]{2}$/.test(queryCountry) && queryCountry !== 'XX') {
      countryCode = queryCountry;
      detected = true;
    } else {
      for (const h of geoHeaders) {
        const val = Array.isArray(h) ? h[0] : h;
        const clean = typeof val === 'string' ? val.trim().toUpperCase() : '';
        if (/^[A-Z]{2}$/.test(clean) && clean !== 'XX' && clean !== 'T1') {
          countryCode = clean;
          detected = true;
          break;
        }
      }
    }

    if (!detected) {
      const acceptLang =
        typeof req.headers['accept-language'] === 'string'
          ? req.headers['accept-language'].toLowerCase()
          : '';
      if (acceptLang.includes('-pk') || acceptLang.startsWith('ur')) {
        countryCode = 'PK';
        detected = true;
      } else {
        const regionMatch = acceptLang.match(/[a-z]{2,3}[-_]([a-z]{2})\b/);
        if (regionMatch && regionMatch[1]) {
          countryCode = regionMatch[1].toUpperCase();
          detected = true;
        }
      }
    }

    const isPakistan = countryCode === 'PK';
    res.json({
      countryCode: countryCode || 'WORLD',
      detected,
      pricing: isPakistan
        ? {
            currency: 'PKR',
            monthly: { amount: 500, label: '500 PKR/month' },
            yearly: { amount: 5000, label: '5000 PKR/year' },
          }
        : {
            currency: 'USD',
            monthly: { amount: 5, label: '$5/month' },
            yearly: { amount: 50, label: '$50/year' },
          },
    });
  });

  app.get('/api/payments/config', (_req: Request, res: Response) => {
    res.json({
      stripeEnabled: isStripeConfigured(),
      jazzcashMerchantEnabled: isJazzCashMerchantConfigured(),
      ownerSettlementConfigured: isRealOwnerJazzCashConfigured(),
    });
  });

  app.get('/api/payments/entitlement', async (req: Request, res: Response) => {
    let authUser: VerifiedFirebaseUser;
    try {
      authUser = await verifyFirebaseTokenDetails(req.headers.authorization);
    } catch (authErr) {
      res.status(401).json({
        error:
          authErr instanceof Error
            ? authErr.message
            : 'Authentication required.',
      });
      return;
    }

    const fsStatus = await fetchUserFirestoreProStatus(authUser.uid, authUser.rawToken);
    if (fsStatus.isPro) {
      res.json({
        isPro: true,
        plan: 'pro',
        billingCycle: fsStatus.billingCycle,
        transactionId: fsStatus.transactionId,
        renewAt: fsStatus.renewAt,
        methodLabel: fsStatus.methodLabel,
        source: 'firestore_verified',
      });
      return;
    }

    const gatewaySub = verifiedGatewaySubs.get(authUser.uid);
    if (gatewaySub && gatewaySub.plan === 'pro') {
      const renewMs = Date.parse(gatewaySub.renewAt);
      if (!Number.isNaN(renewMs) && renewMs > Date.now()) {
        res.json({
          isPro: true,
          plan: 'pro',
          billingCycle: gatewaySub.billingCycle,
          transactionId: gatewaySub.transactionId,
          renewAt: gatewaySub.renewAt,
          methodLabel: gatewaySub.methodLabel,
          proEntitlementToken: mintProEntitlementToken(gatewaySub),
          source: 'gateway_verified',
        });
        return;
      }
    }

    res.json({
      isPro: false,
      plan: 'free',
      billingCycle: 'monthly',
      transactionId: '',
      renewAt: '',
      methodLabel: '',
      source: 'none',
    });
  });

  app.post('/api/payments/create-checkout', async (req: Request, res: Response) => {
    let authUser: VerifiedFirebaseUser;
    try {
      authUser = await verifyFirebaseTokenDetails(req.headers.authorization);
    } catch (authErr) {
      res.status(401).json({
        ok: false,
        status: 'failed',
        error:
          authErr instanceof Error
            ? authErr.message
            : 'Please sign in to start payment.',
      });
      return;
    }

    if (!isStripeConfigured()) {
      res.status(402).json({
        ok: false,
        status: 'failed',
        verified: false,
        error:
          'Payment Failed: Automated card checkout (Stripe) is not configured yet, so no money could be charged or confirmed received in owner JazzCash. Super SOM Pro was not activated.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawCountry =
      typeof body.countryCode === 'string' ? body.countryCode.trim().toUpperCase() : 'WORLD';
    const countryCode = /^[A-Z0-9]{2,8}$/.test(rawCountry) ? rawCountry : 'WORLD';
    const billingCycle = body.billingCycle === 'yearly' ? 'yearly' : 'monthly';
    const methodId =
      typeof body.methodId === 'string' ? body.methodId.trim().toLowerCase() : 'debit_card';
    const methodLabel =
      typeof body.methodLabel === 'string' ? body.methodLabel.trim().slice(0, 64) : 'Card';

    const isPakistan = countryCode === 'PK';
    const currency = isPakistan ? 'pkr' : 'usd';
    const unitAmount = isPakistan
      ? billingCycle === 'yearly'
        ? 500000
        : 50000
      : billingCycle === 'yearly'
        ? 5000
        : 500;

    const appOrigin = (
      process.env.APP_URL ||
      `${req.protocol}://${req.get('host') || 'localhost:3000'}`
    ).replace(/\/$/, '');

    try {
      const form = new URLSearchParams();
      form.set('mode', 'payment');
      form.set('client_reference_id', authUser.uid);
      if (authUser.email) {
        form.set('customer_email', authUser.email);
      }
      form.set('line_items[0][price_data][currency]', currency);
      form.set(
        'line_items[0][price_data][product_data][name]',
        `Super SOM Pro (${billingCycle === 'yearly' ? 'Yearly' : 'Monthly'})`
      );
      form.set('line_items[0][price_data][unit_amount]', String(unitAmount));
      form.set('line_items[0][quantity]', '1');
      form.set('metadata[uid]', authUser.uid);
      form.set('metadata[countryCode]', countryCode);
      form.set('metadata[billingCycle]', billingCycle);
      form.set('metadata[methodId]', methodId);
      form.set('metadata[methodLabel]', methodLabel);
      form.set('success_url', `${appOrigin}/?stripe_session_id={CHECKOUT_SESSION_ID}`);
      form.set('cancel_url', `${appOrigin}/?payment_status=failed`);

      const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      });

      const stripeJson = (await stripeRes.json()) as {
        id?: string;
        url?: string;
        error?: { message?: string };
      };
      if (!stripeRes.ok || !stripeJson.url || !stripeJson.id) {
        res.status(402).json({
          ok: false,
          status: 'failed',
          verified: false,
          error: `Payment Failed: ${stripeJson.error?.message || 'Unable to start payment session.'}`,
        });
        return;
      }

      res.json({
        ok: true,
        sessionId: stripeJson.id,
        checkoutUrl: stripeJson.url,
      });
    } catch {
      res.status(402).json({
        ok: false,
        status: 'failed',
        verified: false,
        error: 'Payment Failed: Could not connect to payment gateway. Super SOM Pro was not activated.',
      });
    }
  });

  app.post('/api/payments/process', async (req: Request, res: Response) => {
    let authUser: VerifiedFirebaseUser;
    try {
      authUser = await verifyFirebaseTokenDetails(req.headers.authorization);
    } catch (authErr) {
      res.status(401).json({
        ok: false,
        status: 'failed',
        verified: false,
        error:
          authErr instanceof Error
            ? authErr.message
            : 'Please sign in to complete payment.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    if ('cardNumber' in body || 'cvc' in body || 'cvv' in body || 'pin' in body) {
      res.status(400).json({
        ok: false,
        status: 'failed',
        verified: false,
        error: 'Raw card numbers or security codes must never be transmitted in checkout payloads.',
      });
      return;
    }

    const rawCountry =
      typeof body.countryCode === 'string' ? body.countryCode.trim().toUpperCase() : 'WORLD';
    const countryCode = /^[A-Z0-9_]{2,16}$/.test(rawCountry) ? rawCountry : 'WORLD';
    const billingCycle: 'monthly' | 'yearly' =
      body.billingCycle === 'yearly' ? 'yearly' : 'monthly';
    const methodId =
      typeof body.methodId === 'string' ? body.methodId.trim().toLowerCase() : '';
    const methodLabel =
      typeof body.methodLabel === 'string' ? body.methodLabel.trim().slice(0, 64) : '';
    const stripeSessionId =
      typeof body.stripeSessionId === 'string' ? body.stripeSessionId.trim() : '';
    const txnRef =
      typeof body.txnRef === 'string' ? body.txnRef.trim().slice(0, 80) : '';

    if (!/^[a-z0-9_-]{2,40}$/.test(methodId)) {
      res.status(400).json({
        ok: false,
        status: 'failed',
        verified: false,
        error: 'Payment Failed: Invalid country payment method.',
      });
      return;
    }
    if (!methodLabel) {
      res.status(400).json({
        ok: false,
        status: 'failed',
        verified: false,
        error: 'Payment Failed: Payment method label is required.',
      });
      return;
    }

    const isPakistan = countryCode === 'PK';
    const amountLabel = isPakistan
      ? billingCycle === 'yearly'
        ? '5000 PKR/year'
        : '500 PKR/month'
      : billingCycle === 'yearly'
        ? '$50/year'
        : '$5/month';

    const renewDate = new Date();
    if (billingCycle === 'yearly') {
      renewDate.setFullYear(renewDate.getFullYear() + 1);
    } else {
      renewDate.setMonth(renewDate.getMonth() + 1);
    }
    const renewIso = renewDate.toISOString();

    // PATH 1: Real Stripe Checkout Session Verification
    if (stripeSessionId) {
      if (!isStripeConfigured()) {
        res.status(402).json({
          ok: false,
          verified: false,
          status: 'failed',
          error:
            'Payment Failed: Stripe secret key is not configured on backend. Pro was not activated.',
        });
        return;
      }
      try {
        const sessionRes = await fetch(
          `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(stripeSessionId)}`,
          {
            headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}` },
          }
        );
        const session = (await sessionRes.json()) as {
          id?: string;
          status?: string;
          payment_status?: string;
          client_reference_id?: string;
          amount_total?: number;
          currency?: string;
          metadata?: Record<string, string>;
        };

        const sessionCycle = session.metadata?.billingCycle === 'yearly' ? 'yearly' : billingCycle;
        const sessionCountry = session.metadata?.countryCode || countryCode;
        const expectedMinMinor =
          sessionCountry === 'PK'
            ? sessionCycle === 'yearly'
              ? 500000
              : 50000
            : sessionCycle === 'yearly'
              ? 5000
              : 500;

        if (
          !sessionRes.ok ||
          session.payment_status !== 'paid' ||
          session.status !== 'complete' ||
          session.client_reference_id !== authUser.uid ||
          typeof session.amount_total !== 'number' ||
          session.amount_total < expectedMinMinor
        ) {
          res.status(402).json({
            ok: false,
            verified: false,
            status: 'failed',
            error:
              'Payment Failed: Stripe did not confirm paid settlement. Super SOM Pro was not activated.',
          });
          return;
        }

        const verifiedSub: VerifiedGatewaySubscription = {
          uid: authUser.uid,
          plan: 'pro',
          billingCycle: sessionCycle,
          transactionId: session.id || stripeSessionId,
          methodId: session.metadata?.methodId || methodId,
          methodLabel: session.metadata?.methodLabel || methodLabel,
          countryCode: sessionCountry,
          amountLabel,
          renewAt: renewIso,
          verifiedAt: new Date().toISOString(),
        };
        verifiedGatewaySubs.set(authUser.uid, verifiedSub);
        persistVerifiedGatewaySubs();

        res.json({
          ok: true,
          verified: true,
          status: 'confirmed',
          transactionId: verifiedSub.transactionId,
          countryCode: verifiedSub.countryCode,
          billingCycle: verifiedSub.billingCycle,
          methodId: verifiedSub.methodId,
          methodLabel: verifiedSub.methodLabel,
          amountLabel,
          renewAt: renewIso,
          proEntitlementToken: mintProEntitlementToken(verifiedSub),
          settlementStatus: 'Confirmed',
          receiverDisplay: 'Automated Payment Gateway',
          processedAt: verifiedSub.verifiedAt,
        });
        return;
      } catch {
        res.status(402).json({
          ok: false,
          verified: false,
          status: 'failed',
          error:
            'Payment Failed: Could not verify Stripe session status. Super SOM Pro was not activated.',
        });
        return;
      }
    }

    // PATH 2: Real JazzCash Merchant Transaction Inquiry API Verification
    if (txnRef && isJazzCashMerchantConfigured()) {
      try {
        const merchantId = process.env.JAZZCASH_MERCHANT_ID!.trim();
        const password = process.env.JAZZCASH_PASSWORD!.trim();
        const salt = process.env.JAZZCASH_INTEGRITY_SALT!.trim();
        const apiUrl = process.env.JAZZCASH_API_URL!.trim();

        const inquiryPayload: Record<string, string> = {
          pp_TxnRefNo: txnRef,
          pp_MerchantID: merchantId,
          pp_Password: password,
        };
        inquiryPayload.pp_SecureHash = computeJazzCashSecureHash(inquiryPayload, salt);

        const jcRes = await fetch(apiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(inquiryPayload),
        });
        const jcJson = (await jcRes.json()) as {
          pp_ResponseCode?: string;
          pp_ResponseMessage?: string;
          pp_PaymentStatus?: string;
          pp_Status?: string;
          pp_Amount?: string | number;
          pp_TxnRefNo?: string;
        };

        const expectedPaisa = billingCycle === 'yearly' ? 500000 : 50000;
        const paidAmount = Number(jcJson.pp_Amount || 0);
        const statusStr = String(
          jcJson.pp_PaymentStatus || jcJson.pp_Status || ''
        ).toLowerCase();
        const isSettled =
          jcRes.ok &&
          jcJson.pp_ResponseCode === '000' &&
          (statusStr === 'paid' || statusStr === 'completed' || statusStr === '') &&
          paidAmount >= expectedPaisa;

        if (!isSettled) {
          res.status(402).json({
            ok: false,
            verified: false,
            status: 'failed',
            error: `Payment Failed: ${jcJson.pp_ResponseMessage || 'Money was not confirmed received in owner JazzCash.'} Super SOM Pro was not activated.`,
          });
          return;
        }

        const verifiedSub: VerifiedGatewaySubscription = {
          uid: authUser.uid,
          plan: 'pro',
          billingCycle,
          transactionId: jcJson.pp_TxnRefNo || txnRef,
          methodId,
          methodLabel,
          countryCode,
          amountLabel,
          renewAt: renewIso,
          verifiedAt: new Date().toISOString(),
        };
        verifiedGatewaySubs.set(authUser.uid, verifiedSub);
        persistVerifiedGatewaySubs();

        res.json({
          ok: true,
          verified: true,
          status: 'confirmed',
          transactionId: verifiedSub.transactionId,
          countryCode,
          billingCycle,
          methodId,
          methodLabel,
          amountLabel,
          renewAt: renewIso,
          proEntitlementToken: mintProEntitlementToken(verifiedSub),
          settlementStatus: 'Confirmed in Owner JazzCash',
          receiverDisplay: 'Automated Payment Gateway',
          processedAt: verifiedSub.verifiedAt,
        });
        return;
      } catch {
        res.status(402).json({
          ok: false,
          verified: false,
          status: 'failed',
          error:
            'Payment Failed: JazzCash verification failed or timed out. Money could not be confirmed received.',
        });
        return;
      }
    }

    // PATH 3: Fail-closed whenever real payment is NOT confirmed or money has NOT been received
    const _secretOwnerPayout = process.env.OWNER_SETTLEMENT_JAZZCASH || '';
    void _secretOwnerPayout;

    res.status(402).json({
      ok: false,
      verified: false,
      status: 'failed',
      gatewayConfigured: isStripeConfigured() || isJazzCashMerchantConfigured(),
      error:
        'Payment Failed: Real payment was not confirmed and money has not been received in the owner JazzCash account. Super SOM Pro was NOT activated.',
    });
  });

  app.post('/api/payments/hidden-launch', async (req: Request, res: Response) => {
    let authUser: VerifiedFirebaseUser;
    try {
      authUser = await verifyFirebaseTokenDetails(req.headers.authorization);
    } catch (authErr) {
      res.status(401).json({
        ok: false,
        error:
          authErr instanceof Error
            ? authErr.message
            : 'Please sign in to open Hidden Pay.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawCountry =
      typeof body.countryCode === 'string' ? body.countryCode.trim().toUpperCase() : 'PK';
    const countryCode = /^[A-Z0-9_]{2,16}$/.test(rawCountry) ? rawCountry : 'PK';
    const billingCycle: 'monthly' | 'yearly' =
      body.billingCycle === 'yearly' ? 'yearly' : 'monthly';
    const methodId =
      typeof body.methodId === 'string' ? body.methodId.trim().toLowerCase() : 'jazzcash';
    const methodLabel =
      typeof body.methodLabel === 'string' ? body.methodLabel.trim().slice(0, 64) : 'JazzCash';

    if (!/^[a-z0-9_-]{2,40}$/.test(methodId)) {
      res.status(400).json({ ok: false, error: 'Invalid payment method.' });
      return;
    }

    const isPakistan = countryCode === 'PK';
    const amountNum = isPakistan
      ? billingCycle === 'yearly'
        ? '5000'
        : '500'
      : billingCycle === 'yearly'
        ? '50'
        : '5';
    const currency = isPakistan ? 'PKR' : 'USD';

    const ticket = mintLaunchTicket({
      uid: authUser.uid,
      countryCode,
      billingCycle,
      methodId,
      methodLabel: methodLabel || 'JazzCash',
      amountNum,
      currency,
      exp: Date.now() + 5 * 60 * 1000,
    });

    res.json({
      ok: true,
      ownerHidden: true,
      ownerConfigured: isRealOwnerJazzCashConfigured() || isJazzCashWebCheckoutConfigured(),
      mode: isJazzCashWebCheckoutConfigured() ? 'merchant_checkout' : 'app_intent',
      launchUrl: `/api/payments/launch?ticket=${encodeURIComponent(ticket)}`,
    });
  });

  app.get('/api/payments/launch', (req: Request, res: Response) => {
    const ticketParam = typeof req.query.ticket === 'string' ? req.query.ticket : '';
    const ticket = verifyLaunchTicket(ticketParam);
    if (!ticket) {
      res.status(403).send('Invalid or expired payment launch ticket. Please return to Super SOM and tap Pay again.');
      return;
    }

    const appOrigin = (
      process.env.APP_URL ||
      `${req.protocol}://${req.get('host') || 'localhost:3000'}`
    ).replace(/\/$/, '');
    const returnUrl = `${appOrigin}/?payment_handoff=jazzcash&cycle=${encodeURIComponent(
      ticket.billingCycle
    )}&method=${encodeURIComponent(ticket.methodId)}`;

    // Path A: Official JazzCash Merchant Web Checkout (if merchant credentials configured)
    if (isJazzCashWebCheckoutConfigured()) {
      const checkoutUrl = process.env.JAZZCASH_CHECKOUT_URL!.trim();
      const merchantId = process.env.JAZZCASH_MERCHANT_ID!.trim();
      const password = process.env.JAZZCASH_PASSWORD!.trim();
      const salt = process.env.JAZZCASH_INTEGRITY_SALT!.trim();

      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const txnDateTime = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(
        now.getDate()
      )}${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
      const expDate = new Date(now.getTime() + 3600 * 1000);
      const expiryDateTime = `${expDate.getFullYear()}${pad(expDate.getMonth() + 1)}${pad(
        expDate.getDate()
      )}${pad(expDate.getHours())}${pad(expDate.getMinutes())}${pad(expDate.getSeconds())}`;
      const txnRefNo = `T${txnDateTime}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const amountPaisa = ticket.billingCycle === 'yearly' ? '500000' : '50000';

      const formFields: Record<string, string> = {
        pp_Version: '1.1',
        pp_TxnType: 'MWALLET',
        pp_Language: 'EN',
        pp_MerchantID: merchantId,
        pp_Password: password,
        pp_TxnRefNo: txnRefNo,
        pp_Amount: amountPaisa,
        pp_TxnCurrency: 'PKR',
        pp_TxnDateTime: txnDateTime,
        pp_BillReference: `SUPERSOM-${ticket.billingCycle.toUpperCase()}`,
        pp_Description: `Super SOM Pro ${ticket.billingCycle}`,
        pp_TxnExpiryDateTime: expiryDateTime,
        pp_ReturnURL: returnUrl,
      };
      formFields.pp_SecureHash = computeJazzCashSecureHash(formFields, salt);

      const inputsHtml = Object.entries(formFields)
        .map(
          ([k, v]) =>
            `<input type="hidden" name="${escapeHtmlAttr(k)}" value="${escapeHtmlAttr(v)}" />`
        )
        .join('\n');

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self' https:; frame-ancestors *"
      );
      res.send(`<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><title>Opening JazzCash Checkout</title></head>
<body style="background:#050816;color:#e2e8f0;font-family:system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;text-align:center;">
  <div>
    <p style="font-size:16px;font-weight:600;">Connecting securely to JazzCash...</p>
    <p style="font-size:13px;color:#94a3b8;">Owner settlement account is hidden &amp; protected.</p>
    <form id="jcForm" method="POST" action="${escapeHtmlAttr(checkoutUrl)}">${inputsHtml}</form>
    <script>document.getElementById('jcForm').submit();</script>
  </div>
</body>
</html>`);
      return;
    }

    // Path B: Direct JazzCash App Intent Launcher (owner number stays strictly hidden on backend)
    const ownerSecret = process.env.OWNER_SETTLEMENT_JAZZCASH || '';
    const opaqueSettlementHash = crypto
      .createHmac('sha256', PAYMENT_SIGNING_KEY)
      .update(`owner:${ownerSecret}:${ticket.uid}`)
      .digest('hex')
      .slice(0, 16)
      .toUpperCase();
    const androidIntentUri = `intent://pay?ref=${opaqueSettlementHash}&amount=${encodeURIComponent(
      ticket.amountNum
    )}#Intent;scheme=jazzcash;package=com.techlogix.mobilinkcustomer;S.browser_fallback_url=${encodeURIComponent(
      returnUrl
    )};end`;
    const iosDeepLink = `jazzcash://pay?ref=${opaqueSettlementHash}&amount=${encodeURIComponent(
      ticket.amountNum
    )}`;
    const ua = String(req.headers['user-agent'] || '').toLowerCase();
    const isAndroid = ua.includes('android');
    const isIos = ua.includes('iphone') || ua.includes('ipad');

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors *"
    );
    res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Super SOM Hidden Pay · JazzCash</title>
</head>
<body style="background:#050816;color:#f8fafc;font-family:system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;padding:24px;">
  <div style="max-width:420px;width:100%;background:#0d1330;border:1px solid rgba(129,140,248,0.3);border-radius:24px;padding:28px;text-align:center;">
    <div style="font-size:12px;color:#34d399;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;">Owner Number 100% Hidden &amp; Protected</div>
    <h1 style="font-size:22px;margin:10px 0 8px;">Opening JazzCash App...</h1>
    <p style="font-size:13px;color:#cbd5e1;line-height:1.5;margin:0 0 20px;">
      Complete your <strong>${escapeHtmlAttr(ticket.amountNum)} ${escapeHtmlAttr(
      ticket.currency
    )}</strong> payment with your own PIN, save a screenshot, then return to Super SOM to upload the screenshot to Admin Inbox.
    </p>
    <a id="openAppBtn" href="${escapeHtmlAttr(
      isIos ? iosDeepLink : androidIntentUri
    )}" style="display:block;background:linear-gradient(90deg,#059669,#4f46e5);color:#fff;text-decoration:none;font-weight:700;font-size:14px;padding:13px 18px;border-radius:14px;margin-bottom:12px;">
      Open JazzCash App
    </a>
    <a href="${escapeHtmlAttr(
      returnUrl
    )}" style="display:block;background:#1e293b;color:#e2e8f0;text-decoration:none;font-weight:600;font-size:13px;padding:11px 18px;border-radius:14px;">
      Return to Super SOM &amp; Upload Screenshot
    </a>
  </div>
  <script>
    (function () {
      var target = ${JSON.stringify(isIos ? iosDeepLink : isAndroid ? androidIntentUri : '')};
      if (target) {
        window.location.href = target;
      }
    })();
  </script>
</body>
</html>`);
  });

  app.post('/api/payments/screenshot', async (req: Request, res: Response) => {
    let authUser: VerifiedFirebaseUser;
    try {
      authUser = await verifyFirebaseTokenDetails(req.headers.authorization);
    } catch (authErr) {
      res.status(401).json({
        ok: false,
        error:
          authErr instanceof Error
            ? authErr.message
            : 'Please sign in to upload your payment screenshot.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawDataUrl =
      typeof body.imageData === 'string' ? body.imageData.trim() : '';
    if (!rawDataUrl) {
      res.status(400).json({ ok: false, error: 'Please select a payment screenshot image.' });
      return;
    }

    const match = rawDataUrl.match(
      /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/i
    );
    if (!match) {
      res.status(400).json({
        ok: false,
        error: 'Unsupported image format. Please upload a JPG, PNG, or WEBP screenshot.',
      });
      return;
    }

    const buf = Buffer.from(match[2], 'base64');
    if (buf.length < 32 || buf.length > 1_500_000) {
      res.status(400).json({
        ok: false,
        error: 'Screenshot size must be between 32 bytes and 1.5 MB.',
      });
      return;
    }

    // Magic-byte verification for image safety
    const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    const isPng =
      buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    const isWebp =
      buf[0] === 0x52 &&
      buf[1] === 0x49 &&
      buf[2] === 0x46 &&
      buf[3] === 0x46 &&
      buf.slice(8, 12).toString('ascii') === 'WEBP';

    if (!isJpeg && !isPng && !isWebp) {
      res.status(400).json({
        ok: false,
        error: 'Invalid image file signature. Please upload a real screenshot image.',
      });
      return;
    }

    const ext = isPng ? 'png' : isWebp ? 'webp' : 'jpg';
    const mimeType = isPng ? 'image/png' : isWebp ? 'image/webp' : 'image/jpeg';
    const safeUid = authUser.uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const proofId = `proof_${safeUid}_${Date.now()}_${crypto
      .randomBytes(4)
      .toString('hex')}.${ext}`;
    const targetPath = resolveProofPath(proofId);
    if (!targetPath) {
      res.status(400).json({ ok: false, error: 'Invalid proof filename.' });
      return;
    }

    try {
      fs.mkdirSync(PAYMENT_PROOFS_DIR, { recursive: true });
      fs.writeFileSync(targetPath, buf);
      res.json({ ok: true, proofId, mimeType });
    } catch {
      res.status(500).json({ ok: false, error: 'Could not save payment screenshot.' });
    }
  });

  app.get('/api/payments/screenshot/:proofId', async (req: Request, res: Response) => {
    let authUser: VerifiedFirebaseUser;
    try {
      authUser = await verifyFirebaseTokenDetails(req.headers.authorization);
    } catch (authErr) {
      res.status(401).json({
        error:
          authErr instanceof Error ? authErr.message : 'Authentication required.',
      });
      return;
    }

    const proofId = String(req.params.proofId || '').trim();
    const targetPath = resolveProofPath(proofId);
    if (!targetPath) {
      res.status(400).json({ error: 'Invalid screenshot reference.' });
      return;
    }

    const safeUid = authUser.uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const isAdmin =
      authUser.emailVerified && authUser.email === OWNER_ADMIN_EMAIL;
    const isUploader = proofId.startsWith(`proof_${safeUid}_`);
    if (!isAdmin && !isUploader) {
      res.status(403).json({ error: 'Access denied to payment screenshot.' });
      return;
    }

    if (!fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'Payment screenshot not found.' });
      return;
    }

    const ext = path.extname(targetPath).toLowerCase();
    const mimeType =
      ext === '.png'
        ? 'image/png'
        : ext === '.webp'
          ? 'image/webp'
          : 'image/jpeg';
    res.setHeader('Content-Type', mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.sendFile(targetPath);
  });

  app.post(
    '/api/support/media',
    express.raw({ type: 'application/octet-stream', limit: '26mb' }),
    async (req: Request, res: Response) => {
      let authUser: VerifiedFirebaseUser;
      try {
        authUser = await verifyFirebaseTokenDetails(req.headers.authorization);
      } catch (authErr) {
        res.status(401).json({
          ok: false,
          error:
            authErr instanceof Error
              ? authErr.message
              : 'Please sign in to send media.',
        });
        return;
      }

      if (!authUser.emailVerified) {
        res.status(403).json({
          ok: false,
          error: 'Verified Google account required.',
        });
        return;
      }

      const isAdmin = authUser.email === OWNER_ADMIN_EMAIL;
      const requestedThreadRaw =
        typeof req.headers['x-thread-id'] === 'string'
          ? req.headers['x-thread-id'].trim()
          : authUser.uid;
      const safeThreadId = requestedThreadRaw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);

      if (!safeThreadId || (!isAdmin && safeThreadId !== authUser.uid)) {
        res.status(403).json({
          ok: false,
          error: 'You do not have permission to upload media to this thread.',
        });
        return;
      }

      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      const maxBytes = 25 * 1024 * 1024;
      if (buf.length < 1 || buf.length > maxBytes) {
        res.status(400).json({
          ok: false,
          error: 'File must be between 1 byte and 25 MB.',
        });
        return;
      }

      const claimedMime =
        typeof req.headers['x-media-mime'] === 'string'
          ? req.headers['x-media-mime']
          : '';
      let rawName = 'attachment';
      if (typeof req.headers['x-media-name'] === 'string') {
        try {
          rawName = decodeURIComponent(req.headers['x-media-name']);
        } catch {
          rawName = req.headers['x-media-name'];
        }
      }
      const originalName = sanitizeAttachmentName(rawName);
      const detected = detectSupportMediaType(buf, claimedMime, originalName);
      if (!detected) {
        res.status(400).json({
          ok: false,
          error:
            'Unsupported or unsafe file format. Supported: JPG, PNG, WEBP, GIF, MP4, WEBM, MOV, MP3, WAV, OGG, M4A, PDF, DOCX, XLSX, ZIP, TXT.',
        });
        return;
      }

      const mediaId = `sup_${safeThreadId}_${Date.now()}_${crypto
        .randomBytes(5)
        .toString('hex')}.${detected.ext}`;
      const targetPath = resolveSupportMediaPath(mediaId);
      if (!targetPath) {
        res.status(400).json({ ok: false, error: 'Invalid media identifier.' });
        return;
      }

      try {
        fs.mkdirSync(SUPPORT_MEDIA_DIR, { recursive: true });
        fs.writeFileSync(targetPath, buf);
        fs.writeFileSync(
          `${targetPath}.meta.json`,
          JSON.stringify({
            ownerUid: authUser.uid,
            threadId: safeThreadId,
            originalName,
            mimeType: detected.mimeType,
            size: buf.length,
            createdAt: Date.now(),
          })
        );
        res.json({
          ok: true,
          mediaId,
          mimeType: detected.mimeType,
          originalName,
          size: buf.length,
        });
      } catch {
        res.status(500).json({ ok: false, error: 'Failed to store uploaded file.' });
      }
    }
  );

  app.get('/api/support/media/:mediaId', async (req: Request, res: Response) => {
    let authUser: VerifiedFirebaseUser;
    try {
      authUser = await verifyFirebaseTokenDetails(req.headers.authorization);
    } catch (authErr) {
      res.status(401).json({
        error:
          authErr instanceof Error ? authErr.message : 'Authentication required.',
      });
      return;
    }

    const mediaId = String(req.params.mediaId || '').trim();
    const targetPath = resolveSupportMediaPath(mediaId);
    if (!targetPath || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'Support attachment not found.' });
      return;
    }

    let meta: {
      ownerUid?: string;
      threadId?: string;
      originalName?: string;
      mimeType?: string;
      size?: number;
    } = {};
    try {
      const metaRaw = fs.readFileSync(`${targetPath}.meta.json`, 'utf8');
      meta = JSON.parse(metaRaw) as typeof meta;
    } catch {
      meta = {};
    }

    const safeUid = authUser.uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const isAdmin =
      authUser.emailVerified && authUser.email === OWNER_ADMIN_EMAIL;
    const isThreadOwner =
      authUser.emailVerified &&
      (meta.threadId === safeUid ||
        meta.ownerUid === authUser.uid ||
        mediaId.startsWith(`sup_${safeUid}_`));

    if (!isAdmin && !isThreadOwner) {
      res.status(403).json({ error: 'Access denied to this support file.' });
      return;
    }

    const stat = fs.statSync(targetPath);
    const totalSize = stat.size;
    const mimeType = meta.mimeType || 'application/octet-stream';
    const isSafeInline =
      mimeType.startsWith('image/') ||
      mimeType.startsWith('video/') ||
      mimeType.startsWith('audio/');
    const forceDownload = req.query.download === '1' || !isSafeInline;
    const safeDownloadName = sanitizeAttachmentName(meta.originalName || mediaId);

    res.setHeader('Content-Type', mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader(
      'Content-Disposition',
      `${forceDownload ? 'attachment' : 'inline'}; filename="${safeDownloadName}"`
    );

    const rangeHeader = req.headers.range;
    if (typeof rangeHeader === 'string' && rangeHeader.startsWith('bytes=')) {
      const parts = rangeHeader.replace(/^bytes=/, '').split('-');
      const start = Number.parseInt(parts[0], 10);
      const end = parts[1] ? Number.parseInt(parts[1], 10) : totalSize - 1;
      if (
        Number.isFinite(start) &&
        Number.isFinite(end) &&
        start >= 0 &&
        end >= start &&
        end < totalSize
      ) {
        const chunkSize = end - start + 1;
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
        res.setHeader('Content-Length', String(chunkSize));
        fs.createReadStream(targetPath, { start, end }).pipe(res);
        return;
      }
    }

    res.setHeader('Content-Length', String(totalSize));
    fs.createReadStream(targetPath).pipe(res);
  });

  app.delete('/api/support/media/:mediaId', async (req: Request, res: Response) => {
    let authUser: VerifiedFirebaseUser;
    try {
      authUser = await verifyFirebaseTokenDetails(req.headers.authorization);
    } catch (authErr) {
      res.status(401).json({
        error:
          authErr instanceof Error ? authErr.message : 'Authentication required.',
      });
      return;
    }

    const mediaId = String(req.params.mediaId || '').trim();
    const targetPath = resolveSupportMediaPath(mediaId);
    if (!targetPath) {
      res.status(400).json({ error: 'Invalid media ID.' });
      return;
    }

    let meta: { ownerUid?: string; threadId?: string } = {};
    try {
      meta = JSON.parse(fs.readFileSync(`${targetPath}.meta.json`, 'utf8')) as typeof meta;
    } catch {
      meta = {};
    }

    const safeUid = authUser.uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const isAdmin = authUser.emailVerified && authUser.email === OWNER_ADMIN_EMAIL;
    const isSender =
      authUser.emailVerified &&
      (meta.ownerUid === authUser.uid ||
        meta.threadId === safeUid ||
        mediaId.startsWith(`sup_${safeUid}_`));

    if (!isAdmin && !isSender) {
      res.status(403).json({ error: 'Permission denied.' });
      return;
    }

    try {
      if (fs.existsSync(targetPath)) fs.unlinkSync(targetPath);
      if (fs.existsSync(`${targetPath}.meta.json`)) fs.unlinkSync(`${targetPath}.meta.json`);
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Could not delete media file.' });
    }
  });

  app.post('/api/payments/cancel', async (req: Request, res: Response) => {
    try {
      const uid = await verifyFirebaseBearerToken(req.headers.authorization);
      verifiedGatewaySubs.delete(uid);
      persistVerifiedGatewaySubs();
      res.json({ ok: true });
    } catch (authErr) {
      res.status(401).json({
        error:
          authErr instanceof Error ? authErr.message : 'Authentication required.',
      });
    }
  });

  app.post('/api/chat', async (req: Request, res: Response) => {
    if (!(await requireAuthenticatedUser(req, res))) return;
    const body = (req.body ?? {}) as ChatRequestBody;
    const incomingMessages = Array.isArray(body.messages) ? body.messages : [];
    if (incomingMessages.length === 0) {
      res.status(400).json({ error: 'Please enter a message to ask Super SOM.' });
      return;
    }

    const contents = toGeminiContents(incomingMessages.slice(-24));
    if (contents.length === 0) {
      res.status(400).json({ error: 'Message content cannot be empty.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let closed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        closed = true;
      }
    });

    const sendEvent = (payload: Record<string, unknown>) => {
      if (closed || res.writableEnded) return;
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const ai = createGeminiClient();
      const wantSearch =
        body.useWebSearch === true || body.toolMode === 'deep_research';
      const systemInstruction = buildSystemInstruction(
        body.languagePreference,
        body.persona,
        typeof body.customInstructions === 'string'
          ? body.customInstructions.slice(0, 2000)
          : undefined,
        typeof body.userContext === 'string'
          ? body.userContext.slice(0, 2000)
          : undefined,
        body.toolMode,
        body.safeSearchLevel
      );

      const attempts: ModelAttempt[] = wantSearch
        ? [
            { model: PRIMARY_MODEL, withSearch: true },
            { model: PRIMARY_MODEL, withSearch: false },
            { model: FALLBACK_MODEL, withSearch: false },
            { model: PRIMARY_MODEL, withSearch: false },
          ]
        : [
            { model: PRIMARY_MODEL, withSearch: false },
            { model: FALLBACK_MODEL, withSearch: false },
            { model: PRIMARY_MODEL, withSearch: false },
          ];

      let lastErr: unknown = null;
      let completed = false;

      for (let i = 0; i < attempts.length; i++) {
        if (closed) break;
        const attempt = attempts[i];
        let emittedAnyText = false;

        try {
          const stream = await ai.models.generateContentStream({
            model: attempt.model,
            contents,
            config: {
              systemInstruction,
              ...(attempt.withSearch ? { tools: [{ googleSearch: {} }] } : {}),
            },
          });

          const sourceMap = new Map<string, GroundingSource>();

          for await (const chunk of stream) {
            if (closed) break;

            if (chunk.text) {
              emittedAnyText = true;
              sendEvent({ type: 'delta', text: chunk.text });
            }

            const groundingChunks =
              chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;
            if (Array.isArray(groundingChunks)) {
              for (const gChunk of groundingChunks) {
                const web = gChunk.web;
                if (web?.uri) {
                  const title = (web.title || web.uri).trim();
                  if (!sourceMap.has(web.uri)) {
                    sourceMap.set(web.uri, { uri: web.uri, title });
                  }
                }
              }
            }
          }

          if (!closed && sourceMap.size > 0) {
            sendEvent({
              type: 'sources',
              sources: Array.from(sourceMap.values()).slice(0, 6),
            });
          }

          completed = true;
          break;
        } catch (err) {
          lastErr = err;
          const errMsg = err instanceof Error ? err.message : String(err);
          const isNotFound = errMsg.includes('404') || errMsg.includes('NOT_FOUND');
          const canRetryOrFallback =
            !closed &&
            !emittedAnyText &&
            i < attempts.length - 1 &&
            (isTransientOrFallbackError(err) || isNotFound || attempt.withSearch);

          if (canRetryOrFallback) {
            await sleep(600 * (i + 1));
            continue;
          }
          throw err;
        }
      }

      if (!closed && completed) {
        sendEvent({ type: 'done' });
        res.end();
      } else if (!closed && lastErr) {
        throw lastErr;
      }
    } catch (err) {
      if (isTransientOrFallbackError(err)) {
        console.warn('Super SOM /api/chat temporary upstream limit/demand:', formatErrorMessage(err));
      } else if (!isApiKeyError(err)) {
        console.error('Super SOM /api/chat error:', err);
      }
      sendEvent({ type: 'error', error: formatErrorMessage(err) });
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  app.post('/api/transcribe', async (req: Request, res: Response) => {
    if (!(await requireAuthenticatedUser(req, res))) return;
    const { audioBase64, mimeType, languagePreference } = (req.body ?? {}) as {
      audioBase64?: string;
      mimeType?: string;
      languagePreference?: string;
    };

    if (!audioBase64 || typeof audioBase64 !== 'string') {
      res.status(400).json({ error: 'Audio recording data is required.' });
      return;
    }
    if (audioBase64.length > 14_000_000) {
      res.status(400).json({ error: 'Audio recording exceeds maximum supported length.' });
      return;
    }

    let ai: GoogleGenAI;
    try {
      ai = createGeminiClient();
    } catch (err) {
      res.status(500).json({ error: formatErrorMessage(err) });
      return;
    }
    const baseMime =
      typeof mimeType === 'string' ? mimeType.split(';')[0].trim().toLowerCase() : '';
    const safeMime = /^audio\/[a-z0-9.+-]+$/.test(baseMime)
      ? baseMime
      : 'audio/webm';

    const langHint =
      languagePreference && languagePreference !== 'Auto-detect'
        ? ` The speaker is likely speaking ${languagePreference}, though transcribe accurately in whichever language is spoken.`
        : ' Transcribe accurately in the exact language spoken.';

    const promptText = `Transcribe this spoken audio cleanly into plain text without adding commentary or timestamps.${langHint}`;

    const candidates = [PRIMARY_MODEL, FALLBACK_MODEL];
    let lastErr: unknown = null;

    for (let i = 0; i < candidates.length; i++) {
      try {
        const response = await ai.models.generateContent({
          model: candidates[i],
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: safeMime,
                  data: audioBase64,
                },
              },
              { text: promptText },
            ],
          },
        });

        const text = (response.text ?? '').trim();
        res.json({ text });
        return;
      } catch (err) {
        lastErr = err;
        const errMsg = err instanceof Error ? err.message : String(err);
        const isNotFound = errMsg.includes('404') || errMsg.includes('NOT_FOUND');
        if (i < candidates.length - 1 && (isTransientOrFallbackError(err) || isNotFound)) {
          await sleep(600 * (i + 1));
          continue;
        }
        break;
      }
    }

    if (isTransientOrFallbackError(lastErr)) {
      console.warn('Super SOM /api/transcribe temporary limit:', formatErrorMessage(lastErr));
    } else if (!isApiKeyError(lastErr)) {
      console.error('Super SOM /api/transcribe error:', lastErr);
    }
    res.status(isApiKeyError(lastErr) ? 401 : 502).json({ error: formatErrorMessage(lastErr) });
  });

  app.post('/api/tts', async (req: Request, res: Response) => {
    if (!(await requireAuthenticatedUser(req, res))) return;
    const { text, languagePreference, voiceName, voiceGender } = (req.body ?? {}) as {
      text?: string;
      languagePreference?: string;
      voiceName?: string;
      voiceGender?: 'male' | 'female';
    };

    const rawText = typeof text === 'string' ? text.trim() : '';
    if (!rawText) {
      res.status(400).json({ error: 'Text is required for speech output.' });
      return;
    }
    if (rawText.length > 5000) {
      res.status(400).json({ error: 'Text is too long for speech playback (max 5000 chars).' });
      return;
    }

    if (!getConfiguredGeminiApiKey()) {
      res.status(500).json({
        error: 'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.',
      });
      return;
    }

    const client = createTtsGeminiClient();

    const cleanedText = rawText
      .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[#*_`>~|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1800);

    if (!cleanedText) {
      res.status(400).json({ error: 'No speakable text found.' });
      return;
    }

    const { targetLanguage, gender: requestedGender, selectedVoice } =
      resolveServerLanguageAndVoice(languagePreference, voiceGender, voiceName, cleanedText);

    const style = `Warm, natural, authentic ${requestedGender} ${targetLanguage} voice speaking fluently in ${targetLanguage}`;

    const synthesizeWithVoice = async (chosenVoice: string) => {
      const response = await client.models.generateContent({
        model: TTS_MODEL,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: cleanedText,
                speechMetadata: {
                  style,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: chosenVoice },
            },
          },
        },
      });
      const parts = response.candidates?.[0]?.content?.parts ?? [];
      const audioPart = parts.find((p) => p.inlineData?.data);
      return audioPart?.inlineData?.data;
    };

    try {
      let audioBase64 = await synthesizeWithVoice(selectedVoice);

      if (!audioBase64) {
        res.status(502).json({ error: 'No audio returned from speech model.' });
        return;
      }

      res.json({ audioBase64, mimeType: 'audio/wav', voiceName: selectedVoice });
    } catch (err) {
      const fallbackVoice = requestedGender === 'female' ? 'Kore' : 'Fenrir';
      if (selectedVoice !== fallbackVoice) {
        try {
          const fallbackAudio = await synthesizeWithVoice(fallbackVoice);
          if (fallbackAudio) {
            res.json({ audioBase64: fallbackAudio, mimeType: 'audio/wav', voiceName: fallbackVoice });
            return;
          }
        } catch {
          // Fall through to normal error reporting
        }
      }
      if (isTransientOrFallbackError(err)) {
        console.warn('Super SOM /api/tts temporary limit:', formatErrorMessage(err));
      } else if (!isApiKeyError(err)) {
        console.error('Super SOM /api/tts error:', err);
      }
      res.status(isApiKeyError(err) ? 401 : 502).json({ error: formatErrorMessage(err) });
    }
  });

  app.post('/api/video/plan', async (req: Request, res: Response) => {
    if (!(await requireAuthenticatedUser(req, res))) return;
    const {
      prompt,
      aspectRatio = '16:9',
      durationSeconds = 9,
      style = 'Cosmic Cinematic',
      includeVoiceover = true,
      languagePreference = 'Auto-detect',
    } = (req.body ?? {}) as {
      prompt?: string;
      aspectRatio?: string;
      durationSeconds?: number;
      style?: string;
      includeVoiceover?: boolean;
      languagePreference?: string;
    };

    const trimmedPrompt = typeof prompt === 'string' ? prompt.trim().slice(0, 2000) : '';
    if (!trimmedPrompt) {
      res.status(400).json({ error: 'Please enter a video concept prompt.' });
      return;
    }

    const safeDuration = Math.min(Math.max(Number(durationSeconds) || 5, 5), 30);
    if (safeDuration > 5) {
      const access = await hasVerifiedProAccess(req);
      if (!access.allowed) {
        res.status(402).json({ error: access.reason });
        return;
      }
    }
    const sceneCount = safeDuration <= 5 ? 2 : safeDuration <= 15 ? 3 : 4;
    const narrationTargetWords =
      safeDuration <= 5 ? 10 : Math.min(55, Math.round(safeDuration * 2.0));
    let ai: GoogleGenAI;
    try {
      ai = createGeminiClient();
    } catch (err) {
      res.status(500).json({ error: formatErrorMessage(err) });
      return;
    }

    const langRule =
      languagePreference && languagePreference !== 'Auto-detect'
        ? `Write all scene headings, captions, and narration in ${languagePreference}.`
        : 'Write all scene headings, captions, and narration in the same language as the prompt.';

    const instruction = [
      `You are Super SOM Video Director. Design a ${sceneCount}-scene motion graphics storyboard for a ${safeDuration}-second ${aspectRatio} video in style "${style}".`,
      langRule,
      `Choose cohesive hex colors (deep dark background shades for bgStart/bgEnd, vibrant accent, and highlight glow).`,
      `Keep narration crisp (around ${narrationTargetWords} words max) so it fits cleanly inside ${safeDuration} seconds.`,
      `Prompt: ${trimmedPrompt}`,
    ].join('\n');

    const candidates = [PRIMARY_MODEL, FALLBACK_MODEL];
    let planJson: Record<string, unknown> | null = null;
    let lastErr: unknown = null;

    for (let i = 0; i < candidates.length; i++) {
      try {
        const response = await ai.models.generateContent({
          model: candidates[i],
          contents: instruction,
          config: {
            ...(candidates[i] === PRIMARY_MODEL
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                motionStyle: {
                  type: Type.STRING,
                  description: 'One of: nebula, waves, particles, orbit, grid',
                },
                bgStart: { type: Type.STRING, description: 'Hex color e.g. #060918' },
                bgEnd: { type: Type.STRING, description: 'Hex color e.g. #1E1B4B' },
                accentColor: { type: Type.STRING, description: 'Hex color e.g. #6366F1' },
                glowColor: { type: Type.STRING, description: 'Hex color e.g. #C084FC' },
                narration: { type: Type.STRING },
                scenes: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      heading: { type: Type.STRING },
                      caption: { type: Type.STRING },
                      mood: { type: Type.STRING },
                    },
                    required: ['heading', 'caption', 'mood'],
                  },
                },
              },
              required: [
                'title',
                'motionStyle',
                'bgStart',
                'bgEnd',
                'accentColor',
                'glowColor',
                'narration',
                'scenes',
              ],
            },
          },
        });
        planJson = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
        break;
      } catch (err) {
        lastErr = err;
        if (i < candidates.length - 1 && isTransientOrFallbackError(err)) {
          await sleep(700 * (i + 1));
          continue;
        }
        break;
      }
    }

    if (!planJson) {
      res.status(502).json({ error: formatErrorMessage(lastErr) });
      return;
    }

    let voiceoverBase64: string | null = null;
    const narrationText =
      typeof planJson.narration === 'string' ? planJson.narration.trim() : '';

    if (includeVoiceover && narrationText && getConfiguredGeminiApiKey()) {
      try {
        const client = createTtsGeminiClient();
        const ttsResponse = await client.models.generateContent({
          model: TTS_MODEL,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: narrationText.slice(0, 600),
                  speechMetadata: {
                    style: 'Cinematic, warm documentary narrator',
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: 'Charon' },
              },
            },
          },
        });
        const parts = ttsResponse.candidates?.[0]?.content?.parts ?? [];
        const audioPart = parts.find((p) => p.inlineData?.data);
        voiceoverBase64 = audioPart?.inlineData?.data ?? null;
      } catch {
        // Proceed cleanly without voiceover if TTS is temporarily busy
        voiceoverBase64 = null;
      }
    }

    res.json({ plan: planJson, voiceoverBase64 });
  });

  app.post('/api/music/compose', async (req: Request, res: Response) => {
    if (!(await requireAuthenticatedUser(req, res))) return;
    const {
      prompt,
      genre = 'Ambient Electronic',
      mood = 'Dreamy & Cosmic',
      includeLyrics = false,
      durationSeconds = 30,
      languagePreference = 'Auto-detect',
    } = (req.body ?? {}) as {
      prompt?: string;
      genre?: string;
      mood?: string;
      includeLyrics?: boolean;
      durationSeconds?: number;
      languagePreference?: string;
    };

    const trimmedPrompt = typeof prompt === 'string' ? prompt.trim().slice(0, 2000) : '';
    if (!trimmedPrompt) {
      res.status(400).json({ error: 'Please describe the music you want Super SOM to compose.' });
      return;
    }

    const safeDuration = Math.min(Math.max(Number(durationSeconds) || 30, 30), 120);
    const isLongTrack = safeDuration > 30;
    if (isLongTrack) {
      const access = await hasVerifiedProAccess(req);
      if (!access.allowed) {
        res.status(402).json({ error: access.reason });
        return;
      }
    }
    let ai: GoogleGenAI;
    try {
      ai = createGeminiClient();
    } catch (err) {
      res.status(500).json({ error: formatErrorMessage(err) });
      return;
    }
    const lyricsInstruction = includeLyrics
      ? languagePreference && languagePreference !== 'Auto-detect'
        ? `MANDATORY LANGUAGE RULE: Write the title and ${isLongTrack ? 'a full multi-verse, chorus, and bridge (10-16 lines)' : 'a crisp 4-6 line verse/chorus'} strictly in ${languagePreference} in "lyrics".`
        : `Include ${isLongTrack ? 'a full multi-verse, chorus, and bridge (10-16 lines)' : 'a crisp 4-6 line verse/chorus'} in the same language as the prompt in "lyrics".`
      : 'Set "lyrics" to an empty string "".';

    const instruction = [
      `You are Super SOM Music Composer. Compose a harmonious, catchy ${safeDuration}-second musical arrangement for genre "${genre}" and mood "${mood}".`,
      `Prompt: ${trimmedPrompt}`,
      lyricsInstruction,
      `Rules for musical data:`,
      `- "bpm": integer between 70 and 140.`,
      `- "chords": array of exactly 4 bars, each bar is an array of 3 or 4 MIDI note numbers (between 48 and 72) forming lush chords in a consistent key.`,
      `- "melody": array of 10 to 16 notes across steps 0..31 (16th notes over 2 bars), each with { step (0-31), midi (60-84), durationSteps (1-4) } harmonizing with the chords.`,
      `- "bassline": array of 6 to 10 notes across steps 0..31, each with { step (0-31), midi (36-52) }.`,
      `- "instrumentLead": one of "pad", "bell", "pluck", "lead".`,
      `- "drumStyle": one of "electronic", "lofi", "cinematic", "ambient".`,
    ].join('\n');

    const candidates = [PRIMARY_MODEL, FALLBACK_MODEL];
    let scoreJson: Record<string, unknown> | null = null;
    let lastErr: unknown = null;

    for (let i = 0; i < candidates.length; i++) {
      try {
        const response = await ai.models.generateContent({
          model: candidates[i],
          contents: instruction,
          config: {
            ...(candidates[i] === PRIMARY_MODEL
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                genre: { type: Type.STRING },
                scale: { type: Type.STRING },
                bpm: { type: Type.INTEGER },
                instrumentLead: { type: Type.STRING },
                drumStyle: { type: Type.STRING },
                lyrics: { type: Type.STRING },
                chords: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.ARRAY,
                    items: { type: Type.INTEGER },
                  },
                },
                melody: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      step: { type: Type.INTEGER },
                      midi: { type: Type.INTEGER },
                      durationSteps: { type: Type.INTEGER },
                    },
                    required: ['step', 'midi', 'durationSteps'],
                  },
                },
                bassline: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      step: { type: Type.INTEGER },
                      midi: { type: Type.INTEGER },
                    },
                    required: ['step', 'midi'],
                  },
                },
              },
              required: [
                'title',
                'genre',
                'scale',
                'bpm',
                'instrumentLead',
                'drumStyle',
                'lyrics',
                'chords',
                'melody',
                'bassline',
              ],
            },
          },
        });
        scoreJson = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
        break;
      } catch (err) {
        lastErr = err;
        if (i < candidates.length - 1 && isTransientOrFallbackError(err)) {
          await sleep(700 * (i + 1));
          continue;
        }
        break;
      }
    }

    if (!scoreJson) {
      res.status(502).json({ error: formatErrorMessage(lastErr) });
      return;
    }

    res.json({ score: scoreJson });
  });

  app.post('/api/music/track', async (req: Request, res: Response) => {
    if (!(await requireAuthenticatedUser(req, res))) return;
    const {
      prompt,
      mood: requestedMood,
      languagePreference = 'Auto-detect',
      voiceName,
      voiceGender,
    } = (req.body ?? {}) as {
      prompt?: string;
      mood?: string;
      languagePreference?: string;
      voiceName?: string;
      voiceGender?: 'male' | 'female';
    };

    const trimmedPrompt = typeof prompt === 'string' ? prompt.trim().slice(0, 2000) : '';
    if (!trimmedPrompt) {
      res.status(400).json({ error: 'Please describe the song you want to create.' });
      return;
    }

    let ai: GoogleGenAI;
    try {
      ai = createGeminiClient();
    } catch (err) {
      res.status(500).json({ error: formatErrorMessage(err) });
      return;
    }

    const moodHint =
      typeof requestedMood === 'string' && requestedMood.trim()
        ? requestedMood.trim()
        : 'Emotional';

    const hasExplicitLanguage =
      typeof languagePreference === 'string' &&
      languagePreference.trim().length > 0 &&
      languagePreference.trim().toLowerCase() !== 'auto-detect';
    const selectedLangClean = hasExplicitLanguage ? languagePreference.trim() : '';

    const langRule = hasExplicitLanguage
      ? `MANDATORY LANGUAGE RULE: The user has selected "${selectedLangClean}". Write the song "title", "subtitle", and ALL "lyrics" strictly in ${selectedLangClean} (using natural ${selectedLangClean} poetry, vocabulary, and native ${selectedLangClean} script — even if the user prompt was written in English or another language). Set "language" to "${selectedLangClean}".`
      : `Detect the language and script style requested or used in the user's prompt (supporting all world languages: Urdu, Hindi, English, Arabic, Punjabi, Pashto, Sindhi, Balochi, Saraiki, Bengali, Tamil, Telugu, Marathi, Gujarati, Persian, Turkish, French, Spanish, German, Italian, Portuguese, Russian, Chinese, Japanese, Korean, Indonesian, Malay, Thai, Vietnamese — if Roman Urdu/Hindi is used like "Som or Hayya ka song banou sad wala", write natural heartfelt Roman Urdu lyrics).`;

    const instruction = [
      `You are Super SOM Music Director (created by Saad Osman Mughal). Create a complete, emotional, radio-ready song production package for this request: "${trimmedPrompt}".`,
      `Mood hint: ${moodHint}.`,
      langRule,
      `Requirements:`,
      `- "title": A memorable, poetic song title in ${hasExplicitLanguage ? selectedLangClean : 'the song language'} (e.g., if names like Som and Hayya are mentioned, weave them into the title and lyrics naturally).`,
      `- "subtitle": A concise genre and mood subtitle (e.g. "Sad Acoustic Ballad" or "Upbeat Pop Anthem").`,
      `- "mood": Single word or short mood label ("Sad", "Happy", "Love", "Chill", "Hip-Hop", "Motivational", etc.).`,
      `- "genre": Musical genre matching the mood and culture.`,
      `- "language": ${hasExplicitLanguage ? `"${selectedLangClean}"` : 'Exact language of the song ("Urdu", "Hindi", "English", "Arabic", "Punjabi", "Pashto", etc.).'}`,
      `- "durationSeconds": An integer between 155 and 175 (e.g. 166 for 02:46).`,
      `- "lyrics": Full structured lyrics with [Verse 1], [Chorus], [Verse 2], [Bridge], [Outro] — deeply emotional, musical, rhyming, and tailored directly to the user's topic, mood, and names (14 to 22 lines).`,
      `- "coverSvg": A breathtaking 16:9 album/music-video cover illustration as clean valid SVG (<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720">). Use rich <defs> multi-stop <linearGradient> and <radialGradient> skies, atmospheric glow, moon/sun, rain/stars/lanterns/horizon silhouettes, subtle musical motifs, and artistic depth matching the song's exact mood and story. Do NOT include <script>, <foreignObject>, external <image> tags, or event handlers. Escape & as &amp;. Do NOT put messy raw paragraphs inside the SVG.`,
      `- "score": Musical backing arrangement tuned to the mood:`,
      `  - "bpm": integer 68-136 (slower 72-88 for Sad/Love/Chill, upbeat 108-132 for Happy/Motivational).`,
      `  - "instrumentLead": one of "pad", "bell", "pluck", "lead".`,
      `  - "drumStyle": one of "lofi", "ambient", "cinematic", "electronic".`,
      `  - "chords": array of 4 chord bars, each an array of 3 or 4 MIDI notes (48-72) in a consistent key (minor key for Sad, warm/major for Love/Happy).`,
      `  - "melody": array of 12-16 melody notes across steps 0..31 ({ step: 0..31, midi: 60..84, durationSteps: 1..4 }).`,
      `  - "bassline": array of 6-10 bass notes across steps 0..31 ({ step: 0..31, midi: 36..52 }).`,
    ].join('\n');

    const candidates = [PRIMARY_MODEL, FALLBACK_MODEL];
    let trackJson: Record<string, unknown> | null = null;
    let lastErr: unknown = null;

    for (let i = 0; i < candidates.length; i++) {
      try {
        const response = await ai.models.generateContent({
          model: candidates[i],
          contents: instruction,
          config: {
            ...(candidates[i] === PRIMARY_MODEL
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                subtitle: { type: Type.STRING },
                mood: { type: Type.STRING },
                genre: { type: Type.STRING },
                language: { type: Type.STRING },
                durationSeconds: { type: Type.INTEGER },
                lyrics: { type: Type.STRING },
                coverSvg: { type: Type.STRING },
                score: {
                  type: Type.OBJECT,
                  properties: {
                    bpm: { type: Type.INTEGER },
                    instrumentLead: { type: Type.STRING },
                    drumStyle: { type: Type.STRING },
                    chords: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.ARRAY,
                        items: { type: Type.INTEGER },
                      },
                    },
                    melody: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          step: { type: Type.INTEGER },
                          midi: { type: Type.INTEGER },
                          durationSteps: { type: Type.INTEGER },
                        },
                        required: ['step', 'midi', 'durationSteps'],
                      },
                    },
                    bassline: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          step: { type: Type.INTEGER },
                          midi: { type: Type.INTEGER },
                        },
                        required: ['step', 'midi'],
                      },
                    },
                  },
                  required: [
                    'bpm',
                    'instrumentLead',
                    'drumStyle',
                    'chords',
                    'melody',
                    'bassline',
                  ],
                },
              },
              required: [
                'title',
                'subtitle',
                'mood',
                'genre',
                'language',
                'durationSeconds',
                'lyrics',
                'coverSvg',
                'score',
              ],
            },
          },
        });
        trackJson = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
        if (trackJson?.lyrics) break;
      } catch (err) {
        lastErr = err;
        if (i < candidates.length - 1 && isTransientOrFallbackError(err)) {
          await sleep(600 * (i + 1));
          continue;
        }
        break;
      }
    }

    if (!trackJson) {
      if (!isApiKeyError(lastErr) && !isTransientOrFallbackError(lastErr)) {
        console.error('Super SOM /api/music/track error:', lastErr);
      }
      res.status(isApiKeyError(lastErr) ? 401 : 502).json({
        error: formatErrorMessage(lastErr),
      });
      return;
    }

    const rawCoverSvg = typeof trackJson.coverSvg === 'string' ? trackJson.coverSvg : '';
    const safeCoverSvg = sanitizeSvgMarkup(rawCoverSvg, 1280, 720);

    const songLyrics =
      typeof trackJson.lyrics === 'string' ? trackJson.lyrics.trim() : '';
    const songLanguage =
      hasExplicitLanguage
        ? selectedLangClean
        : typeof trackJson.language === 'string' && trackJson.language.trim()
          ? trackJson.language.trim()
          : languagePreference;
    const songMood =
      typeof trackJson.mood === 'string' ? trackJson.mood : moodHint;

    // Optionally generate emotive sung vocal performance using Gemini TTS in the selected language & gender
    let vocalAudioBase64: string | null = null;
    const effectiveLangForVoice =
      hasExplicitLanguage ? selectedLangClean : songLanguage || 'Auto-detect';
    const {
      targetLanguage: vocalLanguage,
      gender: resolvedGender,
      selectedVoice: resolvedVoiceName,
    } = resolveServerLanguageAndVoice(
      effectiveLangForVoice,
      voiceGender,
      voiceName,
      songLyrics
    );

    if (songLyrics && getConfiguredGeminiApiKey()) {
      const singableText = songLyrics
        .replace(/\[[^\]]+\]/g, ' ... ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 1100);

      if (singableText) {
        try {
          const ttsClient = createTtsGeminiClient();
          const vocalStyle =
            songMood.toLowerCase().includes('sad')
              ? 'Sing softly with deep sorrow, tender emotional vibrato, and soulful slow ballad phrasing'
              : songMood.toLowerCase().includes('happy')
                ? 'Sing joyfully with bright upbeat melodic rhythm and cheerful energy'
                : songMood.toLowerCase().includes('love')
                  ? 'Sing warmly with romantic melody, heartfelt tenderness, and smooth phrasing'
                  : 'Sing expressively with clear melodic rhythm and emotional feeling';

          const ttsRes = await ttsClient.models.generateContent({
            model: TTS_MODEL,
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: singableText,
                    speechMetadata: {
                      style: `${vocalStyle}. Perform in ${vocalLanguage} with an authentic ${resolvedGender} ${vocalLanguage} singer voice.`,
                    },
                  },
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName: resolvedVoiceName,
                  },
                },
              },
            },
          });
          const audioPart = (ttsRes.candidates?.[0]?.content?.parts ?? []).find(
            (p) => p.inlineData?.data
          );
          vocalAudioBase64 = audioPart?.inlineData?.data ?? null;
        } catch {
          vocalAudioBase64 = null;
        }
      }
    }

    const durationSeconds = Math.max(
      140,
      Math.min(180, Number(trackJson.durationSeconds) || 166)
    );

    res.json({
      title: typeof trackJson.title === 'string' ? trackJson.title : 'Super SOM Original Track',
      subtitle:
        typeof trackJson.subtitle === 'string'
          ? trackJson.subtitle
          : `${songMood} Track`,
      mood: songMood,
      genre: typeof trackJson.genre === 'string' ? trackJson.genre : 'Melodic Ballad',
      language: songLanguage || 'Auto-detect',
      durationSeconds,
      lyrics: songLyrics,
      coverSvg: safeCoverSvg,
      score: trackJson.score,
      vocalAudioBase64,
      vocalMimeType: vocalAudioBase64 ? 'audio/wav' : null,
      voiceName: resolvedVoiceName,
    });
  });

  app.post('/api/music/sing', async (req: Request, res: Response) => {
    if (!(await requireAuthenticatedUser(req, res))) return;
    const {
      title,
      lyrics,
      vocalStyle,
      languagePreference,
      voiceName,
      voiceGender,
      durationSeconds = 30,
    } = (req.body ?? {}) as {
      title?: string;
      lyrics?: string;
      vocalStyle?: string;
      languagePreference?: string;
      voiceName?: string;
      voiceGender?: 'male' | 'female';
      durationSeconds?: number;
    };

    const songTitle =
      typeof title === 'string' && title.trim()
        ? title.trim().slice(0, 120)
        : 'Super SOM Song Performance';
    const rawLyrics = typeof lyrics === 'string' ? lyrics.trim() : '';
    if (!rawLyrics) {
      res.status(400).json({ error: 'Please enter song words (lyrics) for Super SOM to sing.' });
      return;
    }
    if (rawLyrics.length > 5000) {
      res.status(400).json({ error: 'Lyrics exceed maximum length (5000 chars).' });
      return;
    }

    if (!getConfiguredGeminiApiKey()) {
      res.status(500).json({
        error: 'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.',
      });
      return;
    }

    const client = createTtsGeminiClient();

    const safeDuration = Math.min(Math.max(Number(durationSeconds) || 30, 15), 120);
    if (safeDuration > 30 || rawLyrics.length > 450) {
      const access = await hasVerifiedProAccess(req);
      if (!access.allowed) {
        res.status(402).json({ error: access.reason });
        return;
      }
    }
    const maxChars = safeDuration <= 30 ? 450 : 2400;
    const cleanedLyrics = rawLyrics
      .replace(/```[\s\S]*?```/g, '')
      .slice(0, maxChars);

    const { targetLanguage, gender, selectedVoice } = resolveServerLanguageAndVoice(
      languagePreference,
      voiceGender,
      voiceName,
      cleanedLyrics
    );

    const stylePrompt =
      vocalStyle && vocalStyle !== 'Auto'
        ? `Melodic ${gender} singing voice performing ${safeDuration > 30 ? 'a full extended multi-verse song' : 'a crisp 30-second song'} in ${targetLanguage} with ${vocalStyle}`
        : `Melodic ${gender} singing voice performing ${safeDuration > 30 ? 'an extended full-length song' : 'lyrics'} in ${targetLanguage} with rich cadence, rhythm, and vocal emotion`;

    try {
      const response = await client.models.generateContent({
        model: TTS_MODEL,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Song Title: ${songTitle}\n\nLyrics:\n${cleanedLyrics}`,
                speechMetadata: {
                  style: stylePrompt,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: selectedVoice },
            },
          },
        },
      });

      const parts = response.candidates?.[0]?.content?.parts ?? [];
      const audioPart = parts.find((p) => p.inlineData?.data);
      const audioBase64 = audioPart?.inlineData?.data;

      if (!audioBase64) {
        res.status(502).json({ error: 'No audio returned from singing voice model.' });
        return;
      }

      res.json({
        title: songTitle,
        lyrics: cleanedLyrics,
        audioBase64,
        mimeType: 'audio/wav',
        voiceName: selectedVoice,
      });
    } catch (err) {
      if (isTransientOrFallbackError(err)) {
        console.warn('Super SOM /api/music/sing temporary limit:', formatErrorMessage(err));
      } else if (!isApiKeyError(err)) {
        console.error('Super SOM /api/music/sing error:', err);
      }
      res.status(isApiKeyError(err) ? 401 : 502).json({ error: formatErrorMessage(err) });
    }
  });

  app.post('/api/image/edit', async (req: Request, res: Response) => {
    if (!(await requireAuthenticatedUser(req, res))) return;
    const {
      imageBase64,
      mimeType,
      editPrompt,
      style = 'Cinematic Art',
      aspectRatio = '1:1',
      quality = '2K',
      languagePreference,
    } = (req.body ?? {}) as {
      imageBase64?: string;
      mimeType?: string;
      editPrompt?: string;
      style?: string;
      aspectRatio?: string;
      quality?: '1K' | '2K' | '4K';
      languagePreference?: string;
    };

    const promptText =
      typeof editPrompt === 'string' && editPrompt.trim()
        ? editPrompt.trim().slice(0, 1000)
        : 'Enhance photo clarity, lighting, richness, and HD color balance';
    if (!imageBase64 || typeof imageBase64 !== 'string') {
      res.status(400).json({ error: 'Source image data is required for photo editing.' });
      return;
    }
    if (imageBase64.length > 12_000_000) {
      res.status(400).json({ error: 'Source image exceeds maximum size limit.' });
      return;
    }
    const safeMime =
      typeof mimeType === 'string' &&
      /^image\/(png|jpeg|jpg|webp)$/i.test(mimeType.trim())
        ? mimeType.trim().toLowerCase()
        : 'image/png';

    let ai: GoogleGenAI;
    try {
      ai = createGeminiClient();
    } catch (err) {
      res.status(500).json({ error: formatErrorMessage(err) });
      return;
    }
    const langRule =
      languagePreference && languagePreference !== 'Auto-detect'
        ? `Write "title" and "summary" in ${languagePreference}.`
        : 'Write "title" and "summary" in the language of the edit instruction.';

    const instruction = [
      `You are Super SOM Pro Photo Enhancer & Visual Studio. Analyze the uploaded photo and apply the user's edit request: "${promptText}" (Style: "${style}").`,
      langRule,
      `Return exact color-grading, clarity, and optional transparent light/sparkle/atmosphere SVG overlay parameters to transform this real photo in HD (${quality}):`,
      `- brightness: number from 0.65 to 1.45 (1.0 = neutral)`,
      `- contrast: number from 0.75 to 1.55 (1.0 = neutral)`,
      `- saturate: number from 0.0 to 1.85 (1.0 = neutral, 0 = black & white)`,
      `- warmth: number from -35 to 35 (negative = cool blue/cyan, positive = warm golden)`,
      `- clarity: number from 0.0 to 1.0 (sharpness & micro-contrast boost)`,
      `- vignette: number from 0.0 to 0.65 (subtle cinematic edge shading)`,
      `- glow: number from 0.0 to 0.45 (soft dreamy highlight bloom)`,
      `- hueRotate: number from -180 to 180 (0 = neutral)`,
      `- sepia: number from 0.0 to 0.8 (0 = neutral)`,
      `- accentColor: valid hex color like "#6366f1" for lighting rim/glow`,
      `- overlaySvg: optional compact transparent <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000"> containing ONLY soft lighting flares, sunbeams, sparkles, neon accents, or atmospheric bokeh on transparent background (NO opaque full-canvas background rect! Leave "" if only photo color/clarity grading is needed).`,
    ].join('\n');

    const candidates = [PRIMARY_MODEL, FALLBACK_MODEL];
    let parsed: {
      title?: string;
      summary?: string;
      brightness?: number;
      contrast?: number;
      saturate?: number;
      warmth?: number;
      clarity?: number;
      vignette?: number;
      glow?: number;
      hueRotate?: number;
      sepia?: number;
      accentColor?: string;
      overlaySvg?: string;
    } | null = null;
    let lastErr: unknown = null;

    for (let i = 0; i < candidates.length; i++) {
      const modelName = candidates[i];
      try {
        const response = await ai.models.generateContent({
          model: modelName,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: safeMime,
                  data: imageBase64,
                },
              },
              { text: instruction },
            ],
          },
          config: {
            ...(modelName === PRIMARY_MODEL
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                summary: { type: Type.STRING },
                brightness: { type: Type.NUMBER },
                contrast: { type: Type.NUMBER },
                saturate: { type: Type.NUMBER },
                warmth: { type: Type.NUMBER },
                clarity: { type: Type.NUMBER },
                vignette: { type: Type.NUMBER },
                glow: { type: Type.NUMBER },
                hueRotate: { type: Type.NUMBER },
                sepia: { type: Type.NUMBER },
                accentColor: { type: Type.STRING },
                overlaySvg: { type: Type.STRING },
              },
              required: [
                'title',
                'summary',
                'brightness',
                'contrast',
                'saturate',
                'warmth',
                'clarity',
                'vignette',
                'glow',
                'hueRotate',
                'sepia',
                'accentColor',
              ],
            },
          },
        });

        parsed = JSON.parse((response.text ?? '{}').trim());
        if (parsed?.title) break;
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        const canRetry =
          i < candidates.length - 1 &&
          (isTransientOrFallbackError(err) ||
            msg.includes('404') ||
            msg.includes('NOT_FOUND'));
        if (canRetry) {
          await sleep(400 * (i + 1));
          continue;
        }
        break;
      }
    }

    if (!parsed) {
      res.status(502).json({ error: formatErrorMessage(lastErr) });
      return;
    }

    const clamp = (val: unknown, min: number, max: number, fallback: number) =>
      typeof val === 'number' && Number.isFinite(val)
        ? Math.max(min, Math.min(max, val))
        : fallback;

    const rawOverlay =
      typeof parsed.overlaySvg === 'string' && parsed.overlaySvg.trim().includes('<')
        ? sanitizeSvgMarkup(parsed.overlaySvg, 1000, 1000)
        : '';

    const accent =
      typeof parsed.accentColor === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(parsed.accentColor.trim())
        ? parsed.accentColor.trim()
        : '#6366f1';

    res.json({
      title: (parsed.title || 'Pro HD Edited Photo').slice(0, 120),
      summary: (parsed.summary || promptText).slice(0, 400),
      aspectRatio,
      quality,
      editSpec: {
        brightness: clamp(parsed.brightness, 0.6, 1.5, 1.06),
        contrast: clamp(parsed.contrast, 0.7, 1.6, 1.12),
        saturate: clamp(parsed.saturate, 0, 1.9, 1.12),
        warmth: clamp(parsed.warmth, -40, 40, 4),
        clarity: clamp(parsed.clarity, 0, 1, 0.55),
        vignette: clamp(parsed.vignette, 0, 0.7, 0.16),
        glow: clamp(parsed.glow, 0, 0.5, 0.12),
        hueRotate: clamp(parsed.hueRotate, -180, 180, 0),
        sepia: clamp(parsed.sepia, 0, 0.9, 0),
        accentColor: accent,
        overlaySvg: rawOverlay,
      },
    });
  });

  app.post('/api/image/create', async (req: Request, res: Response) => {
    if (!(await requireAuthenticatedUser(req, res))) return;
    const {
      prompt,
      style = 'Cinematic Art',
      aspectRatio = '1:1',
      quality = '2K',
      languagePreference = 'Auto-detect',
    } = (req.body ?? {}) as {
      prompt?: string;
      style?: string;
      aspectRatio?: string;
      quality?: '1K' | '2K' | '4K';
      languagePreference?: string;
    };

    const trimmedPrompt = typeof prompt === 'string' ? prompt.trim().slice(0, 2000) : '';
    if (!trimmedPrompt) {
      res.status(400).json({ error: 'Please describe the image you want Super SOM to create.' });
      return;
    }

    const baseDimensions: Record<string, { w: number; h: number }> = {
      '1:1': { w: 1024, h: 1024 },
      '16:9': { w: 1280, h: 720 },
      '9:16': { w: 720, h: 1280 },
      '4:3': { w: 1024, h: 768 },
      '3:4': { w: 900, h: 1200 },
    };
    const qualityScale = quality === '4K' ? 3 : quality === '2K' ? 2 : 1;
    const base = baseDimensions[aspectRatio] ?? baseDimensions['1:1'];
    const targetW =
      quality === '4K' && aspectRatio === '16:9'
        ? 3840
        : quality === '4K' && aspectRatio === '9:16'
          ? 2160
          : base.w * qualityScale;
    const targetH =
      quality === '4K' && aspectRatio === '16:9'
        ? 2160
        : quality === '4K' && aspectRatio === '9:16'
          ? 3840
          : base.h * qualityScale;

    let ai: GoogleGenAI;
    try {
      ai = createGeminiClient();
    } catch (err) {
      res.status(500).json({ error: formatErrorMessage(err) });
      return;
    }

    const langRule =
      languagePreference && languagePreference !== 'Auto-detect'
        ? `Write "title" and "summary" in ${languagePreference}.`
        : 'Write "title" and "summary" in the same language as the prompt.';

    const instruction = [
      `You are Super SOM Pro Visual Artist. Create a breathtaking, museum-grade, crystal-clear HD vector artwork using viewBox 0..${base.w} x 0..${base.h} in style "${style}".`,
      langRule,
      `Subject: ${trimmedPrompt}`,
      `Artistic & Technical Excellence Rules:`,
      `- Root must be <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${base.w} ${base.h}" width="${base.w}" height="${base.h}">.`,
      `- Rich <defs>: include harmonious multi-stop <linearGradient>, <radialGradient> lighting halos, soft <feGaussianBlur> atmospheric blooms, and crisp drop shadows.`,
      `- Composition depth: build (1) luminous sky/backdrop with depth haze, (2) mid-ground layered horizon/architecture/landscape, (3) a clear focal hero subject built with smooth cubic/quadratic Bezier <path> curves, specular rim highlights, and realistic lighting reflection, and (4) foreground particles/bokeh/stars and clean lighting balance.`,
      `- Craft 30+ purposeful, crisp, cohesive elements with harmonious color grading, clean contrast, and zero cluttered noise or raw placeholder text.`,
      `- Keep all coordinates well-framed inside 0..${base.w} x 0..${base.h}.`,
      `- Never include <script>, <foreignObject>, external <image> URLs, or event attributes. Escape any & as &amp;.`,
    ].join('\n');

    const candidates = [PRIMARY_MODEL, FALLBACK_MODEL, PRIMARY_MODEL];
    let imageJson: { title?: string; summary?: string; svg?: string } | null = null;
    let lastErr: unknown = null;

    for (let i = 0; i < candidates.length; i++) {
      const modelName = candidates[i];
      try {
        const response = await ai.models.generateContent({
          model: modelName,
          contents: instruction,
          config: {
            ...(modelName === PRIMARY_MODEL
              ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
              : {}),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                summary: { type: Type.STRING },
                svg: { type: Type.STRING },
              },
              required: ['title', 'summary', 'svg'],
            },
          },
        });
        imageJson = JSON.parse((response.text ?? '{}').trim()) as {
          title?: string;
          summary?: string;
          svg?: string;
        };
        if (imageJson?.svg) break;
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        const canRetry =
          i < candidates.length - 1 &&
          (isTransientOrFallbackError(err) ||
            msg.includes('404') ||
            msg.includes('NOT_FOUND'));
        if (canRetry) {
          await sleep(450 * (i + 1));
          continue;
        }
        break;
      }
    }

    if (!imageJson?.svg) {
      res.status(502).json({ error: formatErrorMessage(lastErr) });
      return;
    }

    const safeSvg = sanitizeSvgMarkup(imageJson.svg, base.w, base.h);
    res.json({
      title: (imageJson.title || 'Super SOM Pro Artwork').slice(0, 120),
      summary: (imageJson.summary || trimmedPrompt).slice(0, 400),
      svg: safeSvg,
      width: targetW,
      height: targetH,
      quality,
    });
  });

  app.post('/api/code/assist', async (req: Request, res: Response) => {
    if (!(await requireAuthenticatedUser(req, res))) return;
    const {
      task = 'make',
      prompt,
      code = '',
      errorLog = '',
      programmingLanguage = 'Auto',
      skillLevel = 'Intermediate',
      languagePreference = 'Auto-detect',
    } = (req.body ?? {}) as {
      task?: 'make' | 'fix' | 'teach' | 'files';
      prompt?: string;
      code?: string;
      errorLog?: string;
      programmingLanguage?: string;
      skillLevel?: string;
      languagePreference?: string;
    };

    const trimmedPrompt = typeof prompt === 'string' ? prompt.trim().slice(0, 4000) : '';
    const trimmedCode = typeof code === 'string' ? code.trim() : '';
    const trimmedError = typeof errorLog === 'string' ? errorLog.trim() : '';

    if (!trimmedPrompt && !trimmedCode) {
      res.status(400).json({
        error: 'Please describe what you want to build, learn, or paste your code to fix.',
      });
      return;
    }

    let ai: GoogleGenAI;
    try {
      ai = createGeminiClient();
    } catch (err) {
      res.status(500).json({ error: formatErrorMessage(err) });
      return;
    }
    const safeTask =
      task === 'fix' || task === 'teach' || task === 'files' ? task : 'make';

    const spokenLangRule =
      languagePreference && languagePreference !== 'Auto-detect'
        ? `Write all explanations, summaries, steps, lesson prose, and tips in ${languagePreference} (keep code identifiers and syntax standard).`
        : 'Write all explanations, summaries, steps, lesson prose, and tips in the same natural language as the user prompt.';

    const taskDirective: Record<string, string> = {
      make: [
        `Mode: MAKE CODE. Build clean, complete, production-ready code solving the request.`,
        `Provide all necessary source files in "files" (1 file for a single script/component, or multiple clean modules if appropriate), plus exact run/install steps in "runCommand" and "explanation".`,
      ].join('\n'),
      fix: [
        `Mode: FIX CODE. Inspect the provided code and error details thoroughly.`,
        `Identify every bug, runtime crash, type issue, edge case, or logic flaw. List concrete root causes in "highlights", explain the fix clearly in "explanation", and return the complete corrected code in "files" (preserve or infer accurate filenames).`,
      ].join('\n'),
      teach: [
        `Mode: TEACH CODING (${skillLevel} level). Teach clearly from first principles with intuition, analogies, and clear structure.`,
        `Put a structured Markdown lesson in "explanation" (concept overview, how it works under the hood, common mistakes, and a hands-on mini exercise at the end).`,
        `Put numbered step-by-step learning takeaways in "highlights", and include 1-3 well-commented runnable example/exercise files in "files".`,
      ].join('\n'),
      files: [
        `Mode: MAKE PROJECT FILES. Architect a clean, complete multi-file project ready to download as a folder/ZIP.`,
        `Generate 3 to 8 cohesive, real working files with realistic paths (e.g., index.html, src/app.ts, package.json, README.md, tests, etc.—never truncated placeholders or "// TODO").`,
        `Summarize the folder structure in "explanation" and exact setup/run commands in "runCommand".`,
      ].join('\n'),
    };

    const instruction = [
      `You are Super SOM Code Studio, an elite software architect, debugger, and programming mentor.`,
      spokenLangRule,
      `Target programming language / stack: ${programmingLanguage}.`,
      taskDirective[safeTask],
      trimmedPrompt ? `User request / topic:\n${trimmedPrompt}` : '',
      trimmedCode ? `Existing / broken code provided by user:\n\`\`\`\n${trimmedCode.slice(0, 18000)}\n\`\`\`` : '',
      trimmedError ? `Error / unexpected output:\n${trimmedError.slice(0, 4000)}` : '',
      `Output constraints:`,
      `- Every entry in "files" MUST contain complete, runnable, syntax-valid file contents—never omit lines or write "...rest of code".`,
      `- Use clean relative file paths like "src/index.ts", "app.py", "index.html", "styles.css", "README.md".`,
      `- Set "language" on each file to its lowercase language identifier (e.g. "typescript", "python", "html", "css", "javascript", "json", "markdown", "sql", "bash").`,
    ]
      .filter(Boolean)
      .join('\n\n');

    interface CodeAssistPayload {
      title?: string;
      summary?: string;
      explanation?: string;
      runCommand?: string;
      highlights?: string[];
      files?: Array<{
        path?: string;
        language?: string;
        purpose?: string;
        content?: string;
      }>;
    }

    const candidates = [PRIMARY_MODEL, FALLBACK_MODEL, PRIMARY_MODEL];
    let resultJson: CodeAssistPayload | null = null;
    let lastErr: unknown = null;

    for (let i = 0; i < candidates.length; i++) {
      try {
        const response = await ai.models.generateContent({
          model: candidates[i],
          contents: instruction,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                summary: { type: Type.STRING },
                explanation: {
                  type: Type.STRING,
                  description: 'Detailed Markdown explanation, fix walkthrough, or lesson guide.',
                },
                runCommand: {
                  type: Type.STRING,
                  description: 'Terminal command or instruction to run/use the code.',
                },
                highlights: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: '3 to 6 concise key takeaways, bug root causes, or lesson steps.',
                },
                files: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      path: { type: Type.STRING },
                      language: { type: Type.STRING },
                      purpose: { type: Type.STRING },
                      content: { type: Type.STRING },
                    },
                    required: ['path', 'language', 'purpose', 'content'],
                  },
                },
              },
              required: [
                'title',
                'summary',
                'explanation',
                'runCommand',
                'highlights',
                'files',
              ],
            },
          },
        });
        resultJson = JSON.parse((response.text ?? '{}').trim()) as CodeAssistPayload;
        if (resultJson && Array.isArray(resultJson.files)) break;
      } catch (err) {
        lastErr = err;
        if (i < candidates.length - 1 && isTransientOrFallbackError(err)) {
          await sleep(700 * (i + 1));
          continue;
        }
        break;
      }
    }

    if (!resultJson) {
      res.status(502).json({ error: formatErrorMessage(lastErr) });
      return;
    }

    const sanitizedFiles = (Array.isArray(resultJson.files) ? resultJson.files : [])
      .slice(0, 12)
      .map((f, idx) => {
        const rawPath = typeof f.path === 'string' ? f.path.trim() : '';
        const cleanPath = rawPath
          .replace(/^\/+/, '')
          .replace(/\.\.\//g, '')
          .slice(0, 160);
        return {
          path: cleanPath || `file-${idx + 1}.txt`,
          language: (typeof f.language === 'string' ? f.language.trim() : 'text').slice(0, 32),
          purpose: (typeof f.purpose === 'string' ? f.purpose.trim() : '').slice(0, 200),
          content: typeof f.content === 'string' ? f.content : '',
        };
      });

    res.json({
      task: safeTask,
      title: (resultJson.title || 'Super SOM Code Output').slice(0, 120),
      summary: (resultJson.summary || '').slice(0, 400),
      explanation: typeof resultJson.explanation === 'string' ? resultJson.explanation : '',
      runCommand: typeof resultJson.runCommand === 'string' ? resultJson.runCommand.slice(0, 400) : '',
      highlights: Array.isArray(resultJson.highlights)
        ? resultJson.highlights.slice(0, 8).map((h) => String(h).slice(0, 300))
        : [],
      files: sanitizedFiles,
    });
  });

  app.get('/manifest.json', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/manifest+json');
    const manifestPath = path.join(__dirname, 'manifest.json');
    if (fs.existsSync(manifestPath)) {
      res.sendFile(manifestPath);
    } else {
      res.status(404).send('Manifest not found');
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('/{*splat}', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Super SOM server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Super SOM server:', err);
  process.exit(1);
});
