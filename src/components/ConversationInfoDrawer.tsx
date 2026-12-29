import { useRef, useState } from 'react';
import {
  Camera,
  Check,
  ExternalLink,
  Link2,
  Loader2,
  LogOut,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { compressAvatar } from '../lib/media';
import { formatTimeShort, LIMITS } from '../lib/validation';
import {
  addContact,
  addMemberToGroup,
  removeMemberFromGroup,
  updateGroupDetails,
} from '../services/chatService';
import type {
  ChatMessage,
  Contact,
  Conversation,
  ConversationMember,
  InboxItem,
  PublicProfile,
  UserPrivate,
} from '../types/chat';
import { Avatar } from './Avatar';
import { extractLinksFromMessages } from './RichMessageBubbles';

interface ConversationInfoDrawerProps {
  me: UserPrivate;
  inboxItem: InboxItem;
  conversation: Conversation | null;
  members: ConversationMember[];
  messages: ChatMessage[];
  peerProfile: PublicProfile | null;
  contacts: Contact[];
  onClose: () => void;
  onLeftGroup: () => void;
}

export function ConversationInfoDrawer({
  me,
  inboxItem,
  conversation,
  members,
  messages,
  peerProfile,
  contacts,
  onClose,
  onLeftGroup,
}: ConversationInfoDrawerProps) {
  const isGroup = inboxItem.type === 'group';
  const myMember = members.find((m) => m.uid === me.uid);
  const isAdmin = myMember?.role === 'admin' || inboxItem.role === 'admin';
  const isSavedContact =
    !isGroup && contacts.some((c) => c.contactUid === inboxItem.peerUid);
  const sharedLinks = extractLinksFromMessages(messages);

  const [editingGroup, setEditingGroup] = useState(false);
  const [groupName, setGroupName] = useState(conversation?.name || inboxItem.title);
  const [groupDesc, setGroupDesc] = useState(conversation?.description || '');
  const [groupAvatar, setGroupAvatar] = useState(conversation?.avatarUrl || inboxItem.avatarUrl);
  const [showAddPicker, setShowAddPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const memberIds = new Set(members.map((m) => m.uid));
  const addableContacts = contacts.filter((c) => !memberIds.has(c.contactUid));

  const handleGroupIconPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressAvatar(file);
      setGroupAvatar(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load image.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await updateGroupDetails(
        inboxItem.conversationId,
        groupName,
        groupDesc,
        groupAvatar,
        members,
      );
      setEditingGroup(false);
      setNotice('Group details updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update group.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddMember = async (contact: Contact) => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await addMemberToGroup(
        inboxItem.conversationId,
        conversation?.name || inboxItem.title,
        conversation?.avatarUrl || inboxItem.avatarUrl,
        members.length + 1,
        contact,
        me,
      );
      setNotice(`${contact.displayName} added to group.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add member.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveMember = async (targetUid: string, isSelf: boolean) => {
    setError('');
    setBusy(true);
    try {
      await removeMemberFromGroup(inboxItem.conversationId, targetUid);
      if (isSelf) {
        onLeftGroup();
        onClose();
      } else {
        setNotice('Member removed.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside className="fixed inset-y-0 right-0 z-40 w-full sm:w-[340px] lg:static lg:z-auto lg:w-[330px] shrink-0 bg-white dark:bg-[#111B21] border-l border-slate-200 dark:border-slate-800 flex flex-col h-full">
      <div className="h-[64px] px-4 border-b border-slate-100 dark:border-slate-800 flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close info panel"
          className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
        <h3 className="text-base font-semibold text-[#111B21] dark:text-slate-100 truncate">
          {isGroup ? 'Group Info' : 'Contact Info'}
        </h3>
      </div>

      <div className="flex-1 overflow-y-auto quiet-scroll p-6 space-y-6">
        {/* Identity Header */}
        <div className="flex flex-col items-center text-center">
          <div className="relative">
            <Avatar
              src={isGroup ? groupAvatar || inboxItem.avatarUrl : peerProfile?.photoURL || inboxItem.avatarUrl}
              name={isGroup ? conversation?.name || inboxItem.title : peerProfile?.displayName || inboxItem.title}
              size="xl"
              isGroup={isGroup}
              isOnline={!isGroup && Boolean(peerProfile?.isOnline)}
              showPresence={!isGroup}
            />
            {isGroup && isAdmin && editingGroup && (
              <>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  aria-label="Change group photo"
                  className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-[#0B6E5C] text-white flex items-center justify-center border-2 border-white dark:border-[#111B21] cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  onChange={handleGroupIconPick}
                  className="hidden"
                />
              </>
            )}
          </div>

          <h4 className="mt-4 text-lg font-semibold text-[#111B21] dark:text-slate-100">
            {isGroup
              ? conversation?.name || inboxItem.title
              : peerProfile?.displayName || inboxItem.title}
          </h4>

          {isGroup ? (
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Group · {members.length} members
            </div>
          ) : (
            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {peerProfile?.isOnline
                ? 'Online now'
                : peerProfile?.lastSeen
                  ? `Last seen ${formatTimeShort(peerProfile.lastSeen.toDate())}`
                  : 'Offline'}
              {peerProfile?.username ? ` · @${peerProfile.username}` : ''}
            </div>
          )}
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {notice && (
          <div className="rounded-xl bg-[#E6F2EF] dark:bg-[#0B6E5C]/25 px-3.5 py-2.5 text-xs text-[#0B6E5C] dark:text-[#7CD7C3]">
            {notice}
          </div>
        )}

        {/* About / Description */}
        {!isGroup ? (
          <div className="border-t border-slate-100 dark:border-slate-800 pt-5 space-y-3">
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                About
              </div>
              <p className="text-sm text-[#111B21] dark:text-slate-200 leading-relaxed">
                {peerProfile?.bio || 'Available on DostiChat'}
              </p>
            </div>

            {!isSavedContact && inboxItem.peerUid && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setBusy(true);
                  setError('');
                  void addContact(me.uid, {
                    uid: inboxItem.peerUid,
                    displayName: peerProfile?.displayName || inboxItem.title,
                    username: peerProfile?.username || '',
                    photoURL: peerProfile?.photoURL || inboxItem.avatarUrl,
                    bio: peerProfile?.bio || '',
                    isOnline: Boolean(peerProfile?.isOnline),
                    lastSeen: peerProfile?.lastSeen || null,
                    phoneDisplay: '',
                  })
                    .then(() => setNotice('Saved to your Contacts!'))
                    .catch((err) =>
                      setError(err instanceof Error ? err.message : 'Could not save contact.'),
                    )
                    .finally(() => setBusy(false));
                }}
                className="w-full min-h-[40px] rounded-xl bg-[#0B6E5C] hover:bg-[#09594A] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <UserPlus className="w-4 h-4" />
                Save to Contacts
              </button>
            )}
          </div>
        ) : editingGroup ? (
          <form onSubmit={handleSaveGroup} className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-5">
            <input
              type="text"
              maxLength={LIMITS.CONVERSATION_NAME_MAX}
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="Group name"
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#F4F6F5] dark:bg-[#1E2A31] border border-slate-200 dark:border-slate-700 text-sm text-[#111B21] dark:text-slate-100"
            />
            <textarea
              rows={2}
              maxLength={LIMITS.CONVERSATION_DESC_MAX}
              value={groupDesc}
              onChange={(e) => setGroupDesc(e.target.value)}
              placeholder="Group description"
              className="w-full px-3 py-2 rounded-xl bg-[#F4F6F5] dark:bg-[#1E2A31] border border-slate-200 dark:border-slate-700 text-sm text-[#111B21] dark:text-slate-100 resize-none"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEditingGroup(false)}
                className="flex-1 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="flex-1 min-h-[40px] rounded-xl bg-[#0B6E5C] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                Save
              </button>
            </div>
          </form>
        ) : (
          <div className="border-t border-slate-100 dark:border-slate-800 pt-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Description
              </span>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setGroupName(conversation?.name || inboxItem.title);
                    setGroupDesc(conversation?.description || '');
                    setGroupAvatar(conversation?.avatarUrl || inboxItem.avatarUrl);
                    setEditingGroup(true);
                  }}
                  className="text-xs font-medium text-[#0B6E5C] dark:text-[#7CD7C3] hover:underline cursor-pointer"
                >
                  Edit
                </button>
              )}
            </div>
            <p className="text-sm text-[#111B21] dark:text-slate-200 leading-relaxed">
              {conversation?.description || 'No group description added yet.'}
            </p>
          </div>
        )}

        {/* Group Members List */}
        {isGroup && (
          <div className="border-t border-slate-100 dark:border-slate-800 pt-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Members ({members.length})
              </span>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setShowAddPicker((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#0B6E5C] dark:text-[#7CD7C3] hover:underline cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Add member
                </button>
              )}
            </div>

            {isAdmin && showAddPicker && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
                {addableContacts.length === 0 ? (
                  <div className="p-3 text-xs text-slate-500 dark:text-slate-400 text-center">
                    All your saved friends are already in this group.
                  </div>
                ) : (
                  addableContacts.map((c) => (
                    <button
                      key={c.contactUid}
                      type="button"
                      disabled={busy}
                      onClick={() => handleAddMember(c)}
                      className="w-full px-3 py-2.5 flex items-center gap-2.5 hover:bg-slate-50 dark:hover:bg-[#1E2A31] text-left cursor-pointer"
                    >
                      <Avatar src={c.photoURL} name={c.displayName} size="xs" />
                      <span className="text-xs font-medium text-[#111B21] dark:text-slate-100 flex-1 truncate">
                        {c.displayName}
                      </span>
                      <span className="text-[11px] font-medium text-[#0B6E5C] dark:text-[#7CD7C3]">
                        Add
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {members.map((m) => (
                <div key={m.uid} className="py-2.5 flex items-center gap-3">
                  <Avatar src={m.photoURL} name={m.displayName} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-[#111B21] dark:text-slate-100 truncate">
                      {m.uid === me.uid ? `${m.displayName} (You)` : m.displayName}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {m.role === 'admin' ? 'Admin' : 'Member'}
                    </div>
                  </div>
                  {isAdmin && m.uid !== me.uid && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRemoveMember(m.uid, false)}
                      aria-label={`Remove ${m.displayName}`}
                      className="min-w-[36px] min-h-[36px] rounded-full flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => handleRemoveMember(me.uid, true)}
              className="w-full min-h-[42px] mt-2 rounded-xl border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Leave Group
            </button>
          </div>
        )}

        {/* Shared Links */}
        <div className="border-t border-slate-100 dark:border-slate-800 pt-5 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Link2 className="w-3.5 h-3.5" />
            Shared Links ({sharedLinks.length})
          </div>
          {sharedLinks.length === 0 ? (
            <p className="text-xs text-slate-400">No links shared in this chat yet.</p>
          ) : (
            <div className="space-y-1.5">
              {sharedLinks.map((lnk) => (
                <a
                  key={`${lnk.msgId}-${lnk.url}`}
                  href={lnk.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2.5 rounded-xl bg-[#F4F6F5] dark:bg-[#1E2A31] hover:bg-[#E6F2EF] dark:hover:bg-[#0B6E5C]/25 flex items-center gap-2.5 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#0B6E5C] dark:text-[#7CD7C3] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-[#0B6E5C] dark:text-[#7CD7C3] truncate">
                      {lnk.url}
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                      Shared by {lnk.senderName}
                    </div>
                  </div>
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
