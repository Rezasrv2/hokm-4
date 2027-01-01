import { useCallback, useEffect, useRef, useState } from 'react';
import { Megaphone } from 'lucide-react';
import type {
  GameSettings,
  OnlineRoomView,
  OwnerAnnouncement,
  PlayerCount,
  SavedMatchState,
  ThreePlayerMode,
} from './game/types';
import {
  clearSavedMatch,
  loadSavedMatch,
  loadSettings,
  saveSettings,
} from './utils/storage';
import {
  isPackagedWebViewOrigin,
  onlineClient,
  type SavedOnlineSession,
} from './utils/onlineClient';
import {
  announcementClient,
  type AnnouncementSnapshot,
} from './utils/announcementClient';
import { initInstallTracking } from './utils/installTracker';
import { getThemePalette } from './utils/themeStyles';
import { TitleScreen } from './components/TitleScreen';
import { PlayerCountScreen } from './components/PlayerCountScreen';
import { OnlineLobbyScreen } from './components/OnlineLobbyScreen';
import { SettingsModal } from './components/SettingsModal';
import { RulesModal } from './components/RulesModal';
import { NotificationsModal } from './components/NotificationsModal';
import { NotificationOnboardingModal } from './components/NotificationOnboardingModal';
import { GameTable } from './components/GameTable';

type Screen = 'title' | 'playerCount' | 'onlineLobby' | 'game';

function enterMobileFullscreen() {
  try {
    const isMobileOrTouch =
      window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth <= 920;
    if (!isMobileOrTouch || document.fullscreenElement) return;
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    if (typeof el.requestFullscreen === 'function') {
      el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions).catch(() => {});
    } else if (typeof el.webkitRequestFullscreen === 'function') {
      el.webkitRequestFullscreen();
    }
  } catch {
    // ignore fullscreen restriction errors
  }
}

export default function App() {
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);
  const [savedMatch, setSavedMatch] = useState<SavedMatchState | null>(() =>
    loadSavedMatch()
  );

  const [initialRoomCode] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || '').trim().toUpperCase();
  });

  const [screen, setScreen] = useState<Screen>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('room')) return 'onlineLobby';
    return params.get('autostart') === '1' ? 'game' : 'title';
  });

  const [offlinePlayerCount, setOfflinePlayerCount] = useState<PlayerCount>(() => {
    const p = Number(new URLSearchParams(window.location.search).get('players'));
    return p === 2 || p === 3 || p === 4 || p === 6 ? p : 4;
  });
  const [offlineThreePlayerMode, setOfflineThreePlayerMode] = useState<ThreePlayerMode>(() => {
    const m = new URLSearchParams(window.location.search).get('mode');
    return m === 'jarimeh' ? 'jarimeh' : 'normal';
  });
  const [activeMatchSeed, setActiveMatchSeed] = useState<SavedMatchState | null>(null);
  const [onlineRoom, setOnlineRoom] = useState<OnlineRoomView | null>(null);
  const prevOnlineRoomCodeRef = useRef<string | null>(null);
  const [resumableOnline, setResumableOnline] = useState<SavedOnlineSession | null>(null);
  const [resumingOnline, setResumingOnline] = useState(false);
  const [gameKey, setGameKey] = useState<number>(1);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exitAppPromptOpen, setExitAppPromptOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('openAnnouncements') === '1';
  });
  const [notifOnboardingOpen, setNotifOnboardingOpen] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' || params.get('room')) return false;
    return announcementClient.shouldShowFirstLaunchPrompt();
  });

  useEffect(() => {
    const handleSystemBack = () => {
      if (exitAppPromptOpen) {
        setExitAppPromptOpen(false);
        return;
      }
      if (settingsOpen) {
        setSettingsOpen(false);
        return;
      }
      if (rulesOpen) {
        setRulesOpen(false);
        return;
      }
      if (notificationsOpen) {
        setNotificationsOpen(false);
        return;
      }
      if (notifOnboardingOpen) {
        setNotifOnboardingOpen(false);
        return;
      }
      if (screen === 'game') {
        window.dispatchEvent(new Event('hokm:game-back'));
      } else if (screen === 'title') {
        setExitAppPromptOpen(true);
      } else {
        setScreen('title');
      }
    };
    window.addEventListener('hokm:back', handleSystemBack);
    return () => window.removeEventListener('hokm:back', handleSystemBack);
  }, [screen, exitAppPromptOpen, settingsOpen, rulesOpen, notificationsOpen, notifOnboardingOpen]);

  const [announcementSnap, setAnnouncementSnap] = useState<AnnouncementSnapshot>(() =>
    announcementClient.getSnapshot()
  );
  const [liveToastAnnouncement, setLiveToastAnnouncement] =
    useState<OwnerAnnouncement | null>(null);
  const liveToastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const audio = musicAudioRef.current;
    if (!audio) return;
    audio.volume = Math.min(1, Math.max(0, settings.musicVolume));
    if (screen === 'game' && settings.musicEnabled) {
      void audio.play().catch(() => {
        // Mobile browsers may require a fresh user gesture before playback.
      });
    } else {
      audio.pause();
      audio.currentTime = 0;
    }
  }, [settings.musicEnabled, settings.musicTrack, settings.musicVolume, screen]);

  useEffect(() => {
    return initInstallTracking();
  }, []);

  useEffect(() => {
    announcementClient.start();
    const unsubSnap = announcementClient.subscribe((snap) => {
      setAnnouncementSnap(snap);
    });
    const unsubLive = announcementClient.onLiveAnnouncement((ann) => {
      setLiveToastAnnouncement(ann);
      if (liveToastTimerRef.current !== null) {
        window.clearTimeout(liveToastTimerRef.current);
      }
      liveToastTimerRef.current = window.setTimeout(() => {
        liveToastTimerRef.current = null;
        setLiveToastAnnouncement(null);
      }, 6500);
    });

    const openAnnHandler = () => {
      setLiveToastAnnouncement(null);
      setNotificationsOpen(true);
    };
    window.__hokmOpenAnnouncements = openAnnHandler;
    window.addEventListener('hokm:open-announcements', openAnnHandler);

    const swMessageHandler = (event: MessageEvent) => {
      if (event.data && (event.data as { type?: string }).type === 'OPEN_ANNOUNCEMENTS') {
        openAnnHandler();
      }
    };
    if (typeof navigator !== 'undefined' && navigator.serviceWorker) {
      navigator.serviceWorker.addEventListener('message', swMessageHandler);
    }

    return () => {
      unsubSnap();
      unsubLive();
      if (window.__hokmOpenAnnouncements === openAnnHandler) {
        delete window.__hokmOpenAnnouncements;
      }
      window.removeEventListener('hokm:open-announcements', openAnnHandler);
      if (typeof navigator !== 'undefined' && navigator.serviceWorker) {
        navigator.serviceWorker.removeEventListener('message', swMessageHandler);
      }
      if (liveToastTimerRef.current !== null) {
        window.clearTimeout(liveToastTimerRef.current);
      }
    };
  }, []);

  const handleEnterOnlineGame = useCallback((room: OnlineRoomView) => {
    enterMobileFullscreen();
    setActiveMatchSeed(null);
    setResumableOnline(null);
    if (prevOnlineRoomCodeRef.current !== room.roomCode) {
      prevOnlineRoomCodeRef.current = room.roomCode;
      setGameKey((k) => k + 1);
    }
    setOnlineRoom(room);
    setOfflinePlayerCount(room.playerCount);
    setOfflineThreePlayerMode(room.threePlayerMode ?? 'normal');
    setScreen('game');
  }, []);

  // Automatic same-tab / APK reconnect on startup, plus checking resumable online rooms on title
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('room') || params.get('autostart') === '1') return;

    const tabSession = onlineClient.getTabSession();
    const lastSession = onlineClient.getSavedLastSession();
    const autoTarget =
      tabSession || (isPackagedWebViewOrigin() ? lastSession : null);

    let cancelled = false;
    const initOnlineRecovery = async () => {
      if (autoTarget) {
        setResumingOnline(true);
        const restored = await onlineClient.reconnectSavedSession(autoTarget);
        if (cancelled) return;
        setResumingOnline(false);
        if (restored) {
          if (restored.started && restored.game) {
            handleEnterOnlineGame(restored);
          } else {
            setScreen('onlineLobby');
          }
          return;
        }
      }

      if (lastSession) {
        const exists = await onlineClient.verifyRoomExists(lastSession.roomCode);
        if (cancelled) return;
        if (exists) {
          setResumableOnline(lastSession);
        } else {
          onlineClient.clearSavedSession();
          setResumableOnline(null);
        }
      }
    };

    void initOnlineRecovery();
    return () => {
      cancelled = true;
    };
  }, [handleEnterOnlineGame]);

  useEffect(() => {
    if (screen === 'title' || screen === 'playerCount' || screen === 'onlineLobby') {
      document.body.dataset.state = 'title';
      setSavedMatch(loadSavedMatch());
    }
    if (screen === 'title') {
      const last = onlineClient.getSavedLastSession();
      if (!last) {
        setResumableOnline(null);
      } else if (last.role === 'host') {
        setResumableOnline(last);
      } else {
        void onlineClient.verifyRoomExists(last.roomCode, last.hostAddress).then((ok) => {
          setResumableOnline(ok ? last : null);
          if (!ok) onlineClient.clearSavedSession();
        });
      }
    }
  }, [screen]);

  const handleResumeOnlineGame = useCallback(async () => {
    const target = resumableOnline || onlineClient.getSavedLastSession();
    if (!target || resumingOnline) return;
    setResumingOnline(true);
    const restored = await onlineClient.reconnectSavedSession(target);
    setResumingOnline(false);
    if (restored) {
      if (restored.started && restored.game) {
        handleEnterOnlineGame(restored);
      } else {
        setScreen('onlineLobby');
      }
    } else {
      setResumableOnline(null);
      setScreen('onlineLobby');
    }
  }, [resumableOnline, resumingOnline, handleEnterOnlineGame]);

  const handleUpdateSettings = useCallback((next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
  }, []);

  const handleOpenPlayerCount = useCallback(() => {
    setScreen('playerCount');
  }, []);

  const handleSelectOfflineCount = useCallback(
    (count: PlayerCount, threePlayerMode: ThreePlayerMode = 'normal') => {
      enterMobileFullscreen();
      clearSavedMatch();
      setSavedMatch(null);
      setActiveMatchSeed(null);
      setOnlineRoom(null);
      setOfflinePlayerCount(count);
      setOfflineThreePlayerMode(count === 3 ? threePlayerMode : 'normal');
      setGameKey((k) => k + 1);
      setScreen('game');
    },
    []
  );

  const handleContinueGame = useCallback(() => {
    const latest = loadSavedMatch();
    if (!latest) return;
    enterMobileFullscreen();
    setOnlineRoom(null);
    setOfflinePlayerCount(latest.playerCount ?? 4);
    setOfflineThreePlayerMode(latest.threePlayerMode ?? 'normal');
    setActiveMatchSeed(latest);
    setGameKey((k) => k + 1);
    setScreen('game');
  }, []);

  const handleExitToMenu = useCallback(() => {
    if (onlineRoom) {
      onlineClient.leaveRoomToMenu();
      setResumableOnline(onlineClient.getSavedLastSession());
    }
    setOnlineRoom(null);
    setSavedMatch(loadSavedMatch());
    setScreen('title');
  }, [onlineRoom]);

  const handleToggleMusic = useCallback(() => {
    handleUpdateSettings({
      ...settings,
      musicEnabled: !settings.musicEnabled,
    });
  }, [settings, handleUpdateSettings]);

  const palette = getThemePalette(settings.themeColor);

  return (
    <div className="w-full h-dvh overflow-hidden">
      <audio ref={musicAudioRef} src={settings.musicTrack === 'stay' ? '/media/Hans-Zimmer-S.T.A.Y.mp3' : '/media/pixtammusic_14050902_205049857.mp3'} loop preload="auto" />
      {screen === 'title' && (
        <TitleScreen
          hasSavedMatch={Boolean(savedMatch)}
          resumableOnlineRoomCode={resumableOnline?.roomCode ?? null}
          resumingOnline={resumingOnline}
          unreadAnnouncementCount={announcementSnap.unreadCount}
          themeColor={settings.themeColor}
          onStartNewGame={handleOpenPlayerCount}
          onOpenOnlineLobby={() => setScreen('onlineLobby')}
          onResumeOnlineGame={handleResumeOnlineGame}
          onContinueGame={handleContinueGame}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenRules={() => setRulesOpen(true)}
          onOpenNotifications={() => setNotificationsOpen(true)}
        />
      )}

      {screen === 'playerCount' && (
        <PlayerCountScreen
          themeColor={settings.themeColor}
          onSelectCount={handleSelectOfflineCount}
          onBackHome={() => setScreen('title')}
        />
      )}

      {screen === 'onlineLobby' && (
        <OnlineLobbyScreen
          initialRoomCode={initialRoomCode}
          themeColor={settings.themeColor}
          onEnterGame={handleEnterOnlineGame}
          onBackHome={() => setScreen('title')}
        />
      )}

      {screen === 'game' && (
        <GameTable
          key={gameKey}
          settings={settings}
          playerCount={onlineRoom ? onlineRoom.playerCount : offlinePlayerCount}
          threePlayerMode={
            onlineRoom ? (onlineRoom.threePlayerMode ?? 'normal') : offlineThreePlayerMode
          }
          initialSavedMatch={activeMatchSeed}
          initialOnlineRoom={onlineRoom}
          unreadAnnouncementCount={announcementSnap.unreadCount}
          onExitToMenu={handleExitToMenu}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenRules={() => setRulesOpen(true)}
          onOpenNotifications={() => setNotificationsOpen(true)}
          onToggleMusic={handleToggleMusic}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {rulesOpen && (
        <RulesModal
          themeColor={settings.themeColor}
          onClose={() => setRulesOpen(false)}
        />
      )}

      {notificationsOpen && (
        <NotificationsModal
          themeColor={settings.themeColor}
          announcements={announcementSnap.announcements}
          unreadIds={announcementSnap.unreadIds}
          permissionStatus={announcementSnap.permissionStatus}
          onClose={() => setNotificationsOpen(false)}
        />
      )}

      {notifOnboardingOpen && (
        <NotificationOnboardingModal
          themeColor={settings.themeColor}
          onComplete={() => setNotifOnboardingOpen(false)}
        />
      )}

      {exitAppPromptOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="app-exit-confirm-title"
          data-testid="app-exit-confirm"
        >
          <div className={`w-full max-w-[340px] rounded-2xl border-2 ${palette.frameBorder} bg-gradient-to-b from-[#1a1611] to-[#0e0b08] p-5 text-center shadow-2xl`}>
            <h2 id="app-exit-confirm-title" className={`mb-3 text-lg font-extrabold ${palette.accentText}`}>
              خروج کامل از بازی
            </h2>
            <p className="mb-5 text-sm leading-7 text-white/90">
              آیا مطمئن هستی می‌خواهی کاملاً از بازی خارج شوی؟
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setExitAppPromptOpen(false)}
                className="rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-sm font-bold text-white"
              >
                خیر
              </button>
              <button
                type="button"
                onClick={() => {
                  setExitAppPromptOpen(false);
                  window.HokmNativeHotspot?.exitApp?.();
                  if (!window.HokmNativeHotspot?.exitApp && window.close) {
                    window.close();
                  }
                }}
                className="rounded-xl border border-rose-300/40 bg-gradient-to-b from-rose-600 to-rose-700 px-4 py-3 text-sm font-bold text-white"
              >
                بله
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Live Incoming Owner Announcement Banner */}
      {liveToastAnnouncement && !notificationsOpen && (
        <button
          type="button"
          data-testid="live-announcement-toast"
          onClick={() => {
            setLiveToastAnnouncement(null);
            setNotificationsOpen(true);
          }}
          className={`fixed top-[max(14px,env(safe-area-inset-top))] right-4 left-4 sm:left-auto sm:right-6 sm:max-w-[380px] z-[60] rounded-2xl bg-[#19130c]/98 border-2 ${palette.frameBorder} ${palette.frameGlow} px-3.5 py-2.5 text-right text-white shadow-2xl flex items-start gap-2.5 animate-card-in cursor-pointer`}
        >
          <span className="w-8 h-8 rounded-full bg-red-500/20 border border-red-400/60 flex items-center justify-center shrink-0 mt-0.5">
            <Megaphone className="w-4 h-4 text-red-400" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />
              <span className={`text-xs font-extrabold truncate ${palette.accentText}`}>
                {liveToastAnnouncement.title}
              </span>
            </div>
            <p className="text-[11px] text-white/90 line-clamp-2 leading-snug mt-0.5">
              {liveToastAnnouncement.body}
            </p>
          </div>
        </button>
      )}
    </div>
  );
}
