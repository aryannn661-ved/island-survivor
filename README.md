# ISLAND SURVIVOR — Online Multiplayer Expansion

**Developer:** VEDANSHHH GAMES  
**Engine:** Babylon.js (WebGL)  
**Multiplayer Server:** Node.js + Express + Colyseus (`@colyseus/core`, `@colyseus/ws-transport`, `@colyseus/schema`)  
**Platforms:** Android, iPhone, and PC web browsers (responsive touch + keyboard/mouse)

---

## Architecture Overview

```text
island-survivor/
├── shared/
│   ├── constants.js        # Shared deterministic terrain math, items, recipes, structures, missions, avatars, anti-cheat bounds
│   └── sanitize.js         # Safe nickname/chat filtering, room code generation & validation
├── server/
│   ├── index.js            # Express + Colyseus WebSocket server + real room APIs + static client hosting
│   ├── schema/IslandState.js
│   ├── rooms/IslandRoom.js # Authoritative multiplayer room (lobby, sync, locks, building, storage, boat, revive, chat, reconnect)
│   └── systems/            # RateLimiter, WorldGenerator, RoomRegistry, SnapshotStore
├── client/
│   ├── index.html          # Mobile-first viewport (Android/iPhone safe-area insets)
│   ├── vite.config.js
│   └── src/
│       ├── audio/SoundEngine.js
│       ├── game/           # GameController, WorldBuilder, ProceduralTextures, CharacterRig, WildlifeRig, LocalSimulation, NetworkClient, ControlsManager
│       ├── ui/             # UIManager, AvatarArt
│       └── styles/main.css
├── tests/
│   └── multiplayer.test.js # Live multi-client Colyseus integration suite (10 scenarios)
└── render.yaml             # One-click free-tier Render.com blueprint
```

---

## Quick Start (Local Development & LAN Phone Testing)

### 1. Install Dependencies
```bash
npm run install:all
```

### 2. Run in Development Mode
Terminal 1 (Authoritative Colyseus Server on `:2567`):
```bash
npm run dev:server
```

Terminal 2 (Vite Client on `:5173`, proxies `/api` & `/matchmake` to `:2567`):
```bash
npm run dev:client
```

Open `http://localhost:5173` on your PC.  
To test with a real **Android or iPhone** on the same Wi-Fi:
1. Find your PC's local IP (`ipconfig` on Windows or `ifconfig`/`ip addr` on macOS/Linux), e.g. `192.168.1.15`.
2. On your phone browser, open `http://192.168.1.15:5173`.
3. Create a room on PC, share the 6-character **Room Code** (or invite link), and join from your phone!

### 3. Production Single-Server Run
```bash
npm run build
npm start
```
Then open `http://localhost:2567` (serves both the built Babylon.js client AND the Colyseus WebSocket server from one port).

---

## Automated Multiplayer Tests

Run the real multi-client Colyseus test suite (spawns a live server + real `colyseus.js` WebSocket clients — zero mocks or bots):
```bash
npm test
```

Tests covered:
1. Two players joining one room & real connected player count
2. Four players exploring together (host-only start enforcement)
3. Two players collecting the same resource simultaneously (server-side exclusive lock)
4. Players building together (synced shared structures)
5. Unexpected player disconnection (reconnect grace window)
6. Player reconnection (restores exact session & state)
7. Host leaving (automatic host transfer to next connected player)
8. Android (`mobile`) & PC (`pc`) cross-platform metadata and sync
9. Anti-cheat teleport/speed clamp & chat anti-spam / HTML stripping
10. Server restart & JSON snapshot recovery of room structures

> **Important:** Automated tests confirm server & client protocol logic. Do **not** claim production multiplayer is fully verified until two real devices (e.g., an Android/iPhone and a PC) have connected to the same deployed room over the internet.

---

## Free-Tier Deployment Guide & Hosting Limits

Because **ISLAND SURVIVOR** uses a persistent WebSocket server (Colyseus), you should deploy it to a Node.js host that supports WebSockets (not static-only hosts like GitHub Pages alone).

### Option A: Render.com Free Tier (Easiest — `render.yaml` included)
1. Push this folder to a GitHub repository.
2. Go to [render.com](https://render.com) → **New** → **Blueprint** → select your repo.
3. Render automatically builds `client/dist` and runs `node server/index.js` on `$PORT`.
4. Share the generated `https://your-app.onrender.com` URL with friends!

**Render Free Tier Limits & Costs:**
- **Cost:** \$0/month (no credit card required for free Web Service).
- **RAM / CPU:** 512 MB RAM, 0.1 shared CPU (comfortably handles 4–8 players per room and several active rooms).
- **Sleep / Cold Start:** Free services spin down after **15 minutes of inactivity** and take ~30–60 seconds to wake up on the next visit. The client shows a clear connecting/timeout message during wake-up.
- **Disk Persistence:** Ephemeral filesystem on free tier — snapshots recover across soft restarts, while full container redeploys reset local disk snapshots (upgrade to Render Starter \$7/mo or attach Redis/MongoDB/Firestore for durable cross-redeploy persistence).
- **Bandwidth:** 100 GB/month free outbound.

### Option B: Split Hosting (Always-Fast Frontend + Free WS Server)
- Host `client/dist` on **Cloudflare Pages** or **Vercel** (free, global CDN, instant load on mobile).
- Host `server/` on **Render**, **Railway** (free trial credits / low-cost Hobby), or **Oracle Cloud Always Free** (24/7 no-sleep VM!).
- In the game's **Multiplayer Lobby → Custom Server URL**, enter your backend URL (e.g. `https://island-survivor-server.onrender.com`).

### Option C: Self-Hosted / Oracle Cloud Always Free (Best 24/7 Free Performance)
- Oracle Always Free provides ARM/AMD VMs with zero cold-start sleep, allowing permanent `snapshots.json` persistence and smooth 24/7 multiplayer sessions.
- Run behind Caddy/Nginx for automatic HTTPS (`wss://`), which is required for Android/iPhone clipboard and modern browser features.

---

## Mobile Optimization Notes
- Auto-detects mobile devices and caps WebGL pixel ratio (`1.0x` Low / `1.5x` Medium / `2.0x` High).
- Uses procedural Canvas textures (no heavy external PNG downloads blocking mobile cellular data).
- Colyseus binary delta encoding at ~15 Hz keeps bandwidth low on 4G/5G networks.
- Full safe-area insets for notched iPhones, virtual joystick + touch camera orbit + quick action buttons.
