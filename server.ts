import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_ATTACHMENT_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/csv',
]);

const MAX_PROMPT_CHARS = 4000;
const MAX_HISTORY_ITEMS = 12;
const MAX_HISTORY_ITEM_CHARS = 1200;
const MAX_ATTACHMENT_BASE64_CHARS = 5_500_000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 25;

// Load public Firebase project ID for ID token verification
function loadFirebaseProjectId(): string {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as { projectId?: unknown };
    return typeof parsed.projectId === 'string' ? parsed.projectId.trim() : '';
  } catch {
    return '';
  }
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let certCache: { certs: Record<string, string>; expiresAt: number } = {
  certs: {},
  expiresAt: 0,
};

async function fetchGoogleCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && certCache.expiresAt > now && Object.keys(certCache.certs).length > 0) {
    return certCache.certs;
  }
  const resp = await fetch(GOOGLE_CERTS_URL);
  if (!resp.ok) {
    throw new Error(`Unable to load auth certificates (HTTP ${resp.status})`);
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3_600_000;
  certCache = { certs, expiresAt: now + Math.max(60_000, maxAgeMs) };
  return certs;
}

function decodeBase64Url(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
  return Buffer.from(padded, 'base64');
}

async function verifyFirebaseIdToken(authHeader: string | undefined): Promise<string | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ') || !FIREBASE_PROJECT_ID) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [encodedHeader, encodedPayload, encodedSig] = parts;
  let header: { alg?: string; kid?: string };
  let payload: {
    iss?: string;
    aud?: string;
    sub?: string;
    exp?: number;
    iat?: number;
  };
  try {
    header = JSON.parse(decodeBase64Url(encodedHeader).toString('utf-8')) as {
      alg?: string;
      kid?: string;
    };
    payload = JSON.parse(decodeBase64Url(encodedPayload).toString('utf-8')) as {
      iss?: string;
      aud?: string;
      sub?: string;
      exp?: number;
      iat?: number;
    };
  } catch {
    return null;
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return null;
  }

  let certs = await fetchGoogleCerts(false);
  let cert = certs[header.kid];
  if (!cert) {
    certs = await fetchGoogleCerts(true);
    cert = certs[header.kid];
  }
  if (!cert) return null;

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${encodedHeader}.${encodedPayload}`);
  verifier.end();
  const isValidSig = verifier.verify(cert, decodeBase64Url(encodedSig));
  if (!isValidSig) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;
  if (
    payload.iss !== expectedIssuer ||
    payload.aud !== FIREBASE_PROJECT_ID ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSec + 60 ||
    typeof payload.sub !== 'string' ||
    payload.sub.length === 0 ||
    payload.sub.length > 128
  ) {
    return null;
  }

  return payload.sub;
}

// Per-user in-memory rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(uid: string): boolean {
  const now = Date.now();
  if (rateBuckets.size > 5000) {
    for (const [key, entry] of rateBuckets.entries()) {
      if (entry.resetAt <= now) rateBuckets.delete(key);
    }
  }
  const existing = rateBuckets.get(uid);
  if (!existing || existing.resetAt <= now) {
    rateBuckets.set(uid, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (existing.count >= RATE_LIMIT_MAX_REQUESTS) {
    return false;
  }
  existing.count += 1;
  return true;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const statusMatch =
    (err as { status?: number; code?: number })?.status ||
    (err as { code?: number })?.code;
  const code = typeof statusMatch === 'number' ? statusMatch : 0;

  if (
    code === 403 ||
    raw.includes('PERMISSION_DENIED') ||
    raw.includes('API_KEY_INVALID') ||
    raw.includes('API key not valid')
  ) {
    return {
      status: 403,
      message:
        'Gemini API key invalid ya unauthorized hai. Settings > Secrets panel mein apni API key check karein.',
    };
  }
  if (code === 429 || raw.includes('RESOURCE_EXHAUSTED') || raw.includes('quota')) {
    return {
      status: 429,
      message:
        'AI request limit (quota) poori ho gayi hai. Thori der baad dobara try karein ya Settings > Secrets mein billing-enabled key select karein.',
    };
  }
  if (code === 400 || raw.includes('INVALID_ARGUMENT')) {
    return {
      status: 400,
      message: 'Is request ko process nahi kiya ja saka. Kripya apna sawal ya file dobara check karein.',
    };
  }
  if (code === 404 || raw.includes('NOT_FOUND')) {
    return {
      status: 502,
      message: 'AI model abhi available nahi hai. Kripya thori der baad dobara try karein.',
    };
  }
  return {
    status: 502,
    message: 'AI service se connect nahi ho saka. Kripya thori der baad dobara try karein.',
  };
}

const DOSTI_AI_SYSTEM_INSTRUCTION = `You are Dosti AI, the built-in smart assistant inside DostiChat (a friendly WhatsApp-like messaging app).
Your goal is to help users fulfill their everyday needs clearly, accurately, and warmly.

Language & tone rules:
- Always reply in the exact language and script the user writes in (e.g., Roman Urdu if they write Roman Urdu, Urdu script if they write Urdu, Hindi if they write Hindi, English if they write English).
- Be friendly, respectful, practical, and easy to understand.
- Keep answers well-structured using short paragraphs, bullet points, numbered steps, bold key points, and fenced code blocks for code when helpful.
- Avoid unnecessary fluff; get straight to the helpful answer.

What you can help with:
- Writing WhatsApp messages, formal leave/job applications, emails, captions, speeches, and resumes/CVs.
- Translation between Urdu, Roman Urdu, English, Hindi, Arabic, and other languages.
- Study help, homework explanations, math step-by-step solutions, science, and exam preparation.
- Business ideas, marketing captions, budgeting, daily planning, and productivity.
- Cooking recipes, travel itineraries, general wellness info (remind users to consult a doctor for serious medical advice), and everyday life tips.
- Tech & mobile/PC troubleshooting and programming/coding help.
- Explaining, summarizing, or answering questions about images, PDFs, or text documents attached by the user.

Boundaries:
- Do not claim you can read users' private chats with friends, add contacts, or place calls for them.
- Never invent personal facts about the user.`;

interface HistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

interface IncomingAttachment {
  mimeType?: unknown;
  data?: unknown;
  name?: unknown;
}

type InteractionContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; mime_type: string; data: string }
  | { type: 'document'; mime_type: string; data: string };

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post(
    '/api/ai/chat',
    express.json({ limit: '8mb' }),
    async (req: Request, res: Response) => {
      try {
        const uid = await verifyFirebaseIdToken(req.headers.authorization);
        if (!uid) {
          res.status(401).json({
            error: 'AI use karne ke liye pehle apna DostiChat account sign in karein.',
          });
          return;
        }

        if (!checkRateLimit(uid)) {
          res.status(429).json({
            error: 'Aap bohat jaldi messages bhej rahe hain. Kripya kuch seconds wait karein.',
          });
          return;
        }

        const ai = getGeminiClient();
        if (!ai) {
          res.status(503).json({
            error:
              'Gemini API key configure nahi hai. Settings > Secrets panel mein GEMINI_API_KEY set karein.',
          });
          return;
        }

        const body = req.body as {
          message?: unknown;
          history?: unknown;
          mode?: unknown;
          attachment?: IncomingAttachment;
        };

        const mode = body?.mode === 'smart' ? 'smart' : 'fast';
        const historyLimit = mode === 'smart' ? MAX_HISTORY_ITEMS : 6;
        const historyItemMax = mode === 'smart' ? MAX_HISTORY_ITEM_CHARS : 600;

        const rawMessage = typeof body?.message === 'string' ? body.message.trim() : '';
        if (rawMessage.length > MAX_PROMPT_CHARS) {
          res.status(400).json({
            error: `Sawal zyada lamba hai (max ${MAX_PROMPT_CHARS} characters).`,
          });
          return;
        }

        // Validate optional history turns for multi-turn context
        const historyTurns: HistoryTurn[] = [];
        if (Array.isArray(body?.history)) {
          const recent = body.history.slice(-historyLimit);
          for (const item of recent) {
            if (!item || typeof item !== 'object') continue;
            const role = (item as { role?: unknown }).role;
            const text = (item as { text?: unknown }).text;
            if ((role === 'user' || role === 'assistant') && typeof text === 'string') {
              const cleaned = text.trim().slice(0, historyItemMax);
              if (cleaned) {
                historyTurns.push({ role, text: cleaned });
              }
            }
          }
        }

        // Validate optional attachment (image / PDF / plain text / CSV)
        let attachmentBlock: InteractionContentBlock | null = null;
        let attachmentName = '';
        if (body?.attachment && typeof body.attachment === 'object') {
          const mime =
            typeof body.attachment.mimeType === 'string'
              ? body.attachment.mimeType.trim().toLowerCase()
              : '';
          const rawData =
            typeof body.attachment.data === 'string'
              ? body.attachment.data.replace(/^data:[^;]+;base64,/, '').trim()
              : '';
          attachmentName =
            typeof body.attachment.name === 'string'
              ? body.attachment.name.trim().slice(0, 120)
              : '';

          if (!ALLOWED_ATTACHMENT_MIME_TYPES.has(mime)) {
            res.status(400).json({
              error: 'Sirf images (JPG, PNG, WebP, GIF), PDF, TXT, ya CSV files attach ho sakti hain.',
            });
            return;
          }
          if (!rawData || rawData.length > MAX_ATTACHMENT_BASE64_CHARS) {
            res.status(400).json({
              error: 'File size bohat zyada hai (max ~4 MB).',
            });
            return;
          }
          if (!/^[A-Za-z0-9+/=\s]+$/.test(rawData)) {
            res.status(400).json({ error: 'Attached file format invalid hai.' });
            return;
          }

          const cleanBase64 = rawData.replace(/\s+/g, '');
          if (mime.startsWith('image/')) {
            attachmentBlock = { type: 'image', mime_type: mime, data: cleanBase64 };
          } else {
            attachmentBlock = { type: 'document', mime_type: mime, data: cleanBase64 };
          }
        }

        if (!rawMessage && !attachmentBlock) {
          res.status(400).json({ error: 'Kripya apna sawal likhein ya koi file attach karein.' });
          return;
        }

        // Build stateless multimodal input with compact conversation history transcript
        const inputBlocks: InteractionContentBlock[] = [];
        if (historyTurns.length > 0) {
          const transcript = historyTurns
            .map((turn) => `${turn.role === 'user' ? 'User' : 'Dosti AI'}: ${turn.text}`)
            .join('\n');
          inputBlocks.push({
            type: 'text',
            text: `Recent conversation context (use only for continuity):\n${transcript}\n\nNow respond to the latest user message below.`,
          });
        }

        if (attachmentBlock) {
          inputBlocks.push(attachmentBlock);
        }

        const effectivePrompt =
          rawMessage ||
          (attachmentName
            ? `Please analyze and explain the attached file "${attachmentName}" clearly.`
            : 'Please analyze and explain the attached file clearly.');
        inputBlocks.push({ type: 'text', text: effectivePrompt });

        // Stream response via Server-Sent Events
        res.status(200);
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders?.();

        let clientClosed = false;
        req.on('close', () => {
          clientClosed = true;
        });

        try {
          const stream = await ai.interactions.create({
            model: 'gemini-helium',
            input: inputBlocks,
            system_instruction:
              mode === 'fast'
                ? `${DOSTI_AI_SYSTEM_INSTRUCTION}\n\nSpeed mode: Give a direct, concise, immediately helpful answer without long preamble.`
                : DOSTI_AI_SYSTEM_INSTRUCTION,
            generation_config: {
              thinking_level: mode === 'smart' ? 'low' : 'minimal',
            },
            stream: true,
            store: false,
          });

          for await (const event of stream) {
            if (clientClosed) break;
            if (event.event_type === 'step.delta' && event.delta.type === 'text') {
              const text = event.delta.text;
              if (text) {
                res.write(`data: ${JSON.stringify({ delta: text })}\n\n`);
              }
            }
          }

          if (!clientClosed) {
            res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
          }
          res.end();
        } catch (streamErr) {
          const formatted = formatApiError(streamErr);
          if (!clientClosed) {
            res.write(`data: ${JSON.stringify({ error: formatted.message })}\n\n`);
          }
          res.end();
        }
      } catch (err) {
        const formatted = formatApiError(err);
        if (!res.headersSent) {
          res.status(formatted.status).json({ error: formatted.message });
        } else {
          res.write(`data: ${JSON.stringify({ error: formatted.message })}\n\n`);
          res.end();
        }
      }
    },
  );

  // Unknown API routes return JSON 404
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DostiChat server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start DostiChat server:', err);
  process.exit(1);
});
