import { useRef, useState } from 'react';
import { Camera, Check, Loader2, Users, X } from 'lucide-react';
import { compressAvatar } from '../lib/media';
import { LIMITS } from '../lib/validation';
import { createGroupConversation, DEFAULT_GROUP_AVATAR } from '../services/chatService';
import type { Contact, UserPrivate } from '../types/chat';
import { Avatar } from './Avatar';

interface NewGroupModalProps {
  me: UserPrivate;
  contacts: Contact[];
  onClose: () => void;
  onCreated: (conversationId: string) => void;
  onOpenAddFriend: () => void;
}

export function NewGroupModal({
  me,
  contacts,
  onClose,
  onCreated,
  onOpenAddFriend,
}: NewGroupModalProps) {
  const [groupName, setGroupName] = useState('');
  const [description, setDescription] = useState('');
  const [avatarUrl, setAvatarUrl] = useState(DEFAULT_GROUP_AVATAR);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const toggleMember = (uid: string) => {
    setSelectedIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid],
    );
  };

  const handlePhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressAvatar(file);
      setAvatarUrl(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process image.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!groupName.trim()) {
      setError('Enter a group name.');
      return;
    }
    setBusy(true);
    try {
      const chosen = contacts.filter((c) => selectedIds.includes(c.contactUid));
      const grpId = await createGroupConversation(me, groupName, description, avatarUrl, chosen);
      onCreated(grpId);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create group.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-white dark:bg-[#111B21] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-[#111B21] dark:text-slate-100">
              New Group
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Friends ko select karke group chat banayein
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close new group modal"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto quiet-scroll">
          <div className="flex items-center gap-4">
            <div className="relative">
              <Avatar src={avatarUrl} name={groupName || 'Group'} size="lg" isGroup />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                aria-label="Upload group icon"
                className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#0B6E5C] text-white flex items-center justify-center border-2 border-white dark:border-[#111B21] cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoPick}
                className="hidden"
              />
            </div>

            <div className="flex-1 min-w-0">
              <input
                type="text"
                autoFocus
                maxLength={LIMITS.CONVERSATION_NAME_MAX}
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Group subject (e.g. Family, Friends)"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F4F6F5] dark:bg-[#1E2A31] border border-slate-200 dark:border-slate-700 text-sm text-[#111B21] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0B6E5C]/35 focus:border-[#0B6E5C]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="group-desc"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Description (optional)
            </label>
            <input
              id="group-desc"
              type="text"
              maxLength={LIMITS.CONVERSATION_DESC_MAX}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What is this group about?"
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F4F6F5] dark:bg-[#1E2A31] border border-slate-200 dark:border-slate-700 text-sm text-[#111B21] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0B6E5C]/35 focus:border-[#0B6E5C]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Add Members ({selectedIds.length} selected)
              </span>
              <button
                type="button"
                onClick={onOpenAddFriend}
                className="text-xs font-medium text-[#0B6E5C] dark:text-[#7CD7C3] hover:underline cursor-pointer"
              >
                Search by number
              </button>
            </div>

            {contacts.length === 0 ? (
              <div className="rounded-xl bg-slate-50 dark:bg-[#1E2A31] p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No saved friends yet. You can still create the group and add members later.
              </div>
            ) : (
              <div className="max-h-52 overflow-y-auto quiet-scroll divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                {contacts.map((c) => {
                  const selected = selectedIds.includes(c.contactUid);
                  return (
                    <button
                      key={c.contactUid}
                      type="button"
                      onClick={() => toggleMember(c.contactUid)}
                      className="w-full px-3.5 py-2.5 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-[#1E2A31] transition-colors text-left cursor-pointer"
                    >
                      <Avatar src={c.photoURL} name={c.displayName} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-[#111B21] dark:text-slate-100 truncate">
                          {c.displayName}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono tabular-nums">
                          {c.phoneDisplay || (c.username ? `@${c.username}` : '')}
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center border shrink-0 ${
                          selected
                            ? 'bg-[#0B6E5C] border-[#0B6E5C] text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] px-5 rounded-xl bg-[#0B6E5C] hover:bg-[#09594A] disabled:opacity-60 text-white text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Users className="w-4 h-4" />}
              Create Group
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
