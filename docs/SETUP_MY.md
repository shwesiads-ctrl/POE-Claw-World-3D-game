# POE Claw World 3D (`v1.0.0-rc.1`) — တပ်ဆင်ခြင်းနှင့် အသုံးပြုခြင်း လမ်းညွှန် (မြန်မာဘာသာ)

## လိုအပ်သော Software များ
- **Node.js 22+** (v24.22.1 ဖြင့် စမ်းသပ်ပြီး) နှင့် **npm 10+**
- 3D GLB / အသံဖိုင်များ ပြန်လည်ထုတ်လုပ်လိုပါက: **Python 3.12+** (`trimesh`, `pygltflib`, `mapbox-earcut`, `networkx`, `pillow`, `numpy`)
- Docker ဖြင့် Run လိုပါက: **Docker & Docker Compose**

## ၁။ Project တပ်ဆင်ခြင်းနှင့် Build ပြုလုပ်ခြင်း
```bash
npm install
npm run build
```

## ၂။ Windows တွင် စတင်အသုံးပြုခြင်း
- `scripts/start_windows.bat` ကို Double-click နှိပ်၍ ဖွင့်ပါ (သို့မဟုတ် `scripts/start_windows.ps1` ကို Run ပါ)။
- **ဂိမ်း Frontend**: http://localhost:8080 (Server မဖွင့်ဘဲ Single-player ကို အပြည့်အဝ ကစားနိုင်ပါသည်)
- **Admin Console**: http://localhost:5174/admin/
- **Multiplayer / Auth Server**: http://localhost:3001

### Admin / Owner စမ်းသပ်ဝင်ရောက်ရန်
- Email: `owner@poeclaw.local`
- Password: `PoeOwner#2026!` (Production တွင် `.env` ဖိုင်မှ `OWNER_PASSWORD` နှင့် `JWT_SECRET` ကို မဖြစ်မနေ ပြောင်းလဲပါ)

## ၃။ ထိန်းချုပ်ကစားနည်း
- **Desktop**: `WASD` သို့မဟုတ် `Arrow keys` ဖြင့် Claw ရွှေ့ပါ၊ `Space` ဖြင့် ဖမ်းပါ (`GRAB`)၊ Mouse ဆွဲ၍ Camera လှည့်ပါ၊ Wheel ဖြင့် Zoom ချိန်ပါ၊ `Esc` ဖြင့် Pause လုပ်ပါ။ စက်ပေါ်ရှိ 3D Joystick နှင့် Grab ခလုတ်ကိုလည်း တိုက်ရိုက် နှိပ်နိုင်ပါသည်။
- **Mobile / Tablet**: မျက်နှာပြင်ပေါ်ရှိ Touch Joystick နှင့် `GRAB!` ခလုတ်ကို အသုံးပြုပါ။

## ၄။ စမ်းသပ်စစ်ဆေးခြင်း (Testing)
- Unit & Integration Tests: `npm test`
- Browser E2E Tests: `python tests/e2e/full-gameplay.py`

## 2026-12-07 follow-up

`npm test` rebuilds server dependencies before running integration tests. Docker Game and Admin share port 8080 (`/` and `/admin/`), with API/WebSocket proxying. Offline saves and online balances/ranks are separate. See DEPLOYMENT_PROD.md and KNOWN_ISSUES.md for current scope.
