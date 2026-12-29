import { useMemo, useState } from 'react';
import { Clock, Heart, PartyPopper, Search, Smile, Sticker, ThumbsUp, Utensils, X } from 'lucide-react';
import { GIFS, STICKERS, type GifItem, type StickerItem } from '../lib/stickers';

interface EmojiEntry {
  char: string;
  label: string;
}

interface EmojiCategory {
  id: string;
  title: string;
  items: EmojiEntry[];
}

const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: 'smileys',
    title: 'Smileys',
    items: [
      { char: '😀', label: 'grin smile happy' },
      { char: '😃', label: 'happy smile big' },
      { char: '😄', label: 'smile laugh joy' },
      { char: '😁', label: 'grin teeth happy' },
      { char: '😆', label: 'laugh haha xd' },
      { char: '😅', label: 'sweat smile relief' },
      { char: '🤣', label: 'rofl laugh cry floor' },
      { char: '😂', label: 'joy laugh tears' },
      { char: '🙂', label: 'slight smile' },
      { char: '😉', label: 'wink' },
      { char: '😊', label: 'blush smile warm' },
      { char: '😇', label: 'angel halo' },
      { char: '🥰', label: 'love hearts smiling' },
      { char: '😍', label: 'heart eyes love' },
      { char: '🤩', label: 'star struck excited' },
      { char: '😘', label: 'kiss love' },
      { char: '😋', label: 'yum delicious' },
      { char: '😜', label: 'wink tongue play' },
      { char: '🤪', label: 'crazy silly' },
      { char: '😎', label: 'cool sunglasses' },
      { char: '🤓', label: 'nerd glasses' },
      { char: '🥳', label: 'party celebrate' },
      { char: '🤗', label: 'hug warm' },
      { char: '🤔', label: 'thinking hmm' },
      { char: '🤭', label: 'giggle shy' },
      { char: '🤫', label: 'shh quiet secret' },
      { char: '😴', label: 'sleep tired zzz' },
      { char: '😌', label: 'relieved calm peace' },
      { char: '😔', label: 'sad pensive' },
      { char: '😢', label: 'cry tear sad' },
      { char: '😭', label: 'sob cry loud' },
      { char: '😤', label: 'huff proud annoyed' },
      { char: '😡', label: 'angry mad red' },
      { char: '🤯', label: 'mind blown shocked' },
      { char: '😱', label: 'scream shock omg' },
      { char: '😳', label: 'flushed embarrassed' },
      { char: '🥺', label: 'pleading cute please' },
      { char: '🙏', label: 'please pray thanks dua' },
      { char: '🤲', label: 'dua prayer hands' },
      { char: '🤤', label: 'drool yummy' },
    ],
  },
  {
    id: 'gestures',
    title: 'Gestures',
    items: [
      { char: '👍', label: 'thumbs up ok good yes' },
      { char: '👎', label: 'thumbs down bad no' },
      { char: '👌', label: 'ok perfect nice' },
      { char: '✌️', label: 'peace victory two' },
      { char: '🤞', label: 'fingers crossed luck' },
      { char: '🤟', label: 'love you rock' },
      { char: '🤘', label: 'rock on' },
      { char: '👏', label: 'clap bravo applause' },
      { char: '🙌', label: 'yay praise celebrate' },
      { char: '🤝', label: 'handshake deal agree' },
      { char: '👋', label: 'wave hi hello bye' },
      { char: '💪', label: 'strong muscle power' },
      { char: '🫶', label: 'heart hands love' },
      { char: '👆', label: 'up point' },
      { char: '👇', label: 'down point' },
      { char: '👉', label: 'right point' },
      { char: '👈', label: 'left point' },
      { char: '☝️', label: 'one point idea' },
      { char: '🫡', label: 'salute respect' },
      { char: '🤦', label: 'facepalm' },
      { char: '🤷', label: 'shrug dunno' },
      { char: '🙋', label: 'raise hand me' },
      { char: '✊', label: 'fist solidarity' },
      { char: '🫂', label: 'hug comfort' },
    ],
  },
  {
    id: 'hearts',
    title: 'Hearts',
    items: [
      { char: '❤️', label: 'red heart love' },
      { char: '🧡', label: 'orange heart' },
      { char: '💛', label: 'yellow heart' },
      { char: '💚', label: 'green heart' },
      { char: '💙', label: 'blue heart' },
      { char: '💜', label: 'purple heart' },
      { char: '🖤', label: 'black heart' },
      { char: '🤍', label: 'white heart pure' },
      { char: '🤎', label: 'brown heart' },
      { char: '💖', label: 'sparkle heart' },
      { char: '💗', label: 'growing heart' },
      { char: '💓', label: 'beating heart' },
      { char: '💞', label: 'revolving hearts' },
      { char: '💕', label: 'two hearts' },
      { char: '💘', label: 'arrow heart' },
      { char: '💔', label: 'broken heart sad' },
      { char: '❤️‍🔥', label: 'fire heart passion' },
      { char: '💯', label: 'hundred perfect 100' },
      { char: '✨', label: 'sparkle shine magic' },
      { char: '⭐', label: 'star' },
      { char: '🌟', label: 'glowing star' },
      { char: '🔥', label: 'fire hot lit' },
      { char: '🌹', label: 'rose flower love' },
      { char: '🌸', label: 'blossom flower' },
    ],
  },
  {
    id: 'fun',
    title: 'Celebration',
    items: [
      { char: '🎉', label: 'party popper congrats' },
      { char: '🎊', label: 'confetti celebrate' },
      { char: '🎈', label: 'balloon birthday' },
      { char: '🎁', label: 'gift present' },
      { char: '🎂', label: 'cake birthday' },
      { char: '🏆', label: 'trophy win champion' },
      { char: '🥇', label: 'gold medal first' },
      { char: '🎶', label: 'music song notes' },
      { char: '🎵', label: 'music note' },
      { char: '📸', label: 'camera photo' },
      { char: '🎬', label: 'movie video' },
      { char: '⚽', label: 'football soccer' },
      { char: '🏏', label: 'cricket bat ball' },
      { char: '🎮', label: 'game controller' },
      { char: '🚀', label: 'rocket launch fast' },
      { char: '✈️', label: 'plane travel flight' },
      { char: '🚗', label: 'car drive' },
      { char: '🏠', label: 'home house' },
      { char: '🌙', label: 'moon eid night' },
      { char: '☀️', label: 'sun morning day' },
      { char: '🌧️', label: 'rain weather' },
      { char: '🌈', label: 'rainbow' },
      { char: '💎', label: 'diamond gem' },
      { char: '👑', label: 'crown king queen' },
    ],
  },
  {
    id: 'food',
    title: 'Food & Drink',
    items: [
      { char: '☕', label: 'coffee chai tea' },
      { char: '🍵', label: 'tea green chai' },
      { char: '🥤', label: 'drink juice soda' },
      { char: '🍕', label: 'pizza' },
      { char: '🍔', label: 'burger' },
      { char: '🍟', label: 'fries' },
      { char: '🍛', label: 'biryani curry rice' },
      { char: '🍗', label: 'chicken drumstick' },
      { char: '🥙', label: 'shawarma wrap' },
      { char: '🍜', label: 'noodles soup' },
      { char: '🍰', label: 'cake sweet dessert' },
      { char: '🍦', label: 'ice cream' },
      { char: '🍩', label: 'donut' },
      { char: '🍫', label: 'chocolate' },
      { char: '🍎', label: 'apple fruit' },
      { char: '🥭', label: 'mango fruit' },
      { char: '🍌', label: 'banana' },
      { char: '🍉', label: 'watermelon' },
    ],
  },
];

const RECENT_KEY = 'dostichat_recent_emojis';

function readRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 16) : [];
  } catch {
    return [];
  }
}

function saveRecent(emoji: string) {
  try {
    const prev = readRecent().filter((e) => e !== emoji);
    localStorage.setItem(RECENT_KEY, JSON.stringify([emoji, ...prev].slice(0, 16)));
  } catch {
    // Ignore storage quota errors
  }
}

interface EmojiPickerProps {
  onSelect: (emoji: string) => void;
  onSelectSticker?: (sticker: StickerItem) => void;
  onSelectGif?: (gif: GifItem) => void;
  onClose: () => void;
}

export function EmojiPicker({
  onSelect,
  onSelectSticker,
  onSelectGif,
  onClose,
}: EmojiPickerProps) {
  const [pickerMode, setPickerMode] = useState<'emoji' | 'stickers' | 'gifs'>('emoji');
  const [recent, setRecent] = useState<string[]>(() => readRecent());
  const [activeTab, setActiveTab] = useState<string>(() =>
    readRecent().length > 0 ? 'recent' : 'smileys',
  );
  const [query, setQuery] = useState('');

  const handlePick = (char: string) => {
    saveRecent(char);
    setRecent((prev) => [char, ...prev.filter((e) => e !== char)].slice(0, 16));
    onSelect(char);
  };

  const visibleItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) {
      return EMOJI_CATEGORIES.flatMap((c) => c.items).filter(
        (item) => item.label.includes(q) || item.char === q,
      );
    }
    if (activeTab === 'recent') {
      return recent.map((char) => ({ char, label: char }));
    }
    return EMOJI_CATEGORIES.find((c) => c.id === activeTab)?.items || [];
  }, [activeTab, query, recent]);

  const tabIcon = (id: string) => {
    switch (id) {
      case 'recent':
        return <Clock className="w-4 h-4" />;
      case 'smileys':
        return <Smile className="w-4 h-4" />;
      case 'gestures':
        return <ThumbsUp className="w-4 h-4" />;
      case 'hearts':
        return <Heart className="w-4 h-4" />;
      case 'fun':
        return <PartyPopper className="w-4 h-4" />;
      case 'food':
        return <Utensils className="w-4 h-4" />;
      default:
        return <Smile className="w-4 h-4" />;
    }
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="w-[min(320px,calc(100vw-24px))] bg-white dark:bg-[#1E2A31] border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
    >
      {/* Search + Close */}
      <div className="p-2.5 border-b border-slate-100 dark:border-slate-700/70 flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search emoji…"
            aria-label="Search emoji"
            className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-[#F4F6F5] dark:bg-[#111B21] text-xs text-[#111B21] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B6E5C]/30"
          />
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close emoji picker"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Mode Switcher: Emoji | Stickers | GIFs */}
      {(onSelectSticker || onSelectGif) && (
        <div className="px-2 py-1.5 border-b border-slate-100 dark:border-slate-700/70 grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={() => setPickerMode('emoji')}
            className={`h-8 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
              pickerMode === 'emoji'
                ? 'bg-[#0B6E5C] text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Smile className="w-3.5 h-3.5" />
            Emoji
          </button>
          {onSelectSticker && (
            <button
              type="button"
              onClick={() => setPickerMode('stickers')}
              className={`h-8 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                pickerMode === 'stickers'
                  ? 'bg-[#0B6E5C] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Sticker className="w-3.5 h-3.5" />
              Stickers
            </button>
          )}
          {onSelectGif && (
            <button
              type="button"
              onClick={() => setPickerMode('gifs')}
              className={`h-8 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                pickerMode === 'gifs'
                  ? 'bg-[#0B6E5C] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              GIFs
            </button>
          )}
        </div>
      )}

      {pickerMode === 'stickers' && onSelectSticker ? (
        <div className="p-2.5 h-64 overflow-y-auto quiet-scroll grid grid-cols-3 gap-2">
          {STICKERS.filter(
            (s) => !query.trim() || s.label.toLowerCase().includes(query.trim().toLowerCase()),
          ).map((stk) => (
            <button
              key={stk.id}
              type="button"
              onClick={() => {
                onSelectSticker(stk);
                onClose();
              }}
              className="p-2 rounded-2xl flex flex-col items-center justify-center gap-1 text-center hover:scale-[1.04] active:scale-95 transition-transform cursor-pointer border border-black/5"
              style={{ backgroundColor: stk.bg, color: stk.fg }}
            >
              <span className="text-3xl leading-none">{stk.emoji}</span>
              <span className="text-[10px] font-bold leading-tight">{stk.label}</span>
            </button>
          ))}
        </div>
      ) : pickerMode === 'gifs' && onSelectGif ? (
        <div className="p-2.5 h-64 overflow-y-auto quiet-scroll grid grid-cols-2 gap-2">
          {GIFS.filter(
            (g) => !query.trim() || g.label.toLowerCase().includes(query.trim().toLowerCase()),
          ).map((gif) => (
            <button
              key={gif.id}
              type="button"
              onClick={() => {
                onSelectGif(gif);
                onClose();
              }}
              className={`relative h-20 rounded-xl bg-gradient-to-br ${gif.gradient} text-white flex flex-col items-center justify-center gap-1 overflow-hidden hover:scale-[1.03] active:scale-95 transition-transform cursor-pointer shadow-xs`}
            >
              <span className="absolute top-1 left-1.5 px-1 rounded bg-black/30 text-[8.5px] font-bold uppercase">
                GIF
              </span>
              <span className={`text-2xl leading-none dc-gif-${gif.anim}`}>{gif.emoji}</span>
              <span className="text-[10px] font-extrabold tracking-wide uppercase">
                {gif.label}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <>
          {/* Category Tabs */}
          {!query.trim() && (
            <div className="px-2 py-1.5 border-b border-slate-100 dark:border-slate-700/70 flex items-center justify-between gap-0.5">
              {recent.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('recent')}
                  title="Recent"
                  aria-label="Recent emojis"
                  className={`flex-1 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                    activeTab === 'recent'
                      ? 'bg-[#E6F2EF] dark:bg-[#0B6E5C]/35 text-[#0B6E5C] dark:text-[#7CD7C3]'
                      : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {tabIcon('recent')}
                </button>
              )}
              {EMOJI_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveTab(cat.id)}
                  title={cat.title}
                  aria-label={cat.title}
                  className={`flex-1 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                    activeTab === cat.id
                      ? 'bg-[#E6F2EF] dark:bg-[#0B6E5C]/35 text-[#0B6E5C] dark:text-[#7CD7C3]'
                      : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {tabIcon(cat.id)}
                </button>
              ))}
            </div>
          )}

          {/* Emoji Grid */}
          <div className="p-2 h-56 overflow-y-auto quiet-scroll">
            {visibleItems.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                No matching emojis
              </div>
            ) : (
              <div className="grid grid-cols-8 gap-0.5">
                {visibleItems.map((item) => (
                  <button
                    key={`${activeTab}-${item.char}`}
                    type="button"
                    onClick={() => handlePick(item.char)}
                    aria-label={item.label}
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-xl hover:bg-slate-100 dark:hover:bg-slate-700/70 active:scale-95 transition-transform cursor-pointer"
                  >
                    {item.char}
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
