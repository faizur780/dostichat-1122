import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  formatPhoneDisplay,
  isValidPhoneKey,
  LIMITS,
  makeDirectConversationId,
  makeRandomId,
  messagePreviewLabel,
  normalizePhoneKey,
  sanitizeText,
  sanitizeUsername,
} from '../lib/validation';
import type {
  Contact,
  ConversationMember,
  MessageResponse,
  MessageResponseKind,
  MessageType,
  PhoneLookupResult,
  PublicProfile,
  UserPrivate,
} from '../types/chat';

export const DEFAULT_GROUP_AVATAR =
  '/src/assets/images/default_group_avatar_1798473500452.jpg';

export async function fetchUserPrivate(uid: string): Promise<UserPrivate | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserPrivate) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchPublicProfile(uid: string): Promise<PublicProfile | null> {
  const path = `publicProfiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'publicProfiles', uid));
    return snap.exists() ? (snap.data() as PublicProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface SaveProfileInput {
  uid: string;
  email: string;
  displayName: string;
  username: string;
  bio: string;
  photoURL: string;
  phoneNumber: string;
  phoneVerified: boolean;
  existingProfile: UserPrivate | null;
}

export async function saveUserProfile(input: SaveProfileInput): Promise<void> {
  const displayName = sanitizeText(input.displayName, LIMITS.DISPLAY_NAME_MAX) || 'User';
  const username = sanitizeUsername(input.username);
  const bio = sanitizeText(input.bio, LIMITS.BIO_MAX);
  const photoURL = input.photoURL.slice(0, LIMITS.PHOTO_URL_MAX);
  const phoneNormalized = normalizePhoneKey(input.phoneNumber);
  const phoneDisplay = phoneNormalized ? formatPhoneDisplay(input.phoneNumber) : '';
  const email = sanitizeText(input.email, 254);

  if (phoneNormalized && !isValidPhoneKey(phoneNormalized)) {
    throw new Error('Mobile number must have 7 to 15 digits (include country code).');
  }

  // Ensure another account hasn't already claimed this mobile number
  if (phoneNormalized && phoneNormalized !== input.existingProfile?.phoneNormalized) {
    const existingPhoneSnap = await getDoc(doc(db, 'phoneDirectory', phoneNormalized));
    if (existingPhoneSnap.exists() && existingPhoneSnap.data()?.uid !== input.uid) {
      throw new Error('This mobile number is already registered with another account.');
    }
  }

  const batch = writeBatch(db);
  const userRef = doc(db, 'users', input.uid);
  const publicRef = doc(db, 'publicProfiles', input.uid);

  try {
    if (!input.existingProfile) {
      batch.set(userRef, {
        uid: input.uid,
        email,
        phoneNumber: phoneDisplay,
        phoneNormalized,
        displayName,
        username,
        bio,
        photoURL,
        phoneVerified: input.phoneVerified,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(userRef, {
        phoneNumber: phoneDisplay,
        phoneNormalized,
        displayName,
        username,
        bio,
        photoURL,
        phoneVerified: input.phoneVerified,
        updatedAt: serverTimestamp(),
      });
    }

    const existingPublic = await getDoc(publicRef);
    if (!existingPublic.exists()) {
      batch.set(publicRef, {
        uid: input.uid,
        displayName,
        username,
        bio,
        photoURL,
        isOnline: true,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(publicRef, {
        displayName,
        username,
        bio,
        photoURL,
        isOnline: true,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Remove old phone directory entry if number changed
    const oldKey = input.existingProfile?.phoneNormalized;
    if (oldKey && oldKey !== phoneNormalized) {
      batch.delete(doc(db, 'phoneDirectory', oldKey));
    }

    if (phoneNormalized) {
      const phoneRef = doc(db, 'phoneDirectory', phoneNormalized);
      if (oldKey === phoneNormalized) {
        batch.update(phoneRef, {
          displayName,
          username,
          photoURL,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(phoneRef, {
          uid: input.uid,
          displayName,
          username,
          photoURL,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${input.uid}`);
  }
}

export async function updateOnlinePresence(uid: string, isOnline: boolean): Promise<void> {
  try {
    const publicRef = doc(db, 'publicProfiles', uid);
    await updateDoc(publicRef, {
      isOnline,
      lastSeen: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal if profile doc is not yet created
  }
}

export async function searchUserByPhone(rawPhone: string): Promise<PhoneLookupResult | null> {
  const key = normalizePhoneKey(rawPhone);
  if (!isValidPhoneKey(key)) {
    throw new Error('Enter a valid mobile number with country code (7–15 digits).');
  }
  const path = `phoneDirectory/${key}`;
  try {
    const snap = await getDoc(doc(db, 'phoneDirectory', key));
    if (!snap.exists()) return null;
    const entry = snap.data() as {
      uid: string;
      displayName: string;
      username: string;
      photoURL: string;
    };
    const publicProfile = await fetchPublicProfile(entry.uid);
    return {
      uid: entry.uid,
      displayName: publicProfile?.displayName || entry.displayName,
      username: publicProfile?.username || entry.username,
      photoURL: publicProfile?.photoURL || entry.photoURL,
      bio: publicProfile?.bio || '',
      isOnline: Boolean(publicProfile?.isOnline),
      lastSeen: publicProfile?.lastSeen || null,
      phoneDisplay: formatPhoneDisplay(rawPhone),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function addContact(ownerUid: string, person: PhoneLookupResult): Promise<void> {
  const path = `users/${ownerUid}/contacts/${person.uid}`;
  try {
    await setDoc(doc(db, 'users', ownerUid, 'contacts', person.uid), {
      contactUid: person.uid,
      displayName: sanitizeText(person.displayName, LIMITS.DISPLAY_NAME_MAX) || 'Friend',
      username: sanitizeUsername(person.username),
      phoneDisplay: sanitizeText(person.phoneDisplay, LIMITS.PHONE_DISPLAY_MAX),
      bio: sanitizeText(person.bio, LIMITS.BIO_MAX),
      photoURL: (person.photoURL || '').slice(0, LIMITS.PHOTO_URL_MAX),
      addedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeContact(ownerUid: string, contactUid: string): Promise<void> {
  const path = `users/${ownerUid}/contacts/${contactUid}`;
  try {
    await deleteDoc(doc(db, 'users', ownerUid, 'contacts', contactUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function startOrOpenDirectChat(
  me: UserPrivate,
  friend: {
    uid: string;
    displayName: string;
    photoURL: string;
    username?: string;
    bio?: string;
  },
): Promise<string> {
  const dmId = makeDirectConversationId(me.uid, friend.uid);
  const myInboxRef = doc(db, 'users', me.uid, 'inbox', dmId);

  try {
    const existingInbox = await getDoc(myInboxRef);
    if (existingInbox.exists()) {
      return dmId;
    }

    const batch = writeBatch(db);
    batch.set(doc(db, 'conversations', dmId), {
      id: dmId,
      type: 'direct',
      name: '',
      description: '',
      avatarUrl: '',
      createdBy: me.uid,
      lastMessageText: '',
      lastMessageType: 'text',
      lastMessageSenderId: '',
      lastMessageAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'conversations', dmId, 'members', me.uid), {
      uid: me.uid,
      role: 'admin',
      displayName: sanitizeText(me.displayName, LIMITS.DISPLAY_NAME_MAX) || 'User',
      photoURL: (me.photoURL || '').slice(0, LIMITS.PHOTO_URL_MAX),
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'conversations', dmId, 'members', friend.uid), {
      uid: friend.uid,
      role: 'member',
      displayName: sanitizeText(friend.displayName, LIMITS.DISPLAY_NAME_MAX) || 'Friend',
      photoURL: (friend.photoURL || '').slice(0, LIMITS.PHOTO_URL_MAX),
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(myInboxRef, {
      conversationId: dmId,
      type: 'direct',
      title: sanitizeText(friend.displayName, LIMITS.CONVERSATION_NAME_MAX) || 'Friend',
      subtitle: sanitizeText(
        friend.username ? `@${friend.username}` : friend.bio || '',
        LIMITS.CONVERSATION_NAME_MAX,
      ),
      avatarUrl: (friend.photoURL || '').slice(0, LIMITS.PHOTO_URL_MAX),
      peerUid: friend.uid,
      lastMessageText: '',
      lastMessageType: 'text',
      lastMessageSenderId: '',
      lastMessageAt: serverTimestamp(),
      unreadCount: 0,
      role: 'admin',
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', friend.uid, 'inbox', dmId), {
      conversationId: dmId,
      type: 'direct',
      title: sanitizeText(me.displayName, LIMITS.CONVERSATION_NAME_MAX) || 'User',
      subtitle: sanitizeText(
        me.username ? `@${me.username}` : me.bio || '',
        LIMITS.CONVERSATION_NAME_MAX,
      ),
      avatarUrl: (me.photoURL || '').slice(0, LIMITS.PHOTO_URL_MAX),
      peerUid: me.uid,
      lastMessageText: '',
      lastMessageType: 'text',
      lastMessageSenderId: '',
      lastMessageAt: serverTimestamp(),
      unreadCount: 0,
      role: 'member',
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return dmId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${dmId}`);
  }
}

export async function createGroupConversation(
  creator: UserPrivate,
  groupName: string,
  description: string,
  avatarUrl: string,
  members: Contact[],
): Promise<string> {
  const cleanName = sanitizeText(groupName, LIMITS.CONVERSATION_NAME_MAX);
  if (!cleanName) throw new Error('Group name is required.');
  const cleanDesc = sanitizeText(description, LIMITS.CONVERSATION_DESC_MAX);
  const cleanAvatar = (avatarUrl || DEFAULT_GROUP_AVATAR).slice(0, LIMITS.PHOTO_URL_MAX);
  const grpId = makeRandomId('grp');

  const uniqueMembers = members.filter((m) => m.contactUid !== creator.uid).slice(0, 48);
  const totalLabel = `${uniqueMembers.length + 1} members`;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'conversations', grpId), {
      id: grpId,
      type: 'group',
      name: cleanName,
      description: cleanDesc,
      avatarUrl: cleanAvatar,
      createdBy: creator.uid,
      lastMessageText: `${creator.displayName} created this group`,
      lastMessageType: 'system',
      lastMessageSenderId: creator.uid,
      lastMessageAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'conversations', grpId, 'members', creator.uid), {
      uid: creator.uid,
      role: 'admin',
      displayName: sanitizeText(creator.displayName, LIMITS.DISPLAY_NAME_MAX) || 'Admin',
      photoURL: (creator.photoURL || '').slice(0, LIMITS.PHOTO_URL_MAX),
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', creator.uid, 'inbox', grpId), {
      conversationId: grpId,
      type: 'group',
      title: cleanName,
      subtitle: totalLabel,
      avatarUrl: cleanAvatar,
      peerUid: '',
      lastMessageText: 'Group created',
      lastMessageType: 'system',
      lastMessageSenderId: creator.uid,
      lastMessageAt: serverTimestamp(),
      unreadCount: 0,
      role: 'admin',
      updatedAt: serverTimestamp(),
    });

    for (const member of uniqueMembers) {
      batch.set(doc(db, 'conversations', grpId, 'members', member.contactUid), {
        uid: member.contactUid,
        role: 'member',
        displayName: sanitizeText(member.displayName, LIMITS.DISPLAY_NAME_MAX) || 'Member',
        photoURL: (member.photoURL || '').slice(0, LIMITS.PHOTO_URL_MAX),
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'users', member.contactUid, 'inbox', grpId), {
        conversationId: grpId,
        type: 'group',
        title: cleanName,
        subtitle: totalLabel,
        avatarUrl: cleanAvatar,
        peerUid: '',
        lastMessageText: `${creator.displayName} added you`,
        lastMessageType: 'system',
        lastMessageSenderId: creator.uid,
        lastMessageAt: serverTimestamp(),
        unreadCount: 1,
        role: 'member',
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();

    // Send initial system announcement message
    const sysId = makeRandomId('msg');
    await setDoc(doc(db, 'conversations', grpId, 'messages', sysId), {
      id: sysId,
      conversationId: grpId,
      senderId: creator.uid,
      senderName: sanitizeText(creator.displayName, LIMITS.DISPLAY_NAME_MAX) || 'Admin',
      senderPhoto: '',
      type: 'system',
      text: `${creator.displayName} created "${cleanName}"`,
      mediaUrl: '',
      mediaName: '',
      mediaDuration: 0,
      deleted: false,
      editedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    });

    return grpId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${grpId}`);
  }
}

export async function addMemberToGroup(
  conversationId: string,
  groupTitle: string,
  groupAvatarUrl: string,
  memberCountAfter: number,
  contact: Contact,
  admin: UserPrivate,
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'conversations', conversationId, 'members', contact.contactUid), {
      uid: contact.contactUid,
      role: 'member',
      displayName: sanitizeText(contact.displayName, LIMITS.DISPLAY_NAME_MAX) || 'Member',
      photoURL: (contact.photoURL || '').slice(0, LIMITS.PHOTO_URL_MAX),
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', contact.contactUid, 'inbox', conversationId), {
      conversationId,
      type: 'group',
      title: sanitizeText(groupTitle, LIMITS.CONVERSATION_NAME_MAX) || 'Group',
      subtitle: `${memberCountAfter} members`,
      avatarUrl: (groupAvatarUrl || DEFAULT_GROUP_AVATAR).slice(0, LIMITS.PHOTO_URL_MAX),
      peerUid: '',
      lastMessageText: `${admin.displayName} added you`,
      lastMessageType: 'system',
      lastMessageSenderId: admin.uid,
      lastMessageAt: serverTimestamp(),
      unreadCount: 1,
      role: 'member',
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    const sysId = makeRandomId('msg');
    await setDoc(doc(db, 'conversations', conversationId, 'messages', sysId), {
      id: sysId,
      conversationId,
      senderId: admin.uid,
      senderName: sanitizeText(admin.displayName, LIMITS.DISPLAY_NAME_MAX) || 'Admin',
      senderPhoto: '',
      type: 'system',
      text: `${admin.displayName} added ${contact.displayName}`,
      mediaUrl: '',
      mediaName: '',
      mediaDuration: 0,
      deleted: false,
      editedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${conversationId}/members`);
  }
}

export async function removeMemberFromGroup(
  conversationId: string,
  targetUid: string,
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'conversations', conversationId, 'members', targetUid));
    batch.delete(doc(db, 'users', targetUid, 'inbox', conversationId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `conversations/${conversationId}/members/${targetUid}`,
    );
  }
}

export async function updateGroupDetails(
  conversationId: string,
  name: string,
  description: string,
  avatarUrl: string,
  members: ConversationMember[],
): Promise<void> {
  const cleanName = sanitizeText(name, LIMITS.CONVERSATION_NAME_MAX);
  if (!cleanName) throw new Error('Group name is required.');
  const cleanDesc = sanitizeText(description, LIMITS.CONVERSATION_DESC_MAX);
  const cleanAvatar = (avatarUrl || DEFAULT_GROUP_AVATAR).slice(0, LIMITS.PHOTO_URL_MAX);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'conversations', conversationId), {
      name: cleanName,
      description: cleanDesc,
      avatarUrl: cleanAvatar,
      updatedAt: serverTimestamp(),
    });
    const subtitle = `${members.length} members`;
    for (const m of members) {
      batch.update(doc(db, 'users', m.uid, 'inbox', conversationId), {
        title: cleanName,
        avatarUrl: cleanAvatar,
        subtitle,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${conversationId}`);
  }
}

export async function sendChatMessage(params: {
  conversationId: string;
  sender: UserPrivate;
  type: MessageType;
  text: string;
  mediaUrl?: string;
  mediaName?: string;
  mediaDuration?: number;
  members: ConversationMember[];
}): Promise<string> {
  const {
    conversationId,
    sender,
    type,
    text,
    mediaUrl = '',
    mediaName = '',
    mediaDuration = 0,
    members,
  } = params;

  const cleanText = sanitizeText(text, LIMITS.MESSAGE_TEXT_MAX);
  if (type === 'text' && !cleanText) {
    throw new Error('Cannot send an empty message.');
  }
  const preview = messagePreviewLabel(type, cleanText);
  const messageId = makeRandomId('msg');

  try {
    const recipientList =
      members.length > 0
        ? members
        : (
            await getDocs(
              collection(db, 'conversations', conversationId, 'members'),
            )
          ).docs
            .slice(0, 50)
            .map((d) => d.data() as ConversationMember);

    const batch = writeBatch(db);

    batch.set(doc(db, 'conversations', conversationId, 'messages', messageId), {
      id: messageId,
      conversationId,
      senderId: sender.uid,
      senderName: sanitizeText(sender.displayName, LIMITS.DISPLAY_NAME_MAX) || 'User',
      senderPhoto: (sender.photoURL || '').slice(0, LIMITS.PHOTO_URL_MAX),
      type,
      text: cleanText,
      mediaUrl: mediaUrl.slice(0, LIMITS.MEDIA_URL_MAX),
      mediaName: sanitizeText(mediaName, LIMITS.MEDIA_NAME_MAX),
      mediaDuration: Math.min(LIMITS.MEDIA_DURATION_MAX, Math.max(0, Number(mediaDuration) || 0)),
      deleted: false,
      editedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    });

    batch.update(doc(db, 'conversations', conversationId), {
      lastMessageText: preview,
      lastMessageType: type,
      lastMessageSenderId: sender.uid,
      lastMessageAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const member of recipientList) {
      const inboxRef = doc(db, 'users', member.uid, 'inbox', conversationId);
      if (member.uid === sender.uid) {
        batch.update(inboxRef, {
          lastMessageText: preview,
          lastMessageType: type,
          lastMessageSenderId: sender.uid,
          lastMessageAt: serverTimestamp(),
          unreadCount: 0,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.update(inboxRef, {
          lastMessageText: preview,
          lastMessageType: type,
          lastMessageSenderId: sender.uid,
          lastMessageAt: serverTimestamp(),
          unreadCount: increment(1),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
    return messageId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${conversationId}/messages`);
  }
}

export async function editTextMessage(
  conversationId: string,
  messageId: string,
  newText: string,
): Promise<void> {
  const clean = sanitizeText(newText, LIMITS.MESSAGE_TEXT_MAX);
  if (!clean) throw new Error('Message cannot be empty.');
  const path = `conversations/${conversationId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      text: clean,
      editedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function softDeleteMessage(
  conversationId: string,
  messageId: string,
): Promise<void> {
  const path = `conversations/${conversationId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      deleted: true,
      text: '',
      mediaUrl: '',
      editedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markInboxRead(
  userId: string,
  conversationId: string,
  currentUnread: number,
): Promise<void> {
  if (currentUnread <= 0) return;
  try {
    await updateDoc(doc(db, 'users', userId, 'inbox', conversationId), {
      unreadCount: 0,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal
  }
}

export async function markConversationMemberRead(
  conversationId: string,
  userId: string,
): Promise<void> {
  try {
    await updateDoc(
      doc(db, 'conversations', conversationId, 'members', userId),
      {
        lastReadAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    );
  } catch {
    // Non-fatal if member doc is still initializing or rules haven't propagated yet
  }
}

export async function loadConversationMembersOnce(
  conversationId: string,
): Promise<ConversationMember[]> {
  try {
    const snap = await getDocs(
      collection(db, 'conversations', conversationId, 'members'),
    );
    return snap.docs.slice(0, 50).map((d) => d.data() as ConversationMember);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `conversations/${conversationId}/members`);
  }
}

export function subscribeMessageResponses(
  conversationId: string,
  messageId: string,
  onUpdate: (responses: MessageResponse[]) => void,
): () => void {
  const path = `conversations/${conversationId}/messages/${messageId}/responses`;
  return onSnapshot(
    collection(db, 'conversations', conversationId, 'messages', messageId, 'responses'),
    (snap) => {
      onUpdate(snap.docs.slice(0, 100).map((d) => d.data() as MessageResponse));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function submitMessageResponse(params: {
  conversationId: string;
  messageId: string;
  me: UserPrivate;
  kind: MessageResponseKind;
  choice: string;
}): Promise<void> {
  const { conversationId, messageId, me, kind, choice } = params;
  const path = `conversations/${conversationId}/messages/${messageId}/responses/${me.uid}`;
  try {
    await setDoc(
      doc(db, 'conversations', conversationId, 'messages', messageId, 'responses', me.uid),
      {
        uid: me.uid,
        name: sanitizeText(me.displayName, LIMITS.DISPLAY_NAME_MAX) || 'Member',
        photoURL: (me.photoURL || '').slice(0, LIMITS.PHOTO_URL_MAX),
        kind,
        choice: choice.slice(0, 24),
        updatedAt: serverTimestamp(),
      },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export { limit };
