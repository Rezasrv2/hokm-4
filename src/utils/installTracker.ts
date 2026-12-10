import { APP_VERSION } from '../game/version';

export type ClientInstallPlatform = 'android' | 'pwa' | 'web';

const INSTALL_ID_STORAGE_KEY = 'hokm_device_install_id_v1';
const INSTALL_PLATFORM_KEY = 'hokm_install_reported_platform_v1';

export interface LocalInstallSummary {
  installId: string;
  platform: ClientInstallPlatform;
  appVersion: string;
}

function getOrCreateInstallId(): string {
  try {
    const existing = localStorage.getItem(INSTALL_ID_STORAGE_KEY);
    if (existing && /^[A-Za-z0-9_-]{8,80}$/.test(existing)) {
      return existing;
    }
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `hk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(INSTALL_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `hk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  }
}

export function detectInstallPlatform(): ClientInstallPlatform {
  if (typeof window === 'undefined') return 'web';
  const proto = window.location.protocol;
  const host = window.location.hostname;
  if (
    proto === 'file:' ||
    proto === 'capacitor:' ||
    proto === 'ionic:' ||
    host === 'appassets.androidplatform.net'
  ) {
    return 'android';
  }
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  if (/; wv\)/i.test(ua) && /Android/i.test(ua)) {
    return 'android';
  }
  const nav = navigator as Navigator & { standalone?: boolean };
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches || nav.standalone === true;
  if (isStandalone) return 'pwa';
  return 'web';
}

export function getLocalInstallSummary(): LocalInstallSummary {
  return {
    installId: getOrCreateInstallId(),
    platform: detectInstallPlatform(),
    appVersion: APP_VERSION,
  };
}

export function registerAppInstall(overridePlatform?: ClientInstallPlatform): void {
  if (typeof window === 'undefined') return;
  getOrCreateInstallId();
  const platform = overridePlatform || detectInstallPlatform();
  const signature = `${platform}:${APP_VERSION}`;
  try {
    localStorage.setItem(INSTALL_PLATFORM_KEY, signature);
  } catch {
    // ignore storage quota errors
  }
}

export function initInstallTracking(): () => void {
  registerAppInstall();
  if (typeof window === 'undefined') return () => {};
  const onInstalled = () => {
    registerAppInstall('pwa');
  };
  window.addEventListener('appinstalled', onInstalled);
  return () => {
    window.removeEventListener('appinstalled', onInstalled);
  };
}
