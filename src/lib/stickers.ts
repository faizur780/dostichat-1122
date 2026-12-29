export interface StickerItem {
  id: string;
  emoji: string;
  label: string;
  bg: string;
  fg: string;
}

export interface GifItem {
  id: string;
  emoji: string;
  label: string;
  gradient: string;
  anim: 'bounce' | 'pulse' | 'shake' | 'float' | 'pop';
}

export const STICKERS: StickerItem[] = [
  { id: 'stk_salam', emoji: '🤲', label: 'Assalam-o-Alaikum', bg: '#E6F2EF', fg: '#0B6E5C' },
  { id: 'stk_shukriya', emoji: '🙏', label: 'Shukriya!', bg: '#FEF3C7', fg: '#92400E' },
  { id: 'stk_mashallah', emoji: '✨', label: 'Mashallah!', bg: '#EDE9FE', fg: '#5B21B6' },
  { id: 'stk_love', emoji: '❤️', label: 'Bohat Pyar', bg: '#FFE4E6', fg: '#9F1239' },
  { id: 'stk_chai', emoji: '☕', label: 'Chai Peete Hain?', bg: '#FFEDD5', fg: '#9A3412' },
  { id: 'stk_haha', emoji: '😂', label: 'Hahaha!', bg: '#FEF9C3', fg: '#854D0E' },
  { id: 'stk_ok', emoji: '🫡', label: 'Ok Boss!', bg: '#DBEAFE', fg: '#1E40AF' },
  { id: 'stk_mubarak', emoji: '🎉', label: 'Mubarak Ho!', bg: '#FCE7F3', fg: '#9D174D' },
  { id: 'stk_omw', emoji: '🚀', label: 'Bas Aa Raha Hoon', bg: '#DCFCE7', fg: '#166534' },
  { id: 'stk_gn', emoji: '🌙', label: 'Good Night', bg: '#1E293B', fg: '#F8FAFC' },
  { id: 'stk_miss', emoji: '🥺', label: 'Miss You Yar', bg: '#F3E8FF', fg: '#6B21A8' },
  { id: 'stk_busy', emoji: '⏳', label: 'Abhi Busy Hoon', bg: '#F1F5F9', fg: '#334155' },
];

export const GIFS: GifItem[] = [
  { id: 'gif_laugh', emoji: '🤣', label: 'LOL HAHA', gradient: 'from-amber-400 via-orange-500 to-rose-500', anim: 'shake' },
  { id: 'gif_clap', emoji: '👏', label: 'SHABASH!', gradient: 'from-emerald-500 via-teal-500 to-cyan-600', anim: 'bounce' },
  { id: 'gif_love', emoji: '💖', label: 'LOVE YOU', gradient: 'from-pink-500 via-rose-500 to-red-500', anim: 'pulse' },
  { id: 'gif_fire', emoji: '🔥', label: 'ZABARDAST', gradient: 'from-orange-500 via-red-500 to-amber-500', anim: 'pop' },
  { id: 'gif_party', emoji: '🥳', label: 'PARTY TIME', gradient: 'from-violet-500 via-purple-600 to-fuchsia-500', anim: 'bounce' },
  { id: 'gif_thumbs', emoji: '👍', label: 'PERFECT!', gradient: 'from-sky-500 via-blue-600 to-indigo-600', anim: 'pop' },
  { id: 'gif_think', emoji: '🤔', label: 'SOCHNE DO', gradient: 'from-slate-600 via-slate-700 to-zinc-800', anim: 'float' },
  { id: 'gif_wave', emoji: '👋', label: 'HEY DOST!', gradient: 'from-teal-500 via-emerald-600 to-green-600', anim: 'shake' },
  { id: 'gif_wow', emoji: '🤩', label: 'WOW!!', gradient: 'from-yellow-400 via-amber-500 to-orange-500', anim: 'pulse' },
  { id: 'gif_dua', emoji: '🤲', label: 'AMEEN', gradient: 'from-[#0B6E5C] via-emerald-600 to-teal-700', anim: 'float' },
  { id: 'gif_cricket', emoji: '🏏', label: 'SIXER!', gradient: 'from-green-500 via-emerald-600 to-teal-600', anim: 'bounce' },
  { id: 'gif_bye', emoji: '✌️', label: 'ALLAH HAFIZ', gradient: 'from-indigo-500 via-blue-600 to-cyan-600', anim: 'float' },
];

export function findStickerById(id: string): StickerItem | undefined {
  return STICKERS.find((s) => s.id === id);
}

export function findGifById(id: string): GifItem | undefined {
  return GIFS.find((g) => g.id === id);
}
