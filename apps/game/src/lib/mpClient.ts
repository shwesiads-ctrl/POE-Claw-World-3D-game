import { MultiplayerClient } from '@poe/multiplayer';
import { useGameStore } from '../store/gameStore';

export const mpClient = new MultiplayerClient({
  onRoomUpdate: (room) => useGameStore.getState().setMpRoom(room),
  onMatchMatched: (room) => {
    useGameStore.getState().setMpRoom(room);
    useGameStore.getState().setScreen('lobby');
  },
  onMatchStart: (room) => {
    useGameStore.getState().setMpRoom(room);
    if (room.players.find((p) => p.userId === useGameStore.getState().authUser?.id)?.isSpectator) return;
    useGameStore.getState().startGameplay(room.mode, 1);
  },
  onMatchFinish: (room) => {
    useGameStore.getState().setMpRoom(room);
    const token = useGameStore.getState().authToken;
    if (token) fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } })
      .then(async (res) => {
        if (!res.ok || useGameStore.getState().authToken !== token) return;
        const { user } = await res.json();
        if (useGameStore.getState().authToken !== token) return;
        const state = useGameStore.getState();
        state.replaceSaveFromCloud({ ...state.save, rankPoints: user.rank_points, mpWins: user.mp_wins, mpLosses: user.mp_losses });
      }).catch(() => {});
  },
  onConnect: () => {
    const state = useGameStore.getState();
    if (state.mpRoom) mpClient.joinRoom(state.mpRoom.code, state.mpRoom.players.find((p) => p.userId === state.authUser?.id)?.isSpectator);
  },
  onError: (message) => useGameStore.getState().setStatusBanner(message),
});

window.addEventListener('poe-auth-changed', () => mpClient.disconnect());

export function connectMp(token: string): void {
  mpClient.connect(window.location.origin, token);
}
