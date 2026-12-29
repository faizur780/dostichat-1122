import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  MessageSquare,
  Pause,
  Play,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteStatusUpdate,
  fetchStatusViews,
  formatRelativeTime,
  markStatusViewed,
} from '../services/statusService';
import type { StatusGroup, StatusView, UserPrivate } from '../types/chat';
import { Avatar } from './Avatar';

interface StatusViewerModalProps {
  me: UserPrivate;
  groups: StatusGroup[];
  initialGroupIndex: number;
  onClose: () => void;
  onDeleted: () => void;
  onReplyToAuthor: (author: { uid: string; displayName: string; photoURL: string }) => void;
}

const DEFAULT_DURATION_MS = 5000;

export function StatusViewerModal({
  me,
  groups,
  initialGroupIndex,
  onClose,
  onDeleted,
  onReplyToAuthor,
}: StatusViewerModalProps) {
  const [groupIdx, setGroupIdx] = useState(initialGroupIndex);
  const [itemIdx, setItemIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [views, setViews] = useState<StatusView[]>([]);
  const [showViews, setShowViews] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const currentGroup = groups[groupIdx];
  const currentItem = currentGroup?.items[itemIdx];
  const isOwner = currentGroup?.authorId === me.uid;

  const goNext = () => {
    if (!currentGroup) {
      onClose();
      return;
    }
    setShowViews(false);
    setConfirmDelete(false);
    if (itemIdx < currentGroup.items.length - 1) {
      setItemIdx((i) => i + 1);
      setProgress(0);
    } else if (groupIdx < groups.length - 1) {
      setGroupIdx((g) => g + 1);
      setItemIdx(0);
      setProgress(0);
    } else {
      onClose();
    }
  };

  const goPrev = () => {
    setShowViews(false);
    setConfirmDelete(false);
    if (itemIdx > 0) {
      setItemIdx((i) => i - 1);
      setProgress(0);
    } else if (groupIdx > 0) {
      const prevGroup = groups[groupIdx - 1];
      setGroupIdx((g) => g - 1);
      setItemIdx(Math.max(0, prevGroup.items.length - 1));
      setProgress(0);
    } else {
      setProgress(0);
    }
  };

  // Mark viewed for friends' statuses, or load viewer list for own statuses
  useEffect(() => {
    if (!currentItem || !currentGroup) return;
    if (isOwner) {
      void fetchStatusViews(me.uid, currentItem.id).then(setViews);
    } else {
      void markStatusViewed(currentGroup.authorId, currentItem.id, me);
      setViews([]);
    }
  }, [currentItem?.id, currentGroup?.authorId, isOwner, me.uid]);

  // Keyboard navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') goNext();
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Progress timer for text and image statuses
  useEffect(() => {
    if (!currentItem || paused || showViews || confirmDelete) return;
    if (currentItem.type === 'video') {
      void videoRef.current?.play().catch(() => undefined);
      return;
    }

    const start = Date.now() - (progress / 100) * DEFAULT_DURATION_MS;
    const id = window.setInterval(() => {
      const elapsed = Date.now() - start;
      const pct = Math.min(100, (elapsed / DEFAULT_DURATION_MS) * 100);
      setProgress(pct);
      if (pct >= 100) {
        window.clearInterval(id);
        goNext();
      }
    }, 50);
    return () => window.clearInterval(id);
  }, [currentItem?.id, paused, showViews, confirmDelete]);

  // Pause/resume video element cleanly
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (paused || showViews || confirmDelete) vid.pause();
    else void vid.play().catch(() => undefined);
  }, [paused, showViews, confirmDelete]);

  const handleDelete = async () => {
    if (!currentItem || deleting) return;
    setDeleting(true);
    try {
      await deleteStatusUpdate(me.uid, currentItem.id);
      setConfirmDelete(false);
      onDeleted();
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  if (!currentGroup || !currentItem) return null;

  const createdDate = currentItem.createdAt ? currentItem.createdAt.toDate() : null;

  return (
    <div className="fixed inset-0 z-50 bg-black flex items-center justify-center">
      {/* Desktop prev/next outside buttons */}
      <button
        type="button"
        onClick={goPrev}
        aria-label="Previous status"
        className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center cursor-pointer"
      >
        <ChevronLeft className="w-6 h-6" />
      </button>

      <div
        className="relative w-full h-full sm:w-[440px] sm:h-[min(780px,94vh)] sm:rounded-2xl overflow-hidden flex flex-col"
        style={{ backgroundColor: currentItem.type === 'text' ? currentItem.bgColor : '#0B141A' }}
      >
        {/* Top segmented progress bars + author header */}
        <div className="relative z-20 px-3 pt-3 pb-4 bg-gradient-to-b from-black/65 via-black/30 to-transparent">
          <div className="flex items-center gap-1 mb-3">
            {currentGroup.items.map((item, idx) => {
              const fill = idx < itemIdx ? 100 : idx === itemIdx ? progress : 0;
              return (
                <div
                  key={item.id}
                  className="flex-1 h-[3px] rounded-full bg-white/30 overflow-hidden"
                >
                  <div
                    className="h-full bg-white transition-[width] duration-75"
                    style={{ width: `${fill}%` }}
                  />
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 text-white">
            <div className="flex items-center gap-2.5 min-w-0">
              <Avatar src={currentGroup.authorPhoto} name={currentGroup.authorName} size="sm" />
              <div className="min-w-0">
                <div className="text-sm font-semibold truncate">
                  {isOwner ? 'My Status' : currentGroup.authorName}
                </div>
                <div className="text-[11px] text-white/75">{formatRelativeTime(createdDate)}</div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? 'Play status' : 'Pause status'}
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 cursor-pointer"
              >
                {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDelete(true);
                    setShowViews(false);
                  }}
                  aria-label="Delete status"
                  className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 text-white/90 hover:text-red-300 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close status viewer"
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Status Body with left/right tap zones */}
        <div className="flex-1 min-h-0 relative flex items-center justify-center px-4">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous"
            className="absolute inset-y-0 left-0 w-1/3 z-10 cursor-pointer"
          />
          <button
            type="button"
            onClick={goNext}
            aria-label="Next"
            className="absolute inset-y-0 right-0 w-2/3 z-10 cursor-pointer"
          />

          {currentItem.type === 'text' ? (
            <div className="max-w-full text-center text-white text-2xl sm:text-[28px] font-semibold leading-snug whitespace-pre-wrap break-words px-4">
              {currentItem.text}
            </div>
          ) : currentItem.type === 'video' ? (
            <video
              ref={videoRef}
              src={currentItem.mediaUrl}
              playsInline
              autoPlay
              onTimeUpdate={(e) => {
                const v = e.currentTarget;
                if (v.duration > 0) setProgress((v.currentTime / v.duration) * 100);
              }}
              onEnded={goNext}
              className="max-h-full max-w-full object-contain rounded-xl"
            />
          ) : (
            <img
              src={currentItem.mediaUrl}
              alt={currentItem.text || 'Status photo'}
              className="max-h-full max-w-full object-contain rounded-xl"
            />
          )}
        </div>

        {/* Bottom caption + owner views OR friend reply button */}
        <div className="relative z-20 px-4 pb-5 pt-4 bg-gradient-to-t from-black/75 via-black/40 to-transparent space-y-3">
          {currentItem.type !== 'text' && currentItem.text && (
            <p className="text-center text-sm text-white/95 leading-relaxed break-words">
              {currentItem.text}
            </p>
          )}

          {confirmDelete ? (
            <div className="p-3 rounded-xl bg-black/80 backdrop-blur-md flex items-center justify-between gap-2 text-white text-xs">
              <span>Delete this status update?</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  disabled={deleting}
                  className="px-3 h-8 rounded-lg bg-red-600 hover:bg-red-700 font-medium cursor-pointer disabled:opacity-60"
                >
                  {deleting ? 'Deleting…' : 'Delete'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-2.5 h-8 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : isOwner ? (
            <div className="flex flex-col items-center">
              <button
                type="button"
                onClick={() => setShowViews((v) => !v)}
                className="px-4 h-9 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
              >
                <Eye className="w-4 h-4" />
                <span className="font-mono tabular-nums">{views.length}</span>
                <span>{views.length === 1 ? 'view' : 'views'}</span>
              </button>
            </div>
          ) : (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onReplyToAuthor({
                    uid: currentGroup.authorId,
                    displayName: currentGroup.authorName,
                    photoURL: currentGroup.authorPhoto,
                  });
                }}
                className="px-5 h-10 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <MessageSquare className="w-4 h-4" />
                Reply to {currentGroup.authorName}
              </button>
            </div>
          )}
        </div>

        {/* Owner Viewers Drawer */}
        {isOwner && showViews && (
          <div className="absolute inset-x-0 bottom-0 z-30 max-h-[55%] bg-white dark:bg-[#111B21] rounded-t-2xl shadow-2xl flex flex-col">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="text-sm font-semibold text-[#111B21] dark:text-slate-100 inline-flex items-center gap-2">
                <Eye className="w-4 h-4 text-[#0B6E5C]" />
                Viewed by {views.length}
              </div>
              <button
                type="button"
                onClick={() => setShowViews(false)}
                aria-label="Close viewers list"
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto quiet-scroll p-2">
              {views.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  No views yet
                </div>
              ) : (
                views.map((v) => (
                  <div
                    key={v.viewerUid}
                    className="px-3 py-2 flex items-center justify-between gap-3 rounded-xl"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={v.viewerPhoto} name={v.viewerName} size="sm" />
                      <span className="text-sm font-medium text-[#111B21] dark:text-slate-100 truncate">
                        {v.viewerName}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                      {formatRelativeTime(v.viewedAt ? v.viewedAt.toDate() : null)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={goNext}
        aria-label="Next status"
        className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center cursor-pointer"
      >
        <ChevronRight className="w-6 h-6" />
      </button>
    </div>
  );
}
