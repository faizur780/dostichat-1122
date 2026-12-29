import { useState } from 'react';

export const DOOSTCHAT_FRIENDS_GROUP =
  '/src/assets/images/doostchat_logo_friends_1798474735716.jpg';

export const DOOSTCHAT_FRIEND_PORTRAITS = [
  {
    src: '/src/assets/images/friend_avatar_1_1798474735555.jpg',
    alt: 'Smiling friend',
  },
  {
    src: '/src/assets/images/friend_avatar_2_1798474735993.jpg',
    alt: 'Smiling friend',
  },
  {
    src: '/src/assets/images/friend_avatar_3_1798474736189.jpg',
    alt: 'Smiling friend',
  },
  {
    src: '/src/assets/images/friend_avatar_4_1798474737417.jpg',
    alt: 'Smiling friend',
  },
];

interface DoostChatLogoProps {
  variant?: 'rail' | 'inline' | 'showcase';
  className?: string;
}

export function DoostChatLogo({ variant = 'rail', className = '' }: DoostChatLogoProps) {
  const [failed, setFailed] = useState(false);

  if (variant === 'showcase') {
    return (
      <div className={`flex flex-col items-center ${className}`}>
        {/* Main rounded DC friends photo collage */}
        <div className="relative w-32 h-32 sm:w-36 sm:h-36 rounded-3xl overflow-hidden border-[3px] border-white dark:border-[#1E2A31] shadow-lg bg-[#0B6E5C]">
          {!failed ? (
            <img
              src={DOOSTCHAT_FRIENDS_GROUP}
              alt="DostiChat friends collage"
              referrerPolicy="no-referrer"
              onError={() => setFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-white text-3xl font-bold">
              DC
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
          <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-lg bg-[#0B6E5C]/95 text-white text-[11px] font-bold tracking-tight border border-white/40">
            DC
          </span>
        </div>

        {/* Overlapping row of friend portraits */}
        <div className="-mt-4 relative z-10 flex items-center justify-center -space-x-2.5">
          {DOOSTCHAT_FRIEND_PORTRAITS.map((friend) => (
            <img
              key={friend.src}
              src={friend.src}
              alt={friend.alt}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full object-cover border-2 border-white dark:border-[#0D1418] bg-[#0B6E5C]/20 shadow-xs"
            />
          ))}
        </div>
      </div>
    );
  }

  if (variant === 'inline') {
    return (
      <div
        className={`relative w-8 h-8 rounded-xl overflow-hidden shrink-0 border border-[#0B6E5C]/30 bg-[#0B6E5C] ${className}`}
      >
        {!failed ? (
          <img
            src={DOOSTCHAT_FRIENDS_GROUP}
            alt="DostiChat"
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-white text-xs font-bold">
            DC
          </div>
        )}
        <span className="absolute bottom-0 right-0 px-0.5 rounded-tl bg-[#0B6E5C]/95 text-white text-[7px] font-bold leading-tight">
          DC
        </span>
      </div>
    );
  }

  // Default: Desktop navigation rail logo (44x44)
  return (
    <div
      title="DostiChat"
      className={`relative w-11 h-11 rounded-2xl overflow-hidden shrink-0 border-2 border-[#0B6E5C]/25 dark:border-[#7CD7C3]/30 bg-[#0B6E5C] shadow-xs select-none ${className}`}
    >
      {!failed ? (
        <img
          src={DOOSTCHAT_FRIENDS_GROUP}
          alt="DostiChat DC Logo with friends"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-white text-sm font-bold">
          DC
        </div>
      )}
      <span className="absolute bottom-0 right-0 px-1 py-0.2 rounded-tl-md bg-[#0B6E5C]/95 text-white text-[8px] font-bold tracking-tight leading-snug">
        DC
      </span>
    </div>
  );
}
