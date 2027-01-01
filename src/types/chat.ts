import type { Timestamp } from 'firebase/firestore';

export type MessageType =
  | 'text'
  | 'image'
  | 'video'
  | 'voice'
  | 'audio'
  | 'document'
  | 'sticker'
  | 'gif'
  | 'poll'
  | 'event'
  | 'system';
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
  lastReadAt?: Timestamp | null;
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

export type AiRole = 'user' | 'assistant';
export type AiAttachmentKind = '' | 'image' | 'document';

export interface AiChatMessage {
  id: string;
  role: AiRole;
  text: string;
  attachmentName: string;
  attachmentType: AiAttachmentKind;
  createdAt: Timestamp | null;
}

export interface AiAttachmentPayload {
  mimeType: string;
  data: string;
  name: string;
  kind: 'image' | 'document';
}

export type StatusType = 'text' | 'image' | 'video';

export interface StatusUpdate {
  id: string;
  authorId: string;
  authorName: string;
  authorPhoto: string;
  type: StatusType;
  text: string;
  mediaUrl: string;
  bgColor: string;
  createdAt: Timestamp | null;
  expiresAt: Timestamp | null;
}

export interface StatusView {
  viewerUid: string;
  viewerName: string;
  viewerPhoto: string;
  viewedAt: Timestamp | null;
}

export interface StatusGroup {
  authorId: string;
  authorName: string;
  authorPhoto: string;
  items: StatusUpdate[];
  latestAt: number;
  hasUnviewed: boolean;
}

export interface PollPayload {
  question: string;
  options: string[];
}

export interface EventPayload {
  title: string;
  date: string;
  time: string;
  location: string;
  description: string;
}

export type MessageResponseKind = 'poll_vote' | 'event_rsvp';

export interface MessageResponse {
  uid: string;
  name: string;
  photoURL: string;
  kind: MessageResponseKind;
  choice: string;
  updatedAt: Timestamp | null;
}

export interface QuickReply {
  id: string;
  shortcut: string;
  text: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ToolSettings {
  greetingEnabled: boolean;
  greetingText: string;
  awayEnabled: boolean;
  awayText: string;
  updatedAt: Timestamp | null;
}
