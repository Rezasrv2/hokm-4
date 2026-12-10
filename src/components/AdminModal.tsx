import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  Download,
  FolderGit2,
  Globe,
  KeyRound,
  Lock,
  LogOut,
  Megaphone,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import type { OwnerAnnouncement, ThemeColor } from '../game/types';
import {
  ANDROID_PACKAGE_ID,
  ANDROID_VERSION_CODE,
  APP_VERSION,
  PREVIOUS_VERSION,
  RELEASE_HIGHLIGHTS_FA,
} from '../game/version';
import { announcementClient, normalizeServerUrl } from '../utils/announcementClient';
import { getLocalInstallSummary } from '../utils/installTracker';
import {
  changeLocalOwnerCredentials,
  hasLocalOwnerSetup,
  setupLocalOwner,
  verifyLocalOwnerLogin,
} from '../utils/localOwnerAuth';
import { isPackagedWebViewOrigin, onlineClient } from '../utils/onlineClient';
import { getThemePalette } from '../utils/themeStyles';

interface ServerStats {
  uptimeSeconds: number;
  connectedSockets: number;
  activeRooms: number;
  activeHumanSeats: number;
  totalRoomsCreated: number;
  totalMatchesStarted: number;
  totalHandsCompleted: number;
  totalTricksPlayed: number;
  matchesByPlayerCount: {
    2: number;
    3: number;
    4: number;
    6: number;
  };
}

interface ProjectPackageInfo {
  currentVersion: string;
  previousVersion: string;
  androidPackageId: string;
  androidVersionCode: number;
  zipFileCount: number;
  androidFileCount: number;
  distBundled: boolean;
  apkReady: boolean;
}

interface AdminModalProps {
  themeColor: ThemeColor;
  onClose: () => void;
}

type AuthMode = 'server' | 'local';

function formatUptime(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h} ساعت و ${m} دقیقه`;
  if (m > 0) return `${m} دقیقه و ${s} ثانیه`;
  return `${s} ثانیه`;
}

function formatShortTime(ts: number): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

export const AdminModal: React.FC<AdminModalProps> = ({ themeColor, onClose }) => {
  const palette = getThemePalette(themeColor);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<AuthMode>(() =>
    isPackagedWebViewOrigin() && !announcementClient.getCentralServerUrl() ? 'local' : 'server'
  );
  const [needsSetup, setNeedsSetup] = useState<boolean>(false);
  const [serverAvailable, setServerAvailable] = useState<boolean>(false);
  const [serverBaseUrl, setServerBaseUrl] = useState<string>(() =>
    isPackagedWebViewOrigin() ? announcementClient.getCentralServerUrl() : ''
  );
  const [centralUrlInput, setCentralUrlInput] = useState<string>(() =>
    announcementClient.getCentralServerUrl()
  );
  const [showCentralConfig, setShowCentralConfig] = useState(false);

  const [adminUser, setAdminUser] = useState<string>('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [downloadPercent, setDownloadPercent] = useState<number>(0);
  const [stats, setStats] = useState<ServerStats | null>(null);
  const [projectInfo, setProjectInfo] = useState<ProjectPackageInfo | null>(null);

  // Broadcast announcement state
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annBusy, setAnnBusy] = useState(false);
  const [annSuccess, setAnnSuccess] = useState<string | null>(null);
  const [announcements, setAnnouncements] = useState<OwnerAnnouncement[]>(
    () => announcementClient.getSnapshot().announcements
  );

  // Change owner credentials state
  const [showChangeCreds, setShowChangeCreds] = useState(false);
  const [currentPassInput, setCurrentPassInput] = useState('');
  const [newUserInput, setNewUserInput] = useState('');
  const [newPassInput, setNewPassInput] = useState('');
  const [newConfirmPassInput, setNewConfirmPassInput] = useState('');
  const [credBusy, setCredBusy] = useState(false);
  const [credSuccess, setCredSuccess] = useState<string | null>(null);

  const localInstall = getLocalInstallSummary();

  const buildServerEndpoint = useCallback(
    (apiPath: string, overrideBase?: string): string => {
      const normalizedPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
      const base = (overrideBase ?? serverBaseUrl).trim().replace(/\/+$/, '');
      if (base) return `${base}${normalizedPath}`;
      if (typeof window !== 'undefined' && !isPackagedWebViewOrigin()) {
        return `${window.location.origin}${normalizedPath}`;
      }
      return normalizedPath;
    },
    [serverBaseUrl]
  );

  const loadProjectStatus = useCallback(
    async (token?: string | null, overrideBase?: string) => {
      const configuredBase = (overrideBase ?? serverBaseUrl).trim();
      const packagedWithoutCentral = isPackagedWebViewOrigin() && !configuredBase;

      if (packagedWithoutCentral) {
        setAuthMode('local');
        setServerAvailable(false);
        setNeedsSetup(!hasLocalOwnerSetup());
        setAnnouncements(announcementClient.getSnapshot().announcements);
        setBusy(false);
        return;
      }

      setBusy(true);
      setErrorMsg(null);
      try {
        const headers: Record<string, string> = {};
        if (token && !token.startsWith('local_owner_')) {
          headers.Authorization = `Bearer ${token}`;
        }
        const res = await fetch(buildServerEndpoint('/api/project/info', configuredBase), {
          headers,
        });
        if (!res.ok) {
          throw new Error('server_unavailable');
        }
        const data = (await res.json()) as {
          ok?: boolean;
          authRequired?: boolean;
          needsSetup?: boolean;
          username?: string;
          stats?: ServerStats;
          projectInfo?: ProjectPackageInfo;
          announcements?: OwnerAnnouncement[];
        };
        if (!data.ok) {
          throw new Error('server_unavailable');
        }

        setAuthMode('server');
        setServerAvailable(true);
        setNeedsSetup(Boolean(data.needsSetup));
        if (data.username) setAdminUser(data.username);
        if (data.projectInfo) setProjectInfo(data.projectInfo);
        if (data.stats) setStats(data.stats);
        if (Array.isArray(data.announcements)) {
          setAnnouncements(data.announcements);
          announcementClient.ingestExternalList(data.announcements);
        }
        if (token && (!data.stats || token.startsWith('local_owner_'))) {
          setAuthToken(null);
        }
        setBusy(false);
      } catch {
        setAuthMode('local');
        setServerAvailable(false);
        setStats(null);
        setNeedsSetup(!hasLocalOwnerSetup());
        setAnnouncements(announcementClient.getSnapshot().announcements);
        if (token && !token.startsWith('local_owner_')) {
          setAuthToken(null);
        }
        setBusy(false);
      }
    },
    [buildServerEndpoint, serverBaseUrl]
  );

  useEffect(() => {
    void loadProjectStatus(authToken);
  }, [authToken, loadProjectStatus]);

  const handleApplyCentralServerUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmed = centralUrlInput.trim();
    if (!trimmed) {
      announcementClient.setCentralServerUrl('');
      setServerBaseUrl('');
      setAuthToken(null);
      setShowCentralConfig(false);
      await loadProjectStatus(null, '');
      return;
    }

    const normalized = normalizeServerUrl(trimmed);
    if (!normalized) {
      setErrorMsg('آدرس سرور معتبر نیست (مثال: https://example.com یا http://192.168.1.5:3000)');
      return;
    }

    announcementClient.setCentralServerUrl(normalized);
    setCentralUrlInput(normalized);
    setServerBaseUrl(normalized);
    setAuthToken(null);
    setShowCentralConfig(false);
    await loadProjectStatus(null, normalized);
  };

  const handleSetupOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (username.trim().length < 3) {
      setErrorMsg('نام کاربری باید حداقل ۳ کاراکتر باشد');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('رمز عبور باید حداقل ۶ کاراکتر باشد');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('رمز عبور و تکرار آن یکسان نیستند');
      return;
    }

    setBusy(true);
    if (authMode === 'local') {
      const res = await setupLocalOwner(username, password);
      if (!res.ok) {
        setErrorMsg(res.error);
        if (res.status === 409) setNeedsSetup(false);
        setBusy(false);
        return;
      }
      setPassword('');
      setConfirmPassword('');
      setNeedsSetup(false);
      setAdminUser(res.username);
      setAuthToken(res.token);
      setAnnouncements(announcementClient.getSnapshot().announcements);
      setBusy(false);
      return;
    }

    try {
      const res = await fetch(buildServerEndpoint('/api/admin/setup'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        token?: string;
        username?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.token) {
        setErrorMsg(data.error || 'خطا در تنظیم حساب مالکیت');
        if (res.status === 409) {
          setNeedsSetup(false);
        }
        setBusy(false);
        return;
      }
      setPassword('');
      setConfirmPassword('');
      setNeedsSetup(false);
      setAdminUser(data.username || username.trim());
      setAuthToken(data.token);
      setBusy(false);
    } catch {
      setErrorMsg('خطا در ارتباط با سرور');
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);

    if (authMode === 'local') {
      const res = await verifyLocalOwnerLogin(username, password);
      if (!res.ok) {
        if (res.needsSetup) {
          setNeedsSetup(true);
          setErrorMsg(null);
        } else {
          setErrorMsg(res.error);
        }
        setBusy(false);
        return;
      }
      setPassword('');
      setAdminUser(res.username);
      setAuthToken(res.token);
      setAnnouncements(announcementClient.getSnapshot().announcements);
      setBusy(false);
      return;
    }

    try {
      const res = await fetch(buildServerEndpoint('/api/admin/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        needsSetup?: boolean;
        token?: string;
        username?: string;
        error?: string;
      };
      if (data.needsSetup) {
        setNeedsSetup(true);
        setErrorMsg(null);
        setBusy(false);
        return;
      }
      if (!res.ok || !data.ok || !data.token) {
        setErrorMsg(data.error || 'نام کاربری یا رمز عبور نادرست است');
        setBusy(false);
        return;
      }
      setPassword('');
      setAdminUser(data.username || username.trim());
      setAuthToken(data.token);
      setBusy(false);
    } catch {
      setErrorMsg('خطا در ارتباط با سرور محلی');
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    const token = authToken;
    setAuthToken(null);
    setStats(null);
    setErrorMsg(null);
    setCredSuccess(null);
    setShowChangeCreds(false);
    if (token && authMode === 'server' && !token.startsWith('local_owner_')) {
      try {
        await fetch(buildServerEndpoint('/api/admin/logout'), {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // ignore
      }
    }
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || annBusy) return;
    setErrorMsg(null);
    setAnnSuccess(null);

    const bodyText = annBody.trim();
    if (bodyText.length < 3) {
      setErrorMsg('متن اعلان نمی‌تواند کمتر از ۳ کاراکتر باشد');
      return;
    }

    setAnnBusy(true);

    if (authMode === 'local') {
      const result = announcementClient.publishLocalAnnouncement(
        annTitle,
        bodyText,
        adminUser || 'مالک بازی'
      );
      if (!result.ok) {
        setErrorMsg(result.error);
        setAnnBusy(false);
        return;
      }
      setAnnTitle('');
      setAnnBody('');
      setAnnouncements(result.announcements);
      setAnnSuccess(
        'اعلان ثبت شد و هم روی نوار اعلان گوشی و هم برای بازیکنان متصل در نقطه اتصال ارسال شد'
      );
      window.setTimeout(() => setAnnSuccess(null), 4500);
      setAnnBusy(false);
      return;
    }

    try {
      const res = await fetch(buildServerEndpoint('/api/admin/announcements'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          title: annTitle.trim() || 'اطلاعیه جدید حکم',
          body: bodyText,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        announcement?: OwnerAnnouncement;
        announcements?: OwnerAnnouncement[];
        error?: string;
      };
      if (res.status === 401) {
        setAuthToken(null);
        setErrorMsg('نشست شما منقضی شد؛ دوباره وارد شوید');
        setAnnBusy(false);
        return;
      }
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || 'خطا در ارسال اعلان');
        setAnnBusy(false);
        return;
      }
      setAnnTitle('');
      setAnnBody('');
      if (Array.isArray(data.announcements)) {
        setAnnouncements(data.announcements);
        announcementClient.ingestExternalList(data.announcements);
        onlineClient.broadcastOwnerAnnouncements(data.announcements, data.announcement);
      }
      setAnnSuccess('اعلان ارسال شد و به گوشی و داخل بازی کاربران فرستاده شد');
      window.setTimeout(() => setAnnSuccess(null), 4500);
      setAnnBusy(false);
    } catch {
      setErrorMsg('خطا در ارتباط با سرور برای ارسال اعلان');
      setAnnBusy(false);
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    if (!authToken) return;
    if (authMode === 'local') {
      const updated = announcementClient.deleteLocalAnnouncement(id);
      setAnnouncements(updated);
      return;
    }
    try {
      const res = await fetch(
        buildServerEndpoint(`/api/admin/announcements/${encodeURIComponent(id)}`),
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${authToken}` },
        }
      );
      if (res.status === 401) {
        setAuthToken(null);
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        announcements?: OwnerAnnouncement[];
      };
      if (res.ok && data.ok && Array.isArray(data.announcements)) {
        setAnnouncements(data.announcements);
        announcementClient.ingestExternalList(data.announcements);
        onlineClient.broadcastOwnerAnnouncements(data.announcements);
      }
    } catch {
      // ignore
    }
  };

  const handleChangeCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || credBusy) return;
    setErrorMsg(null);
    setCredSuccess(null);

    if (!currentPassInput) {
      setErrorMsg('رمز عبور فعلی را وارد کنید');
      return;
    }
    if ((newUserInput.trim() || adminUser).length < 3) {
      setErrorMsg('نام کاربری جدید باید حداقل ۳ کاراکتر باشد');
      return;
    }
    if (newPassInput.length < 6) {
      setErrorMsg('رمز عبور جدید باید حداقل ۶ کاراکتر باشد');
      return;
    }
    if (newPassInput !== newConfirmPassInput) {
      setErrorMsg('رمز عبور جدید و تکرار آن یکسان نیستند');
      return;
    }

    setCredBusy(true);
    if (authMode === 'local') {
      const res = await changeLocalOwnerCredentials(
        currentPassInput,
        newUserInput.trim() || adminUser,
        newPassInput
      );
      if (!res.ok) {
        setErrorMsg(res.error);
        setCredBusy(false);
        return;
      }
      setAdminUser(res.username);
      setCurrentPassInput('');
      setNewUserInput('');
      setNewPassInput('');
      setNewConfirmPassInput('');
      setCredSuccess('نام کاربری و رمز عبور جدید مالک با موفقیت ذخیره شد');
      setCredBusy(false);
      return;
    }

    try {
      const res = await fetch(buildServerEndpoint('/api/admin/change-credentials'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          currentPassword: currentPassInput,
          newUsername: newUserInput.trim() || adminUser,
          newPassword: newPassInput,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        username?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || 'خطا در تغییر اطلاعات ورود');
        setCredBusy(false);
        return;
      }
      if (data.username) setAdminUser(data.username);
      setCurrentPassInput('');
      setNewUserInput('');
      setNewPassInput('');
      setNewConfirmPassInput('');
      setCredSuccess('نام کاربری و رمز عبور جدید مالک با موفقیت ثبت شد');
      setCredBusy(false);
    } catch {
      setErrorMsg('خطا در ارتباط با سرور برای تغییر رمز');
      setCredBusy(false);
    }
  };

  const handleDownloadZip = async () => {
    if (!serverAvailable || downloading || !authToken) return;
    setDownloading(true);
    setDownloadPercent(0);
    setErrorMsg(null);
    try {
      const headers: Record<string, string> = {
        Authorization: `Bearer ${authToken}`,
      };

      const metaRes = await fetch(
        buildServerEndpoint('/api/project/zip?meta=1&chunkSize=8388608'),
        { headers }
      );
      if (!metaRes.ok) {
        if (metaRes.status === 401) {
          setAuthToken(null);
        }
        setErrorMsg('خطا در دریافت اطلاعات بسته ZIP پروژه');
        setDownloading(false);
        return;
      }

      const meta = (await metaRes.json()) as {
        ok: boolean;
        filename?: string;
        totalBytes?: number;
        chunkSize?: number;
        totalChunks?: number;
        error?: string;
      };
      if (!meta.ok || !meta.totalChunks || !meta.chunkSize) {
        setErrorMsg(meta.error || 'خطا در دریافت فایل ZIP پروژه');
        setDownloading(false);
        return;
      }

      const parts: BlobPart[] = [];
      let receivedBytes = 0;
      const totalBytes = Math.max(1, meta.totalBytes || 1);

      for (let i = 0; i < meta.totalChunks; i++) {
        const chunkRes = await fetch(
          buildServerEndpoint(`/api/project/zip?chunk=${i}&chunkSize=${meta.chunkSize}`),
          { headers }
        );
        if (!chunkRes.ok) {
          if (chunkRes.status === 401) {
            setAuthToken(null);
          }
          setErrorMsg('خطا در دریافت فایل ZIP پروژه');
          setDownloading(false);
          return;
        }
        const chunkBuf = await chunkRes.arrayBuffer();
        parts.push(chunkBuf);
        receivedBytes += chunkBuf.byteLength;
        setDownloadPercent(Math.min(100, Math.round((receivedBytes / totalBytes) * 100)));
      }

      const blob = new Blob(parts, { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download =
        meta.filename ||
        `hokm-project-v${projectInfo?.currentVersion || APP_VERSION}-android.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      setDownloading(false);
      setDownloadPercent(0);
    } catch {
      setErrorMsg('خطا در دانلود فایل ZIP');
      setDownloading(false);
      setDownloadPercent(0);
    }
  };

  // Security gate: NEVER unlocked until username & password are verified in memory
  const showLoginGate = !authToken;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="پنل مالکیت و مدیریت پروژه"
      data-testid="admin-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full max-w-[490px] max-h-[90dvh] overflow-y-auto rounded-3xl bg-gradient-to-b from-[#16130f] via-[#0c0a08] to-[#14100b] border-2 ${palette.frameBorder} ${palette.frameGlow} p-5 sm:p-6 text-white animate-card-in`}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-full bg-white/10 border border-white/15 flex items-center justify-center">
              {showLoginGate ? (
                needsSetup ? (
                  <KeyRound className={`w-4 h-4 ${palette.accentText}`} />
                ) : (
                  <Lock className={`w-4 h-4 ${palette.accentText}`} />
                )
              ) : (
                <ShieldCheck className={`w-4 h-4 ${palette.accentText}`} />
              )}
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-white">
                {showLoginGate
                  ? needsSetup
                    ? 'تنظیم حساب مالکیت (اولین ورود)'
                    : 'ورود به پنل مالکیت'
                  : 'پنل مالکیت و مدیریت بازی'}
              </h2>
              <p className="text-[11px] text-white/65">
                {showLoginGate
                  ? authMode === 'server'
                    ? 'احراز هویت سرور بازی'
                    : 'حفاظت امن رمزنگاری‌شده اپلیکیشن'
                  : authMode === 'server'
                    ? 'متصل و احراز هویت شده'
                    : 'حساب مالکیت اپلیکیشن (آفلاین و نقطه اتصال)'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنجره"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {showLoginGate ? (
          <div className="flex flex-col gap-3.5">
            {needsSetup ? (
              <form
                onSubmit={handleSetupOwner}
                className="flex flex-col gap-3.5"
                data-testid="admin-setup-form"
              >
                <p className="text-xs text-white/75 leading-relaxed bg-white/5 border border-white/10 rounded-xl p-3">
                  هنوز حساب مالکیت تنظیم نشده است. نام کاربری و رمز عبور دلخواه خود را ثبت کنید تا پنل مالکیت قفل و محافظت شود.
                </p>

                <div>
                  <label
                    htmlFor="owner-setup-username"
                    className="block text-xs font-bold text-white/80 mb-1.5"
                  >
                    نام کاربری مالک
                  </label>
                  <input
                    id="owner-setup-username"
                    type="text"
                    dir="ltr"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="حداقل ۳ کاراکتر"
                    data-testid="admin-setup-username-input"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/65 border border-white/20 text-white text-sm font-semibold focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label
                    htmlFor="owner-setup-password"
                    className="block text-xs font-bold text-white/80 mb-1.5"
                  >
                    رمز عبور مالک
                  </label>
                  <input
                    id="owner-setup-password"
                    type="password"
                    dir="ltr"
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="حداقل ۶ کاراکتر"
                    data-testid="admin-setup-password-input"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/65 border border-white/20 text-white text-sm font-semibold focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label
                    htmlFor="owner-setup-confirm"
                    className="block text-xs font-bold text-white/80 mb-1.5"
                  >
                    تکرار رمز عبور
                  </label>
                  <input
                    id="owner-setup-confirm"
                    type="password"
                    dir="ltr"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="تکرار رمز عبور"
                    data-testid="admin-setup-confirm-input"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/65 border border-white/20 text-white text-sm font-semibold focus:outline-none focus:border-amber-400"
                  />
                </div>

                {errorMsg && (
                  <p
                    data-testid="admin-error-msg"
                    className="text-xs font-bold text-rose-300 bg-rose-950/60 border border-rose-500/40 rounded-xl px-3 py-2 text-center"
                  >
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  data-testid="admin-setup-submit-btn"
                  className={`w-full py-3 rounded-xl bg-gradient-to-b ${palette.secondaryBtnGradient} border ${palette.secondaryBtnBorder} ${palette.secondaryBtnText} font-extrabold text-sm sm:text-base shadow-lg hover:brightness-105 active:scale-[0.99] transition-all cursor-pointer mt-1`}
                >
                  {busy ? 'در حال ثبت...' : 'ثبت نام کاربری و رمز مالک و ورود به پنل'}
                </button>
              </form>
            ) : (
              <form
                onSubmit={handleLogin}
                className="flex flex-col gap-3.5"
                data-testid="admin-login-form"
              >
                <div>
                  <label
                    htmlFor="owner-login-username"
                    className="block text-xs font-bold text-white/80 mb-1.5"
                  >
                    نام کاربری
                  </label>
                  <input
                    id="owner-login-username"
                    type="text"
                    dir="ltr"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Username"
                    data-testid="admin-username-input"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/65 border border-white/20 text-white text-sm font-semibold focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label
                    htmlFor="owner-login-password"
                    className="block text-xs font-bold text-white/80 mb-1.5"
                  >
                    رمز عبور
                  </label>
                  <input
                    id="owner-login-password"
                    type="password"
                    dir="ltr"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    data-testid="admin-password-input"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/65 border border-white/20 text-white text-sm font-semibold focus:outline-none focus:border-amber-400"
                  />
                </div>

                {errorMsg && (
                  <p
                    data-testid="admin-error-msg"
                    className="text-xs font-bold text-rose-300 bg-rose-950/60 border border-rose-500/40 rounded-xl px-3 py-2 text-center"
                  >
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  data-testid="admin-login-btn"
                  className={`w-full py-3 rounded-xl bg-gradient-to-b ${palette.secondaryBtnGradient} border ${palette.secondaryBtnBorder} ${palette.secondaryBtnText} font-extrabold text-sm sm:text-base shadow-lg hover:brightness-105 active:scale-[0.99] transition-all cursor-pointer mt-1`}
                >
                  {busy ? 'در حال بررسی...' : 'ورود به پنل مالکیت'}
                </button>
              </form>
            )}

            {/* Optional Central Server Switch for Standalone APK */}
            <div className="pt-1 border-t border-white/10">
              <button
                type="button"
                onClick={() => setShowCentralConfig((v) => !v)}
                className="w-full py-1.5 px-2 flex items-center justify-between text-[11px] font-bold text-white/65 hover:text-white/90 cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-sky-300" />
                  <span>
                    {serverBaseUrl
                      ? `متصل به سرور مرکزی (${serverBaseUrl})`
                      : 'اتصال به سرور مرکزی اعلان‌ها (اختیاری)'}
                  </span>
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${showCentralConfig ? 'rotate-180' : ''}`}
                />
              </button>

              {showCentralConfig && (
                <form
                  onSubmit={handleApplyCentralServerUrl}
                  className="mt-2 rounded-xl bg-black/50 border border-white/12 p-3 flex flex-col gap-2"
                >
                  <p className="text-[10px] text-white/65 leading-relaxed">
                    اگر سرور بازی را روی هاست یا رایانه اجرا کرده‌اید، آدرس آن را وارد کنید تا پیام‌های مالک به تمام گوشی‌های آنلاین نیز ارسال شود.
                  </p>
                  <input
                    type="url"
                    dir="ltr"
                    value={centralUrlInput}
                    onChange={(e) => setCentralUrlInput(e.target.value)}
                    placeholder="https://your-hokm-server.com"
                    className="w-full px-3 py-2 rounded-lg bg-black/70 border border-white/20 text-white text-xs focus:outline-none focus:border-sky-400"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="flex-1 py-1.5 rounded-lg bg-sky-600/80 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer"
                    >
                      اتصال و ذخیره
                    </button>
                    {serverBaseUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setCentralUrlInput('');
                          announcementClient.setCentralServerUrl('');
                          setServerBaseUrl('');
                          setAuthToken(null);
                          setShowCentralConfig(false);
                          void loadProjectStatus(null, '');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/80 text-xs font-bold cursor-pointer"
                      >
                        قطع اتصال
                      </button>
                    )}
                  </div>
                </form>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4" data-testid="admin-dashboard">
            {/* Server or Local Stats Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-white/80">
                <Activity className={`w-4 h-4 ${palette.accentText}`} />
                <span>{serverAvailable ? 'آمار میزها و نصب کاربران' : 'اطلاعات نصب روی این دستگاه'}</span>
              </div>
              {serverAvailable && (
                <button
                  type="button"
                  onClick={() => void loadProjectStatus(authToken)}
                  disabled={busy}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-bold text-white/85 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${busy ? 'animate-spin' : ''}`} />
                  <span>بروزرسانی</span>
                </button>
              )}
            </div>

            {stats ? (
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-black/55 border border-white/10 p-3">
                  <div className="text-[11px] text-white/60 mb-0.5">کلاینت‌های متصل</div>
                  <div className="text-lg font-display font-extrabold text-emerald-300 tabular-nums flex items-center gap-1.5">
                    <Users className="w-4 h-4" />
                    <span>{stats.connectedSockets}</span>
                  </div>
                </div>
                <div className="rounded-xl bg-black/55 border border-white/10 p-3">
                  <div className="text-[11px] text-white/60 mb-0.5">اتاق‌های فعال محلی</div>
                  <div className={`text-lg font-display font-extrabold tabular-nums ${palette.accentText}`}>
                    {stats.activeRooms}
                  </div>
                </div>
                <div className="rounded-xl bg-black/55 border border-white/10 p-3">
                  <div className="text-[11px] text-white/60 mb-0.5">مسابقات شروع‌شده</div>
                  <div className="text-lg font-display font-extrabold text-white tabular-nums">
                    {stats.totalMatchesStarted}
                  </div>
                </div>
                <div className="rounded-xl bg-black/55 border border-white/10 p-3">
                  <div className="text-[11px] text-white/60 mb-0.5">دست‌های کامل‌شده</div>
                  <div className="text-lg font-display font-extrabold text-sky-300 tabular-nums">
                    {stats.totalHandsCompleted}
                  </div>
                </div>
                <div className="col-span-2 rounded-xl bg-black/45 border border-white/10 px-3 py-2 flex items-center justify-between text-[11px] text-white/75">
                  <span>آپتایم سیستم:</span>
                  <span className="font-bold">{formatUptime(stats.uptimeSeconds)}</span>
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-black/55 border border-white/10 p-3 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-white/65">پلتفرم اجرا:</span>
                  <span className="font-bold text-emerald-300">
                    {localInstall.platform === 'android'
                      ? 'اندروید (آفلاین)'
                      : localInstall.platform === 'pwa'
                        ? 'وب‌اپ آفلاین'
                        : 'مرورگر محلی'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/65">شناسه نصب محلی:</span>
                  <span className="font-bold font-mono text-white/90" dir="ltr">
                    {localInstall.installId.slice(0, 12)}
                  </span>
                </div>
              </div>
            )}

            {/* Broadcast Announcement Composer — ALWAYS Available Once Authenticated (Server OR APK/Offline) */}
            <div
              className="rounded-2xl bg-black/60 border border-white/15 p-3.5 flex flex-col gap-3"
              data-testid="admin-announcements-section"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-white">
                  <Megaphone className={`w-4 h-4 ${palette.accentText}`} />
                  <span>ارسال اعلان به گوشی و داخل بازی کاربران</span>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-white/10 text-white/75 tabular-nums">
                  {announcements.length} اعلان
                </span>
              </div>

              <p className="text-[11px] text-white/65 leading-relaxed">
                {serverAvailable
                  ? 'پیام شما برای همه کاربران داخل بازی و به‌صورت اعلان روی گوشی ارسال می‌شود.'
                  : 'پیام شما روی گوشی کاربران (نوار اعلان و داخل بازی) و برای تمام بازیکنان متصل به نقطه اتصال و شبکه محلی ارسال می‌شود.'}
              </p>

              <form onSubmit={handlePublishAnnouncement} className="flex flex-col gap-2">
                <input
                  type="text"
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  maxLength={80}
                  placeholder="عنوان اعلان (مثلاً به‌روزرسانی جدید یا پیام مالک)"
                  data-testid="admin-announcement-title-input"
                  className="w-full px-3 py-2 rounded-xl bg-black/65 border border-white/20 text-white text-xs font-bold focus:outline-none focus:border-amber-400"
                />
                <textarea
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  maxLength={500}
                  rows={3}
                  placeholder="متن پیام شما برای همه بازیکنان (روی گوشی حتی بیرون از بازی نمایش داده می‌شود)..."
                  data-testid="admin-announcement-body-input"
                  className="w-full px-3 py-2 rounded-xl bg-black/65 border border-white/20 text-white text-xs leading-relaxed resize-none focus:outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  disabled={annBusy || annBody.trim().length < 3}
                  data-testid="admin-announcement-send-btn"
                  className={`w-full py-2.5 px-4 rounded-xl bg-gradient-to-b ${palette.secondaryBtnGradient} border ${palette.secondaryBtnBorder} ${palette.secondaryBtnText} font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 hover:brightness-105 disabled:opacity-45 cursor-pointer transition-all`}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{annBusy ? 'در حال ارسال...' : 'ارسال اعلان برای همه کاربران'}</span>
                </button>
              </form>

              {annSuccess && (
                <p
                  data-testid="admin-announcement-success"
                  className="text-[11px] font-bold text-emerald-300 bg-emerald-950/60 border border-emerald-500/40 rounded-xl px-3 py-2 text-center"
                >
                  {annSuccess}
                </p>
              )}

              {announcements.length > 0 && (
                <div className="space-y-1.5 max-h-[140px] overflow-y-auto pr-0.5 pt-1 border-t border-white/10">
                  {announcements.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl bg-white/5 border border-white/10 px-2.5 py-2 flex items-start justify-between gap-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className={`font-extrabold truncate ${palette.accentText}`}>
                          {item.title}
                        </div>
                        <div className="text-white/80 line-clamp-2 break-words">{item.body}</div>
                        <div className="text-[10px] text-white/45 mt-0.5">
                          {formatShortTime(item.createdAt)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteAnnouncement(item.id)}
                        aria-label="حذف اعلان"
                        data-testid={`admin-announcement-delete-${item.id}`}
                        className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Optional Central Server Sync Configuration (in Local/APK mode) */}
            {!serverAvailable && (
              <div className="rounded-2xl bg-black/50 border border-white/12 p-3">
                <button
                  type="button"
                  onClick={() => setShowCentralConfig((v) => !v)}
                  className="w-full flex items-center justify-between text-xs font-bold text-white/80 cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <Globe className="w-4 h-4 text-sky-300" />
                    <span>تنظیم سرور مرکزی اعلان (برای ارسال اینترنتی به همه گوشی‌ها)</span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${showCentralConfig ? 'rotate-180' : ''}`}
                  />
                </button>
                {showCentralConfig && (
                  <form
                    onSubmit={handleApplyCentralServerUrl}
                    className="mt-2.5 flex flex-col gap-2 pt-2 border-t border-white/10"
                  >
                    <input
                      type="url"
                      dir="ltr"
                      value={centralUrlInput}
                      onChange={(e) => setCentralUrlInput(e.target.value)}
                      placeholder="https://your-hokm-server.com"
                      className="w-full px-3 py-2 rounded-xl bg-black/65 border border-white/20 text-white text-xs focus:outline-none focus:border-sky-400"
                    />
                    <button
                      type="submit"
                      className="w-full py-2 rounded-xl bg-sky-600/85 hover:bg-sky-500 text-white text-xs font-extrabold cursor-pointer"
                    >
                      ذخیره و اتصال به سرور مرکزی
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* Change Owner Username / Password Section */}
            <div className="rounded-2xl bg-black/50 border border-white/12 p-3">
              <button
                type="button"
                onClick={() => {
                  setShowChangeCreds((v) => !v);
                  setCredSuccess(null);
                }}
                data-testid="admin-toggle-change-creds"
                className="w-full flex items-center justify-between text-xs font-bold text-white/85 cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <UserCog className={`w-4 h-4 ${palette.accentText}`} />
                  <span>تغییر نام کاربری و رمز عبور مالک</span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${showChangeCreds ? 'rotate-180' : ''}`}
                />
              </button>

              {showChangeCreds && (
                <form
                  onSubmit={handleChangeCredentials}
                  className="mt-3 pt-3 border-t border-white/10 flex flex-col gap-2"
                  data-testid="admin-change-creds-form"
                >
                  <input
                    type="password"
                    dir="ltr"
                    value={currentPassInput}
                    onChange={(e) => setCurrentPassInput(e.target.value)}
                    placeholder="رمز عبور فعلی"
                    data-testid="admin-current-password-input"
                    className="w-full px-3 py-2 rounded-xl bg-black/65 border border-white/20 text-white text-xs focus:outline-none focus:border-amber-400"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={newUserInput}
                    onChange={(e) => setNewUserInput(e.target.value)}
                    placeholder={`نام کاربری جدید (فعلی: ${adminUser})`}
                    data-testid="admin-new-username-input"
                    className="w-full px-3 py-2 rounded-xl bg-black/65 border border-white/20 text-white text-xs focus:outline-none focus:border-amber-400"
                  />
                  <input
                    type="password"
                    dir="ltr"
                    value={newPassInput}
                    onChange={(e) => setNewPassInput(e.target.value)}
                    placeholder="رمز عبور جدید (حداقل ۶ کاراکتر)"
                    data-testid="admin-new-password-input"
                    className="w-full px-3 py-2 rounded-xl bg-black/65 border border-white/20 text-white text-xs focus:outline-none focus:border-amber-400"
                  />
                  <input
                    type="password"
                    dir="ltr"
                    value={newConfirmPassInput}
                    onChange={(e) => setNewConfirmPassInput(e.target.value)}
                    placeholder="تکرار رمز عبور جدید"
                    data-testid="admin-new-confirm-input"
                    className="w-full px-3 py-2 rounded-xl bg-black/65 border border-white/20 text-white text-xs focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="submit"
                    disabled={credBusy}
                    data-testid="admin-change-creds-submit-btn"
                    className="w-full py-2 rounded-xl bg-white/15 hover:bg-white/20 text-white text-xs font-extrabold cursor-pointer"
                  >
                    {credBusy ? 'در حال ذخیره...' : 'ذخیره نام کاربری و رمز جدید'}
                  </button>
                  {credSuccess && (
                    <p
                      data-testid="admin-change-creds-success"
                      className="text-[11px] font-bold text-emerald-300 bg-emerald-950/60 border border-emerald-500/40 rounded-xl px-3 py-2 text-center"
                    >
                      {credSuccess}
                    </p>
                  )}
                </form>
              )}
            </div>

            {/* Project Management & Android APK Package Section */}
            <div
              className="rounded-2xl bg-black/60 border border-white/15 p-3.5 flex flex-col gap-3"
              data-testid="admin-project-management"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-white">
                  <FolderGit2 className={`w-4 h-4 ${palette.accentText}`} />
                  <span>مدیریت پروژه و خروجی اندروید</span>
                </div>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 tabular-nums">
                  {projectInfo?.apkReady || isPackagedWebViewOrigin() ? 'آماده APK آفلاین' : 'در حال آماده‌سازی'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-xl bg-white/5 border border-white/10 p-2.5">
                  <div className="text-white/55 mb-0.5">نسخه فعلی</div>
                  <div className={`text-sm font-display font-extrabold tabular-nums ${palette.accentText}`} dir="ltr">
                    v{projectInfo?.currentVersion || APP_VERSION}
                  </div>
                </div>
                <div className="rounded-xl bg-white/5 border border-white/10 p-2.5">
                  <div className="text-white/55 mb-0.5">کد نسخه اندروید</div>
                  <div className="text-sm font-display font-bold text-white/75 tabular-nums" dir="ltr">
                    {projectInfo?.androidVersionCode || ANDROID_VERSION_CODE} (v{PREVIOUS_VERSION}→{APP_VERSION})
                  </div>
                </div>
                <div className="rounded-xl bg-white/5 border border-white/10 p-2.5">
                  <div className="text-white/55 mb-0.5 flex items-center gap-1">
                    <Smartphone className="w-3 h-3 text-sky-300" />
                    <span>شناسه اپلیکیشن</span>
                  </div>
                  <div className="text-[11px] font-mono font-bold text-sky-200 truncate" dir="ltr">
                    {projectInfo?.androidPackageId || ANDROID_PACKAGE_ID}
                  </div>
                </div>
                <div className="rounded-xl bg-white/5 border border-white/10 p-2.5">
                  <div className="text-white/55 mb-0.5">بسته سورس و اندروید</div>
                  <div className="text-[11px] font-bold text-white/90 tabular-nums">
                    {projectInfo ? `${projectInfo.zipFileCount} فایل (${projectInfo.androidFileCount} اندروید)` : 'آفلاین مستقل'}
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-black/45 border border-white/10 p-2.5">
                <div className="text-[11px] font-bold text-white/75 mb-1.5">امکانات کلیدی این نسخه:</div>
                <ul className="flex flex-col gap-1">
                  {RELEASE_HIGHLIGHTS_FA.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-1.5 text-[11px] leading-relaxed text-white/80">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {errorMsg && (
              <p
                data-testid="admin-error-msg"
                className="text-xs font-bold text-rose-300 bg-rose-950/60 border border-rose-500/40 rounded-xl px-3 py-2 text-center"
              >
                {errorMsg}
              </p>
            )}

            {serverAvailable && authToken && (
              <button
                type="button"
                disabled={downloading}
                onClick={handleDownloadZip}
                data-testid="admin-download-zip-btn"
                className={`w-full py-3.5 px-4 rounded-2xl bg-gradient-to-b ${palette.primaryBtnGradient} border ${palette.primaryBtnBorder} text-white font-extrabold text-sm sm:text-base shadow-lg flex items-center justify-center gap-2 hover:brightness-110 active:scale-[0.99] transition-all cursor-pointer`}
              >
                <Download className="w-5 h-5" />
                <span>
                  {downloading
                    ? `در حال آماده‌سازی و دانلود ZIP (${downloadPercent}٪)...`
                    : `دانلود ZIP کامل پروژه + خروجی اندروید (v${projectInfo?.currentVersion || APP_VERSION})`}
                </span>
              </button>
            )}

            {authToken && (
              <button
                type="button"
                onClick={handleLogout}
                data-testid="admin-logout-btn"
                className="w-full py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-white/85 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>خروج از حساب ({adminUser})</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
