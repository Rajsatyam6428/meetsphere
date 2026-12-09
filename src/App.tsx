import React, { useCallback, useEffect, useState } from 'react';
import { Socket } from 'socket.io-client';
import { AuthScreen } from './components/AuthScreen';
import { Dashboard } from './components/Dashboard';
import { PreJoinLobby } from './components/PreJoinLobby';
import { MeetingRoom } from './components/MeetingRoom';
import { AuthUser, UserProfile, VirtualBackgroundMode } from './types/meetsphere';
import { CameraFacingMode } from './utils/cameraSwitch';
import {
  apiUrl,
  extractJoinTarget,
  getAuthToken,
  getDefaultProfile,
  saveProfile,
  setAuthToken,
} from './utils/storage';

declare global {
  interface Window {
    meetsphereDesktop?: {
      isDesktop: boolean;
      platform: string;
      getServerPort: () => Promise<number>;
      onDeepLink: (cb: (url: string) => void) => () => void;
    };
  }
}

type AppView =
  | { stage: 'dashboard' }
  | { stage: 'lobby'; code: string; title?: string; serverOrigin?: string; password?: string }
  | {
      stage: 'room';
      socket: Socket;
      roomState: any;
      rawStream: MediaStream | null;
      muted: boolean;
      videoOff: boolean;
      noiseSuppression: boolean;
      virtualBackground: VirtualBackgroundMode;
      facingMode?: CameraFacingMode;
      mirrorLocal?: boolean;
      serverOrigin?: string;
    };

export function App() {
  const [profile, setProfile] = useState<UserProfile>(() => getDefaultProfile());
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [guestMode, setGuestMode] = useState<boolean>(false);
  const [pendingJoin, setPendingJoin] = useState<{
    code: string;
    password?: string;
    serverOrigin?: string;
  } | null>(null);
  const [view, setView] = useState<AppView>({ stage: 'dashboard' });
  const [exitNotice, setExitNotice] = useState<string | null>(null);

  const applyAuthenticatedUser = useCallback((user: AuthUser) => {
    setAuthUser(user);
    setGuestMode(false);
    setProfile((prev) => {
      const next: UserProfile = {
        ...prev,
        userId: user.userId,
        name: user.name,
        email: user.email,
        avatarColor: user.avatarColor || prev.avatarColor,
        avatarUrl: user.avatarUrl || '',
        provider: user.provider || 'password',
      };
      saveProfile(next);
      return next;
    });
  }, []);

  // Check existing session token or OAuth ?authToken= callback, plus join links
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const authTokenParam = params.get('authToken');
    const joinParam = params.get('join');
    const pwdParam = params.get('pwd') || undefined;
    const serverParam = params.get('server') || undefined;

    if (authTokenParam) {
      setAuthToken(authTokenParam);
      params.delete('authToken');
      const cleaned = params.toString();
      window.history.replaceState(
        {},
        '',
        cleaned ? `${window.location.pathname}?${cleaned}` : window.location.pathname
      );
    }

    if (joinParam) {
      const target = extractJoinTarget(joinParam);
      if (target) {
        const joinTarget = {
          code: target.code,
          password: pwdParam || target.password,
          serverOrigin: serverParam || target.serverOrigin,
        };
        setPendingJoin(joinTarget);
        setView({ stage: 'lobby', ...joinTarget });
      }
    }

    const token = authTokenParam || getAuthToken();
    if (!token) {
      setAuthChecking(false);
    } else {
      fetch(apiUrl('/api/auth/me', profile.serverUrl), {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then(async (r) => {
          if (!r.ok) throw new Error('Invalid session');
          return r.json();
        })
        .then((data) => {
          if (data?.user) {
            applyAuthenticatedUser(data.user);
          } else {
            setAuthToken(null);
          }
        })
        .catch(() => {
          setAuthToken(null);
        })
        .finally(() => {
          setAuthChecking(false);
        });
    }

    if (window.meetsphereDesktop?.onDeepLink) {
      return window.meetsphereDesktop.onDeepLink((deepUrl) => {
        const target = extractJoinTarget(deepUrl);
        if (target) {
          setPendingJoin(target);
          setView({
            stage: 'lobby',
            code: target.code,
            serverOrigin: target.serverOrigin,
          });
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUpdateProfile = (updated: UserProfile) => {
    setProfile(updated);
    saveProfile(updated);
    const token = getAuthToken();
    if (token && authUser) {
      fetch(apiUrl('/api/auth/me', updated.serverUrl), {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: updated.name,
          avatarColor: updated.avatarColor,
        }),
      }).catch(() => {});
    }
  };

  const handleAuthenticated = ({ token, user }: { token: string; user: AuthUser }) => {
    setAuthToken(token);
    applyAuthenticatedUser(user);
    if (pendingJoin) {
      setView({ stage: 'lobby', ...pendingJoin });
    }
  };

  const handleLogout = async () => {
    const token = getAuthToken();
    if (token) {
      await fetch(apiUrl('/api/auth/logout', profile.serverUrl), {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    setAuthToken(null);
    setAuthUser(null);
    setGuestMode(false);
    setPendingJoin(null);
    setView({ stage: 'dashboard' });
  };

  const handleEnterLobby = (
    code: string,
    title?: string,
    serverOrigin?: string,
    password?: string
  ) => {
    setExitNotice(null);
    if (window.location.protocol.startsWith('http')) {
      const nextUrl = `${window.location.pathname}?join=${encodeURIComponent(code)}`;
      window.history.replaceState({}, '', nextUrl);
    }
    setView({ stage: 'lobby', code, title, serverOrigin, password });
  };

  const handleBackToDashboard = (notice?: string) => {
    if (window.location.protocol.startsWith('http')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    setPendingJoin(null);
    setView({ stage: 'dashboard' });
    if (notice) {
      setExitNotice(notice);
      window.setTimeout(() => setExitNotice(null), 5000);
    }
  };

  if (authChecking) {
    return (
      <div className="min-h-[100dvh] bg-[#161B21] flex items-center justify-center text-sm text-[#8A96A3]">
        Loading MeetSphere...
      </div>
    );
  }

  if (!authUser && !guestMode) {
    return (
      <AuthScreen
        serverUrl={profile.serverUrl}
        pendingJoinCode={pendingJoin?.code || null}
        onAuthenticated={handleAuthenticated}
        onContinueAsGuest={
          pendingJoin
            ? () => {
                setGuestMode(true);
                setProfile((prev) => ({ ...prev, provider: 'guest' }));
              }
            : undefined
        }
        onUpdateServerUrl={(url) => handleUpdateProfile({ ...profile, serverUrl: url })}
      />
    );
  }

  if (view.stage === 'lobby') {
    return (
      <PreJoinLobby
        code={view.code}
        initialTitle={view.title}
        initialPassword={view.password}
        serverOrigin={view.serverOrigin}
        profile={profile}
        onUpdateProfile={handleUpdateProfile}
        onBack={() => handleBackToDashboard()}
        onAdmitted={(setup) =>
          setView({
            stage: 'room',
            ...setup,
          })
        }
      />
    );
  }

  if (view.stage === 'room') {
    return (
      <MeetingRoom
        socket={view.socket}
        initialRoomState={view.roomState}
        initialRawStream={view.rawStream}
        initialMuted={view.muted}
        initialVideoOff={view.videoOff}
        initialNoiseSuppression={view.noiseSuppression}
        initialVirtualBg={view.virtualBackground}
        initialFacingMode={view.facingMode}
        initialMirrorLocal={view.mirrorLocal}
        serverOrigin={view.serverOrigin}
        profile={profile}
        onUpdateProfile={handleUpdateProfile}
        onExitToDashboard={handleBackToDashboard}
      />
    );
  }

  return (
    <>
      {exitNotice && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 rounded-xl bg-[#1E252C] border border-[#2D3743] text-white px-5 py-3 text-sm shadow-xl animate-popover-up">
          {exitNotice}
        </div>
      )}
      <Dashboard
        profile={profile}
        onUpdateProfile={handleUpdateProfile}
        onEnterLobby={handleEnterLobby}
        onLogout={() => void handleLogout()}
      />
    </>
  );
}

export default App;
