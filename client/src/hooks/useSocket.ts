import { useCallback, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  FlagReason,
  PackLanguage,
  ProjectedRoomState,
  ReactionEvent,
  RoomSettings,
} from '@bashword/shared';
import { sound } from '../lib/sound';
import {
  DiscordParticipant,
  DiscordSession,
  initDiscordActivity,
  isRunningInDiscord,
} from '../lib/discord';

export interface ToastNotice {
  id: string;
  type: 'info' | 'warning' | 'success';
  code: string;
  messageAr: string;
  messageEn: string;
}

interface StoredSession {
  roomCode: string;
  playerName: string;
  reconnectToken: string;
  savedAt?: number;
}

export interface PendingRejoinInfo {
  roomCode: string;
  playerName: string;
  reconnectToken: string;
  phase: string;
  playersCount: number;
}

const SESSION_KEY = 'bashword_session_v1';
const SEEN_WORDS_KEY = 'bashword_seen_words_v1';

function loadSeenWordIds(): string[] {
  try {
    const raw = localStorage.getItem(SEEN_WORDS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function recordSeenWordId(wordId: string) {
  try {
    const list = loadSeenWordIds().filter((id) => id !== wordId);
    list.push(wordId);
    localStorage.setItem(SEEN_WORDS_KEY, JSON.stringify(list.slice(-350)));
  } catch {
    // ignore storage errors
  }
}

function syncRoomCodeInUrl(roomCode: string | null) {
  try {
    const url = new URL(window.location.href);
    if (roomCode) {
      url.searchParams.set('room', roomCode);
    } else {
      url.searchParams.delete('room');
    }
    window.history.replaceState({}, '', url.pathname + url.search + url.hash);
  } catch {
    // ignore history errors
  }
}

const SESSION_TTL_MS = 30 * 60 * 1000;

function saveSession(session: StoredSession | null) {
  try {
    if (!session) {
      sessionStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(SESSION_KEY);
    } else {
      const payload = JSON.stringify({ ...session, savedAt: Date.now() });
      sessionStorage.setItem(SESSION_KEY, payload);
      localStorage.setItem(SESSION_KEY, payload);
    }
  } catch {
    // ignore storage errors
  }
}

function loadSession(): StoredSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (!parsed?.roomCode || !parsed?.reconnectToken) return null;
    if (parsed.savedAt && Date.now() - parsed.savedAt > SESSION_TTL_MS) {
      saveSession(null);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export interface DiscordActivityState {
  inDiscord: boolean;
  loading: boolean;
  error: string | null;
  session: DiscordSession | null;
  participants: DiscordParticipant[];
}

export function useBashwordSocket() {
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState<ProjectedRoomState | null>(null);
  const roomRef = useRef<ProjectedRoomState | null>(null);
  const [pendingRejoin, setPendingRejoin] = useState<PendingRejoinInfo | null>(null);
  const [reactions, setReactions] = useState<ReactionEvent[]>([]);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const prevPhaseRef = useRef<string | null>(null);

  const inDiscord = isRunningInDiscord();
  const [discord, setDiscord] = useState<DiscordActivityState>({
    inDiscord,
    loading: inDiscord,
    error: null,
    session: null,
    participants: [],
  });
  const discordJoinedRef = useRef(false);
  const discordSessionRef = useRef<DiscordSession | null>(null);
  const [discordLeftRoom, setDiscordLeftRoom] = useState(false);
  const discordLeftRef = useRef(false);

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  useEffect(() => {
    discordSessionRef.current = discord.session;
  }, [discord.session]);

  useEffect(() => {
    discordLeftRef.current = discordLeftRoom;
  }, [discordLeftRoom]);

  // Initialize Discord Embedded App SDK automatically when launched inside Discord!
  useEffect(() => {
    if (!inDiscord) return;
    let cancelled = false;

    initDiscordActivity((updatedParticipants) => {
      if (!cancelled) {
        setDiscord((prev) => ({ ...prev, participants: updatedParticipants }));
      }
    })
      .then((session) => {
        if (cancelled) return;
        setDiscord({
          inDiscord: true,
          loading: false,
          error: null,
          session,
          participants: session.participants,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setDiscord({
          inDiscord: true,
          loading: false,
          error: err instanceof Error ? err.message : 'DISCORD_INIT_FAILED',
          session: null,
          participants: [],
        });
      });

    return () => {
      cancelled = true;
    };
  }, [inDiscord]);

  const joinDiscordActivityRoom = useCallback(() => {
    const socket = socketRef.current;
    const session = discordSessionRef.current;
    if (!inDiscord || !socket?.connected || !session) return;

    discordJoinedRef.current = true;
    discordLeftRef.current = false;
    setDiscordLeftRoom(false);
    const savedLocale = localStorage.getItem('bashword_locale') === 'ar' ? 'ar' : 'en';

    socket.emit(
      'room:join_or_create_discord',
      {
        instanceId: session.instanceId,
        channelId: session.channelId,
        discordUserId: session.user.id,
        playerName: session.user.globalName,
        avatarUrl: session.user.avatarUrl,
        language: savedLocale,
      },
      (res: { ok?: boolean; roomCode?: string; reconnectToken?: string; errorCode?: string }) => {
        if (res?.ok && res.roomCode && res.reconnectToken) {
          saveSession({
            roomCode: res.roomCode,
            playerName: session.user.globalName,
            reconnectToken: res.reconnectToken,
          });
          if (!roomRef.current) {
            sound.playPop();
          }
        } else {
          discordJoinedRef.current = false;
        }
      }
    );
  }, [inDiscord]);

  useEffect(() => {
    const socket = io({
      path: inDiscord ? '/.proxy/socket.io' : '/socket.io',
      transports: ['websocket'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 250,
      reconnectionDelayMax: 1500,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      if (inDiscord) {
        // Rebind immediately on every reconnect (including silent Vercel 300s WS recycles!)
        if (!discordLeftRef.current) {
          discordJoinedRef.current = false;
          if (discordSessionRef.current) {
            joinDiscordActivityRoom();
          }
        }
        return;
      }
      const saved = loadSession();
      if (!saved) return;

      // If URL explicitly points to a DIFFERENT room code, don't hijack the user back to an old room
      const urlRoom = new URLSearchParams(window.location.search).get('room')?.trim().toUpperCase();
      if (urlRoom && urlRoom !== saved.roomCode.toUpperCase()) {
        return;
      }

      // Automatically rejoin the active room on refresh or reconnect!
      socket.emit(
        'room:join',
        {
          roomCode: saved.roomCode,
          playerName: saved.playerName,
          reconnectToken: saved.reconnectToken,
        },
        (res: { ok?: boolean; roomCode?: string; reconnectToken?: string }) => {
          if (res?.ok && res.roomCode && res.reconnectToken) {
            saveSession({
              roomCode: res.roomCode,
              playerName: saved.playerName,
              reconnectToken: res.reconnectToken,
            });
            syncRoomCodeInUrl(res.roomCode);
          } else {
            saveSession(null);
            if (roomRef.current) {
              syncRoomCodeInUrl(null);
              setRoom(null);
            }
          }
        }
      );
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('room:state', (nextState: ProjectedRoomState) => {
      const prevPhase = prevPhaseRef.current;
      if (prevPhase && prevPhase !== nextState.phase) {
        if (
          nextState.phase === 'BASH_REVIEW' &&
          (nextState.currentRound?.bashedCount ?? 0) > 0
        ) {
          sound.playBash();
        } else if (nextState.phase === 'ROUND_RESULT') {
          if (nextState.currentRound?.outcome === 'CORRECT') sound.playSuccess();
          else if (nextState.currentRound?.outcome === 'PASSED') sound.playPass();
          else sound.playFail();
        } else if (nextState.phase === 'GUESSING') {
          sound.playPop();
        }
      }
      if (nextState.currentRound?.secretWord?.id) {
        recordSeenWordId(nextState.currentRound.secretWord.id);
      }
      prevPhaseRef.current = nextState.phase;
      setPendingRejoin(null);
      setDiscordLeftRoom(false);
      syncRoomCodeInUrl(nextState.code);
      setRoom(nextState);
    });

    socket.on('reaction:broadcast', (event: ReactionEvent) => {
      sound.playReaction();
      setReactions((prev) => [...prev.slice(-14), event]);
      setTimeout(() => {
        setReactions((prev) => prev.filter((r) => r.id !== event.id));
      }, 2600);
    });

    socket.on(
      'room:kicked',
      (payload: { messageAr: string; messageEn: string }) => {
        saveSession(null);
        syncRoomCodeInUrl(null);
        setPendingRejoin(null);
        if (inDiscord) {
          setDiscordLeftRoom(true);
          discordJoinedRef.current = true;
        }
        setRoom(null);
        prevPhaseRef.current = null;
        sound.playFail();
        const id = `${Date.now()}-${Math.random()}`;
        setToasts((prev) => [
          ...prev,
          {
            id,
            type: 'warning',
            code: 'ROOM_KICKED',
            messageAr: payload?.messageAr || 'تم طردك من الغرفة 🚫',
            messageEn: payload?.messageEn || 'You were kicked from the room 🚫',
          },
        ]);
        setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, 5000);
      }
    );

    socket.on(
      'toast:notice',
      (notice: { type: 'info' | 'warning' | 'success'; code: string; messageAr: string; messageEn: string }) => {
        const id = `${Date.now()}-${Math.random()}`;
        setToasts((prev) => [...prev, { id, ...notice }]);
        setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, 4200);
      }
    );

    return () => {
      socket.disconnect();
    };
  }, [inDiscord]);

  // Auto-host / auto-join the shared Discord Voice Channel room once both Socket & Discord SDK are ready
  useEffect(() => {
    if (!inDiscord || !connected || !discord.session || discordJoinedRef.current || discordLeftRoom) {
      return;
    }
    joinDiscordActivityRoom();
  }, [inDiscord, connected, discord.session, discordLeftRoom, joinDiscordActivityRoom]);

  const openDiscordInvite = useCallback(async () => {
    if (!discord.session?.sdk) return;
    try {
      await discord.session.sdk.commands.openInviteDialog();
    } catch {
      // ignore if dialog not supported in platform
    }
  }, [discord.session]);

  const emitAsync = useCallback(<T = { ok: boolean; errorCode?: string }>(event: string, payload?: unknown) => {
    return new Promise<T>((resolve) => {
      const socket = socketRef.current;
      if (!socket || !socket.connected) {
        resolve({ ok: false, errorCode: 'DISCONNECTED' } as T);
        return;
      }
      socket.emit(event, payload, (res: T) => resolve(res));
    });
  }, []);

  const createRoom = useCallback(
    async (playerName: string, language: PackLanguage, avatarEmoji: string) => {
      const res = await emitAsync<{
        ok: boolean;
        roomCode?: string;
        reconnectToken?: string;
        errorCode?: string;
      }>('room:create', { playerName, language, avatarEmoji });
      if (res.ok && res.roomCode && res.reconnectToken) {
        saveSession({ roomCode: res.roomCode, playerName, reconnectToken: res.reconnectToken });
        syncRoomCodeInUrl(res.roomCode);
        setPendingRejoin(null);
        sound.playPop();
      }
      return res;
    },
    [emitAsync]
  );

  const createSoloWithBots = useCallback(
    async (playerName: string, language: PackLanguage, avatarEmoji: string, botCount = 3) => {
      const res = await emitAsync<{
        ok: boolean;
        roomCode?: string;
        reconnectToken?: string;
        errorCode?: string;
      }>('room:create_solo', { playerName, language, avatarEmoji, botCount });
      if (res.ok && res.roomCode && res.reconnectToken) {
        saveSession({ roomCode: res.roomCode, playerName, reconnectToken: res.reconnectToken });
        syncRoomCodeInUrl(res.roomCode);
        setPendingRejoin(null);
        sound.playPop();
      }
      return res;
    },
    [emitAsync]
  );

  const addBot = useCallback(async () => {
    const res = await emitAsync<{ ok: boolean; errorCode?: string }>('room:add_bot');
    if (res.ok) sound.playPop();
    return res;
  }, [emitAsync]);

  const joinRoom = useCallback(
    async (roomCode: string, playerName: string, avatarEmoji: string) => {
      const res = await emitAsync<{
        ok: boolean;
        roomCode?: string;
        reconnectToken?: string;
        errorCode?: string;
      }>('room:join', { roomCode, playerName, avatarEmoji });
      if (res.ok && res.roomCode && res.reconnectToken) {
        saveSession({ roomCode: res.roomCode, playerName, reconnectToken: res.reconnectToken });
        syncRoomCodeInUrl(res.roomCode);
        setPendingRejoin(null);
        sound.playPop();
      }
      return res;
    },
    [emitAsync]
  );

  const confirmRejoin = useCallback(async () => {
    if (!pendingRejoin) return { ok: false };
    const res = await emitAsync<{
      ok: boolean;
      roomCode?: string;
      reconnectToken?: string;
      errorCode?: string;
    }>('room:join', {
      roomCode: pendingRejoin.roomCode,
      playerName: pendingRejoin.playerName,
      reconnectToken: pendingRejoin.reconnectToken,
    });
    if (res.ok && res.roomCode && res.reconnectToken) {
      saveSession({
        roomCode: res.roomCode,
        playerName: pendingRejoin.playerName,
        reconnectToken: res.reconnectToken,
      });
      syncRoomCodeInUrl(res.roomCode);
      setPendingRejoin(null);
      sound.playPop();
    } else {
      saveSession(null);
      syncRoomCodeInUrl(null);
      setPendingRejoin(null);
    }
    return res;
  }, [emitAsync, pendingRejoin]);

  const declineRejoin = useCallback(() => {
    if (pendingRejoin && socketRef.current?.connected) {
      socketRef.current.emit('room:abandon_session', {
        roomCode: pendingRejoin.roomCode,
        reconnectToken: pendingRejoin.reconnectToken,
      });
    }
    saveSession(null);
    syncRoomCodeInUrl(null);
    setPendingRejoin(null);
  }, [pendingRejoin]);

  const leaveRoom = useCallback(() => {
    saveSession(null);
    syncRoomCodeInUrl(null);
    setPendingRejoin(null);
    if (inDiscord) {
      discordLeftRef.current = true;
      discordJoinedRef.current = true;
      setDiscordLeftRoom(true);
    }
    if (socketRef.current?.connected) {
      socketRef.current.emit('room:leave');
    }
    setRoom(null);
    prevPhaseRef.current = null;
  }, [inDiscord]);

  const updateSettings = useCallback(
    (patch: Partial<RoomSettings>) => emitAsync('room:settings:update', patch),
    [emitAsync]
  );

  const uploadCustomPack = useCallback(
    (name: string, lang: 'ar' | 'en', words: string[], personalPackId?: string) =>
      emitAsync('room:pack:upload', { name, lang, words, personalPackId }),
    [emitAsync]
  );

  const removeCustomPack = useCallback(
    (packId: string) => emitAsync('room:pack:remove', { packId }),
    [emitAsync]
  );

  const kickPlayer = useCallback(
    (playerId: string) => emitAsync('room:kick', { playerId }),
    [emitAsync]
  );

  const transferHost = useCallback(
    (playerId: string) => emitAsync('room:transfer_host', { playerId }),
    [emitAsync]
  );

  const startGame = useCallback(
    () => emitAsync('game:start', { recentlySeenWordIds: loadSeenWordIds() }),
    [emitAsync]
  );

  const submitClue = useCallback(
    async (text: string, slotIndex = 0) => {
      const res = await emitAsync<{ ok: boolean; errorCode?: string }>('clue:submit', {
        text,
        slotIndex,
      });
      if (res.ok) sound.playSubmit();
      return res;
    },
    [emitAsync]
  );

  const toggleClueFlag = useCallback(
    (clueId: string, reason: FlagReason) => {
      sound.playPop();
      return emitAsync('review:toggle_flag', { clueId, reason });
    },
    [emitAsync]
  );

  const markReviewReady = useCallback(() => {
    sound.playPop();
    return emitAsync('review:ready');
  }, [emitAsync]);

  const submitGuess = useCallback(
    (text: string) => emitAsync('guess:submit', { text }),
    [emitAsync]
  );

  const passGuess = useCallback(() => emitAsync('guess:pass'), [emitAsync]);

  const overrideAcceptGuess = useCallback(
    () => emitAsync('guess:override_accept'),
    [emitAsync]
  );

  const nextRound = useCallback(() => emitAsync('round:next'), [emitAsync]);

  const voteSkipWord = useCallback(() => {
    sound.playPop();
    return emitAsync('round:vote_skip_word');
  }, [emitAsync]);

  const endGame = useCallback(() => emitAsync('game:end'), [emitAsync]);

  const returnToLobby = useCallback(() => emitAsync('game:return_lobby'), [emitAsync]);

  const sendReaction = useCallback((emoji: string) => {
    socketRef.current?.emit('reaction:send', { emoji });
  }, []);

  return {
    connected,
    room,
    discord,
    discordLeftRoom,
    rejoinDiscordRoom: joinDiscordActivityRoom,
    openDiscordInvite,
    pendingRejoin,
    reactions,
    toasts,
    createRoom,
    createSoloWithBots,
    addBot,
    joinRoom,
    confirmRejoin,
    declineRejoin,
    leaveRoom,
    updateSettings,
    uploadCustomPack,
    removeCustomPack,
    kickPlayer,
    transferHost,
    startGame,
    submitClue,
    toggleClueFlag,
    markReviewReady,
    submitGuess,
    passGuess,
    overrideAcceptGuess,
    nextRound,
    voteSkipWord,
    endGame,
    returnToLobby,
    sendReaction,
  };
}
