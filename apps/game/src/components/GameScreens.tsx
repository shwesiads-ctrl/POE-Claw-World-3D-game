import React, { useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  Bug,
  CheckCircle2,
  Coins,
  Crown,
  Download,
  FileText,
  Gamepad2,
  Gift,
  Globe,
  HelpCircle,
  Lock,
  Palette,
  Play,
  Settings,
  Shield,
  ShoppingBag,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  User,
  Users,
  WifiOff,
  Wrench,
} from 'lucide-react';
import {
  ACHIEVEMENTS,
  APP_VERSION,
  LEVELS,
  MACHINE_SKINS,
  MACHINE_UPGRADES,
  MACHINE_VARIANTS,
  MISSIONS,
  TOY_CATALOG,
  getRankTier,
  t,
  type AppLanguage,
  type GraphicsQuality,
  type MachineSkinId,
  type MachineVariantId,
  type ToyRarity,
} from '@poe/shared';
import { detectGpuRenderer } from '@poe/game-engine/quality';
import type { RoomState } from '@poe/multiplayer';
import { connectMp, mpClient } from '../lib/mpClient';
import { getToyCollectionPct, useGameStore } from '../store/gameStore';

const WORLD_META: Array<{ id: 1 | 2 | 3 | 4 | 5; name: string; range: string; accent: string }> = [
  { id: 1, name: 'Toy Land', range: 'Levels 1–10', accent: '#ff74bc' },
  { id: 2, name: 'Candy Arcade', range: 'Levels 11–25', accent: '#ffd447' },
  { id: 3, name: 'Neon Arcade', range: 'Levels 26–50', accent: '#48d7ff' },
  { id: 4, name: 'Golden Arcade', range: 'Levels 51–75', accent: '#f59e0b' },
  { id: 5, name: 'Galaxy Arcade', range: 'Levels 76–100', accent: '#a855f7' },
];

export const SplashScreen: React.FC = () => {
  const { save, setScreen, startGameplay } = useGameStore();
  const lang = save.settings.language || 'en';
  return (
    <div className={`splash-screen ${save.settings.reducedMotion ? 'reduced-motion' : ''}`}>
      <div className="splash-card">
        <div className="splash-mascot-ring">
          <img src="/textures/mascot_face_albedo.png" alt="POE Bear Mascot" className="splash-mascot-img" />
        </div>
        <div className="splash-badge">REALISTIC ARCADE SIMULATOR · v0.6.1</div>
        <h1>{t(lang, 'title')}</h1>
        <p>{t(lang, 'subtitle')}</p>
        <div className="splash-actions">
          <button className="primary-btn lg pulse-cta" onClick={() => setScreen('play')}>
            <Play size={20} /> {t(lang, 'enterArcade')}
          </button>
          <button
            className="secondary-btn lg"
            onClick={() => startGameplay('level', save.highestUnlockedLevel)}
          >
            {t(lang, 'continueCampaign')} (Lv.{save.highestUnlockedLevel})
          </button>
          <button className="secondary-btn lg" onClick={() => setScreen('menu')}>
            {t(lang, 'mainMenu')}
          </button>
        </div>
        <small className="virtual-disclaimer">
          100% Virtual Coins & Collectible Plushies · No Real-Money Gambling
        </small>
      </div>
    </div>
  );
};

const TopNavShell: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => {
  const { save, setScreen } = useGameStore();
  const rank = getRankTier(save.rankPoints);
  return (
    <div className="menu-page">
      <header className="menu-topbar">
        <button className="back-pill" onClick={() => setScreen('menu')}>
          ← Main Menu
        </button>
        <h2>{title}</h2>
        <div className="topbar-stats">
          <span className="stat-chip" style={{ borderColor: rank.color }}>
            <Crown size={14} /> {rank.tier} ({save.rankPoints})
          </span>
          <span className="stat-chip">
            <Sparkles size={14} /> Lv.{save.level}
          </span>
          <span className="stat-chip coin">
            <Coins size={14} /> {save.coins}
          </span>
        </div>
      </header>
      <div className="menu-content">{children}</div>
    </div>
  );
};

export const MainMenuScreen: React.FC = () => {
  const { save, authToken, setScreen, startGameplay, claimDailyReward } = useGameStore();
  const [dailyNotice, setDailyNotice] = useState<string | null>(null);
  const [modalView, setModalView] = useState<'none' | 'tutorial' | 'legal' | 'feedback'>('none');
  const [fbCategory, setFbCategory] = useState('bug');
  const [fbSubject, setFbSubject] = useState('');
  const [fbMessage, setFbMessage] = useState('');
  const [fbStatus, setFbStatus] = useState('');
  const [tipDismissed, setTipDismissed] = useState(() => localStorage.getItem('poe_tutorial_seen') === '1');
  const collectionPct = getToyCollectionPct(save.collection);
  const rank = getRankTier(save.rankPoints);
  const lang = save.settings.language || 'en';
  const skinCfg = MACHINE_SKINS[save.selectedSkin];

  const submitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) {
      localStorage.setItem('poe_last_feedback_draft', JSON.stringify({ fbCategory, fbSubject, fbMessage, at: Date.now() }));
      setFbStatus('Saved feedback draft locally. Sign in via Profile to submit directly to Support Tickets.');
      return;
    }
    const res = await fetch('/api/tickets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ category: fbCategory, subject: fbSubject, message: fbMessage }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setFbStatus(`Submitted ticket #${data.id}. Thank you for helping improve POE Claw World 3D!`);
      setFbSubject('');
      setFbMessage('');
    } else {
      setFbStatus(data.error || 'Could not submit feedback right now.');
    }
  };

  return (
    <div className="menu-page">
      <header className="menu-topbar">
        <div className="brand-title">
          <Gamepad2 size={24} className="brand-icon" />
          <div>
            <h1>{t(lang, 'title')}</h1>
            <small>v{APP_VERSION} · {save.username}</small>
          </div>
        </div>
        <div className="topbar-stats">
          <button
            className="stat-chip clickable"
            onClick={() => {
              const res = claimDailyReward();
              setDailyNotice(
                res.ok ? `Claimed +${res.coins} Daily Bonus Coins!` : 'Daily reward already claimed today.'
              );
            }}
          >
            <Gift size={14} /> Daily Bonus
          </button>
          <span className="stat-chip" style={{ borderColor: rank.color }}>
            <Crown size={14} /> {rank.tier}
          </span>
          <span className="stat-chip">
            <Sparkles size={14} /> Lv.{save.level} ({save.xp} XP)
          </span>
          <span className="stat-chip coin">
            <Coins size={14} /> {save.coins}
          </span>
        </div>
      </header>

      {dailyNotice && <div className="notice-banner">{dailyNotice}</div>}

      <div className="menu-showcase-layout">
        {/* Commercial Arcade Cabinet Showcase Hero */}
        <section className="cabinet-hero-card" style={{ borderColor: skinCfg.neonHex }}>
          <div className="cabinet-hero-visual" style={{ boxShadow: `0 0 60px ${skinCfg.glowRgba}` }}>
            <img src="/textures/marquee_neon_sign.png" alt="POE Claw World Neon" className="hero-marquee-img" />
            <div className="hero-cabinet-badge" style={{ background: skinCfg.shellHex }}>
              <img src="/textures/mascot_face_albedo.png" alt="Mascot" />
              <div>
                <strong>{skinCfg.name}</strong>
                <small>3-Finger Mechanical Claw · Rapier 3D</small>
              </div>
            </div>
            <div className="hero-cta-row">
              <button className="primary-btn lg pulse-cta" onClick={() => startGameplay('classic')}>
                <Play size={20} /> {t(lang, 'enterArcade')}
              </button>
              <button
                className="secondary-btn lg"
                onClick={() => startGameplay('level', save.highestUnlockedLevel)}
              >
                {t(lang, 'continueCampaign')} · Lv.{save.highestUnlockedLevel}
              </button>
            </div>
          </div>

          <div className="mode-cards compact">
            <button className="mode-card" onClick={() => setScreen('worlds')}>
              <Globe size={18} />
              <div>
                <strong>100-Level Campaign</strong>
                <small>5 Worlds · Stage {save.highestUnlockedLevel}/100</small>
              </div>
            </button>
            <button className="mode-card" onClick={() => startGameplay('practice')}>
              <Sparkles size={18} />
              <div>
                <strong>{t(lang, 'practice')}</strong>
                <small>Free plays · Practice timing</small>
              </div>
            </button>
            <button className="mode-card" onClick={() => startGameplay('time_attack')}>
              <Award size={18} />
              <div>
                <strong>Time Attack</strong>
                <small>18s rapid precision</small>
              </div>
            </button>
            <button className="mode-card" onClick={() => startGameplay('target_toy')}>
              <Trophy size={18} />
              <div>
                <strong>Target Toy</strong>
                <small>Priority plush hunt</small>
              </div>
            </button>
            <button className="mode-card" onClick={() => startGameplay('survival')}>
              <Shield size={18} />
              <div>
                <strong>Survival</strong>
                <small>1-miss streak</small>
              </div>
            </button>
            <button className="mode-card competitive" onClick={() => setScreen('arena')}>
              <Swords size={18} />
              <div>
                <strong>{t(lang, 'arena')}</strong>
                <small>1v1 · Ranked · Tournaments</small>
              </div>
            </button>
          </div>
        </section>

        <nav className="menu-tiles">
          <button className="nav-tile" onClick={() => setScreen('machines')}>
            <Palette size={20} />
            <span>Machine Skins</span>
            <small>{skinCfg.name}</small>
          </button>
          <button className="nav-tile" onClick={() => setScreen('collection')}>
            <Sparkles size={20} />
            <span>{t(lang, 'collection')}</span>
            <small>{collectionPct}% ({Object.keys(save.collection).length}/{TOY_CATALOG.length})</small>
          </button>
          <button className="nav-tile" onClick={() => setScreen('shop')}>
            <ShoppingBag size={20} />
            <span>{t(lang, 'shop')}</span>
            <small>Skins & Upgrades</small>
          </button>
          <button className="nav-tile" onClick={() => setScreen('inventory')}>
            <Wrench size={20} />
            <span>Inventory & Stats</span>
            <small>{save.wins} Wins</small>
          </button>
          <button className="nav-tile" onClick={() => setScreen('achievements')}>
            <Award size={20} />
            <span>Missions & Badges</span>
            <small>Daily & Weekly</small>
          </button>
          <button className="nav-tile" onClick={() => setScreen('leaderboard')}>
            <Trophy size={20} />
            <span>{t(lang, 'leaderboard')}</span>
            <small>8 Rank Tiers</small>
          </button>
          <button className="nav-tile" onClick={() => setScreen('friends')}>
            <Users size={20} />
            <span>Friends</span>
            <small>Online Presence</small>
          </button>
          <button className="nav-tile" onClick={() => setScreen('profile')}>
            <User size={20} />
            <span>{t(lang, 'profile')}</span>
            <small>{save.username}</small>
          </button>
          <button className="nav-tile" onClick={() => setScreen('settings')}>
            <Settings size={20} />
            <span>{t(lang, 'settings')}</span>
            <small>Graphics · EN/MY</small>
          </button>
          <button className="nav-tile" onClick={() => setModalView('tutorial')}>
            <HelpCircle size={20} />
            <span>How to Play</span>
            <small>Controls & Physics Guide</small>
          </button>
          <button className="nav-tile" onClick={() => setModalView('legal')}>
            <FileText size={20} />
            <span>Legal & Beta Info</span>
            <small>Terms · Privacy · Notes</small>
          </button>
          <button className="nav-tile" onClick={() => setModalView('feedback')}>
            <Bug size={20} />
            <span>Report Bug / Feedback</span>
            <small>Send to Dev Team</small>
          </button>
        </nav>
      </div>

      {!tipDismissed && (
        <div className="notice-banner" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
          <span>First time here? Insert a virtual coin, steer with WASD/Arrows or Touch Joystick, and hit GRAB before the timer runs out. All coins are 100% virtual.</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="secondary-btn" onClick={() => setModalView('tutorial')}>Open Guide</button>
            <button
              className="secondary-btn"
              onClick={() => {
                localStorage.setItem('poe_tutorial_seen', '1');
                setTipDismissed(true);
              }}
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {modalView !== 'none' && (
        <div className="modal-backdrop">
          <div className="outcome-modal" style={{ maxWidth: 620, textAlign: 'left' }}>
            {modalView === 'tutorial' && (
              <>
                <h2><BookOpen size={20} /> Arcade Claw Guide (Physics & Controls)</h2>
                <ul style={{ lineHeight: 1.6, paddingLeft: 18 }}>
                  <li><strong>Step 1 — Insert Virtual Coin:</strong> Free in Practice mode; 5–20 virtual coins per Arcade cabinet.</li>
                  <li><strong>Step 2 — Position & Orbit:</strong> Move the gantry with WASD / Arrow keys / On-screen Joystick, and orbit cameras or switch to Top View (`roof_batch` cutaway) for exact alignment.</li>
                  <li><strong>Step 3 — Drop & Physical Grip:</strong> Press Space or GRAB to descend. The 3-finger claw grips based on physical center-of-mass, plush friction, and cabinet grip rating.</li>
                  <li><strong>Step 4 — Chute Collection:</strong> Prizes only count when they physically drop through the lower prize chute sensor.</li>
                </ul>
              </>
            )}
            {modalView === 'legal' && (
              <>
                <h2><FileText size={20} /> Terms, Privacy Policy & Public Beta Notes</h2>
                <p><strong>Virtual Economy Disclaimer:</strong> All coins, plush prizes, trophies, and leaderboard ranks in POE Claw World 3D are strictly virtual, non-monetary, non-transferable, and have no cash or real-world prize value.</p>
                <p><strong>Privacy & Data Control:</strong> Guest progress is stored locally in your browser (`localStorage`). Signed-in accounts can export all server data as JSON or permanently delete their account under Profile & Settings.</p>
                <p><strong>Community Guidelines:</strong> Fair play is enforced by server-authoritative Rapier 3D simulation. Cheating, input tampering, or abusive reports result in automatic rejection and staff moderation.</p>
                <p><strong>Known Scope Notes (v{APP_VERSION}):</strong> Hardware WebGL acceleration yields the smoothest 3D performance; use Ultra Low preset on CPU/software renderers. Physical GPU/mobile device verification continues across target browsers.</p>
              </>
            )}
            {modalView === 'feedback' && (
              <>
                <h2><Bug size={20} /> Beta Bug Report & Feedback</h2>
                <form onSubmit={submitFeedback} className="auth-form">
                  <select value={fbCategory} onChange={(e) => setFbCategory(e.target.value)}>
                    <option value="bug">Bug Report</option>
                    <option value="physics">Claw / Physics Feedback</option>
                    <option value="ui">UI / Mobile Layout</option>
                    <option value="suggestion">Feature Suggestion</option>
                  </select>
                  <input placeholder="Short summary (min 3 chars)" value={fbSubject} onChange={(e) => setFbSubject(e.target.value)} minLength={3} required />
                  <textarea
                    rows={4}
                    placeholder="Steps to reproduce or feedback..."
                    value={fbMessage}
                    onChange={(e) => setFbMessage(e.target.value)}
                    minLength={5}
                    required
                    style={{ width: '100%', padding: 10, borderRadius: 8, background: 'rgba(15,17,23,0.8)', color: '#fff', border: '1px solid rgba(255,255,255,0.2)' }}
                  />
                  <button type="submit" className="primary-btn">Submit Report</button>
                  {fbStatus && <p className="notice-banner">{fbStatus}</p>}
                </form>
              </>
            )}
            <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end' }}>
              <button className="secondary-btn" onClick={() => setModalView('none')}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const WorldsScreen: React.FC = () => {
  const { save, setWorldId, setScreen } = useGameStore();
  return (
    <TopNavShell title="Select Arcade World (100 Levels)">
      <div className="card-grid">
        {WORLD_META.map((w) => {
          const minLvl = w.id === 1 ? 1 : w.id === 2 ? 11 : w.id === 3 ? 26 : w.id === 4 ? 51 : 76;
          const unlocked = save.highestUnlockedLevel >= minLvl;
          return (
            <div key={w.id} className={`arcade-card ${unlocked ? '' : 'locked'}`}>
              <div className="world-stripe" style={{ background: w.accent }} />
              <h3>
                World {w.id} — {w.name}
              </h3>
              <p>{w.range}</p>
              <button
                className="primary-btn"
                disabled={!unlocked}
                onClick={() => {
                  setWorldId(w.id);
                  setScreen('levels');
                }}
              >
                {unlocked ? 'Open World' : `Reach Level ${minLvl}`}
              </button>
            </div>
          );
        })}
      </div>
    </TopNavShell>
  );
};

export const LevelsScreen: React.FC = () => {
  const { selectedWorldId, save, startGameplay, setScreen } = useGameStore();
  const worldLevels = LEVELS.filter((l) => l.worldId === selectedWorldId);
  return (
    <TopNavShell title={`World ${selectedWorldId} — ${worldLevels[0]?.worldName ?? ''}`}>
      <div className="sub-actions">
        <button className="secondary-btn" onClick={() => setScreen('worlds')}>
          ← Switch World
        </button>
      </div>
      <div className="levels-grid">
        {worldLevels.map((lvl) => {
          const unlocked = lvl.id <= save.highestUnlockedLevel;
          const stars = save.levelStars[lvl.id] ?? 0;
          return (
            <button
              key={lvl.id}
              className={`level-cell ${unlocked ? '' : 'locked'}`}
              disabled={!unlocked}
              onClick={() => startGameplay('level', lvl.id)}
            >
              <span className="lvl-num">Lv.{lvl.id}</span>
              <small>{lvl.difficulty}</small>
              <div className="lvl-stars">
                {unlocked ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : <Lock size={14} />}
              </div>
            </button>
          );
        })}
      </div>
    </TopNavShell>
  );
};

export const MachinesScreen: React.FC = () => {
  const { save, selectSkin, selectMachineType, buySkin, setScreen } = useGameStore();
  const activeVar = save.selectedMachineType || 'classic_three_finger';
  return (
    <TopNavShell title="Arcade Lobby — Machines & Skins">
      <h3>1. Select Claw Machine Variant</h3>
      <div className="card-grid" style={{ marginBottom: 24 }}>
        {(Object.keys(MACHINE_VARIANTS) as MachineVariantId[]).map((vid) => {
          const v = MACHINE_VARIANTS[vid];
          const unlocked = save.level >= v.unlockLevel;
          const active = activeVar === vid;
          return (
            <div key={vid} className={`arcade-card ${active ? 'selected' : ''} ${unlocked ? '' : 'locked'}`}>
              <span className="rarity-pill">{v.difficulty.toUpperCase()} · {v.coinCost} COINS</span>
              <h3>{v.name}</h3>
              <p>{v.description}</p>
              <small>
                Claw {v.clawScale}× · Grip {Math.round(v.gripMultiplier * 100)}% · Timer {v.timeLimitSec}s
              </small>
              <button
                className="primary-btn"
                disabled={!unlocked}
                onClick={() => {
                  selectMachineType(vid);
                  setScreen('play');
                }}
              >
                {!unlocked ? `Unlocks Lv.${v.unlockLevel}` : active ? 'Equipped · Enter Cabinet' : 'Select & Play'}
              </button>
            </div>
          );
        })}
      </div>

      <h3>2. Select Cabinet Edition Skin (6 Realistic Designs)</h3>
      <div className="card-grid">
        {(Object.keys(MACHINE_SKINS) as MachineSkinId[]).map((sid) => {
          const skin = MACHINE_SKINS[sid];
          const owned = save.unlockedSkins.includes(sid);
          const active = save.selectedSkin === sid;
          return (
            <div key={sid} className={`arcade-card ${active ? 'selected' : ''}`}>
              <div className="skin-swatch" style={{ background: skin.shellHex, boxShadow: `0 0 22px ${skin.neonHex}` }} />
              <h3>{skin.name}</h3>
              <p>{owned ? 'Unlocked · Cosmetic only (fair physics)' : `${skin.unlockCost} Virtual Coins`}</p>
              {owned ? (
                <button
                  className="primary-btn"
                  onClick={() => {
                    selectSkin(sid);
                    setScreen('play');
                  }}
                >
                  {active ? 'Equipped · Play' : 'Equip & Play'}
                </button>
              ) : (
                <button className="secondary-btn" onClick={() => buySkin(sid)}>
                  Unlock ({skin.unlockCost})
                </button>
              )}
            </div>
          );
        })}
      </div>
    </TopNavShell>
  );
};

export const CollectionScreen: React.FC = () => {
  const { save } = useGameStore();
  const [filter, setFilter] = useState<'all' | ToyRarity>('all');
  const pct = getToyCollectionPct(save.collection);
  const filtered = filter === 'all' ? TOY_CATALOG : TOY_CATALOG.filter((t) => t.rarity === filter);

  return (
    <TopNavShell title={`Plush Toy Collection (${Object.keys(save.collection).length}/${TOY_CATALOG.length} · ${pct}%)`}>
      <div className="sub-actions">
        {(['all', 'common', 'uncommon', 'rare', 'epic', 'legendary', 'seasonal'] as const).map((r) => (
          <button
            key={r}
            className={filter === r ? 'primary-btn' : 'secondary-btn'}
            onClick={() => setFilter(r)}
          >
            {r.toUpperCase()}
          </button>
        ))}
      </div>
      <div className="card-grid">
        {filtered.map((toy) => {
          const count = save.collection[toy.id] ?? 0;
          return (
            <div key={toy.id} className={`arcade-card ${count > 0 ? '' : 'dim'}`}>
              <div className="toy-dot" style={{ background: toy.primaryHex }} />
              <h3>{toy.name}</h3>
              <span className={`rarity-pill ${toy.rarity}`}>{toy.rarity.toUpperCase()}</span>
              <p>
                Weight: {toy.massKg}kg · Value: {toy.coinValue} coins
              </p>
              <strong>{count > 0 ? `Owned: ×${count}` : 'Not Caught Yet'}</strong>
            </div>
          );
        })}
      </div>
    </TopNavShell>
  );
};

export const ShopScreen: React.FC = () => {
  const { save, buyUpgrade, buySkin, selectSkin } = useGameStore();
  return (
    <TopNavShell title="Virtual Shop & Machine Upgrades">
      <p className="section-note">
        Note: Machine upgrades enhance single-player cabinets only and are disabled in Ranked / 1v1 Multiplayer.
      </p>
      <div className="card-grid">
        {MACHINE_UPGRADES.map((u) => {
          const lvl = save.upgrades[u.id] ?? 0;
          const cost = u.baseCost * (lvl + 1);
          const maxed = lvl >= u.maxLevel;
          return (
            <div key={u.id} className="arcade-card">
              <h3>{u.name}</h3>
              <p>{u.description}</p>
              <strong>
                Level {lvl}/{u.maxLevel}
              </strong>
              <button
                className="primary-btn"
                disabled={maxed || save.coins < cost}
                onClick={() => buyUpgrade(u.id)}
              >
                {maxed ? 'Maxed Out' : `Upgrade · ${cost} Coins`}
              </button>
            </div>
          );
        })}
        {(Object.keys(MACHINE_SKINS) as MachineSkinId[]).map((sid) => {
          const skin = MACHINE_SKINS[sid];
          const owned = save.unlockedSkins.includes(sid);
          return (
            <div key={sid} className="arcade-card">
              <div className="skin-swatch" style={{ background: skin.shellHex }} />
              <h3>{skin.name}</h3>
              <button
                className="secondary-btn"
                onClick={() => (owned ? selectSkin(sid) : buySkin(sid))}
              >
                {owned ? (save.selectedSkin === sid ? 'Equipped' : 'Equip') : `Buy · ${skin.unlockCost} Coins`}
              </button>
            </div>
          );
        })}
      </div>
    </TopNavShell>
  );
};

export const InventoryScreen: React.FC = () => {
  const { save } = useGameStore();
  return (
    <TopNavShell title="Inventory, Statistics & Match History">
      <div className="stats-summary-row">
        <div className="stat-box"><span>Total Wins</span><strong>{save.wins}</strong></div>
        <div className="stat-box"><span>Total Attempts</span><strong>{save.attempts}</strong></div>
        <div className="stat-box"><span>MP Record</span><strong>{save.mpWins}W - {save.mpLosses}L</strong></div>
        <div className="stat-box"><span>Daily Streak</span><strong>{save.dailyStreak} Days</strong></div>
      </div>
      <h3>Recent Play History</h3>
      <div className="history-list">
        {save.history.length === 0 ? (
          <p>No rounds recorded yet.</p>
        ) : (
          save.history.slice(0, 15).map((h, i) => (
            <div key={i} className="history-row">
              <span>{new Date(h.timestamp).toLocaleTimeString()}</span>
              <span>{h.mode.toUpperCase()}{h.levelId ? ` #${h.levelId}` : ''}</span>
              <strong className={h.won ? 'win-text' : 'loss-text'}>{h.won ? 'CAUGHT' : 'MISSED'}</strong>
              <span>+{h.coinsDelta} coins · +{h.xpDelta} XP</span>
            </div>
          ))
        )}
      </div>
    </TopNavShell>
  );
};

export const AchievementsScreen: React.FC = () => {
  const { save, claimMission, claimAchievement } = useGameStore();
  return (
    <TopNavShell title="Daily Missions, Weekly Missions & Achievements">
      <h3>Daily & Weekly Missions</h3>
      <div className="card-grid">
        {MISSIONS.map((m) => {
          const prog = save.missionProgress[m.metric] ?? 0;
          const claimed = save.missionsClaimed.includes(m.id);
          return (
            <div key={m.id} className="arcade-card">
              <span className="rarity-pill">{m.kind.toUpperCase()}</span>
              <h3>{m.title}</h3>
              <p>Progress: {Math.min(prog, m.target)} / {m.target}</p>
              <button
                className="primary-btn"
                disabled={claimed || prog < m.target}
                onClick={() => claimMission(m.id)}
              >
                {claimed ? 'Claimed ✓' : `Claim +${m.rewardCoins} Coins`}
              </button>
            </div>
          );
        })}
      </div>

      <h3 style={{ marginTop: 24 }}>Achievements</h3>
      <div className="card-grid">
        {ACHIEVEMENTS.map((a) => {
          const claimed = save.achievementsClaimed.includes(a.id);
          const val =
            a.metric === 'total_catches'
              ? Object.values(save.collection).reduce((acc, n) => acc + n, 0)
              : a.metric === 'unique_toys'
              ? Object.keys(save.collection).length
              : a.metric === 'level_reached'
              ? save.highestUnlockedLevel
              : a.metric === 'mp_wins'
              ? save.mpWins
              : save.wins;
          return (
            <div key={a.id} className="arcade-card">
              <h3>{a.title}</h3>
              <p>{a.description}</p>
              <small>{Math.min(val, a.target)} / {a.target}</small>
              <button
                className="primary-btn"
                disabled={claimed || val < a.target}
                onClick={() => claimAchievement(a.id)}
              >
                {claimed ? 'Unlocked ✓' : `Claim +${a.rewardCoins} Coins`}
              </button>
            </div>
          );
        })}
      </div>
    </TopNavShell>
  );
};

export const ArenaScreen: React.FC = () => {
  const { authToken, setScreen } = useGameStore();
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [status, setStatus] = useState('Connect online for server-authoritative 1v1, Public Rooms, & Tournaments');
  const [publicRooms, setPublicRooms] = useState<RoomState[]>([]);
  const [tournaments, setTournaments] = useState<Array<{ id: string; name: string; status: string; max_players: number; reward_coins: number }>>([]);

  useEffect(() => {
    fetch('/api/rooms/public')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.rooms) setPublicRooms(d.rooms);
      })
      .catch(() => {});
    fetch('/api/tournaments')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.tournaments) setTournaments(d.tournaments);
      })
      .catch(() => {});
  }, []);

  const ensureSocket = () => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setStatus('Offline mode active — single-player campaign and Practice are available offline; reconnect for online multiplayer.');
      return false;
    }
    if (!authToken) {
      setStatus('Sign in on Player Profile first to enter online multiplayer.');
      return false;
    }
    connectMp(authToken);
    return true;
  };

  return (
    <TopNavShell title="Challenge Arena & Online Multiplayer">
      <p className="section-note">{status}</p>
      <div className="card-grid">
        <div className="arcade-card">
          <h3>Quick Match & Casual 1v1</h3>
          <p>Seeded cabinet physics verified by authoritative Rapier3D server.</p>
          <button
            className="primary-btn"
            onClick={() => {
              if (ensureSocket()) {
                mpClient.quickMatch('multiplayer_quick');
                setStatus('Searching for Quick Match opponent...');
              }
            }}
          >
            Find Quick Match
          </button>
        </div>

        <div className="arcade-card">
          <h3>Ranked 1v1 Competition</h3>
          <p>Upgrades disabled · Climb Bronze → Legend tiers.</p>
          <button
            className="primary-btn"
            onClick={() => {
              if (ensureSocket()) {
                mpClient.quickMatch('ranked');
                setStatus('Queued for Ranked 1v1...');
              }
            }}
          >
            Queue Ranked
          </button>
        </div>

        <div className="arcade-card">
          <h3>Private / Public Room & Spectate</h3>
          <p>Create a room or join with a 6-character code.</p>
          <div className="inline-form">
            <input
              placeholder="ROOM CODE"
              value={roomCodeInput}
              onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
            />
            <button
              className="secondary-btn"
              onClick={() => {
                if (ensureSocket() && roomCodeInput) {
                  mpClient.joinRoom(roomCodeInput, false);
                  setScreen('lobby');
                }
              }}
            >
              Join
            </button>
          </div>
          <div className="inline-form">
            <button
              className="primary-btn"
              onClick={() => {
                if (ensureSocket()) {
                  mpClient.createPrivateRoom('friend_challenge', false);
                  setScreen('lobby');
                }
              }}
            >
              Private Room
            </button>
            <button
              className="secondary-btn"
              onClick={() => {
                if (ensureSocket()) {
                  mpClient.createPrivateRoom('multiplayer_quick', true);
                  setScreen('lobby');
                }
              }}
            >
              Public Room
            </button>
            <button
              className="secondary-btn"
              onClick={() => {
                if (ensureSocket() && roomCodeInput) {
                  mpClient.joinRoom(roomCodeInput, true);
                  setScreen('lobby');
                }
              }}
            >
              Spectate
            </button>
          </div>
        </div>

        <div className="arcade-card">
          <h3>Public Lobby & Tournaments</h3>
          {publicRooms.length > 0 && (
            <div style={{ fontSize: 12 }}>
              <strong>Open Rooms:</strong>
              {publicRooms.map((rm) => (
                <button
                  key={rm.code}
                  className="secondary-btn"
                  style={{ margin: 4 }}
                  onClick={() => {
                    if (ensureSocket()) {
                      mpClient.joinRoom(rm.code, false);
                      setScreen('lobby');
                    }
                  }}
                >
                  Join {rm.code} ({rm.players.length}/2)
                </button>
              ))}
            </div>
          )}
          {tournaments.map((tr) => (
            <div key={tr.id} style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: 8 }}>
              <strong>{tr.name}</strong> · {tr.reward_coins} coins
              <button
                className="secondary-btn"
                style={{ marginTop: 6, width: '100%' }}
                onClick={async () => {
                  if (!authToken) {
                    setStatus('Sign in first to register for tournament.');
                    return;
                  }
                  const res = await fetch(`/api/tournaments/${tr.id}/join`, {
                    method: 'POST',
                    headers: { Authorization: `Bearer ${authToken}` },
                  });
                  const d = await res.json().catch(() => ({}));
                  setStatus(res.ok ? `Registered in ${tr.name}!` : d.error || 'Unable to join');
                }}
              >
                Join Bracket ({tr.status})
              </button>
            </div>
          ))}
        </div>
      </div>
    </TopNavShell>
  );
};

export const LobbyScreen: React.FC = () => {
  const { mpRoom, setScreen, statusBanner } = useGameStore();
  return (
    <TopNavShell title={`Multiplayer Lobby ${mpRoom ? `· Room ${mpRoom.code}` : ''}`}>
      <div className="arcade-card">
        <h3>{mpRoom ? `Mode: ${mpRoom.mode} · Status: ${mpRoom.status}` : 'Waiting for room sync...'}</h3>
        <p role="status">{statusBanner}</p>
        {mpRoom && (
          <div className="history-list">
            {mpRoom.players.map((p) => (
              <div key={p.userId} className="history-row">
                <strong>{p.username} {p.isSpectator ? '(Spectator)' : ''}</strong>
                <span>Score: {p.score}</span>
                <span>{p.ready ? 'READY ✓' : 'Waiting'}</span>
              </div>
            ))}
          </div>
        )}
        <div className="inline-form">
          <button className="primary-btn" onClick={() => mpClient.setReady(true)}>
            Ready Up
          </button>
          {mpRoom?.status === 'finished' && (
            <button className="secondary-btn" onClick={() => mpClient.requestRematch(mpRoom.code)}>
              Rematch
            </button>
          )}
          <button className="danger-btn" onClick={() => { mpClient.leaveRoom(); useGameStore.getState().setMpRoom(null); setScreen('arena'); }}>
            Leave Lobby
          </button>
        </div>
      </div>
    </TopNavShell>
  );
};

export const LeaderboardScreen: React.FC = () => {
  const { save, authToken } = useGameStore();
  const [tab, setTab] = useState<'global' | 'friends' | 'weekly' | 'seasonal' | 'regional'>('global');
  const [rows, setRows] = useState<Array<{ username: string; rankPoints: number; wins: number }>>([]);
  const [seasonMsg, setSeasonMsg] = useState('');

  useEffect(() => {
    fetch(`/api/leaderboard?scope=${tab}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.entries) setRows(d.entries);
      })
      .catch(() => {});
  }, [tab]);

  const fallbackRows = [
    { username: save.username, rankPoints: save.rankPoints, wins: save.wins },
    { username: 'ClawMaster_MM', rankPoints: 2680, wins: 84 },
    { username: 'PlushQueen_YGN', rankPoints: 2140, wins: 61 },
    { username: 'NeonGrip_99', rankPoints: 1750, wins: 45 },
  ];
  const display = rows.length > 0 ? rows : fallbackRows;

  return (
    <TopNavShell title="Rankings & Leaderboards">
      <div className="sub-actions">
        {(['global', 'friends', 'weekly', 'seasonal', 'regional'] as const).map((t) => (
          <button key={t} className={tab === t ? 'primary-btn' : 'secondary-btn'} onClick={() => setTab(t)}>
            {t.toUpperCase()}
          </button>
        ))}
        {authToken && (
          <button
            className="primary-btn"
            onClick={async () => {
              const res = await fetch('/api/leaderboard/season-claim', {
                method: 'POST',
                headers: { Authorization: `Bearer ${authToken}` },
              });
              const d = await res.json().catch(() => ({}));
              setSeasonMsg(res.ok ? `Claimed +${d.rewardCoins} Season Reward Coins!` : d.error || 'Already claimed');
            }}
          >
            Claim Season Reward
          </button>
        )}
      </div>
      {seasonMsg && <p className="notice-banner">{seasonMsg}</p>}
      <div className="history-list">
        {display.map((r, i) => {
          const tier = getRankTier(r.rankPoints);
          return (
            <div key={i} className="history-row">
              <strong>#{i + 1} {r.username}</strong>
              <span style={{ color: tier.color }}>{tier.tier}</span>
              <span>{r.rankPoints} RP · {r.wins} Wins</span>
            </div>
          );
        })}
      </div>
    </TopNavShell>
  );
};

export const FriendsScreen: React.FC = () => {
  const [friendName, setFriendName] = useState('');
  const [msg, setMsg] = useState('');
  const { authToken } = useGameStore();
  return (
    <TopNavShell title="Friends, Presence & Safety">
      <div className="arcade-card">
        <h3>Add Friend / Manage Safety</h3>
        <div className="inline-form">
          <input
            placeholder="Enter player username"
            value={friendName}
            onChange={(e) => setFriendName(e.target.value)}
          />
          <button
            className="primary-btn"
            onClick={async () => {
              if (!authToken) {
                setMsg('Please sign in first to send friend requests.');
                return;
              }
              const res = await fetch('/api/friends/request', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
                body: JSON.stringify({ targetUsername: friendName }),
              });
              const data = await res.json().catch(() => ({}));
              setMsg(data.message || (res.ok ? 'Friend request sent!' : 'Unable to send request.'));
            }}
          >
            Send Request
          </button>
          <button
            className="danger-btn"
            onClick={async () => {
              if (!authToken || !friendName) return;
              await fetch('/api/friends/report', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
                body: JSON.stringify({ targetUsername: friendName, reason: 'User report' }),
              });
              setMsg(`Reported & blocked ${friendName}`);
            }}
          >
            Block & Report
          </button>
        </div>
        {msg && <p>{msg}</p>}
      </div>
    </TopNavShell>
  );
};

export const ProfileScreen: React.FC = () => {
  const { save, authToken, authUser, setAuth, replaceSaveFromCloud } = useGameStore();
  const [mode, setMode] = useState<'login' | 'register' | 'recover'>('login');
  const [username, setUsername] = useState(save.username);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [msg, setMsg] = useState('');

  const handleExportData = async () => {
    let payload: unknown = { exportedAt: new Date().toISOString(), mode: 'guest_local', save };
    if (authToken) {
      const res = await fetch('/api/auth/export', { headers: { Authorization: `Bearer ${authToken}` } });
      if (res.ok) payload = await res.json();
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `poe-claw-world-${save.username}-export.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMsg('Exported your profile & save data JSON.');
  };

  const handleDeleteAccount = async () => {
    if (!authToken || !deletePassword) {
      setMsg('Enter your current password to confirm account deletion.');
      return;
    }
    const res = await fetch('/api/auth/account', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ password: deletePassword }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setAuth(null, null);
      setShowDeleteConfirm(false);
      setDeletePassword('');
      setMsg('Account permanently deleted from server. Local guest save remains available unless cleared.');
    } else {
      setMsg(data.error || 'Could not delete account');
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    const endpoint = mode === 'login' ? '/api/auth/login' : mode === 'register' ? '/api/auth/register' : '/api/auth/recover';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email, password, totpCode, guestSave: save }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.token) {
      setAuth(data.token, data.user);
      if (data.save) replaceSaveFromCloud(data.save);
      setMsg('Signed in & guest progress migrated to cloud!');
    } else {
      setMsg(data.error || data.message || 'Request failed');
    }
  };

  return (
    <TopNavShell title="Player Profile & Cloud Save">
      <div className="card-grid">
        <div className="arcade-card">
          <h3>{authUser ? `Signed in as ${authUser.username}` : `Guest Mode (${save.username})`}</h3>
          <p>Coins: {save.coins} · Level {save.level} · {save.xp} XP</p>
          {authToken ? (
            <div className="inline-form">
              <button
                className="primary-btn"
                onClick={async () => {
                  const res = await fetch('/api/save/sync', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
                    body: JSON.stringify({ save }),
                  });
                  setMsg(res.ok ? 'Cloud save synchronized!' : 'Cloud sync failed');
                }}
              >
                <CheckCircle2 size={16} /> Sync Cloud Save
              </button>
              <button className="secondary-btn" onClick={handleExportData}>
                <Download size={16} /> Export My Data
              </button>
              <button className="danger-btn" onClick={() => setAuth(null, null)}>
                Sign Out
              </button>
              <button className="danger-btn" onClick={() => setShowDeleteConfirm((v) => !v)}>
                <Trash2 size={16} /> Delete Account
              </button>
            </div>
          ) : (
            <form onSubmit={handleAuth} className="auth-form">
              <div className="sub-actions">
                <button type="button" className={mode === 'login' ? 'primary-btn' : 'secondary-btn'} onClick={() => setMode('login')}>Login</button>
                <button type="button" className={mode === 'register' ? 'primary-btn' : 'secondary-btn'} onClick={() => setMode('register')}>Register</button>
                <button type="button" className={mode === 'recover' ? 'primary-btn' : 'secondary-btn'} onClick={() => setMode('recover')}>Recover</button>
              </div>
              {mode === 'register' && (
                <input placeholder="Username" value={username} onChange={(e) => setUsername(e.target.value)} required />
              )}
              <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              {mode !== 'recover' && (
                <input type="password" placeholder="Password (8+ chars)" value={password} onChange={(e) => setPassword(e.target.value)} required />
              )}
              {mode === 'login' && <input placeholder="2FA code (if enabled)" inputMode="numeric" value={totpCode} onChange={(e) => setTotpCode(e.target.value)} />}
              <button type="submit" className="primary-btn">
                {mode === 'login' ? 'Sign In' : mode === 'register' ? 'Create Account & Migrate Guest Save' : 'Send Recovery Email'}
              </button>
            </form>
          )}
          {!authToken && (
            <div style={{ marginTop: 12 }}>
              <button className="secondary-btn" onClick={handleExportData}>
                <Download size={16} /> Export Guest Save JSON
              </button>
            </div>
          )}
          {showDeleteConfirm && authToken && (
            <div style={{ marginTop: 12, padding: 12, borderRadius: 10, border: '1px solid #ef4444', background: 'rgba(239,68,68,0.1)' }}>
              <p style={{ marginTop: 0 }}>Confirm permanent account deletion (cannot be undone):</p>
              <div className="inline-form">
                <input
                  type="password"
                  placeholder="Enter password to confirm"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                />
                <button className="danger-btn" onClick={handleDeleteAccount}>Confirm Delete</button>
              </div>
            </div>
          )}
          {msg && <p className="notice-banner">{msg}</p>}
        </div>
      </div>
    </TopNavShell>
  );
};

export const SettingsScreen: React.FC = () => {
  const { save, authUser, updateSettings, setScreen } = useGameStore();
  const s = save.settings;
  const lang = s.language || 'en';
  const [tab, setTab] = useState<
    'graphics' | 'audio' | 'controls' | 'gameplay' | 'language' | 'accessibility' | 'account' | 'diagnostics'
  >('graphics');
  const [gpuDiag, setGpuDiag] = useState<{ renderer: string; isSoftware: boolean; hardwareAccelerated: boolean } | null>(null);

  useEffect(() => {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    setGpuDiag(detectGpuRenderer(gl));
  }, []);

  const tabs: Array<{ id: typeof tab; label: string }> = [
    { id: 'graphics', label: t(lang, 'graphics') },
    { id: 'audio', label: t(lang, 'audio') },
    { id: 'controls', label: t(lang, 'controls') },
    { id: 'gameplay', label: t(lang, 'gameplay') },
    { id: 'language', label: t(lang, 'language') },
    { id: 'accessibility', label: t(lang, 'accessibility') },
    { id: 'account', label: t(lang, 'account') },
    { id: 'diagnostics', label: t(lang, 'diagnostics') },
  ];

  return (
    <TopNavShell title={t(lang, 'settings')}>
      <div className="settings-layout">
        <div className="settings-tabs">
          {tabs.map((tb) => (
            <button
              key={tb.id}
              className={`settings-tab-btn ${tab === tb.id ? 'active' : ''}`}
              onClick={() => setTab(tb.id)}
            >
              {tb.label}
            </button>
          ))}
        </div>

        <div className="settings-panel arcade-card">
          {tab === 'graphics' && (
            <>
              <h3>Graphics Quality Preset</h3>
              <p className="section-note">
                Ultra Low & Low target integrated Intel HD graphics (no shadow maps, reduced draw calls).
              </p>
              <div className="sub-actions">
                {(['auto', 'ultra_low', 'low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                  <button
                    key={q}
                    className={s.graphicsQuality === q ? 'primary-btn' : 'secondary-btn'}
                    onClick={() => updateSettings({ graphicsQuality: q })}
                  >
                    {q.replace('_', ' ').toUpperCase()}
                  </button>
                ))}
              </div>
            </>
          )}

          {tab === 'audio' && (
            <>
              <h3>Arcade Audio Mixer</h3>
              <div className="settings-sliders">
                <label className="slider-row">
                  <span>Master Volume ({Math.round(s.masterVolume * 100)}%)</span>
                  <input type="range" min={0} max={1} step={0.05} value={s.masterVolume} onChange={(e) => updateSettings({ masterVolume: Number(e.target.value) })} />
                </label>
                <label className="slider-row">
                  <span>Music & Ambience ({Math.round(s.musicVolume * 100)}%)</span>
                  <input type="range" min={0} max={1} step={0.05} value={s.musicVolume} onChange={(e) => updateSettings({ musicVolume: Number(e.target.value) })} />
                </label>
                <label className="slider-row">
                  <span>Sound Effects ({Math.round(s.sfxVolume * 100)}%)</span>
                  <input type="range" min={0} max={1} step={0.05} value={s.sfxVolume} onChange={(e) => updateSettings({ sfxVolume: Number(e.target.value) })} />
                </label>
              </div>
            </>
          )}

          {tab === 'controls' && (
            <>
              <h3>Controls & Input</h3>
              <label className="toggle-row">
                <span>Show On-Screen Virtual Joystick</span>
                <input type="checkbox" checked={s.showVirtualControls} onChange={(e) => updateSettings({ showVirtualControls: e.target.checked })} />
              </label>
              <label className="slider-row">
                <span>Touch Joystick Sensitivity ({(s.joystickSensitivity ?? 1).toFixed(1)}×)</span>
                <input type="range" min={0.5} max={1.5} step={0.1} value={s.joystickSensitivity ?? 1} onChange={(e) => updateSettings({ joystickSensitivity: Number(e.target.value) })} />
              </label>
              <p className="section-note">Keyboard: WASD / Arrows to move · Space to Grab · Esc to Pause · Drag to Orbit</p>
            </>
          )}

          {tab === 'gameplay' && (
            <>
              <h3>Gameplay HUD & Camera</h3>
              <label className="toggle-row">
                <span>Show Performance Overlay during Play</span>
                <input type="checkbox" checked={s.showPerfOverlay} onChange={(e) => updateSettings({ showPerfOverlay: e.target.checked })} />
              </label>
              <label className="toggle-row">
                <span>Camera Follow Claw on Close-up</span>
                <input type="checkbox" checked={s.cameraAutoFollow} onChange={(e) => updateSettings({ cameraAutoFollow: e.target.checked })} />
              </label>
            </>
          )}

          {tab === 'language' && (
            <>
              <h3>Language / ဘာသာစကား</h3>
              <div className="sub-actions">
                {(['en', 'my'] as AppLanguage[]).map((code) => (
                  <button
                    key={code}
                    className={lang === code ? 'primary-btn' : 'secondary-btn'}
                    onClick={() => updateSettings({ language: code })}
                  >
                    {code === 'en' ? 'English' : 'မြန်မာ (Myanmar)'}
                  </button>
                ))}
              </div>
            </>
          )}

          {tab === 'accessibility' && (
            <>
              <h3>Accessibility</h3>
              <label className="toggle-row">
                <span>High-Contrast HUD Badges</span>
                <input type="checkbox" checked={s.highContrastHud} onChange={(e) => updateSettings({ highContrastHud: e.target.checked })} />
              </label>
              <label className="toggle-row">
                <span>Reduced Menu Animations</span>
                <input type="checkbox" checked={s.reducedMotion} onChange={(e) => updateSettings({ reducedMotion: e.target.checked })} />
              </label>
            </>
          )}

          {tab === 'account' && (
            <>
              <h3>Account & Cloud Save</h3>
              <p>Current Profile: <strong>{authUser ? authUser.username : `${save.username} (Guest)`}</strong></p>
              <button className="primary-btn" onClick={() => setScreen('profile')}>
                Manage Account & Cloud Sync
              </button>
            </>
          )}

          {tab === 'diagnostics' && (
            <>
              <h3>WebGL2 & Hardware Diagnostics</h3>
              {gpuDiag && (
                <div className="diag-grid">
                  <div><span>Renderer:</span><strong>{gpuDiag.renderer}</strong></div>
                  <div><span>Hardware Accelerated:</span><strong>{gpuDiag.hardwareAccelerated ? 'YES' : 'NO (Software CPU)'}</strong></div>
                  <div><span>SwiftShader Detected:</span><strong>{gpuDiag.isSoftware ? 'YES — Ultra Low recommended' : 'NO'}</strong></div>
                  <div><span>CPU Threads:</span><strong>{navigator.hardwareConcurrency || 'Unknown'}</strong></div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </TopNavShell>
  );
};
