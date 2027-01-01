import type {
  DiscoveredLocalRoom,
  OnlineConnectionState,
  OnlineRoomView,
  OwnerAnnouncement,
  PlayerCount,
  Suit,
  ThreePlayerMode,
} from '../game/types';
import {
  DEFAULT_HOTSPOT_PORT,
  getNativeHotspotBridge,
  hasNativeHotspotBridge,
  LocalHotspotHostController,
  type NativeLanAddress,
} from './localHostBridge';

type RoomListener = (room: OnlineRoomView | null) => void;
type ErrorListener = (message: string) => void;
type StatusListener = (connected: boolean) => void;
type ConnectionStateListener = (state: OnlineConnectionState) => void;
type AnnouncementSocketListener = (payload: {
  type: 'announcement:new' | 'announcements:list';
  announcement?: OwnerAnnouncement;
  announcements?: OwnerAnnouncement[];
}) => void;

export interface SavedOnlineSession {
  roomCode: string;
  playerToken: string;
  playerName: string;
  savedAt: number;
  role?: 'host' | 'guest';
  hostAddress?: string;
}

export interface LocalNetworkSummary {
  addresses: NativeLanAddress[];
  defaultGatewayIp: string | null;
  port: number;
  isNativeHotspot: boolean;
}

const TOKEN_STORAGE_KEY = 'hokm_online_player_token';
const TAB_SESSION_KEY = 'hokm_online_tab_session_v1';
const LAST_SESSION_KEY = 'hokm_online_last_session_v1';
const TARGET_HOST_KEY = 'hokm_local_target_host_v1';
const SESSION_TTL_MS = 4 * 60 * 60 * 1000;
const DEFAULT_ANDROID_HOTSPOT_GATEWAY = '192.168.43.1';

export function isPackagedWebViewOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  const proto = window.location.protocol;
  const host = window.location.hostname;
  return (
    proto === 'file:' ||
    proto === 'capacitor:' ||
    proto === 'ionic:' ||
    host === 'appassets.androidplatform.net'
  );
}

export function parseHostAndPort(
  rawAddress: string,
  defaultPort: number
): { host: string; port: number } {
  const cleaned = rawAddress
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^wss?:\/\//i, '')
    .replace(/\/.*$/, '');
  if (!cleaned) {
    return { host: '', port: defaultPort };
  }
  const colonIdx = cleaned.lastIndexOf(':');
  if (colonIdx > 0) {
    const maybePort = Number(cleaned.slice(colonIdx + 1));
    if (Number.isInteger(maybePort) && maybePort > 0 && maybePort <= 65535) {
      return { host: cleaned.slice(0, colonIdx), port: maybePort };
    }
  }
  return { host: cleaned, port: defaultPort };
}

export function resolveServerHttpBase(explicitTargetHost?: string): string {
  if (typeof window === 'undefined') return 'http://localhost:3000';
  const target = (explicitTargetHost ?? '').trim();
  if (target) {
    const { host, port } = parseHostAndPort(
      target,
      isPackagedWebViewOrigin() ? DEFAULT_HOTSPOT_PORT : Number(window.location.port || 3000)
    );
    return `http://${host}:${port}`;
  }
  if (!isPackagedWebViewOrigin()) {
    return window.location.origin;
  }
  return `http://${DEFAULT_ANDROID_HOTSPOT_GATEWAY}:${DEFAULT_HOTSPOT_PORT}`;
}

export function resolveApiUrl(apiPath: string, explicitTargetHost?: string): string {
  const base = resolveServerHttpBase(explicitTargetHost).replace(/\/+$/, '');
  const normalizedPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  return `${base}${normalizedPath}`;
}

export function resolveServerWsUrl(explicitTargetHost?: string): string {
  const target = (explicitTargetHost ?? '').trim();
  if (target) {
    const { host, port } = parseHostAndPort(
      target,
      isPackagedWebViewOrigin() ? DEFAULT_HOTSPOT_PORT : 3000
    );
    return `ws://${host}:${port}/ws`;
  }
  if (typeof window === 'undefined' || isPackagedWebViewOrigin()) {
    return `ws://${DEFAULT_ANDROID_HOTSPOT_GATEWAY}:${DEFAULT_HOTSPOT_PORT}/ws`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

function getOrCreateToken(): string {
  try {
    const existing = sessionStorage.getItem(TOKEN_STORAGE_KEY);
    if (existing) return existing;
    const created =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `tk_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(TOKEN_STORAGE_KEY, created);
    return created;
  } catch {
    return `tk_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

function readStoredSession(storage: Storage, key: string): SavedOnlineSession | null {
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedOnlineSession>;
    if (
      !parsed ||
      typeof parsed.roomCode !== 'string' ||
      typeof parsed.playerToken !== 'string' ||
      !parsed.roomCode ||
      !parsed.playerToken
    ) {
      return null;
    }
    const savedAt = typeof parsed.savedAt === 'number' ? parsed.savedAt : 0;
    if (savedAt > 0 && Date.now() - savedAt > SESSION_TTL_MS) {
      storage.removeItem(key);
      return null;
    }
    return {
      roomCode: parsed.roomCode.toUpperCase(),
      playerToken: parsed.playerToken,
      playerName:
        typeof parsed.playerName === 'string' && parsed.playerName
          ? parsed.playerName
          : 'بازیکن',
      savedAt,
      role: parsed.role === 'host' ? 'host' : 'guest',
      hostAddress:
        typeof parsed.hostAddress === 'string' ? parsed.hostAddress : undefined,
    };
  } catch {
    return null;
  }
}

export class OnlineClient {
  private ws: WebSocket | null = null;
  private nativeHostController: LocalHotspotHostController;
  private nativeGuestConnected = false;
  private nativeGuestConnecting = false;
  private nativeGuestConnectResolve: (() => void) | null = null;
  private nativeGuestConnectReject: ((err: Error) => void) | null = null;
  private transportMode: 'native_host' | 'native_guest' | 'web_ws' = 'web_ws';
  private targetHostAddress = '';
  private roomListeners = new Set<RoomListener>();
  private errorListeners = new Set<ErrorListener>();
  private statusListeners = new Set<StatusListener>();
  private connectionStateListeners = new Set<ConnectionStateListener>();
  private announcementSocketListeners = new Set<AnnouncementSocketListener>();
  private currentRoom: OnlineRoomView | null = null;
  private playerToken: string = getOrCreateToken();
  private connectPromise: Promise<void> | null = null;
  private pingTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;
  private shouldMaintainConnection = false;
  private activeRoomCode: string | null = null;
  private activePlayerName = 'بازیکن';
  private connectionState: OnlineConnectionState = 'idle';
  private pendingReconnectResolve: ((room: OnlineRoomView | null) => void) | null = null;
  private discoveryWaiters = new Set<(rooms: DiscoveredLocalRoom[]) => void>();
  private roomCheckWaiters = new Map<string, (exists: boolean) => void>();

  constructor() {
    this.nativeHostController = new LocalHotspotHostController(
      (room) => {
        if (room) {
          this.activeRoomCode = room.roomCode;
          this.shouldMaintainConnection = true;
          this.setConnectionState('connected');
          this.persistActiveSession(
            room.roomCode,
            this.playerToken,
            this.activePlayerName,
            'host',
            ''
          );
          this.emitRoom(room);
        } else {
          this.emitRoom(null);
        }
      },
      (errMsg) => {
        this.emitError(errMsg);
      }
    );

    if (typeof window !== 'undefined') {
      try {
        const storedAddr = localStorage.getItem(TARGET_HOST_KEY);
        if (storedAddr) {
          this.targetHostAddress = storedAddr;
        } else if (isPackagedWebViewOrigin()) {
          this.targetHostAddress = this.detectNativeDefaultGateway();
        }
      } catch {
        // ignore
      }

      window.__hokmNativeGuestEvent = (rawJson: string) => {
        this.handleNativeGuestEvent(rawJson);
      };

      window.__hokmNativeDiscoveryResult = (rawJson: string) => {
        let rooms: DiscoveredLocalRoom[] = [];
        try {
          const parsed = JSON.parse(rawJson);
          if (Array.isArray(parsed)) {
            rooms = parsed as DiscoveredLocalRoom[];
          }
        } catch {
          rooms = [];
        }
        for (const resolveFn of this.discoveryWaiters) {
          resolveFn(rooms);
        }
        this.discoveryWaiters.clear();
      };

      window.__hokmNativeRoomCheckResult = (rawJson: string) => {
        try {
          const parsed = JSON.parse(rawJson) as {
            requestId?: string;
            exists?: boolean;
          };
          if (parsed.requestId && this.roomCheckWaiters.has(parsed.requestId)) {
            const fn = this.roomCheckWaiters.get(parsed.requestId)!;
            this.roomCheckWaiters.delete(parsed.requestId);
            fn(Boolean(parsed.exists));
          }
        } catch {
          // ignore
        }
      };

      window.addEventListener('online', () => {
        if (
          this.shouldMaintainConnection &&
          this.activeRoomCode &&
          this.transportMode !== 'native_host'
        ) {
          this.reconnectAttempt = 0;
          void this.reconnectNow();
        }
      });

      document.addEventListener('visibilitychange', () => {
        if (
          document.visibilityState === 'visible' &&
          this.shouldMaintainConnection &&
          this.activeRoomCode &&
          this.transportMode !== 'native_host' &&
          !this.isSocketOpen()
        ) {
          this.reconnectAttempt = 0;
          void this.reconnectNow();
        }
      });
    }
  }

  private detectNativeDefaultGateway(): string {
    const bridge = getNativeHotspotBridge();
    if (bridge?.getDiscoveryInfoJson) {
      try {
        const parsed = JSON.parse(bridge.getDiscoveryInfoJson()) as {
          gatewayIp?: string;
        };
        if (parsed.gatewayIp) return parsed.gatewayIp;
      } catch {
        // fallback below
      }
    }
    return DEFAULT_ANDROID_HOTSPOT_GATEWAY;
  }

  private isSocketOpen(): boolean {
    if (this.transportMode === 'native_host') {
      return this.nativeHostController.isHosting();
    }
    if (this.transportMode === 'native_guest') {
      return this.nativeGuestConnected;
    }
    return Boolean(this.ws && this.ws.readyState === WebSocket.OPEN);
  }

  public isNativeHotspotAvailable(): boolean {
    return hasNativeHotspotBridge();
  }

  public getTargetHostAddress(): string {
    return this.targetHostAddress;
  }

  public setTargetHostAddress(addr: string) {
    this.targetHostAddress = addr.trim();
    try {
      if (this.targetHostAddress) {
        localStorage.setItem(TARGET_HOST_KEY, this.targetHostAddress);
      } else {
        localStorage.removeItem(TARGET_HOST_KEY);
      }
    } catch {
      // ignore
    }
  }

  public requestLocalPermissions() {
    try {
      getNativeHotspotBridge()?.requestLocalNetworkPermissions?.();
    } catch {
      // ignore
    }
  }

  public async getLocalNetworkInfo(): Promise<LocalNetworkSummary> {
    const bridge = getNativeHotspotBridge();
    if (bridge?.getLocalIpAddressesJson) {
      let addresses: NativeLanAddress[] = [];
      let defaultGatewayIp: string | null = DEFAULT_ANDROID_HOTSPOT_GATEWAY;
      try {
        addresses = JSON.parse(bridge.getLocalIpAddressesJson() || '[]') as NativeLanAddress[];
      } catch {
        addresses = [];
      }
      if (bridge.getDiscoveryInfoJson) {
        try {
          const info = JSON.parse(bridge.getDiscoveryInfoJson() || '{}') as {
            gatewayIp?: string;
          };
          if (info.gatewayIp) defaultGatewayIp = info.gatewayIp;
        } catch {
          // ignore
        }
      }
      return {
        addresses,
        defaultGatewayIp,
        port: DEFAULT_HOTSPOT_PORT,
        isNativeHotspot: true,
      };
    }

    if (!isPackagedWebViewOrigin()) {
      try {
        const res = await fetch(resolveApiUrl('/api/lan-info'));
        if (res.ok) {
          const data = (await res.json()) as {
            addresses?: NativeLanAddress[];
            port?: number;
          };
          return {
            addresses: data.addresses ?? [],
            defaultGatewayIp: null,
            port: data.port ?? Number(window.location.port || 3000),
            isNativeHotspot: false,
          };
        }
      } catch {
        // ignore offline fallback
      }
    }

    return {
      addresses: [],
      defaultGatewayIp: isPackagedWebViewOrigin() ? DEFAULT_ANDROID_HOTSPOT_GATEWAY : null,
      port: isPackagedWebViewOrigin() ? DEFAULT_HOTSPOT_PORT : 3000,
      isNativeHotspot: hasNativeHotspotBridge(),
    };
  }

  public async discoverLocalRooms(timeoutMs = 1100): Promise<DiscoveredLocalRoom[]> {
    const bridge = getNativeHotspotBridge();
    if (bridge?.startDiscoverLocalRooms) {
      bridge.requestLocalNetworkPermissions?.();
      return new Promise<DiscoveredLocalRoom[]>((resolve) => {
        const timer = window.setTimeout(() => {
          this.discoveryWaiters.delete(onResult);
          resolve([]);
        }, timeoutMs + 500);
        const onResult = (rooms: DiscoveredLocalRoom[]) => {
          window.clearTimeout(timer);
          resolve(rooms);
        };
        this.discoveryWaiters.add(onResult);
        try {
          bridge.startDiscoverLocalRooms!(timeoutMs);
        } catch {
          window.clearTimeout(timer);
          this.discoveryWaiters.delete(onResult);
          resolve([]);
        }
      });
    }

    // Browser / Desktop LAN mode: query same-origin or configured host /api/rooms
    try {
      const targetUrl = resolveApiUrl('/api/rooms', this.targetHostAddress || undefined);
      const res = await fetch(targetUrl);
      if (!res.ok) return [];
      const data = (await res.json()) as {
        ok?: boolean;
        rooms?: Array<{
          roomCode: string;
          hostName: string;
          playerCount: PlayerCount;
          threePlayerMode: ThreePlayerMode;
          started: boolean;
          filledCount: number;
        }>;
      };
      if (!data.ok || !Array.isArray(data.rooms)) return [];
      const hostParsed = this.targetHostAddress
        ? parseHostAndPort(this.targetHostAddress, 3000)
        : {
            host: window.location.hostname || 'localhost',
            port: Number(window.location.port || (window.location.protocol === 'https:' ? 443 : 80)),
          };
      return data.rooms.map((r) => ({
        hostIp: hostParsed.host,
        port: hostParsed.port,
        roomCode: r.roomCode,
        hostName: r.hostName,
        playerCount: r.playerCount,
        threePlayerMode: r.threePlayerMode,
        filledCount: r.filledCount,
        started: r.started,
        source: 'lan' as const,
      }));
    } catch {
      return [];
    }
  }

  public getToken(): string {
    return this.playerToken;
  }

  public getRoom(): OnlineRoomView | null {
    return this.currentRoom;
  }

  public getConnectionState(): OnlineConnectionState {
    return this.connectionState;
  }

  public getTabSession(): SavedOnlineSession | null {
    if (typeof sessionStorage === 'undefined') return null;
    return readStoredSession(sessionStorage, TAB_SESSION_KEY);
  }

  public getSavedLastSession(): SavedOnlineSession | null {
    if (typeof localStorage === 'undefined') return null;
    return readStoredSession(localStorage, LAST_SESSION_KEY);
  }

  private persistActiveSession(
    roomCode: string,
    playerToken: string,
    playerName: string,
    role: 'host' | 'guest' = this.transportMode === 'native_host' ? 'host' : 'guest',
    hostAddress: string = this.targetHostAddress
  ) {
    const payload: SavedOnlineSession = {
      roomCode: roomCode.toUpperCase(),
      playerToken,
      playerName: playerName.trim() || 'بازیکن',
      savedAt: Date.now(),
      role,
      hostAddress: hostAddress || undefined,
    };
    const serialized = JSON.stringify(payload);
    try {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, playerToken);
      sessionStorage.setItem(TAB_SESSION_KEY, serialized);
    } catch {
      // ignore
    }
    try {
      localStorage.setItem(LAST_SESSION_KEY, serialized);
    } catch {
      // ignore
    }
  }

  public clearSavedSession() {
    try {
      sessionStorage.removeItem(TAB_SESSION_KEY);
    } catch {
      // ignore
    }
    try {
      localStorage.removeItem(LAST_SESSION_KEY);
    } catch {
      // ignore
    }
  }

  public onRoomChange(fn: RoomListener): () => void {
    this.roomListeners.add(fn);
    fn(this.currentRoom);
    return () => this.roomListeners.delete(fn);
  }

  public onError(fn: ErrorListener): () => void {
    this.errorListeners.add(fn);
    return () => this.errorListeners.delete(fn);
  }

  public onStatusChange(fn: StatusListener): () => void {
    this.statusListeners.add(fn);
    fn(this.isSocketOpen());
    return () => this.statusListeners.delete(fn);
  }

  public onConnectionStateChange(fn: ConnectionStateListener): () => void {
    this.connectionStateListeners.add(fn);
    fn(this.connectionState);
    return () => this.connectionStateListeners.delete(fn);
  }

  public onAnnouncementMessage(fn: AnnouncementSocketListener): () => void {
    this.announcementSocketListeners.add(fn);
    return () => this.announcementSocketListeners.delete(fn);
  }

  public broadcastOwnerAnnouncements(
    announcements: OwnerAnnouncement[],
    newest?: OwnerAnnouncement
  ) {
    if (this.transportMode === 'native_host') {
      this.nativeHostController.broadcastAnnouncements(announcements, newest);
    }
  }

  private emitRoom(room: OnlineRoomView | null) {
    this.currentRoom = room;
    for (const fn of this.roomListeners) fn(room);
  }

  private emitError(message: string) {
    for (const fn of this.errorListeners) fn(message);
  }

  private setConnectionState(next: OnlineConnectionState) {
    this.connectionState = next;
    const isConnected = next === 'connected';
    for (const fn of this.statusListeners) fn(isConnected);
    for (const fn of this.connectionStateListeners) fn(next);
  }

  private clearReconnectTimer() {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private scheduleAutoReconnect() {
    if (
      !this.shouldMaintainConnection ||
      !this.activeRoomCode ||
      this.transportMode === 'native_host'
    ) {
      return;
    }
    if (this.reconnectTimer !== null) return;
    const delayMs = Math.min(7000, 750 * Math.pow(1.6, this.reconnectAttempt));
    this.reconnectAttempt += 1;
    this.setConnectionState('reconnecting');
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      void this.reconnectNow();
    }, delayMs);
  }

  private handleIncomingSocketMessage(rawData: string) {
    try {
      const msg = JSON.parse(rawData) as {
        type: string;
        room?: OnlineRoomView;
        playerToken?: string;
        message?: string;
      };
      if (msg.type === 'room:joined' || msg.type === 'room:state') {
        if (msg.playerToken) {
          this.playerToken = msg.playerToken;
        }
        if (msg.room) {
          this.activeRoomCode = msg.room.roomCode;
          this.shouldMaintainConnection = true;
          const mySlot = msg.room.slots.find((s) => s.name === this.activePlayerName);
          if (msg.room.game?.playerNames?.bottom) {
            this.activePlayerName = msg.room.game.playerNames.bottom;
          } else if (mySlot) {
            this.activePlayerName = mySlot.name;
          }
          this.persistActiveSession(
            msg.room.roomCode,
            this.playerToken,
            this.activePlayerName
          );
          this.emitRoom(msg.room);
          if (this.pendingReconnectResolve) {
            const resFn = this.pendingReconnectResolve;
            this.pendingReconnectResolve = null;
            resFn(msg.room);
          }
        }
      } else if (msg.type === 'reconnect:failed') {
        this.shouldMaintainConnection = false;
        this.activeRoomCode = null;
        this.clearReconnectTimer();
        this.clearSavedSession();
        this.emitRoom(null);
        if (msg.message) {
          this.emitError(msg.message);
        }
        if (this.pendingReconnectResolve) {
          const resFn = this.pendingReconnectResolve;
          this.pendingReconnectResolve = null;
          resFn(null);
        }
      } else if (msg.type === 'room:left') {
        this.emitRoom(null);
      } else if (
        msg.type === 'announcement:new' ||
        msg.type === 'announcements:list'
      ) {
        const annPayload = msg as unknown as {
          type: 'announcement:new' | 'announcements:list';
          announcement?: OwnerAnnouncement;
          announcements?: OwnerAnnouncement[];
        };
        for (const fn of this.announcementSocketListeners) {
          fn(annPayload);
        }
      } else if (msg.type === 'error' && msg.message) {
        this.emitError(msg.message);
      }
    } catch {
      // ignore malformed messages
    }
  }

  private handleNativeGuestEvent(rawJson: string) {
    let evt: { event?: string; data?: string; message?: string };
    try {
      evt = JSON.parse(rawJson) as typeof evt;
    } catch {
      return;
    }

    if (evt.event === 'open') {
      this.nativeGuestConnected = true;
      this.nativeGuestConnecting = false;
      this.reconnectAttempt = 0;
      this.clearReconnectTimer();
      this.setConnectionState('connected');

      if (this.pingTimer !== null) window.clearInterval(this.pingTimer);
      this.pingTimer = window.setInterval(() => {
        if (this.nativeGuestConnected) {
          getNativeHotspotBridge()?.guestSend?.(JSON.stringify({ type: 'ping' }));
        }
      }, 15000);

      if (this.nativeGuestConnectResolve) {
        const res = this.nativeGuestConnectResolve;
        this.nativeGuestConnectResolve = null;
        this.nativeGuestConnectReject = null;
        res();
      }

      if (this.shouldMaintainConnection && this.activeRoomCode) {
        getNativeHotspotBridge()?.guestSend?.(
          JSON.stringify({
            type: 'room:reconnect',
            roomCode: this.activeRoomCode,
            playerToken: this.playerToken,
            playerName: this.activePlayerName,
          })
        );
      }
      return;
    }

    if (evt.event === 'message' && evt.data) {
      this.handleIncomingSocketMessage(evt.data);
      return;
    }

    if (evt.event === 'error' || evt.event === 'close') {
      const wasConnecting = this.nativeGuestConnecting;
      this.nativeGuestConnected = false;
      this.nativeGuestConnecting = false;
      if (this.pingTimer !== null) {
        window.clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      if (wasConnecting && this.nativeGuestConnectReject) {
        const rej = this.nativeGuestConnectReject;
        this.nativeGuestConnectResolve = null;
        this.nativeGuestConnectReject = null;
        rej(
          new Error(
            evt.message ||
              'اتصال به گوشی میزبان برقرار نشد؛ نقطه اتصال و آدرس IP را بررسی کنید'
          )
        );
      }
      if (this.shouldMaintainConnection && this.activeRoomCode) {
        this.scheduleAutoReconnect();
      } else {
        this.setConnectionState(this.activeRoomCode ? 'disconnected' : 'idle');
      }
    }
  }

  public async reconnectNow(): Promise<void> {
    if (!this.shouldMaintainConnection || !this.activeRoomCode) return;
    if (this.transportMode === 'native_host') return;
    this.clearReconnectTimer();
    try {
      await this.connect();
      const payload = JSON.stringify({
        type: 'room:reconnect',
        roomCode: this.activeRoomCode,
        playerToken: this.playerToken,
        playerName: this.activePlayerName,
      });
      if (this.transportMode === 'native_guest') {
        if (this.nativeGuestConnected) {
          getNativeHotspotBridge()?.guestSend?.(payload);
        }
      } else if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(payload);
      }
    } catch {
      this.scheduleAutoReconnect();
    }
  }

  public connect(): Promise<void> {
    if (this.transportMode === 'native_host') {
      return Promise.resolve();
    }

    const bridge = getNativeHotspotBridge();
    if (bridge?.guestConnect && isPackagedWebViewOrigin()) {
      this.transportMode = 'native_guest';
      if (this.nativeGuestConnected) return Promise.resolve();
      if (this.connectPromise && this.nativeGuestConnecting) return this.connectPromise;

      this.setConnectionState(this.shouldMaintainConnection ? 'reconnecting' : 'connecting');
      const target = this.targetHostAddress || this.detectNativeDefaultGateway();
      const { host, port } = parseHostAndPort(target, DEFAULT_HOTSPOT_PORT);
      if (!host) {
        this.setConnectionState('disconnected');
        return Promise.reject(new Error('آدرس IP گوشی میزبان را وارد کنید'));
      }

      this.nativeGuestConnecting = true;
      this.connectPromise = new Promise<void>((resolve, reject) => {
        const failTimer = window.setTimeout(() => {
          if (!this.nativeGuestConnected) {
            this.nativeGuestConnecting = false;
            this.connectPromise = null;
            this.nativeGuestConnectResolve = null;
            this.nativeGuestConnectReject = null;
            this.setConnectionState(
              this.shouldMaintainConnection ? 'reconnecting' : 'disconnected'
            );
            reject(
              new Error('اتصال به میزبان برقرار نشد؛ مطمئن شوید به نقطه اتصال میزبان متصل هستید')
            );
          }
        }, 8500);

        this.nativeGuestConnectResolve = () => {
          window.clearTimeout(failTimer);
          this.connectPromise = null;
          resolve();
        };
        this.nativeGuestConnectReject = (err) => {
          window.clearTimeout(failTimer);
          this.connectPromise = null;
          reject(err);
        };

        try {
          const resRaw = bridge.guestConnect!(host, port);
          const res = JSON.parse(resRaw || '{}') as { ok?: boolean; error?: string };
          if (!res.ok) {
            window.clearTimeout(failTimer);
            this.nativeGuestConnecting = false;
            this.connectPromise = null;
            this.nativeGuestConnectResolve = null;
            this.nativeGuestConnectReject = null;
            reject(new Error(res.error || 'خطا در اتصال به میزبان'));
          }
        } catch (err) {
          window.clearTimeout(failTimer);
          this.nativeGuestConnecting = false;
          this.connectPromise = null;
          this.nativeGuestConnectResolve = null;
          this.nativeGuestConnectReject = null;
          reject(err instanceof Error ? err : new Error('خطا در اتصال شبکه محلی'));
        }
      });
      return this.connectPromise;
    }

    this.transportMode = 'web_ws';
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }
    if (this.connectPromise) {
      return this.connectPromise;
    }

    this.setConnectionState(this.shouldMaintainConnection ? 'reconnecting' : 'connecting');

    this.connectPromise = new Promise<void>((resolve, reject) => {
      const url = resolveServerWsUrl(this.targetHostAddress || undefined);
      let ws: WebSocket;
      try {
        ws = new WebSocket(url);
      } catch {
        this.connectPromise = null;
        this.setConnectionState(this.shouldMaintainConnection ? 'reconnecting' : 'disconnected');
        reject(new Error('امکان برقراری اتصال با سرور محلی وجود ندارد'));
        return;
      }

      this.ws = ws;
      let settled = false;

      const failTimer = window.setTimeout(() => {
        if (ws.readyState !== WebSocket.OPEN) {
          this.connectPromise = null;
          try {
            ws.close();
          } catch {
            // ignore
          }
          if (!settled) {
            settled = true;
            this.setConnectionState(
              this.shouldMaintainConnection ? 'reconnecting' : 'disconnected'
            );
            reject(new Error('اتصال به میزبان محلی برقرار نشد؛ شبکه وای‌فای را بررسی کنید'));
          }
        }
      }, 8500);

      ws.onopen = () => {
        window.clearTimeout(failTimer);
        this.connectPromise = null;
        this.reconnectAttempt = 0;
        this.clearReconnectTimer();
        this.setConnectionState('connected');

        if (this.pingTimer !== null) window.clearInterval(this.pingTimer);
        this.pingTimer = window.setInterval(() => {
          if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 15000);

        if (!settled) {
          settled = true;
          resolve();
        }

        if (this.shouldMaintainConnection && this.activeRoomCode && this.ws === ws) {
          ws.send(
            JSON.stringify({
              type: 'room:reconnect',
              roomCode: this.activeRoomCode,
              playerToken: this.playerToken,
              playerName: this.activePlayerName,
            })
          );
        }
      };

      ws.onmessage = (event) => {
        this.handleIncomingSocketMessage(String(event.data));
      };

      ws.onerror = () => {
        if (!settled && ws.readyState !== WebSocket.OPEN) {
          this.setConnectionState(this.shouldMaintainConnection ? 'reconnecting' : 'disconnected');
        }
      };

      ws.onclose = () => {
        window.clearTimeout(failTimer);
        if (this.ws === ws) {
          this.ws = null;
        }
        this.connectPromise = null;
        if (this.pingTimer !== null) {
          window.clearInterval(this.pingTimer);
          this.pingTimer = null;
        }
        if (!settled) {
          settled = true;
          reject(new Error('اتصال با میزبان بسته شد'));
        }
        if (this.shouldMaintainConnection && this.activeRoomCode) {
          this.scheduleAutoReconnect();
        } else {
          this.setConnectionState(this.activeRoomCode ? 'disconnected' : 'idle');
        }
      };
    });

    return this.connectPromise;
  }

  private async send(payload: Record<string, unknown>) {
    if (this.transportMode === 'native_host') {
      this.nativeHostController.executeHostAction(payload);
      return;
    }

    await this.connect();

    if (this.transportMode === 'native_guest') {
      const sent = getNativeHotspotBridge()?.guestSend?.(JSON.stringify(payload));
      if (!sent) {
        throw new Error('ارتباط با گوشی میزبان برقرار نیست');
      }
      return;
    }

    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error('اتصال با سرور محلی برقرار نیست');
    }
    this.ws.send(JSON.stringify(payload));
  }

  public async verifyRoomExists(
    roomCode: string,
    explicitTargetHost?: string
  ): Promise<boolean> {
    const cleaned = roomCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleaned.length < 4) return false;

    const saved = this.getSavedLastSession();
    if (
      saved?.role === 'host' &&
      saved.roomCode === cleaned &&
      this.nativeHostController.hasPersistedRoom(cleaned)
    ) {
      return true;
    }

    const target = (explicitTargetHost ?? this.targetHostAddress).trim();
    const bridge = getNativeHotspotBridge();
    if (bridge?.checkRemoteRoomAsync && isPackagedWebViewOrigin()) {
      const { host, port } = parseHostAndPort(
        target || this.detectNativeDefaultGateway(),
        DEFAULT_HOTSPOT_PORT
      );
      const reqId = `chk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      return new Promise<boolean>((resolve) => {
        const timer = window.setTimeout(() => {
          this.roomCheckWaiters.delete(reqId);
          resolve(false);
        }, 2800);
        this.roomCheckWaiters.set(reqId, (exists) => {
          window.clearTimeout(timer);
          resolve(exists);
        });
        try {
          bridge.checkRemoteRoomAsync!(reqId, host, port, cleaned);
        } catch {
          window.clearTimeout(timer);
          this.roomCheckWaiters.delete(reqId);
          resolve(false);
        }
      });
    }

    try {
      const res = await fetch(
        resolveApiUrl(`/api/rooms/${encodeURIComponent(cleaned)}`, target || undefined)
      );
      if (!res.ok) return false;
      const data = (await res.json()) as { ok?: boolean };
      return Boolean(data.ok);
    } catch {
      return false;
    }
  }

  public async createRoom(
    playerCount: PlayerCount,
    playerName: string,
    threePlayerMode: ThreePlayerMode = 'normal'
  ) {
    this.activePlayerName = playerName.trim() || 'میزبان';
    this.shouldMaintainConnection = false;
    this.activeRoomCode = null;

    if (hasNativeHotspotBridge()) {
      this.closeNonHostSockets();
      this.transportMode = 'native_host';
      this.nativeHostController.createHostRoom(
        playerCount,
        this.activePlayerName,
        this.playerToken,
        threePlayerMode
      );
      return;
    }

    this.transportMode = 'web_ws';
    await this.send({
      type: 'room:create',
      playerCount,
      threePlayerMode,
      playerName: this.activePlayerName,
      playerToken: this.playerToken,
    });
  }

  public async joinRoom(
    roomCode: string,
    playerName: string,
    explicitHostAddress?: string
  ) {
    this.activePlayerName = playerName.trim() || 'بازیکن';
    this.shouldMaintainConnection = false;
    this.activeRoomCode = null;
    const cleanedCode = roomCode.trim().toUpperCase();

    if (explicitHostAddress !== undefined) {
      this.setTargetHostAddress(explicitHostAddress);
    } else if (isPackagedWebViewOrigin() && getNativeHotspotBridge()?.startDiscoverLocalRooms) {
      const discovered = await this.discoverLocalRooms(950);
      const match = discovered.find((r) => r.roomCode.toUpperCase() === cleanedCode);
      if (match?.hostIp) {
        this.setTargetHostAddress(`${match.hostIp}:${match.port || DEFAULT_HOTSPOT_PORT}`);
      } else {
        this.setTargetHostAddress(this.detectNativeDefaultGateway());
      }
    }

    if (this.transportMode === 'native_host' && this.nativeHostController.isHosting()) {
      const resumedHostRoom = this.nativeHostController.restoreHostRoom(
        cleanedCode,
        this.playerToken,
        this.activePlayerName
      );
      if (resumedHostRoom) {
        this.activeRoomCode = cleanedCode;
        this.shouldMaintainConnection = true;
        this.setConnectionState('connected');
        this.persistActiveSession(cleanedCode, this.playerToken, this.activePlayerName, 'host', '');
        return;
      }
      this.nativeHostController.stopHosting();
    }
    this.transportMode =
      getNativeHotspotBridge()?.guestConnect && isPackagedWebViewOrigin()
        ? 'native_guest'
        : 'web_ws';

    await this.send({
      type: 'room:join',
      roomCode: cleanedCode,
      playerName: this.activePlayerName,
      playerToken: this.playerToken,
    });
  }

  public async reconnectSavedSession(
    session: SavedOnlineSession
  ): Promise<OnlineRoomView | null> {
    this.playerToken = session.playerToken;
    this.activeRoomCode = session.roomCode.toUpperCase();
    this.activePlayerName = session.playerName || 'بازیکن';
    if (session.hostAddress) {
      this.setTargetHostAddress(session.hostAddress);
    }
    try {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, this.playerToken);
    } catch {
      // ignore
    }

    if (session.role === 'host' && hasNativeHotspotBridge()) {
      this.transportMode = 'native_host';
      const restored = this.nativeHostController.restoreHostRoom(
        this.activeRoomCode,
        this.playerToken,
        this.activePlayerName
      );
      if (restored) {
        return restored;
      }
    }

    this.shouldMaintainConnection = true;
    const exists = await this.verifyRoomExists(this.activeRoomCode, session.hostAddress);
    if (!exists) {
      this.shouldMaintainConnection = false;
      this.activeRoomCode = null;
      this.clearSavedSession();
      return null;
    }

    return await new Promise<OnlineRoomView | null>((resolve) => {
      const timeout = window.setTimeout(() => {
        if (this.pendingReconnectResolve) {
          this.pendingReconnectResolve = null;
          resolve(null);
        }
      }, 6500);

      this.pendingReconnectResolve = (room) => {
        window.clearTimeout(timeout);
        resolve(room);
      };

      this.send({
        type: 'room:reconnect',
        roomCode: this.activeRoomCode,
        playerToken: this.playerToken,
        playerName: this.activePlayerName,
      }).catch(() => {
        window.clearTimeout(timeout);
        if (this.pendingReconnectResolve) {
          this.pendingReconnectResolve = null;
          resolve(null);
        }
      });
    });
  }

  public async sendChat(text: string) {
    const cleaned = text.trim();
    if (!cleaned) return;
    await this.send({ type: 'chat:send', text: cleaned });
  }

  public async fillBots() {
    await this.send({ type: 'room:fill_bots' });
  }

  public async kickSlot(slotIndex: number) {
    await this.send({ type: 'room:kick_slot', slotIndex });
  }

  public async replaceWithBot(slotIndex: number) {
    await this.send({ type: 'room:replace_bot', slotIndex });
  }

  public async startGame() {
    await this.send({ type: 'room:start' });
  }

  public async chooseHokm(suit: Suit) {
    await this.send({ type: 'game:choose_hokm', suit });
  }

  public async discard2P(cardIds: string[]) {
    await this.send({ type: 'game:discard2p', cardIds });
  }

  public async drawDecision2P(keep: boolean) {
    await this.send({ type: 'game:draw2p', keep });
  }

  public async playCard(cardId: string) {
    await this.send({ type: 'game:play_card', cardId });
  }

  public async jarimehGiveCard(cardId: string) {
    await this.send({ type: 'game:jarimeh_give', cardId });
  }

  public async jarimehReturnCard(cardId: string) {
    await this.send({ type: 'game:jarimeh_return', cardId });
  }

  public async nextHand() {
    await this.send({ type: 'game:next_hand' });
  }

  private closeNonHostSockets() {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    this.nativeGuestConnected = false;
    this.nativeGuestConnecting = false;
    try {
      getNativeHotspotBridge()?.guestDisconnect?.();
    } catch {
      // ignore
    }
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'room:leave' }));
        }
        this.ws.close(1000, 'user_left');
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }

  public leaveRoomToMenu() {
    this.shouldMaintainConnection = false;
    this.clearReconnectTimer();

    if (this.transportMode === 'native_host') {
      this.nativeHostController.leaveActiveRoomForMenu();
      // Keep native_host mode and the saved session so the host can reclaim
      // the same seat by room code during the 10-second grace period.
    } else {
      if (this.transportMode === 'native_guest' && this.nativeGuestConnected) {
        try {
          getNativeHotspotBridge()?.guestSend?.(JSON.stringify({ type: 'room:leave' }));
        } catch {
          // ignore
        }
      }
      this.closeNonHostSockets();
      this.transportMode = 'web_ws';
    }

    this.activeRoomCode = null;
    this.setConnectionState('idle');
    this.emitRoom(null);
  }

  public leaveRoom() {
    this.shouldMaintainConnection = false;
    this.activeRoomCode = null;
    this.clearReconnectTimer();
    this.clearSavedSession();

    if (this.transportMode === 'native_host') {
      this.nativeHostController.stopHosting();
    } else if (this.transportMode === 'native_guest') {
      if (this.nativeGuestConnected) {
        try {
          getNativeHotspotBridge()?.guestSend?.(JSON.stringify({ type: 'room:leave' }));
        } catch {
          // ignore
        }
      }
      this.closeNonHostSockets();
    } else {
      this.closeNonHostSockets();
    }

    this.transportMode = 'web_ws';
    this.setConnectionState('idle');
    this.emitRoom(null);
  }

  public leaveLocal() {
    this.leaveRoom();
  }
}

export const onlineClient = new OnlineClient();
