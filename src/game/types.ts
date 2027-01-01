export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';
export type CardSuit = Suit | 'joker';

export type Rank =
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '10'
  | 'J'
  | 'Q'
  | 'K'
  | 'A';

export type CardRank = Rank | 'JOKER';
export type JokerColor = 'red' | 'black';

export interface Card {
  id: string;
  suit: CardSuit;
  rank: CardRank;
  jokerColor?: JokerColor;
}

export type PlayerSeat =
  | 'bottom'
  | 'right'
  | 'top'
  | 'left'
  | 'bottomRight'
  | 'topRight'
  | 'topLeft'
  | 'bottomLeft';

export type PlayerCount = 2 | 3 | 4 | 6;

export type ThreePlayerMode = 'normal' | 'jarimeh';

export type ThreePlayerRole = 'hakem' | 'vazir' | 'kargar';

export interface JarimehTransferTask {
  fromSeat: PlayerSeat;
  toSeat: PlayerSeat;
}

export interface JarimehExchangeState {
  queue: JarimehTransferTask[];
  currentIndex: number;
  step: 'PAYER_PICK' | 'RECEIVER_RETURN';
  offeredCard: Card | null;
}

export interface JarimehPrivateReceipt {
  sentCard: Card;
  receivedCard: Card;
  partnerSeat: PlayerSeat;
  partnerName: string;
  role: 'payer' | 'receiver';
}

export type TeamId = 'us' | 'them';

export interface PlayerInfo {
  seat: PlayerSeat;
  name: string;
  team: TeamId;
  isHuman: boolean;
}

export interface TrickCard {
  seat: PlayerSeat;
  card: Card;
}

export type GameSpeed = 1 | 2 | 3 | 4 | 5;

export type ThemeColor = 'gold' | 'red' | 'blue' | 'green' | 'turquoise';

export type MusicTrack = 'stay' | 'pixtam';

export interface GameSettings {
  speed: GameSpeed;
  musicEnabled: boolean;
  musicTrack: MusicTrack;
  musicVolume: number;
  videoBackgroundEnabled: boolean;
  sfxEnabled: boolean;
  cardBackId: string;
  carpetId: string;
  themeColor: ThemeColor;
}

export type RoundPhase =
  | 'DEALING_HAKEM'
  | 'HAKEM_FOUND'
  | 'DEALING_5'
  | 'CHOOSING_HOKM'
  | 'DISCARDING_2P'
  | 'DRAWING_2P'
  | 'DEALING_8'
  | 'EXCHANGE_JARIMEH_3P'
  | 'PLAYING_TRICK'
  | 'TRICK_COMPLETE'
  | 'HAND_COMPLETE'
  | 'MATCH_COMPLETE';

export interface HandResult {
  winnerTeam?: TeamId;
  winnerSeat?: PlayerSeat;
  usTricks: number;
  themTricks: number;
  seatTricks?: Record<PlayerSeat, number>;
  pointsAwarded: number;
  isKot: boolean;
  isHakemKot: boolean;
  nextHakem: PlayerSeat;
  kotReason?: 'joker_black_lead' | 'joker_black_foul' | 'joker_black_early' | null;
  kotOffenderSeat?: PlayerSeat;
  threePlayerMode?: ThreePlayerMode;
  seatRoles?: Record<PlayerSeat, ThreePlayerRole>;
  seatQuotas?: Record<PlayerSeat, number>;
  seatPenalties?: Record<PlayerSeat, number>;
  seatPenaltyTotals?: Record<PlayerSeat, number>;
  pendingTransfers?: JarimehTransferTask[];
}

export interface SavedMatchState {
  version: number;
  savedAt: number;
  playerCount?: PlayerCount;
  threePlayerMode?: ThreePlayerMode;
  targetScore: number;
  usScore: number;
  themScore: number;
  seatScores?: Record<PlayerSeat, number>;
  handNumber: number;
  hakem: PlayerSeat;
  hokm: Suit | null;
  phase: RoundPhase;
  currentTurn: PlayerSeat;
  playerNames?: Record<PlayerSeat, string>;
  hands: Record<PlayerSeat, Card[]>;
  currentTrick: TrickCard[];
  playedCards: Card[];
  usTricks: number;
  themTricks: number;
  seatTricks?: Record<PlayerSeat, number>;
  lastTrickWinner: PlayerSeat | null;
  drawDeck2P?: Card[];
  discarded2PSeats?: PlayerSeat[];
  drawTurnSeat2P?: PlayerSeat;
  pendingDrawCard2P?: Card | null;
  pendingDrawCanDiscard2P?: boolean;
  pendingJarimehTransfers?: JarimehTransferTask[];
  jarimehExchange?: JarimehExchangeState | null;
}

export interface OnlinePlayerSlot {
  slotIndex: number;
  name: string;
  isBot: boolean;
  connected: boolean;
  isHost: boolean;
}

export interface OnlineClientGameView {
  roomCode: string;
  playerCount: PlayerCount;
  threePlayerMode?: ThreePlayerMode;
  mySeat: PlayerSeat;
  phase: RoundPhase;
  handNumber: number;
  hakem: PlayerSeat;
  hokm: Suit | null;
  currentTurn: PlayerSeat;
  playerNames: Record<PlayerSeat, string>;
  isBotSeat: Record<PlayerSeat, boolean>;
  connectedSeat: Record<PlayerSeat, boolean>;
  myHand: Card[];
  handCounts: Record<PlayerSeat, number>;
  currentTrick: TrickCard[];
  hakemRevealCards: Partial<Record<PlayerSeat, Card>>;
  usScore: number;
  themScore: number;
  seatScores: Record<PlayerSeat, number>;
  usTricks: number;
  themTricks: number;
  seatTricks: Record<PlayerSeat, number>;
  winningTrickSeat: PlayerSeat | null;
  handResult: HandResult | null;
  // 2-player specific
  discardedSeats2P: PlayerSeat[];
  drawDeckCount2P: number;
  drawTurnSeat2P: PlayerSeat | null;
  pendingDrawCard2P: Card | null;
  pendingDrawCanDiscard2P: boolean;
  // 3-player Jarimeh card exchange (offeredCard redacted from uninvolved 3rd player)
  jarimehExchange?: JarimehExchangeState | null;
  jarimehReceipt?: JarimehPrivateReceipt | null;
  redJokerPlayed?: boolean;
  statusText: string;
}

export type OnlineConnectionState =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected';

export interface OnlineChatMessage {
  id: string;
  senderName: string;
  senderSeat?: PlayerSeat;
  isHost: boolean;
  text: string;
  createdAt: number;
}

export interface OnlineRoomView {
  roomCode: string;
  playerCount: PlayerCount;
  threePlayerMode?: ThreePlayerMode;
  isHost: boolean;
  started: boolean;
  slots: OnlinePlayerSlot[];
  chatMessages: OnlineChatMessage[];
  game: OnlineClientGameView | null;
}

export interface DiscoveredLocalRoom {
  roomCode: string;
  hostIp: string;
  port: number;
  hostName: string;
  playerCount: PlayerCount;
  threePlayerMode?: ThreePlayerMode;
  filledCount: number;
  started: boolean;
  source: 'udp' | 'lan' | 'gateway';
}

export interface OwnerAnnouncement {
  id: string;
  title: string;
  body: string;
  author: string;
  createdAt: number;
}


