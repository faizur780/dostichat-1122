import { useEffect, useRef, useState } from 'react';
import { Mic, Send, Trash2 } from 'lucide-react';
import { formatDuration } from '../lib/validation';

interface VoiceRecorderProps {
  onSend: (blob: Blob, durationSeconds: number) => void;
  onCancel: () => void;
  onError: (msg: string) => void;
}

export function VoiceRecorder({ onSend, onCancel, onError }: VoiceRecorderProps) {
  const [seconds, setSeconds] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startTimeRef = useRef<number>(0);
  const canceledRef = useRef(false);

  useEffect(() => {
    let active = true;
    const start = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Voice recording is not supported in this browser.');
        }
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : MediaRecorder.isTypeSupported('audio/mp4')
            ? 'audio/mp4'
            : '';

        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 24000 })
          : new MediaRecorder(stream);

        chunksRef.current = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        recorder.onstop = () => {
          streamRef.current?.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
          if (!canceledRef.current && chunksRef.current.length > 0) {
            const elapsed = Math.max(1, (Date.now() - startTimeRef.current) / 1000);
            const blob = new Blob(chunksRef.current, {
              type: recorder.mimeType || 'audio/webm',
            });
            onSend(blob, elapsed);
          }
        };

        startTimeRef.current = Date.now();
        recorderRef.current = recorder;
        recorder.start(200);
        setIsRecording(true);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Microphone permission denied. Allow mic access to send voice messages.';
        onError(msg);
        onCancel();
      }
    };

    void start();

    return () => {
      active = false;
      canceledRef.current = true;
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isRecording) return;
    const id = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTimeRef.current) / 1000);
      setSeconds(elapsed);
      if (elapsed >= 120) {
        canceledRef.current = false;
        recorderRef.current?.stop();
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [isRecording]);

  const handleCancel = () => {
    canceledRef.current = true;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    } else {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    }
    onCancel();
  };

  const handleStopAndSend = () => {
    canceledRef.current = false;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  return (
    <div className="flex-1 flex items-center gap-3 min-h-[44px] px-3 rounded-xl bg-[#F4F6F5] dark:bg-[#1E2A31] border border-red-200 dark:border-red-900/50">
      <button
        type="button"
        onClick={handleCancel}
        aria-label="Cancel voice recording"
        className="w-9 h-9 rounded-full flex items-center justify-center text-red-600 dark:text-red-400 hover:bg-red-100/70 dark:hover:bg-red-950/40 cursor-pointer shrink-0"
      >
        <Trash2 className="w-4 h-4" />
      </button>

      <div className="flex items-center gap-2 flex-1 min-w-0">
        <Mic className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 animate-pulse" />
        <span className="text-sm font-mono tabular-nums text-[#111B21] dark:text-slate-100">
          {formatDuration(seconds)}
        </span>
        <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
          {isRecording ? 'Recording voice note…' : 'Starting microphone…'}
        </span>
      </div>

      <button
        type="button"
        onClick={handleStopAndSend}
        disabled={!isRecording}
        aria-label="Send voice note"
        className="min-w-[40px] min-h-[40px] rounded-full bg-[#0B6E5C] hover:bg-[#09594A] disabled:opacity-50 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
      >
        <Send className="w-4 h-4" />
      </button>
    </div>
  );
}
