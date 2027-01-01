import type {
  Card,
  HandResult,
  JarimehExchangeState,
  JarimehPrivateReceipt,
  JarimehTransferTask,
  OnlineChatMessage,
  OnlineClientGameView,
  OnlinePlayerSlot,
  OnlineRoomView,
  PlayerCount,
  PlayerSeat,
  RoundPhase,
  Suit,
  ThreePlayerMode,
  TrickCard,
} from './types.ts';
import {
  applyBlackJokerKotResult,
  checkBlackJokerKotViolation,
  chooseBot2PDiscard,
  chooseBot2PDrawKeep,
  chooseBotCard,
  chooseBotHokm,
  chooseBotJarimehGiveCard,
  createDeckForCount,
  createSeatRecord,
  deal2PlayerInitial5,
  deal3PlayerBatches,
  deal6PlayerBatches,
  dealHandBatches,
  detectTrickVoids,
  evaluateHandEndForCount,
  generateHakemDealSequenceForCount,
  getInteractiveLegalCards,
  getLegalJarimehReturnCards,
  getNextSeatForCount,
  getSeatsForCount,
  getTeamForSeat,
  getTrickLedSuit,
  getTrickWinner,
  hasRedJokerBeenPlayed,
  shuffleDeck,
  sortHand,
  SUIT_NAMES_FA,
  TARGET_MATCH_SCORE,
} from './hokmEngine.ts';
import { PERSIAN_NAMES } from './persianNames.ts';

export interface HostPersistedSlot {
  slotIndex: number;
  seat: PlayerSeat;
  token: string;
  name: string;
  isBot: boolean;
  connected: boolean;
  isHost: boolean;
}

export interface HostPersistedGameState {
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

export interface HostPersistedRoomRecord {
  code: string;
  playerCount: PlayerCount;
  threePlayerMode: ThreePlayerMode;
  hostToken: string;
  started: boolean;
  slots: HostPersistedSlot[];
  chatMessages: OnlineChatMessage[];
  game: HostPersistedGameState | null;
  createdAt: number;
  lastActivityAt: number;
}

export interface HostPersistedStats {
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

export interface HostPersistedStorePayload {
  version: number;
  savedAt: number;
  stats: HostPersistedStats;
  rooms: HostPersistedRoomRecord[];
}

export interface RoomPersistenceAdapter {
  load(): HostPersistedStorePayload | null;
  scheduleSave(provider: () => HostPersistedStorePayload): void;
  flushSync(payload?: HostPersistedStorePayload): void;
}

export class NoopRoomPersistence implements RoomPersistenceAdapter {
  public load(): HostPersistedStorePayload | null {
    return null;
  }
  public scheduleSave(_provider: () => HostPersistedStorePayload): void {}
  public flushSync(_payload?: HostPersistedStorePayload): void {}
}

export interface RoomSummary {
  roomCode: string;
  hostName: string;
  playerCount: PlayerCount;
  threePlayerMode: ThreePlayerMode;
  started: boolean;
  filledCount: number;
  slots: OnlinePlayerSlot[];
}

export type BroadcastCallback = (roomCode: string) => void;

export interface HostRoomEngineOptions {
  persistence?: RoomPersistenceAdapter;
  timerScale?: number;
}

export interface HostMatchStats {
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

interface RoomRecord {
  code: string;
  playerCount: PlayerCount;
  threePlayerMode: ThreePlayerMode;
  hostToken: string;
  started: boolean;
  slots: HostPersistedSlot[];
  chatMessages: OnlineChatMessage[];
  game: HostPersistedGameState | null;
  timer: ReturnType<typeof setTimeout> | null;
  createdAt: number;
  lastActivityAt: number;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_CHAT_MESSAGES = 60;
const MAX_CHAT_LENGTH = 200;

function generateUuid(): string {
  try {
    if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
      return globalThis.crypto.randomUUID();
    }
  } catch {
    // fallback below
  }
  return `id_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}_${Math.random().toString(36).slice(2, 6)}`;
}

function normalizeRoomCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function sanitizeDisplayName(raw: string, fallback: string): string {
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 20);
  return cleaned || fallback;
}

function sanitizeChatText(raw: string): string {
  return raw.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
}

function createEmptyHands(): Record<PlayerSeat, Card[]> {
  return createSeatRecord<Card[]>(() => []);
}

function createEmptyScores(): Record<PlayerSeat, number> {
  return createSeatRecord<number>(0);
}

function createEmptyVoids(): Record<PlayerSeat, Suit[]> {
  return createSeatRecord<Suit[]>(() => []);
}

export class HostRoomEngine {
  private rooms = new Map<string, RoomRecord>();
  private onBroadcast: BroadcastCallback;
  private persistence: RoomPersistenceAdapter;
  private timerScale: number;
  private chatRateTimestamps = new Map<string, number[]>();
  private disconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private startedAt = Date.now();
  private totalRoomsCreated = 0;
  private totalMatchesStarted = 0;
  private totalHandsCompleted = 0;
  private totalTricksPlayed = 0;
  private matchesByPlayerCount: { 2: number; 3: number; 4: number; 6: number } = {
    2: 0,
    3: 0,
    4: 0,
    6: 0,
  };

  constructor(onBroadcast: BroadcastCallback, options: HostRoomEngineOptions = {}) {
    this.onBroadcast = onBroadcast;
    this.timerScale =
      typeof options.timerScale === 'number' && options.timerScale > 0
        ? options.timerScale
        : 1;
    this.persistence = options.persistence ?? new NoopRoomPersistence();
    this.restoreFromStore();
  }

  public buildStoreSnapshot(): HostPersistedStorePayload {
    const rooms: HostPersistedRoomRecord[] = [];
    for (const room of this.rooms.values()) {
      rooms.push({
        code: room.code,
        playerCount: room.playerCount,
        threePlayerMode: room.threePlayerMode,
        hostToken: room.hostToken,
        started: room.started,
        slots: room.slots.map((s) => ({ ...s })),
        chatMessages: room.chatMessages.slice(-MAX_CHAT_MESSAGES),
        game: room.game,
        createdAt: room.createdAt,
        lastActivityAt: room.lastActivityAt,
      });
    }
    return {
      version: 2,
      savedAt: Date.now(),
      stats: {
        totalRoomsCreated: this.totalRoomsCreated,
        totalMatchesStarted: this.totalMatchesStarted,
        totalHandsCompleted: this.totalHandsCompleted,
        totalTricksPlayed: this.totalTricksPlayed,
        matchesByPlayerCount: { ...this.matchesByPlayerCount },
      },
      rooms,
    };
  }

  protected persist(immediate = false) {
    if (immediate) {
      this.persistence.flushSync(this.buildStoreSnapshot());
    } else {
      this.persistence.scheduleSave(() => this.buildStoreSnapshot());
    }
  }

  public flushStore() {
    this.persistence.flushSync(this.buildStoreSnapshot());
  }

  public dispose() {
    for (const room of this.rooms.values()) {
      this.clearTimer(room);
    }
    for (const timer of this.disconnectTimers.values()) clearTimeout(timer);
    this.disconnectTimers.clear();
    this.flushStore();
  }

  private restoreFromStore() {
    const loaded = this.persistence.load();
    if (!loaded) return;

    if (loaded.stats) {
      this.totalRoomsCreated = Number(loaded.stats.totalRoomsCreated) || 0;
      this.totalMatchesStarted = Number(loaded.stats.totalMatchesStarted) || 0;
      this.totalHandsCompleted = Number(loaded.stats.totalHandsCompleted) || 0;
      this.totalTricksPlayed = Number(loaded.stats.totalTricksPlayed) || 0;
      if (loaded.stats.matchesByPlayerCount) {
        this.matchesByPlayerCount = {
          2: Number(loaded.stats.matchesByPlayerCount[2]) || 0,
          3: Number(loaded.stats.matchesByPlayerCount[3]) || 0,
          4: Number(loaded.stats.matchesByPlayerCount[4]) || 0,
          6: Number(loaded.stats.matchesByPlayerCount[6]) || 0,
        };
      }
    }

    const now = Date.now();
    for (const item of loaded.rooms) {
      if (!item || !item.code || !Array.isArray(item.slots)) continue;
      if (now - (item.lastActivityAt || item.createdAt || now) > 6 * 60 * 60 * 1000) {
        continue;
      }
      const room: RoomRecord = {
        code: item.code,
        playerCount: item.playerCount,
        threePlayerMode: item.threePlayerMode === 'jarimeh' ? 'jarimeh' : 'normal',
        hostToken: item.hostToken,
        started: Boolean(item.started),
        slots: item.slots.map((s) => ({
          ...s,
          connected: s.isBot ? true : false,
        })),
        chatMessages: Array.isArray(item.chatMessages)
          ? item.chatMessages.slice(-MAX_CHAT_MESSAGES)
          : [],
        game: item.game ?? null,
        timer: null,
        createdAt: item.createdAt || now,
        lastActivityAt: item.lastActivityAt || now,
      };
      this.rooms.set(room.code, room);
      this.recoverInterruptedPhase(room);
      if (room.started) {
        for (const slot of room.slots) {
          if (!slot.isBot && slot.token && !slot.connected) {
            this.scheduleDisconnectedBot(room, slot);
          }
        }
      }
    }
  }

  private recoverInterruptedPhase(room: RoomRecord) {
    const game = room.game;
    if (!room.started || !game) return;
    if (game.phase === 'DEALING_HAKEM' || game.phase === 'HAKEM_FOUND' || game.phase === 'DEALING_5') {
      this.schedule(room, 450, () => {
        if (!room.game) return;
        this.dealInitial5(room, room.game.hakem);
      });
      return;
    }
    if (game.phase === 'TRICK_COMPLETE') {
      if (game.currentTrick.length >= room.playerCount && game.winningTrickSeat) {
        const winnerSeat = game.winningTrickSeat;
        this.schedule(room, 450, () => {
          this.resolveCompletedTrick(room, winnerSeat);
        });
      } else {
        const foulEntry = game.currentTrick[game.currentTrick.length - 1];
        if (foulEntry) {
          this.schedule(room, 450, () => {
            if (!room.game) return;
            room.game.currentTrick = [];
            room.game.winningTrickSeat = null;
            const kotReason = hasRedJokerBeenPlayed(room.game.playedCards, [])
              ? 'joker_black_foul'
              : 'joker_black_early';
            const kotResult = applyBlackJokerKotResult(
              foulEntry.seat,
              room.game.hakem,
              room.game.seatTricks,
              kotReason
            );
            this.finalizeHandResult(room, kotResult);
          });
        }
      }
      return;
    }
    this.maybeTriggerBot(room);
  }

  public getStats(connectedSockets: number): HostMatchStats {
    let activeHumanSeats = 0;
    for (const room of this.rooms.values()) {
      for (const slot of room.slots) {
        if (!slot.isBot && slot.connected && slot.token) {
          activeHumanSeats += 1;
        }
      }
    }
    return {
      uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
      connectedSockets,
      activeRooms: this.rooms.size,
      activeHumanSeats,
      totalRoomsCreated: this.totalRoomsCreated,
      totalMatchesStarted: this.totalMatchesStarted,
      totalHandsCompleted: this.totalHandsCompleted,
      totalTricksPlayed: this.totalTricksPlayed,
      matchesByPlayerCount: { ...this.matchesByPlayerCount },
    };
  }

  private generateCode(): string {
    for (let attempt = 0; attempt < 30; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return generateUuid().slice(0, 6).toUpperCase();
  }

  private clearTimer(room: RoomRecord) {
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }
  }

  private schedule(room: RoomRecord, delayMs: number, fn: () => void) {
    this.clearTimer(room);
    const effectiveDelay = Math.max(1, Math.round(delayMs * this.timerScale));
    room.timer = setTimeout(() => {
      room.timer = null;
      if (!this.rooms.has(room.code)) return;
      room.lastActivityAt = Date.now();
      fn();
    }, effectiveDelay);
  }

  private clearDisconnectTimer(token: string) {
    const timer = this.disconnectTimers.get(token);
    if (timer) clearTimeout(timer);
    this.disconnectTimers.delete(token);
  }

  private addSystemMessage(room: RoomRecord, text: string) {
    room.chatMessages = [
      ...room.chatMessages,
      {
        id: generateUuid(),
        senderName: 'سیستم',
        isHost: false,
        text: sanitizeChatText(text).slice(0, MAX_CHAT_LENGTH),
        createdAt: Date.now(),
      },
    ].slice(-MAX_CHAT_MESSAGES);
  }

  private scheduleDisconnectedBot(room: RoomRecord, slot: HostPersistedSlot) {
    if (!room.started || slot.isBot || !slot.token) return;
    this.clearDisconnectTimer(slot.token);
    const token = slot.token;
    const slotIndex = slot.slotIndex;
    const timer = setTimeout(() => {
      this.disconnectTimers.delete(token);
      const currentRoom = this.rooms.get(room.code);
      if (!currentRoom || !currentRoom.started) return;
      const currentSlot = currentRoom.slots.find(
        (candidate) =>
          candidate.slotIndex === slotIndex &&
          candidate.token === token &&
          !candidate.isBot &&
          !candidate.connected
      );
      if (currentSlot) this.convertDisconnectedSlotToBot(currentRoom, currentSlot);
    }, Math.max(1, Math.round(10_000 * this.timerScale)));
    this.disconnectTimers.set(token, timer);
  }

  private convertDisconnectedSlotToBot(room: RoomRecord, target: HostPersistedSlot) {
    if (target.isBot || target.connected || !target.token) return;
    const oldToken = target.token;
    const oldName = sanitizeDisplayName(target.name, 'بازیکن');
    this.clearDisconnectTimer(oldToken);

    const botToken = `bot_${generateUuid()}`;
    const wasHost = target.isHost || room.hostToken === oldToken;
    target.token = botToken;
    target.name = `${oldName} (هوش مصنوعی)`;
    target.isBot = true;
    target.connected = true;
    target.isHost = false;

    if (wasHost) {
      const nextHost = room.slots.find(
        (slot) => slot !== target && !slot.isBot && slot.token && slot.connected
      );
      if (nextHost) {
        nextHost.isHost = true;
        room.hostToken = nextHost.token;
      } else {
        target.isHost = true;
        room.hostToken = botToken;
      }
    }

    room.lastActivityAt = Date.now();
    this.addSystemMessage(room, `هوش مصنوعی جای بازیکن ${oldName} را گرفت.`);
    this.persist();
    this.onBroadcast(room.code);
    if (room.started) this.maybeTriggerBot(room);
  }

  public pruneStaleRooms(maxIdleMs = 2 * 60 * 60 * 1000) {
    const now = Date.now();
    let changed = false;
    for (const [code, room] of this.rooms.entries()) {
      const anyConnected = room.slots.some((s) => s.connected && !s.isBot);
      if (!anyConnected && now - room.lastActivityAt > maxIdleMs) {
        this.clearTimer(room);
        this.rooms.delete(code);
        changed = true;
      }
    }
    if (changed) {
      this.persist();
    }
  }

  public getRoomSummary(code: string): RoomSummary | null {
    const room = this.rooms.get(normalizeRoomCode(code));
    if (!room) return null;
    const hostSlot = room.slots.find((s) => s.isHost) || room.slots[0];
    return {
      roomCode: room.code,
      hostName: hostSlot?.name || 'میزبان',
      playerCount: room.playerCount,
      threePlayerMode: room.threePlayerMode,
      started: room.started,
      filledCount: room.slots.filter((s) => s.token !== '').length,
      slots: room.slots.map((s) => ({
        slotIndex: s.slotIndex,
        name: s.name,
        isBot: s.isBot,
        connected: s.connected,
        isHost: s.isHost,
      })),
    };
  }

  public listActiveRoomSummaries(): RoomSummary[] {
    const list: RoomSummary[] = [];
    for (const room of this.rooms.values()) {
      const summary = this.getRoomSummary(room.code);
      if (summary) list.push(summary);
    }
    list.sort((a, b) => Number(a.started) - Number(b.started));
    return list;
  }

  public createRoom(
    playerCount: PlayerCount,
    hostName: string,
    token?: string,
    threePlayerMode: ThreePlayerMode = 'normal'
  ): { roomCode: string; playerToken: string; view: OnlineRoomView } {
    const code = this.generateCode();
    const playerToken = token && token.trim() ? token.trim() : generateUuid();
    const seats = getSeatsForCount(playerCount);
    const cleanName = sanitizeDisplayName(hostName, 'میزبان');
    const effective3PMode: ThreePlayerMode =
      playerCount === 3 && threePlayerMode === 'jarimeh' ? 'jarimeh' : 'normal';

    const slots: HostPersistedSlot[] = seats.map((seat, idx) => ({
      slotIndex: idx,
      seat,
      token: idx === 0 ? playerToken : '',
      name: idx === 0 ? cleanName : '',
      isBot: false,
      connected: idx === 0,
      isHost: idx === 0,
    }));

    const room: RoomRecord = {
      code,
      playerCount,
      threePlayerMode: effective3PMode,
      hostToken: playerToken,
      started: false,
      slots,
      chatMessages: [],
      game: null,
      timer: null,
      createdAt: Date.now(),
      lastActivityAt: Date.now(),
    };

    this.rooms.set(code, room);
    this.totalRoomsCreated += 1;
    this.persist();
    return {
      roomCode: code,
      playerToken,
      view: this.buildViewForToken(room, playerToken)!,
    };
  }

  public joinRoom(
    rawCode: string,
    playerName: string,
    token?: string
  ): { ok: true; roomCode: string; playerToken: string; view: OnlineRoomView } | { ok: false; error: string } {
    const code = normalizeRoomCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'اتاقی با این کد پیدا نشد' };
    }
    room.lastActivityAt = Date.now();
    const cleanName = sanitizeDisplayName(playerName, 'بازیکن');
    const candidateToken = token && token.trim() ? token.trim() : generateUuid();

    const existing = room.slots.find((s) => s.token && s.token === candidateToken);
    if (existing) {
      this.clearDisconnectTimer(existing.token);
      existing.connected = true;
      if (playerName.trim() && existing.name !== cleanName) {
        existing.name = cleanName;
      }
      this.persist();
      this.onBroadcast(room.code);
      return {
        ok: true,
        roomCode: room.code,
        playerToken: existing.token,
        view: this.buildViewForToken(room, existing.token)!,
      };
    }

    if (room.started) {
      return { ok: false, error: 'بازی این اتاق قبلاً شروع شده است' };
    }

    const emptySlot = room.slots.find((s) => !s.token && !s.isBot);
    if (!emptySlot) {
      return { ok: false, error: 'ظرفیت اتاق تکمیل است' };
    }

    emptySlot.token = candidateToken;
    emptySlot.name = cleanName;
    emptySlot.isBot = false;
    emptySlot.connected = true;

    this.persist();
    this.onBroadcast(room.code);
    return {
      ok: true,
      roomCode: room.code,
      playerToken: candidateToken,
      view: this.buildViewForToken(room, candidateToken)!,
    };
  }

  public reconnectRoom(
    rawCode: string,
    token?: string,
    playerName?: string
  ): { ok: true; roomCode: string; playerToken: string; view: OnlineRoomView } | { ok: false; error: string } {
    const code = normalizeRoomCode(rawCode);
    if (!code) {
      return { ok: false, error: 'کد اتاق نامعتبر است' };
    }
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'اتاق منقضی شده یا وجود ندارد' };
    }
    const cleanToken = token?.trim() || '';
    if (!cleanToken) {
      return { ok: false, error: 'شناسه بازیکن نامعتبر است' };
    }
    const existing = room.slots.find((s) => !s.isBot && s.token === cleanToken);
    if (!existing) {
      return { ok: false, error: 'صندلی شما در این اتاق پیدا نشد' };
    }
    this.clearDisconnectTimer(existing.token);
    existing.connected = true;
    if (playerName && playerName.trim()) {
      existing.name = sanitizeDisplayName(playerName, existing.name);
    }
    room.lastActivityAt = Date.now();
    this.persist();
    this.onBroadcast(room.code);
    return {
      ok: true,
      roomCode: room.code,
      playerToken: existing.token,
      view: this.buildViewForToken(room, existing.token)!,
    };
  }

  public leaveRoom(roomCode: string, token: string): { ok: true } {
    const room = this.rooms.get(normalizeRoomCode(roomCode));
    if (!room) return { ok: true };
    const slot = room.slots.find((s) => !s.isBot && s.token === token);
    if (!slot) return { ok: true };

    room.lastActivityAt = Date.now();
    const leavingName = sanitizeDisplayName(slot.name, 'بازیکن');
    this.clearDisconnectTimer(slot.token);
    this.addSystemMessage(
      room,
      room.started
        ? `کاربر ${leavingName} از بازی خارج شد؛ تا ۱۰ ثانیه فرصت بازگشت دارد.`
        : `کاربر ${leavingName} از اتاق خارج شد.`
    );

    if (!room.started) {
      const wasHost = slot.isHost;
      slot.token = '';
      slot.name = '';
      slot.isBot = false;
      slot.connected = false;
      slot.isHost = false;

      const remainingHumans = room.slots.filter((s) => !s.isBot && s.token !== '');
      if (remainingHumans.length === 0) {
        this.clearTimer(room);
        this.rooms.delete(room.code);
        this.persist();
        return { ok: true };
      }

      if (wasHost) {
        const nextHost = remainingHumans.find((s) => s.connected) || remainingHumans[0];
        nextHost.isHost = true;
        room.hostToken = nextHost.token;
      }

      this.persist();
      this.onBroadcast(room.code);
      return { ok: true };
    }

    slot.connected = false;
    if (slot.isHost || room.hostToken === token) {
      const nextHost = room.slots.find(
        (candidate) =>
          candidate !== slot &&
          !candidate.isBot &&
          candidate.token &&
          candidate.connected
      );
      if (nextHost) {
        slot.isHost = false;
        nextHost.isHost = true;
        room.hostToken = nextHost.token;
      }
    }
    this.scheduleDisconnectedBot(room, slot);
    this.persist();
    this.onBroadcast(room.code);
    return { ok: true };
  }

  public setConnected(roomCode: string, token: string, connected: boolean) {
    const room = this.rooms.get(normalizeRoomCode(roomCode));
    if (!room) return;
    const slot = room.slots.find((s) => s.token === token);
    if (!slot) return;

    if (slot.connected === connected) return;
    slot.connected = connected;
    room.lastActivityAt = Date.now();

    if (connected) {
      this.clearDisconnectTimer(slot.token);
      this.addSystemMessage(room, `بازیکن ${slot.name} دوباره به بازی برگشت.`);
    } else if (room.started && !slot.isBot) {
      this.addSystemMessage(
        room,
        `ارتباط بازیکن ${slot.name} قطع شد؛ تا ۱۰ ثانیه فرصت بازگشت دارد.`
      );
      this.scheduleDisconnectedBot(room, slot);
    }

    this.persist();
    this.onBroadcast(room.code);
  }

  public kickOrClearSlot(
    roomCode: string,
    requesterToken: string,
    slotIndex: number
  ): { ok: true } | { ok: false; error: string } {
    const room = this.rooms.get(normalizeRoomCode(roomCode));
    if (!room) return { ok: false, error: 'اتاق پیدا نشد' };
    if (room.hostToken !== requesterToken) {
      return { ok: false, error: 'فقط میزبان مجاز به مدیریت صندلی‌ها است' };
    }
    if (room.started) {
      return { ok: false, error: 'پس از شروع بازی نمی‌توان صندلی را خالی کرد' };
    }
    const target = room.slots.find((s) => s.slotIndex === slotIndex);
    if (!target || target.isHost) {
      return { ok: false, error: 'صندلی نامعتبر است' };
    }
    target.token = '';
    target.name = '';
    target.isBot = false;
    target.connected = false;
    room.lastActivityAt = Date.now();
    this.persist();
    this.onBroadcast(room.code);
    return { ok: true };
  }

  public replaceDisconnectedWithBot(
    roomCode: string,
    requesterToken: string,
    slotIndex: number
  ): { ok: true } | { ok: false; error: string } {
    const room = this.rooms.get(normalizeRoomCode(roomCode));
    if (!room) return { ok: false, error: 'اتاق پیدا نشد' };
    if (room.hostToken !== requesterToken) {
      return { ok: false, error: 'فقط میزبان مجاز است' };
    }
    const target = room.slots.find((s) => s.slotIndex === slotIndex);
    if (!target || target.isBot || !target.token) {
      return { ok: false, error: 'صندلی انتخاب‌شده قابل جایگزینی نیست' };
    }
    if (target.connected) {
      return { ok: false, error: 'این بازیکن هنوز متصل است' };
    }
    this.convertDisconnectedSlotToBot(room, target);
    return { ok: true };
  }

  public handleSendChat(
    roomCode: string,
    token: string,
    rawText: string
  ): { ok: true; message: OnlineChatMessage } | { ok: false; error: string } {
    const room = this.rooms.get(normalizeRoomCode(roomCode));
    if (!room) return { ok: false, error: 'اتاق پیدا نشد' };
    const slot = room.slots.find((s) => !s.isBot && s.token === token);
    if (!slot) return { ok: false, error: 'شما عضو این اتاق نیستید' };

    const text = sanitizeChatText(rawText);
    if (!text) return { ok: false, error: 'متن پیام نمی‌تواند خالی باشد' };
    if (text.length > MAX_CHAT_LENGTH) {
      return { ok: false, error: 'پیام بیش از حد طولانی است (حداکثر ۲۰۰ کاراکتر)' };
    }

    const now = Date.now();
    const rateKey = `${room.code}:${slot.token}`;
    const recent = (this.chatRateTimestamps.get(rateKey) || []).filter(
      (ts) => now - ts < 4000
    );
    if (recent.length >= 5) {
      return { ok: false, error: 'لطفاً کمی آهسته‌تر پیام بفرستید' };
    }
    recent.push(now);
    this.chatRateTimestamps.set(rateKey, recent);

    const msg: OnlineChatMessage = {
      id: generateUuid(),
      senderName: slot.name,
      senderSeat: slot.seat,
      isHost: slot.isHost,
      text,
      createdAt: now,
    };

    room.chatMessages = [...room.chatMessages, msg].slice(-MAX_CHAT_MESSAGES);
    room.lastActivityAt = now;
    this.persist();
    this.onBroadcast(room.code);
    return { ok: true, message: msg };
  }

  public fillBots(
    roomCode: string,
    token: string
  ): { ok: true } | { ok: false; error: string } {
    const room = this.rooms.get(normalizeRoomCode(roomCode));
    if (!room) return { ok: false, error: 'اتاق پیدا نشد' };
    if (room.hostToken !== token) {
      return { ok: false, error: 'فقط میزبان می‌تواند ربات اضافه کند' };
    }
    if (room.started) {
      return { ok: false, error: 'بازی شروع شده است' };
    }

    const usedNames = new Set(room.slots.map((s) => s.name).filter(Boolean));
    const shuffledNames = [...PERSIAN_NAMES].sort(() => Math.random() - 0.5);
    let nameIdx = 0;

    for (const slot of room.slots) {
      if (!slot.token && !slot.isBot) {
        let botName = 'ربات';
        while (nameIdx < shuffledNames.length) {
          const candidate = shuffledNames[nameIdx++];
          if (!usedNames.has(candidate)) {
            botName = candidate;
            usedNames.add(candidate);
            break;
          }
        }
        slot.token = `bot_${generateUuid()}`;
        slot.name = botName;
        slot.isBot = true;
        slot.connected = true;
      }
    }

    room.lastActivityAt = Date.now();
    this.persist();
    this.onBroadcast(room.code);
    return { ok: true };
  }

  public startMatch(
    roomCode: string,
    token: string
  ): { ok: true } | { ok: false; error: string } {
    const room = this.rooms.get(normalizeRoomCode(roomCode));
    if (!room) return { ok: false, error: 'اتاق پیدا نشد' };
    if (room.hostToken !== token) {
      return { ok: false, error: 'فقط میزبان می‌تواند بازی را شروع کند' };
    }
    if (room.started) {
      return { ok: false, error: 'بازی قبلاً شروع شده است' };
    }
    const emptyExists = room.slots.some((s) => !s.token);
    if (emptyExists) {
      return {
        ok: false,
        error: 'همه صندلی‌ها پر نیستند؛ دوستانتان را دعوت کنید یا صندلی‌های خالی را با ربات پر کنید',
      };
    }

    room.started = true;
    room.lastActivityAt = Date.now();
    this.totalMatchesStarted += 1;
    this.matchesByPlayerCount[room.playerCount] += 1;
    this.startHakemDeal(room);
    this.persist();
    return { ok: true };
  }

  private getSlotBySeat(room: RoomRecord, seat: PlayerSeat): HostPersistedSlot {
    return room.slots.find((s) => s.seat === seat) || room.slots[0];
  }

  private startHakemDeal(room: RoomRecord) {
    this.clearTimer(room);
    const deck = shuffleDeck(createDeckForCount(room.playerCount));
    const { steps, hakemSeat } = generateHakemDealSequenceForCount(
      deck,
      room.playerCount
    );

    room.game = {
      phase: 'DEALING_HAKEM',
      handNumber: 1,
      hakem: hakemSeat,
      hokm: null,
      currentTurn: hakemSeat,
      hands: createEmptyHands(),
      currentTrick: [],
      playedCards: [],
      voidSuits: createEmptyVoids(),
      hakemRevealCards: {},
      usScore: 0,
      themScore: 0,
      seatScores: createEmptyScores(),
      usTricks: 0,
      themTricks: 0,
      seatTricks: createEmptyScores(),
      winningTrickSeat: null,
      handResult: null,
      discardedSeats2P: [],
      drawDeck2P: [],
      drawTurnSeat2P: null,
      pendingDrawCard2P: null,
      pendingDrawCanDiscard2P: false,
      pendingTransfers: [],
      jarimehExchange: null,
      lastReceipts: {},
      statusText: 'تعیین حاکم با انداختن کارت...',
    };
    this.persist();
    this.onBroadcast(room.code);

    // Keep total Hakem reveal snappy (~1.8s-2.6s max) so long decks never hang on "تعیین حاکم"
    const stepDelay = steps.length > 16 ? Math.max(70, Math.floor(2400 / steps.length)) : 145;

    let idx = 0;
    const stepForward = () => {
      if (!room.game) return;
      if (idx >= steps.length) {
        room.game.phase = 'HAKEM_FOUND';
        room.game.hakem = hakemSeat;
        const hakemName = this.getSlotBySeat(room, hakemSeat).name;
        room.game.statusText = `حاکم : ${hakemName}`;
        this.persist();
        this.onBroadcast(room.code);

        this.schedule(room, 900, () => {
          this.dealInitial5(room, hakemSeat);
        });
        return;
      }

      const step = steps[idx++];
      room.game.hakemRevealCards = {
        ...room.game.hakemRevealCards,
        [step.seat]: step.card,
      };
      this.onBroadcast(room.code);
      this.schedule(room, stepDelay, stepForward);
    };

    this.schedule(room, 220, stepForward);
  }

  private dealInitial5(room: RoomRecord, hakemSeat: PlayerSeat) {
    if (!room.game) return;
    this.clearTimer(room);

    const deck = shuffleDeck(createDeckForCount(room.playerCount));
    const hands = createEmptyHands();
    let drawDeck2P: Card[] = [];

    if (room.playerCount === 2) {
      const dealt = deal2PlayerInitial5(deck, hakemSeat);
      hands.bottom = sortHand(dealt.firstFive.bottom);
      hands.top = sortHand(dealt.firstFive.top);
      drawDeck2P = dealt.drawDeck;
    } else if (room.playerCount === 3) {
      const dealt = deal3PlayerBatches(deck, hakemSeat);
      hands.bottom = sortHand(dealt.firstFive.bottom);
      hands.right = sortHand(dealt.firstFive.right);
      hands.left = sortHand(dealt.firstFive.left);
    } else if (room.playerCount === 6) {
      const dealt = deal6PlayerBatches(deck, hakemSeat);
      for (const s of getSeatsForCount(6)) {
        hands[s] = sortHand(dealt.firstFive[s]);
      }
    } else {
      const dealt = dealHandBatches(deck, hakemSeat);
      hands.bottom = sortHand(dealt.firstFive.bottom);
      hands.right = sortHand(dealt.firstFive.right);
      hands.top = sortHand(dealt.firstFive.top);
      hands.left = sortHand(dealt.firstFive.left);
    }

    const hakemName = this.getSlotBySeat(room, hakemSeat).name;
    room.game = {
      ...room.game,
      phase: 'CHOOSING_HOKM',
      hakem: hakemSeat,
      hokm: null,
      currentTurn: hakemSeat,
      hands,
      currentTrick: [],
      playedCards: [],
      voidSuits: createEmptyVoids(),
      hakemRevealCards: {},
      usTricks: 0,
      themTricks: 0,
      seatTricks: createEmptyScores(),
      winningTrickSeat: null,
      handResult: null,
      discardedSeats2P: [],
      drawDeck2P,
      drawTurnSeat2P: null,
      pendingDrawCard2P: null,
      pendingDrawCanDiscard2P: false,
      pendingTransfers: room.game.pendingTransfers ?? [],
      jarimehExchange: null,
      lastReceipts: {},
      statusText: `انتخاب حکم توسط ${hakemName}...`,
    };
    this.persist();
    this.onBroadcast(room.code);
    this.maybeTriggerBot(room);
  }

  private begin2PDrawTurn(room: RoomRecord, seat: PlayerSeat) {
    const game = room.game;
    if (!game) return;
    if (game.hands.bottom.length >= 13 && game.hands.top.length >= 13) {
      game.phase = 'PLAYING_TRICK';
      game.drawTurnSeat2P = null;
      game.pendingDrawCard2P = null;
      game.pendingDrawCanDiscard2P = false;
      game.currentTurn = game.hakem;
      game.statusText = `نوبت : ${this.getSlotBySeat(room, game.hakem).name}`;
      this.persist();
      this.onBroadcast(room.code);
      this.maybeTriggerBot(room);
      return;
    }

    const targetSeat: PlayerSeat =
      game.hands[seat].length < 13 ? seat : seat === 'bottom' ? 'top' : 'bottom';
    const nextCard = game.drawDeck2P[0] ?? null;
    if (!nextCard) {
      game.phase = 'PLAYING_TRICK';
      game.drawTurnSeat2P = null;
      game.pendingDrawCard2P = null;
      game.currentTurn = game.hakem;
      this.persist();
      this.onBroadcast(room.code);
      this.maybeTriggerBot(room);
      return;
    }

    game.drawDeck2P = game.drawDeck2P.slice(1);
    game.phase = 'DRAWING_2P';
    game.drawTurnSeat2P = targetSeat;
    game.pendingDrawCard2P = nextCard;
    const neededBottom = Math.max(0, 13 - game.hands.bottom.length);
    const neededTop = Math.max(0, 13 - game.hands.top.length);
    const totalNeededIncludingThis = neededBottom + neededTop;
    game.pendingDrawCanDiscard2P = game.drawDeck2P.length >= totalNeededIncludingThis;
    game.statusText = `برداشتن کارت توسط ${this.getSlotBySeat(room, targetSeat).name}`;
    this.persist();
    this.onBroadcast(room.code);
    this.maybeTriggerBot(room);
  }

  public handleChooseHokm(
    roomCode: string,
    token: string,
    suit: Suit
  ): { ok: true } | { ok: false; error: string } {
    const room = this.rooms.get(normalizeRoomCode(roomCode));
    if (!room || !room.game) return { ok: false, error: 'بازی فعال نیست' };
    if (room.game.phase !== 'CHOOSING_HOKM') {
      return { ok: false, error: 'در مرحله انتخاب حکم نیستید' };
    }
    const slot = room.slots.find((s) => s.token === token);
    if (!slot || slot.seat !== room.game.hakem) {
      return { ok: false, error: 'فقط حاکم می‌تواند حکم انتخاب کند' };
    }
    this.applyChooseHokm(room, suit);
    return { ok: true };
  }

  private applyChooseHokm(room: RoomRecord, suit: Suit) {
    const game = room.game;
    if (!game) return;
    game.hokm = suit;

    if (room.playerCount === 2) {
      game.phase = 'DISCARDING_2P';
      game.discardedSeats2P = [];
      game.statusText = 'هر بازیکن ۲ یا ۳ کارت از دست خود دور می‌اندازد';
      this.persist();
      this.onBroadcast(room.code);
      this.maybeTriggerBot(room);
      return;
    }

    const activeSeats = getSeatsForCount(room.playerCount);
    const usedIds = new Set<string>();
    for (const s of activeSeats) {
      for (const c of game.hands[s]) usedIds.add(c.id);
    }
    const remaining = shuffleDeck(
      createDeckForCount(room.playerCount).filter((c) => !usedIds.has(c.id))
    );
    const targetHandSize =
      room.playerCount === 3 ? 17 : room.playerCount === 6 ? 9 : 13;
    let rIdx = 0;
    for (const s of activeSeats) {
      const need = targetHandSize - game.hands[s].length;
      game.hands[s] = sortHand([...game.hands[s], ...remaining.slice(rIdx, rIdx + need)]);
      rIdx += need;
    }

    if (
      room.playerCount === 3 &&
      room.threePlayerMode === 'jarimeh' &&
      game.pendingTransfers.length > 0
    ) {
      game.phase = 'EXCHANGE_JARIMEH_3P';
      game.jarimehExchange = {
        queue: [...game.pendingTransfers],
        currentIndex: 0,
        step: 'PAYER_PICK',
        offeredCard: null,
      };
      game.pendingTransfers = [];
      game.lastReceipts = {};
      const firstTask = game.jarimehExchange.queue[0];
      game.currentTurn = firstTask.fromSeat;
      const payerName = this.getSlotBySeat(room, firstTask.fromSeat).name;
      const receiverName = this.getSlotBySeat(room, firstTask.toSeat).name;
      game.statusText = `انتقال محرمانه کارت جریمه: ${payerName} به ${receiverName}`;
      this.persist();
      this.onBroadcast(room.code);
      this.maybeTriggerBot(room);
      return;
    }

    game.phase = 'PLAYING_TRICK';
    game.currentTurn = game.hakem;
    game.statusText = `حکم: ${SUIT_NAMES_FA[suit]} — نوبت ${this.getSlotBySeat(room, game.hakem).name}`;
    this.persist();
    this.onBroadcast(room.code);
    this.maybeTriggerBot(room);
  }

  public handleJarimehGiveCard(
    roomCode: string,
    token: string,
    cardId: string
  ): { ok: true } | { ok: false; error: string } {
    const room = this.rooms.get(normalizeRoomCode(roomCode));
    if (!room || !room.game) return { ok: false, error: 'بازی فعال نیست' };
    const game = room.game;
    if (
      room.playerCount !== 3 ||
      room.threePlayerMode !== 'jarimeh' ||
      game.phase !== 'EXCHANGE_JARIMEH_3P' ||
      !game.jarimehExchange ||
      game.jarimehExchange.step !== 'PAYER_PICK'
    ) {
      return { ok: false, error: 'در مرحله انتخاب کارت جریمه نیستید' };
    }
    const task = game.jarimehExchange.queue[game.jarimehExchange.currentIndex];
    const slot = room.slots.find((s) => s.token === token);
    if (!slot || !task || slot.seat !== task.fromSeat) {
      return { ok: false, error: 'نوبت شما برای پرداخت کارت جریمه نیست' };
    }
    const card = game.hands[slot.seat].find((c) => c.id === cardId);
    if (!card) return { ok: false, error: 'کارت انتخابی در دست شما نیست' };
    this.applyJarimehGive(room, slot.seat, card);
    return { ok: true };
  }

  private applyJarimehGive(room: RoomRecord, seat: PlayerSeat, card: Card) {
    const game = room.game;
    if (!game || !game.jarimehExchange) return;
    const task = game.jarimehExchange.queue[game.jarimehExchange.currentIndex];
    if (!task || task.fromSeat !== seat) return;

    game.hands[seat] = sortHand(game.hands[seat].filter((c) => c.id !== card.id));
    game.lastReceipts = {};
    game.jarimehExchange = {
      ...game.jarimehExchange,
      step: 'RECEIVER_RETURN',
      offeredCard: card,
    };
    game.currentTurn = task.toSeat;
    const payerName = this.getSlotBySeat(room, task.fromSeat).name;
    const receiverName = this.getSlotBySeat(room, task.toSeat).name;
    game.statusText = `${payerName} کارت جریمه داد — ${receiverName} بالاترین کارت هم‌خال را برمی‌گرداند`;
    this.persist();
    this.onBroadcast(room.code);
    this.maybeTriggerBot(room);
  }

  public handleJarimehReturnCard(
    roomCode: string,
    token: string,
    cardId: string
  ): { ok: true } | { ok: false; error: string } {
    const room = this.rooms.get(normalizeRoomCode(roomCode));
    if (!room || !room.game) return { ok: false, error: 'بازی فعال نیست' };
    const game = room.game;
    if (
      room.playerCount !== 3 ||
      room.threePlayerMode !== 'jarimeh' ||
      game.phase !== 'EXCHANGE_JARIMEH_3P' ||
      !game.jarimehExchange ||
      game.jarimehExchange.step !== 'RECEIVER_RETURN' ||
      !game.jarimehExchange.offeredCard
    ) {
      return { ok: false, error: 'در مرحله برگرداندن کارت جریمه نیستید' };
    }
    const task = game.jarimehExchange.queue[game.jarimehExchange.currentIndex];
    const slot = room.slots.find((s) => s.token === token);
    if (!slot || !task || slot.seat !== task.toSeat) {
      return { ok: false, error: 'نوبت شما برای برگرداندن کارت نیست' };
    }
    const legal = getLegalJarimehReturnCards(
      game.hands[slot.seat],
      game.jarimehExchange.offeredCard.suit,
      game.hokm
    );
    const chosen = legal.find((c) => c.id === cardId);
    if (!chosen) {
      return {
        ok: false,
        error: 'باید بالاترین کارت موجود از همان خال را برگردانید',
      };
    }
    this.applyJarimehReturn(room, slot.seat, chosen);
    return { ok: true };
  }

  private applyJarimehReturn(room: RoomRecord, seat: PlayerSeat, card: Card) {
    const game = room.game;
    const ex = game?.jarimehExchange;
    const offered = ex?.offeredCard;
    if (!game || !ex || !offered) return;
    const task = ex.queue[ex.currentIndex];
    if (!task || task.toSeat !== seat) return;

    game.hands[task.toSeat] = sortHand([
      ...game.hands[task.toSeat].filter((c) => c.id !== card.id),
      offered,
    ]);
    game.hands[task.fromSeat] = sortHand([...game.hands[task.fromSeat], card]);

    const payerName = this.getSlotBySeat(room, task.fromSeat).name;
    const receiverName = this.getSlotBySeat(room, task.toSeat).name;
    game.lastReceipts = {
      [task.fromSeat]: {
        sentCard: offered,
        receivedCard: card,
        partnerSeat: task.toSeat,
        partnerName: receiverName,
        role: 'payer',
      },
      [task.toSeat]: {
        sentCard: card,
        receivedCard: offered,
        partnerSeat: task.fromSeat,
        partnerName: payerName,
        role: 'receiver',
      },
    };

    const nextIndex = ex.currentIndex + 1;
    if (nextIndex < ex.queue.length) {
      const nextTask = ex.queue[nextIndex];
      game.jarimehExchange = {
        queue: ex.queue,
        currentIndex: nextIndex,
        step: 'PAYER_PICK',
        offeredCard: null,
      };
      game.currentTurn = nextTask.fromSeat;
      const nextPayer = this.getSlotBySeat(room, nextTask.fromSeat).name;
      const nextRecv = this.getSlotBySeat(room, nextTask.toSeat).name;
      game.statusText = `انتقال محرمانه کارت جریمه (${nextIndex + 1} از ${ex.queue.length}): ${nextPayer} به ${nextRecv}`;
    } else {
      game.jarimehExchange = null;
      game.phase = 'PLAYING_TRICK';
      game.currentTurn = game.hakem;
      game.statusText = `حکم: ${SUIT_NAMES_FA[game.hokm!]} — نوبت ${this.getSlotBySeat(room, game.hakem).name}`;
    }

    this.persist();
    this.onBroadcast(room.code);
    this.maybeTriggerBot(room);
  }

  public handleDiscard2P(
    roomCode: string,
    token: string,
    cardIds: string[]
  ): { ok: true } | { ok: false; error: string } {
    const room = this.rooms.get(normalizeRoomCode(roomCode));
    if (!room || !room.game) return { ok: false, error: 'بازی فعال نیست' };
    if (room.playerCount !== 2 || room.game.phase !== 'DISCARDING_2P') {
      return { ok: false, error: 'در مرحله دور انداختن کارت نیستید' };
    }
    const slot = room.slots.find((s) => s.token === token);
    if (!slot) return { ok: false, error: 'بازیکن نامعتبر' };
    return this.applyDiscard2P(room, slot.seat, cardIds);
  }

  private applyDiscard2P(
    room: RoomRecord,
    seat: PlayerSeat,
    cardIds: string[]
  ): { ok: true } | { ok: false; error: string } {
    const game = room.game;
    if (!game) return { ok: false, error: 'بازی فعال نیست' };
    if (game.discardedSeats2P.includes(seat)) {
      return { ok: false, error: 'قبلاً کارت‌های خود را دور انداخته‌اید' };
    }
    const uniqueIds = Array.from(new Set(cardIds));
    if (uniqueIds.length !== 2 && uniqueIds.length !== 3) {
      return { ok: false, error: 'باید ۲ یا ۳ کارت را انتخاب کنید' };
    }
    const hand = game.hands[seat];
    const remaining = hand.filter((c) => !uniqueIds.includes(c.id));
    if (hand.length - remaining.length !== uniqueIds.length) {
      return { ok: false, error: 'کارت انتخابی نامعتبر است' };
    }

    game.hands[seat] = sortHand(remaining);
    game.discardedSeats2P = [...game.discardedSeats2P, seat];

    if (game.discardedSeats2P.length >= 2) {
      this.begin2PDrawTurn(room, game.hakem);
    } else {
      game.statusText = 'در انتظار انتخاب کارت‌های بازیکن مقابل...';
      this.persist();
      this.onBroadcast(room.code);
      this.maybeTriggerBot(room);
    }
    return { ok: true };
  }

  public handleDrawDecision2P(
    roomCode: string,
    token: string,
    keep: boolean
  ): { ok: true } | { ok: false; error: string } {
    const room = this.rooms.get(normalizeRoomCode(roomCode));
    if (!room || !room.game) return { ok: false, error: 'بازی فعال نیست' };
    if (room.playerCount !== 2 || room.game.phase !== 'DRAWING_2P') {
      return { ok: false, error: 'در مرحله برداشتن کارت نیستید' };
    }
    const slot = room.slots.find((s) => s.token === token);
    if (!slot || slot.seat !== room.game.drawTurnSeat2P) {
      return { ok: false, error: 'نوبت شما نیست' };
    }
    this.applyDrawDecision2P(room, slot.seat, keep);
    return { ok: true };
  }

  private applyDrawDecision2P(room: RoomRecord, seat: PlayerSeat, keep: boolean) {
    const game = room.game;
    if (!game || !game.pendingDrawCard2P) return;

    const card = game.pendingDrawCard2P;
    if (keep || !game.pendingDrawCanDiscard2P) {
      game.hands[seat] = sortHand([...game.hands[seat], card]);
    } else {
      const replacement = game.drawDeck2P[0];
      if (replacement) {
        game.drawDeck2P = game.drawDeck2P.slice(1);
        game.hands[seat] = sortHand([...game.hands[seat], replacement]);
      }
    }

    game.pendingDrawCard2P = null;
    const otherSeat: PlayerSeat = seat === 'bottom' ? 'top' : 'bottom';
    this.begin2PDrawTurn(room, otherSeat);
  }

  public handlePlayCard(
    roomCode: string,
    token: string,
    cardId: string
  ): { ok: true } | { ok: false; error: string } {
    const room = this.rooms.get(normalizeRoomCode(roomCode));
    if (!room || !room.game) return { ok: false, error: 'بازی فعال نیست' };
    if (room.game.phase !== 'PLAYING_TRICK') {
      return { ok: false, error: 'در حال حاضر نوبت بازی نیست' };
    }
    const slot = room.slots.find((s) => s.token === token);
    if (!slot || slot.seat !== room.game.currentTurn) {
      return { ok: false, error: 'نوبت شما نیست' };
    }
    if (room.game.currentTrick.some((tc) => tc.seat === slot.seat)) {
      return { ok: false, error: 'شما در این دست قبلاً کارت بازی کرده‌اید' };
    }
    const hand = room.game.hands[slot.seat];
    const card = hand.find((c) => c.id === cardId);
    if (!card) return { ok: false, error: 'کارت در دست شما نیست' };
    const ledSuit = getTrickLedSuit(room.game.currentTrick);
    const legal = getInteractiveLegalCards(
      hand,
      ledSuit,
      room.playerCount,
      room.game.currentTrick.length,
      room.game.playedCards,
      room.game.currentTrick
    );
    if (!legal.some((c) => c.id === card.id)) {
      return {
        ok: false,
        error: `باید خال ${SUIT_NAMES_FA[ledSuit!]} را بازی کنید`,
      };
    }

    this.applyPlayCard(room, slot.seat, card);
    return { ok: true };
  }

  private finalizeHandResult(room: RoomRecord, result: HandResult) {
    const g = room.game;
    if (!g) return;
    this.totalHandsCompleted += 1;
    const isJarimeh3P = room.playerCount === 3 && room.threePlayerMode === 'jarimeh';
    const isTeamMode = room.playerCount === 4 || room.playerCount === 6;

    if (isTeamMode) {
      if (result.winnerTeam === 'us') g.usScore += result.pointsAwarded;
      else g.themScore += result.pointsAwarded;
      for (const s of getSeatsForCount(room.playerCount)) {
        g.seatScores[s] =
          getTeamForSeat(s, room.playerCount) === 'us' ? g.usScore : g.themScore;
      }
    } else if (isJarimeh3P && result.seatPenaltyTotals) {
      g.seatScores = { ...result.seatPenaltyTotals };
      g.usScore = g.seatScores.bottom || 0;
      g.themScore = getSeatsForCount(room.playerCount)
        .filter((s) => s !== 'bottom')
        .reduce((max, s) => Math.max(max, g.seatScores[s] || 0), 0);
    } else if (result.winnerSeat) {
      g.seatScores[result.winnerSeat] =
        (g.seatScores[result.winnerSeat] || 0) + result.pointsAwarded;
      g.usScore = g.seatScores.bottom || 0;
      g.themScore = getSeatsForCount(room.playerCount)
        .filter((s) => s !== 'bottom')
        .reduce((max, s) => Math.max(max, g.seatScores[s] || 0), 0);
    }

    g.handResult = result;
    g.pendingTransfers = isJarimeh3P ? result.pendingTransfers ?? [] : [];
    const matchWon = isJarimeh3P
      ? false
      : isTeamMode
        ? g.usScore >= TARGET_MATCH_SCORE || g.themScore >= TARGET_MATCH_SCORE
        : getSeatsForCount(room.playerCount).some(
            (s) => (g.seatScores[s] || 0) >= TARGET_MATCH_SCORE
          );

    g.phase = matchWon ? 'MATCH_COMPLETE' : 'HAND_COMPLETE';
    g.statusText = matchWon ? 'پایان مسابقه' : 'پایان دست';
    this.persist();
    this.onBroadcast(room.code);
  }

  private applyPlayCard(room: RoomRecord, seat: PlayerSeat, card: Card) {
    const game = room.game;
    if (!game) return;

    const handBefore = game.hands[seat];
    const blackKot = checkBlackJokerKotViolation(
      card,
      handBefore,
      game.currentTrick,
      room.playerCount,
      game.playedCards
    );

    const nextTrick: TrickCard[] = [...game.currentTrick, { seat, card }];
    game.hands[seat] = handBefore.filter((c) => c.id !== card.id);
    game.currentTrick = nextTrick;
    game.playedCards = [...game.playedCards, card];

    const newlyObservedVoids = detectTrickVoids(nextTrick);
    for (const v of newlyObservedVoids) {
      if (!game.voidSuits[v.seat].includes(v.suit)) {
        game.voidSuits[v.seat] = [...game.voidSuits[v.seat], v.suit];
      }
    }

    if (blackKot.violated && blackKot.reason) {
      const foulName = this.getSlotBySeat(room, seat).name;
      game.winningTrickSeat = null;
      game.phase = 'TRICK_COMPLETE';
      game.statusText = `کُت جوکر سیاه توسط ${foulName}! (+۲ امتیاز به حریف)`;
      this.persist();
      this.onBroadcast(room.code);

      this.schedule(room, 950, () => {
        if (!room.game) return;
        const g = room.game;
        g.currentTrick = [];
        g.winningTrickSeat = null;
        const kotResult = applyBlackJokerKotResult(
          seat,
          g.hakem,
          g.seatTricks,
          blackKot.reason!
        );
        this.finalizeHandResult(room, kotResult);
      });
      return;
    }

    if (nextTrick.length < room.playerCount) {
      const nextSeat = getNextSeatForCount(seat, room.playerCount);
      game.currentTurn = nextSeat;
      game.statusText = `نوبت : ${this.getSlotBySeat(room, nextSeat).name}`;
      this.persist();
      this.onBroadcast(room.code);
      this.maybeTriggerBot(room);
      return;
    }

    const winner = getTrickWinner(nextTrick, game.hokm);
    const winnerSeat = winner ? winner.seat : seat;
    game.winningTrickSeat = winnerSeat;
    game.phase = 'TRICK_COMPLETE';
    game.statusText = `برنده دست : ${this.getSlotBySeat(room, winnerSeat).name}`;
    this.persist();
    this.onBroadcast(room.code);

    this.schedule(room, 950, () => {
      this.resolveCompletedTrick(room, winnerSeat);
    });
  }

  private resolveCompletedTrick(room: RoomRecord, winnerSeat: PlayerSeat) {
    if (!room.game) return;
    const g = room.game;
    g.seatTricks[winnerSeat] = (g.seatTricks[winnerSeat] || 0) + 1;
    this.totalTricksPlayed += 1;
    if (room.playerCount === 4 || room.playerCount === 6) {
      const team = getTeamForSeat(winnerSeat, room.playerCount);
      if (team === 'us') g.usTricks += 1;
      else g.themTricks += 1;
    } else {
      g.usTricks = g.seatTricks.bottom || 0;
      g.themTricks = getSeatsForCount(room.playerCount)
        .filter((s) => s !== 'bottom')
        .reduce((max, s) => Math.max(max, g.seatTricks[s] || 0), 0);
    }

    g.currentTrick = [];
    g.winningTrickSeat = null;

    const result = evaluateHandEndForCount(
      g.seatTricks,
      g.hakem,
      room.playerCount,
      room.threePlayerMode,
      g.seatScores
    );

    if (result) {
      this.finalizeHandResult(room, result);
    } else {
      g.currentTurn = winnerSeat;
      g.phase = 'PLAYING_TRICK';
      g.statusText = `نوبت : ${this.getSlotBySeat(room, winnerSeat).name}`;
      this.persist();
      this.onBroadcast(room.code);
      this.maybeTriggerBot(room);
    }
  }

  public handleNextHand(
    roomCode: string,
    token: string
  ): { ok: true } | { ok: false; error: string } {
    const room = this.rooms.get(normalizeRoomCode(roomCode));
    if (!room || !room.game) return { ok: false, error: 'بازی فعال نیست' };
    const slot = room.slots.find((s) => !s.isBot && s.token === token);
    if (!slot) {
      return { ok: false, error: 'شما عضو این اتاق نیستید' };
    }
    const hostSlot = room.slots.find((s) => s.token === room.hostToken);
    const hostOnline = Boolean(hostSlot && hostSlot.connected && !hostSlot.isBot);
    if (room.hostToken !== token && hostOnline) {
      return { ok: false, error: 'فقط میزبان می‌تواند دست بعد را شروع کند' };
    }
    if (room.game.phase === 'HAND_COMPLETE' && room.game.handResult) {
      room.game.handNumber += 1;
      this.dealInitial5(room, room.game.handResult.nextHakem);
      return { ok: true };
    }
    if (room.game.phase === 'MATCH_COMPLETE') {
      this.startHakemDeal(room);
      return { ok: true };
    }
    return { ok: false, error: 'دست فعلی تمام نشده است' };
  }

  private maybeTriggerBot(room: RoomRecord) {
    const game = room.game;
    if (!game) return;

    if (game.phase === 'CHOOSING_HOKM') {
      const slot = this.getSlotBySeat(room, game.hakem);
      if (slot.isBot) {
        this.schedule(room, 600, () => {
          if (!room.game || room.game.phase !== 'CHOOSING_HOKM') return;
          const suit = chooseBotHokm(room.game.hands[slot.seat]);
          this.applyChooseHokm(room, suit);
        });
      }
      return;
    }

    if (room.playerCount === 2 && game.phase === 'DISCARDING_2P' && game.hokm) {
      const botSlot = room.slots.find(
        (s) => s.isBot && !game.discardedSeats2P.includes(s.seat)
      );
      if (botSlot) {
        this.schedule(room, 550, () => {
          if (!room.game || room.game.phase !== 'DISCARDING_2P' || !room.game.hokm) return;
          const toDiscard = chooseBot2PDiscard(room.game.hands[botSlot.seat], room.game.hokm);
          this.applyDiscard2P(
            room,
            botSlot.seat,
            toDiscard.map((c) => c.id)
          );
        });
      }
      return;
    }

    if (
      room.playerCount === 2 &&
      game.phase === 'DRAWING_2P' &&
      game.drawTurnSeat2P &&
      game.pendingDrawCard2P &&
      game.hokm
    ) {
      const drawSlot = this.getSlotBySeat(room, game.drawTurnSeat2P);
      if (drawSlot.isBot) {
        this.schedule(room, 500, () => {
          if (
            !room.game ||
            room.game.phase !== 'DRAWING_2P' ||
            !room.game.pendingDrawCard2P ||
            !room.game.hokm
          ) {
            return;
          }
          const keep = chooseBot2PDrawKeep(
            room.game.hands[drawSlot.seat],
            room.game.pendingDrawCard2P,
            room.game.hokm,
            room.game.pendingDrawCanDiscard2P
          );
          this.applyDrawDecision2P(room, drawSlot.seat, keep);
        });
      }
      return;
    }

    if (
      room.playerCount === 3 &&
      room.threePlayerMode === 'jarimeh' &&
      game.phase === 'EXCHANGE_JARIMEH_3P' &&
      game.jarimehExchange &&
      game.hokm
    ) {
      const ex = game.jarimehExchange;
      const task = ex.queue[ex.currentIndex];
      if (!task) return;
      if (ex.step === 'PAYER_PICK') {
        const payerSlot = this.getSlotBySeat(room, task.fromSeat);
        if (payerSlot.isBot) {
          this.schedule(room, 600, () => {
            if (
              !room.game ||
              room.game.phase !== 'EXCHANGE_JARIMEH_3P' ||
              !room.game.jarimehExchange ||
              room.game.jarimehExchange.step !== 'PAYER_PICK' ||
              !room.game.hokm
            ) {
              return;
            }
            const t = room.game.jarimehExchange.queue[room.game.jarimehExchange.currentIndex];
            if (!t) return;
            const chosen = chooseBotJarimehGiveCard(room.game.hands[t.fromSeat], room.game.hokm);
            this.applyJarimehGive(room, t.fromSeat, chosen);
          });
        }
      } else if (ex.step === 'RECEIVER_RETURN' && ex.offeredCard) {
        const recvSlot = this.getSlotBySeat(room, task.toSeat);
        if (recvSlot.isBot) {
          this.schedule(room, 600, () => {
            if (
              !room.game ||
              room.game.phase !== 'EXCHANGE_JARIMEH_3P' ||
              !room.game.jarimehExchange ||
              room.game.jarimehExchange.step !== 'RECEIVER_RETURN' ||
              !room.game.jarimehExchange.offeredCard
            ) {
              return;
            }
            const t = room.game.jarimehExchange.queue[room.game.jarimehExchange.currentIndex];
            if (!t) return;
            const legal = getLegalJarimehReturnCards(
              room.game.hands[t.toSeat],
              room.game.jarimehExchange.offeredCard.suit,
              room.game.hokm
            );
            if (legal[0]) {
              this.applyJarimehReturn(room, t.toSeat, legal[0]);
            }
          });
        }
      }
      return;
    }

    if (game.phase === 'PLAYING_TRICK' && game.hokm) {
      const turnSlot = this.getSlotBySeat(room, game.currentTurn);
      if (turnSlot.isBot) {
        this.schedule(room, 480, () => {
          if (!room.game || room.game.phase !== 'PLAYING_TRICK' || !room.game.hokm) return;
          const hand = room.game.hands[turnSlot.seat];
          if (!hand.length) return;
          const chosen = chooseBotCard(
            hand,
            room.game.currentTrick,
            room.game.hokm,
            turnSlot.seat,
            room.game.playedCards,
            room.game.voidSuits,
            room.playerCount,
            room.game.seatTricks,
            room.threePlayerMode,
            room.game.hakem
          );
          this.applyPlayCard(room, turnSlot.seat, chosen);
        });
      }
    }
  }

  public getTokensInRoom(roomCode: string): string[] {
    const room = this.rooms.get(roomCode.toUpperCase());
    if (!room) return [];
    return room.slots.filter((s) => s.token && !s.isBot).map((s) => s.token);
  }

  public buildViewForToken(roomCodeOrRecord: string | RoomRecord, token: string): OnlineRoomView | null {
    const room =
      typeof roomCodeOrRecord === 'string'
        ? this.rooms.get(roomCodeOrRecord.toUpperCase())
        : roomCodeOrRecord;
    if (!room) return null;

    const viewerSlot = room.slots.find((s) => s.token === token) || room.slots[0];
    const activeSeats = getSeatsForCount(room.playerCount);
    const viewerIdx = Math.max(0, activeSeats.indexOf(viewerSlot.seat));

    const toViewerSeat = (serverSeat: PlayerSeat): PlayerSeat => {
      const idx = activeSeats.indexOf(serverSeat);
      if (idx === -1) return serverSeat;
      return activeSeats[(idx - viewerIdx + room.playerCount) % room.playerCount];
    };

    const slotsView: OnlinePlayerSlot[] = room.slots.map((s) => ({
      slotIndex: s.slotIndex,
      name: s.name,
      isBot: s.isBot,
      connected: s.connected,
      isHost: s.isHost,
    }));

    let gameView: OnlineClientGameView | null = null;
    if (room.game) {
      const g = room.game;
      const playerNames = createSeatRecord<string>('');
      const isBotSeat = createSeatRecord<boolean>(false);
      const connectedSeat = createSeatRecord<boolean>(true);
      const handCounts = createSeatRecord<number>(0);
      const seatScores = createEmptyScores();
      const seatTricks = createEmptyScores();

      for (const s of room.slots) {
        const vs = toViewerSeat(s.seat);
        playerNames[vs] = s.name;
        isBotSeat[vs] = s.isBot;
        connectedSeat[vs] = s.connected;
        handCounts[vs] = g.hands[s.seat].length;
        seatScores[vs] = g.seatScores[s.seat] || 0;
        seatTricks[vs] = g.seatTricks[s.seat] || 0;
      }

      const hakemRevealCards: Partial<Record<PlayerSeat, Card>> = {};
      for (const s of activeSeats) {
        const card = g.hakemRevealCards[s];
        if (card) hakemRevealCards[toViewerSeat(s)] = card;
      }

      const isTeamRoom = room.playerCount === 4 || room.playerCount === 6;
      const viewerTeam = getTeamForSeat(viewerSlot.seat, room.playerCount);
      const usScore = isTeamRoom
        ? viewerTeam === 'us'
          ? g.usScore
          : g.themScore
        : seatScores.bottom;
      const themScore = isTeamRoom
        ? viewerTeam === 'us'
          ? g.themScore
          : g.usScore
        : activeSeats
            .map((s) => toViewerSeat(s))
            .filter((vs) => vs !== 'bottom')
            .reduce((max, vs) => Math.max(max, seatScores[vs] || 0), 0);

      const usTricks = isTeamRoom
        ? viewerTeam === 'us'
          ? g.usTricks
          : g.themTricks
        : seatTricks.bottom;
      const themTricks = isTeamRoom
        ? viewerTeam === 'us'
          ? g.themTricks
          : g.usTricks
        : activeSeats
            .map((s) => toViewerSeat(s))
            .filter((vs) => vs !== 'bottom')
            .reduce((max, vs) => Math.max(max, seatTricks[vs] || 0), 0);

      let rotatedHandResult: HandResult | null = null;
      if (g.handResult) {
        const rotatedSeatTricks = createEmptyScores();
        const rotatedQuotas = g.handResult.seatQuotas ? createEmptyScores() : undefined;
        const rotatedPenalties = g.handResult.seatPenalties ? createEmptyScores() : undefined;
        const rotatedPenaltyTotals = g.handResult.seatPenaltyTotals
          ? createEmptyScores()
          : undefined;
        for (const s of activeSeats) {
          const vs = toViewerSeat(s);
          rotatedSeatTricks[vs] = g.seatTricks[s] || 0;
          if (rotatedQuotas && g.handResult.seatQuotas) {
            rotatedQuotas[vs] = g.handResult.seatQuotas[s] || 0;
          }
          if (rotatedPenalties && g.handResult.seatPenalties) {
            rotatedPenalties[vs] = g.handResult.seatPenalties[s] || 0;
          }
          if (rotatedPenaltyTotals && g.handResult.seatPenaltyTotals) {
            rotatedPenaltyTotals[vs] = g.handResult.seatPenaltyTotals[s] || 0;
          }
        }
        rotatedHandResult = {
          ...g.handResult,
          winnerTeam: isTeamRoom
            ? g.handResult.winnerTeam === viewerTeam
              ? 'us'
              : 'them'
            : room.playerCount === 3 && room.threePlayerMode === 'jarimeh'
              ? (rotatedPenalties?.bottom ?? 0) <= 0
                ? 'us'
                : 'them'
              : g.handResult.winnerSeat === viewerSlot.seat
                ? 'us'
                : 'them',
          winnerSeat: g.handResult.winnerSeat
            ? toViewerSeat(g.handResult.winnerSeat)
            : undefined,
          kotOffenderSeat: g.handResult.kotOffenderSeat
            ? toViewerSeat(g.handResult.kotOffenderSeat)
            : undefined,
          usTricks,
          themTricks,
          seatTricks: rotatedSeatTricks,
          seatRoles: g.handResult.seatRoles
            ? (() => {
                const rolesMap = { ...g.handResult.seatRoles };
                for (const s of activeSeats) {
                  rolesMap[toViewerSeat(s)] = g.handResult!.seatRoles![s];
                }
                return rolesMap;
              })()
            : undefined,
          seatQuotas: rotatedQuotas,
          seatPenalties: rotatedPenalties,
          seatPenaltyTotals: rotatedPenaltyTotals,
          pendingTransfers: g.handResult.pendingTransfers?.map((t) => ({
            fromSeat: toViewerSeat(t.fromSeat),
            toSeat: toViewerSeat(t.toSeat),
          })),
          nextHakem: toViewerSeat(g.handResult.nextHakem),
        };
      }

      const isMyDrawTurn = g.drawTurnSeat2P === viewerSlot.seat;

      let rotatedJarimehExchange: JarimehExchangeState | null = null;
      if (g.jarimehExchange) {
        const curTask = g.jarimehExchange.queue[g.jarimehExchange.currentIndex];
        const isInvolved =
          curTask &&
          (viewerSlot.seat === curTask.fromSeat || viewerSlot.seat === curTask.toSeat);
        rotatedJarimehExchange = {
          queue: g.jarimehExchange.queue.map((t) => ({
            fromSeat: toViewerSeat(t.fromSeat),
            toSeat: toViewerSeat(t.toSeat),
          })),
          currentIndex: g.jarimehExchange.currentIndex,
          step: g.jarimehExchange.step,
          offeredCard: isInvolved ? g.jarimehExchange.offeredCard : null,
        };
      }

      const myReceipt = g.lastReceipts[viewerSlot.seat];
      const rotatedReceipt: JarimehPrivateReceipt | null = myReceipt
        ? {
            ...myReceipt,
            partnerSeat: toViewerSeat(myReceipt.partnerSeat),
          }
        : null;

      gameView = {
        roomCode: room.code,
        playerCount: room.playerCount,
        threePlayerMode: room.threePlayerMode,
        mySeat: 'bottom',
        phase: g.phase,
        handNumber: g.handNumber,
        hakem: toViewerSeat(g.hakem),
        hokm: g.hokm,
        currentTurn: toViewerSeat(g.currentTurn),
        playerNames,
        isBotSeat,
        connectedSeat,
        myHand: g.hands[viewerSlot.seat],
        handCounts,
        currentTrick: g.currentTrick.map((tc) => ({
          seat: toViewerSeat(tc.seat),
          card: tc.card,
        })),
        hakemRevealCards,
        usScore,
        themScore,
        seatScores,
        usTricks,
        themTricks,
        seatTricks,
        winningTrickSeat: g.winningTrickSeat
          ? toViewerSeat(g.winningTrickSeat)
          : null,
        handResult: rotatedHandResult,
        discardedSeats2P: g.discardedSeats2P.map(toViewerSeat),
        drawDeckCount2P: g.drawDeck2P.length,
        drawTurnSeat2P: g.drawTurnSeat2P ? toViewerSeat(g.drawTurnSeat2P) : null,
        pendingDrawCard2P: isMyDrawTurn ? g.pendingDrawCard2P : null,
        pendingDrawCanDiscard2P: isMyDrawTurn ? g.pendingDrawCanDiscard2P : false,
        jarimehExchange: rotatedJarimehExchange,
        jarimehReceipt: rotatedReceipt,
        redJokerPlayed: hasRedJokerBeenPlayed(g.playedCards, g.currentTrick),
        statusText: g.statusText,
      };
    }

    return {
      roomCode: room.code,
      playerCount: room.playerCount,
      threePlayerMode: room.threePlayerMode,
      isHost: room.hostToken === token,
      started: room.started,
      slots: slotsView,
      chatMessages: room.chatMessages.map((m) => ({
        ...m,
        senderSeat: m.senderSeat ? toViewerSeat(m.senderSeat) : undefined,
      })),
      game: gameView,
    };
  }
}
