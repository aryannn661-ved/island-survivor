// Colyseus real-time multiplayer client with room codes, reconnection, ping tracking,
// timeout handling, server-unavailable messaging, and distance-aware throttling.
import { Client } from "colyseus.js";
import { normalizeRoomCode } from "@shared/sanitize.js";

const PLAYER_KEY_STORAGE = "island_survivor_player_key";
const RECONNECT_STORAGE = "island_survivor_reconnect_token";

function getOrCreatePlayerKey() {
  try {
    let key = localStorage.getItem(PLAYER_KEY_STORAGE);
    if (!key) {
      key = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(PLAYER_KEY_STORAGE, key);
    }
    return key;
  } catch {
    return `p_${Math.random().toString(36).slice(2, 12)}`;
  }
}

export function resolveServerEndpoints() {
  if (typeof window !== "undefined") {
    const params = new URLSearchParams(window.location.search);
    const paramServer = params.get("server");
    if (paramServer && /^https?:\/\//i.test(paramServer)) {
      const clean = paramServer.replace(/\/+$/, "");
      return { http: clean, ws: clean.replace(/^http/i, "ws") };
    }
    const custom = localStorage.getItem("island_survivor_server_url");
    if (custom && /^https?:\/\//i.test(custom)) {
      const clean = custom.replace(/\/+$/, "");
      return { http: clean, ws: clean.replace(/^http/i, "ws") };
    }
  }
  const loc = window.location;
  // In Vite dev mode (5173), proxy handles /api and /matchmake on the same origin!
  const wsProto = loc.protocol === "https:" ? "wss:" : "ws:";
  return {
    http: loc.origin,
    ws: `${wsProto}//${loc.host}`,
  };
}

export function isStaticHostWithoutBackend() {
  if (typeof window === "undefined") return false;
  const params = new URLSearchParams(window.location.search);
  const paramServer = params.get("server");
  if (paramServer && /^https?:\/\//i.test(paramServer)) return false;
  const custom = localStorage.getItem("island_survivor_server_url");
  if (custom && /^https?:\/\//i.test(custom)) return false;
  const host = window.location.hostname || "";
  return /\.(github\.io|netlify\.app|vercel\.app|pages\.dev)$/i.test(host);
}

const STATIC_HOST_ERR =
  "GitHub Pages only hosts the game frontend — it cannot run a live multiplayer WebSocket server. Deploy the free server (Render.com using render.yaml), then paste its https:// URL into Custom Server URL below.";

export class NetworkClient {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.endpoints = resolveServerEndpoints();
    this.client = new Client(this.endpoints.ws);
    this.room = null;
    this.playerKey = getOrCreatePlayerKey();
    this.status = "disconnected"; // disconnected | connecting | connected | reconnecting | error
    this.ping = 0;
    this.pingTimer = null;
    this.lastSendAt = 0;
    this.seq = 0;
    this.reconnecting = false;
    this.manualLeave = false;
  }

  setServerUrl(url) {
    const raw = (url || "").trim();
    if (!raw) {
      localStorage.removeItem("island_survivor_server_url");
      this.endpoints = resolveServerEndpoints();
      this.client = new Client(this.endpoints.ws);
      return { ok: true, url: "" };
    }
    const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return { ok: false, error: "Server URL must start with http:// or https://" };
      }
      const clean = `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "");
      localStorage.setItem("island_survivor_server_url", clean);
      this.endpoints = resolveServerEndpoints();
      this.client = new Client(this.endpoints.ws);
      return { ok: true, url: clean };
    } catch {
      return { ok: false, error: "Please enter a valid server URL." };
    }
  }

  async _fetchJson(path, timeoutMs = 8000) {
    if (isStaticHostWithoutBackend()) {
      return { ok: false, status: 0, staticHost: true, data: { error: STATIC_HOST_ERR } };
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(`${this.endpoints.http}${path}`, { signal: ctrl.signal });
      const text = await res.text();
      let data = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        return { ok: false, status: res.status, data: { error: "Server returned HTML instead of JSON. Check Server URL." } };
      }
      return { ok: res.ok, status: res.status, data };
    } finally {
      clearTimeout(timer);
    }
  }

  async fetchHealth() {
    return this._fetchJson("/api/health");
  }

  async fetchPublicRooms() {
    return this._fetchJson("/api/rooms");
  }

  async lookupRoomCode(code) {
    const norm = normalizeRoomCode(code);
    if (!norm) return { ok: false, data: { found: false } };
    return this._fetchJson(`/api/room-by-code/${encodeURIComponent(norm)}`);
  }

  async createRoom(options = {}) {
    if (isStaticHostWithoutBackend()) {
      this._setStatus("error", STATIC_HOST_ERR);
      throw new Error(STATIC_HOST_ERR);
    }
    this.manualLeave = false;
    this._setStatus("connecting");
    const roomCode = this._genCode();
    try {
      const room = await this._withTimeout(
        this.client.create("island", {
          roomCode,
          roomName: options.roomName || "Island Camp",
          isPrivate: options.isPrivate !== false,
          maxPlayers: options.maxPlayers || 8,
          name: options.name || "Survivor",
          avatar: options.avatar || "scout",
          platform: options.platform || "pc",
          playerKey: this.playerKey,
          password: options.password || "",
        }),
        20000,
        "Connection timed out. If using a free Render server, it may be waking up (~30s) — please try again."
      );
      this._attachRoom(room);
      return room;
    } catch (err) {
      this._setStatus("error", err.message || "Could not create room.");
      throw err;
    }
  }

  async joinRoomByCode(code, options = {}) {
    if (isStaticHostWithoutBackend()) {
      this._setStatus("error", STATIC_HOST_ERR);
      throw new Error(STATIC_HOST_ERR);
    }
    const norm = normalizeRoomCode(code);
    if (!norm || norm.length < 4) {
      throw new Error("Please enter a valid room code.");
    }
    this.manualLeave = false;
    this._setStatus("connecting");
    try {
      // Verify room exists (or can recover from snapshot after restart)
      const check = await this.lookupRoomCode(norm);
      if (check.status === 0 && check.data?.error) {
        throw new Error(check.data.error);
      }
      if (!check.data?.found) {
        throw new Error(`Room "${norm}" was not found or has ended.`);
      }
      const room = await this._withTimeout(
        this.client.joinOrCreate("island", {
          roomCode: norm,
          name: options.name || "Survivor",
          avatar: options.avatar || "scout",
          platform: options.platform || "pc",
          playerKey: this.playerKey,
          password: options.password || "",
        }),
        20000,
        "Connection timed out while joining room. If using a free server, wait ~30s and retry."
      );
      this._attachRoom(room);
      return room;
    } catch (err) {
      this._setStatus("error", err.message || "Could not join room.");
      throw err;
    }
  }

  async tryReconnect(silentFail = false) {
    let saved;
    try {
      saved = JSON.parse(sessionStorage.getItem(RECONNECT_STORAGE) || "null");
    } catch {
      saved = null;
    }
    if (!saved?.token) return false;
    this.manualLeave = false;
    this._setStatus("reconnecting");
    try {
      const room = await this._withTimeout(this.client.reconnect(saved.token), 8000, "Reconnect timeout");
      this._attachRoom(room);
      return true;
    } catch {
      if (!silentFail) {
        sessionStorage.removeItem(RECONNECT_STORAGE);
        this._setStatus("error", "Session expired. Please rejoin using the room code.");
      }
      return false;
    }
  }

  cancelReconnect() {
    this.manualLeave = true;
    this.reconnecting = false;
    this._stopPing();
  }

  _withTimeout(promise, ms, msg) {
    return Promise.race([
      promise,
      new Promise((_, reject) => setTimeout(() => reject(new Error(msg)), ms)),
    ]);
  }

  _attachRoom(room) {
    this.room = room;
    this._setStatus("connected");
    try {
      sessionStorage.setItem(
        RECONNECT_STORAGE,
        JSON.stringify({ token: room.reconnectionToken, roomId: room.roomId })
      );
    } catch {
      // ignore
    }

    room.onStateChange((state) => {
      if (this.cb.onStateChange) this.cb.onStateChange(state);
    });

    room.onMessage("welcome", (msg) => this.cb.onWelcome?.(msg));
    room.onMessage("toast", (msg) => this.cb.onToast?.(msg.kind, msg.text));
    room.onMessage("reconcile", (msg) => this.cb.onReconcile?.(msg));
    room.onMessage("harvest_ok", (msg) => this.cb.onHarvest?.(msg));
    room.onMessage("harvest_hit", (msg) => this.cb.onToast?.("info", `Hit (${msg.hp}/${msg.maxHp})`));
    room.onMessage("craft_ok", (msg) => this.cb.onCraft?.(msg));
    room.onMessage("build_ok", (msg) => this.cb.onBuild?.(msg));
    room.onMessage("mission_complete", (msg) => this.cb.onMission?.(msg));
    room.onMessage("game_started", (msg) => this.cb.onGameStarted?.(msg));
    room.onMessage("pong", (msg) => {
      if (msg?.t) {
        this.ping = Math.max(1, Math.round(Date.now() - msg.t));
        this.cb.onPing?.(this.ping);
      }
    });

    room.onError((code, message) => {
      console.warn("[NetworkClient] Room error:", code, message);
      this.cb.onToast?.("warn", `Network warning: ${message || code}`);
    });

    room.onLeave((code) => {
      this._stopPing();
      if (this.manualLeave || code === 1000) {
        sessionStorage.removeItem(RECONNECT_STORAGE);
        this.room = null;
        this._setStatus("disconnected");
        this.cb.onLeave?.("left");
        return;
      }
      // Attempt automatic seamless reconnection on dropped mobile/wifi signal!
      this._setStatus("reconnecting");
      this.cb.onLeave?.("dropped");
      this._autoReconnectLoop();
    });

    this._startPing();
  }

  async _autoReconnectLoop() {
    if (this.reconnecting) return;
    this.reconnecting = true;
    for (let attempt = 1; attempt <= 4; attempt++) {
      if (this.manualLeave) {
        this.reconnecting = false;
        return;
      }
      await new Promise((r) => setTimeout(r, 1500 * attempt));
      if (this.manualLeave) {
        this.reconnecting = false;
        return;
      }
      const ok = await this.tryReconnect(attempt < 4);
      if (ok) {
        this.cb.onToast?.("ok", "Reconnected to island!");
        this.reconnecting = false;
        return;
      }
    }
    this.reconnecting = false;
    if (!this.manualLeave) {
      this._setStatus("error", "Connection lost. Return to lobby to rejoin.");
    }
  }

  _startPing() {
    this._stopPing();
    this.pingTimer = setInterval(() => {
      if (this.room && this.status === "connected") {
        this.room.send("ping", { t: Date.now(), rtt: this.ping });
      }
    }, 3000);
  }

  _stopPing() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  _setStatus(status, error = "") {
    this.status = status;
    this.cb.onStatus?.(status, error);
  }

  _genCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let c = "";
    for (let i = 0; i < 6; i++) c += chars[Math.floor(Math.random() * chars.length)];
    return c;
  }

  // Throttled authoritative movement sender (~18 Hz)
  sendMove(payload, force = false) {
    if (!this.room || this.status !== "connected") return;
    const now = performance.now();
    if (!force && now - this.lastSendAt < 55) return;
    this.lastSendAt = now;
    this.seq = (this.seq + 1) >>> 0;
    this.room.send("move", { ...payload, seq: this.seq });
  }

  send(type, payload = {}) {
    if (!this.room || this.status !== "connected") return;
    this.room.send(type, payload);
  }

  async leave() {
    this.manualLeave = true;
    this._stopPing();
    sessionStorage.removeItem(RECONNECT_STORAGE);
    if (this.room) {
      try {
        await this.room.leave(true);
      } catch {
        // ignore
      }
      this.room = null;
    }
    this._setStatus("disconnected");
  }
}
