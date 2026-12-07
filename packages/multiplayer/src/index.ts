import { io, type Socket } from 'socket.io-client';
import type { GameMode } from '@poe/shared';

export interface PlayerInputStep {
  dt: number;
  dx: number;
  dz: number;
}

export interface RoomParticipant {
  userId: string;
  username: string;
  avatarId: string;
  ready: boolean;
  score: number;
  attemptsUsed: number;
  connected: boolean;
  isSpectator: boolean;
}

export interface RoomState {
  code: string;
  mode: GameMode;
  isPublic?: boolean;
  status: 'waiting' | 'countdown' | 'playing' | 'finished';
  seed: number;
  toyIds?: string[];
  maxRounds: number;
  currentRound: number;
  timeLimitSec: number;
  countdownSec: number;
  players: RoomParticipant[];
  winnerId?: string | null;
}

export interface MultiplayerEvents {
  onConnect?: () => void;
  onDisconnect?: (reason: string) => void;
  onRoomUpdate?: (room: RoomState) => void;
  onPublicRooms?: (rooms: RoomState[]) => void;
  onMatchMatched?: (room: RoomState) => void;
  onCountdown?: (sec: number) => void;
  onMatchStart?: (room: RoomState) => void;
  onMatchFinish?: (room: RoomState) => void;
  onError?: (message: string) => void;
}

export class MultiplayerClient {
  private socket: Socket | null = null;
  private events: MultiplayerEvents;
  private token: string | null = null;

  constructor(events: MultiplayerEvents = {}) {
    this.events = events;
  }

  public connect(serverUrl: string, token: string): void {
    if (this.socket && this.token === token) return;
    this.disconnect();
    this.token = token;
    this.socket = io(serverUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 8,
      reconnectionDelay: 1000,
    });

    this.socket.on('connect', () => this.events.onConnect?.());
    this.socket.on('disconnect', (r) => this.events.onDisconnect?.(r));
    this.socket.on('room:update', (room: RoomState) => this.events.onRoomUpdate?.(room));
    this.socket.on('lobby:rooms', (rooms: RoomState[]) => this.events.onPublicRooms?.(rooms));
    this.socket.on('match:found', (room: RoomState) => this.events.onMatchMatched?.(room));
    this.socket.on('match:countdown', (sec: number) => this.events.onCountdown?.(sec));
    this.socket.on('match:start', (room: RoomState) => this.events.onMatchStart?.(room));
    this.socket.on('match:finish', (room: RoomState) => this.events.onMatchFinish?.(room));
    this.socket.on('error:msg', (msg: string) => this.events.onError?.(msg));
    this.socket.on('connect_error', (err) => this.events.onError?.(err.message));
  }

  public quickMatch(mode: GameMode = 'multiplayer_quick'): void {
    this.socket?.emit('matchmaking:join', { mode });
  }

  public listPublicRooms(): void {
    this.socket?.emit('lobby:list');
  }

  public cancelMatchmaking(): void {
    this.socket?.emit('matchmaking:leave');
  }

  public createPrivateRoom(mode: GameMode = 'friend_challenge', isPublic = false): void {
    this.socket?.emit('room:create', { mode, isPublic });
  }

  public joinRoom(code: string, asSpectator = false): void {
    this.socket?.emit('room:join', { code: code.trim().toUpperCase(), asSpectator });
  }

  public leaveRoom(): void {
    this.socket?.emit('room:leave');
  }

  public setReady(ready: boolean): void {
    this.socket?.emit('room:ready', { ready });
  }

  public submitAttemptInputs(
    roomCode: string,
    attemptSeq: number,
    inputs: PlayerInputStep[],
    grabAfterSec: number
  ): void {
    this.socket?.emit('match:attempt', { roomCode, attemptSeq, inputs, grabAfterSec });
  }

  public submitAttemptResult(roomCode: string, _caughtToyId: string | null, attemptSeq: number): void {
    this.submitAttemptInputs(roomCode, attemptSeq, [], 0.5);
  }

  public requestRematch(roomCode: string): void {
    this.socket?.emit('room:rematch', { roomCode });
  }

  public disconnect(): void {
    this.socket?.disconnect();
    this.socket = null;
    this.token = null;
  }

  public isConnected(): boolean {
    return Boolean(this.socket?.connected);
  }
}
