import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { formatDuration } from '../lib/validation';

interface AudioBubbleProps {
  src: string;
  duration: number;
  isOwn: boolean;
}

export function AudioBubble({ src, duration, isOwn }: AudioBubbleProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [total, setTotal] = useState(duration || 0);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    const onTime = () => setCurrent(el.currentTime);
    const onMeta = () => {
      if (Number.isFinite(el.duration) && el.duration > 0) setTotal(el.duration);
    };
    const onEnd = () => {
      setPlaying(false);
      setCurrent(0);
    };
    el.addEventListener('timeupdate', onTime);
    el.addEventListener('loadedmetadata', onMeta);
    el.addEventListener('ended', onEnd);
    return () => {
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('loadedmetadata', onMeta);
      el.removeEventListener('ended', onEnd);
    };
  }, []);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      try {
        await el.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    if (audioRef.current) {
      audioRef.current.currentTime = val;
      setCurrent(val);
    }
  };

  const maxDur = Math.max(total || duration || 1, 1);

  return (
    <div className="flex items-center gap-3 min-w-[210px] sm:min-w-[240px] py-1">
      <audio ref={audioRef} src={src} preload="metadata" />
      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? 'Pause voice note' : 'Play voice note'}
        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
          isOwn
            ? 'bg-[#0B6E5C] text-white hover:bg-[#09594A]'
            : 'bg-[#0B6E5C]/15 text-[#0B6E5C] dark:bg-[#0B6E5C]/40 dark:text-[#7CD7C3] hover:bg-[#0B6E5C]/25'
        }`}
      >
        {playing ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
      </button>

      <div className="flex-1 min-w-0">
        <input
          type="range"
          min={0}
          max={maxDur}
          step={0.1}
          value={Math.min(current, maxDur)}
          onChange={handleSeek}
          aria-label="Seek audio"
          className="w-full h-1.5 accent-[#0B6E5C] cursor-pointer"
        />
        <div className="mt-1 flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300 font-mono tabular-nums">
          <span>{formatDuration(playing || current > 0 ? current : total)}</span>
          <span>Voice</span>
        </div>
      </div>
    </div>
  );
}
