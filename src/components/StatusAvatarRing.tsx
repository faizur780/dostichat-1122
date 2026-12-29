import { Avatar } from './Avatar';

interface StatusAvatarRingProps {
  src: string;
  name: string;
  count: number;
  viewed?: boolean;
  size?: number;
}

/**
 * WhatsApp-style segmented circular ring indicating active status updates.
 */
export function StatusAvatarRing({
  src,
  name,
  count,
  viewed = false,
  size = 50,
}: StatusAvatarRingProps) {
  const strokeWidth = 2.6;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const segments = Math.max(1, Math.min(count, 12));
  const gap = segments > 1 ? 5 : 0;
  const segLen = Math.max(2, (circumference - gap * segments) / segments);
  const strokeColor = viewed ? '#94A3B8' : '#10B981';

  return (
    <div
      className="relative shrink-0 flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      {count > 0 && (
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="absolute inset-0 -rotate-90 pointer-events-none"
          aria-hidden="true"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={`${segLen} ${circumference - segLen}`}
            strokeDashoffset={0}
          />
          {segments > 1 &&
            Array.from({ length: segments - 1 }).map((_, idx) => (
              <circle
                key={idx}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={strokeColor}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeDasharray={`${segLen} ${circumference - segLen}`}
                strokeDashoffset={-((segLen + gap) * (idx + 1))}
              />
            ))}
        </svg>
      )}
      <Avatar src={src} name={name} size="md" />
    </div>
  );
}
