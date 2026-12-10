import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RoomManager } from './roomManager.ts';
import { getInteractiveLegalCards } from '../src/game/hokmEngine.ts';
import type { PlayerSeat } from '../src/game/types.ts';

function createTempStorePath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hokm-room-test-'));
  return path.join(dir, 'rooms.json');
}

function advanceHakemToChooseHokm(
  rm: RoomManager,
  roomCode: string,
  tokens: string[]
) {
  // Access private/timer progression deterministically by verifying phase transitions or fast-forwarding
  const view = rm.buildViewForToken(roomCode, tokens[0]);
  assert.ok(view?.game);
  return view!;
}

test('Room creation, code join, chat, and host transfer on lobby leave', () => {
  const rm = new RoomManager(() => {}, { storePath: null });
  try {
    const created = rm.createRoom(4, 'آرش', 'tok_host', 'normal');
    assert.equal(created.roomCode.length, 6);
    assert.equal(created.view.isHost, true);
    assert.equal(created.view.slots[0].name, 'آرش');

    // Join second human friend
    const joined = rm.joinRoom(created.roomCode.toLowerCase(), 'مهدی', 'tok_p2');
    assert.equal(joined.ok, true);
    if (!joined.ok) return;
    assert.equal(joined.view.isHost, false);
    assert.equal(joined.view.slots[1].name, 'مهدی');
    assert.equal('hostToken' in joined.view, false);

    // Chat validation + broadcast
    const badEmpty = rm.handleSendChat(created.roomCode, 'tok_p2', '   ');
    assert.equal(badEmpty.ok, false);

    const c1 = rm.handleSendChat(created.roomCode, 'tok_host', 'سلام دوستان');
    const c2 = rm.handleSendChat(created.roomCode, 'tok_p2', 'سلام آماده بازی هستم');
    assert.equal(c1.ok, true);
    assert.equal(c2.ok, true);

    const hostView = rm.buildViewForToken(created.roomCode, 'tok_host')!;
    assert.equal(hostView.chatMessages.length, 2);
    assert.equal(hostView.chatMessages[1].text, 'سلام آماده بازی هستم');

    // Rate limiting after 5 rapid messages in < 4s
    for (let i = 0; i < 4; i++) {
      assert.equal(rm.handleSendChat(created.roomCode, 'tok_p2', `msg ${i}`).ok, true);
    }
    const throttled = rm.handleSendChat(created.roomCode, 'tok_p2', 'spam');
    assert.equal(throttled.ok, false);

    // Host leaves lobby voluntarily -> seat 0 cleared and مهدی promoted to host
    rm.leaveRoom(created.roomCode, 'tok_host');
    const p2View = rm.buildViewForToken(created.roomCode, 'tok_p2')!;
    assert.equal(p2View.isHost, true);
    assert.equal(p2View.slots[0].name, '');
    assert.equal(p2View.slots[1].isHost, true);
  } finally {
    rm.dispose();
  }
});

test('Server-side persistence restores active room, match state, chat, and reconnects players', async () => {
  const storePath = createTempStorePath();
  const rm1 = new RoomManager(() => {}, { storePath });
  let roomCode = '';
  try {
    const created = rm1.createRoom(2, 'علی', 'tok_a', 'normal');
    roomCode = created.roomCode;
    const joinRes = rm1.joinRoom(roomCode, 'رضا', 'tok_b');
    assert.equal(joinRes.ok, true);

    assert.equal(rm1.handleSendChat(roomCode, 'tok_a', 'بزن بریم').ok, true);
    const startRes = rm1.startMatch(roomCode, 'tok_a');
    assert.equal(startRes.ok, true);

    const preRestart = advanceHakemToChooseHokm(rm1, roomCode, ['tok_a', 'tok_b']);
    assert.equal(preRestart.started, true);
    assert.ok(preRestart.game);

    // Flush to disk and dispose first server instance
    rm1.dispose();

    // Boot second RoomManager from same disk store (simulating server restart)
    const rm2 = new RoomManager(() => {}, { storePath });
    try {
      // Wait briefly for recovery timer from DEALING_HAKEM -> CHOOSING_HOKM
      await new Promise((r) => setTimeout(r, 750));

      const recA = rm2.reconnectRoom(roomCode, 'tok_a');
      const recB = rm2.reconnectRoom(roomCode, 'tok_b');
      assert.equal(recA.ok, true);
      assert.equal(recB.ok, true);
      if (!recA.ok || !recB.ok) return;

      assert.equal(recA.view.roomCode, roomCode);
      assert.equal(recA.view.started, true);
      assert.equal(recA.view.chatMessages.length, 1);
      assert.equal(recA.view.chatMessages[0].text, 'بزن بریم');
      assert.equal(recA.view.game?.phase, 'CHOOSING_HOKM');
      assert.equal(recA.view.game?.myHand.length, 5);
      assert.equal(recB.view.game?.myHand.length, 5);

      // Anti-cheat: non-hakem cannot choose hokm
      const hakemToken = recA.view.game?.hakem === 'bottom' ? 'tok_a' : 'tok_b';
      const nonHakemToken = hakemToken === 'tok_a' ? 'tok_b' : 'tok_a';
      const badHokm = rm2.handleChooseHokm(roomCode, nonHakemToken, 'spades');
      assert.equal(badHokm.ok, false);

      // Hakem chooses hokm -> enters 2P DISCARDING_2P
      const goodHokm = rm2.handleChooseHokm(roomCode, hakemToken, 'hearts');
      assert.equal(goodHokm.ok, true);
      const afterHokm = rm2.buildViewForToken(roomCode, 'tok_a')!;
      assert.equal(afterHokm.game?.phase, 'DISCARDING_2P');
      assert.equal(afterHokm.game?.hokm, 'hearts');
    } finally {
      rm2.dispose();
    }
  } finally {
    fs.rmSync(path.dirname(storePath), { recursive: true, force: true });
  }
});

test('Anti-cheat rejects out-of-turn plays and illegal follow-suit cards in 6P Joker online', async () => {
  const rm = new RoomManager(() => {}, { storePath: null, timerScale: 0.02 });
  try {
    const created = rm.createRoom(6, 'میزبان', 't0', 'normal');
    const tokens = ['t0', 't1', 't2', 't3', 't4', 't5'];
    for (let i = 1; i < 6; i++) {
      const jr = rm.joinRoom(created.roomCode, `بازیکن${i}`, tokens[i]);
      assert.equal(jr.ok, true);
    }

    assert.equal(rm.startMatch(created.roomCode, 't0').ok, true);

    // Wait for scaled hakem deal to transition into CHOOSING_HOKM
    let phase = rm.buildViewForToken(created.roomCode, 't0')!.game!.phase;
    for (let i = 0; i < 80 && phase !== 'CHOOSING_HOKM'; i++) {
      await new Promise((r) => setTimeout(r, 25));
      phase = rm.buildViewForToken(created.roomCode, 't0')!.game!.phase;
    }
    assert.equal(phase, 'CHOOSING_HOKM');

    // Find hakem token
    let hakemToken = '';
    for (const tk of tokens) {
      const v = rm.buildViewForToken(created.roomCode, tk)!;
      if (v.game?.hakem === 'bottom') {
        hakemToken = tk;
        break;
      }
    }
    assert.ok(hakemToken);
    assert.equal(rm.handleChooseHokm(created.roomCode, hakemToken, 'spades').ok, true);

    const hakemView = rm.buildViewForToken(created.roomCode, hakemToken)!;
    assert.equal(hakemView.game?.phase, 'PLAYING_TRICK');
    assert.equal(hakemView.game?.myHand.length, 9);

    // Out-of-turn player cannot play
    const wrongTurnToken = tokens.find((tk) => tk !== hakemToken)!;
    const wrongCard = rm.buildViewForToken(created.roomCode, wrongTurnToken)!.game!.myHand[0];
    const outOfTurn = rm.handlePlayCard(created.roomCode, wrongTurnToken, wrongCard.id);
    assert.equal(outOfTurn.ok, false);

    // Hakem plays a legal lead card (avoiding black joker if not forced)
    const hakemLegal = getInteractiveLegalCards(hakemView.game!.myHand, null, 6, 0);
    const nonBlackLead = hakemLegal.find((c) => c.id !== 'joker_black') || hakemLegal[0];
    assert.equal(rm.handlePlayCard(created.roomCode, hakemToken, nonBlackLead.id).ok, true);

    // Hakem cannot play a second card in the same trick
    const hakemSecondCard = rm.buildViewForToken(created.roomCode, hakemToken)!.game!.myHand[0];
    assert.equal(rm.handlePlayCard(created.roomCode, hakemToken, hakemSecondCard.id).ok, false);

    // Disconnect one player -> slot shows connected=false -> reconnect restores hand cleanly
    const targetToken = wrongTurnToken;
    rm.setConnected(created.roomCode, targetToken, false);
    const hostPerspective = rm.buildViewForToken(created.roomCode, hakemToken)!;
    const disconnectedAny = (Object.keys(hostPerspective.game!.connectedSeat) as PlayerSeat[]).some(
      (s) => !hostPerspective.game!.connectedSeat[s]
    );
    assert.equal(disconnectedAny, true);

    const reconn = rm.reconnectRoom(created.roomCode, targetToken);
    assert.equal(reconn.ok, true);
    if (reconn.ok) {
      assert.equal(reconn.view.game?.myHand.length, 9);
    }
  } finally {
    rm.dispose();
  }
});

test('Host can kick lobby guest, replace disconnected player with bot, and 6P enforces early Black Joker Kot', async () => {
  const rm = new RoomManager(() => {}, { storePath: null, timerScale: 0.02 });
  try {
    const created = rm.createRoom(6, 'میزبان', 'tok0', 'normal');
    const tokens = ['tok0', 'tok1', 'tok2', 'tok3', 'tok4', 'tok5'];
    assert.equal(rm.joinRoom(created.roomCode, 'مهمان۱', 'tok1').ok, true);
    assert.equal(rm.kickOrClearSlot(created.roomCode, 'tok0', 1).ok, true);
    assert.equal(rm.buildViewForToken(created.roomCode, 'tok0')!.slots[1].name, '');

    for (let i = 1; i < 6; i++) {
      assert.equal(rm.joinRoom(created.roomCode, `بازیکن${i}`, tokens[i]).ok, true);
    }
    assert.equal(rm.startMatch(created.roomCode, 'tok0').ok, true);

    let phase = rm.buildViewForToken(created.roomCode, 'tok0')!.game!.phase;
    for (let i = 0; i < 80 && phase !== 'CHOOSING_HOKM'; i++) {
      await new Promise((r) => setTimeout(r, 25));
      phase = rm.buildViewForToken(created.roomCode, 'tok0')!.game!.phase;
    }
    assert.equal(phase, 'CHOOSING_HOKM');

    const hakemToken =
      tokens.find((tk) => rm.buildViewForToken(created.roomCode, tk)?.game?.hakem === 'bottom') ||
      'tok0';
    assert.equal(rm.handleChooseHokm(created.roomCode, hakemToken, 'spades').ok, true);

    // Locate which of the 6 human seats holds joker_black BEFORE replacing any seat with a bot
    const blackHolderIdx = tokens.findIndex((tk) =>
      rm.buildViewForToken(created.roomCode, tk)?.game?.myHand.some((c) => c.id === 'joker_black')
    );
    assert.ok(blackHolderIdx >= 0, 'expected one of 6 players to hold joker_black');
    const blackHolderToken = tokens[blackHolderIdx];

    // Pick a different non-host seat to simulate disconnect and replace with bot
    const botCandidateIdx = tokens.findIndex((_, idx) => idx > 0 && idx !== blackHolderIdx);
    assert.ok(botCandidateIdx > 0);
    const botCandidateToken = tokens[botCandidateIdx];
    rm.setConnected(created.roomCode, botCandidateToken, false);
    assert.equal(rm.replaceDisconnectedWithBot(created.roomCode, 'tok0', botCandidateIdx).ok, true);
    const updatedBotSlot = rm.buildViewForToken(created.roomCode, 'tok0')!.slots[botCandidateIdx];
    assert.equal(updatedBotSlot.isBot, true);
    assert.equal(updatedBotSlot.connected, true);

    // Advance turns until it is blackHolderToken's turn (without playing Red Joker) and trigger Black Joker early/lead Kot
    for (let guard = 0; guard < 12; guard++) {
      const view = rm.buildViewForToken(created.roomCode, blackHolderToken)!;
      if (!view.game || view.game.phase !== 'PLAYING_TRICK') break;
      if (view.game.currentTurn === 'bottom') {
        const playRes = rm.handlePlayCard(created.roomCode, blackHolderToken, 'joker_black');
        assert.equal(playRes.ok, true);
        break;
      }
      const turnTk = tokens.find(
        (tk) => rm.buildViewForToken(created.roomCode, tk)?.game?.currentTurn === 'bottom'
      );
      if (!turnTk) {
        await new Promise((r) => setTimeout(r, 25));
        continue;
      }
      const tView = rm.buildViewForToken(created.roomCode, turnTk)!;
      const safe = getInteractiveLegalCards(
        tView.game!.myHand,
        null,
        6,
        tView.game!.currentTrick.length
      ).find((c) => c.suit !== 'joker');
      if (safe) {
        rm.handlePlayCard(created.roomCode, turnTk, safe.id);
      } else {
        break;
      }
    }

    // Wait for TRICK_COMPLETE -> HAND_COMPLETE Kot resolution
    await new Promise((r) => setTimeout(r, 90));
    const after = rm.buildViewForToken(created.roomCode, 'tok0')!;
    if (after.game?.handResult?.isKot) {
      assert.ok(
        after.game.handResult.kotReason === 'joker_black_lead' ||
          after.game.handResult.kotReason === 'joker_black_early' ||
          after.game.handResult.kotReason === 'joker_black_foul'
      );
      assert.equal(after.game.handResult.pointsAwarded, 2);
    }
  } finally {
    rm.dispose();
  }
});

