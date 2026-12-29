import { useEffect, useState } from 'react';
import {
  Check,
  ChevronRight,
  CircleDashed,
  Clock,
  Copy,
  MessageSquareHeart,
  Moon,
  Plus,
  Share2,
  Sparkles,
  Sun,
  Trash2,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react';
import {
  DEFAULT_TOOL_SETTINGS,
  deleteQuickReply,
  saveQuickReply,
  saveToolSettings,
  subscribeQuickReplies,
  subscribeToolSettings,
} from '../services/toolsService';
import type { QuickReply, ToolSettings, UserPrivate } from '../types/chat';
import { Avatar } from './Avatar';

interface ToolsSidebarProps {
  me: UserPrivate;
  contactsCount: number;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenProfile: () => void;
  onOpenAi: () => void;
  onAddFriend: () => void;
  onNewGroup: () => void;
  onOpenContacts: () => void;
  onAddStatus: () => void;
}

type ExpandedTool = 'none' | 'greeting' | 'away' | 'quickReplies';

export function ToolsSidebar({
  me,
  contactsCount,
  darkMode,
  onToggleDarkMode,
  onOpenProfile,
  onOpenAi,
  onAddFriend,
  onNewGroup,
  onOpenContacts,
  onAddStatus,
}: ToolsSidebarProps) {
  const [expanded, setExpanded] = useState<ExpandedTool>('none');
  const [quickReplies, setQuickReplies] = useState<QuickReply[]>([]);
  const [settings, setSettings] = useState<ToolSettings>(DEFAULT_TOOL_SETTINGS);

  const [greetingEnabled, setGreetingEnabled] = useState(false);
  const [greetingText, setGreetingText] = useState(DEFAULT_TOOL_SETTINGS.greetingText);
  const [awayEnabled, setAwayEnabled] = useState(false);
  const [awayText, setAwayText] = useState(DEFAULT_TOOL_SETTINGS.awayText);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState('');

  const [newShortcut, setNewShortcut] = useState('');
  const [newReplyText, setNewReplyText] = useState('');
  const [addingReply, setAddingReply] = useState(false);
  const [replyError, setReplyError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);

  useEffect(() => {
    const unsubReplies = subscribeQuickReplies(me.uid, setQuickReplies);
    const unsubSettings = subscribeToolSettings(me.uid, (next) => {
      setSettings(next);
      setGreetingEnabled(next.greetingEnabled);
      setGreetingText(next.greetingText || DEFAULT_TOOL_SETTINGS.greetingText);
      setAwayEnabled(next.awayEnabled);
      setAwayText(next.awayText || DEFAULT_TOOL_SETTINGS.awayText);
    });
    return () => {
      unsubReplies();
      unsubSettings();
    };
  }, [me.uid]);

  const handleSaveSettings = async (override?: Partial<ToolSettings>) => {
    setSavingSettings(true);
    setSettingsSavedMsg('');
    try {
      await saveToolSettings(me.uid, {
        greetingEnabled: override?.greetingEnabled ?? greetingEnabled,
        greetingText: override?.greetingText ?? greetingText,
        awayEnabled: override?.awayEnabled ?? awayEnabled,
        awayText: override?.awayText ?? awayText,
      });
      setSettingsSavedMsg('Saved!');
      setTimeout(() => setSettingsSavedMsg(''), 1800);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddQuickReply = async (e: React.FormEvent) => {
    e.preventDefault();
    setReplyError('');
    setAddingReply(true);
    try {
      await saveQuickReply(me.uid, newShortcut, newReplyText);
      setNewShortcut('');
      setNewReplyText('');
    } catch (err) {
      setReplyError(
        err instanceof Error ? err.message : 'Quick reply save nahi ho saka.',
      );
    } finally {
      setAddingReply(false);
    }
  };

  const copyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      if (id === 'invite') {
        setInviteCopied(true);
        setTimeout(() => setInviteCopied(false), 2000);
      } else {
        setCopiedId(id);
        setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600);
      }
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  const handleShareInvite = () => {
    const url = window.location.origin;
    const message = `DostiChat par mere saath chat, calls aur status share karein! ${url}`;
    void copyText(message, 'invite');
  };

  return (
    <div className="flex flex-col pb-4">
      {/* Account / Business Profile Summary Card */}
      <div className="px-4 py-3.5 border-b border-slate-100 dark:border-slate-800/80">
        <button
          type="button"
          onClick={onOpenProfile}
          className="w-full flex items-center gap-3 text-left group cursor-pointer"
        >
          <Avatar
            src={me.photoURL}
            name={me.displayName}
            size="md"
            isOnline
            showPresence
          />
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-semibold text-[#111B21] dark:text-slate-100 truncate">
              {me.displayName}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {me.phoneNumber || (me.username ? `@${me.username}` : 'Tap to edit profile')}
            </div>
          </div>
          <span className="text-xs font-medium text-[#0B6E5C] dark:text-[#7CD7C3] shrink-0 group-hover:underline">
            Edit
          </span>
        </button>
      </div>

      {/* Messaging Tools Section */}
      <div className="px-4 pt-4 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        Messaging Tools
      </div>

      <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
        {/* Greeting Message */}
        <div>
          <button
            type="button"
            onClick={() =>
              setExpanded((curr) => (curr === 'greeting' ? 'none' : 'greeting'))
            }
            className="w-full px-4 py-3 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-[#1E2A31]/70 transition-colors text-left cursor-pointer"
          >
            <span className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-[#0B6E5C] dark:text-[#7CD7C3] flex items-center justify-center shrink-0">
              <MessageSquareHeart className="w-4.5 h-4.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-[#111B21] dark:text-slate-100">
                Greeting Message
              </span>
              <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">
                {settings.greetingEnabled ? 'On • Welcome message active' : 'Off • Welcome naye dosto ko'}
              </span>
            </span>
            <ChevronRight
              className={`w-4 h-4 text-slate-400 transition-transform ${
                expanded === 'greeting' ? 'rotate-90' : ''
              }`}
            />
          </button>

          {expanded === 'greeting' && (
            <div className="px-4 pb-3.5 pt-1 bg-[#F4F6F5]/70 dark:bg-[#0D161C]/70 space-y-2.5">
              <label className="flex items-center justify-between text-xs font-medium text-[#111B21] dark:text-slate-200 cursor-pointer">
                <span>Enable greeting template</span>
                <input
                  type="checkbox"
                  checked={greetingEnabled}
                  onChange={(e) => setGreetingEnabled(e.target.checked)}
                  className="accent-[#0B6E5C] w-4 h-4"
                />
              </label>
              <textarea
                rows={3}
                maxLength={400}
                value={greetingText}
                onChange={(e) => setGreetingText(e.target.value)}
                placeholder="Write your greeting message…"
                className="w-full p-2.5 rounded-xl bg-white dark:bg-[#1E2A31] border border-slate-200 dark:border-slate-700 text-xs text-[#111B21] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0B6E5C]/30 resize-none"
              />
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void copyText(greetingText, 'greeting')}
                  className="text-xs font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 hover:text-[#0B6E5C] cursor-pointer"
                >
                  {copiedId === 'greeting' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() => void handleSaveSettings()}
                  className="px-3.5 min-h-[32px] rounded-lg bg-[#0B6E5C] hover:bg-[#09594A] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  {savingSettings ? 'Saving…' : settingsSavedMsg || 'Save'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Away Message */}
        <div>
          <button
            type="button"
            onClick={() =>
              setExpanded((curr) => (curr === 'away' ? 'none' : 'away'))
            }
            className="w-full px-4 py-3 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-[#1E2A31]/70 transition-colors text-left cursor-pointer"
          >
            <span className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
              <Clock className="w-4.5 h-4.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-[#111B21] dark:text-slate-100">
                Away Message
              </span>
              <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">
                {settings.awayEnabled ? 'On • Busy reply active' : 'Off • Masroof hone ka jawab'}
              </span>
            </span>
            <ChevronRight
              className={`w-4 h-4 text-slate-400 transition-transform ${
                expanded === 'away' ? 'rotate-90' : ''
              }`}
            />
          </button>

          {expanded === 'away' && (
            <div className="px-4 pb-3.5 pt-1 bg-[#F4F6F5]/70 dark:bg-[#0D161C]/70 space-y-2.5">
              <label className="flex items-center justify-between text-xs font-medium text-[#111B21] dark:text-slate-200 cursor-pointer">
                <span>Enable away template</span>
                <input
                  type="checkbox"
                  checked={awayEnabled}
                  onChange={(e) => setAwayEnabled(e.target.checked)}
                  className="accent-[#0B6E5C] w-4 h-4"
                />
              </label>
              <textarea
                rows={3}
                maxLength={400}
                value={awayText}
                onChange={(e) => setAwayText(e.target.value)}
                placeholder="Write your away message…"
                className="w-full p-2.5 rounded-xl bg-white dark:bg-[#1E2A31] border border-slate-200 dark:border-slate-700 text-xs text-[#111B21] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0B6E5C]/30 resize-none"
              />
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void copyText(awayText, 'away')}
                  className="text-xs font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 hover:text-[#0B6E5C] cursor-pointer"
                >
                  {copiedId === 'away' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() => void handleSaveSettings()}
                  className="px-3.5 min-h-[32px] rounded-lg bg-[#0B6E5C] hover:bg-[#09594A] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  {savingSettings ? 'Saving…' : settingsSavedMsg || 'Save'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Quick Replies */}
        <div>
          <button
            type="button"
            onClick={() =>
              setExpanded((curr) => (curr === 'quickReplies' ? 'none' : 'quickReplies'))
            }
            className="w-full px-4 py-3 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-[#1E2A31]/70 transition-colors text-left cursor-pointer"
          >
            <span className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-300 flex items-center justify-center shrink-0">
              <Zap className="w-4.5 h-4.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-[#111B21] dark:text-slate-100">
                Quick Replies
              </span>
              <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">
                {quickReplies.length > 0
                  ? `${quickReplies.length} saved shortcut${quickReplies.length > 1 ? 's' : ''}`
                  : 'Baar baar bheje jaane wale messages save karein'}
              </span>
            </span>
            <ChevronRight
              className={`w-4 h-4 text-slate-400 transition-transform ${
                expanded === 'quickReplies' ? 'rotate-90' : ''
              }`}
            />
          </button>

          {expanded === 'quickReplies' && (
            <div className="px-4 pb-3.5 pt-2 bg-[#F4F6F5]/70 dark:bg-[#0D161C]/70 space-y-3">
              <form onSubmit={(e) => void handleAddQuickReply(e)} className="space-y-2">
                <input
                  type="text"
                  maxLength={24}
                  value={newShortcut}
                  onChange={(e) => setNewShortcut(e.target.value)}
                  placeholder="Shortcut (e.g. salam, thanks)"
                  className="w-full px-3 min-h-[34px] rounded-lg bg-white dark:bg-[#1E2A31] border border-slate-200 dark:border-slate-700 text-xs text-[#111B21] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0B6E5C]/30"
                />
                <textarea
                  rows={2}
                  maxLength={600}
                  value={newReplyText}
                  onChange={(e) => setNewReplyText(e.target.value)}
                  placeholder="Message text…"
                  className="w-full p-2.5 rounded-lg bg-white dark:bg-[#1E2A31] border border-slate-200 dark:border-slate-700 text-xs text-[#111B21] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0B6E5C]/30 resize-none"
                />
                {replyError && (
                  <p className="text-[11px] text-red-600 dark:text-red-400">
                    {replyError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={addingReply}
                  className="w-full min-h-[34px] rounded-lg bg-[#0B6E5C] hover:bg-[#09594A] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {addingReply ? 'Saving…' : 'Add Quick Reply'}
                </button>
              </form>

              {quickReplies.length > 0 && (
                <div className="space-y-1.5 max-h-[200px] overflow-y-auto quiet-scroll">
                  {quickReplies.map((item) => (
                    <div
                      key={item.id}
                      className="p-2.5 rounded-lg bg-white dark:bg-[#1E2A31] border border-slate-200/80 dark:border-slate-700/80 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-semibold font-mono text-[#0B6E5C] dark:text-[#7CD7C3]">
                          /{item.shortcut}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-700 dark:text-slate-300 break-words">
                          {item.text}
                        </div>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void copyText(item.text, item.id)}
                          aria-label={`Copy /${item.shortcut}`}
                          title="Copy"
                          className="p-1.5 rounded-md text-slate-400 hover:text-[#0B6E5C] cursor-pointer"
                        >
                          {copiedId === item.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteQuickReply(me.uid, item.id)}
                          aria-label={`Delete /${item.shortcut}`}
                          title="Delete"
                          className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* App Shortcuts & Reach */}
      <div className="px-4 pt-5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        Reach & Shortcuts
      </div>

      <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
        <button
          type="button"
          onClick={onOpenAi}
          className="w-full px-4 py-3 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-[#1E2A31]/70 transition-colors text-left cursor-pointer"
        >
          <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0B6E5C] to-emerald-500 text-white flex items-center justify-center shrink-0">
            <Sparkles className="w-4.5 h-4.5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-[#111B21] dark:text-slate-100">
              Dosti AI Assistant
            </span>
            <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">
              Fast jawab, applications, translation & help
            </span>
          </span>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={onAddStatus}
          className="w-full px-4 py-3 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-[#1E2A31]/70 transition-colors text-left cursor-pointer"
        >
          <span className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0">
            <CircleDashed className="w-4.5 h-4.5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-[#111B21] dark:text-slate-100">
              Post Status Update
            </span>
            <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">
              Share photo, video ya text (24 ghante)
            </span>
          </span>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={onOpenContacts}
          className="w-full px-4 py-3 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-[#1E2A31]/70 transition-colors text-left cursor-pointer"
        >
          <span className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-300 flex items-center justify-center shrink-0">
            <Users className="w-4.5 h-4.5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-[#111B21] dark:text-slate-100">
              Friends & Contacts
            </span>
            <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">
              {contactsCount} saved friend{contactsCount !== 1 ? 's' : ''}
            </span>
          </span>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={onAddFriend}
          className="w-full px-4 py-3 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-[#1E2A31]/70 transition-colors text-left cursor-pointer"
        >
          <span className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
            <UserPlus className="w-4.5 h-4.5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-[#111B21] dark:text-slate-100">
              Add Friend by Number
            </span>
            <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">
              Mobile number search karke friend add karein
            </span>
          </span>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={onNewGroup}
          className="w-full px-4 py-3 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-[#1E2A31]/70 transition-colors text-left cursor-pointer"
        >
          <span className="w-9 h-9 rounded-xl bg-violet-50 dark:bg-violet-950/40 text-violet-600 dark:text-violet-300 flex items-center justify-center shrink-0">
            <Users className="w-4.5 h-4.5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-[#111B21] dark:text-slate-100">
              Create New Group
            </span>
            <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">
              Dosto ko ikatha karke group banayein
            </span>
          </span>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={handleShareInvite}
          className="w-full px-4 py-3 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-[#1E2A31]/70 transition-colors text-left cursor-pointer"
        >
          <span className="w-9 h-9 rounded-xl bg-pink-50 dark:bg-pink-950/40 text-pink-600 dark:text-pink-300 flex items-center justify-center shrink-0">
            {inviteCopied ? (
              <Check className="w-4.5 h-4.5 text-emerald-500" />
            ) : (
              <Share2 className="w-4.5 h-4.5" />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-[#111B21] dark:text-slate-100">
              {inviteCopied ? 'Invite Link Copied!' : 'Share DostiChat Invite'}
            </span>
            <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">
              Dosto ko link bhejein aur DostiChat par bulayein
            </span>
          </span>
          <Copy className="w-4 h-4 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={onToggleDarkMode}
          className="w-full px-4 py-3 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-[#1E2A31]/70 transition-colors text-left cursor-pointer"
        >
          <span className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
            {darkMode ? <Sun className="w-4.5 h-4.5" /> : <Moon className="w-4.5 h-4.5" />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-[#111B21] dark:text-slate-100">
              Theme: {darkMode ? 'Dark Mode' : 'Light Mode'}
            </span>
            <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">
              Tap to switch appearance
            </span>
          </span>
        </button>
      </div>
    </div>
  );
}
