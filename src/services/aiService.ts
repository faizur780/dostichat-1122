import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { makeRandomId } from '../lib/validation';
import type { AiAttachmentKind, AiAttachmentPayload, AiChatMessage, AiRole } from '../types/chat';

export const AI_TEXT_MAX = 8000;
export const AI_PROMPT_MAX = 4000;
export const AI_ATTACHMENT_NAME_MAX = 160;
const AI_ATTACHMENT_MAX_BYTES = 4 * 1024 * 1024; // 4 MB

const ALLOWED_AI_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/csv',
]);

export function subscribeAiMessages(
  uid: string,
  onMessages: (messages: AiChatMessage[]) => void,
): () => void {
  const q = query(
    collection(db, 'users', uid, 'aiMessages'),
    orderBy('createdAt', 'asc'),
    limit(100),
  );
  return onSnapshot(
    q,
    (snap) => {
      onMessages(snap.docs.map((d) => d.data() as AiChatMessage));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, `users/${uid}/aiMessages`);
    },
  );
}

export async function saveAiMessage(
  uid: string,
  role: AiRole,
  text: string,
  attachmentName = '',
  attachmentType: AiAttachmentKind = '',
): Promise<string> {
  const id = makeRandomId('ai');
  const path = `users/${uid}/aiMessages/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'aiMessages', id), {
      id,
      role,
      text: text.slice(0, AI_TEXT_MAX),
      attachmentName: attachmentName.slice(0, AI_ATTACHMENT_NAME_MAX),
      attachmentType,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function clearAiMessages(uid: string): Promise<void> {
  const path = `users/${uid}/aiMessages`;
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'aiMessages'), limit(200)));
    if (snap.empty) return;
    const docs = snap.docs;
    for (let i = 0; i < docs.length; i += 400) {
      const batch = writeBatch(db);
      for (const item of docs.slice(i, i + 400)) {
        batch.delete(item.ref);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export async function readFileForAi(file: File): Promise<AiAttachmentPayload> {
  const mimeType = (file.type || '').toLowerCase();
  let resolvedMime = mimeType;
  if (!resolvedMime) {
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.txt')) resolvedMime = 'text/plain';
    else if (lower.endsWith('.csv')) resolvedMime = 'text/csv';
    else if (lower.endsWith('.pdf')) resolvedMime = 'application/pdf';
  }
  if (!ALLOWED_AI_MIMES.has(resolvedMime)) {
    throw new Error('Sirf photo (JPG, PNG, WebP, GIF), PDF, TXT, ya CSV file attach karein.');
  }
  if (file.size > AI_ATTACHMENT_MAX_BYTES) {
    throw new Error('File 4 MB se choti honi chahiye.');
  }
  const buffer = await file.arrayBuffer();
  const data = arrayBufferToBase64(buffer);
  return {
    mimeType: resolvedMime,
    data,
    name: file.name.slice(0, AI_ATTACHMENT_NAME_MAX),
    kind: resolvedMime.startsWith('image/') ? 'image' : 'document',
  };
}

export interface StreamAiOptions {
  message: string;
  history: Array<{ role: AiRole; text: string }>;
  mode?: 'fast' | 'smart';
  attachment?: AiAttachmentPayload | null;
  signal?: AbortSignal;
  onDelta: (chunk: string) => void;
}

export async function streamDostiAiReply({
  message,
  history,
  mode = 'fast',
  attachment,
  signal,
  onDelta,
}: StreamAiOptions): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('AI use karne ke liye pehle sign in karein.');
  }
  const idToken = await user.getIdToken();

  const response = await fetch('/api/ai/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    signal,
    body: JSON.stringify({
      message,
      history,
      mode,
      attachment: attachment
        ? {
            mimeType: attachment.mimeType,
            data: attachment.data,
            name: attachment.name,
          }
        : undefined,
    }),
  });

  if (!response.ok) {
    let errMessage = 'AI jawab nahi de saka. Kripya dobara try karein.';
    try {
      const json = (await response.json()) as { error?: string };
      if (json?.error) errMessage = json.error;
    } catch {
      // keep default message
    }
    throw new Error(errMessage);
  }

  if (!response.body) {
    throw new Error('AI response stream unavailable.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() || '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const payloadStr = line.slice(5).trim();
      if (!payloadStr) continue;
      let parsed: { delta?: string; done?: boolean; error?: string };
      try {
        parsed = JSON.parse(payloadStr) as { delta?: string; done?: boolean; error?: string };
      } catch {
        continue;
      }
      if (parsed.error) {
        throw new Error(parsed.error);
      }
      if (parsed.delta) {
        fullText += parsed.delta;
        onDelta(parsed.delta);
      }
    }
  }

  return fullText;
}
