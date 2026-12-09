import React, { useEffect, useRef, useState } from 'react';
import {
  Video,
  Keyboard,
  Calendar as CalendarIcon,
  Plus,
  Link2,
  Clock,
  Settings,
  Copy,
  Check,
  Sparkles,
  History,
  Trash2,
  Pencil,
  Download,
  Film,
  ArrowRight,
  Shield,
  Globe,
  MonitorDown,
  LogOut,
  User as UserIcon,
  Smartphone,
  Home,
  Share2,
  Lock,
} from 'lucide-react';
import { MeetSphereLogo } from './MeetSphereLogo';
import { CalendarView } from './CalendarView';
import { ScheduleModal } from './ScheduleModal';
import { SettingsModal } from './SettingsModal';
import { HistoryDetailModal } from './HistoryDetailModal';
import { MobileAppModal } from './MobileAppModal';
import {
  MeetingHistoryRecord,
  ScheduledMeeting,
  UserProfile,
} from '../types/meetsphere';
import {
  CANONICAL_PUBLIC_URL,
  apiUrl,
  buildMeetingShareUrl,
  extractJoinTarget,
  formatDuration,
  formatMeetingTimeRange,
  getInitials,
  resolveEffectiveShareBase,
  safeJson,
  shareOrCopyInvite,
} from '../utils/storage';

interface DashboardProps {
  profile: UserProfile;
  onUpdateProfile: (profile: UserProfile) => void;
  onEnterLobby: (code: string, title?: string, serverOrigin?: string, password?: string) => void;
  onLogout: () => void;
}

type NavTab = 'meetings' | 'calendar' | 'history';

export const Dashboard: React.FC<DashboardProps> = ({
  profile,
  onUpdateProfile,
  onEnterLobby,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<NavTab>('meetings');
  const [meetings, setMeetings] = useState<ScheduledMeeting[]>([]);
  const [history, setHistory] = useState<MeetingHistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [joinInput, setJoinInput] = useState('');
  const [joinError, setJoinError] = useState('');

  const [menuOpen, setMenuOpen] = useState(false);
  const [laterMeeting, setLaterMeeting] = useState<ScheduledMeeting | null>(null);
  const [copiedLater, setCopiedLater] = useState(false);

  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleDate, setScheduleDate] = useState<Date | undefined>(undefined);
  const [editingMeeting, setEditingMeeting] = useState<ScheduledMeeting | null>(null);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileAppOpen, setMobileAppOpen] = useState(false);
  const [selectedHistory, setSelectedHistory] = useState<MeetingHistoryRecord | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [lanBaseUrl, setLanBaseUrl] = useState<string | null>(null);
  const [publicUrl, setPublicUrl] = useState<string | null>(null);
  const [canonicalUrl, setCanonicalUrl] = useState<string>(CANONICAL_PUBLIC_URL);
  const [namedTunnelConfigured, setNamedTunnelConfigured] = useState<boolean>(false);
  const [tunnelBusy, setTunnelBusy] = useState(false);
  const [installPromptEvent, setInstallPromptEvent] = useState<any>(null);
  const [desktopInstallerUrl, setDesktopInstallerUrl] = useState<string | null>(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const menuRef = useRef<HTMLDivElement>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  const fetchDashboardData = async () => {
    try {
      setError('');
      const resp = await fetch(apiUrl('/api/meetings', profile.serverUrl));
      const data = await safeJson<{
        meetings?: ScheduledMeeting[];
        history?: MeetingHistoryRecord[];
        error?: string;
      }>(resp);
      if (!resp.ok) throw new Error(data?.error || 'Unable to load meetings.');
      setMeetings(data.meetings || []);
      setHistory(data.history || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach MeetSphere server.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchDashboardData();
    fetch(apiUrl('/api/server-info', profile.serverUrl))
      .then((r) => (r.ok ? r.json() : null))
      .then((info) => {
        if (info?.lanUrls?.length) setLanBaseUrl(info.lanUrls[0]);
        if (info?.publicUrl) setPublicUrl(info.publicUrl);
        if (info?.canonicalUrl) setCanonicalUrl(info.canonicalUrl);
        if (typeof info?.namedTunnelConfigured === 'boolean') {
          setNamedTunnelConfigured(info.namedTunnelConfigured);
        }
      })
      .catch(() => {});

    if (!window.meetsphereDesktop?.isDesktop) {
      fetch(apiUrl('/api/downloads', profile.serverUrl))
        .then((r) => (r.ok ? r.json() : null))
        .then((dl) => {
          if (dl?.installerUrl) setDesktopInstallerUrl(dl.installerUrl);
        })
        .catch(() => {});
    }
  }, [profile.serverUrl]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(e);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => {
      clearInterval(timer);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleStartInstantMeeting = async () => {
    setMenuOpen(false);
    try {
      const resp = await fetch(apiUrl('/api/meetings', profile.serverUrl), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `${profile.name}'s Instant Meeting`,
          organizer: profile.name,
          status: 'instant',
          waitingRoomEnabled: false,
        }),
      });
      if (!resp.ok) throw new Error('Could not create meeting');
      const created = await safeJson<ScheduledMeeting>(resp);
      onEnterLobby(created.code, created.title, undefined, created.password);
    } catch {
      const fallbackCode = `${Math.random().toString(36).slice(2, 5)}-${Math.random()
        .toString(36)
        .slice(2, 6)}-${Math.random().toString(36).slice(2, 5)}`;
      onEnterLobby(fallbackCode, `${profile.name}'s Meeting`);
    }
  };

  const handleCreateForLater = async () => {
    setMenuOpen(false);
    try {
      const resp = await fetch(apiUrl('/api/meetings', profile.serverUrl), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'MeetSphere Sync',
          organizer: profile.name,
          status: 'scheduled',
        }),
      });
      if (!resp.ok) throw new Error('Could not create meeting link');
      const created = await safeJson<ScheduledMeeting>(resp);
      setLaterMeeting(created);
      void fetchDashboardData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate link.');
    }
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError('');
    const target = extractJoinTarget(joinInput);
    if (!target) {
      setJoinError('Enter a valid meeting code (e.g. prd-sync-402) or invite URL.');
      return;
    }
    onEnterLobby(target.code, undefined, target.serverOrigin, target.password);
  };

  const handleDeleteMeeting = async (id: string) => {
    await fetch(apiUrl(`/api/meetings/${id}`, profile.serverUrl), { method: 'DELETE' });
    setMeetings((prev) => prev.filter((m) => m.id !== id));
  };

  const handleDeleteHistory = async (id: string) => {
    await fetch(apiUrl(`/api/history/${id}`, profile.serverUrl), { method: 'DELETE' });
    setHistory((prev) => prev.filter((h) => h.id !== id));
  };

  const getShareableJoinUrl = (code: string, password?: string) => {
    const base = resolveEffectiveShareBase({
      namedTunnelConfigured,
      canonicalUrl,
      serverUrl: profile.serverUrl,
      publicUrl,
      lanUrl: lanBaseUrl,
    });
    return buildMeetingShareUrl(code, password, base);
  };

  const togglePublicTunnel = async () => {
    setTunnelBusy(true);
    setError('');
    try {
      const endpoint = publicUrl ? '/api/tunnel/stop' : '/api/tunnel/start';
      const resp = await fetch(apiUrl(endpoint, profile.serverUrl), { method: 'POST' });
      const data = await safeJson<{ publicUrl?: string | null; error?: string }>(resp);
      if (!resp.ok) throw new Error(data?.error || 'Could not start online link.');
      setPublicUrl(data.publicUrl || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create online public link.');
    } finally {
      setTunnelBusy(false);
    }
  };

  const [sharedItemId, setSharedItemId] = useState<string | null>(null);

  const handleShareMeeting = async (m: {
    id?: string;
    code: string;
    title: string;
    password?: string;
  }) => {
    await shareOrCopyInvite({
      title: m.title,
      code: m.code,
      password: m.password,
      shareUrl: getShareableJoinUrl(m.code, m.password),
    });
    setSharedItemId(m.id || m.code);
    setTimeout(() => setSharedItemId(null), 2200);
  };

  const copyLink = async (code: string, password?: string) => {
    await navigator.clipboard.writeText(getShareableJoinUrl(code, password));
    setCopiedLater(true);
    setTimeout(() => setCopiedLater(false), 2000);
  };

  const upcomingMeetings = meetings.filter(
    (m) => new Date(m.startTime).getTime() + m.durationMinutes * 60000 >= Date.now() - 3600000
  );

  return (
    <div className="min-h-[100dvh] bg-[#161B21] text-white flex animate-stage-enter">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden md:flex flex-col items-center justify-between w-[68px] py-5 border-r border-[#262F3A] bg-[#161B21] shrink-0 sticky top-0 h-[100dvh]">
        <div className="flex flex-col items-center gap-6">
          <button
            type="button"
            onClick={() => setActiveTab('meetings')}
            aria-label="MeetSphere Home"
            className="focus:outline-none hover:scale-105 transition-transform"
          >
            <svg width="36" height="36" viewBox="0 0 36 36" fill="none" aria-hidden="true">
              <circle cx="18" cy="18" r="17" fill="#15E8D8" />
              <polygon points="14.2,11.8 25.2,18 14.2,24.2" fill="#161B21" />
            </svg>
          </button>

          <nav aria-label="Dashboard primary rail" className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('meetings')}
              title="Meetings"
              aria-label="Meetings"
              className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-all ${
                activeTab === 'meetings'
                  ? 'bg-[#15E8D8]/15 text-[#15E8D8]'
                  : 'text-[#8A96A3] hover:bg-[#1E252C] hover:text-white'
              }`}
            >
              <Home className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={handleStartInstantMeeting}
              title="Start Instant Meeting"
              aria-label="Start Instant Meeting"
              className="w-11 h-11 rounded-2xl flex items-center justify-center text-[#8A96A3] hover:bg-[#1E252C] hover:text-[#15E8D8] transition-all"
            >
              <Video className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('calendar')}
              title="Calendar"
              aria-label="Calendar"
              className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-all ${
                activeTab === 'calendar'
                  ? 'bg-[#15E8D8]/15 text-[#15E8D8]'
                  : 'text-[#8A96A3] hover:bg-[#1E252C] hover:text-white'
              }`}
            >
              <CalendarIcon className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              title="Recent History"
              aria-label="Recent History"
              className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-all ${
                activeTab === 'history'
                  ? 'bg-[#15E8D8]/15 text-[#15E8D8]'
                  : 'text-[#8A96A3] hover:bg-[#1E252C] hover:text-white'
              }`}
            >
              <History className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setMobileAppOpen(true)}
              title="Mobile App (QR)"
              aria-label="Mobile App"
              className="w-11 h-11 rounded-2xl flex items-center justify-center text-[#8A96A3] hover:bg-[#1E252C] hover:text-[#15E8D8] transition-all"
            >
              <Smartphone className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              title="Settings"
              aria-label="Settings"
              className="w-11 h-11 rounded-2xl flex items-center justify-center text-[#8A96A3] hover:bg-[#1E252C] hover:text-white transition-all"
            >
              <Settings className="w-5 h-5" />
            </button>
          </nav>
        </div>

        <button
          type="button"
          onClick={onLogout}
          title="Sign out"
          aria-label="Sign out"
          className="w-11 h-11 rounded-2xl flex items-center justify-center text-[#8A96A3] hover:bg-[#FF5A5F]/15 hover:text-[#FF8A8E] transition-all"
        >
          <LogOut className="w-5 h-5" />
        </button>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-[#161B21]/95 backdrop-blur-sm border-b border-[#262F3A]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-8">
            <button
              type="button"
              onClick={() => setActiveTab('meetings')}
              className="text-left focus:outline-none"
            >
              <MeetSphereLogo />
            </button>

            <nav aria-label="Dashboard navigation" className="hidden md:flex items-center gap-1">
              <button
                type="button"
                onClick={() => setActiveTab('meetings')}
                className={`px-3.5 py-2 rounded-xl text-sm font-medium transition-colors ${
                  activeTab === 'meetings'
                    ? 'bg-[#15E8D8]/15 text-[#15E8D8]'
                    : 'text-[#8A96A3] hover:bg-[#1E252C] hover:text-white'
                }`}
              >
                Meetings
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('calendar')}
                className={`px-3.5 py-2 rounded-xl text-sm font-medium transition-colors ${
                  activeTab === 'calendar'
                    ? 'bg-[#15E8D8]/15 text-[#15E8D8]'
                    : 'text-[#8A96A3] hover:bg-[#1E252C] hover:text-white'
                }`}
              >
                Calendar
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className={`px-3.5 py-2 rounded-xl text-sm font-medium transition-colors ${
                  activeTab === 'history'
                    ? 'bg-[#15E8D8]/15 text-[#15E8D8]'
                    : 'text-[#8A96A3] hover:bg-[#1E252C] hover:text-white'
                }`}
              >
                Recent History
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-3 sm:gap-4">
            {!profile.serverUrl && (
              <button
                type="button"
                disabled={tunnelBusy}
                onClick={() => void togglePublicTunnel()}
                title={
                  publicUrl
                    ? `Online Public Link active: ${publicUrl}`
                    : 'Create an HTTPS public link so anyone on any network can join'
                }
                className={`hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs transition-colors cursor-pointer ${
                  publicUrl
                    ? 'border-[#15E8D8]/40 bg-[#15E8D8]/15 text-[#15E8D8]'
                    : 'border-[#2D3743] bg-[#1E252C] text-[#8A96A3] hover:border-[#15E8D8] hover:text-[#15E8D8]'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                {tunnelBusy
                  ? 'Going online...'
                  : publicUrl
                    ? 'Online Link Active'
                    : 'Enable Online Link'}
              </button>
            )}

            {profile.serverUrl && (
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                title="Configure Signaling Server URL for cross-PC meetings"
                className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#2D3743] bg-[#1E252C] text-xs text-[#8A96A3] hover:border-[#15E8D8] hover:text-[#15E8D8] transition-colors"
              >
                <Globe className="w-3.5 h-3.5 text-[#15E8D8]" />
                {profile.serverUrl.replace(/^https?:\/\//, '')}
              </button>
            )}

            {installPromptEvent && (
              <button
                type="button"
                onClick={async () => {
                  installPromptEvent.prompt();
                  await installPromptEvent.userChoice;
                  setInstallPromptEvent(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#15E8D8]/15 text-[#15E8D8] text-xs font-medium hover:bg-[#15E8D8]/25"
              >
                <MonitorDown className="w-3.5 h-3.5" />
                Install App
              </button>
            )}

            {!installPromptEvent && desktopInstallerUrl && (
              <a
                href={apiUrl(desktopInstallerUrl, profile.serverUrl)}
                download="MeetSphere Setup 1.0.0.exe"
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#2D3743] bg-[#1E252C] text-[#15E8D8] text-xs font-medium hover:border-[#15E8D8] transition-colors"
              >
                <MonitorDown className="w-3.5 h-3.5" />
                Get PC App
              </a>
            )}

            <button
              type="button"
              onClick={() => setMobileAppOpen(true)}
              title="Open or install MeetSphere Mobile App (Android / iOS)"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#2D3743] bg-[#1E252C] text-white text-xs font-medium hover:border-[#15E8D8] transition-colors"
            >
              <Smartphone className="w-3.5 h-3.5 text-[#15E8D8]" />
              Mobile App
            </button>

            <span className="hidden sm:inline-block text-sm text-[#8A96A3]">
              {now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} •{' '}
              {now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}
            </span>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Settings"
              title="Settings"
              className="md:hidden p-2 rounded-xl text-[#8A96A3] hover:bg-[#1E252C] hover:text-white transition-colors"
            >
              <Settings className="w-5 h-5" />
            </button>

            <div className="relative" ref={accountMenuRef}>
              <button
                type="button"
                onClick={() => setAccountMenuOpen((o) => !o)}
                title={`${profile.name} (${profile.email})`}
                className="flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-full border border-[#2D3743] bg-[#1E252C] hover:border-[#15E8D8] transition-colors cursor-pointer"
              >
                {profile.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt={profile.name}
                    className="w-7 h-7 rounded-full object-cover"
                  />
                ) : (
                  <span
                    style={{ backgroundColor: profile.avatarColor }}
                    className="w-7 h-7 rounded-full text-white text-xs font-semibold flex items-center justify-center"
                  >
                    {getInitials(profile.name)}
                  </span>
                )}
                <span className="hidden sm:inline text-sm font-medium text-white">
                  {profile.name.split(' ')[0]}
                </span>
              </button>

              {accountMenuOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-[#1E252C] border border-[#2D3743] shadow-2xl py-3 z-30 animate-modal-in">
                  <div className="px-4 pb-3 border-b border-[#2D3743] flex items-center gap-3">
                    {profile.avatarUrl ? (
                      <img
                        src={profile.avatarUrl}
                        alt={profile.name}
                        className="w-10 h-10 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <span
                        style={{ backgroundColor: profile.avatarColor }}
                        className="w-10 h-10 rounded-full text-white text-sm font-semibold flex items-center justify-center shrink-0"
                      >
                        {getInitials(profile.name)}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">
                        {profile.name}
                      </p>
                      <p className="text-xs text-[#8A96A3] truncate">{profile.email}</p>
                      <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-[#15E8D8]/15 text-[10px] font-medium text-[#15E8D8]">
                        {profile.provider === 'google'
                          ? 'Google Account'
                          : profile.provider === 'google-local'
                            ? 'Google (Local)'
                            : profile.provider === 'guest'
                              ? 'Guest Session'
                              : 'MeetSphere Account'}
                      </span>
                    </div>
                  </div>

                  <div className="pt-1.5 px-1.5 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        setSettingsOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-white hover:bg-[#252E37] text-left"
                    >
                      <UserIcon className="w-4 h-4 text-[#8A96A3]" />
                      Profile & settings
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onLogout();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-[#FF8A8E] hover:bg-[#FF5A5F]/15 text-left font-medium"
                    >
                      <LogOut className="w-4 h-4" />
                      Sign out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Mobile Nav Row */}
        <div className="flex md:hidden border-t border-[#262F3A] px-4 py-1.5 gap-2 bg-[#161B21]">
          {(['meetings', 'calendar', 'history'] as NavTab[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`flex-1 py-1.5 rounded-xl text-xs font-medium capitalize transition-colors ${
                activeTab === tab ? 'bg-[#15E8D8]/15 text-[#15E8D8]' : 'text-[#8A96A3]'
              }`}
            >
              {tab === 'history' ? 'History' : tab}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-10">
        {error && (
          <div className="mb-6 rounded-xl border border-[#FF5A5F]/40 bg-[#FF5A5F]/15 px-4 py-3 text-sm text-[#FF8A8E] flex items-center justify-between">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void fetchDashboardData()}
              className="font-medium underline"
            >
              Retry
            </button>
          </div>
        )}

        {activeTab === 'meetings' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start animate-stage-enter">
            {/* Left Primary Action Column */}
            <div className="lg:col-span-6 space-y-6 sm:space-y-7 pt-1 sm:pt-6">
              <div className="space-y-3">
                <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#15E8D8]">
                  MeetSphere • Bring Everyone Together
                </p>
                <h1 className="text-2xl sm:text-4xl font-semibold tracking-tight text-white leading-[1.18]">
                  Video meetings designed for clear, focused collaboration.
                </h1>
                <p className="text-sm sm:text-base text-[#8A96A3] leading-relaxed max-w-xl">
                  Start an instant meeting, schedule ahead with calendar invites, or join directly
                  with a meeting code or link.
                </p>
              </div>

              {/* Action Row: New Meeting + Join Input */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <div className="relative" ref={menuRef}>
                  <button
                    type="button"
                    onClick={() => setMenuOpen((o) => !o)}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl bg-[#15E8D8] text-[#0B1418] text-sm font-semibold hover:bg-[#12CFC0] active:scale-[0.98] shadow-sm transition-all duration-150 cursor-pointer"
                  >
                    <Video className="w-4 h-4" />
                    New meeting
                  </button>

                  {menuOpen && (
                    <div className="absolute left-0 mt-2 w-64 rounded-2xl bg-[#1E252C] border border-[#2D3743] shadow-2xl py-1.5 z-20 animate-modal-in">
                      <button
                        type="button"
                        onClick={handleCreateForLater}
                        className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-white hover:bg-[#252E37] text-left"
                      >
                        <Link2 className="w-4 h-4 text-[#8A96A3]" />
                        Create a meeting for later
                      </button>
                      <button
                        type="button"
                        onClick={handleStartInstantMeeting}
                        className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-white hover:bg-[#252E37] text-left"
                      >
                        <Plus className="w-4 h-4 text-[#15E8D8]" />
                        Start an instant meeting
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setEditingMeeting(null);
                          setScheduleDate(undefined);
                          setScheduleOpen(true);
                        }}
                        className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-white hover:bg-[#252E37] text-left"
                      >
                        <CalendarIcon className="w-4 h-4 text-[#8A96A3]" />
                        Schedule in calendar
                      </button>
                    </div>
                  )}
                </div>

                <form onSubmit={handleJoinSubmit} className="flex-1 flex items-center gap-2">
                  <div className="relative flex-1">
                    <Keyboard className="w-4 h-4 text-[#8A96A3] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={joinInput}
                      onChange={(e) => {
                        setJoinInput(e.target.value);
                        if (joinError) setJoinError('');
                      }}
                      placeholder="Enter a code or link"
                      aria-label="Enter a meeting code or link"
                      className="w-full pl-10 pr-3.5 py-3 rounded-xl border border-[#2D3743] bg-[#1E252C] text-sm text-white placeholder:text-[#6E7A87] focus:border-[#15E8D8] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!joinInput.trim()}
                    className="px-4 py-3 rounded-xl text-sm font-semibold text-[#15E8D8] hover:bg-[#15E8D8]/15 disabled:text-[#6E7A87] disabled:hover:bg-transparent transition-colors"
                  >
                    Join
                  </button>
                </form>
              </div>

              {joinError && <p className="text-xs text-[#FF8A8E]">{joinError}</p>}

              {laterMeeting && (
                <div className="rounded-xl border border-[#15E8D8]/30 bg-[#15E8D8]/10 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#15E8D8]">
                        Here is your meeting link &amp; password
                      </p>
                      <p className="text-sm font-mono text-white mt-0.5 break-all">
                        {getShareableJoinUrl(laterMeeting.code, laterMeeting.password)}
                      </p>
                      {laterMeeting.password && (
                        <p className="text-xs text-[#8A96A3] mt-1 inline-flex items-center gap-1.5">
                          <Lock className="w-3 h-3 text-[#15E8D8]" />
                          Password: <span className="font-mono text-white font-semibold">{laterMeeting.password}</span>
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void copyLink(laterMeeting.code, laterMeeting.password)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1E252C] border border-[#2D3743] text-xs font-medium text-white hover:border-[#15E8D8]"
                      >
                        {copiedLater ? (
                          <Check className="w-3.5 h-3.5 text-[#15E8D8]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copiedLater ? 'Copied' : 'Copy'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleShareMeeting(laterMeeting)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1E252C] border border-[#2D3743] text-xs font-medium text-[#15E8D8] hover:border-[#15E8D8]"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        {sharedItemId === (laterMeeting.id || laterMeeting.code) ? 'Shared!' : 'Share'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onEnterLobby(
                            laterMeeting.code,
                            laterMeeting.title,
                            undefined,
                            laterMeeting.password
                          )
                        }
                        className="px-3 py-1.5 rounded-xl bg-[#15E8D8] text-[#0B1418] text-xs font-semibold hover:bg-[#12CFC0]"
                      >
                        Join now
                      </button>
                    </div>
                  </div>
                  {!profile.serverUrl && !publicUrl && (
                    <div className="pt-2 border-t border-[#15E8D8]/20 flex flex-wrap items-center justify-between gap-2 text-xs text-[#8A96A3]">
                      <span>Inviting someone outside your Wi-Fi?</span>
                      <button
                        type="button"
                        disabled={tunnelBusy}
                        onClick={() => void togglePublicTunnel()}
                        className="font-medium text-[#15E8D8] hover:underline"
                      >
                        {tunnelBusy ? 'Creating HTTPS link...' : 'Create Online Public Link'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="pt-4 border-t border-[#262F3A] flex flex-wrap items-center gap-6 text-sm text-[#8A96A3]">
                <button
                  type="button"
                  onClick={() => {
                    setEditingMeeting(null);
                    setScheduleDate(undefined);
                    setScheduleOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 text-[#15E8D8] font-medium hover:underline"
                >
                  <CalendarIcon className="w-4 h-4" />
                  Schedule a meeting
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('calendar')}
                  className="inline-flex items-center gap-1 text-[#8A96A3] hover:text-white"
                >
                  Open full calendar <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setMobileAppOpen(true)}
                  className="inline-flex items-center gap-1.5 text-[#15E8D8] font-medium hover:underline sm:hidden"
                >
                  <Smartphone className="w-4 h-4" />
                  Mobile App
                </button>
              </div>
            </div>

            {/* Right Column: Upcoming Meetings + Recent History */}
            <div className="lg:col-span-6 space-y-6">
              {/* Upcoming Meetings */}
              <section className="rounded-2xl border border-[#2D3743] bg-[#1E252C] overflow-hidden">
                <div className="px-5 py-4 border-b border-[#2D3743] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#15E8D8]" />
                    <h2 className="text-sm font-semibold text-white">Upcoming meetings</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMeeting(null);
                      setScheduleDate(undefined);
                      setScheduleOpen(true);
                    }}
                    className="text-xs font-medium text-[#15E8D8] hover:underline"
                  >
                    + Schedule
                  </button>
                </div>

                {loading ? (
                  <div className="p-6 text-sm text-[#8A96A3]">Loading schedule...</div>
                ) : upcomingMeetings.length === 0 ? (
                  <div className="p-6 text-sm text-[#8A96A3]">
                    No upcoming meetings scheduled. Click <strong className="text-white">Schedule</strong> to add one to
                    your calendar.
                  </div>
                ) : (
                  <div className="divide-y divide-[#2D3743]">
                    {upcomingMeetings.slice(0, 4).map((m) => (
                      <div
                        key={m.id}
                        className="px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 hover:bg-[#252E37]/60 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-medium text-white truncate">{m.title}</p>
                            {m.waitingRoomEnabled && (
                              <span
                                title="Waiting room enabled"
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#15E8D8]/15 text-[10px] font-medium text-[#15E8D8]"
                              >
                                <Shield className="w-2.5 h-2.5" /> Lobby
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#8A96A3] mt-1">
                            {new Date(m.startTime).toLocaleDateString([], {
                              weekday: 'short',
                              month: 'short',
                              day: 'numeric',
                            })}{' '}
                            • {formatMeetingTimeRange(m.startTime, m.durationMinutes)} •{' '}
                            <span className="font-mono text-[#15E8D8]/90">{m.code}</span>
                            {m.password && (
                              <span className="ml-2 font-mono text-[#E2E8F0]">
                                • PIN: {m.password}
                              </span>
                            )}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleShareMeeting(m)}
                            title="Share invite link & password"
                            className="p-2 rounded-xl text-[#8A96A3] hover:bg-[#252E37] hover:text-[#15E8D8]"
                          >
                            {sharedItemId === m.id ? (
                              <Check className="w-4 h-4 text-[#15E8D8]" />
                            ) : (
                              <Share2 className="w-4 h-4" />
                            )}
                          </button>
                          <a
                            href={apiUrl(`/api/meetings/${m.code}/ics`, profile.serverUrl)}
                            download={`meetsphere-${m.code}.ics`}
                            title="Export to Calendar (.ics)"
                            className="p-2 rounded-xl text-[#8A96A3] hover:bg-[#252E37] hover:text-white"
                          >
                            <Download className="w-4 h-4" />
                          </a>
                          <button
                            type="button"
                            onClick={() => onEnterLobby(m.code, m.title, undefined, m.password)}
                            className="px-3.5 py-1.5 rounded-xl bg-[#15E8D8] text-[#0B1418] text-xs font-semibold hover:bg-[#12CFC0] transition-colors"
                          >
                            Join
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Recent Meeting History Preview */}
              <section className="rounded-2xl border border-[#2D3743] bg-[#1E252C] overflow-hidden">
                <div className="px-5 py-4 border-b border-[#2D3743] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <History className="w-4 h-4 text-[#8A96A3]" />
                    <h2 className="text-sm font-semibold text-white">
                      Recent meeting history
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('history')}
                    className="text-xs font-medium text-[#15E8D8] hover:underline"
                  >
                    View all
                  </button>
                </div>

                {history.length === 0 ? (
                  <div className="p-6 text-sm text-[#8A96A3]">
                    Completed meetings, recordings, and AI summaries will appear here.
                  </div>
                ) : (
                  <div className="divide-y divide-[#2D3743]">
                    {history.slice(0, 3).map((item) => (
                      <div
                        key={item.id}
                        className="px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 hover:bg-[#252E37]/60 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white truncate">
                            {item.title}
                          </p>
                          <p className="text-xs text-[#8A96A3] mt-1">
                            {new Date(item.startedAt).toLocaleDateString([], {
                              month: 'short',
                              day: 'numeric',
                            })}{' '}
                            • {formatDuration(item.durationSeconds)} •{' '}
                            {item.participants.length} participant(s)
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedHistory(item)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#2D3743] bg-[#161B21] text-xs font-medium text-[#15E8D8] hover:border-[#15E8D8] shrink-0"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          {item.hasRecording ? 'Summary & Video' : 'AI Summary'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {activeTab === 'calendar' && (
          <div className="animate-stage-enter">
            <CalendarView
              meetings={meetings}
              onJoinMeeting={(code) => {
                const found = meetings.find((m) => m.code === code);
                onEnterLobby(code, found?.title);
              }}
              onScheduleAtDate={(date) => {
                setEditingMeeting(null);
                setScheduleDate(date);
                setScheduleOpen(true);
              }}
              onEditMeeting={(meeting) => {
                setEditingMeeting(meeting);
                setScheduleOpen(true);
              }}
              onDeleteMeeting={(id) => void handleDeleteMeeting(id)}
            />
          </div>
        )}

        {activeTab === 'history' && (
          <div className="space-y-4 animate-stage-enter">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold text-white">Recent meeting history</h2>
                <p className="text-sm text-[#8A96A3] mt-0.5">
                  Review transcripts, AI-generated summaries, and locally saved recordings.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#2D3743] bg-[#1E252C] overflow-hidden divide-y divide-[#2D3743]">
              {history.length === 0 ? (
                <div className="p-10 text-center text-sm text-[#8A96A3]">
                  No past meetings recorded yet.
                </div>
              ) : (
                history.map((item) => (
                  <div
                    key={item.id}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#252E37]/60"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                        <span className="text-xs font-mono text-[#8A96A3] bg-[#161B21] border border-[#2D3743] px-2 py-0.5 rounded">
                          {item.code}
                        </span>
                        {item.hasRecording && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#15E8D8] bg-[#15E8D8]/15 px-2 py-0.5 rounded-full">
                            <Film className="w-3 h-3" /> Recorded
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#8A96A3]">
                        {new Date(item.startedAt).toLocaleString([], {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}{' '}
                        • Duration: {formatDuration(item.durationSeconds)} • Participants:{' '}
                        {item.participants.join(', ')}
                      </p>
                      {item.summary?.overview && (
                        <p className="text-xs text-[#8A96A3] line-clamp-1 pt-0.5">
                          {item.summary.overview}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setSelectedHistory(item)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#15E8D8]/15 text-[#15E8D8] text-xs font-medium hover:bg-[#15E8D8]/25"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Open summary
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteHistory(item.id)}
                        aria-label="Delete history entry"
                        className="p-2 rounded-xl text-[#8A96A3] hover:text-[#FF8A8E] hover:bg-[#FF5A5F]/15"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </main>
      </div>

      {scheduleOpen && (
        <ScheduleModal
          initialDate={scheduleDate}
          editingMeeting={editingMeeting}
          organizerName={profile.name}
          onClose={() => {
            setScheduleOpen(false);
            setEditingMeeting(null);
          }}
          onSaved={() => void fetchDashboardData()}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          profile={profile}
          onSave={onUpdateProfile}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {selectedHistory && (
        <HistoryDetailModal
          record={selectedHistory}
          onClose={() => setSelectedHistory(null)}
        />
      )}

      {mobileAppOpen && (
        <MobileAppModal
          serverUrl={profile.serverUrl}
          onClose={() => setMobileAppOpen(false)}
        />
      )}
    </div>
  );
};
