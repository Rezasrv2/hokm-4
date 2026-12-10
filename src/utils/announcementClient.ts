import type { OwnerAnnouncement } from '../game/types';
import { getNativeHotspotBridge } from './localHostBridge';
import {
  isPackagedWebViewOrigin,
  onlineClient,
  resolveApiUrl,
  resolveServerWsUrl,
} from './onlineClient';
import { soundFx } from './soundFx';

const CACHED_ANNOUNCEMENTS_KEY = 'hokm_cached_announcements_v1';
const SEEN_ANNOUNCEMENT_IDS_KEY = 'hokm_seen_announcements_v1';
const OS_NOTIFIED_IDS_KEY = 'hokm_os_notified_announcements_v1';
const FIRST_LAUNCH_NOTIF_DONE_KEY = 'hokm_first_launch_notif_v1';
const CENTRAL_SERVER_URL_KEY = 'hokm_central_announcement_url_v1';

export type DeviceNotificationPermission =
  | 'granted'
  | 'denied'
  | 'default'
  | 'unsupported'
  | 'native';

export interface AnnouncementSnapshot {
  announcements: OwnerAnnouncement[];
  unreadIds: Set<string>;
  unreadCount: number;
  permissionStatus: DeviceNotificationPermission;
}

type SnapshotListener = (snapshot: AnnouncementSnapshot) => void;
type LiveAnnouncementListener = (announcement: OwnerAnnouncement) => void;

function readIdSet(key: string): Set<string> {
  if (typeof localStorage === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function writeIdSet(key: string, set: Set<string>) {
  if (typeof localStorage === 'undefined') return;
  try {
    const trimmed = Array.from(set).slice(-80);
    localStorage.setItem(key, JSON.stringify(trimmed));
  } catch {
    // ignore storage quota errors
  }
}

function normalizeAnnouncementList(rawList: unknown[]): OwnerAnnouncement[] {
  const dedup = new Map<string, OwnerAnnouncement>();
  for (const entry of rawList) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Partial<OwnerAnnouncement>;
    if (
      typeof obj.id === 'string' &&
      obj.id &&
      typeof obj.title === 'string' &&
      typeof obj.body === 'string'
    ) {
      dedup.set(obj.id, {
        id: obj.id,
        title: obj.title,
        body: obj.body,
        author: typeof obj.author === 'string' && obj.author ? obj.author : 'مالک بازی',
        createdAt: typeof obj.createdAt === 'number' ? obj.createdAt : Date.now(),
      });
    }
  }
  return Array.from(dedup.values())
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 40);
}

function readCachedAnnouncements(): OwnerAnnouncement[] {
  const combined: unknown[] = [];
  try {
    const nativeRaw = getNativeHotspotBridge()?.getAnnouncementsJson?.();
    if (nativeRaw) {
      const parsed = JSON.parse(nativeRaw);
      if (Array.isArray(parsed)) combined.push(...parsed);
    }
  } catch {
    // ignore
  }
  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(CACHED_ANNOUNCEMENTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) combined.push(...parsed);
      }
    } catch {
      // ignore
    }
  }
  return normalizeAnnouncementList(combined);
}

function writeCachedAnnouncements(list: OwnerAnnouncement[]) {
  const sliced = list.slice(0, 40);
  const serialized = JSON.stringify(sliced);
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(CACHED_ANNOUNCEMENTS_KEY, serialized);
    } catch {
      // ignore
    }
  }
  try {
    getNativeHotspotBridge()?.saveAnnouncementsJson?.(serialized);
  } catch {
    // ignore
  }
}

function hashIdToInt(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (Math.imul(31, h) + id.charCodeAt(i)) | 0;
  }
  return Math.abs(h) || 1001;
}

function generateAnnouncementId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `ann_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function normalizeServerUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed.includes('://') ? trimmed : `https://${trimmed}`);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return parsed.origin;
  } catch {
    return '';
  }
}

class AnnouncementClient {
  private announcements: OwnerAnnouncement[] = readCachedAnnouncements();
  private seenIds: Set<string> = readIdSet(SEEN_ANNOUNCEMENT_IDS_KEY);
  private osNotifiedIds: Set<string> = readIdSet(OS_NOTIFIED_IDS_KEY);
  private snapshotListeners = new Set<SnapshotListener>();
  private liveListeners = new Set<LiveAnnouncementListener>();
  private started = false;
  private passiveWs: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private pollTimer: number | null = null;
  private reconnectAttempts = 0;
  private swReg: ServiceWorkerRegistration | null = null;
  private broadcastChannel: BroadcastChannel | null = null;
  private unsubOnlineClient: (() => void) | null = null;

  public start() {
    if (this.started || typeof window === 'undefined') return;
    this.started = true;

    // Reload merged list in case native bridge attached after module load
    const mergedInitial = readCachedAnnouncements();
    if (mergedInitial.length > 0) {
      this.announcements = mergedInitial;
    }

    // Listen to Hotspot / LAN WebSocket announcements forwarded by onlineClient
    this.unsubOnlineClient = onlineClient.onAnnouncementMessage((msg) => {
      if (msg.type === 'announcement:new' && msg.announcement) {
        this.handleIncomingSingle(msg.announcement);
      } else if (msg.type === 'announcements:list' && Array.isArray(msg.announcements)) {
        this.mergeIncomingList(msg.announcements, true);
      }
    });

    // Cross-tab instant broadcast on browsers
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.broadcastChannel = new BroadcastChannel('hokm_announcements_v1');
        this.broadcastChannel.onmessage = (event) => {
          const msg = event.data as {
            type?: string;
            announcement?: OwnerAnnouncement;
            announcements?: OwnerAnnouncement[];
          };
          if (!msg || typeof msg !== 'object') return;
          if (msg.type === 'announcement:new' && msg.announcement) {
            this.handleIncomingSingle(msg.announcement);
          } else if (msg.type === 'announcements:list' && Array.isArray(msg.announcements)) {
            this.mergeIncomingList(msg.announcements, true);
          }
        };
      } catch {
        this.broadcastChannel = null;
      }
    }

    if (!isPackagedWebViewOrigin()) {
      void this.registerServiceWorker();
      void this.syncNow();
      this.connectPassiveSocket();
    } else {
      const central = this.getCentralServerUrl();
      if (central) {
        void this.syncNow();
        this.connectPassiveSocket(central);
      }
    }

    this.pollTimer = window.setInterval(() => {
      void this.syncNow();
    }, 25000);

    window.addEventListener('focus', () => {
      void this.syncNow();
    });
    window.addEventListener('online', () => {
      void this.syncNow();
      const targetUrl = isPackagedWebViewOrigin() ? this.getCentralServerUrl() : undefined;
      if (
        (!isPackagedWebViewOrigin() || Boolean(targetUrl)) &&
        (!this.passiveWs || this.passiveWs.readyState !== WebSocket.OPEN)
      ) {
        this.reconnectAttempts = 0;
        this.connectPassiveSocket(targetUrl || undefined);
      }
    });
  }

  public getCentralServerUrl(): string {
    if (typeof localStorage !== 'undefined') {
      try {
        const stored = localStorage.getItem(CENTRAL_SERVER_URL_KEY);
        if (stored) {
          const norm = normalizeServerUrl(stored);
          if (norm) return norm;
        }
      } catch {
        // ignore
      }
    }
    try {
      const nativeUrl = getNativeHotspotBridge()?.getCentralAnnouncementUrl?.();
      if (nativeUrl) {
        const norm = normalizeServerUrl(nativeUrl);
        if (norm) return norm;
      }
    } catch {
      // ignore
    }
    const envUrl =
      (import.meta as unknown as { env?: Record<string, string> }).env
        ?.VITE_ANNOUNCEMENT_SERVER_URL || '';
    return normalizeServerUrl(envUrl);
  }

  public setCentralServerUrl(rawUrl: string): string {
    const normalized = normalizeServerUrl(rawUrl);
    if (typeof localStorage !== 'undefined') {
      try {
        if (normalized) {
          localStorage.setItem(CENTRAL_SERVER_URL_KEY, normalized);
        } else {
          localStorage.removeItem(CENTRAL_SERVER_URL_KEY);
        }
      } catch {
        // ignore
      }
    }
    try {
      getNativeHotspotBridge()?.setCentralAnnouncementUrl?.(normalized);
    } catch {
      // ignore
    }

    if (this.passiveWs && isPackagedWebViewOrigin()) {
      try {
        this.passiveWs.close();
      } catch {
        // ignore
      }
      this.passiveWs = null;
    }
    if (normalized) {
      void this.syncNow();
      this.connectPassiveSocket(normalized);
    }
    return normalized;
  }

  private async registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return null;
    }
    if (isPackagedWebViewOrigin()) return null;
    try {
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      this.swReg = reg;
      return reg;
    } catch {
      return null;
    }
  }

  public hasCompletedFirstLaunchPrompt(): boolean {
    if (typeof localStorage === 'undefined') return true;
    try {
      return localStorage.getItem(FIRST_LAUNCH_NOTIF_DONE_KEY) === '1';
    } catch {
      return true;
    }
  }

  public markFirstLaunchPromptCompleted() {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(FIRST_LAUNCH_NOTIF_DONE_KEY, '1');
    } catch {
      // ignore storage failures
    }
  }

  public shouldShowFirstLaunchPrompt(): boolean {
    if (typeof window === 'undefined') return false;
    if (this.hasCompletedFirstLaunchPrompt()) return false;
    const status = this.getPermissionStatus();
    if (status === 'granted') {
      this.markFirstLaunchPromptCompleted();
      return false;
    }
    return true;
  }

  public getPermissionStatus(): DeviceNotificationPermission {
    const bridge = getNativeHotspotBridge();
    if (bridge?.getNotificationPermissionState) {
      try {
        const state = bridge.getNotificationPermissionState();
        if (state === 'granted' || state === 'denied' || state === 'default') {
          return state;
        }
      } catch {
        // ignore native inspection errors
      }
    }
    if (bridge?.showSystemNotification) {
      return 'native';
    }
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    return Notification.permission as DeviceNotificationPermission;
  }

  public async requestDevicePermission(): Promise<DeviceNotificationPermission> {
    const bridge = getNativeHotspotBridge();
    if (bridge?.requestNotificationPermission) {
      try {
        const immediatelyGranted = bridge.requestNotificationPermission();
        if (immediatelyGranted) {
          this.emitSnapshot();
          return 'granted';
        }
        // Wait for Android system permission dialog callback if triggered
        await new Promise<void>((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            resolve();
          };
          const timer = window.setTimeout(finish, 4500);
          window.__hokmNativePermissionResult = () => {
            finish();
          };
        });
      } catch {
        // ignore
      }
      this.emitSnapshot();
      return bridge.getNotificationPermissionState
        ? this.getPermissionStatus()
        : 'native';
    }

    if (typeof window === 'undefined' || !('Notification' in window)) {
      this.emitSnapshot();
      return 'unsupported';
    }

    try {
      await this.registerServiceWorker();
      if (Notification.permission === 'default') {
        await Notification.requestPermission();
      }
    } catch {
      // ignore blocked permission prompt
    }
    this.emitSnapshot();
    return this.getPermissionStatus();
  }

  private async fireDeviceOsNotification(ann: OwnerAnnouncement) {
    if (this.osNotifiedIds.has(ann.id)) return;
    this.osNotifiedIds.add(ann.id);
    writeIdSet(OS_NOTIFIED_IDS_KEY, this.osNotifiedIds);

    const bridge = getNativeHotspotBridge();
    if (bridge?.showSystemNotification) {
      try {
        bridge.showSystemNotification(ann.title, ann.body, hashIdToInt(ann.id));
        return;
      } catch {
        // fall through to browser Notification API
      }
    }

    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    try {
      const reg =
        this.swReg ||
        (typeof navigator !== 'undefined' && 'serviceWorker' in navigator
          ? await navigator.serviceWorker.getRegistration('/')
          : undefined);
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(ann.title || 'اعلان جدید حکم', {
          body: ann.body,
          icon: '/icon-192.png',
          badge: '/favicon.png',
          tag: `hokm-announcement-${ann.id}`,
          renotify: true,
          data: { url: '/?openAnnouncements=1', id: ann.id },
        } as NotificationOptions);
        return;
      }
    } catch {
      // fallback to window Notification constructor
    }

    try {
      new Notification(ann.title || 'اعلان جدید حکم', {
        body: ann.body,
        icon: '/icon-192.png',
        tag: `hokm-announcement-${ann.id}`,
      });
    } catch {
      // ignore environments where direct Notification constructor is disallowed
    }
  }

  public publishLocalAnnouncement(
    titleInput: string,
    bodyInput: string,
    authorInput = 'مالک بازی'
  ):
    | { ok: true; announcement: OwnerAnnouncement; announcements: OwnerAnnouncement[] }
    | { ok: false; error: string } {
    const title = (titleInput.trim().replace(/\s+/g, ' ') || 'اطلاعیه جدید حکم').slice(0, 80);
    const body = bodyInput.trim();
    const author = authorInput.trim() || 'مالک بازی';

    if (title.length < 2) {
      return { ok: false, error: 'عنوان اعلان باید حداقل ۲ کاراکتر باشد' };
    }
    if (body.length < 3 || body.length > 600) {
      return { ok: false, error: 'متن اعلان باید بین ۳ تا ۶۰۰ کاراکتر باشد' };
    }

    const announcement: OwnerAnnouncement = {
      id: generateAnnouncementId(),
      title,
      body,
      author,
      createdAt: Date.now(),
    };

    const next = [announcement, ...this.announcements.filter((a) => a.id !== announcement.id)]
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 40);
    this.announcements = next;
    writeCachedAnnouncements(next);

    // Notify this device + other open tabs + connected Hotspot/LAN guests immediately
    soundFx.playNotificationChime();
    for (const cb of this.liveListeners) {
      cb(announcement);
    }
    void this.fireDeviceOsNotification(announcement);
    onlineClient.broadcastOwnerAnnouncements(next, announcement);
    try {
      this.broadcastChannel?.postMessage({
        type: 'announcement:new',
        announcement,
      });
    } catch {
      // ignore
    }

    this.emitSnapshot();
    return { ok: true, announcement, announcements: next };
  }

  public deleteLocalAnnouncement(id: string): OwnerAnnouncement[] {
    const next = this.announcements.filter((item) => item.id !== id);
    this.announcements = next;
    writeCachedAnnouncements(next);
    onlineClient.broadcastOwnerAnnouncements(next);
    try {
      this.broadcastChannel?.postMessage({
        type: 'announcements:list',
        announcements: next,
      });
    } catch {
      // ignore
    }
    this.emitSnapshot();
    return next;
  }

  private mergeIncomingList(incoming: OwnerAnnouncement[], notifyUnseen: boolean) {
    const prevIds = new Set(this.announcements.map((a) => a.id));
    const normalized = normalizeAnnouncementList(incoming);

    this.announcements = normalized;
    writeCachedAnnouncements(normalized);

    if (notifyUnseen) {
      const newlyAppeared = normalized.filter(
        (a) => !prevIds.has(a.id) && !this.seenIds.has(a.id)
      );
      if (newlyAppeared.length > 0) {
        const newest = newlyAppeared[0];
        soundFx.playNotificationChime();
        for (const cb of this.liveListeners) {
          cb(newest);
        }
        void this.fireDeviceOsNotification(newest);
      }
    }

    this.emitSnapshot();
  }

  private handleIncomingSingle(ann: OwnerAnnouncement) {
    if (!ann || typeof ann.id !== 'string') return;
    const exists = this.announcements.some((a) => a.id === ann.id);
    const next = normalizeAnnouncementList([ann, ...this.announcements]);
    this.announcements = next;
    writeCachedAnnouncements(next);

    if (!exists && !this.seenIds.has(ann.id)) {
      soundFx.playNotificationChime();
      for (const cb of this.liveListeners) {
        cb(ann);
      }
      void this.fireDeviceOsNotification(ann);
    }

    this.emitSnapshot();
  }

  public async syncNow(): Promise<void> {
    if (typeof window === 'undefined') return;
    const targetUrl = this.getCentralServerUrl();
    const shouldFetchDefaultOrigin = !isPackagedWebViewOrigin();
    const targetHost = onlineClient.getTargetHostAddress();

    const urlsToTry: string[] = [];
    if (shouldFetchDefaultOrigin) {
      urlsToTry.push(resolveApiUrl('/api/announcements'));
    }
    if (targetUrl) {
      urlsToTry.push(`${targetUrl}/api/announcements`);
    }
    if (isPackagedWebViewOrigin() && targetHost) {
      urlsToTry.push(resolveApiUrl('/api/announcements', targetHost));
    }

    for (const url of urlsToTry) {
      try {
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) continue;
        const data = (await res.json()) as {
          ok?: boolean;
          announcements?: OwnerAnnouncement[];
        };
        if (data.ok && Array.isArray(data.announcements)) {
          this.mergeIncomingList(data.announcements, true);
        }
      } catch {
        // ignore offline sync failures
      }
    }
  }

  private connectPassiveSocket(explicitHost?: string) {
    if (typeof window === 'undefined') return;
    if (isPackagedWebViewOrigin() && !explicitHost) return;
    if (
      this.passiveWs &&
      (this.passiveWs.readyState === WebSocket.OPEN ||
        this.passiveWs.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    try {
      const wsUrl = explicitHost
        ? `${explicitHost.replace(/^http/i, 'ws').replace(/\/+$/, '')}/ws`
        : resolveServerWsUrl();
      const ws = new WebSocket(wsUrl);
      this.passiveWs = ws;

      ws.onopen = () => {
        this.reconnectAttempts = 0;
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            type?: string;
            announcement?: OwnerAnnouncement;
            announcements?: OwnerAnnouncement[];
          };
          if (msg.type === 'announcement:new' && msg.announcement) {
            this.handleIncomingSingle(msg.announcement);
          } else if (msg.type === 'announcements:list' && Array.isArray(msg.announcements)) {
            this.mergeIncomingList(msg.announcements, true);
          }
        } catch {
          // ignore non-announcement WS frames
        }
      };

      ws.onclose = () => {
        if (this.passiveWs === ws) {
          this.passiveWs = null;
        }
        if (this.reconnectTimer !== null) {
          window.clearTimeout(this.reconnectTimer);
        }
        const delay = Math.min(30000, 1500 * Math.pow(1.6, this.reconnectAttempts));
        this.reconnectAttempts += 1;
        this.reconnectTimer = window.setTimeout(() => {
          this.reconnectTimer = null;
          this.connectPassiveSocket(explicitHost);
        }, delay);
      };

      ws.onerror = () => {
        // handled cleanly by onclose
      };
    } catch {
      // ignore WS failure
    }
  }

  public getSnapshot(): AnnouncementSnapshot {
    const unreadIds = new Set<string>();
    for (const ann of this.announcements) {
      if (!this.seenIds.has(ann.id)) {
        unreadIds.add(ann.id);
      }
    }
    return {
      announcements: this.announcements,
      unreadIds,
      unreadCount: unreadIds.size,
      permissionStatus: this.getPermissionStatus(),
    };
  }

  private emitSnapshot() {
    const snap = this.getSnapshot();
    for (const fn of this.snapshotListeners) {
      fn(snap);
    }
  }

  public subscribe(fn: SnapshotListener): () => void {
    this.snapshotListeners.add(fn);
    fn(this.getSnapshot());
    return () => this.snapshotListeners.delete(fn);
  }

  public onLiveAnnouncement(fn: LiveAnnouncementListener): () => void {
    this.liveListeners.add(fn);
    return () => this.liveListeners.delete(fn);
  }

  public markAllSeen() {
    let changed = false;
    for (const ann of this.announcements) {
      if (!this.seenIds.has(ann.id)) {
        this.seenIds.add(ann.id);
        changed = true;
      }
    }
    if (changed) {
      writeIdSet(SEEN_ANNOUNCEMENT_IDS_KEY, this.seenIds);
      this.emitSnapshot();
    }
  }

  public ingestExternalList(list: OwnerAnnouncement[]) {
    this.mergeIncomingList(list, false);
  }

  public dispose() {
    if (this.unsubOnlineClient) {
      this.unsubOnlineClient();
      this.unsubOnlineClient = null;
    }
    if (this.broadcastChannel) {
      try {
        this.broadcastChannel.close();
      } catch {
        // ignore
      }
      this.broadcastChannel = null;
    }
    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.passiveWs) {
      try {
        this.passiveWs.close();
      } catch {
        // ignore
      }
      this.passiveWs = null;
    }
    this.started = false;
  }
}

export const announcementClient = new AnnouncementClient();
