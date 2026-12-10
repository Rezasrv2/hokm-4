import type {
  Card,
  CardRank,
  CardSuit,
  HandResult,
  JarimehTransferTask,
  PlayerCount,
  PlayerInfo,
  PlayerSeat,
  Rank,
  Suit,
  TeamId,
  ThreePlayerMode,
  ThreePlayerRole,
  TrickCard,
} from './types.ts';

export const SUITS: Suit[] = ['clubs', 'spades', 'diamonds', 'hearts'];

export const RANKS: Rank[] = [
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
  'A',
];

export const ALL_SEATS: PlayerSeat[] = [
  'bottom',
  'right',
  'top',
  'left',
  'bottomRight',
  'topRight',
  'topLeft',
  'bottomLeft',
];

export const SEAT_ORDER: PlayerSeat[] = ['bottom', 'right', 'top', 'left'];
export const SEAT_ORDER_6P: PlayerSeat[] = [
  'bottom',
  'bottomRight',
  'topRight',
  'top',
  'topLeft',
  'bottomLeft',
];

export function createSeatRecord<T>(initializer: T | (() => T)): Record<PlayerSeat, T> {
  const getValue =
    typeof initializer === 'function' ? (initializer as () => T) : () => initializer;
  return {
    bottom: getValue(),
    right: getValue(),
    top: getValue(),
    left: getValue(),
    bottomRight: getValue(),
    topRight: getValue(),
    topLeft: getValue(),
    bottomLeft: getValue(),
  };
}

export const PLAYERS: Record<PlayerSeat, PlayerInfo> = {
  bottom: { seat: 'bottom', name: 'شما', team: 'us', isHuman: true },
  right: { seat: 'right', name: 'هستی', team: 'them', isHuman: false },
  top: { seat: 'top', name: 'عباس', team: 'us', isHuman: false },
  left: { seat: 'left', name: 'بنیامین', team: 'them', isHuman: false },
  bottomRight: { seat: 'bottomRight', name: 'آرش', team: 'them', isHuman: false },
  topRight: { seat: 'topRight', name: 'کیان', team: 'us', isHuman: false },
  topLeft: { seat: 'topLeft', name: 'نیما', team: 'us', isHuman: false },
  bottomLeft: { seat: 'bottomLeft', name: 'سارا', team: 'them', isHuman: false },
};

export const SUIT_NAMES_FA: Record<Suit, string> = {
  spades: 'پیک',
  hearts: 'دل',
  diamonds: 'خشت',
  clubs: 'گشنیز',
};

export const SUIT_SYMBOLS: Record<Suit, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

export const TARGET_MATCH_SCORE = 7;
export const TRICKS_TO_WIN_HAND = 7;
export const TRICKS_TO_WIN_HAND_6P = 5;
export const JARIMEH_MAX_PENALTY = 999;

export const JARIMEH_ROLE_QUOTAS: Record<ThreePlayerRole, number> = {
  hakem: 9,
  vazir: 5,
  kargar: 3,
};

export const JARIMEH_ROLE_LABELS_FA: Record<ThreePlayerRole, string> = {
  hakem: 'حاکم',
  vazir: 'وزیر',
  kargar: 'کارگر',
};

export function isJoker(card: Card | null | undefined): boolean {
  return Boolean(card && card.suit === 'joker');
}

export function isRedJoker(card: Card | null | undefined): boolean {
  return Boolean(
    card && card.suit === 'joker' && (card.jokerColor === 'red' || card.id === 'joker_red')
  );
}

export function isBlackJoker(card: Card | null | undefined): boolean {
  return Boolean(
    card &&
      card.suit === 'joker' &&
      (card.jokerColor === 'black' || card.id === 'joker_black')
  );
}

export function getTrickLedSuit(trick: TrickCard[]): Suit | null {
  if (trick.length === 0) return null;
  const firstSuit = trick[0].card.suit;
  return firstSuit === 'joker' ? null : firstSuit;
}

export function get3PJarimehRoles(
  hakem: PlayerSeat
): Record<PlayerSeat, ThreePlayerRole> {
  const seats = getSeatsForCount(3);
  const hIdx = Math.max(0, seats.indexOf(hakem));
  const roles = createSeatRecord<ThreePlayerRole>('kargar');
  roles[seats[hIdx % 3]] = 'hakem';
  roles[seats[(hIdx + 1) % 3]] = 'vazir';
  roles[seats[(hIdx + 2) % 3]] = 'kargar';
  return roles;
}

export function get3PJarimehQuotas(hakem: PlayerSeat): Record<PlayerSeat, number> {
  const roles = get3PJarimehRoles(hakem);
  const quotas = createSeatRecord<number>(0);
  for (const s of getSeatsForCount(3)) {
    quotas[s] = JARIMEH_ROLE_QUOTAS[roles[s]];
  }
  return quotas;
}

export function buildJarimehTransferQueue(
  seatTricks: Record<PlayerSeat, number>,
  hakem: PlayerSeat
): JarimehTransferTask[] {
  const seats = getSeatsForCount(3);
  const hIdx = Math.max(0, seats.indexOf(hakem));
  const roleOrder: PlayerSeat[] = [
    seats[hIdx % 3],
    seats[(hIdx + 1) % 3],
    seats[(hIdx + 2) % 3],
  ];
  const quotas = get3PJarimehQuotas(hakem);

  const payers: Array<{ seat: PlayerSeat; remaining: number }> = [];
  const receivers: Array<{ seat: PlayerSeat; remaining: number }> = [];

  for (const s of roleOrder) {
    const diff = (seatTricks[s] || 0) - quotas[s];
    if (diff > 0) {
      payers.push({ seat: s, remaining: diff });
    } else if (diff < 0) {
      receivers.push({ seat: s, remaining: -diff });
    }
  }

  const queue: JarimehTransferTask[] = [];
  let pIdx = 0;
  let rIdx = 0;
  while (pIdx < payers.length && rIdx < receivers.length) {
    queue.push({
      fromSeat: payers[pIdx].seat,
      toSeat: receivers[rIdx].seat,
    });
    payers[pIdx].remaining -= 1;
    receivers[rIdx].remaining -= 1;
    if (payers[pIdx].remaining <= 0) pIdx += 1;
    if (receivers[rIdx].remaining <= 0) rIdx += 1;
  }
  return queue;
}

export function getLegalJarimehReturnCards(
  hand: Card[],
  offeredSuit: CardSuit,
  hokm: Suit | null
): Card[] {
  if (hand.length === 0) return [];
  const sameSuit = hand.filter((c) => c.suit === offeredSuit);
  if (sameSuit.length > 0) {
    const best = [...sameSuit].sort(
      (a, b) => getRankValue(b.rank) - getRankValue(a.rank)
    )[0];
    return [best];
  }
  const pool = hokm ? hand.filter((c) => c.suit !== hokm) : hand;
  const candidates = pool.length > 0 ? pool : hand;
  const bestFallback = [...candidates].sort(
    (a, b) => getRankValue(b.rank) - getRankValue(a.rank)
  )[0];
  return [bestFallback];
}

export function chooseBotJarimehGiveCard(hand: Card[], hokm: Suit): Card {
  const nonTrumps = hand.filter((c) => c.suit !== hokm);
  const pool = nonTrumps.length > 0 ? nonTrumps : hand;

  const bySuit: Partial<Record<Suit, Card[]>> = {};
  for (const c of pool) {
    if (c.suit === 'joker') continue;
    if (!bySuit[c.suit]) bySuit[c.suit] = [];
    bySuit[c.suit]!.push(c);
  }

  const scored = pool.map((c) => {
    const val = getRankValue(c.rank);
    const suitCards = c.suit !== 'joker' ? bySuit[c.suit] || [] : [];
    const hasA = suitCards.some((x) => x.rank === 'A');
    const hasKorQ = suitCards.some((x) => x.rank === 'K' || x.rank === 'Q');
    let score = val;
    if (c.suit === hokm) score += 45;
    if (c.rank === 'A') score += 36;
    else if (c.rank === 'K') score += 26;
    else if (c.rank === 'Q') score += 16;
    if (c.suit !== hokm && !hasA && hasKorQ && val <= 9 && suitCards.length >= 2) {
      score -= 8;
    }
    return { card: c, score };
  });

  scored.sort((a, b) => a.score - b.score);
  return scored[0].card;
}

export function getJarimehMatchWinner(
  seatPenalties: Record<PlayerSeat, number>,
  lastHandTricks?: Record<PlayerSeat, number>
): PlayerSeat {
  const seats = getSeatsForCount(3);
  return [...seats].sort((a, b) => {
    const pDiff = (seatPenalties[a] ?? 0) - (seatPenalties[b] ?? 0);
    if (pDiff !== 0) return pDiff;
    const tDiff = (lastHandTricks?.[b] ?? 0) - (lastHandTricks?.[a] ?? 0);
    if (tDiff !== 0) return tDiff;
    if (a === 'bottom') return -1;
    if (b === 'bottom') return 1;
    return 0;
  })[0];
}

export function getSeatsForCount(playerCount: PlayerCount): PlayerSeat[] {
  switch (playerCount) {
    case 2:
      return ['bottom', 'top'];
    case 3:
      return ['bottom', 'right', 'left'];
    case 6:
      return ['bottom', 'bottomRight', 'topRight', 'top', 'topLeft', 'bottomLeft'];
    case 4:
    default:
      return ['bottom', 'right', 'top', 'left'];
  }
}

export function getRankValue(rank: CardRank): number {
  switch (rank) {
    case 'JOKER':
      return 15;
    case 'A':
      return 14;
    case 'K':
      return 13;
    case 'Q':
      return 12;
    case 'J':
      return 11;
    default:
      return parseInt(rank, 10);
  }
}

export function getTeamForSeat(
  seat: PlayerSeat,
  playerCount: PlayerCount = 4
): TeamId {
  if (playerCount === 6) {
    return seat === 'bottom' || seat === 'topRight' || seat === 'topLeft'
      ? 'us'
      : 'them';
  }
  return seat === 'bottom' || seat === 'top' ? 'us' : 'them';
}

export function getTeammatesForSeat(
  seat: PlayerSeat,
  playerCount: PlayerCount = 4
): PlayerSeat[] {
  if (playerCount === 4) {
    return [getPartnerSeat(seat)];
  }
  if (playerCount === 6) {
    const team = getTeamForSeat(seat, 6);
    return SEAT_ORDER_6P.filter(
      (s) => s !== seat && getTeamForSeat(s, 6) === team
    );
  }
  return [];
}

export function isSameTeam(
  seatA: PlayerSeat,
  seatB: PlayerSeat,
  playerCount: PlayerCount = 4
): boolean {
  if (playerCount === 4 || playerCount === 6) {
    return getTeamForSeat(seatA, playerCount) === getTeamForSeat(seatB, playerCount);
  }
  return seatA === seatB;
}

export function getPartnerSeat(seat: PlayerSeat): PlayerSeat {
  switch (seat) {
    case 'bottom':
      return 'top';
    case 'top':
      return 'bottom';
    case 'right':
      return 'left';
    case 'left':
      return 'right';
    case 'bottomRight':
      return 'top';
    case 'topRight':
      return 'bottom';
    case 'topLeft':
      return 'bottom';
    case 'bottomLeft':
      return 'top';
  }
}

export function getNextSeat(seat: PlayerSeat): PlayerSeat {
  const idx = SEAT_ORDER.indexOf(seat);
  if (idx === -1) return SEAT_ORDER[0];
  return SEAT_ORDER[(idx + 1) % SEAT_ORDER.length];
}

export function getNextSeatForCount(
  seat: PlayerSeat,
  playerCount: PlayerCount
): PlayerSeat {
  const active = getSeatsForCount(playerCount);
  const idx = active.indexOf(seat);
  if (idx === -1) return active[0];
  return active[(idx + 1) % active.length];
}

export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({
        id: `${rank}_${suit}`,
        suit,
        rank,
      });
    }
  }
  return deck;
}

export function createDeckForCount(playerCount: PlayerCount): Card[] {
  const deck = createDeck();
  if (playerCount === 3) {
    return deck.filter((c) => c.id !== '2_clubs');
  }
  if (playerCount === 6) {
    return [
      ...deck,
      { id: 'joker_red', suit: 'joker', rank: 'JOKER', jokerColor: 'red' },
      { id: 'joker_black', suit: 'joker', rank: 'JOKER', jokerColor: 'black' },
    ];
  }
  return deck;
}

export function shuffleDeck(deck: Card[], rng: () => number = Math.random): Card[] {
  const copy = [...deck];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export function sortHand(hand: Card[]): Card[] {
  const suitPriority: Record<string, number> = {
    clubs: 0,
    spades: 1,
    diamonds: 2,
    hearts: 3,
    joker: 4,
  };
  return [...hand].sort((a, b) => {
    if (a.suit !== b.suit) {
      return (suitPriority[a.suit] ?? 9) - (suitPriority[b.suit] ?? 9);
    }
    if (a.suit === 'joker' && b.suit === 'joker') {
      if (isRedJoker(a) && isBlackJoker(b)) return 1;
      if (isBlackJoker(a) && isRedJoker(b)) return -1;
      return 0;
    }
    return getRankValue(b.rank) - getRankValue(a.rank);
  });
}

export interface HakemDealStep {
  seat: PlayerSeat;
  card: Card;
}

export function generateHakemDealSequence(deck: Card[]): {
  steps: HakemDealStep[];
  hakemSeat: PlayerSeat;
} {
  return generateHakemDealSequenceForCount(deck, 4);
}

export function generateHakemDealSequenceForCount(
  deck: Card[],
  playerCount: PlayerCount
): {
  steps: HakemDealStep[];
  hakemSeat: PlayerSeat;
} {
  const seats = getSeatsForCount(playerCount);
  const steps: HakemDealStep[] = [];
  let seatIndex = 0;

  for (let i = 0; i < deck.length; i++) {
    const seat = seats[seatIndex % seats.length];
    const card = deck[i];
    steps.push({ seat, card });
    if (card.rank === 'A') {
      return { steps, hakemSeat: seat };
    }
    seatIndex++;
  }

  return { steps, hakemSeat: seats[0] };
}

export function dealHandBatches(
  deck: Card[],
  hakemSeat: PlayerSeat
): {
  firstFive: Record<PlayerSeat, Card[]>;
  nextFour: Record<PlayerSeat, Card[]>;
  lastFour: Record<PlayerSeat, Card[]>;
  fullHands: Record<PlayerSeat, Card[]>;
} {
  const order: PlayerSeat[] = [];
  let cursor = hakemSeat;
  for (let i = 0; i < 4; i++) {
    order.push(cursor);
    cursor = getNextSeat(cursor);
  }

  const firstFive = createSeatRecord<Card[]>(() => []);
  const nextFour = createSeatRecord<Card[]>(() => []);
  const lastFour = createSeatRecord<Card[]>(() => []);

  let idx = 0;
  for (const seat of order) {
    firstFive[seat] = deck.slice(idx, idx + 5);
    idx += 5;
  }
  for (const seat of order) {
    nextFour[seat] = deck.slice(idx, idx + 4);
    idx += 4;
  }
  for (const seat of order) {
    lastFour[seat] = deck.slice(idx, idx + 4);
    idx += 4;
  }

  const fullHands = createSeatRecord<Card[]>(() => []);
  for (const seat of SEAT_ORDER) {
    fullHands[seat] = sortHand([
      ...firstFive[seat],
      ...nextFour[seat],
      ...lastFour[seat],
    ]);
  }

  return { firstFive, nextFour, lastFour, fullHands };
}

export function deal3PlayerBatches(
  deck: Card[],
  hakemSeat: PlayerSeat
): {
  firstFive: Record<PlayerSeat, Card[]>;
  wave2: Record<PlayerSeat, Card[]>;
  wave3: Record<PlayerSeat, Card[]>;
  wave4: Record<PlayerSeat, Card[]>;
  fullHands: Record<PlayerSeat, Card[]>;
} {
  const seats = getSeatsForCount(3);
  const startIdx = Math.max(0, seats.indexOf(hakemSeat));
  const order: PlayerSeat[] = [
    seats[startIdx % 3],
    seats[(startIdx + 1) % 3],
    seats[(startIdx + 2) % 3],
  ];

  const firstFive = createSeatRecord<Card[]>(() => []);
  const wave2 = createSeatRecord<Card[]>(() => []);
  const wave3 = createSeatRecord<Card[]>(() => []);
  const wave4 = createSeatRecord<Card[]>(() => []);

  let idx = 0;
  for (const s of order) {
    firstFive[s] = deck.slice(idx, idx + 5);
    idx += 5;
  }
  for (const s of order) {
    wave2[s] = deck.slice(idx, idx + 4);
    idx += 4;
  }
  for (const s of order) {
    wave3[s] = deck.slice(idx, idx + 4);
    idx += 4;
  }
  for (const s of order) {
    wave4[s] = deck.slice(idx, idx + 4);
    idx += 4;
  }

  const fullHands = createSeatRecord<Card[]>(() => []);
  for (const s of seats) {
    fullHands[s] = sortHand([...firstFive[s], ...wave2[s], ...wave3[s], ...wave4[s]]);
  }

  return { firstFive, wave2, wave3, wave4, fullHands };
}

export function deal6PlayerBatches(
  deck: Card[],
  hakemSeat: PlayerSeat
): {
  firstFive: Record<PlayerSeat, Card[]>;
  lastFour: Record<PlayerSeat, Card[]>;
  fullHands: Record<PlayerSeat, Card[]>;
} {
  const seats = getSeatsForCount(6);
  const startIdx = Math.max(0, seats.indexOf(hakemSeat));
  const order: PlayerSeat[] = [];
  for (let i = 0; i < 6; i++) {
    order.push(seats[(startIdx + i) % 6]);
  }

  const firstFive = createSeatRecord<Card[]>(() => []);
  const lastFour = createSeatRecord<Card[]>(() => []);

  let idx = 0;
  for (const s of order) {
    firstFive[s] = deck.slice(idx, idx + 5);
    idx += 5;
  }
  for (const s of order) {
    lastFour[s] = deck.slice(idx, idx + 4);
    idx += 4;
  }

  const fullHands = createSeatRecord<Card[]>(() => []);
  for (const s of seats) {
    fullHands[s] = sortHand([...firstFive[s], ...lastFour[s]]);
  }

  return { firstFive, lastFour, fullHands };
}

export function deal2PlayerInitial5(
  deck: Card[],
  hakemSeat: PlayerSeat
): {
  firstFive: Record<PlayerSeat, Card[]>;
  drawDeck: Card[];
} {
  const otherSeat: PlayerSeat = hakemSeat === 'bottom' ? 'top' : 'bottom';
  const firstFive = createSeatRecord<Card[]>(() => []);
  firstFive[hakemSeat] = deck.slice(0, 5);
  firstFive[otherSeat] = deck.slice(5, 10);
  const drawDeck = deck.slice(10);
  return { firstFive, drawDeck };
}

export function hasRedJokerBeenPlayed(
  playedCards: Card[],
  trick: TrickCard[] = []
): boolean {
  return playedCards.some(isRedJoker) || trick.some((tc) => isRedJoker(tc.card));
}

export interface BlackJokerViolationResult {
  violated: boolean;
  reason: 'joker_black_lead' | 'joker_black_foul' | 'joker_black_early' | null;
  points: number;
}

/**
 * Checks whether playing `card` triggers the 6-player Black Joker Kot rule:
 * 1) Leading Black Joker as the 1st card of a trick -> Kot (2 points)
 * 2) Playing Black Joker while holding the led suit -> Kot (2 points)
 * 3) Playing Black Joker BEFORE Red Joker has been played in the hand -> Kot (2 points),
 *    even when genuinely void in the led suit!
 * Only after Red Joker has appeared in the hand (either in an earlier trick or earlier in this trick)
 * and the player is genuinely void in the led suit can Black Joker be played cleanly.
 */
export function checkBlackJokerKotViolation(
  card: Card,
  hand: Card[],
  trick: TrickCard[],
  playerCount: PlayerCount = 4,
  playedCards: Card[] = []
): BlackJokerViolationResult {
  if (playerCount !== 6 || !isBlackJoker(card)) {
    return { violated: false, reason: null, points: 0 };
  }
  if (trick.length === 0) {
    return { violated: true, reason: 'joker_black_lead', points: 2 };
  }
  const ledSuit = getTrickLedSuit(trick);
  if (ledSuit !== null) {
    const hasLedSuit = hand.some((c) => c.suit === ledSuit);
    if (hasLedSuit) {
      return { violated: true, reason: 'joker_black_foul', points: 2 };
    }
  }
  if (!hasRedJokerBeenPlayed(playedCards, trick)) {
    return { violated: true, reason: 'joker_black_early', points: 2 };
  }
  return { violated: false, reason: null, points: 0 };
}

export function wouldBlackJokerTriggerKot(
  card: Card,
  hand: Card[],
  trick: TrickCard[],
  playerCount: PlayerCount = 4,
  playedCards: Card[] = []
): boolean {
  return checkBlackJokerKotViolation(card, hand, trick, playerCount, playedCards).violated;
}

export function getStrictLegalCards(
  hand: Card[],
  ledSuit: Suit | null,
  playerCount: PlayerCount = 4,
  trickLength: number = 0,
  playedCards: Card[] = [],
  currentTrick: TrickCard[] = []
): Card[] {
  if (playerCount !== 6) {
    return getLegalCards(hand, ledSuit);
  }
  const redPlayed = hasRedJokerBeenPlayed(playedCards, currentTrick);
  if (trickLength === 0) {
    const nonBlack = hand.filter((c) => !isBlackJoker(c));
    return nonBlack.length > 0 ? nonBlack : hand;
  }
  if (ledSuit) {
    const matching = hand.filter((c) => c.suit === ledSuit);
    if (matching.length > 0) {
      return matching;
    }
  }
  // Void in led suit (or Red Joker was led): Black Joker is still forbidden while Red Joker hasn't been played yet
  if (!redPlayed) {
    const nonBlack = hand.filter((c) => !isBlackJoker(c));
    return nonBlack.length > 0 ? nonBlack : hand;
  }
  return hand;
}

export function getLegalCards(hand: Card[], ledSuit: Suit | null): Card[] {
  if (!ledSuit) {
    return hand;
  }
  const matching = hand.filter((c) => c.suit === ledSuit);
  return matching.length > 0 ? matching : hand;
}

export function getInteractiveLegalCards(
  hand: Card[],
  ledSuit: Suit | null,
  playerCount: PlayerCount = 4,
  trickLength: number = 0,
  playedCards: Card[] = [],
  currentTrick: TrickCard[] = []
): Card[] {
  if (playerCount !== 6) {
    return getLegalCards(hand, ledSuit);
  }
  const strict = getStrictLegalCards(
    hand,
    ledSuit,
    6,
    trickLength,
    playedCards,
    currentTrick
  );
  const blackJoker = hand.find((c) => isBlackJoker(c));
  if (blackJoker && !strict.some((c) => c.id === blackJoker.id)) {
    return [...strict, blackJoker];
  }
  return strict;
}

export function isCardPlayable(
  card: Card,
  hand: Card[],
  ledSuit: Suit | null,
  playerCount: PlayerCount = 4,
  trickLength: number = 0,
  playedCards: Card[] = [],
  currentTrick: TrickCard[] = []
): boolean {
  const legal = getInteractiveLegalCards(
    hand,
    ledSuit,
    playerCount,
    trickLength,
    playedCards,
    currentTrick
  );
  return legal.some((c) => c.id === card.id);
}

export function getTrickWinner(
  trick: TrickCard[],
  hokm: Suit | null
): TrickCard | null {
  if (trick.length === 0) return null;
  const ledSuit = getTrickLedSuit(trick);

  let winner = trick[0];
  for (let i = 1; i < trick.length; i++) {
    const challenger = trick[i];
    const wRed = isRedJoker(winner.card);
    const wBlack = isBlackJoker(winner.card);
    const cRed = isRedJoker(challenger.card);
    const cBlack = isBlackJoker(challenger.card);

    if (wRed) {
      // Special rule: Red Joker takes the trick UNLESS a subsequent player plays Black Joker
      if (cBlack) {
        winner = challenger;
      }
      continue;
    }

    if (wBlack) {
      // Black Joker is Power #2: beats Hokm & led suit, beaten only if Red Joker comes after it
      if (cRed) {
        winner = challenger;
      }
      continue;
    }

    if (cRed || cBlack) {
      winner = challenger;
      continue;
    }

    const winnerIsTrump = hokm !== null && winner.card.suit === hokm;
    const challengerIsTrump = hokm !== null && challenger.card.suit === hokm;

    if (challengerIsTrump && !winnerIsTrump) {
      winner = challenger;
    } else if (challengerIsTrump && winnerIsTrump) {
      if (getRankValue(challenger.card.rank) > getRankValue(winner.card.rank)) {
        winner = challenger;
      }
    } else if (!winnerIsTrump && ledSuit !== null && challenger.card.suit === ledSuit) {
      if (getRankValue(challenger.card.rank) > getRankValue(winner.card.rank)) {
        winner = challenger;
      }
    }
  }

  return winner;
}

export function chooseBotHokm(fiveCards: Card[]): Suit {
  let bestSuit: Suit = 'spades';
  let bestScore = -1;

  const hasRed = fiveCards.some(isRedJoker);
  const hasBlack = fiveCards.some(isBlackJoker);

  const sideControlScore = (candidate: Suit) => {
    let bonus = 0;
    for (const other of SUITS) {
      if (other === candidate) continue;
      const cards = fiveCards.filter((c) => c.suit === other);
      const hasA = cards.some((c) => c.rank === 'A');
      const hasK = cards.some((c) => c.rank === 'K');
      if (hasA) bonus += 10;
      if (hasK && (hasA || cards.length >= 2)) bonus += 5;
      if (cards.length === 0) bonus += 8;
      else if (cards.length === 1 && !hasA) bonus += 4;
    }
    return bonus;
  };

  for (const suit of SUITS) {
    const suitCards = fiveCards.filter((c) => c.suit === suit);
    if (suitCards.length === 0) continue;

    let score = suitCards.length * 24 + sideControlScore(suit);
    if (hasRed) score += 4;
    if (hasBlack && suitCards.length >= 2) score += 3;
    const ranks = new Set(suitCards.map((c) => c.rank));

    if (ranks.has('A') && ranks.has('K')) score += 6;
    if (ranks.has('K') && ranks.has('Q')) score += 4;
    if (ranks.has('Q') && ranks.has('J')) score += 3;
    if (suitCards.length <= 2 && !ranks.has('A') && !ranks.has('K')) {
      score -= 4;
    }

    for (const c of suitCards) {
      const val = getRankValue(c.rank);
      score += val;
      if (c.rank === 'A') score += 14;
      if (c.rank === 'K') score += ranks.has('A') ? 11 : 7;
      if (c.rank === 'Q') score += ranks.has('K') || ranks.has('A') ? 7 : 2;
      if (c.rank === 'J') score += suitCards.length >= 3 || ranks.has('Q') ? 5 : 1;
      if (c.rank === '10') score += ranks.has('J') || ranks.has('Q') ? 3 : 0;
    }

    if (score > bestScore) {
      bestScore = score;
      bestSuit = suit;
    }
  }

  return bestSuit;
}

/**
 * 2-Player AI: chooses 2 or 3 weak cards from the initial 5 to discard,
 * keeping strong trumps, Aces, protected Kings, and preferring clean voids.
 */
export function chooseBot2PDiscard(fiveCards: Card[], hokm: Suit): Card[] {
  if (fiveCards.length <= 2) return [];
  const suitCounts: Record<string, number> = {};
  const suitRanks: Record<string, Set<string>> = {};
  for (const c of fiveCards) {
    suitCounts[c.suit] = (suitCounts[c.suit] || 0) + 1;
    if (!suitRanks[c.suit]) suitRanks[c.suit] = new Set();
    suitRanks[c.suit].add(c.rank);
  }

  const scored = [...fiveCards].map((c) => {
    let keepScore = getRankValue(c.rank);
    const len = suitCounts[c.suit] || 1;
    const ranks = suitRanks[c.suit];
    if (c.suit === hokm) keepScore += 30;
    if (c.rank === 'A') keepScore += 22;
    else if (c.rank === 'K') keepScore += len >= 2 || ranks.has('A') || ranks.has('Q') ? 15 : 9;
    else if (c.rank === 'Q') keepScore += ranks.has('K') || ranks.has('J') || len >= 2 ? 8 : 3;
    else if (c.rank === 'J' && (ranks.has('Q') || ranks.has('K'))) keepScore += 4;
    if (c.suit !== hokm && len === 1 && getRankValue(c.rank) <= 9) {
      keepScore -= 5;
    }
    return { card: c, keepScore };
  });

  scored.sort((a, b) => a.keepScore - b.keepScore);
  const thirdBest = scored[2];
  const discardCount = thirdBest && thirdBest.keepScore >= 21 ? 2 : 3;
  return scored.slice(0, discardCount).map((s) => s.card);
}

/**
 * 2-Player AI: decides whether to keep a drawn card or discard it and take the next unseen card.
 */
export function chooseBot2PDrawKeep(
  hand: Card[],
  drawnCard: Card,
  hokm: Suit,
  canDiscard: boolean
): boolean {
  if (!canDiscard) return true;
  if (drawnCard.suit === hokm) return true;
  if (drawnCard.rank === 'A') return true;
  const sameSuitCards = hand.filter((c) => c.suit === drawnCard.suit);
  const sameSuitCount = sameSuitCards.length;
  const hasAce = sameSuitCards.some((c) => c.rank === 'A');
  const hasKing = sameSuitCards.some((c) => c.rank === 'K');
  const hasQueen = sameSuitCards.some((c) => c.rank === 'Q');
  const hasJack = sameSuitCards.some((c) => c.rank === 'J');
  const hasTen = sameSuitCards.some((c) => c.rank === '10');

  if (drawnCard.rank === 'K') {
    return true;
  }
  if (drawnCard.rank === 'Q' && (hasAce || hasKing || hasJack || sameSuitCount >= 2)) {
    return true;
  }
  if (
    drawnCard.rank === 'J' &&
    ((hasAce && hasKing) || (hasKing && hasQueen) || (hasQueen && hasTen))
  ) {
    return true;
  }
  if (drawnCard.rank === '10' && hasAce && hasQueen) {
    return true;
  }
  const val = getRankValue(drawnCard.rank);
  if (val >= 11 && hand.length >= 11) {
    return true;
  }
  return false;
}

export function detectTrickVoids(
  trick: TrickCard[]
): Array<{ seat: PlayerSeat; suit: Suit }> {
  if (trick.length <= 1) return [];
  const ledSuit = getTrickLedSuit(trick);
  if (!ledSuit) return [];
  const voids: Array<{ seat: PlayerSeat; suit: Suit }> = [];
  for (let i = 1; i < trick.length; i++) {
    if (trick[i].card.suit !== ledSuit) {
      voids.push({ seat: trick[i].seat, suit: ledSuit });
    }
  }
  return voids;
}

function getUnplayedValuesInSuit(
  suit: Suit,
  playedCards: Card[],
  myHand: Card[]
): Set<number> {
  const seen = new Set<number>();
  for (const c of playedCards) if (c.suit === suit) seen.add(getRankValue(c.rank));
  for (const c of myHand) if (c.suit === suit) seen.add(getRankValue(c.rank));
  const unplayed = new Set<number>();
  for (let v = 2; v <= 14; v++) {
    if (!seen.has(v)) unplayed.add(v);
  }
  return unplayed;
}

function getHighestUnplayedInSuit(
  suit: Suit,
  playedCards: Card[],
  playerCount: PlayerCount = 4
): number {
  const playedRanks = new Set(
    playedCards.filter((c) => c.suit === suit).map((c) => getRankValue(c.rank))
  );
  const minRank = playerCount === 3 && suit === 'clubs' ? 3 : 2;
  for (let val = 14; val >= minRank; val--) {
    if (!playedRanks.has(val)) return val;
  }
  return 0;
}

function countRemainingInSuit(
  suit: Suit,
  myHand: Card[],
  playedCards: Card[],
  currentTrick: TrickCard[],
  playerCount: PlayerCount = 4
): number {
  const seen = new Set<string>();
  for (const c of myHand) if (c.suit === suit) seen.add(c.id);
  for (const c of playedCards) if (c.suit === suit) seen.add(c.id);
  for (const tc of currentTrick) if (tc.card.suit === suit) seen.add(tc.card.id);
  const totalInSuit = playerCount === 3 && suit === 'clubs' ? 12 : 13;
  return Math.max(0, totalInSuit - seen.size);
}

function pickLowestOfTouchingSequence(
  targetCard: Card,
  allSuitCards: Card[],
  playedCards: Card[]
): Card {
  if (targetCard.suit === 'joker') return targetCard;
  const targetVal = getRankValue(targetCard.rank);
  const playedSet = new Set(
    playedCards
      .filter((c) => c.suit === targetCard.suit)
      .map((c) => getRankValue(c.rank))
  );
  const myByVal = new Map<number, Card>();
  for (const c of allSuitCards) {
    if (c.suit === targetCard.suit) {
      myByVal.set(getRankValue(c.rank), c);
    }
  }

  let lowest = targetCard;
  for (let v = targetVal - 1; v >= 2; v--) {
    if (myByVal.has(v)) {
      lowest = myByVal.get(v)!;
    } else if (playedSet.has(v)) {
      continue;
    } else {
      break;
    }
  }
  return lowest;
}

export function chooseBotCard(
  hand: Card[],
  currentTrick: TrickCard[],
  hokm: Suit,
  seat: PlayerSeat,
  playedCards: Card[],
  voidSuits?: Partial<Record<PlayerSeat, Suit[]>>,
  playerCount: PlayerCount = 4,
  tricksBySeat?: Partial<Record<PlayerSeat, number>>,
  threePlayerMode: ThreePlayerMode = 'normal',
  hakemSeat?: PlayerSeat
): Card {
  const ledSuit = getTrickLedSuit(currentTrick);
  const legal = getStrictLegalCards(
    hand,
    ledSuit,
    playerCount,
    currentTrick.length,
    playedCards,
    currentTrick
  );
  if (legal.length === 1) return legal[0];

  const sortAsc = (cards: Card[]) =>
    [...cards].sort((a, b) => getRankValue(a.rank) - getRankValue(b.rank));

  const isTeamMode = playerCount === 4 || playerCount === 6;
  const activeSeats = getSeatsForCount(playerCount);
  const teammates = getTeammatesForSeat(seat, playerCount);
  const opponents: PlayerSeat[] = activeSeats.filter(
    (s) => s !== seat && !teammates.includes(s)
  );

  // Check Joker states for 6P
  const isSixP = playerCount === 6;
  const redJokerSeen =
    playedCards.some(isRedJoker) || currentTrick.some((tc) => isRedJoker(tc.card));
  const blackJokerSeen =
    playedCards.some(isBlackJoker) || currentTrick.some((tc) => isBlackJoker(tc.card));
  const myRedJoker = legal.find(isRedJoker);
  const myBlackJoker = legal.find(isBlackJoker);
  const holdingBlackInHand = hand.some(isBlackJoker);

  // Team trick counts & match-point urgency
  const isJarimeh3P = playerCount === 3 && threePlayerMode === 'jarimeh';
  const myQuota =
    isJarimeh3P && hakemSeat ? get3PJarimehQuotas(hakemSeat)[seat] : 7;
  const myNeededTricks = Math.max(0, myQuota - (tricksBySeat?.[seat] ?? 0));

  const ourTeamTricks = isTeamMode
    ? activeSeats
        .filter((s) => isSameTeam(s, seat, playerCount))
        .reduce((sum, s) => sum + (tricksBySeat?.[s] ?? 0), 0)
    : tricksBySeat?.[seat] ?? 0;
  const oppTeamTricks = isTeamMode
    ? activeSeats
        .filter((s) => !isSameTeam(s, seat, playerCount))
        .reduce((sum, s) => sum + (tricksBySeat?.[s] ?? 0), 0)
    : Math.max(0, ...opponents.map((opp) => tricksBySeat?.[opp] ?? 0));

  const oppMatchThreshold = isSixP ? 4 : 5;
  const avoidKotEmergency = isTeamMode
    ? ourTeamTricks === 0 && oppTeamTricks >= (isSixP ? 3 : 4)
    : !isJarimeh3P && (tricksBySeat?.[seat] ?? 0) === 0 && oppTeamTricks >= 4;
  const jarimehHakemNearWin =
    isJarimeh3P &&
    Boolean(hakemSeat) &&
    hakemSeat !== seat &&
    (tricksBySeat?.[hakemSeat!] ?? 0) >= 6;
  const opponentAtMatchPoint = isJarimeh3P
    ? (myNeededTricks > 0 && hand.length <= myNeededTricks + 2) || jarimehHakemNearWin
    : oppTeamTricks >= oppMatchThreshold || avoidKotEmergency;

  const isSeatVoidIn = (target: PlayerSeat, suit: Suit): boolean =>
    Boolean(voidSuits?.[target]?.includes(suit));

  const opponentMightRuff = (suit: Suit): boolean => {
    if (suit === hokm) return false;
    const remainingTrumps = countRemainingInSuit(
      hokm,
      hand,
      playedCards,
      currentTrick,
      playerCount
    );
    const unseenRedThreat = isSixP && !redJokerSeen && !myRedJoker;
    if (remainingTrumps === 0 && !unseenRedThreat) return false;
    const remainingInSuit = countRemainingInSuit(
      suit,
      hand,
      playedCards,
      currentTrick,
      playerCount
    );
    if (remainingInSuit === 0) return true;
    return opponents.some(
      (opp) =>
        isSeatVoidIn(opp, suit) && (!isSeatVoidIn(opp, hokm) || unseenRedThreat)
    );
  };

  // ==================== LEADING A NEW TRICK ====================
  if (currentTrick.length === 0) {
    // In 6P, strict legal already excluded Black Joker unless it's our sole card
    const nonTrumps = legal.filter((c) => c.suit !== hokm && c.suit !== 'joker');
    const trumps = legal.filter((c) => c.suit === hokm);
    const remainingTrumpsOut = countRemainingInSuit(
      hokm,
      hand,
      playedCards,
      currentTrick,
      playerCount
    );
    const oppsAllVoidInTrump = opponents.every((opp) => isSeatVoidIn(opp, hokm));

    // Endgame trap avoidance in 6P: if holding Black Joker + 1 losing card (hand.length === 2),
    // try NOT to win Trick 8 (avoid leading our strong card if it forces us to lead Black Joker on Trick 9!)
    if (isSixP && holdingBlackInHand && hand.length === 2 && nonTrumps.length === 1) {
      return nonTrumps[0];
    }

    // 1. Pull trumps when holding depth/masters and opponents still have trumps (or side masters face void ruffs)
    const hasRiskySideMaster = nonTrumps.some(
      (c) =>
        c.suit !== 'joker' &&
        getRankValue(c.rank) >= getHighestUnplayedInSuit(c.suit, playedCards, playerCount) &&
        opponentMightRuff(c.suit)
    );
    const masterSideCount = nonTrumps.filter(
      (c) => c.suit !== 'joker' && getRankValue(c.rank) >= getHighestUnplayedInSuit(c.suit, playedCards, playerCount)
    ).length;
    const readyEndgameSweep =
      remainingTrumpsOut > 0 &&
      trumps.some((c) => getRankValue(c.rank) >= getHighestUnplayedInSuit(hokm, playedCards, playerCount)) &&
      trumps.length + masterSideCount >= hand.length - 1;
    const minTrumpToPull = !isTeamMode
      ? 2
      : isSixP
      ? 2
      : opponentAtMatchPoint || hasRiskySideMaster || readyEndgameSweep
      ? 2
      : 3;
    if (
      !oppsAllVoidInTrump &&
      trumps.length >= minTrumpToPull &&
      remainingTrumpsOut >= 1
    ) {
      const topTrump = getHighestUnplayedInSuit(hokm, playedCards, playerCount);
      const masterTrump = trumps.find((c) => getRankValue(c.rank) >= topTrump);
      if (
        masterTrump &&
        (trumps.length >= (isSixP ? 3 : 4) ||
          remainingTrumpsOut <= 4 ||
          hasRiskySideMaster ||
          readyEndgameSweep ||
          opponentAtMatchPoint ||
          !isTeamMode)
      ) {
        return pickLowestOfTouchingSequence(masterTrump, trumps, playedCards);
      }
      if (trumps.length >= (isSixP ? 4 : 5)) return sortAsc(trumps)[0];
    }

    // 2. If holding Red Joker and Black Joker is already seen (or in our own hand!) -> Red Joker is unbeatable!
    if (isSixP && myRedJoker && (blackJokerSeen || holdingBlackInHand || ourTeamTricks >= 4)) {
      if (nonTrumps.length === 0 || blackJokerSeen || holdingBlackInHand) {
        return myRedJoker;
      }
    }

    // 3. Cash guaranteed master cards in side suits (prioritize safe masters; hold off risky masters when safer leads exist)
    const sideMasters = nonTrumps.filter((c) => {
      if (c.suit === 'joker') return false;
      const topRemaining = getHighestUnplayedInSuit(c.suit, playedCards, playerCount);
      if (getRankValue(c.rank) < topRemaining) return false;
      if (
        !opponentAtMatchPoint &&
        c.rank === 'A' &&
        nonTrumps.some((o) => o.suit === c.suit && o.rank === 'Q') &&
        !nonTrumps.some((o) => o.suit === c.suit && o.rank === 'K') &&
        getUnplayedValuesInSuit(c.suit, playedCards, hand).has(13) &&
        nonTrumps.some((o) => o.suit !== c.suit)
      ) {
        return false;
      }
      return true;
    });
    if (sideMasters.length > 0) {
      const playedInSuit = (s: Suit) => playedCards.filter((c) => c.suit === s).length;
      const safeMasters = sideMasters.filter(
        (c) => c.suit !== 'joker' && !opponentMightRuff(c.suit)
      );
      if (safeMasters.length > 0) {
        const chosen = [...safeMasters].sort(
          (a, b) =>
            playedInSuit(a.suit as Suit) - playedInSuit(b.suit as Suit)
        )[0];
        return pickLowestOfTouchingSequence(chosen, nonTrumps, playedCards);
      }
      if (
        opponentAtMatchPoint ||
        remainingTrumpsOut === 0 ||
        nonTrumps.length === sideMasters.length
      ) {
        const chosen = [...sideMasters].sort(
          (a, b) =>
            playedInSuit(a.suit as Suit) - playedInSuit(b.suit as Suit)
        )[0];
        return pickLowestOfTouchingSequence(chosen, nonTrumps, playedCards);
      }
    }

    // 4. In 4P/6P team mode, lead a suit where a teammate is known void to let them ruff (or drop Red Joker!)
    if (
      teammates.length > 0 &&
      (remainingTrumpsOut > 0 || (isSixP && !redJokerSeen)) &&
      teammates.some((tm) => !isSeatVoidIn(tm, hokm)) &&
      nonTrumps.length > 0
    ) {
      const partnerRuffLeads = nonTrumps.filter(
        (c) =>
          c.suit !== 'joker' &&
          teammates.some(
            (tm) => isSeatVoidIn(tm, c.suit as Suit) && !isSeatVoidIn(tm, hokm)
          )
      );
      if (partnerRuffLeads.length > 0) {
        return sortAsc(partnerRuffLeads)[0];
      }
    }

    // 4b. Honor sequence promotion lead (K-Q-J / K-Q-10 / Q-J-10) in a safe suit to force higher honors & establish masters
    for (const s of SUITS) {
      if (s === hokm || opponentMightRuff(s)) continue;
      const sCards = nonTrumps.filter((c) => c.suit === s);
      const ranksSet = new Set(sCards.map((c) => c.rank));
      const topUnplayed = getHighestUnplayedInSuit(s, playedCards, playerCount);
      if (
        topUnplayed === 14 &&
        ranksSet.has('K') &&
        ranksSet.has('Q') &&
        (ranksSet.has('J') || ranksSet.has('10'))
      ) {
        const king = sCards.find((c) => c.rank === 'K')!;
        return pickLowestOfTouchingSequence(king, sCards, playedCards);
      }
      if (
        topUnplayed >= 13 &&
        ranksSet.has('Q') &&
        ranksSet.has('J') &&
        ranksSet.has('10')
      ) {
        const queen = sCards.find((c) => c.rank === 'Q')!;
        return pickLowestOfTouchingSequence(queen, sCards, playedCards);
      }
    }

    // 5. Lead singleton/short weak suit to create ruffing or Red-Joker voids
    if ((trumps.length >= 2 || Boolean(myRedJoker)) && nonTrumps.length > 0) {
      const bySuit: Partial<Record<Suit, Card[]>> = {};
      for (const c of nonTrumps) {
        if (c.suit === 'joker') continue;
        if (!bySuit[c.suit]) bySuit[c.suit] = [];
        bySuit[c.suit]!.push(c);
      }
      const weakSingletons = Object.values(bySuit).filter(
        (list) => list && list.length === 1 && getRankValue(list[0].rank) <= 10
      );
      if (weakSingletons.length > 0 && weakSingletons[0]) {
        return weakSingletons[0][0];
      }
    }

    // 6. Lead lowest from longest safe non-trump suit, protecting A-Q tenaces & unguarded K/Q
    if (nonTrumps.length > 0) {
      const suitCounts: Record<string, number> = {};
      const suitRanks: Record<string, Set<number>> = {};
      for (const c of nonTrumps) {
        suitCounts[c.suit] = (suitCounts[c.suit] || 0) + 1;
        if (!suitRanks[c.suit]) suitRanks[c.suit] = new Set<number>();
        suitRanks[c.suit].add(getRankValue(c.rank));
      }
      const candidates = [...nonTrumps].sort((a, b) => {
        const aSuit = a.suit as Suit;
        const bSuit = b.suit as Suit;
        const aRuffRisk = opponentMightRuff(aSuit) ? 1 : 0;
        const bRuffRisk = opponentMightRuff(bSuit) ? 1 : 0;
        if (aRuffRisk !== bRuffRisk) return aRuffRisk - bRuffRisk;

        const aIsAQ =
          suitRanks[a.suit]?.has(14) &&
          suitRanks[a.suit]?.has(12) &&
          !suitRanks[a.suit]?.has(13) &&
          getUnplayedValuesInSuit(aSuit, playedCards, hand).has(13)
            ? 1
            : 0;
        const bIsAQ =
          suitRanks[b.suit]?.has(14) &&
          suitRanks[b.suit]?.has(12) &&
          !suitRanks[b.suit]?.has(13) &&
          getUnplayedValuesInSuit(bSuit, playedCards, hand).has(13)
            ? 1
            : 0;
        if (aIsAQ !== bIsAQ) return aIsAQ - bIsAQ;

        const aHonorRisk =
          (getRankValue(a.rank) === 13 || getRankValue(a.rank) === 12) &&
          (suitCounts[a.suit] || 0) <= 2
            ? 1
            : 0;
        const bHonorRisk =
          (getRankValue(b.rank) === 13 || getRankValue(b.rank) === 12) &&
          (suitCounts[b.suit] || 0) <= 2
            ? 1
            : 0;
        if (aHonorRisk !== bHonorRisk) return aHonorRisk - bHonorRisk;

        const lenDiff = (suitCounts[b.suit] || 0) - (suitCounts[a.suit] || 0);
        if (lenDiff !== 0) return lenDiff;
        return getRankValue(a.rank) - getRankValue(b.rank);
      });
      return candidates[0];
    }

    if (trumps.length > 0) {
      const topTrump = getHighestUnplayedInSuit(hokm, playedCards, playerCount);
      const masterTrump = trumps.find((c) => getRankValue(c.rank) >= topTrump);
      return masterTrump
        ? pickLowestOfTouchingSequence(masterTrump, trumps, playedCards)
        : sortAsc(trumps)[0];
    }

    if (myRedJoker) return myRedJoker;
    return legal[0];
  }

  // ==================== FOLLOWING IN AN ACTIVE TRICK ====================
  const currentWinner = getTrickWinner(currentTrick, hokm)!;
  const teammateWinning =
    isTeamMode &&
    currentWinner.seat !== seat &&
    isSameTeam(currentWinner.seat, seat, playerCount);
  const isSecondSeat = currentTrick.length === 1;
  const isThirdSeat = currentTrick.length === 2;
  const isLastToPlay = currentTrick.length === playerCount - 1;
  const winnerVal = getRankValue(currentWinner.card.rank);
  const trickIsTrumped = currentWinner.card.suit === hokm;
  const winnerIsRedJoker = isRedJoker(currentWinner.card);
  const winnerIsBlackJoker = isBlackJoker(currentWinner.card);

  // Special case: ledSuit === null (someone led Red Joker in 6P!)
  if (ledSuit === null) {
    if (!teammateWinning && myBlackJoker) {
      // Defeat enemy's Red Joker with Black Joker immediately!
      return myBlackJoker;
    }
    const standardPool = sortAsc(legal.filter((c) => c.suit !== 'joker'));
    const weakNonTrumps = standardPool.filter((c) => c.suit !== hokm);
    if (weakNonTrumps.length > 0) return weakNonTrumps[0];
    if (standardPool.length > 0) return standardPool[0];
    return legal[0];
  }

  const topRemainingInLed = getHighestUnplayedInSuit(ledSuit, playedCards, playerCount);
  const unplayedInLed = getUnplayedValuesInSuit(ledSuit, playedCards, hand);
  const hasLedSuit = legal.some((c) => c.suit === ledSuit);

  // Case 1: Holding Led Suit -> MUST follow led suit
  if (hasLedSuit) {
    const sortedAsc = sortAsc(legal.filter((c) => c.suit === ledSuit));
    if (winnerIsRedJoker || winnerIsBlackJoker) {
      return sortedAsc[0];
    }
    if (teammateWinning) {
      if (
        isLastToPlay ||
        trickIsTrumped ||
        winnerVal >= topRemainingInLed ||
        winnerVal >= 12
      ) {
        return sortedAsc[0];
      }
      // 3rd-seat smart finesse over partner's low lead: holding A-Q with K out -> play Q; holding K-J with A out -> play J
      if (isThirdSeat && winnerVal <= 9) {
        const hasA = sortedAsc.find((c) => c.rank === 'A');
        const hasQ = sortedAsc.find((c) => c.rank === 'Q');
        if (hasA && hasQ && unplayedInLed.has(13)) {
          return hasQ;
        }
        const hasK = sortedAsc.find((c) => c.rank === 'K');
        const hasJ = sortedAsc.find((c) => c.rank === 'J');
        if (hasK && hasJ && unplayedInLed.has(14)) {
          return hasJ;
        }
      }
      const highestMine = sortedAsc[sortedAsc.length - 1];
      if (winnerVal < 10 && getRankValue(highestMine.rank) >= topRemainingInLed) {
        return pickLowestOfTouchingSequence(highestMine, sortedAsc, playedCards);
      }
      return sortedAsc[0];
    }

    if (trickIsTrumped && ledSuit !== hokm) {
      return sortedAsc[0];
    }

    const winningCandidates = sortedAsc.filter(
      (c) => getRankValue(c.rank) > winnerVal
    );
    if (winningCandidates.length > 0) {
      if (isLastToPlay) {
        return pickLowestOfTouchingSequence(winningCandidates[0], sortedAsc, playedCards);
      }
      if (isSecondSeat) {
        const bestWinner = winningCandidates[winningCandidates.length - 1];
        const bestVal = getRankValue(bestWinner.rank);
        if (bestVal >= topRemainingInLed) {
          return pickLowestOfTouchingSequence(bestWinner, sortedAsc, playedCards);
        }
        // Split touching K-Q (or Q-J) honors in 2nd seat to force Ace while retaining K
        const hasTouchingKQ =
          sortedAsc.some((c) => c.rank === 'K') &&
          sortedAsc.some((c) => c.rank === 'Q') &&
          winnerVal < 12;
        if (hasTouchingKQ) {
          return pickLowestOfTouchingSequence(
            sortedAsc.find((c) => c.rank === 'K')!,
            sortedAsc,
            playedCards
          );
        }
        if (
          !opponentAtMatchPoint &&
          (bestVal === 13 || bestVal === 12) &&
          unplayedInLed.has(14) &&
          sortedAsc.length >= 2 &&
          getRankValue(sortedAsc[0].rank) < 11
        ) {
          return sortedAsc[0];
        }
        return pickLowestOfTouchingSequence(winningCandidates[0], sortedAsc, playedCards);
      }
      if (isThirdSeat || currentTrick.length < playerCount - 1) {
        const hasA = winningCandidates.find((c) => c.rank === 'A');
        const hasQ = winningCandidates.find((c) => c.rank === 'Q');
        if (hasA && hasQ && unplayedInLed.has(13) && winnerVal <= 11) {
          return hasQ;
        }
        const masterWinner = winningCandidates.find(
          (c) => getRankValue(c.rank) >= topRemainingInLed
        );
        if (masterWinner) {
          return pickLowestOfTouchingSequence(masterWinner, sortedAsc, playedCards);
        }
        return pickLowestOfTouchingSequence(
          winningCandidates[winningCandidates.length - 1],
          sortedAsc,
          playedCards
        );
      }
      return winningCandidates[0];
    }
    return sortedAsc[0];
  }

  // Case 2: Void in ledSuit — Red Joker is optional; only spend it when teammate isn't safely winning or when needed to take a threatened/trumped trick
  const trumps = sortAsc(legal.filter((c) => c.suit === hokm));
  const nonTrumps = sortAsc(legal.filter((c) => c.suit !== hokm && c.suit !== 'joker'));

  if (isSixP && myRedJoker && !teammateWinning) {
    const canRuffCheapWithTrump = trumps.length > 0 && !trickIsTrumped && !winnerIsBlackJoker;
    const shouldPlayRed =
      winnerIsBlackJoker ||
      (trickIsTrumped && trumps.every((t) => getRankValue(t.rank) <= winnerVal)) ||
      trumps.length === 0 ||
      opponentAtMatchPoint ||
      blackJokerSeen ||
      hand.length <= 3 ||
      (!canRuffCheapWithTrump && winnerVal >= 11);
    if (shouldPlayRed) {
      return myRedJoker;
    }
  }

  // Black Joker Ambush & Tactical Play in 6P
  if (isSixP && myBlackJoker) {
    // A) Opponent played Red Joker -> Black Joker DEFEATS Red Joker! Always ambush!
    if (!teammateWinning && winnerIsRedJoker) {
      return myBlackJoker;
    }

    // B) Endgame trap prevention: if only 2 cards left (Black Joker + 1 card),
    // play Black Joker now UNLESS teammate is guaranteed to win Trick 8 AND our other card will NOT overtake them
    if (hand.length === 2) {
      const otherCard = hand.find((c) => c.id !== myBlackJoker.id);
      const otherWouldBeatWinner = Boolean(
        otherCard &&
          !winnerIsRedJoker &&
          otherCard.suit === hokm &&
          (!trickIsTrumped || getRankValue(otherCard.rank) > winnerVal)
      );
      const safePartnerSweep =
        teammateWinning &&
        !otherWouldBeatWinner &&
        (isLastToPlay ||
          winnerIsRedJoker ||
          (trickIsTrumped && winnerVal >= topRemainingInLed) ||
          winnerVal >= 14);
      if (!safePartnerSweep) {
        return myBlackJoker;
      }
    }

    // C) Opponent is winning -> take the trick with Black Joker if high threat OR late hand (<= 5 cards) to avoid stranding it
    const playedSeats = new Set(currentTrick.map((tc) => tc.seat));
    const unplayedVoidOppWithPossibleRed =
      !redJokerSeen &&
      opponents.some((opp) => !playedSeats.has(opp) && isSeatVoidIn(opp, ledSuit));

    if (!teammateWinning) {
      const highThreat =
        trickIsTrumped ||
        winnerVal >= 11 ||
        trumps.length === 0 ||
        opponentAtMatchPoint ||
        hand.length <= 5;
      if (highThreat && (!unplayedVoidOppWithPossibleRed || isLastToPlay || redJokerSeen || hand.length <= 3)) {
        return myBlackJoker;
      }
    }
  }

  const pickSmartDiscard = (pool: Card[]): Card => {
    const counts: Record<string, number> = {};
    for (const c of pool) counts[c.suit] = (counts[c.suit] || 0) + 1;
    const myTrumpsCount = hand.filter((c) => c.suit === hokm).length;

    return [...pool].sort((a, b) => {
      const aVal = getRankValue(a.rank);
      const bVal = getRankValue(b.rank);
      const aTop =
        a.suit !== 'joker'
          ? getHighestUnplayedInSuit(a.suit, playedCards, playerCount)
          : 15;
      const bTop =
        b.suit !== 'joker'
          ? getHighestUnplayedInSuit(b.suit, playedCards, playerCount)
          : 15;
      const aMasterPenalty = aVal >= aTop ? 55 : 0;
      const bMasterPenalty = bVal >= bTop ? 55 : 0;
      const aGuardPenalty =
        (aVal === 13 || aVal === 12) && (counts[a.suit] || 0) <= 3
          ? aVal === 13
            ? 28
            : 22
          : aVal === 11 && (counts[a.suit] || 0) <= 3 && aTop > 11
            ? 10
            : 0;
      const bGuardPenalty =
        (bVal === 13 || bVal === 12) && (counts[b.suit] || 0) <= 3
          ? bVal === 13
            ? 28
            : 22
          : bVal === 11 && (counts[b.suit] || 0) <= 3 && bTop > 11
            ? 10
            : 0;
      const aVoidBonus =
        myTrumpsCount >= 1 && aVal <= 9 && (counts[a.suit] || 0) <= 2 ? -7 : 0;
      const bVoidBonus =
        myTrumpsCount >= 1 && bVal <= 9 && (counts[b.suit] || 0) <= 2 ? -7 : 0;
      const scoreA =
        aVal + aMasterPenalty + aGuardPenalty + aVoidBonus + (counts[a.suit] || 0) * 1.4;
      const scoreB =
        bVal + bMasterPenalty + bGuardPenalty + bVoidBonus + (counts[b.suit] || 0) * 1.4;
      return scoreA - scoreB;
    })[0];
  };

  if (teammateWinning) {
    const unplayedHighLedThreat = Array.from(unplayedInLed).some((v) => v > winnerVal);
    const partnerHoldSafe =
      isLastToPlay ||
      winnerIsRedJoker ||
      winnerIsBlackJoker ||
      trickIsTrumped ||
      winnerVal >= topRemainingInLed ||
      winnerVal >= 13 ||
      !unplayedHighLedThreat;
    if (partnerHoldSafe || trumps.length === 0) {
      if (nonTrumps.length > 0) {
        return pickSmartDiscard(nonTrumps);
      }
      if (trumps.length > 0) return trumps[0];
      return legal[0];
    }
    return trumps[0];
  }

  // Opponent winning -> ruff if possible (unless trick already dominated by Red/Black Joker)
  if (!winnerIsRedJoker && !winnerIsBlackJoker && trumps.length > 0) {
    const playedSeats = new Set(currentTrick.map((tc) => tc.seat));
    const unplayedVoidOppCanRuff =
      !isLastToPlay &&
      countRemainingInSuit(hokm, hand, playedCards, currentTrick, playerCount) > 0 &&
      opponents.some(
        (opp) =>
          !playedSeats.has(opp) &&
          isSeatVoidIn(opp, ledSuit) &&
          !isSeatVoidIn(opp, hokm)
      );

    if (!trickIsTrumped) {
      if (unplayedVoidOppCanRuff && trumps.length >= 2) {
        const midOrHigh = trumps.find((c) => getRankValue(c.rank) >= 8);
        if (midOrHigh) {
          return pickLowestOfTouchingSequence(midOrHigh, trumps, playedCards);
        }
      }
      return trumps[0];
    }
    const overTrumps = trumps.filter((c) => getRankValue(c.rank) > winnerVal);
    if (overTrumps.length > 0) {
      return pickLowestOfTouchingSequence(overTrumps[0], trumps, playedCards);
    }
  }

  // 6P late-game or Kot-emergency Red Joker counter when enemy trumped too high for us to over-ruff
  if (
    isSixP &&
    myRedJoker &&
    !teammateWinning &&
    (avoidKotEmergency || opponentAtMatchPoint || (trickIsTrumped && (winnerVal >= 10 || hand.length <= 5)))
  ) {
    return myRedJoker;
  }

  if (nonTrumps.length > 0) {
    return pickSmartDiscard(nonTrumps);
  }
  if (trumps.length > 0) return trumps[0];
  if (myRedJoker) return myRedJoker;
  if (myBlackJoker) return myBlackJoker;
  return legal[0];
}

export function applyBlackJokerKotResult(
  offenderSeat: PlayerSeat,
  hakem: PlayerSeat,
  seatTricks: Record<PlayerSeat, number>,
  reason: 'joker_black_lead' | 'joker_black_foul' | 'joker_black_early'
): HandResult {
  const offenderTeam = getTeamForSeat(offenderSeat, 6);
  const winnerTeam: TeamId = offenderTeam === 'us' ? 'them' : 'us';
  const hakemTeam = getTeamForSeat(hakem, 6);
  const usTricks =
    (seatTricks.bottom || 0) + (seatTricks.topRight || 0) + (seatTricks.topLeft || 0);
  const themTricks =
    (seatTricks.bottomRight || 0) + (seatTricks.top || 0) + (seatTricks.bottomLeft || 0);

  return {
    winnerTeam,
    usTricks,
    themTricks,
    seatTricks: { ...seatTricks },
    pointsAwarded: 2,
    isKot: true,
    isHakemKot: false,
    kotReason: reason,
    kotOffenderSeat: offenderSeat,
    nextHakem: winnerTeam === hakemTeam ? hakem : getNextSeatForCount(hakem, 6),
  };
}

export function evaluateHandEnd(
  usTricks: number,
  themTricks: number,
  hakem: PlayerSeat,
  playerCount: PlayerCount = 4
): HandResult | null {
  const targetTricks = playerCount === 6 ? TRICKS_TO_WIN_HAND_6P : TRICKS_TO_WIN_HAND;
  if (usTricks < targetTricks && themTricks < targetTricks) {
    return null;
  }

  const winnerTeam: TeamId = usTricks >= targetTricks ? 'us' : 'them';
  const loserTricks = winnerTeam === 'us' ? themTricks : usTricks;
  const hakemTeam = getTeamForSeat(hakem, playerCount);

  const isKot = loserTricks === 0;
  const isHakemKot = isKot && winnerTeam !== hakemTeam;
  const pointsAwarded = isHakemKot ? 3 : isKot ? 2 : 1;

  const nextHakem =
    winnerTeam === hakemTeam ? hakem : getNextSeatForCount(hakem, playerCount);

  return {
    winnerTeam,
    usTricks,
    themTricks,
    pointsAwarded,
    isKot,
    isHakemKot,
    nextHakem,
  };
}

export function evaluateHandEndForCount(
  seatTricks: Record<PlayerSeat, number>,
  hakem: PlayerSeat,
  playerCount: PlayerCount,
  threePlayerMode: ThreePlayerMode = 'normal',
  currentSeatPenalties?: Record<PlayerSeat, number>
): HandResult | null {
  if (playerCount === 4) {
    const usTricks = (seatTricks.bottom || 0) + (seatTricks.top || 0);
    const themTricks = (seatTricks.right || 0) + (seatTricks.left || 0);
    const base = evaluateHandEnd(usTricks, themTricks, hakem, 4);
    if (!base) return null;
    return {
      ...base,
      seatTricks: { ...seatTricks },
    };
  }

  if (playerCount === 6) {
    const usTricks =
      (seatTricks.bottom || 0) + (seatTricks.topRight || 0) + (seatTricks.topLeft || 0);
    const themTricks =
      (seatTricks.bottomRight || 0) + (seatTricks.top || 0) + (seatTricks.bottomLeft || 0);
    const base = evaluateHandEnd(usTricks, themTricks, hakem, 6);
    if (!base) return null;
    return {
      ...base,
      seatTricks: { ...seatTricks },
    };
  }

  const seats = getSeatsForCount(playerCount);
  const totalPlayed = seats.reduce((sum, s) => sum + (seatTricks[s] || 0), 0);
  const maxTricksPerHand = playerCount === 3 ? 17 : 13;

  // 3-Player Jarimeh Mode (9-5-3)
  if (playerCount === 3 && threePlayerMode === 'jarimeh') {
    if (totalPlayed < maxTricksPerHand) {
      return null;
    }

    const roles = get3PJarimehRoles(hakem);
    const quotas = get3PJarimehQuotas(hakem);
    const pendingTransfers = buildJarimehTransferQueue(seatTricks, hakem);

    const seatPenalties = createSeatRecord<number>(0);
    const seatPenaltyTotals = createSeatRecord<number>(0);
    for (const s of ALL_SEATS) {
      seatPenaltyTotals[s] = currentSeatPenalties?.[s] ?? 0;
    }

    let anyKot = false;
    let hakemKot = false;

    for (const s of seats) {
      const won = seatTricks[s] || 0;
      const quota = quotas[s];
      const existing = seatPenaltyTotals[s] || 0;

      if (won < quota) {
        const deficit = quota - won;
        if (won === 0) {
          anyKot = true;
          if (s === hakem) hakemKot = true;
        }
        seatPenalties[s] = deficit;
        seatPenaltyTotals[s] = existing + deficit;
      } else if (won > quota) {
        const surplus = won - quota;
        seatPenalties[s] = -surplus;
      } else {
        seatPenalties[s] = 0;
      }
    }

    const winnerSeat = [...seats].sort((a, b) => {
      const marginDiff =
        (seatTricks[b] || 0) - quotas[b] - ((seatTricks[a] || 0) - quotas[a]);
      if (marginDiff !== 0) return marginDiff;
      const penDiff = seatPenaltyTotals[a] - seatPenaltyTotals[b];
      if (penDiff !== 0) return penDiff;
      if (a === hakem) return -1;
      if (b === hakem) return 1;
      return 0;
    })[0];

    const nextHakem = getNextSeatForCount(hakem, 3);

    return {
      winnerSeat,
      winnerTeam: (seatPenalties.bottom || 0) <= 0 ? 'us' : 'them',
      usTricks: seatTricks.bottom || 0,
      themTricks: seats
        .filter((s) => s !== 'bottom')
        .reduce((max, s) => Math.max(max, seatTricks[s] || 0), 0),
      seatTricks: { ...seatTricks },
      pointsAwarded: Math.max(0, seatPenalties[winnerSeat] || 0),
      isKot: anyKot,
      isHakemKot: hakemKot,
      nextHakem,
      threePlayerMode: 'jarimeh',
      seatRoles: roles,
      seatQuotas: quotas,
      seatPenalties,
      seatPenaltyTotals,
      pendingTransfers,
    };
  }

  let winnerSeat: PlayerSeat | null = null;
  for (const s of seats) {
    if ((seatTricks[s] || 0) >= TRICKS_TO_WIN_HAND) {
      winnerSeat = s;
      break;
    }
  }

  if (!winnerSeat && totalPlayed >= maxTricksPerHand) {
    winnerSeat = [...seats].sort((a, b) => {
      const diff = (seatTricks[b] || 0) - (seatTricks[a] || 0);
      if (diff !== 0) return diff;
      if (a === hakem) return -1;
      if (b === hakem) return 1;
      return 0;
    })[0];
  }

  if (!winnerSeat) return null;

  const otherSeats = seats.filter((s) => s !== winnerSeat);
  const allOthersZero = otherSeats.every((s) => (seatTricks[s] || 0) === 0);
  const isHakemZero = winnerSeat !== hakem && (seatTricks[hakem] || 0) === 0;

  let isKot = false;
  let isHakemKot = false;
  let pointsAwarded = 1;

  if (playerCount === 2) {
    isKot = allOthersZero;
    isHakemKot = allOthersZero && winnerSeat !== hakem;
    pointsAwarded = isHakemKot ? 3 : isKot ? 2 : 1;
  } else {
    if (isHakemZero) {
      isKot = true;
      isHakemKot = true;
      pointsAwarded = 3;
    } else if (allOthersZero) {
      isKot = true;
      pointsAwarded = 2;
    }
  }

  const nextHakem =
    winnerSeat === hakem ? hakem : getNextSeatForCount(hakem, playerCount);

  return {
    winnerSeat,
    winnerTeam: winnerSeat === 'bottom' ? 'us' : 'them',
    usTricks: seatTricks.bottom || 0,
    themTricks: otherSeats.reduce((max, s) => Math.max(max, seatTricks[s] || 0), 0),
    seatTricks: { ...seatTricks },
    pointsAwarded,
    isKot,
    isHakemKot,
    nextHakem,
  };
}
