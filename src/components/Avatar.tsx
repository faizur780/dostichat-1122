import { useState } from 'react';
import { Users } from 'lucide-react';
import { getInitials } from '../lib/media';

interface AvatarProps {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  isGroup?: boolean;
  isOnline?: boolean;
  showPresence?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-7 h-7 text-[11px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
};

const DOT_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-2 h-2 border',
  sm: 'w-2.5 h-2.5 border-[1.5px]',
  md: 'w-3 h-3 border-2',
  lg: 'w-3.5 h-3.5 border-2',
  xl: 'w-4 h-4 border-2',
};

const FALLBACK_BG = [
  'bg-[#0B6E5C]/12 text-[#0B6E5C] dark:bg-[#0B6E5C]/30 dark:text-[#7CD7C3]',
  'bg-[#334E68]/12 text-[#334E68] dark:bg-[#334E68]/40 dark:text-[#BCCCDC]',
  'bg-[#5F4B8B]/12 text-[#5F4B8B] dark:bg-[#5F4B8B]/35 dark:text-[#D1C4E9]',
  'bg-[#8A5A44]/12 text-[#8A5A44] dark:bg-[#8A5A44]/35 dark:text-[#E6CCB2]',
  'bg-[#2C6E49]/12 text-[#2C6E49] dark:bg-[#2C6E49]/35 dark:text-[#B7E4C7]',
];

function colorForName(name: string): string {
  let sum = 0;
  for (let i = 0; i < name.length; i++) sum += name.charCodeAt(i);
  return FALLBACK_BG[sum % FALLBACK_BG.length];
}

export function Avatar({
  src,
  name,
  size = 'md',
  isGroup = false,
  isOnline = false,
  showPresence = false,
}: AvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const validSrc = src && !imgFailed ? src : '';

  return (
    <div className="relative shrink-0 select-none">
      {validSrc ? (
        <img
          src={validSrc}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`${SIZE_CLASSES[size]} rounded-full object-cover bg-slate-200 dark:bg-slate-800`}
        />
      ) : (
        <div
          aria-label={name}
          className={`${SIZE_CLASSES[size]} ${
            isGroup
              ? 'bg-[#0B6E5C] text-white'
              : colorForName(name || 'U')
          } rounded-full flex items-center justify-center font-semibold tracking-tight`}
        >
          {isGroup ? <Users className="w-[46%] h-[46%]" /> : getInitials(name)}
        </div>
      )}

      {showPresence && isOnline && !isGroup && (
        <span
          aria-label="Online"
          className={`${DOT_CLASSES[size]} absolute bottom-0 right-0 rounded-full bg-[#16A34A] border-white dark:border-[#111B21]`}
        />
      )}
    </div>
  );
}
