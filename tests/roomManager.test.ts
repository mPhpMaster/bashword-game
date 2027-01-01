import { describe, expect, it } from 'vitest';
import { RoomManager } from '../server/src/roomManager.js';
import { projectRoomState } from '../server/src/projector.js';

function createTestManager() {
  const manager = new RoomManager(
    {
      onRoomUpdated: () => {},
      onToast: () => {},
    },
    false
  );
  return manager;
}

describe('RoomManager State Machine & Anti-Cheat Projector', () => {
  it('never leaks secretWord or bashed clues to the guesser before ROUND_RESULT', () => {
    const mgr = createTestManager();
    const { room, player: p1 } = mgr.createRoom({
      socketId: 's1',
      playerName: 'Ali',
      language: 'en',
    });
    const j2 = mgr.joinRoom({ roomCode: room.code, socketId: 's2', playerName: 'Sara' });
    const j3 = mgr.joinRoom({ roomCode: room.code, socketId: 's3', playerName: 'Omar' });
    if (!j2.ok || !j3.ok) throw new Error('join failed');
    const p2 = j2.player;
    const p3 = j3.player;

    // Disable 2-clues & refill mode for strict classic all-bashed anti-cheat test
    mgr.updateSettings(room.code, p1.id, {
      allowTwoCluesForThreePlayers: false,
      replaceBashedClues: false,
    });
    const startRes = mgr.startGame(room.code, p1.id);
    expect(startRes.ok).toBe(true);
    expect(room.phase).toBe('CLUE_SUBMISSION');

    // p1 is first guesser
    const guesserId = room.currentRound!.guesserId;
    expect(guesserId).toBe(p1.id);

    // During CLUE_SUBMISSION: guesser sees NO secretWord and NO clues
    const guesserViewSub = projectRoomState(room, guesserId);
    expect(guesserViewSub.currentRound?.secretWord).toBeNull();
    expect(guesserViewSub.currentRound?.clues).toHaveLength(0);

    // Clue-givers DO see secretWord, and only see their own clue during submission
    const p2ViewSub = projectRoomState(room, p2.id);
    expect(p2ViewSub.currentRound?.secretWord).not.toBeNull();

    // Force known secret word for deterministic clue testing
    room.currentRound!.secretWord = {
      id: 'test-1',
      word: 'Volcano',
      lang: 'en',
      category: 'Nature',
      difficulty: 'easy',
      forbidden: ['بركان'],
    };

    // p2 submits "Lava" — p3 shouldn't see p2's clue yet
    expect(mgr.submitClue(room.code, p2.id, 'Lava').ok).toBe(true);
    const p3MidView = projectRoomState(room, p3.id);
    expect(p3MidView.currentRound?.clues).toHaveLength(0);

    // p3 ALSO submits "lava" -> triggers auto-advance to BASH_REVIEW and AUTO_BASHED!
    expect(mgr.submitClue(room.code, p3.id, 'lava').ok).toBe(true);
    expect(room.phase).toBe('BASH_REVIEW');

    // Guesser STILL sees no secretWord and no clue text in BASH_REVIEW
    const guesserReview = projectRoomState(room, guesserId);
    expect(guesserReview.currentRound?.secretWord).toBeNull();
    expect(guesserReview.currentRound?.clues).toHaveLength(0);
    expect(guesserReview.currentRound?.bashedCount).toBe(2);

    // Clue-givers both mark ready -> transitions to GUESSING
    mgr.markReviewReady(room.code, p2.id);
    mgr.markReviewReady(room.code, p3.id);
    expect(room.phase).toBe('GUESSING');

    // In GUESSING, both clues were bashed so guesser sees 0 clue texts (no bashed text leaked!)
    const guesserGuessView = projectRoomState(room, guesserId);
    expect(guesserGuessView.currentRound?.secretWord).toBeNull();
    expect(guesserGuessView.currentRound?.clues).toHaveLength(0);

    // Guesser guesses correctly anyway -> ROUND_RESULT reveals secretWord & bashed clues!
    expect(mgr.submitGuess(room.code, guesserId, 'volcano').ok).toBe(true);
    expect(room.phase).toBe('ROUND_RESULT');
    expect(room.score).toBe(1);

    const guesserReveal = projectRoomState(room, guesserId);
    expect(guesserReveal.currentRound?.secretWord?.word).toBe('Volcano');
    expect(guesserReveal.currentRound?.clues).toHaveLength(2);
    expect(guesserReveal.currentRound?.clues[0].rawText).toBe('Lava');

    mgr.destroy();
  });

  it('supports 3-player duo-clues mode and close-guess team override', () => {
    const mgr = createTestManager();
    const { room, player: p1 } = mgr.createRoom({ socketId: 's1', playerName: 'A', language: 'ar' });
    const j2 = mgr.joinRoom({ roomCode: room.code, socketId: 's2', playerName: 'B' });
    const j3 = mgr.joinRoom({ roomCode: room.code, socketId: 's3', playerName: 'C' });
    if (!j2.ok || !j3.ok) throw new Error('join failed');

    mgr.updateSettings(room.code, p1.id, {
      totalRounds: 3,
      allowTwoCluesForThreePlayers: true,
      replaceBashedClues: false,
    });
    mgr.startGame(room.code, p1.id);

    expect(room.currentRound!.cluesPerGiver).toBe(2);
    room.currentRound!.secretWord = {
      id: 'ar-test',
      word: 'بطريق',
      lang: 'ar',
      category: 'حيوانات',
      difficulty: 'easy',
      forbidden: ['penguin'],
    };

    // Each clue giver submits 2 slots; "ثلج" and "الثلج" will bash!
    expect(mgr.submitClue(room.code, j2.player.id, 'ثلج', 0).ok).toBe(true);
    expect(mgr.submitClue(room.code, j2.player.id, 'طائر', 1).ok).toBe(true);
    expect(mgr.submitClue(room.code, j3.player.id, 'الثلج', 0).ok).toBe(true);
    expect(mgr.submitClue(room.code, j3.player.id, 'بدلة', 1).ok).toBe(true);

    expect(room.phase).toBe('BASH_REVIEW');
    mgr.markReviewReady(room.code, j2.player.id);
    mgr.markReviewReady(room.code, j3.player.id);
    expect(room.phase).toBe('GUESSING');

    // Guesser sees ONLY the 2 surviving clues ('طائر', 'بدلة'), NOT the bashed snow clues
    const guesserView = projectRoomState(room, p1.id);
    expect(guesserView.currentRound?.clues.map((c) => c.rawText)).toEqual(['طائر', 'بدلة']);

    // Guesser makes a typo guess -> marked WRONG initially
    mgr.submitGuess(room.code, p1.id, 'بطريغ');
    expect(room.phase).toBe('ROUND_RESULT');
    expect(room.currentRound?.outcome).toBe('WRONG');
    expect(room.score).toBe(0);

    // Clue-giver accepts close guess -> flips to CORRECT and awards +1 point!
    mgr.overrideAcceptGuess(room.code, j2.player.id);
    expect(room.currentRound?.outcome).toBe('CORRECT');
    expect(room.score).toBe(1);

    mgr.destroy();
  });

  it('plays full solo rounds seamlessly with bots as clue-givers and as guesser', async () => {
    // Use tiny botDelayScale so bot timers fire fast in tests
    const mgr = new RoomManager(
      {
        onRoomUpdated: () => {},
        onToast: () => {},
      },
      false,
      0.01
    );

    const { room, player: human } = mgr.createRoom({
      socketId: 's-human',
      playerName: 'Khalid',
      language: 'ar',
    });

    // Add 3 bots (disable refill in this timing test so random bot crashes don't require a 2nd human review click)
    mgr.updateSettings(room.code, human.id, { replaceBashedClues: false });
    expect(mgr.addBot(room.code, human.id).ok).toBe(true);
    expect(mgr.addBot(room.code, human.id).ok).toBe(true);
    expect(mgr.addBot(room.code, human.id).ok).toBe(true);
    expect(room.players).toHaveLength(4);
    expect(room.players.filter((p) => p.isBot)).toHaveLength(3);

    // Start game: Round 1 human is guesser, 3 bots submit clues -> auto-review -> auto-ready -> GUESSING!
    expect(mgr.startGame(room.code, human.id).ok).toBe(true);
    expect(room.currentRound?.guesserId).toBe(human.id);

    // Wait briefly for bots to submit clues & mark review ready
    await new Promise((r) => setTimeout(r, 250));
    expect(room.phase).toBe('GUESSING');
    expect(room.currentRound!.clues.length).toBe(3);

    // Human guesses correctly -> ROUND_RESULT
    expect(mgr.submitGuess(room.code, human.id, room.currentRound!.secretWord.word).ok).toBe(true);
    expect(room.phase).toBe('ROUND_RESULT');
    expect(room.score).toBe(1);

    // Advance to Round 2: a Bot becomes the guesser!
    expect(mgr.nextRound(room.code, human.id).ok).toBe(true);
    const round2Guesser = room.players.find((p) => p.id === room.currentRound!.guesserId);
    expect(round2Guesser?.isBot).toBe(true);

    // Human submits a valid clue; the other 2 bots submit theirs -> BASH_REVIEW
    expect(mgr.submitClue(room.code, human.id, 'تلميح').ok).toBe(true);
    await new Promise((r) => setTimeout(r, 150));
    expect(room.phase).toBe('BASH_REVIEW');

    // Human marks ready -> bots mark ready -> GUESSING -> Bot guesser automatically guesses/passes -> ROUND_RESULT!
    mgr.markReviewReady(room.code, human.id);
    await new Promise((r) => setTimeout(r, 450));
    expect(room.phase).toBe('ROUND_RESULT');

    mgr.destroy();
  });

  it('keeps surviving clues locked and sends crashed players to submit replacement clues (Bash Refill)', () => {
    const mgr = createTestManager();
    const { room, player: p1 } = mgr.createRoom({ socketId: 's1', playerName: 'Guesser', language: 'ar' });
    const j2 = mgr.joinRoom({ roomCode: room.code, socketId: 's2', playerName: 'P2' });
    const j3 = mgr.joinRoom({ roomCode: room.code, socketId: 's3', playerName: 'P3' });
    const j4 = mgr.joinRoom({ roomCode: room.code, socketId: 's4', playerName: 'P4' });
    if (!j2.ok || !j3.ok || !j4.ok) throw new Error('join failed');

    // replaceBashedClues is true by default!
    expect(room.settings.replaceBashedClues).toBe(true);
    mgr.startGame(room.code, p1.id);

    room.currentRound!.secretWord = {
      id: 'ar-penguin',
      word: 'بطريق',
      lang: 'ar',
      category: 'حيوانات',
      difficulty: 'easy',
      forbidden: ['penguin'],
    };

    // P2 & P3 crash on snow; P4 survives with 'بدلة'
    expect(mgr.submitClue(room.code, j2.player.id, 'ثلج').ok).toBe(true);
    expect(mgr.submitClue(room.code, j3.player.id, 'الثلج').ok).toBe(true);
    expect(mgr.submitClue(room.code, j4.player.id, 'بدلة').ok).toBe(true);
    expect(room.phase).toBe('BASH_REVIEW');

    // All clue-givers mark ready -> triggers Refill #1 instead of dropping down to 1 clue!
    mgr.markReviewReady(room.code, j2.player.id);
    mgr.markReviewReady(room.code, j3.player.id);
    mgr.markReviewReady(room.code, j4.player.id);

    expect(room.phase).toBe('CLUE_SUBMISSION');
    expect(room.currentRound!.refillRound).toBe(1);
    expect(room.currentRound!.clues.map((c) => c.rawText)).toEqual(['بدلة']);
    expect(room.currentRound!.previousBashedClues).toHaveLength(2);
    expect(room.currentRound!.pendingRefillSlots.map((s) => s.playerId).sort()).toEqual(
      [j2.player.id, j3.player.id].sort()
    );

    // P4 cannot overwrite their locked surviving clue
    expect(mgr.submitClue(room.code, j4.player.id, 'جديد').errorCode).toBe('SLOT_ALREADY_LOCKED');

    // P2 cannot reuse already-bashed word 'ثلج'
    expect(mgr.submitClue(room.code, j2.player.id, 'ثلج').errorCode).toBe('ALREADY_BASHED_WORD');

    // Guesser still sees zero burnt words during refill (anti-cheat!)
    const guesserMid = projectRoomState(room, p1.id);
    expect(guesserMid.currentRound?.previousBashedClues).toHaveLength(0);
    expect(guesserMid.currentRound?.secretWord).toBeNull();

    // P2 & P3 submit fresh replacement clues -> auto-advance to BASH_REVIEW
    expect(mgr.submitClue(room.code, j2.player.id, 'قطب').ok).toBe(true);
    expect(mgr.submitClue(room.code, j3.player.id, 'طائر').ok).toBe(true);
    expect(room.phase).toBe('BASH_REVIEW');

    // All 3 clues are now VALID -> mark ready -> GUESSING!
    mgr.markReviewReady(room.code, j2.player.id);
    mgr.markReviewReady(room.code, j3.player.id);
    mgr.markReviewReady(room.code, j4.player.id);
    expect(room.phase).toBe('GUESSING');

    const guesserGuessView = projectRoomState(room, p1.id);
    expect(guesserGuessView.currentRound?.clues.map((c) => c.rawText).sort()).toEqual(
      ['بدلة', 'طائر', 'قطب'].sort()
    );
    expect(guesserGuessView.currentRound?.previousBashedClues).toHaveLength(0);

    // Guesser guesses correctly -> ROUND_RESULT reveals final clues + earlier bashed clues!
    expect(mgr.submitGuess(room.code, p1.id, 'بطريق').ok).toBe(true);
    const reveal = projectRoomState(room, p1.id);
    expect(reveal.currentRound?.previousBashedClues).toHaveLength(2);
    expect(reveal.score).toBe(1);

    // Non-host cannot end game, can leave room cleanly, while host can end game mid-match
    expect(mgr.nextRound(room.code, p1.id).ok).toBe(true);
    expect(room.phase).toBe('CLUE_SUBMISSION');
    expect(mgr.endGame(room.code, j2.player.id).errorCode).toBe('HOST_ONLY');

    // Regular player leaves room mid-match -> cleanly removed without crashing the room
    expect(mgr.leaveRoom(room.code, j4.player.id).ok).toBe(true);
    expect(room.players.some((p) => p.id === j4.player.id)).toBe(false);

    expect(mgr.endGame(room.code, p1.id).ok).toBe(true);
    expect(room.phase).toBe('GAME_OVER');

    mgr.destroy();
  });

  it('notifies team on disconnect/reconnect and lets host kick players cleanly mid-match', () => {
    const toasts: string[] = [];
    const kickedSockets: string[] = [];
    const mgr = new RoomManager(
      {
        onRoomUpdated: () => {},
        onToast: (_room, payload) => toasts.push(payload.code),
        onPlayerKicked: (socketId) => kickedSockets.push(socketId),
      },
      false
    );

    const { room, player: host } = mgr.createRoom({ socketId: 's1', playerName: 'Host', language: 'ar' });
    const j2 = mgr.joinRoom({ roomCode: room.code, socketId: 's2', playerName: 'Sara' });
    const j3 = mgr.joinRoom({ roomCode: room.code, socketId: 's3', playerName: 'Omar' });
    const j4 = mgr.joinRoom({ roomCode: room.code, socketId: 's4', playerName: 'Lina' });
    if (!j2.ok || !j3.ok || !j4.ok) throw new Error('join failed');

    mgr.startGame(room.code, host.id);

    // Sara disconnects -> team receives PLAYER_DISCONNECTED toast!
    mgr.handleDisconnect('s2');
    expect(toasts).toContain('PLAYER_DISCONNECTED');
    expect(room.players.find((p) => p.id === j2.player.id)?.connected).toBe(false);

    // Sara reconnects -> team receives PLAYER_RECONNECTED toast!
    const rejoin = mgr.joinRoom({
      roomCode: room.code,
      socketId: 's2-new',
      playerName: 'Sara',
      reconnectToken: j2.player.reconnectToken,
    });
    expect(rejoin.ok).toBe(true);
    expect(toasts).toContain('PLAYER_RECONNECTED');

    // Non-host cannot kick; Host kicks Omar -> Omar's socket notified + PLAYER_KICKED toast
    expect(mgr.kickPlayer(room.code, j2.player.id, j3.player.id).errorCode).toBe('HOST_ONLY');
    expect(mgr.kickPlayer(room.code, host.id, j3.player.id).ok).toBe(true);
    expect(kickedSockets).toContain('s3');
    expect(toasts).toContain('PLAYER_KICKED');
    expect(room.players.some((p) => p.id === j3.player.id)).toBe(false);

    // Session check & abandon (for refresh rejoin prompt)
    expect(mgr.checkSession(room.code, j4.player.reconnectToken).exists).toBe(true);
    mgr.abandonSession(room.code, j4.player.reconnectToken);
    expect(mgr.checkSession(room.code, j4.player.reconnectToken).exists).toBe(false);

    mgr.destroy();
  });

  it('supports 2-player mode (1 guesser + 1 clue-giver) skipping review straight to guessing', () => {
    const mgr = createTestManager();
    const { room, player: p1 } = mgr.createRoom({ socketId: 's1', playerName: 'Guesser', language: 'ar' });
    expect(mgr.startGame(room.code, p1.id).errorCode).toBe('MIN_2_PLAYERS');

    const j2 = mgr.joinRoom({ roomCode: room.code, socketId: 's2', playerName: 'Giver' });
    if (!j2.ok) throw new Error('join failed');

    expect(mgr.startGame(room.code, p1.id).ok).toBe(true);
    expect(room.currentRound!.cluesPerGiver).toBe(2);
    room.currentRound!.secretWord = {
      id: 'ar-coffee',
      word: 'قهوة',
      lang: 'ar',
      category: 'طعام',
      difficulty: 'easy',
      forbidden: ['coffee'],
    };

    expect(mgr.submitClue(room.code, j2.player.id, 'صباح', 0).ok).toBe(true);
    expect(room.phase).toBe('CLUE_SUBMISSION');
    // Second clue advances straight to GUESSING (skips unnecessary solo peer-review!)
    expect(mgr.submitClue(room.code, j2.player.id, 'فنجان', 1).ok).toBe(true);
    expect(room.phase).toBe('GUESSING');

    expect(mgr.submitGuess(room.code, p1.id, 'قهوة').ok).toBe(true);
    expect(room.phase).toBe('ROUND_RESULT');
    expect(room.score).toBe(1);

    mgr.destroy();
  });

  it('auto-hosts and auto-joins Discord Activity participants by instanceId and reconnects by discordUserId', () => {
    const mgr = createTestManager();

    // First Discord user in voice channel automatically hosts a new room
    const first = mgr.joinOrCreateDiscordRoom({
      instanceId: 'discord-inst-abc',
      channelId: 'chan-999',
      socketId: 's-dc-1',
      discordUserId: '111111',
      playerName: 'Khalid',
      avatarUrl: 'https://cdn.discordapp.com/avatars/111111/hash.png',
      language: 'ar',
    });
    expect(first.ok).toBe(true);
    if (!first.ok) throw new Error('expected ok');
    expect(first.created).toBe(true);
    expect(first.player.isHost).toBe(true);
    expect(first.player.avatarUrl).toContain('111111');

    // Second Discord user in same voice channel auto-joins the EXACT same room!
    const second = mgr.joinOrCreateDiscordRoom({
      instanceId: 'discord-inst-abc',
      channelId: 'chan-999',
      socketId: 's-dc-2',
      discordUserId: '222222',
      playerName: 'Sara',
      avatarUrl: 'https://cdn.discordapp.com/avatars/222222/hash.png',
    });
    expect(second.ok).toBe(true);
    if (!second.ok) throw new Error('expected ok');
    expect(second.created).toBe(false);
    expect(second.room.code).toBe(first.room.code);
    expect(second.player.isHost).toBe(false);
    expect(second.room.players).toHaveLength(2);

    // First user disconnects and re-opens the Activity -> reconnects to same player slot!
    mgr.handleDisconnect('s-dc-1');
    const reconnected = mgr.joinOrCreateDiscordRoom({
      instanceId: 'discord-inst-abc',
      channelId: 'chan-999',
      socketId: 's-dc-1-new',
      discordUserId: '111111',
      playerName: 'Khalid',
    });
    expect(reconnected.ok).toBe(true);
    if (!reconnected.ok) throw new Error('expected ok');
    expect(reconnected.player.id).toBe(first.player.id);
    expect(reconnected.room.players).toHaveLength(2);

    mgr.destroy();
  });

  it('keeps the game alive for 60s when a player disconnects, pauses if < 2 connected, resumes on reconnect, and ends only if 1 player remains', async () => {
    const toasts: string[] = [];
    // Use 120ms grace period in test to simulate the 60s per-player reconnect window rapidly
    const mgr = new RoomManager(
      {
        onRoomUpdated: () => {},
        onToast: (_room, payload) => toasts.push(payload.code),
      },
      false,
      1,
      120
    );

    const { room, player: p1 } = mgr.createRoom({ socketId: 's1', playerName: 'Host', language: 'en' });
    const j2 = mgr.joinRoom({ roomCode: room.code, socketId: 's2', playerName: 'Guest' });
    if (!j2.ok) throw new Error('join failed');

    expect(mgr.startGame(room.code, p1.id).ok).toBe(true);
    expect(room.phase).toBe('CLUE_SUBMISSION');

    // Guest disconnects -> game MUST NOT close! Pauses with reconnectDeadline set.
    mgr.handleDisconnect('s2');
    expect(room.phase).toBe('CLUE_SUBMISSION');
    expect(room.pausedForReconnect).toBe(true);
    expect(room.players.find((p) => p.id === j2.player.id)?.reconnectDeadline).toBeGreaterThan(Date.now() - 100);

    // Guest reconnects before timeout -> resumes cleanly without ending game!
    await new Promise((r) => setTimeout(r, 40));
    const rejoin = mgr.joinRoom({
      roomCode: room.code,
      socketId: 's2-back',
      playerName: 'Guest',
      reconnectToken: j2.player.reconnectToken,
    });
    expect(rejoin.ok).toBe(true);
    expect(room.phase).toBe('CLUE_SUBMISSION');
    expect(room.pausedForReconnect).toBe(false);
    expect(room.players.find((p) => p.id === j2.player.id)?.reconnectDeadline).toBeNull();

    // Guest disconnects again and does NOT return within grace window -> removed -> only 1 player remains -> GAME_OVER!
    mgr.handleDisconnect('s2-back');
    expect(room.phase).toBe('CLUE_SUBMISSION');
    expect(room.pausedForReconnect).toBe(true);

    await new Promise((r) => setTimeout(r, 180));
    expect(room.players).toHaveLength(1);
    expect(room.phase).toBe('GAME_OVER');
    expect(toasts).toContain('PLAYER_RECONNECT_TIMEOUT');
    expect(toasts).toContain('INSUFFICIENT_PLAYERS_ENDED');

    mgr.destroy();
  });

  it('gives each disconnected player their own independent grace timer in 3+ player games', async () => {
    const mgr = new RoomManager(
      {
        onRoomUpdated: () => {},
        onToast: () => {},
      },
      false,
      1,
      120
    );

    const { room, player: p1 } = mgr.createRoom({ socketId: 's1', playerName: 'P1', language: 'en' });
    const j2 = mgr.joinRoom({ roomCode: room.code, socketId: 's2', playerName: 'P2' });
    const j3 = mgr.joinRoom({ roomCode: room.code, socketId: 's3', playerName: 'P3' });
    if (!j2.ok || !j3.ok) throw new Error('join failed');

    expect(mgr.startGame(room.code, p1.id).ok).toBe(true);

    // P2 disconnects at t=0 -> 2 connected remain, game does NOT pause
    mgr.handleDisconnect('s2');
    expect(room.pausedForReconnect).toBe(false);
    expect(room.phase).toBe('CLUE_SUBMISSION');

    // P3 disconnects at t=70ms -> only P1 connected, game pauses (does NOT end!)
    await new Promise((r) => setTimeout(r, 70));
    mgr.handleDisconnect('s3');
    expect(room.pausedForReconnect).toBe(true);
    expect(room.phase).toBe('CLUE_SUBMISSION');

    // At t=145ms: P2's 120ms timer expired, P2 removed, BUT P3 still has time left -> game MUST NOT end yet!
    await new Promise((r) => setTimeout(r, 75));
    expect(room.players.some((p) => p.id === j2.player.id)).toBe(false);
    expect(room.players.some((p) => p.id === j3.player.id)).toBe(true);
    expect(room.phase).toBe('CLUE_SUBMISSION');
    expect(room.pausedForReconnect).toBe(true);

    // P3 reconnects before P3's timer expires -> game resumes cleanly with 2 players!
    const rejoin3 = mgr.joinRoom({
      roomCode: room.code,
      socketId: 's3-back',
      playerName: 'P3',
      reconnectToken: j3.player.reconnectToken,
    });
    expect(rejoin3.ok).toBe(true);
    expect(room.phase).toBe('CLUE_SUBMISSION');
    expect(room.pausedForReconnect).toBe(false);
    expect(room.players).toHaveLength(2);

    mgr.destroy();
  });

  it('lets each player add, update, and remove their own personal custom packs in the lobby', () => {
    const mgr = createTestManager();
    const { room, player: host } = mgr.createRoom({ socketId: 's1', playerName: 'Host', language: 'ar' });
    const j2 = mgr.joinRoom({ roomCode: room.code, socketId: 's2', playerName: 'Sara' });
    const j3 = mgr.joinRoom({ roomCode: room.code, socketId: 's3', playerName: 'Omar' });
    if (!j2.ok || !j3.ok) throw new Error('join failed');

    // Non-host player Sara adds her own personal pack
    const addRes = mgr.addCustomPack(room.code, j2.player.id, {
      name: 'أكلات سارة',
      lang: 'ar',
      words: ['كبسة', 'شاورما', 'فلافل'],
      personalPackId: 'pp-sara-1',
    });
    expect(addRes.ok).toBe(true);
    expect(addRes.packId).toBeTruthy();
    expect(room.customPacks).toHaveLength(1);
    expect(room.customPacks[0].ownerId).toBe(j2.player.id);
    expect(room.settings.wordPackIds).toContain(addRes.packId);

    // Re-uploading the same personalPackId updates it in place (no duplicate pack!)
    const updateRes = mgr.addCustomPack(room.code, j2.player.id, {
      name: 'أكلات سارة المحدثة',
      lang: 'ar',
      words: ['كبسة', 'شاورما', 'فلافل', 'مندي'],
      personalPackId: 'pp-sara-1',
    });
    expect(updateRes.ok).toBe(true);
    expect(updateRes.packId).toBe(addRes.packId);
    expect(room.customPacks).toHaveLength(1);
    expect(room.customPacks[0].words).toHaveLength(4);

    // Another non-host player (Omar) CANNOT remove Sara's pack
    expect(mgr.removeCustomPack(room.code, j3.player.id, addRes.packId!).errorCode).toBe('FORBIDDEN');

    // Sara (the owner) CAN remove her own pack
    expect(mgr.removeCustomPack(room.code, j2.player.id, addRes.packId!).ok).toBe(true);
    expect(room.customPacks).toHaveLength(0);
    expect(room.settings.wordPackIds).not.toContain(addRes.packId);

    // Host can also add & remove any pack
    const hostAdd = mgr.addCustomPack(room.code, j2.player.id, {
      name: 'أفلام',
      lang: 'ar',
      words: ['تيتانيك', 'باتمان', 'إنسبشن'],
      personalPackId: 'pp-sara-2',
    });
    expect(hostAdd.ok).toBe(true);
    expect(mgr.removeCustomPack(room.code, host.id, hostAdd.packId!).ok).toBe(true);
    expect(room.customPacks).toHaveLength(0);

    // Host transfer: non-host cannot transfer, cannot transfer to bot, host can transfer to connected human
    expect(mgr.addBot(room.code, host.id).ok).toBe(true);
    const bot = room.players.find((p) => p.isBot)!;
    expect(mgr.transferHost(room.code, j2.player.id, j3.player.id).errorCode).toBe('HOST_ONLY');
    expect(mgr.transferHost(room.code, host.id, bot.id).errorCode).toBe('CANNOT_TRANSFER_TO_BOT');
    expect(mgr.transferHost(room.code, host.id, j2.player.id).ok).toBe(true);
    expect(host.isHost).toBe(false);
    expect(j2.player.isHost).toBe(true);

    mgr.destroy();
  });

  it('changes the secret word when a majority of clue-givers vote to skip it', () => {
    const mgr = createTestManager();
    const { room, player: p1 } = mgr.createRoom({ socketId: 's1', playerName: 'Guesser', language: 'en' });
    const j2 = mgr.joinRoom({ roomCode: room.code, socketId: 's2', playerName: 'G2' });
    const j3 = mgr.joinRoom({ roomCode: room.code, socketId: 's3', playerName: 'G3' });
    const j4 = mgr.joinRoom({ roomCode: room.code, socketId: 's4', playerName: 'G4' });
    if (!j2.ok || !j3.ok || !j4.ok) throw new Error('join failed');

    expect(mgr.startGame(room.code, p1.id).ok).toBe(true);
    const originalWordId = room.currentRound!.secretWord.id;

    // Guesser cannot vote to change the word
    expect(mgr.toggleSkipWordVote(room.code, p1.id).errorCode).toBe('GUESSER_FORBIDDEN');

    // G2 submits a clue then votes (1 of 3 clue-givers -> not yet majority)
    expect(mgr.submitClue(room.code, j2.player.id, 'hint').ok).toBe(true);
    const v1 = mgr.toggleSkipWordVote(room.code, j2.player.id);
    expect(v1.ok).toBe(true);
    expect(v1.changed).toBe(false);
    expect(room.currentRound!.secretWord.id).toBe(originalWordId);
    expect(room.currentRound!.skipWordVotes).toHaveLength(1);

    // G3 also votes (2 of 3 clue-givers -> majority!) -> new secret word drawn & clues cleared!
    const v2 = mgr.toggleSkipWordVote(room.code, j3.player.id);
    expect(v2.ok).toBe(true);
    expect(v2.changed).toBe(true);
    expect(room.currentRound!.secretWord.id).not.toBe(originalWordId);
    expect(room.currentRound!.clues).toHaveLength(0);
    expect(room.currentRound!.skipWordVotes).toHaveLength(0);

    mgr.destroy();
  });

  it('filters secret words strictly by easy, moderate (medium), and hard levels in English and Arabic', () => {
    const mgr = createTestManager();
    const { room, player: host } = mgr.createRoom({ socketId: 's1', playerName: 'Host', language: 'en' });
    const j2 = mgr.joinRoom({ roomCode: room.code, socketId: 's2', playerName: 'Guest' });
    if (!j2.ok) throw new Error('join failed');

    for (const lang of ['en', 'ar'] as const) {
      for (const difficulty of ['easy', 'medium', 'hard'] as const) {
        expect(mgr.returnToLobby(room.code, host.id).ok).toBe(true);
        expect(mgr.updateSettings(room.code, host.id, { language: lang, difficulty }).ok).toBe(true);
        expect(mgr.startGame(room.code, host.id).ok).toBe(true);
        expect(room.currentRound!.secretWord.lang).toBe(lang);
        expect(room.currentRound!.secretWord.difficulty).toBe(difficulty);
      }
    }

    mgr.destroy();
  });
});
