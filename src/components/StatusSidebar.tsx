import { Plus, RefreshCw } from 'lucide-react';
import { formatRelativeTime } from '../services/statusService';
import type { StatusGroup, StatusUpdate, UserPrivate } from '../types/chat';
import { StatusAvatarRing } from './StatusAvatarRing';

interface StatusSidebarProps {
  me: UserPrivate;
  myStatuses: StatusUpdate[];
  friendGroups: StatusGroup[];
  loadingFriends: boolean;
  onAddStatus: () => void;
  onOpenMyStatus: () => void;
  onOpenFriendGroup: (authorId: string) => void;
  onRefresh: () => void;
}

export function StatusSidebar({
  me,
  myStatuses,
  friendGroups,
  loadingFriends,
  onAddStatus,
  onOpenMyStatus,
  onOpenFriendGroup,
  onRefresh,
}: StatusSidebarProps) {
  const recentGroups = friendGroups.filter((g) => g.hasUnviewed);
  const viewedGroups = friendGroups.filter((g) => !g.hasUnviewed);
  const latestMine = myStatuses.length > 0 ? myStatuses[myStatuses.length - 1] : null;

  return (
    <div className="flex flex-col">
      {/* My Status Card */}
      <div className="px-4 py-3 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-[#1E2A31]/70 transition-colors border-b border-slate-100 dark:border-slate-800/80">
        <button
          type="button"
          onClick={() => (myStatuses.length > 0 ? onOpenMyStatus() : onAddStatus())}
          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
        >
          <div className="relative shrink-0">
            <StatusAvatarRing
              src={me.photoURL}
              name={me.displayName}
              count={myStatuses.length}
              viewed={false}
            />
            {myStatuses.length === 0 && (
              <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#0B6E5C] text-white border-2 border-white dark:border-[#111B21] flex items-center justify-center">
                <Plus className="w-3 h-3" strokeWidth={3} />
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[14.5px] font-semibold text-[#111B21] dark:text-slate-100 truncate">
              My Status
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {latestMine
                ? `${myStatuses.length} update${myStatuses.length > 1 ? 's' : ''} • ${formatRelativeTime(
                    latestMine.createdAt ? latestMine.createdAt.toDate() : null,
                  )}`
                : 'Tap to add status update (24h)'}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onAddStatus}
          title="Add status update"
          aria-label="Add status update"
          className="min-w-[36px] min-h-[36px] rounded-full bg-[#E6F2EF] dark:bg-[#0B6E5C]/30 text-[#0B6E5C] dark:text-[#7CD7C3] flex items-center justify-center hover:bg-[#D7EFE9] dark:hover:bg-[#0B6E5C]/45 cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      {/* Friends Header */}
      <div className="px-4 pt-4 pb-2 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Recent updates
        </span>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loadingFriends}
          aria-label="Refresh statuses"
          title="Refresh"
          className="p-1.5 rounded-full text-slate-400 hover:text-[#0B6E5C] dark:hover:text-[#7CD7C3] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingFriends ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {recentGroups.length === 0 && viewedGroups.length === 0 ? (
        <div className="px-6 py-8 text-center space-y-2">
          <div className="text-sm font-medium text-[#111B21] dark:text-slate-100">
            {loadingFriends ? 'Checking updates…' : 'No friend updates yet'}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Jab aap ke friends status post karenge to wo yahan 24 ghante tak dikhenge.
          </p>
        </div>
      ) : (
        <>
          {recentGroups.map((group) => (
            <button
              key={group.authorId}
              type="button"
              onClick={() => onOpenFriendGroup(group.authorId)}
              className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-slate-50 dark:hover:bg-[#1E2A31]/70 transition-colors cursor-pointer"
            >
              <StatusAvatarRing
                src={group.authorPhoto}
                name={group.authorName}
                count={group.items.length}
                viewed={false}
              />
              <div className="min-w-0 flex-1">
                <div className="text-[14.5px] font-semibold text-[#111B21] dark:text-slate-100 truncate">
                  {group.authorName}
                </div>
                <div className="text-xs text-[#0B6E5C] dark:text-[#7CD7C3] truncate">
                  {formatRelativeTime(new Date(group.latestAt))}
                </div>
              </div>
            </button>
          ))}

          {viewedGroups.length > 0 && (
            <>
              <div className="px-4 pt-4 pb-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Viewed updates
                </span>
              </div>
              {viewedGroups.map((group) => (
                <button
                  key={group.authorId}
                  type="button"
                  onClick={() => onOpenFriendGroup(group.authorId)}
                  className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-slate-50 dark:hover:bg-[#1E2A31]/70 transition-colors cursor-pointer"
                >
                  <StatusAvatarRing
                    src={group.authorPhoto}
                    name={group.authorName}
                    count={group.items.length}
                    viewed
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[14.5px] font-semibold text-[#111B21] dark:text-slate-100 truncate">
                      {group.authorName}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {formatRelativeTime(new Date(group.latestAt))}
                    </div>
                  </div>
                </button>
              ))}
            </>
          )}
        </>
      )}
    </div>
  );
}
