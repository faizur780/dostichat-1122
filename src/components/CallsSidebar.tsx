import { useMemo, useState } from 'react';
import {
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Video,
  X,
} from 'lucide-react';
import { formatRelativeTime } from '../services/statusService';
import type { CallSession, CallType, Contact } from '../types/chat';
import { Avatar } from './Avatar';

type CallFilter = 'all' | 'missed';

interface CallsSidebarProps {
  meUid: string;
  calls: CallSession[];
  contacts: Contact[];
  searchQuery: string;
  onCallback: (
    callType: CallType,
    conversationId: string,
    peer: { uid: string; displayName: string; photoURL: string },
  ) => void;
  onStartContactCall: (callType: CallType, contact: Contact) => void;
  onAddFriend: () => void;
}

export function CallsSidebar({
  meUid,
  calls,
  contacts,
  searchQuery,
  onCallback,
  onStartContactCall,
  onAddFriend,
}: CallsSidebarProps) {
  const [filter, setFilter] = useState<CallFilter>('all');
  const [showNewCallPicker, setShowNewCallPicker] = useState(false);

  const missedCount = useMemo(
    () =>
      calls.filter(
        (c) =>
          c.calleeId === meUid && (c.status === 'missed' || c.status === 'declined'),
      ).length,
    [calls, meUid],
  );

  const filteredCalls = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return calls.filter((call) => {
      const isOutgoing = call.callerId === meUid;
      const isMissed =
        !isOutgoing && (call.status === 'missed' || call.status === 'declined');
      if (filter === 'missed' && !isMissed) return false;
      if (!q) return true;
      const peerName = isOutgoing ? call.calleeName : call.callerName;
      return peerName.toLowerCase().includes(q);
    });
  }, [calls, meUid, filter, searchQuery]);

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.displayName.toLowerCase().includes(q) ||
        c.phoneDisplay.toLowerCase().includes(q),
    );
  }, [contacts, searchQuery]);

  return (
    <div className="flex flex-col">
      {/* Start a New Call Row */}
      <div className="px-4 py-3 flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80">
        <button
          type="button"
          onClick={() => setShowNewCallPicker((open) => !open)}
          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
        >
          <span className="w-11 h-11 rounded-full bg-[#0B6E5C] text-white flex items-center justify-center shrink-0 shadow-sm group-hover:bg-[#09594A] transition-colors">
            <Phone className="w-5 h-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14.5px] font-semibold text-[#111B21] dark:text-slate-100 truncate">
              New Call
            </span>
            <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">
              Friends ko audio ya video call karein
            </span>
          </span>
        </button>

        {showNewCallPicker && (
          <button
            type="button"
            onClick={() => setShowNewCallPicker(false)}
            aria-label="Close contact picker"
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Expandable Quick Contact Dialer */}
      {showNewCallPicker && (
        <div className="bg-[#F4F6F5]/70 dark:bg-[#0D161C]/70 border-b border-slate-200/80 dark:border-slate-800">
          <div className="px-4 pt-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Select a friend to call
          </div>
          {filteredContacts.length === 0 ? (
            <div className="px-4 py-4 text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2">
              <span>No saved friends yet.</span>
              <button
                type="button"
                onClick={onAddFriend}
                className="text-[#0B6E5C] dark:text-[#7CD7C3] font-semibold cursor-pointer hover:underline"
              >
                Add Friend
              </button>
            </div>
          ) : (
            <div className="max-h-[220px] overflow-y-auto quiet-scroll divide-y divide-slate-200/50 dark:divide-slate-800/70">
              {filteredContacts.map((contact) => (
                <div
                  key={contact.contactUid}
                  className="px-4 py-2.5 flex items-center gap-3"
                >
                  <Avatar
                    src={contact.photoURL}
                    name={contact.displayName}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-[#111B21] dark:text-slate-100 truncate">
                      {contact.displayName}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate font-mono tabular-nums">
                      {contact.phoneDisplay || (contact.username ? `@${contact.username}` : '')}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setShowNewCallPicker(false);
                        onStartContactCall('audio', contact);
                      }}
                      title={`Voice call ${contact.displayName}`}
                      aria-label={`Voice call ${contact.displayName}`}
                      className="w-9 h-9 rounded-full flex items-center justify-center text-[#0B6E5C] dark:text-[#7CD7C3] hover:bg-[#D7EFE9] dark:hover:bg-[#0B6E5C]/30 cursor-pointer"
                    >
                      <Phone className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowNewCallPicker(false);
                        onStartContactCall('video', contact);
                      }}
                      title={`Video call ${contact.displayName}`}
                      aria-label={`Video call ${contact.displayName}`}
                      className="w-9 h-9 rounded-full flex items-center justify-center text-[#0B6E5C] dark:text-[#7CD7C3] hover:bg-[#D7EFE9] dark:hover:bg-[#0B6E5C]/30 cursor-pointer"
                    >
                      <Video className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Filter Strip: All | Missed */}
      <div className="px-4 pt-3 pb-2 flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Recent calls
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-2.5 min-h-[26px] rounded-full text-[11px] font-medium cursor-pointer transition-colors ${
              filter === 'all'
                ? 'bg-[#D7EFE9] dark:bg-[#0B6E5C]/35 text-[#0B6E5C] dark:text-[#7CD7C3]'
                : 'bg-[#F4F6F5] dark:bg-[#1E2A31] text-slate-600 dark:text-slate-300'
            }`}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => setFilter('missed')}
            className={`px-2.5 min-h-[26px] rounded-full text-[11px] font-medium cursor-pointer inline-flex items-center gap-1 transition-colors ${
              filter === 'missed'
                ? 'bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300'
                : 'bg-[#F4F6F5] dark:bg-[#1E2A31] text-slate-600 dark:text-slate-300'
            }`}
          >
            <span>Missed</span>
            {missedCount > 0 && (
              <span className="font-mono tabular-nums font-semibold">
                {missedCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Call Log List */}
      {filteredCalls.length === 0 ? (
        <div className="p-8 text-center space-y-2.5">
          <div className="w-12 h-12 mx-auto rounded-full bg-[#E6F2EF] dark:bg-[#0B6E5C]/25 text-[#0B6E5C] dark:text-[#7CD7C3] flex items-center justify-center">
            <Phone className="w-5 h-5" />
          </div>
          <div className="text-sm font-medium text-[#111B21] dark:text-slate-100">
            {filter === 'missed' ? 'No missed calls' : 'No call history yet'}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {filter === 'missed'
              ? 'Aap ki koi call miss nahi hui.'
              : 'Kisi friend ko voice ya video call karein, record yahan dikhayi dega.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {filteredCalls.map((call) => {
            const isOutgoing = call.callerId === meUid;
            const peer = {
              uid: isOutgoing ? call.calleeId : call.callerId,
              displayName: isOutgoing ? call.calleeName : call.callerName,
              photoURL: isOutgoing ? call.calleePhoto : call.callerPhoto,
            };
            const isMissed =
              !isOutgoing &&
              (call.status === 'missed' || call.status === 'declined');
            const label = isOutgoing
              ? call.status === 'missed'
                ? 'Unanswered'
                : call.status === 'declined'
                  ? 'Declined'
                  : 'Outgoing'
              : call.status === 'missed'
                ? 'Missed'
                : call.status === 'declined'
                  ? 'Declined'
                  : 'Incoming';

            const timestamp = call.createdAt
              ? formatRelativeTime(call.createdAt.toDate())
              : 'Just now';

            return (
              <div
                key={call.id}
                className="px-4 py-3 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-[#1E2A31]/70 transition-colors"
              >
                <Avatar src={peer.photoURL} name={peer.displayName} size="md" />
                <div className="min-w-0 flex-1">
                  <div
                    className={`text-[14.5px] font-semibold truncate ${
                      isMissed
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-[#111B21] dark:text-slate-100'
                    }`}
                  >
                    {peer.displayName}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                    {isMissed ? (
                      <PhoneMissed className="w-3.5 h-3.5 text-red-500 shrink-0" />
                    ) : isOutgoing ? (
                      <PhoneOutgoing className="w-3.5 h-3.5 text-[#0B6E5C] dark:text-[#7CD7C3] shrink-0" />
                    ) : (
                      <PhoneIncoming className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    )}
                    <span className="truncate">
                      {label} • {timestamp}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onCallback(call.callType, call.conversationId, peer)
                    }
                    title={`${call.callType === 'video' ? 'Video' : 'Voice'} call ${peer.displayName}`}
                    aria-label={`${call.callType === 'video' ? 'Video' : 'Voice'} call ${peer.displayName}`}
                    className="w-9 h-9 rounded-full flex items-center justify-center text-[#0B6E5C] dark:text-[#7CD7C3] hover:bg-[#D7EFE9] dark:hover:bg-[#0B6E5C]/30 cursor-pointer"
                  >
                    {call.callType === 'video' ? (
                      <Video className="w-4.5 h-4.5" />
                    ) : (
                      <Phone className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
