import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Briefcase,
  Check,
  Code2,
  Copy,
  FileText,
  Image as ImageIcon,
  Languages,
  Loader2,
  Paperclip,
  PenLine,
  SendHorizontal,
  Smile,
  Sparkles,
  Square,
  Trash2,
  Utensils,
  X,
  Zap,
} from 'lucide-react';
import {
  AI_PROMPT_MAX,
  clearAiMessages,
  readFileForAi,
  saveAiMessage,
  streamDostiAiReply,
  subscribeAiMessages,
} from '../services/aiService';
import { formatTimeShort } from '../lib/validation';
import type { AiAttachmentPayload, AiChatMessage } from '../types/chat';
import { AiMessageContent } from './AiMessageContent';
import { EmojiPicker } from './EmojiPicker';

interface AiChatPanelProps {
  uid: string;
  onBack: () => void;
}

const STARTER_PROMPTS = [
  {
    icon: PenLine,
    title: 'Application / Message',
    subtitle: 'Chutti ki darkhwast ya email likhein',
    prompt: 'Office ke liye 2 din ki sick leave ki formal application English mein likh do.',
  },
  {
    icon: Languages,
    title: 'Translate Karein',
    subtitle: 'Urdu ↔ English asani se translate',
    prompt: 'Is jumle ko professional English mein translate karo: "Main kal subah 10 baje meeting ke liye hazir hunga."',
  },
  {
    icon: BookOpen,
    title: 'Study & Sawalat',
    subtitle: 'Homework, math ya exam ki tayari',
    prompt: 'Mujhe percentage nikalne ka asaan formula example ke saath samjhao.',
  },
  {
    icon: Briefcase,
    title: 'Business & CV',
    subtitle: 'Resume tips ya business ideas',
    prompt: 'Kam investment mein ghar se shuru karne wale 5 ache online business ideas batao.',
  },
  {
    icon: Utensils,
    title: 'Recipe & Rozmarra',
    subtitle: 'Khane ki recipes ya daily tips',
    prompt: 'Aik asaan aur mazaydar Chicken Karahi recipe step by step batao.',
  },
  {
    icon: Code2,
    title: 'Tech & Coding',
    subtitle: 'Mobile/PC help ya coding sawal',
    prompt: 'Android phone agar slow ho jaye to usay fast karne ke 5 practical tareeqay batao.',
  },
];

export function AiChatPanel({ uid, onBack }: AiChatPanelProps) {
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [pendingUserMsg, setPendingUserMsg] = useState<AiChatMessage | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [aiMode, setAiMode] = useState<'fast' | 'smart'>('fast');
  const [draft, setDraft] = useState('');
  const [attachment, setAttachment] = useState<AiAttachmentPayload | null>(null);
  const [streamingText, setStreamingText] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setLoadingHistory(true);
    const unsub = subscribeAiMessages(uid, (items) => {
      setMessages(items);
      setLoadingHistory(false);
    });
    return unsub;
  }, [uid]);

  // Auto-scroll when messages or streaming chunk updates
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length, pendingUserMsg, streamingText, isStreaming]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleInsertEmoji = (emoji: string) => {
    const el = textareaRef.current;
    if (!el) {
      setDraft((prev) => `${prev}${emoji}`.slice(0, AI_PROMPT_MAX));
      return;
    }
    const start = el.selectionStart ?? draft.length;
    const end = el.selectionEnd ?? draft.length;
    const next = `${draft.slice(0, start)}${emoji}${draft.slice(end)}`.slice(0, AI_PROMPT_MAX);
    setDraft(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const caret = Math.min(next.length, start + emoji.length);
      el.setSelectionRange(caret, caret);
    });
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    try {
      const payload = await readFileForAi(file);
      setAttachment(payload);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'File attach nahi ho saki.');
    }
  };

  const handleSend = async (overridePrompt?: string) => {
    if (isStreaming) return;
    const prompt = (overridePrompt ?? draft).trim();
    const pendingAttachment = overridePrompt ? null : attachment;
    if (!prompt && !pendingAttachment) return;

    setErrorMsg(null);
    setEmojiOpen(false);
    setConfirmClear(false);

    if (!overridePrompt) {
      setDraft('');
      setAttachment(null);
    }

    const userHistory = messages
      .slice(aiMode === 'fast' ? -6 : -12)
      .map((m) => ({ role: m.role, text: m.text }));
    const savedPrompt = prompt || `Analyze attached file: ${pendingAttachment?.name || 'file'}`;

    // Show user's message immediately and start streaming without waiting on Firestore round-trip
    const optimisticMsg: AiChatMessage = {
      id: `pending_${Date.now()}`,
      role: 'user',
      text: savedPrompt,
      attachmentName: pendingAttachment?.name || '',
      attachmentType: pendingAttachment?.kind || '',
      createdAt: null,
    };
    setPendingUserMsg(optimisticMsg);

    const saveUserPromise = saveAiMessage(
      uid,
      'user',
      savedPrompt,
      pendingAttachment?.name || '',
      pendingAttachment?.kind || '',
    )
      .then(() => {
        setPendingUserMsg((cur) => (cur?.id === optimisticMsg.id ? null : cur));
      })
      .catch((err) => {
        setErrorMsg(err instanceof Error ? err.message : 'Message save nahi ho saka.');
      });

    const controller = new AbortController();
    abortRef.current = controller;
    setIsStreaming(true);
    setStreamingText('');
    let accumulated = '';

    try {
      const fullReply = await streamDostiAiReply({
        message: prompt,
        history: userHistory,
        mode: aiMode,
        attachment: pendingAttachment,
        signal: controller.signal,
        onDelta: (chunk) => {
          accumulated += chunk;
          setStreamingText(accumulated);
        },
      });
      await saveUserPromise;
      const finalText = (fullReply || accumulated).trim();
      if (finalText) {
        await saveAiMessage(uid, 'assistant', finalText);
      }
    } catch (err) {
      await saveUserPromise;
      if ((err as { name?: string })?.name === 'AbortError') {
        const partial = accumulated.trim();
        if (partial) {
          await saveAiMessage(uid, 'assistant', partial);
        }
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'AI jawab nahi de saka.');
      }
    } finally {
      abortRef.current = null;
      setPendingUserMsg(null);
      setIsStreaming(false);
      setStreamingText('');
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === id ? null : cur));
      }, 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleClearChat = async () => {
    if (clearing || isStreaming) return;
    setClearing(true);
    setErrorMsg(null);
    try {
      await clearAiMessages(uid);
      setConfirmClear(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Chat clear nahi ho saki.');
    } finally {
      setClearing(false);
    }
  };

  return (
    <div
      className="flex-1 flex flex-col h-full min-w-0 bg-[#F4F6F5] dark:bg-[#0D1418]"
      onClick={() => {
        if (emojiOpen) setEmojiOpen(false);
      }}
    >
      {/* Header */}
      <header className="h-[64px] px-3 sm:px-5 bg-white dark:bg-[#111B21] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to chats"
            className="md:hidden min-w-[40px] min-h-[40px] -ml-1 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#0B6E5C] via-teal-600 to-emerald-500 text-white flex items-center justify-center shadow-sm shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>

          <div className="min-w-0">
            <h1 className="text-[15px] font-semibold text-[#111B21] dark:text-slate-100 truncate">
              Dosti AI
            </h1>
            <p className="text-xs text-[#0B6E5C] dark:text-[#7CD7C3] truncate">
              {isStreaming ? 'Typing reply…' : 'Urdu, Roman Urdu & English Assistant'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setAiMode((m) => (m === 'fast' ? 'smart' : 'fast'))}
            disabled={isStreaming}
            title={
              aiMode === 'fast'
                ? 'Fast Mode active — click for Smart Mode'
                : 'Smart Mode active — click for Fast Mode'
            }
            className={`px-2.5 min-h-[32px] rounded-full text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50 ${
              aiMode === 'fast'
                ? 'bg-[#E6F2EF] dark:bg-[#0B6E5C]/30 text-[#0B6E5C] dark:text-[#7CD7C3]'
                : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
            }`}
          >
            {aiMode === 'fast' ? (
              <>
                <Zap className="w-3.5 h-3.5" />
                Fast
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                Smart
              </>
            )}
          </button>

          {messages.length > 0 &&
            (confirmClear ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleClearChat()}
                  disabled={clearing}
                  className="px-3 min-h-[34px] rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-medium cursor-pointer disabled:opacity-60"
                >
                  {clearing ? 'Clearing…' : 'Confirm Clear'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-2.5 min-h-[34px] rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                disabled={isStreaming}
                title="Clear AI chat history"
                aria-label="Clear AI chat history"
                className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-40"
              >
                <Trash2 className="w-[18px] h-[18px]" />
              </button>
            ))}
        </div>
      </header>

      {/* Scrollable Chat Area */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto quiet-scroll chat-wallpaper px-3 sm:px-6 py-5"
      >
        <div className="max-w-3xl mx-auto flex flex-col gap-3">
          {loadingHistory ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin text-[#0B6E5C]" />
              <span className="text-xs">Loading Dosti AI…</span>
            </div>
          ) : messages.length === 0 && !isStreaming ? (
            <div className="py-6 sm:py-10 flex flex-col items-center text-center">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#0B6E5C] via-teal-600 to-emerald-500 text-white flex items-center justify-center shadow-lg">
                <Sparkles className="w-7 h-7" />
              </div>
              <h2 className="mt-4 text-xl sm:text-2xl font-semibold tracking-tight text-[#111B21] dark:text-slate-100">
                Assalam-o-Alaikum! Main Dosti AI hoon
              </h2>
              <p className="mt-1.5 max-w-md text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Koi bhi sawal poochein — application likhwani ho, translate karna ho, parhai, business, recipe ya photo/PDF samajhni ho.
              </p>

              <div className="mt-6 w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                {STARTER_PROMPTS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() => void handleSend(item.prompt)}
                      className="group p-3.5 rounded-xl bg-white/95 dark:bg-[#1E2A31]/95 border border-slate-200/80 dark:border-slate-700/80 hover:border-[#0B6E5C]/50 dark:hover:border-[#7CD7C3]/40 shadow-sm hover:shadow transition-all flex items-start gap-3 cursor-pointer"
                    >
                      <div className="w-9 h-9 rounded-lg bg-[#E6F2EF] dark:bg-[#0B6E5C]/30 text-[#0B6E5C] dark:text-[#7CD7C3] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-semibold text-[#111B21] dark:text-slate-100 group-hover:text-[#0B6E5C] dark:group-hover:text-[#7CD7C3] transition-colors">
                          {item.title}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-snug">
                          {item.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <>
              {[...messages, ...(pendingUserMsg ? [pendingUserMsg] : [])].map((msg) => {
                const isUser = msg.role === 'user';
                const timeLabel = msg.createdAt ? formatTimeShort(msg.createdAt.toDate()) : '';
                return (
                  <div
                    key={msg.id}
                    className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-2.5 shadow-sm ${
                        isUser
                          ? 'bg-[#D7EFE9] dark:bg-[#005C4B] text-[#111B21] dark:text-slate-50 rounded-tr-sm'
                          : 'bg-white dark:bg-[#1E2A31] text-[#111B21] dark:text-slate-100 border border-slate-100 dark:border-slate-700/60 rounded-tl-sm'
                      }`}
                    >
                      {!isUser && (
                        <div className="mb-1 flex items-center justify-between gap-3">
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0B6E5C] dark:text-[#7CD7C3]">
                            <Sparkles className="w-3 h-3" />
                            Dosti AI
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopy(msg.id, msg.text)}
                            className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-[#0B6E5C] dark:hover:text-[#7CD7C3] cursor-pointer"
                            aria-label="Copy AI reply"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                Copy
                              </>
                            )}
                          </button>
                        </div>
                      )}

                      {msg.attachmentName && (
                        <div className="mb-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/5 dark:bg-white/10 text-xs font-medium max-w-full">
                          {msg.attachmentType === 'image' ? (
                            <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <FileText className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span className="truncate">{msg.attachmentName}</span>
                        </div>
                      )}

                      {isUser ? (
                        <p className="text-[14px] leading-relaxed whitespace-pre-wrap break-words">
                          {msg.text}
                        </p>
                      ) : (
                        <AiMessageContent text={msg.text} />
                      )}

                      {timeLabel && (
                        <div className="mt-1 text-[10.5px] text-slate-500 dark:text-slate-400 text-right font-mono tabular-nums">
                          {timeLabel}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {isStreaming && (
                <div className="flex justify-start">
                  <div className="max-w-[88%] sm:max-w-[78%] rounded-2xl rounded-tl-sm px-4 py-2.5 shadow-sm bg-white dark:bg-[#1E2A31] text-[#111B21] dark:text-slate-100 border border-slate-100 dark:border-slate-700/60">
                    <div className="mb-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#0B6E5C] dark:text-[#7CD7C3]">
                      <Sparkles className="w-3 h-3" />
                      Dosti AI
                    </div>
                    {streamingText ? (
                      <AiMessageContent text={streamingText} />
                    ) : (
                      <div className="py-1 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-[#0B6E5C]/60 dark:bg-[#7CD7C3]/70 animate-bounce [animation-delay:0ms]" />
                        <span className="w-2 h-2 rounded-full bg-[#0B6E5C]/60 dark:bg-[#7CD7C3]/70 animate-bounce [animation-delay:150ms]" />
                        <span className="w-2 h-2 rounded-full bg-[#0B6E5C]/60 dark:bg-[#7CD7C3]/70 animate-bounce [animation-delay:300ms]" />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Error banner */}
      {errorMsg && (
        <div className="px-4 py-2 bg-red-50 dark:bg-red-950/60 border-t border-red-200 dark:border-red-900/60 flex items-center justify-between gap-3 text-xs text-red-700 dark:text-red-300 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="break-words">{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label="Dismiss error"
            className="p-1 rounded hover:bg-red-100 dark:hover:bg-red-900/50 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Pending Attachment Preview */}
      {attachment && (
        <div className="px-4 pt-2 bg-white dark:bg-[#111B21] border-t border-slate-200 dark:border-slate-800 shrink-0">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#E6F2EF] dark:bg-[#0B6E5C]/30 text-[#0B6E5C] dark:text-[#7CD7C3] text-xs font-medium max-w-full">
            {attachment.kind === 'image' ? (
              <ImageIcon className="w-4 h-4 shrink-0" />
            ) : (
              <FileText className="w-4 h-4 shrink-0" />
            )}
            <span className="truncate max-w-[220px]">{attachment.name}</span>
            <button
              type="button"
              onClick={() => setAttachment(null)}
              aria-label="Remove attachment"
              className="p-0.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Bottom Input Bar */}
      <div className="relative px-3 sm:px-4 py-2.5 bg-white dark:bg-[#111B21] border-t border-slate-200 dark:border-slate-800 shrink-0">
        {emojiOpen && (
          <div className="absolute bottom-[calc(100%+8px)] left-3 z-40">
            <EmojiPicker onSelect={handleInsertEmoji} onClose={() => setEmojiOpen(false)} />
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,application/pdf,text/plain,text/csv"
          onChange={(e) => void handleFileChange(e)}
          className="hidden"
        />

        <div className="max-w-3xl mx-auto flex items-end gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setEmojiOpen((v) => !v);
            }}
            aria-label="Insert emoji"
            title="Emoji"
            className={`min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
              emojiOpen
                ? 'bg-[#E6F2EF] dark:bg-[#0B6E5C]/30 text-[#0B6E5C] dark:text-[#7CD7C3]'
                : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Smile className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Attach photo or document for AI"
            title="Attach photo, PDF, TXT, or CSV"
            className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <Paperclip className="w-5 h-5" />
          </button>

          <textarea
            ref={textareaRef}
            rows={1}
            value={draft}
            maxLength={AI_PROMPT_MAX}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Dosti AI se kuch bhi poochein…"
            className="flex-1 min-h-[42px] max-h-32 py-2.5 px-4 rounded-2xl bg-[#F4F6F5] dark:bg-[#1E2A31] text-sm text-[#111B21] dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 resize-none focus:outline-none focus:ring-2 focus:ring-[#0B6E5C]/30 quiet-scroll"
          />

          {isStreaming ? (
            <button
              type="button"
              onClick={handleStop}
              aria-label="Stop generating"
              title="Stop"
              className="min-w-[42px] min-h-[42px] rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <Square className="w-4 h-4 fill-current" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleSend()}
              disabled={!draft.trim() && !attachment}
              aria-label="Send message to Dosti AI"
              className="min-w-[42px] min-h-[42px] rounded-full bg-[#0B6E5C] hover:bg-[#09594A] disabled:opacity-45 disabled:hover:bg-[#0B6E5C] text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <SendHorizontal className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
