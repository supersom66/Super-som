import { GoogleGenAI, type Content, type Part } from '@google/genai';

// Super SOM chat endpoint. Streams Server-Sent Events in the same format the
// frontend (src/App.tsx) already parses: {type: 'delta' | 'sources' | 'done' | 'error'}.
// Gemini credentials are injected at runtime by Netlify AI Gateway.

const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.5-flash-lite';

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

const ai = new GoogleGenAI({});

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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function errText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function isQuotaOrRateError(err: unknown): boolean {
  const raw = errText(err);
  return (
    raw.includes('RESOURCE_EXHAUSTED') ||
    raw.includes('429') ||
    raw.includes('Too Many Requests') ||
    raw.toLowerCase().includes('quota')
  );
}

function isTransientOrFallbackError(err: unknown): boolean {
  const raw = errText(err);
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

function buildSystemInstruction(body: ChatRequestBody): string {
  const { languagePreference, persona, customInstructions, userContext, toolMode } = body;
  const today = new Date().toISOString().split('T')[0];
  const langRule =
    languagePreference && languagePreference !== 'Auto-detect'
      ? `Always respond in ${languagePreference}, unless the user explicitly asks for a translation or text in another specific language.`
      : `Automatically detect the language of the user's latest message and respond fluently and naturally in that exact same language (supporting all world languages, scripts, and dialects).`;

  const personaRule = persona && PERSONA_GUIDANCE[persona] ? PERSONA_GUIDANCE[persona] : '';
  const toolModeRule = toolMode && TOOL_MODE_GUIDANCE[toolMode] ? TOOL_MODE_GUIDANCE[toolMode] : '';
  const userContextRule =
    typeof userContext === 'string' && userContext.trim()
      ? `User Profile & Context:\n${userContext.trim().slice(0, 8000)}`
      : '';
  const customInstructionsRule =
    typeof customInstructions === 'string' && customInstructions.trim()
      ? `User Custom Response Instructions:\n${customInstructions.trim().slice(0, 8000)}`
      : '';

  return [
    `You are Super SOM AI (Super Saad Osman Mughal AI — Saad Osman Mughal ka apna AI dost), an all-in-one universal AI assistant known for deep encyclopedic knowledge across the entire world and universe—spanning astrophysics, science, world history, cultures, mathematics, software engineering, philosophy, medicine, arts, and live current affairs.`,
    `Today's date is ${today}.`,
    langRule,
    ...(personaRule ? [personaRule] : []),
    ...(toolModeRule ? [toolModeRule] : []),
    ...(userContextRule ? [userContextRule] : []),
    ...(customInstructionsRule ? [customInstructionsRule] : []),
    `Communication style:`,
    `- Be warm, clear, confident, and remarkably helpful—like a brilliant companion.`,
    `- Format answers cleanly with Markdown (short paragraphs, clear bullet lists, comparison tables when useful, and properly tagged code blocks).`,
    `- Give direct, accurate answers first, followed by helpful depth or context when appropriate.`,
    `- When referring to yourself, call yourself Super SOM AI (Super Saad Osman Mughal AI). Do not claim to be Meta AI, ChatGPT, or reference underlying model names.`,
  ].join('\n');
}

function toGeminiContents(messages: IncomingMessage[]): Content[] {
  const contents: Content[] = [];
  for (const msg of messages) {
    if (!msg || typeof msg !== 'object') continue;
    const parts: Part[] = [];
    if (msg.image?.data && msg.image?.mimeType) {
      parts.push({ inlineData: { mimeType: msg.image.mimeType, data: msg.image.data } });
    }
    if (msg.attachment?.base64Data && msg.attachment?.mimeType) {
      parts.push({
        inlineData: { mimeType: msg.attachment.mimeType, data: msg.attachment.base64Data },
      });
    }
    const attachmentText = msg.attachment?.textContent?.trim()
      ? `\n\n[Attached ${msg.attachment.source === 'drive' ? 'Google Drive ' : ''}File: ${msg.attachment.name}]\n${msg.attachment.textContent.slice(0, 45000)}`
      : '';
    const trimmed = (typeof msg.text === 'string' ? msg.text : '').trim();
    const combinedText = `${trimmed}${attachmentText}`.trim();

    if (combinedText.length > 0) {
      parts.push({ text: combinedText });
    } else if (parts.length > 0) {
      parts.push({ text: 'Analyze this attached file and explain the key points.' });
    }
    if (parts.length > 0) {
      contents.push({ role: msg.role === 'model' ? 'model' : 'user', parts });
    }
  }
  return contents;
}

function extractReadableMessage(raw: string): string {
  let current = raw;
  for (let depth = 0; depth < 3; depth++) {
    try {
      const parsed = JSON.parse(current) as { error?: { message?: string } | string; message?: string };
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
  const raw = errText(err);
  if (isQuotaOrRateError(err)) {
    return 'Super SOM is receiving a lot of requests right now. Please wait a moment and try again.';
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('high demand')) {
    return 'Super SOM is temporarily experiencing high demand. Please try again in a few seconds.';
  }
  const readable = extractReadableMessage(raw);
  return readable || 'Unable to generate a response right now. Please try again.';
}

export default async (req: Request) => {
  if (req.method !== 'POST') {
    return Response.json({ error: 'Method not allowed.' }, { status: 405 });
  }

  let body: ChatRequestBody;
  try {
    body = (await req.json()) as ChatRequestBody;
  } catch {
    return Response.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const incomingMessages = Array.isArray(body?.messages) ? body.messages : [];
  if (incomingMessages.length === 0) {
    return Response.json({ error: 'Please enter a message to ask Super SOM.' }, { status: 400 });
  }

  const contents = toGeminiContents(incomingMessages.slice(-24));
  if (contents.length === 0) {
    return Response.json({ error: 'Message content cannot be empty.' }, { status: 400 });
  }

  const wantSearch = body.useWebSearch === true || body.toolMode === 'deep_research';
  const systemInstruction = buildSystemInstruction(body);
  const attempts: ModelAttempt[] = wantSearch
    ? [
        { model: PRIMARY_MODEL, withSearch: true },
        { model: PRIMARY_MODEL, withSearch: false },
        { model: FALLBACK_MODEL, withSearch: false },
      ]
    : [
        { model: PRIMARY_MODEL, withSearch: false },
        { model: FALLBACK_MODEL, withSearch: false },
      ];

  const encoder = new TextEncoder();
  const abortSignal = req.signal;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (payload: Record<string, unknown>) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        } catch {
          closed = true;
        }
      };
      const finish = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          // already closed
        }
      };
      abortSignal?.addEventListener('abort', () => {
        closed = true;
      });

      try {
        let lastErr: unknown = null;
        let completed = false;

        for (let i = 0; i < attempts.length && !closed; i++) {
          const attempt = attempts[i];
          let emittedAnyText = false;
          try {
            const result = await ai.models.generateContentStream({
              model: attempt.model,
              contents,
              config: {
                systemInstruction,
                abortSignal,
                ...(attempt.withSearch ? { tools: [{ googleSearch: {} }] } : {}),
              },
            });

            const sourceMap = new Map<string, GroundingSource>();
            for await (const chunk of result) {
              if (closed) break;
              if (chunk.text) {
                emittedAnyText = true;
                send({ type: 'delta', text: chunk.text });
              }
              const groundingChunks = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;
              if (Array.isArray(groundingChunks)) {
                for (const gChunk of groundingChunks) {
                  const web = gChunk.web;
                  if (web?.uri && !sourceMap.has(web.uri)) {
                    sourceMap.set(web.uri, { uri: web.uri, title: (web.title || web.uri).trim() });
                  }
                }
              }
            }

            if (sourceMap.size > 0) {
              send({ type: 'sources', sources: Array.from(sourceMap.values()).slice(0, 6) });
            }
            completed = true;
            break;
          } catch (err) {
            lastErr = err;
            const canFallback =
              !closed &&
              !emittedAnyText &&
              i < attempts.length - 1 &&
              (isTransientOrFallbackError(err) || attempt.withSearch);
            if (canFallback) {
              await sleep(500 * (i + 1));
              continue;
            }
            throw err;
          }
        }

        if (completed) {
          send({ type: 'done' });
        } else if (lastErr) {
          throw lastErr;
        }
      } catch (err) {
        if (!closed) {
          console.error('Super SOM /api/chat error:', errText(err));
          send({ type: 'error', error: formatErrorMessage(err) });
        }
      } finally {
        finish();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
    },
  });
};

export const config = {
  path: '/api/chat',
};
