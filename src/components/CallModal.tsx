import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  SwitchCamera,
  Video,
} from 'lucide-react';
import { formatDuration } from '../lib/validation';
import {
  addIceCandidateDoc,
  answerCallRoom,
  createCallRoom,
  RTC_ICE_CONFIG,
  subscribeCallRoom,
  subscribeRemoteCandidates,
  updateCallStatus,
} from '../services/callService';
import type { CallSession, CallType, UserPrivate } from '../types/chat';
import { Avatar } from './Avatar';

export interface ActiveCallLaunch {
  mode: 'outgoing' | 'incoming';
  callType: CallType;
  conversationId: string;
  peer: { uid: string; displayName: string; photoURL: string };
  incomingSession?: CallSession;
}

interface CallModalProps {
  me: UserPrivate;
  launch: ActiveCallLaunch;
  onClose: () => void;
}

export function CallModal({ me, launch, onClose }: CallModalProps) {
  const isOutgoing = launch.mode === 'outgoing';
  const [callType] = useState<CallType>(launch.incomingSession?.callType || launch.callType);
  const [phase, setPhase] = useState<
    'ringing_in' | 'calling' | 'connecting' | 'connected' | 'ended'
  >(isOutgoing ? 'calling' : 'ringing_in');
  const [statusNote, setStatusNote] = useState(
    isOutgoing
      ? 'Calling…'
      : callType === 'video'
        ? 'Incoming video call'
        : 'Incoming voice call',
  );
  const [error, setError] = useState('');
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [elapsed, setElapsed] = useState(0);

  const callIdRef = useRef<string | null>(launch.incomingSession?.id || null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const addedIceIdsRef = useRef<Set<string>>(new Set());
  const remoteDescSetRef = useRef(false);
  const closedRef = useRef(false);
  const unsubsRef = useRef<Array<() => void>>([]);
  const connectedAtRef = useRef<number | null>(null);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const cleanupMediaAndPeer = () => {
    unsubsRef.current.forEach((u) => {
      try {
        u();
      } catch {
        // Ignore
      }
    });
    unsubsRef.current = [];

    if (pcRef.current) {
      try {
        pcRef.current.close();
      } catch {
        // Ignore
      }
      pcRef.current = null;
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    remoteStreamRef.current = null;
    remoteDescSetRef.current = false;
    pendingIceRef.current = [];
  };

  const finishAndClose = (message: string, remoteUpdate?: 'ended' | 'declined' | 'missed') => {
    if (closedRef.current) return;
    closedRef.current = true;
    const cid = callIdRef.current;
    if (cid && remoteUpdate) {
      void updateCallStatus(cid, remoteUpdate);
    }
    cleanupMediaAndPeer();
    setPhase('ended');
    setStatusNote(message);
    window.setTimeout(() => onClose(), 1100);
  };

  const flushPendingIce = async (pc: RTCPeerConnection) => {
    const queue = pendingIceRef.current.splice(0);
    for (const c of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(c));
      } catch {
        // Ignore late ICE candidates
      }
    }
  };

  const attachLocalStream = (stream: MediaStream) => {
    localStreamRef.current = stream;
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = stream;
    }
  };

  const buildPeerConnection = (role: 'caller' | 'callee', stream: MediaStream) => {
    const pc = new RTCPeerConnection(RTC_ICE_CONFIG);
    pcRef.current = pc;

    const remoteStream = new MediaStream();
    remoteStreamRef.current = remoteStream;

    stream.getTracks().forEach((track) => {
      pc.addTrack(track, stream);
    });

    pc.ontrack = (event) => {
      event.streams[0]?.getTracks().forEach((track) => {
        if (!remoteStream.getTracks().some((t) => t.id === track.id)) {
          remoteStream.addTrack(track);
        }
      });
      if (remoteVideoRef.current && callType === 'video') {
        remoteVideoRef.current.srcObject = remoteStream;
      }
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = remoteStream;
        void remoteAudioRef.current.play().catch(() => {
          // Autoplay handled by user interaction
        });
      }
    };

    pc.onicecandidate = (event) => {
      const cid = callIdRef.current;
      if (event.candidate && cid) {
        void addIceCandidateDoc(cid, me.uid, role, event.candidate.toJSON());
      }
    };

    pc.onconnectionstatechange = () => {
      const st = pc.connectionState;
      if (st === 'connected') {
        if (!connectedAtRef.current) connectedAtRef.current = Date.now();
        setPhase('connected');
        setStatusNote('Connected');
      } else if (st === 'disconnected' || st === 'failed') {
        if (!closedRef.current) {
          finishAndClose('Call disconnected', 'ended');
        }
      }
    };

    return pc;
  };

  const acquireUserMedia = async (videoMode: boolean, facingMode: 'user' | 'environment') => {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Camera and microphone are not supported in this browser.');
    }
    return navigator.mediaDevices.getUserMedia({
      audio: true,
      video: videoMode ? { facingMode } : false,
    });
  };

  // Start outgoing call automatically on mount
  useEffect(() => {
    if (!isOutgoing) return;

    let cancelled = false;
    const startOutgoing = async () => {
      try {
        const stream = await acquireUserMedia(callType === 'video', facing);
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        attachLocalStream(stream);

        const pc = buildPeerConnection('caller', stream);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        const newCallId = await createCallRoom({
          conversationId: launch.conversationId,
          callType,
          caller: me,
          callee: launch.peer,
          offerSdp: offer.sdp || '',
        });
        callIdRef.current = newCallId;
        setStatusNote('Ringing…');

        // Listen for callee answer & status updates
        const unsubRoom = subscribeCallRoom(newCallId, async (session) => {
          if (!session || closedRef.current) return;
          if (session.status === 'declined') {
            finishAndClose('Call declined');
            return;
          }
          if (session.status === 'ended') {
            finishAndClose('Call ended');
            return;
          }
          if (session.status === 'answered' && session.answer && !remoteDescSetRef.current) {
            remoteDescSetRef.current = true;
            setPhase('connecting');
            setStatusNote('Connecting…');
            try {
              await pc.setRemoteDescription({
                type: 'answer',
                sdp: session.answer,
              });
              await flushPendingIce(pc);
            } catch {
              finishAndClose('Connection failed', 'ended');
            }
          }
        });

        const unsubIce = subscribeRemoteCandidates(newCallId, 'callee', (entry) => {
          if (addedIceIdsRef.current.has(entry.id)) return;
          addedIceIdsRef.current.add(entry.id);
          const init: RTCIceCandidateInit = {
            candidate: entry.candidateStr,
            sdpMid: entry.sdpMid || null,
            sdpMLineIndex: entry.sdpMLineIndex,
          };
          if (remoteDescSetRef.current && pcRef.current) {
            void pcRef.current.addIceCandidate(new RTCIceCandidate(init)).catch(() => {});
          } else {
            pendingIceRef.current.push(init);
          }
        });

        unsubsRef.current.push(unsubRoom, unsubIce);

        // Auto-cancel unanswered call after 45s
        const missTimer = window.setTimeout(() => {
          if (!remoteDescSetRef.current && !closedRef.current) {
            finishAndClose('No answer', 'missed');
          }
        }, 45_000);
        unsubsRef.current.push(() => window.clearTimeout(missTimer));
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Please allow camera & microphone permissions to make calls.',
        );
        window.setTimeout(() => {
          if (!closedRef.current) finishAndClose('Call canceled', 'missed');
        }, 2500);
      }
    };

    void startOutgoing();

    return () => {
      cancelled = true;
      cleanupMediaAndPeer();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Watch incoming session cancellation while ringing
  useEffect(() => {
    if (isOutgoing || !launch.incomingSession?.id) return;
    const unsub = subscribeCallRoom(launch.incomingSession.id, (session) => {
      if (!session || closedRef.current) return;
      if (session.status === 'ended' || session.status === 'missed') {
        finishAndClose('Call ended');
      }
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOutgoing, launch.incomingSession?.id]);

  // Call duration timer when connected
  useEffect(() => {
    if (phase !== 'connected') return;
    const id = window.setInterval(() => {
      if (connectedAtRef.current) {
        setElapsed(Math.floor((Date.now() - connectedAtRef.current) / 1000));
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [phase]);

  // Ensure streams bind cleanly when video/audio elements mount on phase change
  useEffect(() => {
    if (localVideoRef.current && localStreamRef.current && localVideoRef.current.srcObject !== localStreamRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
    }
    if (remoteVideoRef.current && remoteStreamRef.current && remoteVideoRef.current.srcObject !== remoteStreamRef.current) {
      remoteVideoRef.current.srcObject = remoteStreamRef.current;
    }
    if (remoteAudioRef.current && remoteStreamRef.current && remoteAudioRef.current.srcObject !== remoteStreamRef.current) {
      remoteAudioRef.current.srcObject = remoteStreamRef.current;
    }
  }, [phase, callType]);

  const handleAcceptIncoming = async () => {
    const incoming = launch.incomingSession;
    if (!incoming || closedRef.current) return;
    setError('');
    setPhase('connecting');
    setStatusNote('Connecting…');
    try {
      const stream = await acquireUserMedia(incoming.callType === 'video', facing);
      attachLocalStream(stream);

      const pc = buildPeerConnection('callee', stream);
      await pc.setRemoteDescription({
        type: 'offer',
        sdp: incoming.offer,
      });
      remoteDescSetRef.current = true;

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      await answerCallRoom(incoming.id, answer.sdp || '');
      await flushPendingIce(pc);

      const unsubIce = subscribeRemoteCandidates(incoming.id, 'caller', (entry) => {
        if (addedIceIdsRef.current.has(entry.id)) return;
        addedIceIdsRef.current.add(entry.id);
        const init: RTCIceCandidateInit = {
          candidate: entry.candidateStr,
          sdpMid: entry.sdpMid || null,
          sdpMLineIndex: entry.sdpMLineIndex,
        };
        if (remoteDescSetRef.current && pcRef.current) {
          void pcRef.current.addIceCandidate(new RTCIceCandidate(init)).catch(() => {});
        } else {
          pendingIceRef.current.push(init);
        }
      });

      const unsubRoom = subscribeCallRoom(incoming.id, (session) => {
        if (!session || closedRef.current) return;
        if (session.status === 'ended') {
          finishAndClose('Call ended');
        }
      });

      unsubsRef.current.push(unsubIce, unsubRoom);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Microphone/camera access denied. Allow permission to answer.',
      );
      setPhase('ringing_in');
    }
  };

  const handleDecline = () => {
    finishAndClose('Call declined', 'declined');
  };

  const handleHangUp = () => {
    if (phase === 'calling') {
      finishAndClose('Call canceled', 'missed');
    } else {
      finishAndClose('Call ended', 'ended');
    }
  };

  const toggleMic = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !micMuted;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    setMicMuted(next);
  };

  const toggleCamera = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !camOff;
    stream.getVideoTracks().forEach((t) => {
      t.enabled = !next;
    });
    setCamOff(next);
  };

  const flipCamera = async () => {
    if (callType !== 'video' || !pcRef.current) return;
    const nextFacing = facing === 'user' ? 'environment' : 'user';
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing },
        audio: false,
      });
      const newTrack = newStream.getVideoTracks()[0];
      const sender = pcRef.current.getSenders().find((s) => s.track?.kind === 'video');
      if (sender && newTrack) {
        await sender.replaceTrack(newTrack);
      }
      const oldTracks = localStreamRef.current?.getVideoTracks() || [];
      oldTracks.forEach((t) => {
        t.stop();
        localStreamRef.current?.removeTrack(t);
      });
      localStreamRef.current?.addTrack(newTrack);
      if (localVideoRef.current && localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      setFacing(nextFacing);
    } catch {
      setError('Could not switch camera on this device.');
    }
  };

  const peerName = launch.incomingSession?.callerName || launch.peer.displayName;
  const peerPhoto = launch.incomingSession?.callerPhoto || launch.peer.photoURL;
  const showVideoLayout = callType === 'video' && (phase === 'connected' || phase === 'connecting' || phase === 'calling');

  return (
    <div className="fixed inset-0 z-[70] bg-[#061A17] text-white flex flex-col overflow-hidden">
      {/* Hidden audio element always ensures remote voice plays */}
      <audio ref={remoteAudioRef} autoPlay playsInline />

      {/* Video Call Remote Background or Voice Call Glass Backdrop */}
      {showVideoLayout ? (
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className="absolute inset-0 w-full h-full object-cover bg-[#061A17]"
        />
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-[#062922] via-[#0B1F1D] to-[#041411]"
        />
      )}

      <div
        aria-hidden="true"
        className={`absolute inset-0 ${
          showVideoLayout && phase === 'connected'
            ? 'bg-gradient-to-t from-black/75 via-transparent to-black/50'
            : 'bg-black/30 backdrop-blur-xl'
        }`}
      />

      {/* Top Bar */}
      <div className="relative z-10 px-5 pt-6 pb-3 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-lg font-semibold truncate">{peerName}</div>
          <div className="text-xs text-white/80 font-mono tabular-nums">
            {phase === 'connected' ? formatDuration(elapsed) : statusNote}
          </div>
        </div>

        {/* Local Self-View PiP for Video Calls */}
        {showVideoLayout && (
          <div className="w-24 h-32 sm:w-32 sm:h-44 rounded-2xl overflow-hidden bg-black/50 border border-white/25 shadow-2xl shrink-0">
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${facing === 'user' ? 'scale-x-[-1]' : ''} ${camOff ? 'opacity-0' : 'opacity-100'}`}
            />
            {camOff && (
              <div className="w-full h-full flex items-center justify-center bg-[#0D211D] text-white/70">
                <CameraOff className="w-6 h-6" />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Center Avatar Stage (Voice Call / Ringing / Connecting) */}
      {(!showVideoLayout || phase !== 'connected') && (
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 text-center">
          <div className="relative">
            {(phase === 'ringing_in' || phase === 'calling') && (
              <span
                aria-hidden="true"
                className="absolute -inset-4 rounded-full border-2 border-[#7CE0CB]/45 animate-ping"
              />
            )}
            <div className="rounded-full p-1 bg-white/15 backdrop-blur-md border border-white/25 shadow-2xl">
              <Avatar src={peerPhoto} name={peerName} size="xl" />
            </div>
          </div>

          <h2 className="mt-6 text-2xl sm:text-3xl font-semibold tracking-tight">{peerName}</h2>
          <p className="mt-2 text-sm text-white/80 font-mono tabular-nums">
            {phase === 'connected' ? formatDuration(elapsed) : statusNote}
          </p>

          {error && (
            <div className="mt-5 max-w-sm rounded-2xl bg-red-500/22 border border-red-300/35 px-4 py-2.5 text-xs text-red-100">
              {error}
            </div>
          )}
        </div>
      )}

      {showVideoLayout && phase === 'connected' && <div className="flex-1" />}

      {/* Bottom Floating Control Dock */}
      <div className="relative z-10 px-6 pb-9 pt-4 flex items-center justify-center">
        {phase === 'ringing_in' ? (
          <div className="flex items-center gap-8 px-8 py-4 rounded-full bg-white/12 backdrop-blur-2xl border border-white/20">
            <button
              type="button"
              onClick={handleDecline}
              aria-label="Decline call"
              className="w-15 h-15 rounded-full bg-red-600 hover:bg-red-500 text-white flex items-center justify-center shadow-xl active:scale-95 transition-transform cursor-pointer"
            >
              <PhoneOff className="w-6 h-6" />
            </button>

            <button
              type="button"
              onClick={handleAcceptIncoming}
              aria-label="Accept call"
              className="w-15 h-15 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white flex items-center justify-center shadow-xl active:scale-95 transition-transform cursor-pointer"
            >
              {callType === 'video' ? <Video className="w-6 h-6" /> : <Phone className="w-6 h-6" />}
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-4 sm:gap-5 px-6 py-3.5 rounded-full bg-white/12 backdrop-blur-2xl border border-white/20 shadow-2xl">
            <button
              type="button"
              onClick={toggleMic}
              aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
              className={`w-12 h-12 sm:w-13 sm:h-13 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                micMuted
                  ? 'bg-white text-[#111B21]'
                  : 'bg-white/15 hover:bg-white/25 text-white'
              }`}
            >
              {micMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            {callType === 'video' && (
              <>
                <button
                  type="button"
                  onClick={toggleCamera}
                  aria-label={camOff ? 'Turn camera on' : 'Turn camera off'}
                  className={`w-12 h-12 sm:w-13 sm:h-13 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    camOff
                      ? 'bg-white text-[#111B21]'
                      : 'bg-white/15 hover:bg-white/25 text-white'
                  }`}
                >
                  {camOff ? <CameraOff className="w-5 h-5" /> : <Camera className="w-5 h-5" />}
                </button>

                <button
                  type="button"
                  onClick={() => void flipCamera()}
                  aria-label="Switch camera"
                  className="w-12 h-12 sm:w-13 sm:h-13 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <SwitchCamera className="w-5 h-5" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleHangUp}
              aria-label="End call"
              className="w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-red-600 hover:bg-red-500 text-white flex items-center justify-center shadow-lg active:scale-95 transition-transform cursor-pointer"
            >
              <PhoneOff className="w-5 h-5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
