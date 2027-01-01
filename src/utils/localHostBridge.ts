import {
  HostRoomEngine,
  type HostPersistedStorePayload,
  type RoomPersistenceAdapter,
} from '../game/hostRoomEngine';
import type {
  OnlineRoomView,
  OwnerAnnouncement,
  PlayerCount,
  Suit,
  ThreePlayerMode,
} from '../game/types';

export const DEFAULT_HOTSPOT_PORT = 8765;
const NATIVE_HOST_STORAGE_KEY = 'hokm_native_hotspot_host_v1';
const CACHED_ANNOUNCEMENTS_KEY = 'hokm_cached_announcements_v1';

export interface NativeLanAddress {
  name: string;
  address: string;
}

export interface HokmNativeHotspotBridge {
  getLocalIpAddressesJson?: () => string;
  getDiscoveryInfoJson?: () => string;
  requestLocalNetworkPermissions?: () => boolean;
  getNotificationPermissionState?: () => string;
  requestNotificationPermission?: () => boolean;
  showSystemNotification?: (title: string, body: string, notificationId: number) => boolean;
  startHostServer?: (port: number, metadataJson: string) => string;
  stopHostServer?: () => string;
  updateRoomMetadata?: (metadataJson: string) => void;
  sendToClient?: (clientId: string, jsonPayload: string) => boolean;
  disconnectClient?: (clientId: string) => void;
  startDiscoverLocalRooms?: (timeoutMs: number) => void;
  checkRemoteRoomAsync?: (
    requestId: string,
    hostIp: string,
    port: number,
    roomCode: string
  ) => void;
  guestConnect?: (hostIp: string, port: number) => string;
  guestSend?: (jsonPayload: string) => boolean;
  guestDisconnect?: () => void;
  exitApp?: () => void;
  getOwnerCredentialsJson?: () => string;
  saveOwnerCredentialsJson?: (json: string) => boolean;
  getAnnouncementsJson?: () => string;
  saveAnnouncementsJson?: (json: string) => boolean;
  setCentralAnnouncementUrl?: (url: string) => void;
  getCentralAnnouncementUrl?: () => string;
}

declare global {
  interface Window {
    HokmNativeHotspot?: HokmNativeHotspotBridge;
    __hokmNativeHostEvent?: (eventJson: string) => void;
    __hokmNativeGuestEvent?: (eventJson: string) => void;
    __hokmNativeDiscoveryResult?: (resultJson: string) => void;
    __hokmNativeRoomCheckResult?: (resultJson: string) => void;
    __hokmNativePermissionResult?: (granted: boolean) => void;
    __hokmOpenAnnouncements?: () => void;
  }
}

export function getNativeHotspotBridge(): HokmNativeHotspotBridge | null {
  if (typeof window === 'undefined') return null;
  return window.HokmNativeHotspot ?? null;
}

export function hasNativeHotspotBridge(): boolean {
  return Boolean(getNativeHotspotBridge()?.startHostServer);
}

class LocalStorageHostPersistence implements RoomPersistenceAdapter {
  private timer: number | null = null;

  public load(): HostPersistedStorePayload | null {
    if (typeof localStorage === 'undefined') return null;
    try {
      const raw = localStorage.getItem(NATIVE_HOST_STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as HostPersistedStorePayload;
    } catch {
      return null;
    }
  }

  public scheduleSave(provider: () => HostPersistedStorePayload): void {
    if (typeof window === 'undefined') return;
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
    }
    this.timer = window.setTimeout(() => {
      this.timer = null;
      this.flushSync(provider());
    }, 180);
  }

  public flushSync(payload?: HostPersistedStorePayload): void {
    if (typeof localStorage === 'undefined' || !payload) return;
    try {
      localStorage.setItem(NATIVE_HOST_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota limits
    }
  }
}

interface ClientBinding {
  roomCode: string;
  playerToken: string;
}

export class LocalHotspotHostController {
  private engine: HostRoomEngine | null = null;
  private clientBindings = new Map<string, ClientBinding>();
  private activeRoomCode: string | null = null;
  private hostToken: string | null = null;
  private serverRunning = false;
  private onViewChange: (view: OnlineRoomView | null) => void;
  private onError: (msg: string) => void;

  constructor(
    onViewChange: (view: OnlineRoomView | null) => void,
    onError: (msg: string) => void
  ) {
    this.onViewChange = onViewChange;
    this.onError = onError;

    if (typeof window !== 'undefined') {
      window.__hokmNativeHostEvent = (rawJson: string) => {
        this.handleNativeHostEvent(rawJson);
      };
    }
  }

  private ensureEngine(): HostRoomEngine {
    if (this.engine) return this.engine;
    this.engine = new HostRoomEngine(
      (roomCode) => {
        this.broadcastRoomState(roomCode);
      },
      {
        persistence: new LocalStorageHostPersistence(),
      }
    );
    return this.engine;
  }

  private sendJsonToClient(clientId: string, payload: unknown) {
    const bridge = getNativeHotspotBridge();
    if (!bridge?.sendToClient) return;
    try {
      bridge.sendToClient(clientId, JSON.stringify(payload));
    } catch {
      // ignore dead bridge write
    }
  }

  private readHostAnnouncements(): OwnerAnnouncement[] {
    try {
      const nativeRaw = getNativeHotspotBridge()?.getAnnouncementsJson?.();
      if (nativeRaw) {
        const parsed = JSON.parse(nativeRaw);
        if (Array.isArray(parsed)) return parsed as OwnerAnnouncement[];
      }
    } catch {
      // ignore
    }
    if (typeof localStorage !== 'undefined') {
      try {
        const raw = localStorage.getItem(CACHED_ANNOUNCEMENTS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed as OwnerAnnouncement[];
        }
      } catch {
        // ignore
      }
    }
    return [];
  }

  public broadcastAnnouncements(
    announcements: OwnerAnnouncement[],
    newest?: OwnerAnnouncement
  ) {
    try {
      getNativeHotspotBridge()?.saveAnnouncementsJson?.(JSON.stringify(announcements));
    } catch {
      // ignore
    }
    for (const clientId of this.clientBindings.keys()) {
      if (newest) {
        this.sendJsonToClient(clientId, {
          type: 'announcement:new',
          announcement: newest,
        });
      }
      this.sendJsonToClient(clientId, {
        type: 'announcements:list',
        announcements,
      });
    }
  }

  private pushRoomMetadata() {
    const bridge = getNativeHotspotBridge();
    if (!bridge?.updateRoomMetadata || !this.engine) return;
    try {
      const summaries = this.engine.listActiveRoomSummaries();
      bridge.updateRoomMetadata(JSON.stringify(summaries));
    } catch {
      // ignore
    }
  }

  private broadcastRoomState(roomCode: string) {
    if (!this.engine) return;
    this.pushRoomMetadata();

    if (this.activeRoomCode === roomCode && this.hostToken) {
      const hostView = this.engine.buildViewForToken(roomCode, this.hostToken);
      if (hostView) {
        this.onViewChange(hostView);
      }
    }

    for (const [clientId, binding] of this.clientBindings.entries()) {
      if (binding.roomCode === roomCode) {
        const guestView = this.engine.buildViewForToken(roomCode, binding.playerToken);
        if (guestView) {
          this.sendJsonToClient(clientId, { type: 'room:state', room: guestView });
        }
      }
    }
  }

  private startNativeServerIfNeeded() {
    if (this.serverRunning) return;
    const bridge = getNativeHotspotBridge();
    if (!bridge?.startHostServer) {
      throw new Error('سرور محلی بومی اندروید در دسترس نیست');
    }
    try {
      bridge.requestLocalNetworkPermissions?.();
    } catch {
      // optional permission prompt
    }

    const engine = this.ensureEngine();
    const metadataJson = JSON.stringify(engine.listActiveRoomSummaries());
    const rawRes = bridge.startHostServer(DEFAULT_HOTSPOT_PORT, metadataJson);
    const parsed = JSON.parse(rawRes || '{}') as {
      ok?: boolean;
      error?: string;
    };
    if (!parsed.ok) {
      throw new Error(parsed.error || 'خطا در راه‌اندازی سرور نقطه اتصال');
    }
    this.serverRunning = true;
    this.pushRoomMetadata();
  }

  public leaveActiveRoomForMenu() {
    if (this.activeRoomCode && this.hostToken && this.engine) {
      this.engine.leaveRoom(this.activeRoomCode, this.hostToken);
    }
    // Keep the native server alive so the remaining friends can continue.
    // The disconnected seat is handed to AI by HostRoomEngine after 10 seconds.
    this.pushRoomMetadata();
  }

  public stopHosting() {
    const bridge = getNativeHotspotBridge();
    if (this.activeRoomCode && this.hostToken && this.engine) {
      this.engine.leaveRoom(this.activeRoomCode, this.hostToken);
    }
    this.activeRoomCode = null;
    this.hostToken = null;
    this.clientBindings.clear();
    if (this.serverRunning) {
      try {
        bridge?.stopHostServer?.();
      } catch {
        // ignore
      }
      this.serverRunning = false;
    }
  }

  public isHosting(): boolean {
    return Boolean(this.activeRoomCode && this.hostToken && this.serverRunning);
  }

  public hasPersistedRoom(roomCode: string): boolean {
    const engine = this.ensureEngine();
    return Boolean(engine.getRoomSummary(roomCode));
  }

  public createHostRoom(
    playerCount: PlayerCount,
    playerName: string,
    playerToken: string,
    threePlayerMode: ThreePlayerMode
  ): OnlineRoomView {
    this.startNativeServerIfNeeded();
    const engine = this.ensureEngine();
    const created = engine.createRoom(
      playerCount,
      playerName,
      playerToken,
      threePlayerMode
    );
    this.activeRoomCode = created.roomCode;
    this.hostToken = created.playerToken;
    this.pushRoomMetadata();
    this.onViewChange(created.view);
    return created.view;
  }

  public restoreHostRoom(
    roomCode: string,
    playerToken: string,
    playerName: string
  ): OnlineRoomView | null {
    const engine = this.ensureEngine();
    const res = engine.reconnectRoom(roomCode, playerToken, playerName);
    if (!res.ok) return null;
    this.startNativeServerIfNeeded();
    this.activeRoomCode = res.roomCode;
    this.hostToken = res.playerToken;
    this.pushRoomMetadata();
    this.onViewChange(res.view);
    return res.view;
  }

  public executeHostAction(payload: Record<string, unknown>) {
    if (!this.engine || !this.activeRoomCode || !this.hostToken) {
      this.onError('اتاق میزبان فعال نیست');
      return;
    }
    const type = String(payload.type || '');
    const roomCode = this.activeRoomCode;
    const token = this.hostToken;
    let res: { ok: boolean; error?: string } = { ok: true };

    switch (type) {
      case 'chat:send':
        res = this.engine.handleSendChat(roomCode, token, String(payload.text || ''));
        break;
      case 'room:fill_bots':
        res = this.engine.fillBots(roomCode, token);
        break;
      case 'room:kick_slot':
        res = this.engine.kickOrClearSlot(roomCode, token, Number(payload.slotIndex));
        break;
      case 'room:replace_bot':
        res = this.engine.replaceDisconnectedWithBot(roomCode, token, Number(payload.slotIndex));
        break;
      case 'room:start':
        res = this.engine.startMatch(roomCode, token);
        break;
      case 'game:choose_hokm':
        res = this.engine.handleChooseHokm(roomCode, token, payload.suit as Suit);
        break;
      case 'game:discard2p':
        res = this.engine.handleDiscard2P(
          roomCode,
          token,
          Array.isArray(payload.cardIds) ? payload.cardIds.map(String) : []
        );
        break;
      case 'game:draw2p':
        res = this.engine.handleDrawDecision2P(roomCode, token, Boolean(payload.keep));
        break;
      case 'game:play_card':
        res = this.engine.handlePlayCard(roomCode, token, String(payload.cardId || ''));
        break;
      case 'game:jarimeh_give':
        res = this.engine.handleJarimehGiveCard(roomCode, token, String(payload.cardId || ''));
        break;
      case 'game:jarimeh_return':
        res = this.engine.handleJarimehReturnCard(roomCode, token, String(payload.cardId || ''));
        break;
      case 'game:next_hand':
        res = this.engine.handleNextHand(roomCode, token);
        break;
      default:
        break;
    }

    if (!res.ok && res.error) {
      this.onError(res.error);
    }
  }

  private detachClientBinding(clientId: string, nextRoomCode?: string) {
    const prev = this.clientBindings.get(clientId);
    if (!prev) return;
    if (nextRoomCode && prev.roomCode === nextRoomCode) return;
    this.clientBindings.delete(clientId);

    const stillBound = Array.from(this.clientBindings.values()).some(
      (b) => b.roomCode === prev.roomCode && b.playerToken === prev.playerToken
    );
    if (!stillBound && this.engine) {
      this.engine.setConnected(prev.roomCode, prev.playerToken, false);
    }
  }

  private handleNativeHostEvent(rawJson: string) {
    let evt: { event?: string; clientId?: string; data?: string; message?: string };
    try {
      evt = JSON.parse(rawJson) as typeof evt;
    } catch {
      return;
    }

    const clientId = String(evt.clientId || '');
    if (!this.engine) return;

    if (evt.event === 'client_closed' && clientId) {
      const prev = this.clientBindings.get(clientId);
      this.clientBindings.delete(clientId);
      if (prev) {
        const stillBound = Array.from(this.clientBindings.values()).some(
          (b) => b.roomCode === prev.roomCode && b.playerToken === prev.playerToken
        );
        if (!stillBound) {
          this.engine.setConnected(prev.roomCode, prev.playerToken, false);
        }
      }
      return;
    }

    if (evt.event !== 'client_message' || !clientId || !evt.data) {
      return;
    }

    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(evt.data) as Record<string, unknown>;
    } catch {
      this.sendJsonToClient(clientId, { type: 'error', message: 'درخواست نامعتبر' });
      return;
    }

    const type = String(msg.type || '');
    if (type === 'ping') {
      this.sendJsonToClient(clientId, { type: 'pong', serverTime: Date.now() });
      return;
    }

    if (type === 'room:join') {
      const roomCode = String(msg.roomCode || '');
      const playerName = String(msg.playerName || 'بازیکن');
      const token = typeof msg.playerToken === 'string' ? msg.playerToken : undefined;
      const res = this.engine.joinRoom(roomCode, playerName, token);
      if (!res.ok) {
        this.sendJsonToClient(clientId, { type: 'error', message: res.error });
        return;
      }
      this.detachClientBinding(clientId, res.roomCode);
      this.clientBindings.set(clientId, {
        roomCode: res.roomCode,
        playerToken: res.playerToken,
      });
      this.pushRoomMetadata();
      this.sendJsonToClient(clientId, {
        type: 'room:joined',
        playerToken: res.playerToken,
        room: res.view,
      });
      const joinAnns = this.readHostAnnouncements();
      if (joinAnns.length > 0) {
        this.sendJsonToClient(clientId, {
          type: 'announcements:list',
          announcements: joinAnns,
        });
      }
      return;
    }

    if (type === 'room:reconnect') {
      const roomCode = String(msg.roomCode || '');
      const playerName = typeof msg.playerName === 'string' ? msg.playerName : undefined;
      const token = typeof msg.playerToken === 'string' ? msg.playerToken : undefined;
      const res = this.engine.reconnectRoom(roomCode, token, playerName);
      if (!res.ok) {
        this.sendJsonToClient(clientId, {
          type: 'reconnect:failed',
          roomCode,
          message: res.error,
        });
        return;
      }
      this.detachClientBinding(clientId, res.roomCode);
      this.clientBindings.set(clientId, {
        roomCode: res.roomCode,
        playerToken: res.playerToken,
      });
      this.pushRoomMetadata();
      this.sendJsonToClient(clientId, {
        type: 'room:joined',
        playerToken: res.playerToken,
        room: res.view,
      });
      const reconnAnns = this.readHostAnnouncements();
      if (reconnAnns.length > 0) {
        this.sendJsonToClient(clientId, {
          type: 'announcements:list',
          announcements: reconnAnns,
        });
      }
      return;
    }

    if (type === 'room:leave') {
      const prev = this.clientBindings.get(clientId);
      if (prev) {
        this.clientBindings.delete(clientId);
        this.engine.leaveRoom(prev.roomCode, prev.playerToken);
        this.pushRoomMetadata();
      }
      this.sendJsonToClient(clientId, { type: 'room:left' });
      return;
    }

    const binding = this.clientBindings.get(clientId);
    if (!binding) {
      this.sendJsonToClient(clientId, { type: 'error', message: 'ابتدا وارد یک اتاق شوید' });
      return;
    }

    let actionRes: { ok: boolean; error?: string } = { ok: true };
    if (type === 'chat:send') {
      actionRes = this.engine.handleSendChat(
        binding.roomCode,
        binding.playerToken,
        String(msg.text || '')
      );
    } else if (type === 'game:choose_hokm') {
      const suit = String(msg.suit || '') as Suit;
      if (!['spades', 'hearts', 'diamonds', 'clubs'].includes(suit)) {
        actionRes = { ok: false, error: 'خال حکم نامعتبر است' };
      } else {
        actionRes = this.engine.handleChooseHokm(binding.roomCode, binding.playerToken, suit);
      }
    } else if (type === 'game:discard2p') {
      const ids = Array.isArray(msg.cardIds) ? msg.cardIds.map(String) : [];
      actionRes = this.engine.handleDiscard2P(binding.roomCode, binding.playerToken, ids);
    } else if (type === 'game:draw2p') {
      actionRes = this.engine.handleDrawDecision2P(
        binding.roomCode,
        binding.playerToken,
        Boolean(msg.keep)
      );
    } else if (type === 'game:play_card') {
      actionRes = this.engine.handlePlayCard(
        binding.roomCode,
        binding.playerToken,
        String(msg.cardId || '')
      );
    } else if (type === 'game:jarimeh_give') {
      actionRes = this.engine.handleJarimehGiveCard(
        binding.roomCode,
        binding.playerToken,
        String(msg.cardId || '')
      );
    } else if (type === 'game:jarimeh_return') {
      actionRes = this.engine.handleJarimehReturnCard(
        binding.roomCode,
        binding.playerToken,
        String(msg.cardId || '')
      );
    } else if (type === 'game:next_hand') {
      actionRes = this.engine.handleNextHand(binding.roomCode, binding.playerToken);
    }

    if (!actionRes.ok && actionRes.error) {
      this.sendJsonToClient(clientId, { type: 'error', message: actionRes.error });
    }
  }
}
