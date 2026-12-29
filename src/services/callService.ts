import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { LIMITS, makeRandomId, sanitizeText } from '../lib/validation';
import type {
  CallSession,
  CallStatus,
  CallType,
  IceCandidateEntry,
  UserPrivate,
} from '../types/chat';

export const RTC_ICE_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

export async function createCallRoom(params: {
  conversationId: string;
  callType: CallType;
  caller: UserPrivate;
  callee: { uid: string; displayName: string; photoURL: string };
  offerSdp: string;
}): Promise<string> {
  const callId = makeRandomId('call');
  const path = `calls/${callId}`;
  try {
    await setDoc(doc(db, 'calls', callId), {
      id: callId,
      conversationId: params.conversationId,
      callType: params.callType,
      callerId: params.caller.uid,
      callerName: sanitizeText(params.caller.displayName, LIMITS.DISPLAY_NAME_MAX) || 'Caller',
      callerPhoto: (params.caller.photoURL || '').slice(0, LIMITS.PHOTO_URL_MAX),
      calleeId: params.callee.uid,
      calleeName: sanitizeText(params.callee.displayName, LIMITS.DISPLAY_NAME_MAX) || 'Friend',
      calleePhoto: (params.callee.photoURL || '').slice(0, LIMITS.PHOTO_URL_MAX),
      status: 'ringing',
      offer: params.offerSdp.slice(0, 20000),
      answer: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return callId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function answerCallRoom(callId: string, answerSdp: string): Promise<void> {
  const path = `calls/${callId}`;
  try {
    await updateDoc(doc(db, 'calls', callId), {
      answer: answerSdp.slice(0, 20000),
      status: 'answered',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCallStatus(
  callId: string,
  status: Exclude<CallStatus, 'ringing' | 'answered'>,
): Promise<void> {
  const path = `calls/${callId}`;
  try {
    await updateDoc(doc(db, 'calls', callId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal if already transitioned to a terminal state by the peer
  }
}

export async function addIceCandidateDoc(
  callId: string,
  senderId: string,
  role: 'caller' | 'callee',
  candidate: RTCIceCandidateInit,
): Promise<void> {
  if (!candidate.candidate) return;
  const candidateId = makeRandomId('ice');
  const path = `calls/${callId}/candidates/${candidateId}`;
  try {
    await setDoc(doc(db, 'calls', callId, 'candidates', candidateId), {
      id: candidateId,
      senderId,
      role,
      candidateStr: candidate.candidate.slice(0, 1000),
      sdpMid: (candidate.sdpMid || '').slice(0, 64),
      sdpMLineIndex:
        typeof candidate.sdpMLineIndex === 'number' &&
        candidate.sdpMLineIndex >= 0 &&
        candidate.sdpMLineIndex <= 10
          ? candidate.sdpMLineIndex
          : 0,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Ignore ICE candidate write failures after call ends
  }
}

export function subscribeIncomingCalls(
  userId: string,
  onIncoming: (call: CallSession | null) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'calls'),
    where('calleeId', '==', userId),
    where('status', '==', 'ringing'),
    limit(3),
  );
  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now();
      const fresh = snap.docs
        .map((d) => d.data() as CallSession)
        .find((c) => {
          const ts = c.createdAt?.toMillis();
          return !ts || now - ts < 65_000;
        });
      onIncoming(fresh || null);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'calls');
    },
  );
}

export function subscribeCallRoom(
  callId: string,
  onUpdate: (call: CallSession | null) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, 'calls', callId),
    (snap) => {
      onUpdate(snap.exists() ? (snap.data() as CallSession) : null);
    },
    () => {
      onUpdate(null);
    },
  );
}

export function subscribeRemoteCandidates(
  callId: string,
  remoteRole: 'caller' | 'callee',
  onCandidate: (entry: IceCandidateEntry) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'calls', callId, 'candidates'),
    where('role', '==', remoteRole),
    limit(60),
  );
  return onSnapshot(
    q,
    (snap) => {
      for (const change of snap.docChanges()) {
        if (change.type === 'added') {
          onCandidate(change.doc.data() as IceCandidateEntry);
        }
      }
    },
    () => {
      // Non-fatal during teardown
    },
  );
}

export function subscribeCallHistory(
  userId: string,
  onUpdate: (calls: CallSession[]) => void,
): Unsubscribe {
  const outgoingMap = new Map<string, CallSession>();
  const incomingMap = new Map<string, CallSession>();

  const emitMerged = () => {
    const merged = new Map<string, CallSession>();
    for (const [id, c] of outgoingMap) merged.set(id, c);
    for (const [id, c] of incomingMap) merged.set(id, c);
    const list = Array.from(merged.values()).sort((a, b) => {
      const ta = a.createdAt?.toMillis() ?? 0;
      const tb = b.createdAt?.toMillis() ?? 0;
      return tb - ta;
    });
    onUpdate(list);
  };

  const outgoingQuery = query(
    collection(db, 'calls'),
    where('callerId', '==', userId),
    limit(30),
  );
  const incomingQuery = query(
    collection(db, 'calls'),
    where('calleeId', '==', userId),
    limit(30),
  );

  const unsubOut = onSnapshot(
    outgoingQuery,
    (snap) => {
      outgoingMap.clear();
      for (const d of snap.docs) {
        outgoingMap.set(d.id, d.data() as CallSession);
      }
      emitMerged();
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'calls');
    },
  );

  const unsubIn = onSnapshot(
    incomingQuery,
    (snap) => {
      incomingMap.clear();
      for (const d of snap.docs) {
        incomingMap.set(d.id, d.data() as CallSession);
      }
      emitMerged();
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'calls');
    },
  );

  return () => {
    unsubOut();
    unsubIn();
  };
}

