import { useState } from 'react';
import { Check, Loader2, MessageSquare, Search, UserPlus, X } from 'lucide-react';
import { addContact, searchUserByPhone, startOrOpenDirectChat } from '../services/chatService';
import type { Contact, PhoneLookupResult, UserPrivate } from '../types/chat';
import { Avatar } from './Avatar';

interface AddFriendModalProps {
  me: UserPrivate;
  contacts: Contact[];
  onClose: () => void;
  onOpenChat: (conversationId: string) => void;
}

export function AddFriendModal({ me, contacts, onClose, onOpenChat }: AddFriendModalProps) {
  const [phoneQuery, setPhoneQuery] = useState('+92 ');
  const [searching, setSearching] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [result, setResult] = useState<PhoneLookupResult | null>(null);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState('');
  const [added, setAdded] = useState(false);

  const isAlreadyFriend = result
    ? contacts.some((c) => c.contactUid === result.uid)
    : false;
  const isSelf = result ? result.uid === me.uid : false;

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResult(null);
    setAdded(false);
    setSearched(false);
    setSearching(true);
    try {
      const found = await searchUserByPhone(phoneQuery);
      setResult(found);
      setSearched(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleAddFriend = async () => {
    if (!result || isSelf) return;
    setActionBusy(true);
    setError('');
    try {
      await addContact(me.uid, result);
      setAdded(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add friend.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleMessageNow = async () => {
    if (!result || isSelf) return;
    setActionBusy(true);
    setError('');
    try {
      if (!isAlreadyFriend) {
        await addContact(me.uid, result);
      }
      const dmId = await startOrOpenDirectChat(me, result);
      onOpenChat(dmId);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start chat.');
    } finally {
      setActionBusy(false);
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
              Add Friend
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Mobile number enter karke friend search karein
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close add friend modal"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <form onSubmit={handleSearch} className="flex gap-2">
            <input
              type="tel"
              autoFocus
              value={phoneQuery}
              onChange={(e) => setPhoneQuery(e.target.value)}
              placeholder="+92 300 1234567"
              className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl bg-[#F4F6F5] dark:bg-[#1E2A31] border border-slate-200 dark:border-slate-700 text-sm text-[#111B21] dark:text-slate-100 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0B6E5C]/35 focus:border-[#0B6E5C]"
            />
            <button
              type="submit"
              disabled={searching}
              className="min-h-[44px] px-4 rounded-xl bg-[#0B6E5C] hover:bg-[#09594A] disabled:opacity-60 text-white text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              Search
            </button>
          </form>

          {error && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 px-4 py-2.5 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {searched && !result && !error && (
            <div className="rounded-xl bg-slate-50 dark:bg-[#1E2A31] p-5 text-center space-y-1.5">
              <div className="text-sm font-medium text-[#111B21] dark:text-slate-100">
                No account found
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Make sure the full number with country code matches what your friend saved in their profile.
              </p>
            </div>
          )}

          {result && (
            <div className="rounded-xl bg-[#F4F6F5] dark:bg-[#1E2A31] p-4 space-y-4">
              <div className="flex items-center gap-3.5">
                <Avatar
                  src={result.photoURL}
                  name={result.displayName}
                  size="lg"
                  isOnline={result.isOnline}
                  showPresence
                />
                <div className="min-w-0 flex-1">
                  <div className="text-base font-semibold text-[#111B21] dark:text-slate-100 truncate">
                    {result.displayName}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono tabular-nums">
                    {result.phoneDisplay}
                    {result.username ? ` · @${result.username}` : ''}
                  </div>
                  {result.bio && (
                    <div className="mt-1 text-xs text-slate-600 dark:text-slate-300 truncate">
                      {result.bio}
                    </div>
                  )}
                </div>
              </div>

              {isSelf ? (
                <div className="text-xs text-slate-500 dark:text-slate-400 text-center py-1">
                  This is your own mobile number.
                </div>
              ) : (
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={actionBusy || isAlreadyFriend || added}
                    onClick={handleAddFriend}
                    className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-600 text-sm font-medium text-[#111B21] dark:text-slate-100 hover:bg-white dark:hover:bg-[#111B21] disabled:opacity-60 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {isAlreadyFriend || added ? (
                      <>
                        <Check className="w-4 h-4 text-[#0B6E5C] dark:text-[#7CD7C3]" />
                        Saved
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-4 h-4" />
                        Add Friend
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={handleMessageNow}
                    className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#0B6E5C] hover:bg-[#09594A] disabled:opacity-60 text-white text-sm font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {actionBusy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <MessageSquare className="w-4 h-4" />
                    )}
                    Message
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>Your searchable number</span>
            <span className="font-mono tabular-nums text-[#111B21] dark:text-slate-200">
              {me.phoneNumber || 'Not set'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
