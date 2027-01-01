import { useEffect, useRef, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  ArrowLeft,
  BarChart3,
  Calendar,
  Check,
  CheckCheck,
  Download,
  FileText,
  Film,
  Image as ImageIcon,
  Info,
  Loader2,
  Mic,
  MoreVertical,
  Music,
  Paperclip,
  Pencil,
  Phone,
  Send,
  Smile,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatFileSize, uploadChatMedia } from '../lib/media';
import type { GifItem, StickerItem } from '../lib/stickers';
import { formatTimeShort, LIMITS, makeRandomId } from '../lib/validation';
import {
  editTextMessage,
  markConversationMemberRead,
  markInboxRead,
  sendChatMessage,
  softDeleteMessage,
} from '../services/chatService';
import type {
  ChatMessage,
  Contact,
  Conversation,
  ConversationMember,
  EventPayload,
  InboxItem,
  PollPayload,
  PublicProfile,
  UserPrivate,
} from '../types/chat';
import { AudioBubble } from './AudioBubble';
import { Avatar } from './Avatar';
import { ConversationInfoDrawer } from './ConversationInfoDrawer';
import { EmojiPicker } from './EmojiPicker';
import { EventCreatorModal, PollCreatorModal } from './PollEventModals';
import {
  EventBubble,
  GifBubble,
  LinkifiedText,
  PollBubble,
  StickerBubble,
} from './RichMessageBubbles';
import { VoiceRecorder } from './VoiceRecorder';

interface ChatPanelProps {
  me: UserPrivate;
  inboxItem: InboxItem;
  contacts: Contact[];
  onBack: () => void;
  onLeftGroup: () => void;
  onStartCall: (
    callType: 'audio' | 'video',
    conversationId: string,
    peer: { uid: string; displayName: string; photoURL: string },
  ) => void;
}

export function ChatPanel({
  me,
  inboxItem,
  contacts,
  onBack,
  onLeftGroup,
  onStartCall,
}: ChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [members, setMembers] = useState<ConversationMember[]>([]);
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [peerProfile, setPeerProfile] = useState<PublicProfile | null>(null);
  const [loadingMsgs, setLoadingMsgs] = useState(true);

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [composerError, setComposerError] = useState('');
  const [recording, setRecording] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState('');

  const [menuMsgId, setMenuMsgId] = useState<string | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [showPollModal, setShowPollModal] = useState(false);
  const [showEventModal, setShowEventModal] = useState(false);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const msgInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastMarkedReadRef = useRef<string>('');

  const cid = inboxItem.conversationId;
  const isGroup = inboxItem.type === 'group';

  // Subscribe to conversation metadata
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'conversations', cid),
      (snap) => {
        if (snap.exists()) setConversation(snap.data() as Conversation);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `conversations/${cid}`);
      },
    );
    return unsub;
  }, [cid]);

  // Subscribe to authoritative members list (bounded to 50)
  useEffect(() => {
    const q = query(collection(db, 'conversations', cid, 'members'), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setMembers(snap.docs.map((d) => d.data() as ConversationMember));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `conversations/${cid}/members`);
      },
    );
    return unsub;
  }, [cid]);

  // Subscribe to peer's live public profile for direct chats
  useEffect(() => {
    setPeerProfile(null);
    if (isGroup || !inboxItem.peerUid) return;
    const unsub = onSnapshot(
      doc(db, 'publicProfiles', inboxItem.peerUid),
      (snap) => {
        if (snap.exists()) setPeerProfile(snap.data() as PublicProfile);
      },
      () => {
        // Non-fatal fallback to inbox snapshot
      },
    );
    return unsub;
  }, [isGroup, inboxItem.peerUid]);

  // Subscribe to live messages stream (last 100 messages)
  useEffect(() => {
    setLoadingMsgs(true);
    setMessages([]);
    setEditingMsg(null);
    setMenuMsgId(null);
    setComposerError('');
    setRecording(false);
    setAttachOpen(false);
    setEmojiOpen(false);

    const q = query(
      collection(db, 'conversations', cid, 'messages'),
      orderBy('createdAt', 'desc'),
      limit(100),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as ChatMessage)
          .reverse();
        setMessages(list);
        setLoadingMsgs(false);
      },
      (error) => {
        setLoadingMsgs(false);
        handleFirestoreError(error, OperationType.LIST, `conversations/${cid}/messages`);
      },
    );
    return unsub;
  }, [cid]);

  // Clear unread count & record real-time read receipt when actively viewing conversation
  useEffect(() => {
    if (inboxItem.unreadCount > 0) {
      void markInboxRead(me.uid, cid, inboxItem.unreadCount);
    }
  }, [me.uid, cid, inboxItem.unreadCount]);

  useEffect(() => {
    const syncReadReceipt = () => {
      if (document.visibilityState !== 'visible') return;
      if (members.length === 0) return;

      const myMember = members.find((m) => m.uid === me.uid);
      if (!myMember) return;
      const myLastReadMs = myMember.lastReadAt?.toMillis() ?? 0;

      let latestIncomingMs = 0;
      for (const m of messages) {
        if (m.senderId !== me.uid && m.type !== 'system') {
          const ts = m.createdAt?.toMillis() ?? 0;
          if (ts > latestIncomingMs) latestIncomingMs = ts;
        }
      }

      const needsMark =
        inboxItem.unreadCount > 0 ||
        (latestIncomingMs > 0 && latestIncomingMs > myLastReadMs) ||
        myLastReadMs === 0;

      if (!needsMark) return;
      const markKey = `${cid}:${Math.max(latestIncomingMs, inboxItem.unreadCount)}`;
      if (lastMarkedReadRef.current === markKey) return;
      lastMarkedReadRef.current = markKey;
      void markConversationMemberRead(cid, me.uid);
    };

    syncReadReceipt();
    document.addEventListener('visibilitychange', syncReadReceipt);
    return () => {
      document.removeEventListener('visibilitychange', syncReadReceipt);
    };
  }, [me.uid, cid, inboxItem.unreadCount, messages, members]);

  // Auto-scroll to latest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, cid]);

  const handleSendText = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setComposerError('');
    setSending(true);
    try {
      if (editingMsg) {
        await editTextMessage(cid, editingMsg.id, text);
        setEditingMsg(null);
        setDraft('');
      } else {
        setDraft('');
        await sendChatMessage({
          conversationId: cid,
          sender: me,
          type: 'text',
          text,
          members,
        });
      }
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Failed to send message.');
      if (!editingMsg) setDraft(text);
    } finally {
      setSending(false);
    }
  };

  const handleInsertEmoji = (emoji: string) => {
    const input = msgInputRef.current;
    if (!input) {
      setDraft((prev) => `${prev}${emoji}`.slice(0, LIMITS.MESSAGE_TEXT_MAX));
      return;
    }
    const start = input.selectionStart ?? draft.length;
    const end = input.selectionEnd ?? draft.length;
    const next = `${draft.slice(0, start)}${emoji}${draft.slice(end)}`.slice(
      0,
      LIMITS.MESSAGE_TEXT_MAX,
    );
    setDraft(next);
    window.requestAnimationFrame(() => {
      input.focus();
      const pos = Math.min(start + emoji.length, next.length);
      input.setSelectionRange(pos, pos);
    });
  };

  const handlePickMedia = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'image' | 'video' | 'audio' | 'document',
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setAttachOpen(false);
    if (!file) return;

    const maxBytes =
      kind === 'video'
        ? 25 * 1024 * 1024
        : kind === 'document'
          ? 20 * 1024 * 1024
          : kind === 'audio'
            ? 15 * 1024 * 1024
            : 12 * 1024 * 1024;
    if (file.size > maxBytes) {
      setComposerError(
        kind === 'video'
          ? 'Video must be smaller than 25 MB.'
          : kind === 'document'
            ? 'Document must be smaller than 20 MB.'
            : kind === 'audio'
              ? 'Audio file must be smaller than 15 MB.'
              : 'Photo must be smaller than 12 MB.',
      );
      return;
    }

    setComposerError('');
    setSending(true);
    setUploadPct(5);
    try {
      const storagePath = `chat_media/${cid}/${makeRandomId(kind)}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const mediaUrl = await uploadChatMedia(file, kind, storagePath, setUploadPct);
      const sizeText = kind === 'document' || kind === 'audio' ? formatFileSize(file.size) : '';
      await sendChatMessage({
        conversationId: cid,
        sender: me,
        type: kind,
        text: sizeText,
        mediaUrl,
        mediaName: file.name,
        members,
      });
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : `Failed to upload ${kind}.`);
    } finally {
      setUploadPct(null);
      setSending(false);
    }
  };

  const handleSendSticker = async (sticker: StickerItem) => {
    setComposerError('');
    try {
      await sendChatMessage({
        conversationId: cid,
        sender: me,
        type: 'sticker',
        text: sticker.label,
        mediaName: sticker.id,
        members,
      });
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Failed to send sticker.');
    }
  };

  const handleSendGif = async (gif: GifItem) => {
    setComposerError('');
    try {
      await sendChatMessage({
        conversationId: cid,
        sender: me,
        type: 'gif',
        text: gif.label,
        mediaName: gif.id,
        members,
      });
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Failed to send GIF.');
    }
  };

  const handleSendPoll = async (poll: PollPayload) => {
    setComposerError('');
    try {
      await sendChatMessage({
        conversationId: cid,
        sender: me,
        type: 'poll',
        text: JSON.stringify(poll),
        members,
      });
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Failed to send poll.');
    }
  };

  const handleSendEvent = async (event: EventPayload) => {
    setComposerError('');
    try {
      await sendChatMessage({
        conversationId: cid,
        sender: me,
        type: 'event',
        text: JSON.stringify(event),
        members,
      });
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Failed to send event.');
    }
  };

  const handleSendVoice = async (blob: Blob, duration: number) => {
    setRecording(false);
    setComposerError('');
    setSending(true);
    setUploadPct(10);
    try {
      const ext = blob.type.includes('mp4') ? 'm4a' : 'webm';
      const storagePath = `chat_media/${cid}/${makeRandomId('voice')}.${ext}`;
      const mediaUrl = await uploadChatMedia(blob, 'voice', storagePath, setUploadPct);
      await sendChatMessage({
        conversationId: cid,
        sender: me,
        type: 'voice',
        text: '',
        mediaUrl,
        mediaName: `voice_${Math.round(duration)}s.${ext}`,
        mediaDuration: duration,
        members,
      });
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Failed to send voice message.');
    } finally {
      setUploadPct(null);
      setSending(false);
    }
  };

  const handleDeleteMsg = async (msgId: string) => {
    setMenuMsgId(null);
    setComposerError('');
    try {
      await softDeleteMessage(cid, msgId);
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Could not delete message.');
    }
  };

  const headerTitle = isGroup
    ? conversation?.name || inboxItem.title
    : peerProfile?.displayName || inboxItem.title;
  const headerAvatar = isGroup
    ? conversation?.avatarUrl || inboxItem.avatarUrl
    : peerProfile?.photoURL || inboxItem.avatarUrl;
  const headerSubtitle = isGroup
    ? `${members.length || 1} members`
    : peerProfile?.isOnline
      ? 'Online'
      : peerProfile?.lastSeen
        ? `Last seen ${formatTimeShort(peerProfile.lastSeen.toDate())}`
        : inboxItem.subtitle || 'Tap for contact info';

  return (
    <div className="flex-1 min-w-0 flex h-full relative">
      {/* Main Conversation Column */}
      <div className="flex-1 min-w-0 flex flex-col h-full">
        {/* Conversation Header */}
        <header className="h-[64px] px-3 sm:px-5 bg-white dark:bg-[#111B21] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 z-10">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to chats"
              className="md:hidden min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setShowInfo((s) => !s)}
              className="flex items-center gap-3 min-w-0 flex-1 text-left rounded-xl py-1 px-1 hover:bg-slate-50 dark:hover:bg-[#1E2A31] transition-colors cursor-pointer"
            >
              <Avatar
                src={headerAvatar}
                name={headerTitle}
                size="sm"
                isGroup={isGroup}
                isOnline={!isGroup && Boolean(peerProfile?.isOnline)}
                showPresence={!isGroup}
              />
              <div className="min-w-0">
                <div className="text-sm sm:text-base font-semibold text-[#111B21] dark:text-slate-100 truncate">
                  {headerTitle}
                </div>
                <div
                  className={`text-xs truncate ${
                    !isGroup && peerProfile?.isOnline
                      ? 'text-[#0B6E5C] dark:text-[#7CD7C3] font-medium'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {headerSubtitle}
                </div>
              </div>
            </button>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {!isGroup && inboxItem.peerUid && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    onStartCall('audio', cid, {
                      uid: inboxItem.peerUid,
                      displayName: headerTitle,
                      photoURL: headerAvatar,
                    })
                  }
                  aria-label="Start voice call"
                  title="Voice call"
                  className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#0B6E5C] dark:hover:text-[#7CD7C3] transition-colors cursor-pointer"
                >
                  <Phone className="w-[19px] h-[19px]" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onStartCall('video', cid, {
                      uid: inboxItem.peerUid,
                      displayName: headerTitle,
                      photoURL: headerAvatar,
                    })
                  }
                  aria-label="Start video call"
                  title="Video call"
                  className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#0B6E5C] dark:hover:text-[#7CD7C3] transition-colors cursor-pointer"
                >
                  <Video className="w-5 h-5" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setShowInfo((s) => !s)}
              aria-label={isGroup ? 'Group info' : 'Contact info'}
              className={`min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                showInfo
                  ? 'bg-[#E6F2EF] dark:bg-[#0B6E5C]/30 text-[#0B6E5C] dark:text-[#7CD7C3]'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Info className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Message Canvas */}
        <div
          className="flex-1 overflow-y-auto quiet-scroll chat-wallpaper px-3 sm:px-6 lg:px-10 py-5 space-y-2.5"
          onClick={() => {
            if (menuMsgId) setMenuMsgId(null);
            if (attachOpen) setAttachOpen(false);
            if (emojiOpen) setEmojiOpen(false);
          }}
        >
          {loadingMsgs ? (
            <div className="h-full flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#0B6E5C]" />
            </div>
          ) : messages.length === 0 ? (
            <div className="h-full flex items-center justify-center p-6">
              <div className="max-w-xs text-center bg-white/85 dark:bg-[#111B21]/85 backdrop-blur-xs border border-slate-200/70 dark:border-slate-800 rounded-2xl px-6 py-5">
                <div className="text-sm font-semibold text-[#111B21] dark:text-slate-100">
                  Start the conversation
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  Send a text message, photo, video, document, or voice note below.
                </p>
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              if (msg.type === 'system') {
                return (
                  <div key={msg.id} className="flex justify-center py-1">
                    <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-white/80 dark:bg-[#1E2A31]/90 px-3 py-1 rounded-lg border border-slate-200/60 dark:border-slate-700/60">
                      {msg.text}
                    </span>
                  </div>
                );
              }

              const isOwn = msg.senderId === me.uid;
              const timeStr = msg.createdAt ? formatTimeShort(msg.createdAt.toDate()) : '…';

              return (
                <div
                  key={msg.id}
                  className={`flex ${isOwn ? 'justify-end' : 'justify-start'} group`}
                >
                  <div
                    className={`relative max-w-[84%] sm:max-w-[68%] lg:max-w-[62%] rounded-2xl px-3.5 py-2 shadow-[0_1px_1px_rgba(17,27,33,0.06)] ${
                      isOwn
                        ? 'bg-[#D7EFE9] dark:bg-[#0E3F36] text-[#111B21] dark:text-slate-100 rounded-tr-sm'
                        : 'bg-white dark:bg-[#1E2A31] text-[#111B21] dark:text-slate-100 rounded-tl-sm'
                    }`}
                  >
                    {/* Group sender label */}
                    {isGroup && !isOwn && (
                      <div className="text-[11px] font-semibold text-[#0B6E5C] dark:text-[#7CD7C3] mb-0.5">
                        {msg.senderName}
                      </div>
                    )}

                    {/* Message Body */}
                    {msg.deleted ? (
                      <div className="text-xs italic text-slate-500 dark:text-slate-400 pr-12 py-0.5">
                        This message was deleted
                      </div>
                    ) : msg.type === 'image' && msg.mediaUrl ? (
                      <div className="space-y-1.5">
                        <button
                          type="button"
                          onClick={() => setLightboxUrl(msg.mediaUrl)}
                          className="block rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 cursor-zoom-in"
                        >
                          <img
                            src={msg.mediaUrl}
                            alt={msg.mediaName || 'Shared photo'}
                            referrerPolicy="no-referrer"
                            className="max-h-72 w-auto max-w-full object-cover rounded-xl"
                          />
                        </button>
                        {msg.text && (
                          <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">
                            {msg.text}
                          </p>
                        )}
                      </div>
                    ) : msg.type === 'video' && msg.mediaUrl ? (
                      <div className="space-y-1.5">
                        <video
                          src={msg.mediaUrl}
                          controls
                          preload="metadata"
                          className="max-h-72 w-full rounded-xl bg-black"
                        />
                        {msg.text && (
                          <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">
                            {msg.text}
                          </p>
                        )}
                      </div>
                    ) : msg.type === 'voice' && msg.mediaUrl ? (
                      <AudioBubble
                        src={msg.mediaUrl}
                        duration={msg.mediaDuration}
                        isOwn={isOwn}
                      />
                    ) : msg.type === 'audio' && msg.mediaUrl ? (
                      <div className="space-y-1.5 min-w-[225px] sm:min-w-[265px]">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-1.5 min-w-0 font-medium text-[#111B21] dark:text-slate-100">
                            <Music className="w-3.5 h-3.5 text-[#0B6E5C] dark:text-[#7CD7C3] shrink-0" />
                            <span className="truncate">{msg.mediaName || 'Audio file'}</span>
                          </div>
                          <a
                            href={msg.mediaUrl}
                            download={msg.mediaName || 'audio'}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="Download audio"
                            className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 shrink-0"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                        </div>
                        <AudioBubble
                          src={msg.mediaUrl}
                          duration={msg.mediaDuration}
                          isOwn={isOwn}
                        />
                      </div>
                    ) : msg.type === 'sticker' ? (
                      <StickerBubble stickerId={msg.mediaName} fallbackLabel={msg.text} />
                    ) : msg.type === 'gif' ? (
                      <GifBubble gifId={msg.mediaName} fallbackLabel={msg.text} />
                    ) : msg.type === 'poll' ? (
                      <PollBubble conversationId={cid} message={msg} me={me} />
                    ) : msg.type === 'event' ? (
                      <EventBubble conversationId={cid} message={msg} me={me} />
                    ) : msg.type === 'document' && msg.mediaUrl ? (
                      <div className="flex items-center gap-3 min-w-[215px] sm:min-w-[260px] py-1">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            isOwn
                              ? 'bg-[#0B6E5C]/15 text-[#0B6E5C] dark:bg-[#0B6E5C]/40 dark:text-[#7CD7C3]'
                              : 'bg-slate-100 text-[#0B6E5C] dark:bg-[#111B21] dark:text-[#7CD7C3]'
                          }`}
                        >
                          <FileText className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium text-[#111B21] dark:text-slate-100 truncate">
                            {msg.mediaName || 'Document'}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                            {[
                              (msg.mediaName || '').split('.').pop()?.toUpperCase(),
                              msg.text,
                            ]
                              .filter(Boolean)
                              .join(' · ') || 'File'}
                          </div>
                        </div>
                        <a
                          href={msg.mediaUrl}
                          download={msg.mediaName || 'document'}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Download ${msg.mediaName || 'document'}`}
                          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                            isOwn
                              ? 'bg-[#0B6E5C] text-white hover:bg-[#09594A]'
                              : 'bg-[#0B6E5C]/15 text-[#0B6E5C] dark:bg-[#0B6E5C]/40 dark:text-[#7CD7C3] hover:bg-[#0B6E5C]/25'
                          }`}
                        >
                          <Download className="w-4 h-4" />
                        </a>
                      </div>
                    ) : (
                      <LinkifiedText
                        text={msg.text}
                        className="text-[14.5px] whitespace-pre-wrap break-words leading-relaxed pr-12"
                      />
                    )}

                    {/* Timestamp & WhatsApp-style Read Receipt Ticks */}
                    <div className="mt-1 flex items-center justify-end gap-1 text-[10.5px] text-slate-500 dark:text-slate-300/80 font-mono tabular-nums">
                      {msg.editedAt &&
                        msg.createdAt &&
                        !msg.deleted &&
                        msg.editedAt.toMillis() - msg.createdAt.toMillis() > 1500 && (
                          <span>edited ·</span>
                        )}
                      <span>{timeStr}</span>
                      {isOwn && (() => {
                        const msgMs = msg.createdAt?.toMillis() ?? null;
                        const others = members.filter((m) => m.uid !== me.uid);
                        const readCount =
                          msgMs !== null
                            ? others.filter(
                                (m) =>
                                  Boolean(m.lastReadAt) &&
                                  m.lastReadAt!.toMillis() >= msgMs,
                              ).length
                            : 0;
                        const allRead =
                          others.length > 0 &&
                          (isGroup ? readCount === others.length : readCount > 0);
                        const someRead = isGroup && readCount > 0 && !allRead;

                        if (allRead) {
                          return (
                            <span
                              title="Read"
                              aria-label="Read"
                              className="inline-flex items-center"
                            >
                              <CheckCheck
                                className="w-3.5 h-3.5 text-[#0284C7] dark:text-[#38BDF8]"
                                strokeWidth={2.4}
                              />
                            </span>
                          );
                        }
                        if (someRead) {
                          return (
                            <span
                              title={`Read by ${readCount} of ${others.length}`}
                              aria-label={`Read by ${readCount} of ${others.length}`}
                              className="inline-flex items-center"
                            >
                              <CheckCheck
                                className="w-3.5 h-3.5 text-slate-500 dark:text-slate-300/80"
                                strokeWidth={2.2}
                              />
                            </span>
                          );
                        }
                        return (
                          <span
                            title={msgMs === null ? 'Sending' : 'Sent'}
                            aria-label={msgMs === null ? 'Sending' : 'Sent'}
                            className="inline-flex items-center"
                          >
                            <Check
                              className="w-3.5 h-3.5 text-slate-500 dark:text-slate-300/80"
                              strokeWidth={2.2}
                            />
                          </span>
                        );
                      })()}
                    </div>

                    {/* Own message actions */}
                    {isOwn && !msg.deleted && (
                      <div className="absolute top-1.5 -left-8 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setMenuMsgId((prev) => (prev === msg.id ? null : msg.id));
                          }}
                          aria-label="Message options"
                          className="w-7 h-7 rounded-full flex items-center justify-center bg-white/90 dark:bg-[#1E2A31] text-slate-500 hover:text-[#111B21] dark:hover:text-slate-100 shadow-xs cursor-pointer"
                        >
                          <MoreVertical className="w-3.5 h-3.5" />
                        </button>
                        {menuMsgId === msg.id && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute right-8 top-0 w-36 bg-white dark:bg-[#1E2A31] border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg py-1 z-20"
                          >
                            {msg.type === 'text' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMsg(msg);
                                  setDraft(msg.text);
                                  setMenuMsgId(null);
                                }}
                                className="w-full px-3 py-2 text-xs text-left flex items-center gap-2 text-[#111B21] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                Edit
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteMsg(msg.id)}
                              className="w-full px-3 py-2 text-xs text-left flex items-center gap-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* Upload progress or error strip */}
        {(uploadPct !== null || composerError || editingMsg) && (
          <div className="px-4 py-2 bg-white dark:bg-[#111B21] border-t border-slate-100 dark:border-slate-800 space-y-1.5">
            {uploadPct !== null && (
              <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0B6E5C]" />
                <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div
                    className="h-full bg-[#0B6E5C] transition-all"
                    style={{ width: `${uploadPct}%` }}
                  />
                </div>
                <span className="font-mono tabular-nums">{uploadPct}%</span>
              </div>
            )}
            {editingMsg && (
              <div className="flex items-center justify-between gap-2 text-xs bg-[#E6F2EF] dark:bg-[#0B6E5C]/25 text-[#0B6E5C] dark:text-[#7CD7C3] px-3 py-1.5 rounded-lg">
                <span className="truncate">Editing message…</span>
                <button
                  type="button"
                  onClick={() => {
                    setEditingMsg(null);
                    setDraft('');
                  }}
                  className="hover:underline shrink-0 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
            {composerError && (
              <div className="flex items-center justify-between gap-2 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 px-3 py-1.5 rounded-lg">
                <span className="truncate">{composerError}</span>
                <button
                  type="button"
                  onClick={() => setComposerError('')}
                  aria-label="Dismiss error"
                  className="cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Composer Bar */}
        <footer className="px-3 sm:px-4 py-2.5 bg-white dark:bg-[#111B21] border-t border-slate-200 dark:border-slate-800 flex items-end gap-2 shrink-0 relative">
          {recording ? (
            <VoiceRecorder
              onSend={handleSendVoice}
              onCancel={() => setRecording(false)}
              onError={(msg) => setComposerError(msg)}
            />
          ) : (
            <>
              <div className="relative shrink-0">
                <button
                  type="button"
                  disabled={sending}
                  onClick={(e) => {
                    e.stopPropagation();
                    setAttachOpen(false);
                    setEmojiOpen((o) => !o);
                  }}
                  aria-label="Open emoji picker"
                  className={`min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    emojiOpen
                      ? 'bg-[#E6F2EF] dark:bg-[#0B6E5C]/30 text-[#0B6E5C] dark:text-[#7CD7C3]'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Smile className="w-5 h-5" />
                </button>

                {emojiOpen && (
                  <div className="absolute bottom-14 left-0 z-30">
                    <EmojiPicker
                      onSelect={handleInsertEmoji}
                      onSelectSticker={(stk) => void handleSendSticker(stk)}
                      onSelectGif={(gif) => void handleSendGif(gif)}
                      onClose={() => setEmojiOpen(false)}
                    />
                  </div>
                )}
              </div>

              <div className="relative shrink-0">
                <button
                  type="button"
                  disabled={sending}
                  onClick={(e) => {
                    e.stopPropagation();
                    setEmojiOpen(false);
                    setAttachOpen((o) => !o);
                  }}
                  aria-label="Attach media, audio, poll, or event"
                  className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Paperclip className="w-5 h-5" />
                </button>

                {attachOpen && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute bottom-14 left-0 w-52 bg-white dark:bg-[#1E2A31] border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl py-1.5 z-30"
                  >
                    <button
                      type="button"
                      onClick={() => imageInputRef.current?.click()}
                      className="w-full px-4 py-2.5 text-sm text-left flex items-center gap-3 text-[#111B21] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <ImageIcon className="w-4 h-4 text-[#0B6E5C] dark:text-[#7CD7C3]" />
                      Photo
                    </button>
                    <button
                      type="button"
                      onClick={() => videoInputRef.current?.click()}
                      className="w-full px-4 py-2.5 text-sm text-left flex items-center gap-3 text-[#111B21] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Film className="w-4 h-4 text-[#0B6E5C] dark:text-[#7CD7C3]" />
                      Video
                    </button>
                    <button
                      type="button"
                      onClick={() => audioInputRef.current?.click()}
                      className="w-full px-4 py-2.5 text-sm text-left flex items-center gap-3 text-[#111B21] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Music className="w-4 h-4 text-[#0B6E5C] dark:text-[#7CD7C3]" />
                      Audio
                    </button>
                    <button
                      type="button"
                      onClick={() => docInputRef.current?.click()}
                      className="w-full px-4 py-2.5 text-sm text-left flex items-center gap-3 text-[#111B21] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <FileText className="w-4 h-4 text-[#0B6E5C] dark:text-[#7CD7C3]" />
                      Document
                    </button>
                    <div className="my-1 border-t border-slate-100 dark:border-slate-700/70" />
                    <button
                      type="button"
                      onClick={() => {
                        setAttachOpen(false);
                        setShowPollModal(true);
                      }}
                      className="w-full px-4 py-2.5 text-sm text-left flex items-center gap-3 text-[#111B21] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <BarChart3 className="w-4 h-4 text-[#0B6E5C] dark:text-[#7CD7C3]" />
                      Poll
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAttachOpen(false);
                        setShowEventModal(true);
                      }}
                      className="w-full px-4 py-2.5 text-sm text-left flex items-center gap-3 text-[#111B21] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Calendar className="w-4 h-4 text-[#0B6E5C] dark:text-[#7CD7C3]" />
                      Event
                    </button>
                  </div>
                )}

                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => handlePickMedia(e, 'image')}
                  className="hidden"
                />
                <input
                  ref={videoInputRef}
                  type="file"
                  accept="video/*"
                  onChange={(e) => handlePickMedia(e, 'video')}
                  className="hidden"
                />
                <input
                  ref={audioInputRef}
                  type="file"
                  accept="audio/*"
                  onChange={(e) => handlePickMedia(e, 'audio')}
                  className="hidden"
                />
                <input
                  ref={docInputRef}
                  type="file"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.rar,.json,.rtf,application/*"
                  onChange={(e) => handlePickMedia(e, 'document')}
                  className="hidden"
                />
              </div>

              <form onSubmit={handleSendText} className="flex-1 flex items-end gap-2 min-w-0">
                <input
                  ref={msgInputRef}
                  type="text"
                  maxLength={LIMITS.MESSAGE_TEXT_MAX}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={editingMsg ? 'Update message…' : 'Type a message'}
                  className="flex-1 min-w-0 min-h-[44px] px-4 rounded-xl bg-[#F4F6F5] dark:bg-[#1E2A31] border border-transparent focus:border-[#0B6E5C] focus:bg-white dark:focus:bg-[#111B21] text-sm text-[#111B21] dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none transition-colors"
                />

                {draft.trim() ? (
                  <button
                    type="submit"
                    disabled={sending}
                    aria-label={editingMsg ? 'Save edit' : 'Send message'}
                    className="min-w-[44px] min-h-[44px] rounded-full bg-[#0B6E5C] hover:bg-[#09594A] disabled:opacity-60 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    {sending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : editingMsg ? (
                      <Check className="w-5 h-5" />
                    ) : (
                      <Send className="w-4 h-4 ml-0.5" />
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => setRecording(true)}
                    aria-label="Record voice message"
                    className="min-w-[44px] min-h-[44px] rounded-full bg-[#0B6E5C] hover:bg-[#09594A] disabled:opacity-60 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    <Mic className="w-5 h-5" />
                  </button>
                )}
              </form>
            </>
          )}
        </footer>
      </div>

      {/* Info Slide-Over Drawer */}
      {showInfo && (
        <ConversationInfoDrawer
          me={me}
          inboxItem={inboxItem}
          conversation={conversation}
          members={members}
          messages={messages}
          peerProfile={peerProfile}
          contacts={contacts}
          onClose={() => setShowInfo(false)}
          onLeftGroup={onLeftGroup}
        />
      )}

      {showPollModal && (
        <PollCreatorModal
          onClose={() => setShowPollModal(false)}
          onCreate={(poll) => void handleSendPoll(poll)}
        />
      )}

      {showEventModal && (
        <EventCreatorModal
          onClose={() => setShowEventModal(false)}
          onCreate={(event) => void handleSendEvent(event)}
        />
      )}

      {/* Fullscreen Photo Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl('')}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl('')}
            aria-label="Close photo preview"
            className="absolute top-4 right-4 w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={lightboxUrl}
            alt="Full size photo"
            referrerPolicy="no-referrer"
            className="max-h-[90vh] max-w-[92vw] object-contain rounded-lg"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
