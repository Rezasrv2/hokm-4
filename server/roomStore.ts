import fs from 'node:fs';
import path from 'node:path';
import type {
  Card,
  HandResult,
  JarimehExchangeState,
  JarimehPrivateReceipt,
  JarimehTransferTask,
  OnlineChatMessage,
  PlayerCount,
  PlayerSeat,
  RoundPhase,
  Suit,
  ThreePlayerMode,
  TrickCard,
} from '../src/game/types.ts';

export interface PersistedSlot {
  slotIndex: number;
  seat: PlayerSeat;
  token: string;
  name: string;
  isBot: boolean;
  connected: boolean;
  isHost: boolean;
}

export interface PersistedGameState {
  phase: RoundPhase;
  handNumber: number;
  hakem: PlayerSeat;
  hokm: Suit | null;
  currentTurn: PlayerSeat;
  hands: Record<PlayerSeat, Card[]>;
  currentTrick: TrickCard[];
  playedCards: Card[];
  voidSuits: Record<PlayerSeat, Suit[]>;
  hakemRevealCards: Partial<Record<PlayerSeat, Card>>;
  usScore: number;
  themScore: number;
  seatScores: Record<PlayerSeat, number>;
  usTricks: number;
  themTricks: number;
  seatTricks: Record<PlayerSeat, number>;
  winningTrickSeat: PlayerSeat | null;
  handResult: HandResult | null;
  discardedSeats2P: PlayerSeat[];
  drawDeck2P: Card[];
  drawTurnSeat2P: PlayerSeat | null;
  pendingDrawCard2P: Card | null;
  pendingDrawCanDiscard2P: boolean;
  pendingTransfers: JarimehTransferTask[];
  jarimehExchange: JarimehExchangeState | null;
  lastReceipts: Partial<Record<PlayerSeat, JarimehPrivateReceipt>>;
  statusText: string;
}

export interface PersistedRoomRecord {
  code: string;
  playerCount: PlayerCount;
  threePlayerMode: ThreePlayerMode;
  hostToken: string;
  started: boolean;
  slots: PersistedSlot[];
  chatMessages: OnlineChatMessage[];
  game: PersistedGameState | null;
  createdAt: number;
  lastActivityAt: number;
}

export type InstallPlatform = 'android' | 'pwa' | 'web';

export interface PersistedInstallRecord {
  installId: string;
  platform: InstallPlatform;
  appVersion: string;
  firstSeenAt: number;
  lastSeenAt: number;
}

export interface PersistedStats {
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

export interface PersistedStorePayload {
  version: number;
  savedAt: number;
  stats: PersistedStats;
  rooms: PersistedRoomRecord[];
  installs?: PersistedInstallRecord[];
}

export const DEFAULT_STORE_PATH = path.resolve(process.cwd(), '.data', 'hokm-rooms.json');

export class RoomStore {
  private filePath: string | null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingSnapshotProvider: (() => PersistedStorePayload) | null = null;

  constructor(filePath: string | null = DEFAULT_STORE_PATH) {
    this.filePath = filePath;
  }

  public load(): PersistedStorePayload | null {
    if (!this.filePath) return null;
    try {
      if (!fs.existsSync(this.filePath)) return null;
      const raw = fs.readFileSync(this.filePath, 'utf8');
      if (!raw.trim()) return null;
      const parsed = JSON.parse(raw) as PersistedStorePayload;
      if (!parsed || !Array.isArray(parsed.rooms)) return null;
      return parsed;
    } catch (err) {
      console.error('Failed to load persisted rooms store:', err);
      return null;
    }
  }

  public scheduleSave(provider: () => PersistedStorePayload) {
    if (!this.filePath) return;
    this.pendingSnapshotProvider = provider;
    if (this.debounceTimer) return;
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      const fn = this.pendingSnapshotProvider;
      this.pendingSnapshotProvider = null;
      if (fn) {
        this.writePayloadSync(fn());
      }
    }, 50);
    this.debounceTimer.unref?.();
  }

  public flushSync(payload?: PersistedStorePayload) {
    if (!this.filePath) return;
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    const data = payload ?? this.pendingSnapshotProvider?.();
    this.pendingSnapshotProvider = null;
    if (data) {
      this.writePayloadSync(data);
    }
  }

  private writePayloadSync(payload: PersistedStorePayload) {
    if (!this.filePath) return;
    try {
      const dir = path.dirname(this.filePath);
      fs.mkdirSync(dir, { recursive: true });
      const tmpPath = `${this.filePath}.${process.pid}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(payload), 'utf8');
      fs.renameSync(tmpPath, this.filePath);
    } catch (err) {
      console.error('Failed to persist rooms store:', err);
    }
  }
}
