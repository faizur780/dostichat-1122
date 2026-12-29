import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  CircleDashed,
  Loader2,
  MessageSquare,
  Moon,
  Phone,
  Search,
  Sparkles,
  Store,
  Sun,
  UserPlus,
  Users,
} from 'lucide-react';
import { AddFriendModal } from './components/AddFriendModal';
import { AiChatPanel } from './components/AiChatPanel';
import { AuthScreen } from './components/AuthScreen';
import { Avatar } from './components/Avatar';
import { CallModal, type ActiveCallLaunch } from './components/CallModal';
import { CallsSidebar } from './components/CallsSidebar';
import { ChatPanel } from './components/ChatPanel';
import { DoostChatLogo } from './components/DoostChatLogo';
import { ErrorBoundary } from './components/ErrorBoundary';
import { NewGroupModal } from './components/NewGroupModal';
import { ProfileModal } from './components/ProfileSetupModal';
import { StatusComposerModal } from './components/StatusComposerModal';
import { StatusSidebar } from './components/StatusSidebar';
import { StatusViewerModal } from './components/StatusViewerModal';
import { ToolsSidebar } from './components/ToolsSidebar';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import { formatTimeShort } from './lib/validation';
import {
  subscribeCallHistory,
  subscribeIncomingCalls,
} from './services/callService';
import {
  fetchUserPrivate,
  removeContact,
  startOrOpenDirectChat,
  updateOnlinePresence,
} from './services/chatService';
import { fetchFriendStatuses, subscribeMyStatuses } from './services/statusService';
import type {
  CallSession,
  CallType,
  Contact,
  InboxItem,
  StatusGroup,
  StatusUpdate,
  UserPrivate,
} from './types/chat';

type SidebarView = 'chats' | 'calls' | 'updates' | 'tools' | 'contacts';
type ChatFilter = 'all' | 'unread' | 'groups' | 'contacts' | 'non_contacts';

function MainApp() {
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserPrivate | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);

  const [inbox, setInbox] = useState<InboxItem[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [aiActive, setAiActive] = useState(false);

  const [sidebarView, setSidebarView] = useState<SidebarView>('chats');
  const [chatFilter, setChatFilter] = useState<ChatFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddFriend, setShowAddFriend] = useState(false);
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [showProfileEdit, setShowProfileEdit] = useState(false);
  const [activeCall, setActiveCall] = useState<ActiveCallLaunch | null>(null);
  const [callHistory, setCallHistory] = useState<CallSession[]>([]);
  const [myStatuses, setMyStatuses] = useState<StatusUpdate[]>([]);
  const [friendStatusGroups, setFriendStatusGroups] = useState<StatusGroup[]>([]);
  const [loadingStatuses, setLoadingStatuses] = useState(false);
  const [showStatusComposer, setShowStatusComposer] = useState(false);
  const [statusViewer, setStatusViewer] = useState<{
    groups: StatusGroup[];
    initialIndex: number;
  } | null>(null);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('dostichat_theme') === 'dark';
    } catch {
      return false;
    }
  });

  // Sync Tailwind v4 dark mode class
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('dostichat_theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage failures
    }
  }, [darkMode]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (!user) {
        setProfile(null);
        setProfileLoaded(false);
        setInbox([]);
        setContacts([]);
        setActiveConversationId(null);
        setAiActive(false);
        setMyStatuses([]);
        setFriendStatusGroups([]);
        setCallHistory([]);
      }
    });
    return unsub;
  }, []);

  const uid = authUser?.uid;

  // Load owner's private profile
  const reloadProfile = async (userId: string) => {
    try {
      const p = await fetchUserPrivate(userId);
      setProfile(p);
    } finally {
      setProfileLoaded(true);
    }
  };

  useEffect(() => {
    if (!authReady || !uid) return;
    setProfileLoaded(false);
    void reloadProfile(uid);
  }, [authReady, uid]);

  // Real online/offline presence sync on visibility & lifecycle
  useEffect(() => {
    if (!uid || !profile) return;
    void updateOnlinePresence(uid, true);

    const handleVisibility = () => {
      void updateOnlinePresence(uid, document.visibilityState === 'visible');
    };
    const handleBeforeUnload = () => {
      void updateOnlinePresence(uid, false);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      void updateOnlinePresence(uid, false);
    };
  }, [uid, profile?.uid]);

  // Subscribe to owner's inbox list (bounded to 60 conversations)
  useEffect(() => {
    if (!authReady || !uid || !profile) return;
    const q = query(
      collection(db, 'users', uid, 'inbox'),
      orderBy('lastMessageAt', 'desc'),
      limit(60),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setInbox(snap.docs.map((d) => d.data() as InboxItem));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/inbox`);
      },
    );
    return unsub;
  }, [authReady, uid, profile?.uid]);

  // Subscribe to owner's saved contacts (bounded to 100)
  useEffect(() => {
    if (!authReady || !uid || !profile) return;
    const q = query(collection(db, 'users', uid, 'contacts'), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as Contact)
          .sort((a, b) => a.displayName.localeCompare(b.displayName));
        setContacts(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/contacts`);
      },
    );
    return unsub;
  }, [authReady, uid, profile?.uid]);

  // Listen globally for incoming audio/video calls
  useEffect(() => {
    if (!authReady || !uid || !profile) return;
    const unsub = subscribeIncomingCalls(uid, (incoming) => {
      if (!incoming) return;
      setActiveCall((current) => {
        if (current) return current;
        return {
          mode: 'incoming',
          callType: incoming.callType,
          conversationId: incoming.conversationId,
          peer: {
            uid: incoming.callerId,
            displayName: incoming.callerName,
            photoURL: incoming.callerPhoto,
          },
          incomingSession: incoming,
        };
      });
    });
    return unsub;
  }, [authReady, uid, profile?.uid]);

  // Subscribe to owner's call history (outgoing + incoming merged)
  useEffect(() => {
    if (!authReady || !uid || !profile) return;
    return subscribeCallHistory(uid, setCallHistory);
  }, [authReady, uid, profile?.uid]);

  // Subscribe to owner's own 24-hour statuses
  useEffect(() => {
    if (!authReady || !uid || !profile) return;
    return subscribeMyStatuses(uid, setMyStatuses);
  }, [authReady, uid, profile?.uid]);

  const refreshFriendStatuses = async (targetContacts: Contact[], myUid: string) => {
    setLoadingStatuses(true);
    try {
      const groups = await fetchFriendStatuses(targetContacts, myUid);
      setFriendStatusGroups(groups);
    } finally {
      setLoadingStatuses(false);
    }
  };

  // Load friends' statuses when opening Updates tab or when contacts list updates
  useEffect(() => {
    if (!authReady || !uid || !profile) return;
    if (sidebarView === 'updates' || friendStatusGroups.length === 0) {
      void refreshFriendStatuses(contacts, uid);
    }
  }, [authReady, uid, profile?.uid, sidebarView, contacts.length]);

  const hasUnviewedStatus = useMemo(
    () => friendStatusGroups.some((g) => g.hasUnviewed),
    [friendStatusGroups],
  );

  const missedCallsCount = useMemo(
    () =>
      callHistory.filter(
        (c) =>
          c.calleeId === uid && (c.status === 'missed' || c.status === 'declined'),
      ).length,
    [callHistory, uid],
  );

  const activeInboxItem = useMemo(
    () => inbox.find((item) => item.conversationId === activeConversationId) || null,
    [inbox, activeConversationId],
  );

  const contactUidSet = useMemo(
    () => new Set(contacts.map((c) => c.contactUid)),
    [contacts],
  );

  const unreadChatCount = useMemo(
    () => inbox.filter((item) => (item.unreadCount || 0) > 0).length,
    [inbox],
  );

  const nonContactCount = useMemo(
    () =>
      inbox.filter(
        (item) =>
          item.type === 'direct' &&
          Boolean(item.peerUid) &&
          !contactUidSet.has(item.peerUid),
      ).length,
    [inbox, contactUidSet],
  );

  const filteredInbox = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return inbox.filter((item) => {
      if (sidebarView === 'chats') {
        if (chatFilter === 'unread' && (item.unreadCount || 0) <= 0) return false;
        if (chatFilter === 'groups' && item.type !== 'group') return false;
        if (
          chatFilter === 'contacts' &&
          !(item.type === 'direct' && contactUidSet.has(item.peerUid))
        ) {
          return false;
        }
        if (
          chatFilter === 'non_contacts' &&
          !(
            item.type === 'direct' &&
            Boolean(item.peerUid) &&
            !contactUidSet.has(item.peerUid)
          )
        ) {
          return false;
        }
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.lastMessageText.toLowerCase().includes(q)
      );
    });
  }, [inbox, sidebarView, chatFilter, contactUidSet, searchQuery]);

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.displayName.toLowerCase().includes(q) ||
        c.phoneDisplay.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q),
    );
  }, [contacts, searchQuery]);

  const totalUnread = useMemo(
    () => inbox.reduce((sum, item) => sum + (item.unreadCount || 0), 0),
    [inbox],
  );

  const handleSignOut = async () => {
    if (uid) await updateOnlinePresence(uid, false);
    await signOut(auth);
  };

  const handleStartChatWithContact = async (contact: Contact) => {
    if (!profile) return;
    const dmId = await startOrOpenDirectChat(profile, {
      uid: contact.contactUid,
      displayName: contact.displayName,
      photoURL: contact.photoURL,
      username: contact.username,
      bio: contact.bio,
    });
    setAiActive(false);
    setActiveConversationId(dmId);
    setSidebarView('chats');
  };

  const handleStartContactCall = async (callType: CallType, contact: Contact) => {
    if (!profile) return;
    const dmId = await startOrOpenDirectChat(profile, {
      uid: contact.contactUid,
      displayName: contact.displayName,
      photoURL: contact.photoURL,
      username: contact.username,
      bio: contact.bio,
    });
    setActiveCall({
      mode: 'outgoing',
      callType,
      conversationId: dmId,
      peer: {
        uid: contact.contactUid,
        displayName: contact.displayName,
        photoURL: contact.photoURL,
      },
    });
  };

  const handleReplyToStatusAuthor = async (author: {
    uid: string;
    displayName: string;
    photoURL: string;
  }) => {
    if (!profile) return;
    const contact = contacts.find((c) => c.contactUid === author.uid);
    const dmId = await startOrOpenDirectChat(profile, {
      uid: author.uid,
      displayName: contact?.displayName || author.displayName,
      photoURL: contact?.photoURL || author.photoURL,
      username: contact?.username || '',
      bio: contact?.bio || '',
    });
    setAiActive(false);
    setActiveConversationId(dmId);
    setSidebarView('chats');
  };

  const openMyStatusViewer = () => {
    if (!profile || myStatuses.length === 0) return;
    const myGroup: StatusGroup = {
      authorId: profile.uid,
      authorName: profile.displayName,
      authorPhoto: profile.photoURL,
      items: myStatuses,
      latestAt: myStatuses[myStatuses.length - 1]?.createdAt?.toMillis() || Date.now(),
      hasUnviewed: false,
    };
    setStatusViewer({ groups: [myGroup], initialIndex: 0 });
  };

  const openFriendStatusViewer = (authorId: string) => {
    const idx = friendStatusGroups.findIndex((g) => g.authorId === authorId);
    if (idx >= 0) {
      setStatusViewer({ groups: friendStatusGroups, initialIndex: idx });
    }
  };

  // Loading gate
  if (!authReady || (authUser && !profileLoaded)) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center bg-[#F4F6F5] dark:bg-[#0B141A] gap-3">
        <Loader2 className="w-7 h-7 animate-spin text-[#0B6E5C]" />
        <div className="text-sm font-medium text-slate-600 dark:text-slate-400">
          Loading DostiChat…
        </div>
      </div>
    );
  }

  // Signed-out screen
  if (!authUser) {
    return <AuthScreen />;
  }

  // First-time onboarding (register mobile number & username)
  if (!profile) {
    return (
      <ProfileModal
        mode="onboarding"
        uid={authUser.uid}
        email={authUser.email || ''}
        phoneFromAuth={authUser.phoneNumber || ''}
        defaultName={authUser.displayName || ''}
        defaultPhoto={authUser.photoURL || ''}
        existingProfile={null}
        onSaved={() => void reloadProfile(authUser.uid)}
        onSignOut={handleSignOut}
      />
    );
  }

  return (
    <div className="h-[100dvh] w-full flex bg-[#F4F6F5] dark:bg-[#0B141A] overflow-hidden">
      {/* Desktop Left Navigation Rail */}
      <nav
        aria-label="Primary navigation"
        className="hidden md:flex w-[64px] shrink-0 bg-[#F0F3F2] dark:bg-[#0D161C] border-r border-slate-200 dark:border-slate-800 flex-col items-center justify-between py-4"
      >
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => setSidebarView('chats')}
            aria-label="DostiChat Home"
            className="mb-3 rounded-2xl focus-visible:outline-2 focus-visible:outline-[#0B6E5C] cursor-pointer transition-transform hover:scale-[1.04]"
          >
            <DoostChatLogo variant="rail" />
          </button>

          <button
            type="button"
            onClick={() => {
              setAiActive(false);
              setSidebarView('chats');
            }}
            aria-label="Chats"
            title="Chats"
            className={`relative w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              !aiActive && sidebarView === 'chats'
                ? 'bg-[#D7EFE9] dark:bg-[#0B6E5C]/35 text-[#0B6E5C] dark:text-[#7CD7C3]'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
          >
            <MessageSquare className="w-5 h-5" />
            {totalUnread > 0 && (
              <span className="absolute top-1 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#0B6E5C] text-white text-[10px] font-semibold flex items-center justify-center font-mono tabular-nums">
                {totalUnread > 99 ? '99+' : totalUnread}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setAiActive(false);
              setSidebarView('calls');
            }}
            aria-label="Calls"
            title="Calls"
            className={`relative w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              !aiActive && sidebarView === 'calls'
                ? 'bg-[#D7EFE9] dark:bg-[#0B6E5C]/35 text-[#0B6E5C] dark:text-[#7CD7C3]'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
          >
            <Phone className="w-5 h-5" />
            {missedCallsCount > 0 && (
              <span className="absolute top-1 right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-red-600 text-white text-[10px] font-semibold flex items-center justify-center font-mono tabular-nums">
                {missedCallsCount > 99 ? '99+' : missedCallsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setAiActive(false);
              setSidebarView('updates');
            }}
            aria-label="Updates"
            title="Updates"
            className={`relative w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              !aiActive && sidebarView === 'updates'
                ? 'bg-[#D7EFE9] dark:bg-[#0B6E5C]/35 text-[#0B6E5C] dark:text-[#7CD7C3]'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
          >
            <CircleDashed className="w-5 h-5" />
            {hasUnviewedStatus && (
              <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-[#F0F3F2] dark:ring-[#0D161C]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setAiActive(false);
              setSidebarView('tools');
            }}
            aria-label="Tools"
            title="Tools"
            className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              !aiActive && sidebarView === 'tools'
                ? 'bg-[#D7EFE9] dark:bg-[#0B6E5C]/35 text-[#0B6E5C] dark:text-[#7CD7C3]'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
          >
            <Store className="w-5 h-5" />
          </button>

          <div className="w-7 h-px bg-slate-200 dark:bg-slate-800 my-1" />

          <button
            type="button"
            onClick={() => {
              setAiActive(false);
              setSidebarView('contacts');
            }}
            aria-label="Friends & Contacts"
            title="Friends"
            className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              !aiActive && sidebarView === 'contacts'
                ? 'bg-[#D7EFE9] dark:bg-[#0B6E5C]/35 text-[#0B6E5C] dark:text-[#7CD7C3]'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
          >
            <UserPlus className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveConversationId(null);
              setAiActive(true);
            }}
            aria-label="Dosti AI Assistant"
            title="Dosti AI"
            className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              aiActive
                ? 'bg-gradient-to-br from-[#0B6E5C] to-emerald-500 text-white shadow-sm'
                : 'text-[#0B6E5C] dark:text-[#7CD7C3] hover:bg-[#D7EFE9]/70 dark:hover:bg-[#0B6E5C]/25'
            }`}
          >
            <Sparkles className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            title={darkMode ? 'Light mode' : 'Dark mode'}
            className="w-11 h-11 rounded-xl flex items-center justify-center text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={() => setShowProfileEdit(true)}
            aria-label="Open profile"
            title="Profile & Status"
            className="rounded-full focus-visible:outline-2 focus-visible:outline-[#0B6E5C] cursor-pointer"
          >
            <Avatar
              src={profile.photoURL}
              name={profile.displayName}
              size="sm"
              isOnline
              showPresence
            />
          </button>
        </div>
      </nav>

      {/* Sidebar List Panel */}
      <aside
        className={`${
          activeInboxItem || aiActive ? 'hidden md:flex' : 'flex'
        } w-full md:w-[340px] lg:w-[370px] shrink-0 bg-white dark:bg-[#111B21] border-r border-slate-200 dark:border-slate-800 flex-col h-full`}
      >
        {/* Top Bar */}
        <header className="h-[64px] px-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 text-lg font-semibold tracking-tight text-[#111B21] dark:text-slate-100 whitespace-nowrap shrink-0">
            {sidebarView === 'chats' && <DoostChatLogo variant="inline" />}
            <span>
              {sidebarView === 'chats'
                ? 'DostiChat'
                : sidebarView === 'calls'
                  ? 'Calls'
                  : sidebarView === 'updates'
                    ? 'Updates'
                    : sidebarView === 'tools'
                      ? 'Tools'
                      : 'Friends'}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setShowAddFriend(true)}
              aria-label="Add friend by mobile number"
              title="Add friend"
              className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <UserPlus className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setShowNewGroup(true)}
              aria-label="Create new group"
              title="New group"
              className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Users className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label="Toggle theme"
              className="md:hidden min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setShowProfileEdit(true)}
              aria-label="Open profile"
              className="md:hidden min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer"
            >
              <Avatar src={profile.photoURL} name={profile.displayName} size="xs" />
            </button>
          </div>
        </header>

        {/* Search Input & Chat Filters (hidden on Updates & Tools tabs for clean WhatsApp layout) */}
        {sidebarView !== 'updates' && sidebarView !== 'tools' && (
          <div className="px-3.5 pt-2.5 pb-2 shrink-0 space-y-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  sidebarView === 'contacts'
                    ? 'Filter saved friends…'
                    : sidebarView === 'calls'
                      ? 'Search call history…'
                      : 'Search chats or messages…'
                }
                className="w-full min-h-[40px] pl-10 pr-3 rounded-xl bg-[#F4F6F5] dark:bg-[#1E2A31] text-sm text-[#111B21] dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B6E5C]/30"
              />
            </div>

            {sidebarView === 'chats' && (
              <div
                role="tablist"
                aria-label="Filter chats"
                className="flex items-center gap-1.5 overflow-x-auto quiet-scroll pb-0.5"
              >
                {(
                  [
                    { key: 'all', label: 'All', count: 0 },
                    { key: 'unread', label: 'Unread', count: unreadChatCount },
                    { key: 'groups', label: 'Groups', count: 0 },
                    { key: 'contacts', label: 'Contacts', count: 0 },
                    {
                      key: 'non_contacts',
                      label: 'Non-Contacts',
                      count: nonContactCount,
                    },
                  ] as const
                ).map((tab) => {
                  const active = chatFilter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setChatFilter(tab.key)}
                      className={`shrink-0 px-3 min-h-[30px] rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#D7EFE9] dark:bg-[#0B6E5C]/35 text-[#0B6E5C] dark:text-[#7CD7C3]'
                          : 'bg-[#F4F6F5] dark:bg-[#1E2A31] text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{tab.label}</span>
                      {tab.count > 0 && (
                        <span
                          className={`text-[10px] font-mono tabular-nums font-semibold ${
                            active
                              ? 'text-[#0B6E5C] dark:text-[#7CD7C3]'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {tab.count > 99 ? '99+' : tab.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Scrollable List Body */}
        <div className="flex-1 overflow-y-auto quiet-scroll pb-16 md:pb-2">
          {sidebarView === 'updates' ? (
            <StatusSidebar
              me={profile}
              myStatuses={myStatuses}
              friendGroups={friendStatusGroups}
              loadingFriends={loadingStatuses}
              onAddStatus={() => setShowStatusComposer(true)}
              onOpenMyStatus={openMyStatusViewer}
              onOpenFriendGroup={openFriendStatusViewer}
              onRefresh={() => void refreshFriendStatuses(contacts, profile.uid)}
            />
          ) : sidebarView === 'calls' ? (
            <CallsSidebar
              meUid={profile.uid}
              calls={callHistory}
              contacts={contacts}
              searchQuery={searchQuery}
              onCallback={(callType, conversationId, peer) =>
                setActiveCall({
                  mode: 'outgoing',
                  callType,
                  conversationId,
                  peer,
                })
              }
              onStartContactCall={(callType, contact) =>
                void handleStartContactCall(callType, contact)
              }
              onAddFriend={() => setShowAddFriend(true)}
            />
          ) : sidebarView === 'tools' ? (
            <ToolsSidebar
              me={profile}
              contactsCount={contacts.length}
              darkMode={darkMode}
              onToggleDarkMode={() => setDarkMode((d) => !d)}
              onOpenProfile={() => setShowProfileEdit(true)}
              onOpenAi={() => {
                setActiveConversationId(null);
                setAiActive(true);
              }}
              onAddFriend={() => setShowAddFriend(true)}
              onNewGroup={() => setShowNewGroup(true)}
              onOpenContacts={() => setSidebarView('contacts')}
              onAddStatus={() => setShowStatusComposer(true)}
            />
          ) : sidebarView === 'contacts' ? (
            filteredContacts.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <div className="text-sm font-medium text-[#111B21] dark:text-slate-100">
                  {contacts.length === 0 ? 'No friends saved yet' : 'No matching friends'}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Mobile number search karke friends add karein aur private ya group chat shuru karein.
                </p>
                <button
                  type="button"
                  onClick={() => setShowAddFriend(true)}
                  className="inline-flex items-center gap-2 px-4 min-h-[40px] rounded-xl bg-[#0B6E5C] hover:bg-[#09594A] text-white text-xs font-medium cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  Add by Mobile Number
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredContacts.map((contact) => (
                  <div
                    key={contact.contactUid}
                    className="px-4 py-3 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-[#1E2A31]/70 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => void handleStartChatWithContact(contact)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <Avatar src={contact.photoURL} name={contact.displayName} size="md" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-[#111B21] dark:text-slate-100 truncate">
                          {contact.displayName}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono tabular-nums">
                          {contact.phoneDisplay || (contact.username ? `@${contact.username}` : contact.bio)}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeContact(profile.uid, contact.contactUid)}
                      className="text-[11px] font-medium text-slate-400 hover:text-red-600 dark:hover:text-red-400 px-2 py-1 rounded-lg cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )
          ) : sidebarView === 'chats' && filteredInbox.length === 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {chatFilter === 'all' &&
                (!searchQuery.trim() ||
                  'dosti ai assistant help'.includes(searchQuery.trim().toLowerCase())) && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveConversationId(null);
                      setAiActive(true);
                    }}
                    className={`w-full px-4 py-3 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                      aiActive
                        ? 'bg-[#E6F2EF] dark:bg-[#0B6E5C]/25'
                        : 'hover:bg-slate-50 dark:hover:bg-[#1E2A31]/70'
                    }`}
                  >
                    <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#0B6E5C] via-teal-600 to-emerald-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[14.5px] font-semibold text-[#111B21] dark:text-slate-100 truncate">
                          Dosti AI
                        </span>
                        <span className="text-[10.5px] font-semibold text-[#0B6E5C] dark:text-[#7CD7C3] shrink-0">
                          AI
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 truncate">
                        Sawal poochein • Application, Translate & Help
                      </div>
                    </div>
                  </button>
                )}
              <div className="p-8 text-center space-y-3">
                <div className="text-sm font-medium text-[#111B21] dark:text-slate-100">
                  {chatFilter === 'unread'
                    ? 'No unread chats'
                    : chatFilter === 'groups'
                      ? 'No group chats yet'
                      : chatFilter === 'contacts'
                        ? 'No chats with saved contacts'
                        : chatFilter === 'non_contacts'
                          ? 'No non-contact chats'
                          : 'No friend conversations yet'}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {chatFilter === 'unread'
                    ? 'Sab messages parh liye gaye hain.'
                    : chatFilter === 'groups'
                      ? 'Apna pehla group banayein aur friends ko add karein.'
                      : chatFilter === 'contacts'
                        ? 'Apne saved friends se chat shuru karein.'
                        : chatFilter === 'non_contacts'
                          ? 'Jo log aap ke contacts mein saved nahi un ki chats yahan dikhengi.'
                          : 'Mobile number search karke apna pehla friend add karein aur chat shuru karein.'}
                </p>
                {chatFilter === 'groups' ? (
                  <button
                    type="button"
                    onClick={() => setShowNewGroup(true)}
                    className="inline-flex items-center gap-2 px-4 min-h-[40px] rounded-xl bg-[#0B6E5C] hover:bg-[#09594A] text-white text-xs font-medium cursor-pointer"
                  >
                    <Users className="w-4 h-4" />
                    Create Group
                  </button>
                ) : chatFilter !== 'all' ? (
                  <button
                    type="button"
                    onClick={() => setChatFilter('all')}
                    className="inline-flex items-center gap-2 px-4 min-h-[40px] rounded-xl bg-[#0B6E5C] hover:bg-[#09594A] text-white text-xs font-medium cursor-pointer"
                  >
                    Show All Chats
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowAddFriend(true)}
                    className="inline-flex items-center gap-2 px-4 min-h-[40px] rounded-xl bg-[#0B6E5C] hover:bg-[#09594A] text-white text-xs font-medium cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    Add Friend
                  </button>
                )}
              </div>
            </div>
          ) : filteredInbox.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <div className="text-sm font-medium text-[#111B21] dark:text-slate-100">
                No group chats yet
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Apna pehla group banayein aur friends ko add karein.
              </p>
              <button
                type="button"
                onClick={() => setShowNewGroup(true)}
                className="inline-flex items-center gap-2 px-4 min-h-[40px] rounded-xl bg-[#0B6E5C] hover:bg-[#09594A] text-white text-xs font-medium cursor-pointer"
              >
                <Users className="w-4 h-4" />
                Create Group
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {sidebarView === 'chats' &&
                chatFilter === 'all' &&
                (!searchQuery.trim() ||
                  'dosti ai assistant help'.includes(searchQuery.trim().toLowerCase())) && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveConversationId(null);
                      setAiActive(true);
                    }}
                    className={`w-full px-4 py-3 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                      aiActive
                        ? 'bg-[#E6F2EF] dark:bg-[#0B6E5C]/25'
                        : 'hover:bg-slate-50 dark:hover:bg-[#1E2A31]/70'
                    }`}
                  >
                    <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#0B6E5C] via-teal-600 to-emerald-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[14.5px] font-semibold text-[#111B21] dark:text-slate-100 truncate">
                          Dosti AI
                        </span>
                        <span className="text-[10.5px] font-semibold text-[#0B6E5C] dark:text-[#7CD7C3] shrink-0">
                          AI
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 truncate">
                        Sawal poochein • Application, Translate & Help
                      </div>
                    </div>
                  </button>
                )}
              {filteredInbox.map((item) => {
                const isActive = !aiActive && item.conversationId === activeConversationId;
                const isUnsaved =
                  item.type === 'direct' &&
                  Boolean(item.peerUid) &&
                  !contactUidSet.has(item.peerUid);
                const timeLabel = item.lastMessageAt
                  ? formatTimeShort(item.lastMessageAt.toDate())
                  : '';
                return (
                  <button
                    key={item.conversationId}
                    type="button"
                    onClick={() => {
                      setAiActive(false);
                      setActiveConversationId(item.conversationId);
                    }}
                    className={`w-full px-4 py-3 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#E6F2EF] dark:bg-[#0B6E5C]/25'
                        : 'hover:bg-slate-50 dark:hover:bg-[#1E2A31]/70'
                    }`}
                  >
                    <Avatar
                      src={item.avatarUrl}
                      name={item.title}
                      size="md"
                      isGroup={item.type === 'group'}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="min-w-0 flex items-center gap-1.5">
                          <span className="text-[14.5px] font-semibold text-[#111B21] dark:text-slate-100 truncate">
                            {item.title}
                          </span>
                          {isUnsaved && (
                            <span className="shrink-0 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 text-[9.5px] font-medium leading-none">
                              Unsaved
                            </span>
                          )}
                        </span>
                        <span
                          className={`text-[11px] font-mono tabular-nums shrink-0 ${
                            item.unreadCount > 0
                              ? 'text-[#0B6E5C] dark:text-[#7CD7C3] font-semibold'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {timeLabel}
                        </span>
                      </div>

                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-600 dark:text-slate-400 truncate">
                          {item.lastMessageText ||
                            (item.type === 'group' ? item.subtitle : 'Tap to start chatting')}
                        </span>
                        {item.unreadCount > 0 && (
                          <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#0B6E5C] text-white text-[10.5px] font-semibold flex items-center justify-center font-mono tabular-nums shrink-0">
                            {item.unreadCount > 99 ? '99+' : item.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Mobile Bottom Tab Bar: Chats | Calls | Updates | Tools */}
        <div className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-white/95 dark:bg-[#111B21]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-4">
          <button
            type="button"
            onClick={() => {
              setAiActive(false);
              setSidebarView('chats');
            }}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
              !aiActive && sidebarView === 'chats'
                ? 'text-[#0B6E5C] dark:text-[#7CD7C3]'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <span className="relative">
              <MessageSquare className="w-5 h-5" />
              {totalUnread > 0 && (
                <span className="absolute -top-1 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-[#0B6E5C] text-white text-[9.5px] font-semibold flex items-center justify-center font-mono tabular-nums">
                  {totalUnread > 99 ? '99+' : totalUnread}
                </span>
              )}
            </span>
            Chats
          </button>
          <button
            type="button"
            onClick={() => {
              setAiActive(false);
              setSidebarView('calls');
            }}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
              !aiActive && sidebarView === 'calls'
                ? 'text-[#0B6E5C] dark:text-[#7CD7C3]'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <span className="relative">
              <Phone className="w-5 h-5" />
              {missedCallsCount > 0 && (
                <span className="absolute -top-1 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-red-600 text-white text-[9.5px] font-semibold flex items-center justify-center font-mono tabular-nums">
                  {missedCallsCount > 99 ? '99+' : missedCallsCount}
                </span>
              )}
            </span>
            Calls
          </button>
          <button
            type="button"
            onClick={() => {
              setAiActive(false);
              setSidebarView('updates');
            }}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
              !aiActive && sidebarView === 'updates'
                ? 'text-[#0B6E5C] dark:text-[#7CD7C3]'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <span className="relative">
              <CircleDashed className="w-5 h-5" />
              {hasUnviewedStatus && (
                <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500" />
              )}
            </span>
            Updates
          </button>
          <button
            type="button"
            onClick={() => {
              setAiActive(false);
              setSidebarView('tools');
            }}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer ${
              !aiActive && sidebarView === 'tools'
                ? 'text-[#0B6E5C] dark:text-[#7CD7C3]'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Store className="w-5 h-5" />
            Tools
          </button>
        </div>
      </aside>

      {/* Main Active Chat or Quiet Empty State */}
      <main
        className={`${
          activeInboxItem || aiActive ? 'flex' : 'hidden md:flex'
        } flex-1 min-w-0 h-full`}
      >
        {aiActive ? (
          <AiChatPanel uid={profile.uid} onBack={() => setAiActive(false)} />
        ) : activeInboxItem ? (
          <ChatPanel
            me={profile}
            inboxItem={activeInboxItem}
            contacts={contacts}
            onBack={() => setActiveConversationId(null)}
            onLeftGroup={() => setActiveConversationId(null)}
            onStartCall={(callType, conversationId, peer) =>
              setActiveCall({
                mode: 'outgoing',
                callType,
                conversationId,
                peer,
              })
            }
          />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-10 text-center bg-[#F4F6F5] dark:bg-[#0D1418]">
            <DoostChatLogo variant="showcase" />
            <h2 className="mt-6 text-2xl font-semibold tracking-tight text-[#111B21] dark:text-slate-100">
              {sidebarView === 'calls'
                ? 'DostiChat Calls'
                : sidebarView === 'updates'
                  ? 'DostiChat Updates'
                  : sidebarView === 'tools'
                    ? 'DostiChat Tools'
                    : 'DostiChat for Web & Mobile'}
            </h2>
            <p className="mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {sidebarView === 'calls'
                ? 'Apni recent voice aur video calls dekhein ya kisi friend ko ek click mein call lagayein.'
                : sidebarView === 'updates'
                  ? 'Dosto ke 24-ghante wale status updates dekhein ya apna naya photo, video ya text status share karein.'
                  : sidebarView === 'tools'
                    ? 'Greeting messages, away messages, quick replies, Dosti AI, aur shortcuts yahan manage karein.'
                    : 'Select a chat on the left, add a friend using their mobile number, create a group, or ask Dosti AI for everyday help.'}
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              {sidebarView === 'updates' ? (
                <button
                  type="button"
                  onClick={() => setShowStatusComposer(true)}
                  className="min-h-[44px] px-5 rounded-xl bg-[#0B6E5C] hover:bg-[#09594A] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <CircleDashed className="w-4 h-4" />
                  Post Status Update
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setActiveConversationId(null);
                    setAiActive(true);
                  }}
                  className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-[#0B6E5C] to-emerald-600 hover:from-[#09594A] hover:to-emerald-700 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer shadow-sm"
                >
                  <Sparkles className="w-4 h-4" />
                  Ask Dosti AI
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowAddFriend(true)}
                className="min-h-[44px] px-5 rounded-xl bg-[#0B6E5C] hover:bg-[#09594A] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                Add Friend
              </button>
              <button
                type="button"
                onClick={() => setShowNewGroup(true)}
                className="min-h-[44px] px-5 rounded-xl bg-white dark:bg-[#1E2A31] border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-[#111B21] dark:text-slate-100 text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Users className="w-4 h-4" />
                New Group
              </button>
            </div>
            {profile.phoneNumber && (
              <div className="mt-8 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Your number: {profile.phoneNumber}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Modals */}
      {showAddFriend && (
        <AddFriendModal
          me={profile}
          contacts={contacts}
          onClose={() => setShowAddFriend(false)}
          onOpenChat={(conversationId) => {
            setAiActive(false);
            setActiveConversationId(conversationId);
            setSidebarView('chats');
          }}
        />
      )}

      {showNewGroup && (
        <NewGroupModal
          me={profile}
          contacts={contacts}
          onClose={() => setShowNewGroup(false)}
          onCreated={(conversationId) => {
            setAiActive(false);
            setActiveConversationId(conversationId);
            setSidebarView('chats');
            setChatFilter('groups');
          }}
          onOpenAddFriend={() => {
            setShowNewGroup(false);
            setShowAddFriend(true);
          }}
        />
      )}

      {showProfileEdit && (
        <ProfileModal
          mode="edit"
          uid={profile.uid}
          email={profile.email}
          phoneFromAuth={authUser.phoneNumber || ''}
          defaultName={profile.displayName}
          defaultPhoto={profile.photoURL}
          existingProfile={profile}
          onSaved={() => void reloadProfile(profile.uid)}
          onClose={() => setShowProfileEdit(false)}
          onSignOut={handleSignOut}
        />
      )}

      {activeCall && (
        <CallModal
          me={profile}
          launch={activeCall}
          onClose={() => setActiveCall(null)}
        />
      )}

      {showStatusComposer && (
        <StatusComposerModal
          me={profile}
          onClose={() => setShowStatusComposer(false)}
          onPosted={() => {
            setSidebarView('updates');
          }}
        />
      )}

      {statusViewer && (
        <StatusViewerModal
          me={profile}
          groups={statusViewer.groups}
          initialGroupIndex={statusViewer.initialIndex}
          onClose={() => {
            setStatusViewer(null);
            if (profile) {
              void refreshFriendStatuses(contacts, profile.uid);
            }
          }}
          onDeleted={() => {
            if (profile) {
              void refreshFriendStatuses(contacts, profile.uid);
            }
          }}
          onReplyToAuthor={(author) => void handleReplyToStatusAuthor(author)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
