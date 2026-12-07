import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LEVELS, TOY_CATALOG } from '../../packages/shared/src/index.js';

const storage = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
  removeItem: (key: string) => storage.delete(key),
});
vi.stubGlobal('window', { dispatchEvent: vi.fn() });
const { useGameStore } = await import('../../apps/game/src/store/gameStore.js');
const initial = useGameStore.getState();
const user = (id: string) => ({ id, username: id, email: `${id}@test.local`, role: 'player' as const });

describe('Account save isolation and campaign targets', () => {
  beforeEach(() => { storage.clear(); useGameStore.setState(initial, true); });

  it('isolates guest/account saves and restores lower cloud balances exactly', () => {
    useGameStore.getState().replaceSaveFromCloud({ coins: 9000, collection: { teddy_bear: 3 } });
    useGameStore.getState().setAuth('a', user('account_a'));
    expect(useGameStore.getState().save.coins).toBe(500);
    expect(useGameStore.getState().save.collection).toEqual({});
    useGameStore.getState().replaceSaveFromCloud({ coins: 100, xp: 20 });
    expect(useGameStore.getState().save.coins).toBe(100);
    useGameStore.getState().setAuth(null, null);
    expect(useGameStore.getState().save.coins).toBe(9000);
    useGameStore.getState().setAuth('b', user('account_b'));
    expect(useGameStore.getState().save.coins).toBe(500);
    useGameStore.getState().setAuth('a', user('account_a'));
    expect(useGameStore.getState().save.coins).toBe(100);
    expect(useGameStore.getState().save.collection).toEqual({});
  });

  it('requires target toys to clear a campaign level', () => {
    const level = LEVELS[0];
    const other = TOY_CATALOG.find((toy) => !level.targetToyIds.includes(toy.id))!;
    useGameStore.getState().startGameplay('level', level.id);
    useGameStore.getState().recordAttemptResult([other.id]);
    expect(useGameStore.getState().save.highestUnlockedLevel).toBe(1);
    expect(useGameStore.getState().roundOutcome).toBeNull();
    useGameStore.getState().recordAttemptResult(Array(level.requiredCatches).fill(level.targetToyIds[0]));
    expect(useGameStore.getState().roundOutcome?.won).toBe(true);
    expect(useGameStore.getState().save.highestUnlockedLevel).toBe(2);
  });
});
