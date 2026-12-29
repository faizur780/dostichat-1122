import { useEffect, useState } from 'react';
import {
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  XCircle,
} from 'lucide-react';
import { findGifById, findStickerById } from '../lib/stickers';
import { submitMessageResponse, subscribeMessageResponses } from '../services/chatService';
import type {
  ChatMessage,
  EventPayload,
  MessageResponse,
  PollPayload,
  UserPrivate,
} from '../types/chat';

const URL_REGEX = /(https?:\/\/[^\s<>"{}|\\^`[\]]+)/gi;

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function extractLinksFromMessages(
  messages: ChatMessage[],
): Array<{ url: string; msgId: string; senderName: string }> {
  const seen = new Set<string>();
  const links: Array<{ url: string; msgId: string; senderName: string }> = [];
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (msg.deleted || !msg.text) continue;
    const matches = msg.text.match(URL_REGEX);
    if (!matches) continue;
    for (const raw of matches) {
      const cleaned = raw.replace(/[.,;:!?)]+$/, '');
      if (isSafeHttpUrl(cleaned) && !seen.has(cleaned)) {
        seen.add(cleaned);
        links.push({ url: cleaned, msgId: msg.id, senderName: msg.senderName });
      }
    }
  }
  return links.slice(0, 50);
}

/**
 * Safely renders text with clickable http/https links (blocks unsafe URL schemes).
 */
export function LinkifiedText({ text, className }: { text: string; className?: string }) {
  const parts = text.split(URL_REGEX);
  return (
    <p className={className}>
      {parts.map((part, idx) => {
        if (part.match(/^https?:\/\//i) && isSafeHttpUrl(part)) {
          const cleaned = part.replace(/[.,;:!?)]+$/, '');
          const trailing = part.slice(cleaned.length);
          return (
            <span key={idx}>
              <a
                href={cleaned}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="underline decoration-[#0B6E5C]/60 dark:decoration-[#7CD7C3]/70 text-[#0B6E5C] dark:text-[#7CD7C3] hover:opacity-80 break-all"
              >
                {cleaned}
              </a>
              {trailing}
            </span>
          );
        }
        return <span key={idx}>{part}</span>;
      })}
    </p>
  );
}

export function StickerBubble({ stickerId, fallbackLabel }: { stickerId: string; fallbackLabel: string }) {
  const sticker = findStickerById(stickerId);
  if (!sticker) {
    return (
      <div className="px-4 py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 text-sm font-semibold">
        {fallbackLabel || 'Sticker'}
      </div>
    );
  }
  return (
    <div
      className="min-w-[140px] max-w-[190px] px-4 py-3.5 rounded-3xl flex flex-col items-center justify-center text-center gap-1.5 shadow-sm border border-black/5"
      style={{ backgroundColor: sticker.bg, color: sticker.fg }}
    >
      <span className="text-5xl leading-none select-none">{sticker.emoji}</span>
      <span className="text-xs font-bold tracking-tight leading-tight">{sticker.label}</span>
    </div>
  );
}

export function GifBubble({ gifId, fallbackLabel }: { gifId: string; fallbackLabel: string }) {
  const gif = findGifById(gifId);
  const animClass = gif ? `dc-gif-${gif.anim}` : '';
  return (
    <div
      className={`relative w-[196px] h-[142px] rounded-2xl bg-gradient-to-br ${
        gif?.gradient || 'from-[#0B6E5C] to-emerald-600'
      } text-white flex flex-col items-center justify-center gap-2 overflow-hidden shadow-md`}
    >
      <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/35 text-[9.5px] font-bold tracking-wider uppercase backdrop-blur-xs">
        GIF
      </span>
      <span className={`text-5xl leading-none select-none ${animClass}`}>
        {gif?.emoji || '✨'}
      </span>
      <span className="text-xs font-extrabold tracking-wide uppercase drop-shadow-sm">
        {gif?.label || fallbackLabel || 'GIF'}
      </span>
    </div>
  );
}

export function PollBubble({
  conversationId,
  message,
  me,
}: {
  conversationId: string;
  message: ChatMessage;
  me: UserPrivate;
}) {
  const [responses, setResponses] = useState<MessageResponse[]>([]);
  const [voting, setVoting] = useState(false);

  let payload: PollPayload | null = null;
  try {
    const parsed = JSON.parse(message.text) as PollPayload;
    if (parsed && typeof parsed.question === 'string' && Array.isArray(parsed.options)) {
      payload = parsed;
    }
  } catch {
    payload = null;
  }

  useEffect(() => {
    return subscribeMessageResponses(conversationId, message.id, setResponses);
  }, [conversationId, message.id]);

  if (!payload) {
    return <p className="text-sm">{message.text}</p>;
  }

  const votes = responses.filter((r) => r.kind === 'poll_vote');
  const myVote = votes.find((r) => r.uid === me.uid)?.choice || '';
  const totalVotes = votes.length;

  const handleVote = async (idx: number) => {
    if (voting) return;
    setVoting(true);
    try {
      await submitMessageResponse({
        conversationId,
        messageId: message.id,
        me,
        kind: 'poll_vote',
        choice: String(idx),
      });
    } finally {
      setVoting(false);
    }
  };

  return (
    <div className="min-w-[235px] sm:min-w-[275px] max-w-[320px] space-y-2.5 py-0.5">
      <div className="flex items-start gap-2">
        <BarChart3 className="w-4 h-4 text-[#0B6E5C] dark:text-[#7CD7C3] shrink-0 mt-0.5" />
        <div className="min-w-0">
          <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[#0B6E5C] dark:text-[#7CD7C3]">
            Poll
          </div>
          <div className="text-sm font-semibold text-[#111B21] dark:text-slate-100 leading-snug">
            {payload.question}
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        {payload.options.map((option, idx) => {
          const count = votes.filter((v) => v.choice === String(idx)).length;
          const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
          const selected = myVote === String(idx);
          return (
            <button
              key={idx}
              type="button"
              disabled={voting}
              onClick={() => void handleVote(idx)}
              className={`relative w-full text-left rounded-xl overflow-hidden border transition-colors cursor-pointer ${
                selected
                  ? 'border-[#0B6E5C] dark:border-[#7CD7C3]'
                  : 'border-slate-200/80 dark:border-slate-600/70 hover:border-[#0B6E5C]/50'
              }`}
            >
              <div
                className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                  selected
                    ? 'bg-[#0B6E5C]/20 dark:bg-[#7CD7C3]/20'
                    : 'bg-slate-200/55 dark:bg-slate-700/50'
                }`}
                style={{ width: `${pct}%` }}
              />
              <div className="relative px-3 py-2 flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[#111B21] dark:text-slate-100 truncate">
                  {selected ? '✓ ' : ''}
                  {option}
                </span>
                <span className="font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300 shrink-0">
                  {count} ({pct}%)
                </span>
              </div>
            </button>
          );
        })}
      </div>

      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
        {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'}
      </div>
    </div>
  );
}

export function EventBubble({
  conversationId,
  message,
  me,
}: {
  conversationId: string;
  message: ChatMessage;
  me: UserPrivate;
}) {
  const [responses, setResponses] = useState<MessageResponse[]>([]);
  const [saving, setSaving] = useState(false);

  let payload: EventPayload | null = null;
  try {
    const parsed = JSON.parse(message.text) as EventPayload;
    if (parsed && typeof parsed.title === 'string') {
      payload = parsed;
    }
  } catch {
    payload = null;
  }

  useEffect(() => {
    return subscribeMessageResponses(conversationId, message.id, setResponses);
  }, [conversationId, message.id]);

  if (!payload) {
    return <p className="text-sm">{message.text}</p>;
  }

  const rsvps = responses.filter((r) => r.kind === 'event_rsvp');
  const myChoice = rsvps.find((r) => r.uid === me.uid)?.choice || '';
  const goingCount = rsvps.filter((r) => r.choice === 'going').length;
  const cantGoCount = rsvps.filter((r) => r.choice === 'not_going').length;

  const handleRsvp = async (choice: 'going' | 'not_going') => {
    if (saving) return;
    setSaving(true);
    try {
      await submitMessageResponse({
        conversationId,
        messageId: message.id,
        me,
        kind: 'event_rsvp',
        choice,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-w-[235px] sm:min-w-[275px] max-w-[320px] space-y-2.5 py-0.5">
      <div className="flex items-start gap-2.5">
        <div className="w-10 h-10 rounded-xl bg-[#0B6E5C]/15 dark:bg-[#0B6E5C]/40 text-[#0B6E5C] dark:text-[#7CD7C3] flex items-center justify-center shrink-0">
          <Calendar className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[#0B6E5C] dark:text-[#7CD7C3]">
            Event
          </div>
          <div className="text-sm font-semibold text-[#111B21] dark:text-slate-100 leading-snug">
            {payload.title}
          </div>
        </div>
      </div>

      <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
        {(payload.date || payload.time) && (
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 shrink-0 text-slate-400" />
            <span>{[payload.date, payload.time].filter(Boolean).join(' • ')}</span>
          </div>
        )}
        {payload.location && (
          <div className="flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 shrink-0 text-slate-400" />
            <span className="break-words">{payload.location}</span>
          </div>
        )}
        {payload.description && (
          <p className="pt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap break-words">
            {payload.description}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-1.5 pt-0.5">
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleRsvp('going')}
          className={`h-8 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
            myChoice === 'going'
              ? 'bg-[#0B6E5C] text-white'
              : 'bg-black/5 dark:bg-white/10 text-[#111B21] dark:text-slate-100 hover:bg-[#0B6E5C]/15'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          Going ({goingCount})
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleRsvp('not_going')}
          className={`h-8 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
            myChoice === 'not_going'
              ? 'bg-red-600 text-white'
              : 'bg-black/5 dark:bg-white/10 text-[#111B21] dark:text-slate-100 hover:bg-red-500/15'
          }`}
        >
          <XCircle className="w-3.5 h-3.5" />
          Can&apos;t ({cantGoCount})
        </button>
      </div>
    </div>
  );
}
