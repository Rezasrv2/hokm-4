import React, { useState } from 'react';
import { BellRing, CheckCircle2, ShieldAlert } from 'lucide-react';
import type { ThemeColor } from '../game/types';
import { getThemePalette } from '../utils/themeStyles';
import {
  announcementClient,
  type DeviceNotificationPermission,
} from '../utils/announcementClient';

interface NotificationOnboardingModalProps {
  themeColor: ThemeColor;
  onComplete: () => void;
}

export const NotificationOnboardingModal: React.FC<NotificationOnboardingModalProps> = ({
  themeColor,
  onComplete,
}) => {
  const palette = getThemePalette(themeColor);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<DeviceNotificationPermission>(() =>
    announcementClient.getPermissionStatus()
  );

  const handleEnableNotifications = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const next = await announcementClient.requestDevicePermission();
      setStatus(next);
      if (next !== 'denied') {
        announcementClient.markFirstLaunchPromptCompleted();
        onComplete();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleContinueAfterDenied = () => {
    announcementClient.markFirstLaunchPromptCompleted();
    onComplete();
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/82 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="فعال‌سازی اعلان‌های بازی حکم"
      data-testid="notification-onboarding-modal"
    >
      <div
        className={`w-full max-w-[400px] rounded-3xl overflow-hidden border-2 ${palette.frameBorder} ${palette.frameGlow} bg-gradient-to-b from-[#17120c] via-[#120e09] to-[#0a0806] text-white shadow-2xl p-6 text-center animate-card-in`}
      >
        <div className="relative mx-auto w-24 h-24 mb-4 flex items-center justify-center">
          <div
            className={`w-24 h-24 rounded-full bg-gradient-to-b from-[#2b2213] via-[#1c160c] to-[#100c07] border-2 ${palette.frameBorder} shadow-xl flex items-center justify-center`}
          >
            <svg
              viewBox="0 0 120 84"
              className="w-16 h-12 drop-shadow-[0_4px_12px_rgba(0,0,0,0.65)]"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="notif_crown_theme" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor={palette.crownStop1} />
                  <stop offset="50%" stopColor={palette.crownStop2} />
                  <stop offset="100%" stopColor={palette.crownStop3} />
                </linearGradient>
              </defs>
              <path
                d="M12 68 L6 22 L36 42 L60 12 L84 42 L114 22 L108 68 Z"
                fill="url(#notif_crown_theme)"
              />
              <rect x="12" y="72" width="96" height="8" rx="3" fill={palette.crownStop3} />
              <circle cx="6" cy="18" r="5" fill={palette.crownStop1} />
              <circle cx="60" cy="8" r="6" fill={palette.crownStop1} />
              <circle cx="114" cy="18" r="5" fill={palette.crownStop1} />
            </svg>
          </div>
          <span className="absolute -bottom-1 -left-1 w-9 h-9 rounded-full bg-amber-400 text-[#1b1102] border-2 border-[#120e09] shadow-lg flex items-center justify-center">
            <BellRing className="w-4.5 h-4.5" />
          </span>
        </div>

        <h2 className={`text-lg font-extrabold ${palette.accentText} mb-2`}>
          فعال‌سازی اعلان‌های بازی HOKM
        </h2>

        <p className="text-xs sm:text-sm text-white/85 leading-relaxed mb-4">
          برای دریافت اطلاعیه‌ها، پیام‌های مهم مالک و هشدارهای بازی حتی زمانی که بیرون از برنامه هستید، لطفاً در اولین ورود دسترسی اعلان‌ها را فعال کنید.
        </p>

        {status === 'denied' && (
          <div className="mb-4 rounded-xl border border-amber-400/55 bg-amber-950/55 px-3 py-2.5 text-right text-[11px] text-amber-100 leading-relaxed flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <span>
              مجوز اعلان در مرورگر یا گوشی مسدود شده است. هر زمان خواستید می‌توانید از تنظیمات دستگاه آن را فعال کنید.
            </span>
          </div>
        )}

        <div className="space-y-2.5">
          {status !== 'denied' ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleEnableNotifications}
              data-testid="first-launch-enable-notif-btn"
              className={`w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r ${palette.secondaryBtnGradient} border ${palette.secondaryBtnBorder} ${palette.secondaryBtnText} font-extrabold text-sm sm:text-base shadow-lg flex items-center justify-center gap-2 hover:brightness-105 active:translate-y-[1px] transition-all cursor-pointer disabled:opacity-60`}
            >
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>{busy ? 'در حال فعال‌سازی...' : 'فعال‌سازی اعلان‌ها و ورود به بازی'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleContinueAfterDenied}
              data-testid="first-launch-continue-btn"
              className={`w-full py-3.5 px-4 rounded-2xl bg-gradient-to-b ${palette.primaryBtnGradient} border ${palette.primaryBtnBorder} text-white font-extrabold text-sm sm:text-base shadow-lg flex items-center justify-center gap-2 hover:brightness-110 active:translate-y-[1px] transition-all cursor-pointer`}
            >
              <span>ورود به بازی</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
