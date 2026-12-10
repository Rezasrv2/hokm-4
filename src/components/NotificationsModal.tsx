import React, { useEffect } from 'react';
import { Bell, BellRing, CheckCheck, Megaphone, RefreshCw, X } from 'lucide-react';
import type { OwnerAnnouncement, ThemeColor } from '../game/types';
import {
  announcementClient,
  type DeviceNotificationPermission,
} from '../utils/announcementClient';
import { getThemePalette } from '../utils/themeStyles';

interface NotificationsModalProps {
  themeColor: ThemeColor;
  announcements: OwnerAnnouncement[];
  unreadIds: Set<string>;
  permissionStatus: DeviceNotificationPermission;
  onClose: () => void;
}

function formatPersianTime(ts: number): string {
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

export const NotificationsModal: React.FC<NotificationsModalProps> = ({
  themeColor,
  announcements,
  unreadIds,
  permissionStatus,
  onClose,
}) => {
  const palette = getThemePalette(themeColor);
  const [refreshing, setRefreshing] = React.useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      announcementClient.markAllSeen();
    }, 350);
    return () => window.clearTimeout(timer);
  }, [announcements.length]);

  const handleEnableDeviceAlerts = async () => {
    await announcementClient.requestDevicePermission();
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await announcementClient.syncNow();
    setRefreshing(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="اعلان‌ها و پیام‌های مالک"
      data-testid="notifications-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full max-w-[460px] max-h-[90dvh] flex flex-col rounded-3xl bg-gradient-to-b from-[#17130d] via-[#0d0a07] to-[#14100b] border-2 ${palette.frameBorder} ${palette.frameGlow} p-5 sm:p-6 text-white animate-card-in overflow-hidden`}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-full bg-white/10 border border-white/15 flex items-center justify-center">
              <Megaphone className={`w-4 h-4 ${palette.accentText}`} />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-white">
                اعلان‌های بازی
              </h2>
              <p className="text-[11px] text-white/65">
                پیام‌های مستقیم و اطلاعیه‌های مالک بازی
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={refreshing}
              aria-label="بروزرسانی اعلان‌ها"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن اعلان‌ها"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Device Push Notification Status / Opt-in Card */}
        <div className="mb-4 rounded-2xl bg-black/55 border border-white/15 p-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <BellRing
                className={`w-4 h-4 shrink-0 ${
                  permissionStatus === 'granted' || permissionStatus === 'native'
                    ? 'text-emerald-400'
                    : permissionStatus === 'denied'
                      ? 'text-rose-400'
                      : palette.accentText
                }`}
              />
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-white">
                  {permissionStatus === 'granted' || permissionStatus === 'native'
                    ? 'اعلان روی گوشی فعال است'
                    : permissionStatus === 'denied'
                      ? 'دسترسی اعلان در مرورگر مسدود شده'
                      : permissionStatus === 'unsupported'
                        ? 'اعلان‌های داخل بازی فعال است'
                        : 'دریافت اعلان حتی بیرون از بازی'}
                </div>
                <p className="text-[10px] text-white/60 leading-snug">
                  {permissionStatus === 'granted' || permissionStatus === 'native'
                    ? 'هر زمان مالک پیام بفرستد، روی صفحه گوشی هم نمایش داده می‌شود.'
                    : permissionStatus === 'denied'
                      ? 'برای فعال‌سازی اعلان بیرون از برنامه، دسترسی Notification را در تنظیمات مرورگر باز کنید.'
                      : 'با تایید دسترسی، پیام‌های جدید روی نوار اعلان گوشی ظاهر می‌شوند.'}
                </p>
              </div>
            </div>

            {permissionStatus === 'default' && (
              <button
                type="button"
                onClick={() => void handleEnableDeviceAlerts()}
                data-testid="enable-push-notifications-btn"
                className={`px-3 py-1.5 rounded-xl bg-gradient-to-b ${palette.secondaryBtnGradient} border ${palette.secondaryBtnBorder} ${palette.secondaryBtnText} text-[11px] font-extrabold shrink-0 cursor-pointer hover:brightness-105`}
              >
                فعال‌سازی اعلان
              </button>
            )}
          </div>
        </div>

        {/* Announcements List */}
        <div
          className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-1"
          data-testid="notifications-list"
        >
          {announcements.length === 0 ? (
            <div className="rounded-2xl bg-black/40 border border-white/10 py-10 px-4 text-center">
              <Bell className="w-8 h-8 text-white/25 mx-auto mb-2" />
              <p className="text-xs sm:text-sm font-bold text-white/65">
                هنوز اعلانی از طرف مالک ارسال نشده است
              </p>
              <p className="text-[11px] text-white/45 mt-1">
                پیام‌های جدید بلافاصله اینجا و روی گوشی نمایش داده می‌شوند.
              </p>
            </div>
          ) : (
            announcements.map((item) => {
              const isUnread = unreadIds.has(item.id);
              return (
                <article
                  key={item.id}
                  data-testid={`announcement-item-${item.id}`}
                  className={`rounded-2xl p-3.5 border transition-colors ${
                    isUnread
                      ? 'bg-rose-950/35 border-rose-400/60 shadow-[0_0_16px_rgba(244,63,94,0.18)]'
                      : 'bg-black/45 border-white/12'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {isUnread && (
                        <span
                          className="w-2.5 h-2.5 rounded-full bg-red-500 shrink-0 shadow-[0_0_8px_rgba(239,68,68,0.8)]"
                          aria-label="خوانده‌نشده"
                        />
                      )}
                      <h3 className={`text-xs sm:text-sm font-extrabold truncate ${palette.accentText}`}>
                        {item.title}
                      </h3>
                    </div>
                    <span className="text-[10px] text-white/50 shrink-0 tabular-nums">
                      {formatPersianTime(item.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-white/90 leading-relaxed whitespace-pre-line break-words">
                    {item.body}
                  </p>
                </article>
              );
            })
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
        >
          <CheckCheck className="w-4 h-4 text-emerald-400" />
          <span>بستن</span>
        </button>
      </div>
    </div>
  );
};
