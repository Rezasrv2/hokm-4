import {
  HostRoomEngine,
  type BroadcastCallback,
  type HostMatchStats,
  type HostPersistedStorePayload,
} from '../src/game/hostRoomEngine.ts';
import {
  DEFAULT_STORE_PATH,
  RoomStore,
  type PersistedStorePayload,
} from './roomStore.ts';

export type { BroadcastCallback };
export type ServerMatchStats = HostMatchStats;

export interface RoomManagerOptions {
  storePath?: string | null;
  timerScale?: number;
}

export class RoomManager extends HostRoomEngine {
  constructor(onBroadcast: BroadcastCallback, options: RoomManagerOptions = {}) {
    const storePath =
      options.storePath === undefined ? DEFAULT_STORE_PATH : options.storePath;
    const store = new RoomStore(storePath);
    super(onBroadcast, {
      timerScale: options.timerScale,
      persistence: {
        load: () => store.load() as HostPersistedStorePayload | null,
        scheduleSave: (provider) =>
          store.scheduleSave(() => provider() as unknown as PersistedStorePayload),
        flushSync: (payload) =>
          store.flushSync(payload as unknown as PersistedStorePayload | undefined),
      },
    });
  }
}
