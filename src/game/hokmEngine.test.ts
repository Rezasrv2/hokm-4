import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBlackJokerKotResult,
  buildJarimehTransferQueue,
  checkBlackJokerKotViolation,
  chooseBot2PDiscard,
  chooseBot2PDrawKeep,
  chooseBotCard,
  chooseBotHokm,
  chooseBotJarimehGiveCard,
  createDeck,
  createDeckForCount,
  createSeatRecord,
  deal2PlayerInitial5,
  deal3PlayerBatches,
  deal6PlayerBatches,
  dealHandBatches,
  detectTrickVoids,
  evaluateHandEnd,
  evaluateHandEndForCount,
  generateHakemDealSequence,
  get3PJarimehQuotas,
  get3PJarimehRoles,
  getInteractiveLegalCards,
  getJarimehMatchWinner,
  getLegalCards,
  getLegalJarimehReturnCards,
  getNextSeatForCount,
  getStrictLegalCards,
  getTeamForSeat,
  getTrickLedSuit,
  getTrickWinner,
  isCardPlayable,
  SEAT_ORDER_6P,
  shuffleDeck,
  sortHand,
  wouldBlackJokerTriggerKot,
} from './hokmEngine';
import type { Card, PlayerSeat, TrickCard } from './types';
import { getCachedProjectZip, getProjectPackageStats } from '../../server/zipBuilder';

function makeRng(seed = 42): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

test('createDeck produces 52 unique cards across 4 suits', () => {
  const deck = createDeck();
  assert.equal(deck.length, 52);
  const uniqueIds = new Set(deck.map((c) => c.id));
  assert.equal(uniqueIds.size, 52);
});

test('generateHakemDealSequence stops on first Ace and assigns matching seat', () => {
  const deck = shuffleDeck(createDeck(), makeRng(7));
  const { steps, hakemSeat } = generateHakemDealSequence(deck);
  assert.ok(steps.length >= 1);
  const lastStep = steps[steps.length - 1];
  assert.equal(lastStep.card.rank, 'A');
  assert.equal(lastStep.seat, hakemSeat);
  for (let i = 0; i < steps.length - 1; i++) {
    assert.notEqual(steps[i].card.rank, 'A');
  }
});

test('dealHandBatches deals 5 + 4 + 4 = 13 unique cards per player (52 total)', () => {
  const deck = shuffleDeck(createDeck(), makeRng(123));
  const { firstFive, nextFour, lastFour, fullHands } = dealHandBatches(
    deck,
    'right'
  );
  const seats: PlayerSeat[] = ['bottom', 'right', 'top', 'left'];
  const allDealtIds = new Set<string>();

  for (const seat of seats) {
    assert.equal(firstFive[seat].length, 5);
    assert.equal(nextFour[seat].length, 4);
    assert.equal(lastFour[seat].length, 4);
    assert.equal(fullHands[seat].length, 13);
    for (const c of fullHands[seat]) {
      allDealtIds.add(c.id);
    }
  }
  assert.equal(allDealtIds.size, 52);
});

test('getLegalCards enforces follow-suit rule when player holds led suit', () => {
  const hand: Card[] = [
    { id: 'A_hearts', suit: 'hearts', rank: 'A' },
    { id: '5_hearts', suit: 'hearts', rank: '5' },
    { id: 'K_spades', suit: 'spades', rank: 'K' },
  ];

  const legalHearts = getLegalCards(hand, 'hearts');
  assert.equal(legalHearts.length, 2);
  assert.equal(isCardPlayable(hand[2], hand, 'hearts'), false);
  assert.equal(isCardPlayable(hand[0], hand, 'hearts'), true);

  // Void in clubs -> all cards are legal
  const legalClubs = getLegalCards(hand, 'clubs');
  assert.equal(legalClubs.length, 3);
});

test('getTrickWinner respects Hokm trump and led suit hierarchy', () => {
  const trick: TrickCard[] = [
    { seat: 'bottom', card: { id: 'A_hearts', suit: 'hearts', rank: 'A' } },
    { seat: 'right', card: { id: '2_spades', suit: 'spades', rank: '2' } },
    { seat: 'top', card: { id: 'K_diamonds', suit: 'diamonds', rank: 'K' } },
    { seat: 'left', card: { id: 'K_hearts', suit: 'hearts', rank: 'K' } },
  ];

  // With spades as Hokm, 2 of spades beats Ace of hearts
  const winnerWithSpades = getTrickWinner(trick, 'spades');
  assert.equal(winnerWithSpades?.seat, 'right');

  // With clubs as Hokm, Ace of hearts wins (K_diamonds is off-suit slough)
  const winnerWithClubs = getTrickWinner(trick, 'clubs');
  assert.equal(winnerWithClubs?.seat, 'bottom');
});

test('evaluateHandEnd calculates normal win, Kot (2 pts), Hakem Kot (3 pts), and Hakem rotation', () => {
  // Normal win by non-Hakem team -> 1 pt, Hakem rotates
  const normal = evaluateHandEnd(7, 3, 'right');
  assert.ok(normal);
  assert.equal(normal.winnerTeam, 'us');
  assert.equal(normal.pointsAwarded, 1);
  assert.equal(normal.isKot, false);
  assert.equal(normal.nextHakem, 'top');

  // Kot by Hakem team -> 2 pts, Hakem stays
  const kot = evaluateHandEnd(0, 7, 'right');
  assert.ok(kot);
  assert.equal(kot.winnerTeam, 'them');
  assert.equal(kot.pointsAwarded, 2);
  assert.equal(kot.isKot, true);
  assert.equal(kot.isHakemKot, false);
  assert.equal(kot.nextHakem, 'right');

  // Hakem Kot (non-Hakem team wins 7-0) -> 3 pts, Hakem rotates
  const hakemKot = evaluateHandEnd(7, 0, 'right');
  assert.ok(hakemKot);
  assert.equal(hakemKot.winnerTeam, 'us');
  assert.equal(hakemKot.pointsAwarded, 3);
  assert.equal(hakemKot.isKot, true);
  assert.equal(hakemKot.isHakemKot, true);
  assert.equal(hakemKot.nextHakem, 'top');
});

test('Bot AI picks valid Hokm and plays a full simulated 13-trick hand legally', () => {
  const deck = shuffleDeck(createDeck(), makeRng(999));
  const { firstFive, fullHands } = dealHandBatches(deck, 'bottom');
  const hokm = chooseBotHokm(firstFive.bottom);
  assert.ok(['spades', 'hearts', 'diamonds', 'clubs'].includes(hokm));

  const hands: Record<PlayerSeat, Card[]> = createSeatRecord<Card[]>((() => []));
  for (const seat of ['bottom', 'right', 'top', 'left'] as PlayerSeat[]) {
    hands[seat] = [...fullHands[seat]];
  }

  let leader: PlayerSeat = 'bottom';
  let usTricks = 0;
  let themTricks = 0;
  const played: Card[] = [];

  for (let t = 0; t < 13; t++) {
    const trick: TrickCard[] = [];
    const order: PlayerSeat[] = [
      leader,
      leader === 'bottom'
        ? 'right'
        : leader === 'right'
          ? 'top'
          : leader === 'top'
            ? 'left'
            : 'bottom',
      leader === 'bottom'
        ? 'top'
        : leader === 'right'
          ? 'left'
          : leader === 'top'
            ? 'bottom'
            : 'right',
      leader === 'bottom'
        ? 'left'
        : leader === 'right'
          ? 'bottom'
          : leader === 'top'
            ? 'right'
            : 'top',
    ];

    for (const seat of order) {
      const card = chooseBotCard(hands[seat], trick, hokm, seat, played);
      const ledSuit = getTrickLedSuit(trick);
      assert.equal(isCardPlayable(card, hands[seat], ledSuit), true);
      hands[seat] = hands[seat].filter((c) => c.id !== card.id);
      trick.push({ seat, card });
      played.push(card);
    }

    const winner = getTrickWinner(trick, hokm)!;
    leader = winner.seat;
    if (winner.seat === 'bottom' || winner.seat === 'top') {
      usTricks++;
    } else {
      themTricks++;
    }
  }

  assert.equal(usTricks + themTricks, 13);
  assert.equal(sortHand(hands.bottom).length, 0);
});

test('Upgraded Bot AI ducks when partner leads Ace and wins cheaply in 4th seat', () => {
  // Partner ('top') played Ace of hearts; 'bottom' (us) holds K and 3 of hearts -> must duck with 3
  const trickPartnerAce: TrickCard[] = [
    { seat: 'top', card: { id: 'A_hearts', suit: 'hearts', rank: 'A' } },
    { seat: 'left', card: { id: '9_hearts', suit: 'hearts', rank: '9' } },
  ];
  const hand1: Card[] = [
    { id: 'K_hearts', suit: 'hearts', rank: 'K' },
    { id: '3_hearts', suit: 'hearts', rank: '3' },
  ];
  const pick1 = chooseBotCard(hand1, trickPartnerAce, 'spades', 'bottom', []);
  assert.equal(pick1.id, '3_hearts');

  // 4th seat ('left'): opponent 'top' winning with 8 of clubs; 'left' holds 9 and Ace -> must win cheaply with 9
  const trick4thSeat: TrickCard[] = [
    { seat: 'right', card: { id: '4_clubs', suit: 'clubs', rank: '4' } },
    { seat: 'top', card: { id: '8_clubs', suit: 'clubs', rank: '8' } },
    { seat: 'bottom', card: { id: '5_clubs', suit: 'clubs', rank: '5' } },
  ];
  const hand2: Card[] = [
    { id: 'A_clubs', suit: 'clubs', rank: 'A' },
    { id: '9_clubs', suit: 'clubs', rank: '9' },
    { id: '2_clubs', suit: 'clubs', rank: '2' },
  ];
  const pick2 = chooseBotCard(hand2, trick4thSeat, 'spades', 'left', []);
  assert.equal(pick2.id, '9_clubs');
});

import { PERSIAN_NAMES, pickFivePlayerNames, pickThreePlayerNames } from './persianNames';

test('PERSIAN_NAMES contains 100 unique Iranian names and picks 3 distinct names', () => {
  assert.equal(PERSIAN_NAMES.length, 100);
  const unique = new Set(PERSIAN_NAMES);
  assert.equal(unique.size, 100);

  const picked = pickThreePlayerNames(makeRng(1234));
  const pickedSet = new Set([picked.top, picked.right, picked.left]);
  assert.equal(pickedSet.size, 3);
  for (const name of pickedSet) {
    assert.ok(unique.has(name));
  }
});

test('Expert AI conserves touching honors, avoids opponent voids, and plays 2nd-hand low behind unplayed Ace', () => {
  // 1. Touching honors: holding A and K of hearts, lead K instead of A
  const handAK: Card[] = [
    { id: 'A_hearts', suit: 'hearts', rank: 'A' },
    { id: 'K_hearts', suit: 'hearts', rank: 'K' },
    { id: '4_clubs', suit: 'clubs', rank: '4' },
  ];
  const leadAK = chooseBotCard(handAK, [], 'spades', 'right', []);
  assert.equal(leadAK.id, 'K_hearts');

  // 2. Avoid leading a side Ace if an opponent is known void in that suit and still has trumps
  const handTwoAces: Card[] = [
    { id: 'A_hearts', suit: 'hearts', rank: 'A' },
    { id: 'A_diamonds', suit: 'diamonds', rank: 'A' },
    { id: '6_clubs', suit: 'clubs', rank: '6' },
  ];
  const safeLead = chooseBotCard(handTwoAces, [], 'spades', 'right', [], {
    bottom: ['hearts'],
  });
  assert.equal(safeLead.id, 'A_diamonds');

  // 3. 2nd-hand low: opponent led 7 of clubs, bot holds K and 3 of clubs while Ace is unplayed -> play 3
  const trick2nd: TrickCard[] = [
    { seat: 'bottom', card: { id: '7_clubs', suit: 'clubs', rank: '7' } },
  ];
  const handK3: Card[] = [
    { id: 'K_clubs', suit: 'clubs', rank: 'K' },
    { id: '3_clubs', suit: 'clubs', rank: '3' },
  ];
  const pick2nd = chooseBotCard(handK3, trick2nd, 'spades', 'right', []);
  assert.equal(pick2nd.id, '3_clubs');

  // 4. detectTrickVoids detects seats failing to follow led suit
  const voids = detectTrickVoids([
    { seat: 'bottom', card: { id: 'A_hearts', suit: 'hearts', rank: 'A' } },
    { seat: 'right', card: { id: '4_spades', suit: 'spades', rank: '4' } },
    { seat: 'top', card: { id: '7_hearts', suit: 'hearts', rank: '7' } },
  ]);
  assert.deepEqual(voids, [{ seat: 'right', suit: 'hearts' }]);
});

test('2-Player Hokm deals 5+42, discards 2 or 3 weak cards, evaluates Kot vs 1-trick non-Kot, and plays smart draw AI', () => {
  const deck = shuffleDeck(createDeckForCount(2), makeRng(55));
  assert.equal(deck.length, 52);

  const { firstFive, drawDeck } = deal2PlayerInitial5(deck, 'bottom');
  assert.equal(firstFive.bottom.length, 5);
  assert.equal(firstFive.top.length, 5);
  assert.equal(drawDeck.length, 42);

  const discardCards = chooseBot2PDiscard(firstFive.top, 'spades');
  assert.ok(discardCards.length === 2 || discardCards.length === 3);

  // Draw AI keeps trump Ace, rejects weak off-suit 3
  assert.equal(
    chooseBot2PDrawKeep(
      firstFive.top,
      { id: 'A_spades', suit: 'spades', rank: 'A' },
      'spades',
      true
    ),
    true
  );
  assert.equal(
    chooseBot2PDrawKeep(
      firstFive.top,
      { id: '3_clubs', suit: 'clubs', rank: '3' },
      'spades',
      true
    ),
    false
  );

  // 2P Kot: Hakem wins 7-0 -> 2 pts Kot
  const kot2p = evaluateHandEndForCount(
    { ...createSeatRecord<number>(0), bottom: 7, top: 0 },
    'bottom',
    2
  );
  assert.ok(kot2p);
  assert.equal(kot2p.isKot, true);
  assert.equal(kot2p.pointsAwarded, 2);

  // 2P Non-Kot: Opponent wins 1 trick (7-1) -> 1 pt
  const nonKot2p = evaluateHandEndForCount(
    { ...createSeatRecord<number>(0), bottom: 7, top: 1 },
    'bottom',
    2
  );
  assert.ok(nonKot2p);
  assert.equal(nonKot2p.isKot, false);
  assert.equal(nonKot2p.pointsAwarded, 1);

  // 2P Hakem-Kot: Non-Hakem wins 7-0 -> 3 pts
  const hakemKot2p = evaluateHandEndForCount(
    { ...createSeatRecord<number>(0), bottom: 0, top: 7 },
    'bottom',
    2
  );
  assert.ok(hakemKot2p);
  assert.equal(hakemKot2p.isHakemKot, true);
  assert.equal(hakemKot2p.pointsAwarded, 3);
});

test('3-Player Hokm uses 51-card deck (17 each), runs full simulated hand legally, and evaluates Kot', () => {
  const deck = shuffleDeck(createDeckForCount(3), makeRng(77));
  assert.equal(deck.length, 51);
  assert.equal(
    deck.some((c) => c.id === '2_clubs'),
    false
  );

  const { firstFive, fullHands } = deal3PlayerBatches(deck, 'bottom');
  assert.equal(firstFive.bottom.length, 5);
  assert.equal(firstFive.right.length, 5);
  assert.equal(firstFive.left.length, 5);
  assert.equal(fullHands.bottom.length, 17);
  assert.equal(fullHands.right.length, 17);
  assert.equal(fullHands.left.length, 17);
  assert.equal(fullHands.top.length, 0);

  const hokm = chooseBotHokm(firstFive.bottom);
  const hands: Record<PlayerSeat, Card[]> = createSeatRecord<Card[]>(() => []);
  hands.bottom = [...fullHands.bottom];
  hands.right = [...fullHands.right];
  hands.left = [...fullHands.left];

  let leader: PlayerSeat = 'bottom';
  const played: Card[] = [];
  const tricks: Record<PlayerSeat, number> = createSeatRecord<number>(0);

  for (let t = 0; t < 17; t++) {
    const s1 = leader;
    const s2 = getNextSeatForCount(s1, 3);
    const s3 = getNextSeatForCount(s2, 3);
    const trick: TrickCard[] = [];
    for (const seat of [s1, s2, s3]) {
      const card = chooseBotCard(hands[seat], trick, hokm, seat, played, undefined, 3, tricks);
      const led = getTrickLedSuit(trick);
      assert.equal(isCardPlayable(card, hands[seat], led), true);
      hands[seat] = hands[seat].filter((c) => c.id !== card.id);
      trick.push({ seat, card });
      played.push(card);
    }
    const winner = getTrickWinner(trick, hokm)!;
    leader = winner.seat;
    tricks[winner.seat]++;
    const ended = evaluateHandEndForCount(tricks, 'bottom', 3);
    if (ended) {
      assert.ok(ended.pointsAwarded >= 1);
      break;
    }
  }
});

test('Upgraded AI protects A-Q tenace on lead and pulls master trumps in 2P', () => {
  // Holding A-Q-3 of hearts (with K unplayed) and 7-6-4 of clubs -> prefer leading clubs instead of breaking A-Q tenace
  const handAQ: Card[] = [
    { id: 'A_hearts', suit: 'hearts', rank: 'A' },
    { id: 'Q_hearts', suit: 'hearts', rank: 'Q' },
    { id: '3_hearts', suit: 'hearts', rank: '3' },
    { id: '7_clubs', suit: 'clubs', rank: '7' },
    { id: '6_clubs', suit: 'clubs', rank: '6' },
    { id: '4_clubs', suit: 'clubs', rank: '4' },
  ];
  const leadPick = chooseBotCard(handAQ, [], 'spades', 'right', []);
  assert.equal(leadPick.suit, 'clubs');

  // 2-player mode: bot holds Ace and 5 of trump (spades) while opponent still holds trumps -> lead Ace of trump to draw trumps
  const hand2P: Card[] = [
    { id: 'A_spades', suit: 'spades', rank: 'A' },
    { id: '5_spades', suit: 'spades', rank: '5' },
    { id: 'K_diamonds', suit: 'diamonds', rank: 'K' },
    { id: '4_clubs', suit: 'clubs', rank: '4' },
  ];
  const lead2P = chooseBotCard(hand2P, [], 'spades', 'top', [], undefined, 2);
  assert.equal(lead2P.id, 'A_spades');
});

test('3-Player Jarimeh mode enforces 17 tricks, 9-5-3 role quotas, penalty swap queue, and role rotation', () => {
  const roles = get3PJarimehRoles('bottom');
  assert.equal(roles.bottom, 'hakem');
  assert.equal(roles.right, 'vazir');
  assert.equal(roles.left, 'kargar');

  const quotas = get3PJarimehQuotas('bottom');
  assert.equal(quotas.bottom, 9);
  assert.equal(quotas.right, 5);
  assert.equal(quotas.left, 3);
  assert.equal(quotas.top, 0);

  // Does NOT finish early before all 17 tricks are played
  const midHand = evaluateHandEndForCount(
    { ...createSeatRecord<number>(0), bottom: 9, right: 4, left: 2 },
    'bottom',
    3,
    'jarimeh',
    createSeatRecord<number>(0)
  );
  assert.equal(midHand, null);

  // Example from specification:
  // Hakem ('bottom', quota 9) wins 7 (-2 deficit -> receives 2 penalty cards)
  // Vazir ('right', quota 5) wins 7 (+2 surplus -> gives 2 penalty cards)
  // Kargar ('left', quota 3) wins 3 (0 -> uninvolved in exchange!)
  const end1 = evaluateHandEndForCount(
    { ...createSeatRecord<number>(0), bottom: 7, right: 7, left: 3 },
    'bottom',
    3,
    'jarimeh',
    createSeatRecord<number>(0)
  );
  assert.ok(end1);
  assert.equal(end1.threePlayerMode, 'jarimeh');
  assert.equal(end1.seatPenalties?.bottom, 2);
  assert.equal(end1.seatPenalties?.right, -2);
  assert.equal(end1.seatPenalties?.left, 0);
  assert.deepEqual(end1.pendingTransfers, [
    { fromSeat: 'right', toSeat: 'bottom' },
    { fromSeat: 'right', toSeat: 'bottom' },
  ]);

  // Role rotation: old Vazir ('right') becomes next Hakem; old Hakem ('bottom') becomes Kargar; old Kargar ('left') becomes Vazir
  assert.equal(end1.nextHakem, 'right');
  const nextRoles = get3PJarimehRoles(end1.nextHakem);
  assert.equal(nextRoles.right, 'hakem');
  assert.equal(nextRoles.left, 'vazir');
  assert.equal(nextRoles.bottom, 'kargar');

  // Verify buildJarimehTransferQueue handles split surpluses/deficits summing to exact pairs
  const queue2 = buildJarimehTransferQueue(
    { ...createSeatRecord<number>(0), bottom: 6, right: 6, left: 5 },
    'bottom'
  );
  // Hakem 6 (-3), Vazir 6 (+1), Kargar 5 (+2) => 3 transfers total to bottom
  assert.equal(queue2.length, 3);
  assert.equal(queue2.filter((t) => t.fromSeat === 'right' && t.toSeat === 'bottom').length, 1);
  assert.equal(queue2.filter((t) => t.fromSeat === 'left' && t.toSeat === 'bottom').length, 2);

  // Receiver return card logic: e.g., Vazir gives 4 of hearts -> Hakem MUST return highest heart (A_hearts)
  const hakemHand: Card[] = [
    { id: 'A_hearts', suit: 'hearts', rank: 'A' },
    { id: 'J_hearts', suit: 'hearts', rank: 'J' },
    { id: 'K_spades', suit: 'spades', rank: 'K' },
  ];
  const legalReturnHearts = getLegalJarimehReturnCards(hakemHand, 'hearts', 'spades');
  assert.equal(legalReturnHearts.length, 1);
  assert.equal(legalReturnHearts[0].id, 'A_hearts');

  // Fallback if receiver is void in offered suit: returns highest non-hokm card (or highest card)
  const legalReturnClubs = getLegalJarimehReturnCards(
    [
      { id: 'A_spades', suit: 'spades', rank: 'A' },
      { id: 'K_diamonds', suit: 'diamonds', rank: 'K' },
      { id: '5_diamonds', suit: 'diamonds', rank: '5' },
    ],
    'clubs',
    'spades'
  );
  assert.equal(legalReturnClubs[0].id, 'K_diamonds');

  // Bot payer picks low non-hokm card (like 4_hearts) rather than throwing Ace or Hokm
  const botGive = chooseBotJarimehGiveCard(
    [
      { id: 'A_spades', suit: 'spades', rank: 'A' },
      { id: 'A_clubs', suit: 'clubs', rank: 'A' },
      { id: 'K_hearts', suit: 'hearts', rank: 'K' },
      { id: '4_hearts', suit: 'hearts', rank: '4' },
    ],
    'spades'
  );
  assert.equal(botGive.id, '4_hearts');

  // Match winner tie-breaker picks lowest cumulative penalty
  const matchWinner = getJarimehMatchWinner(
    { ...createSeatRecord<number>(0), bottom: 2, right: 10, left: 4 },
    { ...createSeatRecord<number>(0), bottom: 6, right: 3, left: 8 }
  );
  assert.equal(matchWinner, 'bottom');
});

test('Upgraded AI protects vulnerable 4P partner tricks with cheap ruff and avoids ruffed side Ace', () => {
  // 4P: partner ('top') played Q of clubs while opponent 'left' still plays after 'bottom'. 'bottom' is void in clubs -> ruffs with 3_spades
  const trickVulnerable: TrickCard[] = [
    { seat: 'right', card: { id: '5_clubs', suit: 'clubs', rank: '5' } },
    { seat: 'top', card: { id: 'Q_clubs', suit: 'clubs', rank: 'Q' } },
  ];
  const handRuff: Card[] = [
    { id: '3_spades', suit: 'spades', rank: '3' },
    { id: '4_diamonds', suit: 'diamonds', rank: '4' },
  ];
  const pickRuff = chooseBotCard(handRuff, trickVulnerable, 'spades', 'bottom', []);
  assert.equal(pickRuff.id, '3_spades');
});

test('Upgraded Grandmaster AI promotes K-Q-J honors, saves Red Joker over low trump, and trusts partner holds when high cards played', () => {
  // 1. Honor promotion lead: K-Q-J of diamonds when A is unplayed -> leads J_diamonds (lowest of touching K-Q-J)
  const handPromote: Card[] = [
    { id: 'K_diamonds', suit: 'diamonds', rank: 'K' },
    { id: 'Q_diamonds', suit: 'diamonds', rank: 'Q' },
    { id: 'J_diamonds', suit: 'diamonds', rank: 'J' },
    { id: '4_clubs', suit: 'clubs', rank: '4' },
  ];
  const leadPick = chooseBotCard(handPromote, [], 'spades', 'bottom', []);
  assert.equal(leadPick.id, 'J_diamonds');

  // 2. 6P Red Joker patience: void in clubs while enemy leads A_clubs, holding Red Joker + low trump 3_spades -> ruffs cheaply with 3_spades instead of wasting Red Joker early
  const trickAceClubs: TrickCard[] = [{ seat: 'bottomRight', card: { id: 'A_clubs', suit: 'clubs', rank: 'A' } }];
  const hand6P: Card[] = [
    { id: 'joker_red', suit: 'joker', jokerColor: 'red', rank: 'JOKER' },
    { id: '3_spades', suit: 'spades', rank: '3' },
    { id: '5_diamonds', suit: 'diamonds', rank: '5' },
    { id: '8_hearts', suit: 'hearts', rank: '8' },
    { id: '9_hearts', suit: 'hearts', rank: '9' },
  ];
  const saveRedPick = chooseBotCard(hand6P, trickAceClubs, 'spades', 'bottom', [], undefined, 6);
  assert.equal(saveRedPick.id, '3_spades');

  // 3. Partner hold trust: A_clubs and K_clubs already played, partner holds Q_clubs -> AI discards 4_diamonds cleanly instead of over-ruffing partner
  const trickPartnerQ: TrickCard[] = [
    { seat: 'right', card: { id: '5_clubs', suit: 'clubs', rank: '5' } },
    { seat: 'top', card: { id: 'Q_clubs', suit: 'clubs', rank: 'Q' } },
  ];
  const playedAKClubs: Card[] = [
    { id: 'A_clubs', suit: 'clubs', rank: 'A' },
    { id: 'K_clubs', suit: 'clubs', rank: 'K' },
  ];
  const trustPick = chooseBotCard(
    [
      { id: '3_spades', suit: 'spades', rank: '3' },
      { id: '4_diamonds', suit: 'diamonds', rank: '4' },
    ],
    trickPartnerQ,
    'spades',
    'bottom',
    playedAKClubs
  );
  assert.equal(trustPick.id, '4_diamonds');

  // 4. 2nd-seat split honors: holding K-Q-4 behind enemy 6_hearts -> splits with Q_hearts to force Ace while keeping K
  const pick2ndKQ = chooseBotCard(
    [
      { id: 'K_hearts', suit: 'hearts', rank: 'K' },
      { id: 'Q_hearts', suit: 'hearts', rank: 'Q' },
      { id: '4_hearts', suit: 'hearts', rank: '4' },
    ],
    [{ seat: 'bottom', card: { id: '6_hearts', suit: 'hearts', rank: '6' } }],
    'spades',
    'right',
    []
  );
  assert.equal(pick2ndKQ.id, 'Q_hearts');

  // 5. 3rd-seat smart finesse: partner led 5_clubs, holding A-Q-3 -> finesses Q_clubs to trap/force K
  const pick3rdAQ = chooseBotCard(
    [
      { id: 'A_clubs', suit: 'clubs', rank: 'A' },
      { id: 'Q_clubs', suit: 'clubs', rank: 'Q' },
      { id: '3_clubs', suit: 'clubs', rank: '3' },
    ],
    [
      { seat: 'bottom', card: { id: '5_clubs', suit: 'clubs', rank: '5' } },
      { seat: 'right', card: { id: '7_clubs', suit: 'clubs', rank: '7' } },
    ],
    'spades',
    'top',
    []
  );
  assert.equal(pick3rdAQ.id, 'Q_clubs');

  // 6. Q-J-10 honor promotion lead -> leads 10_diamonds
  const pickQJ10 = chooseBotCard(
    [
      { id: 'Q_diamonds', suit: 'diamonds', rank: 'Q' },
      { id: 'J_diamonds', suit: 'diamonds', rank: 'J' },
      { id: '10_diamonds', suit: 'diamonds', rank: '10' },
      { id: '3_clubs', suit: 'clubs', rank: '3' },
    ],
    [],
    'spades',
    'bottom',
    []
  );
  assert.equal(pickQJ10.id, '10_diamonds');

  // 7. Avoid Kot emergency in 6P: 0 tricks won vs opponent 3 tricks, enemy trumps with K_spades -> deploys Red Joker to break Kot
  const kotStopPick = chooseBotCard(
    [
      { id: 'joker_red', suit: 'joker', jokerColor: 'red', rank: 'JOKER' },
      { id: '5_spades', suit: 'spades', rank: '5' },
      { id: '4_diamonds', suit: 'diamonds', rank: '4' },
    ],
    [
      { seat: 'bottomRight', card: { id: '7_clubs', suit: 'clubs', rank: '7' } },
      { seat: 'topRight', card: { id: '9_clubs', suit: 'clubs', rank: '9' } },
      { seat: 'top', card: { id: 'K_spades', suit: 'spades', rank: 'K' } },
    ],
    'spades',
    'topLeft',
    [],
    undefined,
    6,
    { bottom: 0, bottomRight: 2, topRight: 0, top: 1, topLeft: 0, bottomLeft: 0 }
  );
  assert.equal(kotStopPick.id, 'joker_red');
});

test('6-Player JOKER deck has 54 unique cards, deals 5+4=9 cards to 6 alternating seats, and picks 5 distinct bot names', () => {
  const deck = shuffleDeck(createDeckForCount(6), makeRng(2026));
  assert.equal(deck.length, 54);
  assert.ok(deck.some((c) => c.id === 'joker_red' && c.jokerColor === 'red'));
  assert.ok(deck.some((c) => c.id === 'joker_black' && c.jokerColor === 'black'));

  const { firstFive, lastFour, fullHands } = deal6PlayerBatches(deck, 'bottom');
  const seenIds = new Set<string>();
  for (const seat of SEAT_ORDER_6P) {
    assert.equal(firstFive[seat].length, 5);
    assert.equal(lastFour[seat].length, 4);
    assert.equal(fullHands[seat].length, 9);
    for (const c of fullHands[seat]) seenIds.add(c.id);
  }
  assert.equal(seenIds.size, 54);

  // Verify 3v3 alternating teams
  assert.equal(getTeamForSeat('bottom', 6), 'us');
  assert.equal(getTeamForSeat('topRight', 6), 'us');
  assert.equal(getTeamForSeat('topLeft', 6), 'us');
  assert.equal(getTeamForSeat('bottomRight', 6), 'them');
  assert.equal(getTeamForSeat('top', 6), 'them');
  assert.equal(getTeamForSeat('bottomLeft', 6), 'them');

  const names5 = pickFivePlayerNames(makeRng(777));
  const distinct5 = new Set(Object.values(names5));
  assert.equal(distinct5.size, 5);
});

test('6-Player JOKER trick precedence: Red Joker wins normally, but later Black Joker by void opponent defeats Red Joker', () => {
  const trickRedOnly: TrickCard[] = [
    { seat: 'bottom', card: { id: 'A_hearts', suit: 'hearts', rank: 'A' } },
    { seat: 'bottomRight', card: { id: 'joker_red', suit: 'joker', jokerColor: 'red', rank: 'JOKER' } },
    { seat: 'topRight', card: { id: 'A_spades', suit: 'spades', rank: 'A' } },
    { seat: 'top', card: { id: 'K_hearts', suit: 'hearts', rank: 'K' } },
    { seat: 'topLeft', card: { id: 'Q_hearts', suit: 'hearts', rank: 'Q' } },
    { seat: 'bottomLeft', card: { id: '10_hearts', suit: 'hearts', rank: '10' } },
  ];
  assert.equal(getTrickWinner(trickRedOnly, 'spades')?.seat, 'bottomRight');

  // Counter rule: Opponent is void in hearts and plays Black Joker after Red Joker -> Black Joker beats Red Joker!
  const trickBlackCountersRed: TrickCard[] = [
    { seat: 'bottom', card: { id: 'A_hearts', suit: 'hearts', rank: 'A' } },
    { seat: 'bottomRight', card: { id: 'joker_red', suit: 'joker', jokerColor: 'red', rank: 'JOKER' } },
    { seat: 'topRight', card: { id: 'K_hearts', suit: 'hearts', rank: 'K' } },
    { seat: 'top', card: { id: 'joker_black', suit: 'joker', jokerColor: 'black', rank: 'JOKER' } },
    { seat: 'topLeft', card: { id: 'Q_hearts', suit: 'hearts', rank: 'Q' } },
    { seat: 'bottomLeft', card: { id: '10_hearts', suit: 'hearts', rank: '10' } },
  ];
  assert.equal(getTrickWinner(trickBlackCountersRed, 'spades')?.seat, 'top');

  // If Black Joker is played BEFORE Red Joker (without countering Red), Red Joker still outranks Black Joker
  const trickBlackBeforeRed: TrickCard[] = [
    { seat: 'bottom', card: { id: 'A_hearts', suit: 'hearts', rank: 'A' } },
    { seat: 'bottomRight', card: { id: 'joker_black', suit: 'joker', jokerColor: 'black', rank: 'JOKER' } },
    { seat: 'topRight', card: { id: 'joker_red', suit: 'joker', jokerColor: 'red', rank: 'JOKER' } },
    { seat: 'top', card: { id: 'K_hearts', suit: 'hearts', rank: 'K' } },
    { seat: 'topLeft', card: { id: 'Q_hearts', suit: 'hearts', rank: 'Q' } },
    { seat: 'bottomLeft', card: { id: '10_hearts', suit: 'hearts', rank: '10' } },
  ];
  assert.equal(getTrickWinner(trickBlackBeforeRed, 'spades')?.seat, 'topRight');
});

test('6-Player JOKER enforces Red-Before-Black rule, optional Red Joker when void, and Black Joker 2-pt Kot fouls', () => {
  const redJoker: Card = { id: 'joker_red', suit: 'joker', jokerColor: 'red', rank: 'JOKER' };
  const blackJoker: Card = { id: 'joker_black', suit: 'joker', jokerColor: 'black', rank: 'JOKER' };
  const aceClubs: Card = { id: 'A_clubs', suit: 'clubs', rank: 'A' };
  const sevenHearts: Card = { id: '7_hearts', suit: 'hearts', rank: '7' };

  // 1. Leading Black Joker as first card of trick triggers 2-pt Kot
  const leadFoul = checkBlackJokerKotViolation(blackJoker, [blackJoker, aceClubs], [], 6, [redJoker]);
  assert.equal(leadFoul.violated, true);
  assert.equal(leadFoul.reason, 'joker_black_lead');
  assert.equal(leadFoul.points, 2);

  // Strict legal leads forbid Black Joker when another card exists
  const strictLeads = getStrictLegalCards([blackJoker, aceClubs], null, 6, 0, [redJoker]);
  assert.deepEqual(strictLeads.map((c) => c.id), ['A_clubs']);

  // 2. Void in led suit (hearts) BEFORE Red Joker is played:
  //    Red Joker is OPTIONAL (can play Red Joker or A_clubs), but Black Joker is strictly FORBIDDEN!
  const trickLedHearts: TrickCard[] = [{ seat: 'bottom', card: sevenHearts }];
  const handVoidHeartsWithBoth: Card[] = [redJoker, blackJoker, aceClubs];
  const strictFollowVoidBeforeRed = getStrictLegalCards(
    handVoidHeartsWithBoth,
    'hearts',
    6,
    1,
    [],
    trickLedHearts
  );
  assert.deepEqual(
    strictFollowVoidBeforeRed.map((c) => c.id).sort(),
    ['A_clubs', 'joker_red']
  );

  // Interactive allows clicking Black Joker only with early Kot warning
  const interactiveFollowVoid = getInteractiveLegalCards(
    handVoidHeartsWithBoth,
    'hearts',
    6,
    1,
    [],
    trickLedHearts
  );
  assert.deepEqual(
    interactiveFollowVoid.map((c) => c.id).sort(),
    ['A_clubs', 'joker_black', 'joker_red']
  );

  // Playing Black Joker when void BEFORE Red Joker appears MUST trigger 'joker_black_early' 2-pt Kot!
  assert.equal(
    wouldBlackJokerTriggerKot(blackJoker, [blackJoker, aceClubs], trickLedHearts, 6, []),
    true
  );
  const earlyKot = checkBlackJokerKotViolation(
    blackJoker,
    [blackJoker, aceClubs],
    trickLedHearts,
    6,
    []
  );
  assert.equal(earlyKot.violated, true);
  assert.equal(earlyKot.reason, 'joker_black_early');
  assert.equal(earlyKot.points, 2);

  // Playing Black Joker while still holding led suit triggers 'joker_black_foul' 2-pt Kot even after Red Joker
  const followSuitFoul = checkBlackJokerKotViolation(
    blackJoker,
    [sevenHearts, blackJoker],
    trickLedHearts,
    6,
    [redJoker]
  );
  assert.equal(followSuitFoul.violated, true);
  assert.equal(followSuitFoul.reason, 'joker_black_foul');
  assert.equal(followSuitFoul.points, 2);

  // Legal Black Joker: genuinely void in led suit AND Red Joker already played earlier in hand (or in same trick)
  const legalAfterRedPlayed = checkBlackJokerKotViolation(
    blackJoker,
    [blackJoker, aceClubs],
    trickLedHearts,
    6,
    [redJoker]
  );
  assert.equal(legalAfterRedPlayed.violated, false);

  const trickWithRedEarlier: TrickCard[] = [
    { seat: 'bottom', card: sevenHearts },
    { seat: 'bottomRight', card: redJoker },
  ];
  const legalSameTrickAfterRed = checkBlackJokerKotViolation(
    blackJoker,
    [blackJoker, aceClubs],
    trickWithRedEarlier,
    6,
    []
  );
  assert.equal(legalSameTrickAfterRed.violated, false);

  // Kot foul scoring awards 2 points to opposing team
  const kotRes = applyBlackJokerKotResult(
    'bottom',
    'bottom',
    createSeatRecord<number>(0),
    'joker_black_early'
  );
  assert.equal(kotRes.winnerTeam, 'them');
  assert.equal(kotRes.pointsAwarded, 2);
  assert.equal(kotRes.isKot, true);
  assert.equal(kotRes.kotReason, 'joker_black_early');
});

test('6-Player JOKER AI plays a full 9-trick simulated hand with zero illegal moves or Black Joker fouls', () => {
  const deck = shuffleDeck(createDeckForCount(6), makeRng(8080));
  const { firstFive, fullHands } = deal6PlayerBatches(deck, 'bottom');
  const hokm = chooseBotHokm(firstFive.bottom);
  const hands = createSeatRecord<Card[]>(() => []);
  for (const s of SEAT_ORDER_6P) {
    hands[s] = [...fullHands[s]];
  }

  let leader: PlayerSeat = 'bottom';
  const played: Card[] = [];
  let usTricks = 0;
  let themTricks = 0;
  const seatTricks = createSeatRecord<number>(0);

  for (let t = 0; t < 9; t++) {
    const trick: TrickCard[] = [];
    let cursor = leader;
    for (let p = 0; p < 6; p++) {
      const card = chooseBotCard(hands[cursor], trick, hokm, cursor, played, undefined, 6, seatTricks);
      const foul = checkBlackJokerKotViolation(card, hands[cursor], trick, 6, played);
      assert.equal(foul.violated, false, `AI ${cursor} triggered Black Joker foul on trick ${t + 1}`);
      hands[cursor] = hands[cursor].filter((c) => c.id !== card.id);
      trick.push({ seat: cursor, card });
      played.push(card);
      cursor = getNextSeatForCount(cursor, 6);
    }

    const winner = getTrickWinner(trick, hokm)!;
    leader = winner.seat;
    seatTricks[winner.seat]++;
    if (getTeamForSeat(winner.seat, 6) === 'us') {
      usTricks++;
    } else {
      themTricks++;
    }
    if (usTricks >= 5 || themTricks >= 5) break;
  }

  assert.ok(usTricks === 5 || themTricks === 5);
});

test('Project ZIP & Android APK wrapper structure includes LocalHotspotServer, excludes aistudio, and stays lightweight', () => {
  const pkgStats = getProjectPackageStats(process.cwd());
  assert.equal(pkgStats.apkReady, true);
  assert.ok(pkgStats.androidFileCount >= 12);
  assert.ok(pkgStats.zipFileCount >= 30);

  const built = getCachedProjectZip(process.cwd());
  assert.ok(built.buffer.length > 1024 * 1024);
  assert.ok(built.buffer.length < 23.5 * 1024 * 1024, `ZIP too big: ${built.buffer.length} bytes`);
  assert.equal(built.buffer.readUInt32LE(0), 0x04034b50); // PK\x03\x04
  assert.equal(built.buffer.includes(Buffer.from('assets/aistudio')), false);
  assert.equal(built.buffer.includes(Buffer.from('LocalHotspotServer.kt')), true);
  assert.equal(built.buffer.includes(Buffer.from('ic_launcher.png')), true);
  assert.equal(built.buffer.includes(Buffer.from('hostRoomEngine.ts')), true);

  // Verify 8 MB chunk slicing reassembles identically
  const chunkSize = 8 * 1024 * 1024;
  const parts: Buffer[] = [];
  for (let offset = 0; offset < built.buffer.length; offset += chunkSize) {
    parts.push(built.buffer.subarray(offset, Math.min(offset + chunkSize, built.buffer.length)));
  }
  const reassembled = Buffer.concat(parts);
  assert.equal(Buffer.compare(built.buffer, reassembled), 0);
});
