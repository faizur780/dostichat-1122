import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { uploadChatMedia } from '../lib/media';
import { LIMITS, makeRandomId, sanitizeText } from '../lib/validation';
import type {
  Contact,
  StatusGroup,
  StatusType,
  StatusUpdate,
  StatusView,
  UserPrivate,
} from '../types/chat';

export const STATUS_TEXT_MAX = 500;
export const STATUS_TTL_MS = 24 * 60 * 60 * 1000;

export const STATUS_COLORS = [
  '#0B6E5C',
  '#1E3A5F',
  '#6B21A8',
  '#9F1239',
  '#B45309',
  '#1F2937',
] as const;

const SEEN_STORAGE_KEY = 'dostichat_seen_statuses_v1';

export function getSeenStatusIds(): Set<string> {
  try {
    const raw = localStorage.getItem(SEEN_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((id): id is string => typeof id === 'string').slice(-300));
  } catch {
    return new Set();
  }
}

function saveSeenStatusId(statusId: string): void {
  try {
    const seen = getSeenStatusIds();
    seen.add(statusId);
    const arr = Array.from(seen).slice(-300);
    localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(arr));
  } catch {
    // Ignore storage failures
  }
}

function isActiveStatus(item: StatusUpdate, nowMs: number): boolean {
  if (!item.expiresAt) return true;
  return item.expiresAt.toMillis() > nowMs;
}

export function subscribeMyStatuses(
  uid: string,
  onUpdate: (items: StatusUpdate[]) => void,
): () => void {
  const q = query(
    collection(db, 'users', uid, 'statuses'),
    orderBy('createdAt', 'desc'),
    limit(20),
  );
  return onSnapshot(
    q,
    (snap) => {
      const nowMs = Date.now();
      const active = snap.docs
        .map((d) => d.data() as StatusUpdate)
        .filter((s) => isActiveStatus(s, nowMs))
        .reverse(); // oldest -> newest for story playback
      onUpdate(active);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, `users/${uid}/statuses`);
    },
  );
}

export async function fetchFriendStatuses(
  contacts: Contact[],
  myUid: string,
): Promise<StatusGroup[]> {
  const targets = contacts.filter((c) => c.contactUid !== myUid).slice(0, 40);
  if (targets.length === 0) return [];

  const nowMs = Date.now();
  const seen = getSeenStatusIds();

  const results = await Promise.all(
    targets.map(async (contact): Promise<StatusGroup | null> => {
      try {
        const q = query(
          collection(db, 'users', contact.contactUid, 'statuses'),
          orderBy('createdAt', 'desc'),
          limit(10),
        );
        const snap = await getDocs(q);
        const active = snap.docs
          .map((d) => d.data() as StatusUpdate)
          .filter((s) => isActiveStatus(s, nowMs));
        if (active.length === 0) return null;

        // Sort oldest -> newest for story viewer order
        const ordered = [...active].reverse();
        const latestAt = active[0].createdAt ? active[0].createdAt.toMillis() : nowMs;
        const hasUnviewed = ordered.some((s) => !seen.has(s.id));

        return {
          authorId: contact.contactUid,
          authorName: contact.displayName || ordered[0].authorName,
          authorPhoto: contact.photoURL || ordered[0].authorPhoto,
          items: ordered,
          latestAt,
          hasUnviewed,
        };
      } catch {
        // Gracefully skip contacts that haven't mutually saved this user yet
        return null;
      }
    }),
  );

  return results
    .filter((g): g is StatusGroup => g !== null)
    .sort((a, b) => {
      if (a.hasUnviewed !== b.hasUnviewed) return a.hasUnviewed ? -1 : 1;
      return b.latestAt - a.latestAt;
    });
}

export async function createStatusUpdate(
  me: UserPrivate,
  params: {
    type: StatusType;
    text: string;
    bgColor: string;
    file?: File | null;
    onProgress?: (percent: number) => void;
  },
): Promise<string> {
  const id = makeRandomId('st');
  const path = `users/${me.uid}/statuses/${id}`;
  const cleanText = sanitizeText(params.text, STATUS_TEXT_MAX);
  const bgColor = /^#[0-9a-fA-F]{6}$/.test(params.bgColor) ? params.bgColor : STATUS_COLORS[0];

  let mediaUrl = '';
  if (params.type === 'image' || params.type === 'video') {
    if (!params.file) {
      throw new Error('Kripya photo ya video select karein.');
    }
    mediaUrl = await uploadChatMedia(
      params.file,
      params.type,
      `statuses/${me.uid}/${id}_${Date.now()}`,
      params.onProgress,
    );
  } else if (!cleanText) {
    throw new Error('Status text likhein.');
  }

  try {
    await setDoc(doc(db, 'users', me.uid, 'statuses', id), {
      id,
      authorId: me.uid,
      authorName: sanitizeText(me.displayName, LIMITS.DISPLAY_NAME_MAX) || 'DostiChat User',
      authorPhoto: (me.photoURL || '').slice(0, LIMITS.PHOTO_URL_MAX),
      type: params.type,
      text: cleanText,
      mediaUrl,
      bgColor,
      createdAt: serverTimestamp(),
      expiresAt: Timestamp.fromMillis(Date.now() + STATUS_TTL_MS),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteStatusUpdate(uid: string, statusId: string): Promise<void> {
  const path = `users/${uid}/statuses/${statusId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'statuses', statusId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function markStatusViewed(
  authorId: string,
  statusId: string,
  me: UserPrivate,
): Promise<void> {
  if (authorId === me.uid) return;
  const seen = getSeenStatusIds();
  const alreadySeen = seen.has(statusId);
  saveSeenStatusId(statusId);
  if (alreadySeen) return;

  try {
    await setDoc(doc(db, 'users', authorId, 'statuses', statusId, 'views', me.uid), {
      viewerUid: me.uid,
      viewerName: sanitizeText(me.displayName, LIMITS.DISPLAY_NAME_MAX) || 'Friend',
      viewerPhoto: (me.photoURL || '').slice(0, LIMITS.PHOTO_URL_MAX),
      viewedAt: serverTimestamp(),
    });
  } catch {
    // Ignore duplicate create (immutable view doc) or transient network issues
  }
}

export async function fetchStatusViews(authorId: string, statusId: string): Promise<StatusView[]> {
  try {
    const q = query(
      collection(db, 'users', authorId, 'statuses', statusId, 'views'),
      orderBy('viewedAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as StatusView);
  } catch {
    return [];
  }
}

export function formatRelativeTime(date: Date | null): string {
  if (!date) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return 'Yesterday';
}
