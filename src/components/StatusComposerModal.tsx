import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  Image as ImageIcon,
  Loader2,
  SendHorizontal,
  Smile,
  Type,
  Video,
  X,
} from 'lucide-react';
import {
  createStatusUpdate,
  STATUS_COLORS,
  STATUS_TEXT_MAX,
} from '../services/statusService';
import type { StatusType, UserPrivate } from '../types/chat';
import { EmojiPicker } from './EmojiPicker';

interface StatusComposerModalProps {
  me: UserPrivate;
  onClose: () => void;
  onPosted: () => void;
}

export function StatusComposerModal({ me, onClose, onPosted }: StatusComposerModalProps) {
  const [mode, setMode] = useState<'text' | 'media'>('text');
  const [text, setText] = useState('');
  const [bgColor, setBgColor] = useState<string>(STATUS_COLORS[0]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [mediaKind, setMediaKind] = useState<'image' | 'video'>('image');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [posting, setPosting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const fileRef = useRef<HTMLInputElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFilePick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    if (file.type.startsWith('video/')) {
      if (file.size > 25 * 1024 * 1024) {
        setError('Video 25 MB se choti honi chahiye.');
        return;
      }
      setMediaKind('video');
    } else if (file.type.startsWith('image/')) {
      setMediaKind('image');
    } else {
      setError('Sirf photo ya video select karein.');
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setMode('media');
  };

  const handleInsertEmoji = (emoji: string) => {
    setText((prev) => `${prev}${emoji}`.slice(0, STATUS_TEXT_MAX));
    window.requestAnimationFrame(() => inputRef.current?.focus());
  };

  const handlePost = async () => {
    if (posting) return;
    setError(null);

    const statusType: StatusType = mode === 'text' ? 'text' : mediaKind;
    if (statusType === 'text' && !text.trim()) {
      setError('Pehle apna status text likhein.');
      return;
    }
    if (statusType !== 'text' && !selectedFile) {
      setError('Kripya photo ya video select karein.');
      return;
    }

    setPosting(true);
    setProgress(0);
    try {
      await createStatusUpdate(me, {
        type: statusType,
        text,
        bgColor,
        file: selectedFile,
        onProgress: setProgress,
      });
      onPosted();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status post nahi ho saka.');
    } finally {
      setPosting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-0 sm:p-6"
      onClick={() => {
        if (emojiOpen) setEmojiOpen(false);
      }}
    >
      <div
        className="w-full h-full sm:h-[min(640px,90vh)] sm:max-w-[440px] sm:rounded-2xl overflow-hidden flex flex-col shadow-2xl relative"
        style={{ backgroundColor: mode === 'text' ? bgColor : '#0B141A' }}
      >
        {/* Top Bar */}
        <div className="relative z-10 h-14 px-4 flex items-center justify-between bg-gradient-to-b from-black/45 to-transparent text-white shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close status creator"
              className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/15 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <span className="text-sm font-semibold">New Status</span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setMode('text')}
              title="Text Status"
              className={`px-2.5 h-8 rounded-full text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                mode === 'text' ? 'bg-white/25 text-white' : 'text-white/75 hover:bg-white/10'
              }`}
            >
              <Type className="w-3.5 h-3.5" />
              Text
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              title="Photo or Video Status"
              className={`px-2.5 h-8 rounded-full text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                mode === 'media' ? 'bg-white/25 text-white' : 'text-white/75 hover:bg-white/10'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              Photo/Video
            </button>
          </div>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="image/*,video/*"
          onChange={handleFilePick}
          className="hidden"
        />

        {/* Canvas Area */}
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-6 relative">
          {mode === 'text' ? (
            <textarea
              ref={inputRef}
              value={text}
              maxLength={STATUS_TEXT_MAX}
              onChange={(e) => setText(e.target.value)}
              placeholder="Apna status likhein…"
              className="w-full max-h-full bg-transparent text-white placeholder:text-white/60 text-2xl sm:text-[26px] font-semibold text-center leading-snug resize-none focus:outline-none quiet-scroll"
              rows={5}
            />
          ) : previewUrl ? (
            mediaKind === 'video' ? (
              <video
                src={previewUrl}
                controls
                playsInline
                className="max-h-full max-w-full rounded-xl object-contain"
              />
            ) : (
              <img
                src={previewUrl}
                alt="Status preview"
                className="max-h-full max-w-full rounded-xl object-contain"
              />
            )
          ) : (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="px-6 py-8 rounded-2xl border-2 border-dashed border-white/30 text-white/85 flex flex-col items-center gap-2 hover:bg-white/5 cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <ImageIcon className="w-6 h-6" />
                <Video className="w-6 h-6" />
              </div>
              <span className="text-sm font-medium">Tap to select photo or video</span>
            </button>
          )}
        </div>

        {/* Error banner */}
        {error && (
          <div className="mx-4 mb-2 px-3 py-2 rounded-xl bg-red-600/90 text-white text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Emoji Picker Popover */}
        {emojiOpen && (
          <div className="absolute bottom-20 left-3 z-30">
            <EmojiPicker onSelect={handleInsertEmoji} onClose={() => setEmojiOpen(false)} />
          </div>
        )}

        {/* Bottom Controls */}
        <div className="p-4 bg-gradient-to-t from-black/55 to-transparent space-y-3 shrink-0">
          {mode === 'text' ? (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {STATUS_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setBgColor(hex)}
                    aria-label={`Color ${hex}`}
                    className={`w-7 h-7 rounded-full cursor-pointer transition-transform ${
                      bgColor === hex ? 'ring-2 ring-white scale-110' : 'opacity-80 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
              <span className="text-[11px] text-white/75 font-mono tabular-nums">
                {text.length}/{STATUS_TEXT_MAX}
              </span>
            </div>
          ) : (
            <input
              type="text"
              value={text}
              maxLength={STATUS_TEXT_MAX}
              onChange={(e) => setText(e.target.value)}
              placeholder="Add a caption…"
              className="w-full h-10 px-4 rounded-full bg-white/15 backdrop-blur-md text-sm text-white placeholder:text-white/65 focus:outline-none focus:ring-2 focus:ring-white/30"
            />
          )}

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setEmojiOpen((v) => !v);
              }}
              aria-label="Insert emoji"
              className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <Smile className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => void handlePost()}
              disabled={posting || (mode === 'text' ? !text.trim() : !selectedFile)}
              className="h-11 px-6 rounded-full bg-[#10B981] hover:bg-[#059669] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 shadow-lg cursor-pointer"
            >
              {posting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {progress > 0 && progress < 100 ? `Uploading ${progress}%` : 'Posting…'}
                </>
              ) : (
                <>
                  <SendHorizontal className="w-4 h-4" />
                  Post Status
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
