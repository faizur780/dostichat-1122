export const LIMITS = {
  ID_MAX: 128,
  PHONE_KEY_MIN: 7,
  PHONE_KEY_MAX: 15,
  PHONE_DISPLAY_MAX: 20,
  DISPLAY_NAME_MIN: 1,
  DISPLAY_NAME_MAX: 60,
  USERNAME_MIN: 3,
  USERNAME_MAX: 24,
  BIO_MAX: 160,
  PHOTO_URL_MAX: 250000,
  CONVERSATION_NAME_MAX: 80,
  CONVERSATION_DESC_MAX: 240,
  MESSAGE_TEXT_MAX: 4000,
  PREVIEW_TEXT_MAX: 200,
  MEDIA_URL_MAX: 600000,
  MEDIA_NAME_MAX: 160,
  MEDIA_DURATION_MAX: 600,
} as const;

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const PHONE_KEY_PATTERN = /^[0-9]{7,15}$/;
export const USERNAME_PATTERN = /^[a-zA-Z0-9_.]{3,24}$/;

/**
 * Strips non-digit characters and removes leading 00 international prefix.
 */
export function normalizePhoneKey(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  return digits.slice(0, LIMITS.PHONE_KEY_MAX);
}

export function isValidPhoneKey(key: string): boolean {
  return PHONE_KEY_PATTERN.test(key);
}

export function formatPhoneDisplay(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const digits = normalizePhoneKey(trimmed);
  if (!digits) return '';
  const prefixed = trimmed.startsWith('+') ? `+${digits}` : `+${digits}`;
  return prefixed.slice(0, LIMITS.PHONE_DISPLAY_MAX);
}

export function sanitizeText(value: string, max: number): string {
  return value.trim().slice(0, max);
}

export function sanitizeUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9_.]/g, '')
    .slice(0, LIMITS.USERNAME_MAX);
}

export function makeDirectConversationId(uidA: string, uidB: string): string {
  const [first, second] = [uidA, uidB].sort();
  return `dm_${first}_${second}`.slice(0, LIMITS.ID_MAX);
}

export function makeRandomId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}_${rand}`.slice(0, LIMITS.ID_MAX);
}

export function messagePreviewLabel(
  type:
    | 'text'
    | 'image'
    | 'video'
    | 'voice'
    | 'audio'
    | 'document'
    | 'sticker'
    | 'gif'
    | 'poll'
    | 'event'
    | 'system',
  text: string,
): string {
  const cleaned = text.trim();
  if (type === 'poll') {
    try {
      const parsed = JSON.parse(cleaned) as { question?: string };
      if (parsed?.question) return `Poll: ${parsed.question}`.slice(0, LIMITS.PREVIEW_TEXT_MAX);
    } catch {
      // fallback below
    }
    return 'Poll';
  }
  if (type === 'event') {
    try {
      const parsed = JSON.parse(cleaned) as { title?: string };
      if (parsed?.title) return `Event: ${parsed.title}`.slice(0, LIMITS.PREVIEW_TEXT_MAX);
    } catch {
      // fallback below
    }
    return 'Event';
  }
  if (type === 'sticker') return cleaned ? `Sticker: ${cleaned}`.slice(0, LIMITS.PREVIEW_TEXT_MAX) : 'Sticker';
  if (type === 'gif') return cleaned ? `GIF: ${cleaned}`.slice(0, LIMITS.PREVIEW_TEXT_MAX) : 'GIF';
  if (cleaned) return cleaned.slice(0, LIMITS.PREVIEW_TEXT_MAX);
  switch (type) {
    case 'image':
      return 'Photo';
    case 'video':
      return 'Video';
    case 'voice':
      return 'Voice message';
    case 'audio':
      return 'Audio';
    case 'document':
      return 'Document';
    case 'system':
      return 'Group update';
    default:
      return '';
  }
}

export function formatTimeShort(date: Date | null): string {
  if (!date) return '';
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (sameDay) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();
  if (isYesterday) return 'Yesterday';
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
