import type { Timestamp } from 'firebase/firestore';

export type MessageType = 'text' | 'image' | 'video' | 'voice' | 'document' | 'system';
export type ConversationType = 'direct' | 'group';
export type MemberRole = 'admin' | 'member';

export interface UserPrivate {
  uid: string;
  email: string;
  phoneNumber: string;
  phoneNormalized: string;
  displayName: string;
  username: string;
  bio: string;
  photoURL: string;
  phoneVerified: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface PublicProfile {
  uid: string;
  displayName: string;
  username: string;
  bio: string;
  photoURL: string;
  isOnline: boolean;
  lastSeen: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface PhoneLookupResult {
  uid: string;
  displayName: string;
  username: string;
  photoURL: string;
  bio: string;
  isOnline: boolean;
  lastSeen: Timestamp | null;
  phoneDisplay: string;
}

export interface Contact {
  contactUid: string;
  displayName: string;
  username: string;
  phoneDisplay: string;
  bio: string;
  photoURL: string;
  addedAt: Timestamp | null;
}

export interface InboxItem {
  conversationId: string;
  type: ConversationType;
  title: string;
  subtitle: string;
  avatarUrl: string;
  peerUid: string;
  lastMessageText: string;
  lastMessageType: MessageType;
  lastMessageSenderId: string;
  lastMessageAt: Timestamp | null;
  unreadCount: number;
  role: MemberRole;
  updatedAt: Timestamp | null;
}

export interface Conversation {
  id: string;
  type: ConversationType;
  name: string;
  description: string;
  avatarUrl: string;
  createdBy: string;
  lastMessageText: string;
  lastMessageType: MessageType;
  lastMessageSenderId: string;
  lastMessageAt: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ConversationMember {
  uid: string;
  role: MemberRole;
  displayName: string;
  photoURL: string;
  joinedAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderPhoto: string;
  type: MessageType;
  text: string;
  mediaUrl: string;
  mediaName: string;
  mediaDuration: number;
  deleted: boolean;
  editedAt: Timestamp | null;
  createdAt: Timestamp | null;
}

export type CallType = 'audio' | 'video';
export type CallStatus = 'ringing' | 'answered' | 'declined' | 'ended' | 'missed';

export interface CallSession {
  id: string;
  conversationId: string;
  callType: CallType;
  callerId: string;
  callerName: string;
  callerPhoto: string;
  calleeId: string;
  calleeName: string;
  calleePhoto: string;
  status: CallStatus;
  offer: string;
  answer: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface IceCandidateEntry {
  id: string;
  senderId: string;
  role: 'caller' | 'callee';
  candidateStr: string;
  sdpMid: string;
  sdpMLineIndex: number;
  createdAt: Timestamp | null;
}
