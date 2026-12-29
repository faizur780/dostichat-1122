import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { makeRandomId, sanitizeText } from '../lib/validation';
import type { QuickReply, ToolSettings } from '../types/chat';

export const DEFAULT_TOOL_SETTINGS: ToolSettings = {
  greetingEnabled: false,
  greetingText: 'Assalam-o-Alaikum! DostiChat par message karne ka shukriya. Main jald jawab dunga.',
  awayEnabled: false,
  awayText: 'Abhi main masroof hoon. Fursat milte hi aap ko jawab dunga!',
  updatedAt: null,
};

export function subscribeQuickReplies(
  userId: string,
  onUpdate: (items: QuickReply[]) => void,
): Unsubscribe {
  const q = query(collection(db, 'users', userId, 'quickReplies'), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as QuickReply)
        .sort((a, b) => a.shortcut.localeCompare(b.shortcut));
      onUpdate(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, `users/${userId}/quickReplies`);
    },
  );
}

export async function saveQuickReply(
  userId: string,
  rawShortcut: string,
  rawText: string,
): Promise<void> {
  const shortcut = sanitizeText(rawShortcut, 24)
    .toLowerCase()
    .replace(/^\/+/, '')
    .replace(/\s+/g, '-');
  const text = sanitizeText(rawText, 600);
  if (!shortcut || !text) {
    throw new Error('Shortcut aur message dono likhna zaroori hai.');
  }

  const replyId = makeRandomId('qr');
  const path = `users/${userId}/quickReplies/${replyId}`;
  try {
    await setDoc(doc(db, 'users', userId, 'quickReplies', replyId), {
      id: replyId,
      shortcut,
      text,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteQuickReply(
  userId: string,
  replyId: string,
): Promise<void> {
  const path = `users/${userId}/quickReplies/${replyId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'quickReplies', replyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToolSettings(
  userId: string,
  onUpdate: (settings: ToolSettings) => void,
): Unsubscribe {
  const path = `users/${userId}/settings/messaging`;
  return onSnapshot(
    doc(db, 'users', userId, 'settings', 'messaging'),
    (snap) => {
      if (snap.exists()) {
        onUpdate(snap.data() as ToolSettings);
      } else {
        onUpdate(DEFAULT_TOOL_SETTINGS);
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    },
  );
}

export async function saveToolSettings(
  userId: string,
  settings: {
    greetingEnabled: boolean;
    greetingText: string;
    awayEnabled: boolean;
    awayText: string;
  },
): Promise<void> {
  const path = `users/${userId}/settings/messaging`;
  try {
    await setDoc(doc(db, 'users', userId, 'settings', 'messaging'), {
      greetingEnabled: Boolean(settings.greetingEnabled),
      greetingText: sanitizeText(settings.greetingText, 400),
      awayEnabled: Boolean(settings.awayEnabled),
      awayText: sanitizeText(settings.awayText, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
