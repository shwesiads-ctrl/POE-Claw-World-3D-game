import React, { lazy, Suspense, useEffect, useState } from 'react';
const ArcadeViewport = lazy(() => import('./components/ArcadeViewport').then((mod) => ({ default: mod.ArcadeViewport })));
import {
  AchievementsScreen,
  ArenaScreen,
  CollectionScreen,
  FriendsScreen,
  InventoryScreen,
  LeaderboardScreen,
  LevelsScreen,
  LobbyScreen,
  MachinesScreen,
  MainMenuScreen,
  ProfileScreen,
  SettingsScreen,
  ShopScreen,
  SplashScreen,
  WorldsScreen,
} from './components/GameScreens';
import { useGameStore } from './store/gameStore';

export const App: React.FC = () => {
  const screen = useGameStore((s) => s.screen);
  const [offline, setOffline] = useState(() => (typeof navigator !== 'undefined' ? !navigator.onLine : false));
  const [swReg, setSwReg] = useState<ServiceWorkerRegistration | null>(null);

  useEffect(() => {
    const state = useGameStore.getState();
    if (!state.authToken) return;
    const token = state.authToken;
    fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } })
      .then(async (res) => {
        if (useGameStore.getState().authToken !== token) return;
        if (res.status === 401 || res.status === 403) useGameStore.getState().setAuth(null, null);
        else if (res.ok) {
          const data = await res.json();
          if (useGameStore.getState().authToken === token) useGameStore.getState().setAuth(token, data.user);
        }
      }).catch(() => {});
  }, []);

  useEffect(() => {
    const onOffline = () => setOffline(true);
    const onOnline = () => setOffline(false);
    const onSwUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent<ServiceWorkerRegistration>).detail;
      if (detail) setSwReg(detail);
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    window.addEventListener('poe-sw-update', onSwUpdate);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('poe-sw-update', onSwUpdate);
    };
  }, []);

  const renderScreen = () => {
    switch (screen) {
      case 'splash':
        return <SplashScreen />;
      case 'menu':
        return <MainMenuScreen />;
      case 'play':
        return <ArcadeViewport />;
      case 'worlds':
        return <WorldsScreen />;
      case 'levels':
        return <LevelsScreen />;
      case 'machines':
        return <MachinesScreen />;
      case 'collection':
        return <CollectionScreen />;
      case 'shop':
        return <ShopScreen />;
      case 'inventory':
        return <InventoryScreen />;
      case 'achievements':
        return <AchievementsScreen />;
      case 'arena':
        return <ArenaScreen />;
      case 'lobby':
        return <LobbyScreen />;
      case 'leaderboard':
        return <LeaderboardScreen />;
      case 'friends':
        return <FriendsScreen />;
      case 'profile':
        return <ProfileScreen />;
      case 'settings':
        return <SettingsScreen />;
      default:
        return <MainMenuScreen />;
    }
  };

  return (
    <>
      {offline && (
        <div style={{ background: '#78350f', color: '#fef3c7', textAlign: 'center', fontSize: 12, padding: '4px 10px' }}>
          Offline Mode — Single-player Campaign & Practice run offline; online multiplayer paused until reconnected.
        </div>
      )}
      {swReg && (
        <div style={{ background: '#1e3a8a', color: '#dbeafe', display: 'flex', justifyContent: 'center', gap: 10, alignItems: 'center', fontSize: 12, padding: '5px 10px' }}>
          <span>A new version of POE Claw World 3D is cached.</span>
          <button
            className="primary-btn"
            style={{ padding: '3px 10px', fontSize: 11 }}
            onClick={() => {
              swReg.waiting?.postMessage({ type: 'SKIP_WAITING' });
              window.location.reload();
            }}
          >
            Reload to Update
          </button>
        </div>
      )}
      <Suspense fallback={<div className="loading-overlay" role="status">Loading arcade...</div>}>{renderScreen()}</Suspense>
    </>
  );
};

export default App;
