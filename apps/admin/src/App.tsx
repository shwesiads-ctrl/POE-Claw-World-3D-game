import React, { useEffect, useState } from 'react';

interface AdminUser {
  id: string;
  username: string;
  email: string;
  role: 'owner' | 'admin' | 'moderator' | 'support' | 'player';
  suspended: number;
  warnings?: number;
  coins: number;
  level: number;
  rank_points: number;
}

interface MachineRow {
  id: string;
  name: string;
  variant_id: string;
  skin_id: string;
  coin_cost: number;
  time_limit_sec: number;
  attempt_limit: number;
  grip_force: number;
  speed: number;
  capacity: number;
  active: number;
}

interface ToyRow {
  id: string;
  name: string;
  species_id: string;
  rarity: string;
  mass_kg: number;
  friction: number;
  coin_value: number;
  active: number;
}

interface LevelRow {
  level_num: number;
  world_id: number;
  status: string;
  version: number;
  config_json: string;
}

type AdminTab =
  | 'dashboard'
  | 'players'
  | 'machines'
  | 'toys'
  | 'levels'
  | 'tournaments'
  | 'ledger'
  | 'support'
  | 'settings'
  | 'security';

export const AdminApp: React.FC = () => {
  const [token, setToken] = useState<string | null>(localStorage.getItem('poe_admin_token'));
  const [role, setRole] = useState<string>(localStorage.getItem('poe_admin_role') || '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [needs2fa, setNeeds2fa] = useState(false);
  const [err, setErr] = useState('');
  const [notice, setNotice] = useState('');
  const [dayMode, setDayMode] = useState(false);
  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [search, setSearch] = useState('');

  const [analytics, setAnalytics] = useState<Record<string, number> | null>(null);
  const [settings, setSettings] = useState<Array<{ setting_key: string; setting_value: string }>>([]);
  const [players, setPlayers] = useState<AdminUser[]>([]);
  const [machines, setMachines] = useState<MachineRow[]>([]);
  const [toys, setToys] = useState<ToyRow[]>([]);
  const [levels, setLevels] = useState<LevelRow[]>([]);
  const [ledger, setLedger] = useState<Array<{ id: string; username: string; delta: number; reason: string; created_at: number }>>([]);
  const [reports, setReports] = useState<Array<{ id: string; reporter: string; target: string; reason: string; status: string }>>([]);
  const [tickets, setTickets] = useState<Array<{ id: string; username: string; subject: string; status: string; category: string }>>([]);
  const [logs, setLogs] = useState<Array<{ id: string; actor_id: string; action: string; target_id: string; created_at: number }>>([]);
  const [totpSetup, setTotpSetup] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [totpConfirm, setTotpConfirm] = useState('');

  const [editLevelNum, setEditLevelNum] = useState(1);
  const [editLevelTime, setEditLevelTime] = useState(30);
  const [editLevelReward, setEditLevelReward] = useState(35);
  const [newTourneyName, setNewTourneyName] = useState('');

  const theme = dayMode
    ? { bg: '#f3f4f6', card: '#ffffff', text: '#111827', muted: '#4b5563', border: '#d1d5db' }
    : { bg: '#0f1117', card: '#181b24', text: '#e5e7eb', muted: '#9ca3af', border: '#2b3040' };

  const api = async (url: string, opts: RequestInit = {}) => {
    const res = await fetch(url, {
      ...opts,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(opts.headers || {}),
      },
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || 'Request failed');
    return json;
  };

  const refresh = async () => {
    if (!token) return;
    try {
      const [an, d, p, m, ty, lv, r, tkt] = await Promise.all([
        api('/api/admin/analytics'),
        api('/api/admin/dashboard'),
        api('/api/admin/players'),
        api('/api/admin/machines'),
        api('/api/admin/toys'),
        api('/api/admin/levels'),
        api('/api/admin/reports'),
        api('/api/admin/tickets'),
      ]);
      setAnalytics(an);
      setSettings(d.settings || []);
      setPlayers(p.players || []);
      setMachines(m.machines || []);
      setToys(ty.toys || []);
      setLevels(lv.levels || []);
      setReports(r.reports || []);
      setTickets(tkt.tickets || []);
      if (role === 'owner' || role === 'admin') {
        const [l, led] = await Promise.all([api('/api/admin/audit-logs'), api('/api/admin/ledger')]);
        setLogs(l.logs || []);
        setLedger(led.entries || []);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to load admin data');
    }
  };

  useEffect(() => {
    refresh();
  }, [token]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, totpCode: totpCode || undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.requires2FA) setNeeds2fa(true);
        throw new Error(data.error || 'Login failed');
      }
      if (!['owner', 'admin', 'moderator', 'support'].includes(data.user.role)) {
        throw new Error('Staff role (Owner, Admin, Moderator, or Support) required');
      }
      localStorage.setItem('poe_admin_token', data.token);
      localStorage.setItem('poe_admin_role', data.user.role);
      setToken(data.token);
      setRole(data.user.role);
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : 'Login error');
    }
  };

  if (!token) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 20, background: theme.bg, color: theme.text }}>
        <form onSubmit={handleLogin} style={{ width: 380, background: theme.card, padding: 28, borderRadius: 14, border: `1px solid ${theme.border}` }}>
          <h2 style={{ marginTop: 0 }}>POE Claw World 3D · Staff Console</h2>
          <p style={{ color: theme.muted, fontSize: 13 }}>Owner / Admin / Moderator / Support Authentication</p>
          <input placeholder="Staff Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required style={inpStyle(theme)} />
          <input placeholder="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required style={inpStyle(theme)} />
          {needs2fa && (
            <input placeholder="6-digit 2FA TOTP Code" value={totpCode} onChange={(e) => setTotpCode(e.target.value)} required style={inpStyle(theme)} />
          )}
          {err && <p style={{ color: '#f87171', fontSize: 13 }}>{err}</p>}
          <button type="submit" style={btnStyle}>Sign In to Console</button>
        </form>
      </div>
    );
  }

  const maint = settings.find((s) => s.setting_key === 'maintenance_mode')?.setting_value === 'true';
  const filteredPlayers = players.filter(
    (p) => !search || p.username.toLowerCase().includes(search.toLowerCase()) || p.email.toLowerCase().includes(search.toLowerCase())
  );

  const navItems: Array<{ id: AdminTab; label: string }> = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'players', label: 'Players' },
    { id: 'machines', label: 'Machines' },
    { id: 'toys', label: 'Plush Toys' },
    { id: 'levels', label: 'Level Editor' },
    { id: 'tournaments', label: 'Tournaments' },
    { id: 'ledger', label: 'Coin Ledger' },
    { id: 'support', label: `Support (${(analytics?.openReports ?? 0) + (analytics?.openTickets ?? 0)})` },
    { id: 'settings', label: 'System Settings' },
    { id: 'security', label: 'Security & Backup' },
  ];

  return (
    <div style={{ minHeight: '100vh', display: 'grid', gridTemplateColumns: '230px 1fr', background: theme.bg, color: theme.text }}>
      {/* Responsive Staff Sidebar */}
      <aside style={{ background: theme.card, borderRight: `1px solid ${theme.border}`, padding: 18, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div>
          <strong style={{ fontSize: 16 }}>POE ADMIN v0.8</strong>
          <div style={{ fontSize: 12, color: theme.muted }}>Role: {role.toUpperCase()}</div>
        </div>
        <button style={{ ...btnStyle, background: '#374151' }} onClick={() => setDayMode(!dayMode)}>
          {dayMode ? '🌙 Night Mode' : '☀️ Day Mode'}
        </button>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 8 }}>
          {navItems.map((n) => (
            <button
              key={n.id}
              onClick={() => setTab(n.id)}
              style={{
                ...btnStyle,
                textAlign: 'left',
                background: tab === n.id ? '#e85c98' : 'transparent',
                color: tab === n.id ? '#fff' : theme.text,
                border: `1px solid ${tab === n.id ? 'transparent' : theme.border}`,
              }}
            >
              {n.label}
            </button>
          ))}
        </div>
        <button
          style={{ ...btnStyle, background: '#7f1d1d', marginTop: 'auto' }}
          onClick={() => {
            localStorage.removeItem('poe_admin_token');
            setToken(null);
          }}
        >
          Sign Out
        </button>
      </aside>

      <main style={{ padding: 24, overflowY: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, gap: 12 }}>
          <h1 style={{ margin: 0, fontSize: 22 }}>{navItems.find((x) => x.id === tab)?.label}</h1>
          <input
            placeholder="Search players, logs..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ ...inpStyle(theme), width: 260, marginBottom: 0 }}
          />
        </div>
        {notice && <p style={{ padding: 10, borderRadius: 8, background: 'rgba(16,185,129,0.18)', border: '1px solid #10b981' }}>{notice}</p>}
        {err && <p style={{ padding: 10, borderRadius: 8, background: 'rgba(239,68,68,0.18)', border: '1px solid #ef4444' }}>{err}</p>}

        {tab === 'dashboard' && analytics && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
            <div style={cardStyle(theme)}><span>Total Players</span><h2>{analytics.usersCount}</h2></div>
            <div style={cardStyle(theme)}><span>24h Active (DAU)</span><h2>{analytics.dau}</h2></div>
            <div style={cardStyle(theme)}><span>Online Now</span><h2>{analytics.onlineCount}</h2></div>
            <div style={cardStyle(theme)}><span>Active MP Rooms</span><h2>{analytics.activeRooms}</h2></div>
            <div style={cardStyle(theme)}><span>Completed Matches</span><h2>{analytics.matchesCount}</h2></div>
            <div style={cardStyle(theme)}><span>Coins Issued</span><h2>{analytics.coinsIssued}</h2></div>
            <div style={cardStyle(theme)}><span>Open Reports</span><h2>{analytics.openReports}</h2></div>
            <div style={cardStyle(theme)}><span>Anti-Cheat Alerts</span><h2>{analytics.suspiciousEvents}</h2></div>
          </div>
        )}

        {tab === 'players' && (
          <div style={cardStyle(theme)}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: `1px solid ${theme.border}` }}>
                  <th>Username</th><th>Email</th><th>Role</th><th>Coins</th><th>RP</th><th>Status</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredPlayers.map((p) => (
                  <tr key={p.id} style={{ borderBottom: `1px solid ${theme.border}` }}>
                    <td style={{ padding: '8px 4px' }}>{p.username}</td>
                    <td>{p.email}</td>
                    <td>{p.role}</td>
                    <td>{p.coins}</td>
                    <td>{p.rank_points}</td>
                    <td>{p.suspended ? 'Suspended' : 'Active'}</td>
                    <td style={{ display: 'flex', gap: 6, padding: '6px 0', flexWrap: 'wrap' }}>
                      <button style={btnStyle} onClick={async () => { await api(`/api/admin/players/${p.id}/warn`, { method: 'POST', body: JSON.stringify({ reason: 'Admin warning' }) }); setNotice(`Warned ${p.username}`); refresh(); }}>Warn</button>
                      <button style={btnStyle} onClick={async () => { await api(`/api/admin/players/${p.id}/suspend`, { method: 'POST', body: JSON.stringify({ suspended: !p.suspended }) }); refresh(); }}>{p.suspended ? 'Unsuspend' : 'Suspend'}</button>
                      {(role === 'owner' || role === 'admin') && (
                        <button style={{ ...btnStyle, background: '#0369a1' }} onClick={async () => { await api(`/api/admin/players/${p.id}/coins`, { method: 'POST', body: JSON.stringify({ delta: 100, reason: 'support_grant' }) }); setNotice(`Granted +100 virtual coins to ${p.username}`); refresh(); }}>+100 Coins</button>
                      )}
                      {role === 'owner' && p.role !== 'owner' && (
                        <button style={{ ...btnStyle, background: '#4b5563' }} onClick={async () => { const order = ['player', 'support', 'moderator', 'admin']; const next = order[(order.indexOf(p.role) + 1) % order.length]; await api(`/api/admin/players/${p.id}/role`, { method: 'POST', body: JSON.stringify({ role: next }) }); refresh(); }}>Cycle Role</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'machines' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 12 }}>
            {machines.map((m) => (
              <div key={m.id} style={cardStyle(theme)}>
                <h3>{m.name}</h3>
                <p style={{ fontSize: 13, color: theme.muted }}>Skin: {m.skin_id} · Cost: {m.coin_cost} · Timer: {m.time_limit_sec}s · Grip: {m.grip_force}×</p>
                {(role === 'owner' || role === 'admin') && (
                  <button style={btnStyle} onClick={async () => { await api('/api/admin/machines', { method: 'POST', body: JSON.stringify({ ...m, coin_cost: m.coin_cost + 1, active: Boolean(m.active) }) }); setNotice(`Updated ${m.name}`); refresh(); }}>+1 Coin Cost</button>
                )}
              </div>
            ))}
          </div>
        )}

        {tab === 'toys' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
            {toys.map((t) => (
              <div key={t.id} style={cardStyle(theme)}>
                <strong>{t.name}</strong>
                <div style={{ fontSize: 12, color: theme.muted }}>{t.rarity.toUpperCase()} · {t.mass_kg}kg · {t.coin_value} coins</div>
                {(role === 'owner' || role === 'admin') && (
                  <button style={{ ...btnStyle, marginTop: 8 }} onClick={async () => { await api('/api/admin/toys', { method: 'POST', body: JSON.stringify({ ...t, coin_value: t.coin_value + 2, active: Boolean(t.active) }) }); setNotice(`Updated ${t.name}`); refresh(); }}>+2 Value</button>
                )}
              </div>
            ))}
          </div>
        )}

        {tab === 'levels' && (
          <div style={cardStyle(theme)}>
            <h3>Visual Level Editor (Draft / Publish / Rollback)</h3>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
              <input type="number" min={1} max={100} value={editLevelNum} onChange={(e) => setEditLevelNum(Number(e.target.value))} style={{ ...inpStyle(theme), width: 100 }} />
              <input type="number" min={10} max={90} value={editLevelTime} onChange={(e) => setEditLevelTime(Number(e.target.value))} style={{ ...inpStyle(theme), width: 120 }} />
              <input type="number" min={10} max={500} value={editLevelReward} onChange={(e) => setEditLevelReward(Number(e.target.value))} style={{ ...inpStyle(theme), width: 120 }} />
              <button style={btnStyle} onClick={async () => { await api('/api/admin/levels', { method: 'POST', body: JSON.stringify({ level_num: editLevelNum, status: 'published', config: { id: editLevelNum, worldId: Math.ceil(editLevelNum / 20), timeLimitSec: editLevelTime, rewardCoins: editLevelReward } }) }); setNotice(`Published Level ${editLevelNum}`); refresh(); }}>Publish Version</button>
              <button style={{ ...btnStyle, background: '#4b5563' }} onClick={async () => { await api(`/api/admin/levels/${editLevelNum}/rollback`, { method: 'POST' }); setNotice(`Rolled back Level ${editLevelNum}`); refresh(); }}>Rollback</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 8 }}>
              {levels.map((l) => (
                <div key={l.level_num} style={{ padding: 10, border: `1px solid ${theme.border}`, borderRadius: 8, fontSize: 12 }}>
                  <strong>Lv.{l.level_num}</strong> (v{l.version}) · {l.status}
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'tournaments' && (
          <div style={cardStyle(theme)}>
            <h3>Create Scheduled Tournament</h3>
            <div style={{ display: 'flex', gap: 10 }}>
              <input placeholder="Tournament Title" value={newTourneyName} onChange={(e) => setNewTourneyName(e.target.value)} style={{ ...inpStyle(theme), width: 280 }} />
              <button style={btnStyle} onClick={async () => { await api('/api/admin/tournaments', { method: 'POST', body: JSON.stringify({ name: newTourneyName, max_players: 8, reward_coins: 500 }) }); setNotice('Tournament created!'); setNewTourneyName(''); refresh(); }}>Create</button>
            </div>
          </div>
        )}

        {tab === 'ledger' && (
          <div style={cardStyle(theme)}>
            <h3>Auditable Virtual Coin Ledger (Non-Redeemable)</h3>
            {ledger.map((l) => (
              <div key={l.id} style={{ padding: 8, borderBottom: `1px solid ${theme.border}`, fontSize: 13 }}>
                [{new Date(l.created_at).toLocaleString()}] <strong>{l.username || 'User'}</strong>: {l.delta > 0 ? `+${l.delta}` : l.delta} coins ({l.reason})
              </div>
            ))}
          </div>
        )}

        {tab === 'support' && (
          <div style={{ display: 'grid', gap: 14 }}>
            <div style={cardStyle(theme)}>
              <h3>Support Tickets</h3>
              {tickets.length === 0 ? <p>No tickets yet.</p> : tickets.map((t) => (
                <div key={t.id} style={{ padding: 8, borderBottom: `1px solid ${theme.border}` }}>
                  <strong>{t.subject}</strong> — {t.username} ({t.status})
                </div>
              ))}
            </div>
            <div style={cardStyle(theme)}>
              <h3>Reported Users</h3>
              {reports.map((r) => (
                <div key={r.id} style={{ padding: 8, borderBottom: `1px solid ${theme.border}` }}>
                  <strong>{r.reporter}</strong> → <strong>{r.target}</strong>: {r.reason} ({r.status})
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'settings' && (
          <div style={cardStyle(theme)}>
            <h3>System Configuration & Maintenance</h3>
            <button style={btnStyle} onClick={async () => { await api('/api/admin/settings', { method: 'POST', body: JSON.stringify({ key: 'maintenance_mode', value: maint ? 'false' : 'true' }) }); refresh(); }}>
              Maintenance Mode: {maint ? 'ON (Click to Disable)' : 'OFF (Click to Enable)'}
            </button>
            <div style={{ marginTop: 12, fontSize: 13 }}>
              {settings.map((s) => (
                <div key={s.setting_key} style={{ padding: '4px 0' }}>{s.setting_key}: <strong>{s.setting_value}</strong></div>
              ))}
            </div>
          </div>
        )}

        {tab === 'security' && (
          <div style={{ display: 'grid', gap: 14 }}>
            {(role === 'owner' || role === 'admin') && (
              <div style={cardStyle(theme)}>
                <h3>Staff 2FA (TOTP)</h3>
                <button style={btnStyle} onClick={async () => { const s = await api('/api/admin/2fa/setup', { method: 'POST' }); setTotpSetup(s); }}>Generate 2FA Secret</button>
                {totpSetup && (
                  <div style={{ marginTop: 10 }}>
                    <p style={{ fontSize: 12 }}>Secret: <code>{totpSetup.secret}</code></p>
                    <input placeholder="Enter 6-digit code" value={totpConfirm} onChange={(e) => setTotpConfirm(e.target.value)} style={{ ...inpStyle(theme), width: 200 }} />
                    <button style={btnStyle} onClick={async () => { await api('/api/admin/2fa/enable', { method: 'POST', body: JSON.stringify({ code: totpConfirm }) }); setNotice('2FA Enabled!'); }}>Verify & Enable</button>
                  </div>
                )}
              </div>
            )}
            {role === 'owner' && (
              <div style={cardStyle(theme)}>
                <h3>Owner-Only Backup & Restore</h3>
                <button style={{ ...btnStyle, background: '#0369a1' }} onClick={async () => { const bkp = await api('/api/admin/backup'); const blob = new Blob([JSON.stringify(bkp, null, 2)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `poe-backup-${Date.now()}.json`; a.click(); }}>Download JSON Backup</button>
              </div>
            )}
            <div style={cardStyle(theme)}>
              <h3>Audit Logs</h3>
              {logs.map((l) => (
                <div key={l.id} style={{ padding: 6, borderBottom: `1px solid ${theme.border}`, fontSize: 12 }}>
                  [{new Date(l.created_at).toLocaleString()}] {l.actor_id} → <strong>{l.action}</strong> ({l.target_id})
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

const inpStyle = (theme: { border: string; bg: string; text: string }): React.CSSProperties => ({
  width: '100%',
  boxSizing: 'border-box',
  padding: 10,
  marginBottom: 10,
  borderRadius: 8,
  border: `1px solid ${theme.border}`,
  background: theme.bg,
  color: theme.text,
});

const btnStyle: React.CSSProperties = {
  padding: '8px 14px',
  borderRadius: 8,
  border: 'none',
  background: '#e85c98',
  color: '#fff',
  fontWeight: 600,
  cursor: 'pointer',
};

const cardStyle = (theme: { card: string; border: string }): React.CSSProperties => ({
  background: theme.card,
  border: `1px solid ${theme.border}`,
  borderRadius: 12,
  padding: 16,
});
