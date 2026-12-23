// Complete UI manager for ISLAND SURVIVOR (Title, Single Player, Multiplayer Lobby, Connecting/Error states,
// In-Game HUD, Minimap, Chat + Mute/Block, Craft/Build/Bag/Storage/Share modals, Pause/Settings, Mobile Joystick).
import {
  AVATARS,
  CAVE_CENTER,
  DEVELOPER_NAME,
  DOCK_POS,
  GAME_TITLE,
  ITEMS,
  LIGHTHOUSE_ISLAND,
  RECIPES,
  STRUCTURES,
} from "@shared/constants.js";
import { escapeHtml } from "@shared/sanitize.js";
import { LocalSimulation } from "../game/LocalSimulation.js";
import { isStaticHostWithoutBackend } from "../game/NetworkClient.js";
import { getDefaultSettings, QUALITY_PRESETS } from "../game/GraphicsSettings.js";
import { renderAvatarSvg } from "./AvatarArt.js";

const PREFS_KEY = "island_survivor_profile_v2";

function loadProfile() {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || "null");
    if (saved && saved.name) return saved;
  } catch {}
  return { name: "Explorer", avatar: "scout" };
}

function saveProfile(p) {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch {}
}

export class UIManager {
  constructor(root, controller, net) {
    this.root = root;
    this.gc = controller;
    this.net = net;
    this.profile = loadProfile();
    this.platform = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ? "mobile" : "pc";

    this.mode = "menu"; // menu | lobby | solo | multi
    this.activeModal = null; // null | craft | build | bag | storage | pause | social
    this.activeStorageId = null;
    this.chatOpen = false;
    this.chatChannel = "all";
    this.publicRooms = [];
    this.serverHealth = null;
    this.connectionOverlay = null; // null | { title, desc, retry }
    this.lastRoomCode = "";
    this.lastChatSig = "";
    this.lastHotbarSig = "";
    this.lastMissionSig = "";
    this.lastModalDataSig = "";
    this.selectedShareTarget = "";
    this.hudSnap = null;
    this.pollTimer = null;

    this._initShell();
    this.render();

    // Auto-check URL invite code (?room=ABC123) & optional server URL (?server=https://...)
    const params = new URLSearchParams(window.location.search);
    const serverParam = params.get("server");
    if (serverParam) {
      this.net.setServerUrl(serverParam);
    }
    const inviteCode = params.get("room");
    if (inviteCode) {
      this.prefillRoomCode = inviteCode.toUpperCase().slice(0, 8);
      this.gc.enterMultiplayerLobby();
    }
  }

  _initShell() {
    this.toastBox = document.createElement("div");
    this.toastBox.className = "toast-stack";
    document.body.appendChild(this.toastBox);

    this.content = document.createElement("div");
    this.content.style.cssText = "position:absolute;inset:0;pointer-events:none;";
    this.root.appendChild(this.content);

    this.modalLayer = document.createElement("div");
    this.modalLayer.style.cssText = "position:absolute;inset:0;pointer-events:none;z-index:25;";
    this.root.appendChild(this.modalLayer);

    this.connLayer = document.createElement("div");
    this.connLayer.style.cssText = "position:absolute;inset:0;pointer-events:none;z-index:35;";
    this.root.appendChild(this.connLayer);

    this.fpsBadge = document.createElement("button");
    this.fpsBadge.type = "button";
    this.fpsBadge.id = "fpsBadge";
    this.fpsBadge.className = "fps-badge";
    this.fpsBadge.title = "Open Graphics & Performance Settings";
    this.fpsBadge.addEventListener("click", () => this.togglePanel("settings"));
    document.body.appendChild(this.fpsBadge);
    this.updateFpsBadge(this.gc.getPerfStats());
  }

  onSettingsChanged(settings) {
    if (this.fpsBadge) {
      this.fpsBadge.classList.toggle("hidden", !settings.showFps);
    }
    const titleBtn = this.content.querySelector("#btnTitleSettings");
    if (titleBtn) {
      titleBtn.textContent = `Settings: ${settings.preset.toUpperCase()} • ${settings.resolution === "1080p" ? "1080P" : settings.resolution.toUpperCase()}`;
    }
  }

  updateFpsBadge(perf) {
    if (!this.fpsBadge || !perf) return;
    const show = Boolean(this.gc.settings?.showFps);
    this.fpsBadge.classList.toggle("hidden", !show);
    if (!show) return;
    this.fpsBadge.classList.toggle("fps-mid", perf.fps >= 30 && perf.fps < 50);
    this.fpsBadge.classList.toggle("fps-low", perf.fps < 30);
    const pingPart = perf.mode === "multi" && perf.ping > 0 ? `<span class="fps-sep">|</span><span>${perf.ping}ms</span>` : "";
    const resLabel = `${perf.width}×${perf.height}`;
    this.fpsBadge.innerHTML = `<span>${perf.fps} FPS</span><span class="fps-sep">|</span><span>${perf.frameMs}ms</span><span class="fps-sep">|</span><span class="fps-res">${resLabel}</span>${pingPart}`;
    if (this.activeModal === "info") {
      const box = this.modalLayer.querySelector("#infoLiveFps");
      if (box) box.textContent = `${perf.fps} FPS (${perf.frameMs} ms)`;
      const rbox = this.modalLayer.querySelector("#infoLiveRes");
      if (rbox) rbox.textContent = resLabel;
    }
  }

  toast(kind, text) {
    const el = document.createElement("div");
    el.className = `toast ${kind || "info"}`;
    el.textContent = text;
    this.toastBox.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  }

  setMode(mode) {
    this.mode = mode;
    this.activeModal = null;
    this.lastChatSig = "";
    this.lastHotbarSig = "";
    this.lastMissionSig = "";
    this.lastModalDataSig = "";
    this.chatOpen = mode === "multi" && !this.gc.controls.isTouchDevice;
    if (mode === "lobby") {
      this.refreshServerInfo();
      this._startLobbyPolling();
    } else {
      this._stopLobbyPolling();
    }
    this.render();
    this.renderModal();
  }

  setConnectionOverlay(data) {
    this.connectionOverlay = data;
    if (!data) {
      this.connLayer.innerHTML = "";
      return;
    }
    this.connLayer.innerHTML = `
      <div class="overlay-backdrop">
        <div class="panel-card" style="max-width:420px;text-align:center;">
          <h2 style="font-family:var(--font-display);margin:0 0 8px;">${escapeHtml(data.title)}</h2>
          <p style="color:var(--sand-muted);font-size:0.9rem;margin:0 0 18px;">${escapeHtml(data.desc)}</p>
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
            ${data.onRetry ? `<button class="btn btn-amber" id="connRetryBtn">Retry</button>` : ""}
            <button class="btn" id="connBackBtn">Back to Lobby</button>
          </div>
        </div>
      </div>
    `;
    this.connLayer.querySelector("#connRetryBtn")?.addEventListener("click", data.onRetry);
    this.connLayer.querySelector("#connBackBtn")?.addEventListener("click", async () => {
      this.net.cancelReconnect();
      await this.net.leave();
      this.setConnectionOverlay(null);
      this.gc.enterMultiplayerLobby();
    });
  }

  togglePanel(panel) {
    if (this.activeModal === panel) this.activeModal = null;
    else this.activeModal = panel;
    this.lastModalDataSig = "";
    this.renderModal();
  }

  openStorage(id) {
    this.activeStorageId = id;
    this.activeModal = "storage";
    this.lastModalDataSig = "";
    this.renderModal();
  }

  focusChat() {
    if (this.mode !== "multi") return;
    this.chatOpen = true;
    this._renderChatBox();
    const input = this.content.querySelector("#chatInput");
    if (input) {
      input.focus();
      this.gc.controls.setChatFocused(true);
    }
  }

  handleEscape() {
    if (this.activeModal) {
      this.activeModal = null;
      this.renderModal();
    } else if (this.gc.controls.chatFocused) {
      this.gc.controls.setChatFocused(false);
      this.content.querySelector("#chatInput")?.blur();
    } else if (this.mode === "solo" || this.mode === "multi") {
      this.activeModal = "pause";
      this.renderModal();
    }
  }

  async refreshServerInfo() {
    try {
      const [h, r] = await Promise.all([this.net.fetchHealth(), this.net.fetchPublicRooms()]);
      this.serverHealth = h.ok ? h.data : null;
      this.publicRooms = r.ok ? r.data.rooms || [] : [];
    } catch {
      this.serverHealth = null;
      this.publicRooms = [];
    }
    if (this.mode === "lobby" && !this.net.room) {
      this.render();
    }
  }

  _startLobbyPolling() {
    this._stopLobbyPolling();
    this.pollTimer = setInterval(() => {
      if (this.mode === "lobby" && !this.net.room) this.refreshServerInfo();
    }, 5000);
  }

  _stopLobbyPolling() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  onLobbyStateUpdate() {
    if (this.mode !== "lobby") return;
    const room = this.net.room;
    const state = room?.state;
    if (!room || !state || state.phase !== "lobby") {
      this.render();
      return;
    }
    const listEl = this.content.querySelector("#lobbyPlayersList");
    if (!listEl) {
      // First time entering room waiting screen -> full render
      this.render();
      return;
    }
    // Patch ONLY dynamic sections so buttons stay mounted and clickable!
    const players = [];
    state.players?.forEach((p, sid) => players.push({ sid, ...p }));
    const me = state.players?.get(room.sessionId);
    const onlineBadge = this.content.querySelector("#lobbyOnlineBadge");
    if (onlineBadge) {
      const online = players.filter((p) => p.connected !== false).length;
      const maxP = state.maxPlayers || room.maxClients || 8;
      onlineBadge.textContent = `${online} / ${maxP} Online`;
    }
    listEl.innerHTML = this._renderLobbyPlayerRows(players, room.sessionId);
    const readyBtn = this.content.querySelector("#btnToggleReady");
    if (readyBtn) {
      readyBtn.textContent = me?.isReady ? "✓ Ready!" : "Mark Ready";
      readyBtn.className = `btn ${me?.isReady ? "btn-lagoon" : ""}`;
    }
    const startBtn = this.content.querySelector("#btnStartGame");
    if (startBtn) {
      const isHost = Boolean(me?.isHost);
      startBtn.disabled = !isHost;
      startBtn.textContent = isHost ? "Start Game" : "Host Starts";
    }
  }

  _renderLobbyPlayerRows(players, mySid) {
    return players
      .map(
        (p) => `
      <div class="player-row">
        <div class="player-meta">
          ${renderAvatarSvg(p.avatar, 40)}
          <div>
            <div style="font-weight:700;font-size:0.9rem;">
              <span class="status-dot ${p.connected !== false ? "dot-on" : "dot-off"}"></span>
              ${escapeHtml(p.name)}
              ${p.sid === mySid ? `<span style="color:var(--sand-muted);font-size:0.75rem;">(You)</span>` : ""}
            </div>
            <div style="font-size:0.72rem;color:var(--sand-muted);">
              ${(p.platform || "pc").toUpperCase()} • ${p.ping || 0} ms
            </div>
          </div>
        </div>
        <div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end;">
          ${p.isHost ? `<span class="badge badge-host">Host</span>` : ""}
          ${
            p.connected === false
              ? `<span class="badge badge-off">Offline</span>`
              : p.isReady
                ? `<span class="badge badge-ready">Ready</span>`
                : `<span class="badge">Waiting</span>`
          }
        </div>
      </div>`
      )
      .join("");
  }

  render() {
    if (this.mode === "menu") return this._renderMenu();
    if (this.mode === "lobby") return this._renderLobby();
    if (this.mode === "solo" || this.mode === "multi") return this._renderHudShell();
  }

  _renderMenu() {
    const hasSave = LocalSimulation.hasSave();
    this.content.innerHTML = `
      <div class="title-screen">
        <div class="brand-block">
          <div class="dev-credit">${escapeHtml(DEVELOPER_NAME)}</div>
          <h1 class="game-title">${escapeHtml(GAME_TITLE)}</h1>
          <p class="game-subtitle">Tropical Survival • Online Multiplayer Expansion • Android, iPhone & PC</p>
        </div>

        <div class="mode-cards">
          <div class="mode-card">
            <h2>Single Player</h2>
            <p>Survive alone on the island, explore caves, build your sandstone fort, hunt wildlife, and save personal progress offline.</p>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn btn-amber" id="btnSoloNew" style="flex:1;">${hasSave ? "New Island" : "Play Solo"}</button>
              ${hasSave ? `<button class="btn btn-lagoon" id="btnSoloCont" style="flex:1;">Continue</button>` : ""}
            </div>
          </div>

          <div class="mode-card">
            <h2>Multiplayer</h2>
            <p>Create private or public rooms for 2–8 players. Share room codes, build camps together, revive friends, and sail as a crew.</p>
            <button class="btn btn-lagoon" id="btnOpenLobby">Open Online Lobby</button>
          </div>
        </div>

        <div class="title-footer">
          <span>Controls: WASD / Joystick • Drag to look • E Gather • B Build • C Craft • M Map • T Chat</span>
          <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;">
            <button class="btn btn-sm" id="btnTitleSettings">Settings: ${this.gc.settings.preset.toUpperCase()} • ${this.gc.settings.resolution === "1080p" ? "1080P" : this.gc.settings.resolution.toUpperCase()}</button>
            <button class="btn btn-sm" id="btnTitleInfo">Info</button>
          </div>
        </div>
      </div>
    `;

    this.content.querySelector("#btnSoloNew")?.addEventListener("click", () => {
      this.gc.startSinglePlayer({ ...this.profile, platform: this.platform, loadSave: false });
    });
    this.content.querySelector("#btnSoloCont")?.addEventListener("click", () => {
      this.gc.startSinglePlayer({ ...this.profile, platform: this.platform, loadSave: true });
    });
    this.content.querySelector("#btnOpenLobby")?.addEventListener("click", () => {
      this.gc.enterMultiplayerLobby();
    });
    this.content.querySelector("#btnTitleSettings")?.addEventListener("click", () => {
      this.togglePanel("settings");
    });
    this.content.querySelector("#btnTitleInfo")?.addEventListener("click", () => {
      this.togglePanel("info");
    });
  }

  _renderLobby() {
    const room = this.net.room;
    const state = room?.state;

    // Inside a live room lobby waiting room
    if (room && state && state.phase === "lobby") {
      const me = state.players?.get(room.sessionId);
      const isHost = Boolean(me?.isHost);
      const players = [];
      state.players?.forEach((p, sid) => players.push({ sid, ...p }));
      const customSrv = localStorage.getItem("island_survivor_server_url");
      const inviteUrl = `${window.location.origin}${window.location.pathname}?room=${state.roomCode}${customSrv ? `&server=${encodeURIComponent(customSrv)}` : ""}`;

      const maxP = state.maxPlayers || room.maxClients || 8;
      this.content.innerHTML = `
        <div class="overlay-backdrop">
          <div class="panel-card">
            <div class="panel-header">
              <h2>${escapeHtml(state.roomName || "Island Camp")} Lobby</h2>
              <div style="display:flex;gap:8px;align-items:center;">
                <span class="badge" id="lobbyOnlineBadge">${players.filter((p) => p.connected !== false).length} / ${maxP} Online</span>
                <button class="btn btn-danger btn-sm" id="btnLeaveRoom">Leave Room</button>
              </div>
            </div>

            <div class="room-code-banner">
              <div>
                <div style="font-size:0.72rem;color:#c0f2ee;text-transform:uppercase;letter-spacing:0.08em;font-weight:700;">Room Code</div>
                <div class="room-code-value" id="roomCodeText">${escapeHtml(state.roomCode)}</div>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button class="btn btn-sm" id="btnCopyCode">Copy Code</button>
                <button class="btn btn-lagoon btn-sm" id="btnInviteLink">Invite Friends</button>
              </div>
            </div>

            <div class="lobby-grid">
              <div class="sub-section">
                <h3>Survivors Connected</h3>
                <div class="player-list" id="lobbyPlayersList">
                  ${this._renderLobbyPlayerRows(players, room.sessionId)}
                </div>
              </div>

              <div class="sub-section">
                <h3>Ready Check & Controls</h3>
                <p style="margin:0;font-size:0.82rem;color:var(--sand-muted);line-height:1.45;">
                  Share the room code or invite link so friends on Android, iPhone, or PC can join this exact island.
                  Only the room host can launch the expedition.
                </p>
                <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:6px;">
                  <button class="btn ${me?.isReady ? "btn-lagoon" : ""}" id="btnToggleReady" style="flex:1;">
                    ${me?.isReady ? "✓ Ready!" : "Mark Ready"}
                  </button>
                  <button class="btn btn-amber" id="btnStartGame" style="flex:1;" ${isHost ? "" : "disabled"}>
                    ${isHost ? "Start Game" : "Host Starts"}
                  </button>
                </div>
                <div style="font-size:0.74rem;color:var(--sand-muted);margin-top:8px;">
                  Invite URL: <span style="color:#a9fff8;word-break:break-all;">${escapeHtml(inviteUrl)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;

      this.content.querySelector("#btnLeaveRoom")?.addEventListener("click", async () => {
        await this.net.leave();
        this.render();
      });
      this.content.querySelector("#btnCopyCode")?.addEventListener("click", () => {
        navigator.clipboard?.writeText(state.roomCode).catch(() => {});
        this.toast("ok", `Copied room code ${state.roomCode}`);
      });
      this.content.querySelector("#btnInviteLink")?.addEventListener("click", () => {
        navigator.clipboard?.writeText(inviteUrl).catch(() => {});
        this.toast("ok", "Invite link copied! Share it with friends.");
      });
      this.content.querySelector("#btnToggleReady")?.addEventListener("click", () => {
        this.net.send("set_ready", { ready: !me?.isReady });
      });
      this.content.querySelector("#btnStartGame")?.addEventListener("click", () => {
        this.net.send("start_game");
      });
      return;
    }

    // Lobby entry screen (Create Room / Join by Code / Public Rooms)
    const staticNoBackend = isStaticHostWithoutBackend();
    const serverStatusText = this.serverHealth
      ? `Online • ${this.serverHealth.connectedPlayers} real player(s) connected • ${this.serverHealth.activeRooms} active room(s)`
      : staticNoBackend
        ? "Static web preview — Single Player works offline. Set a live Colyseus Server URL below for Multiplayer."
        : "Server unreachable — start server or check Server URL below";
    const statusColor = this.serverHealth ? "#98eec2" : staticNoBackend ? "#ffd98a" : "#ffbbb5";

    this.content.innerHTML = `
      <div class="overlay-backdrop">
        <div class="panel-card">
          <div class="panel-header">
            <div>
              <h2>Multiplayer Lobby</h2>
              <div style="font-size:0.74rem;color:${statusColor};margin-top:2px;max-width:520px;line-height:1.35;">
                ${escapeHtml(serverStatusText)}
              </div>
            </div>
            <button class="btn btn-sm" id="btnBackMenu">Back</button>
          </div>

          <div class="lobby-grid">
            <div class="sub-section">
              <h3>Your Survivor Profile</h3>
              <div>
                <label class="field-label" for="nickInput">Username</label>
                <input type="text" id="nickInput" maxlength="18" value="${escapeHtml(this.profile.name)}" placeholder="Enter username" />
              </div>
              <div>
                <label class="field-label">Avatar</label>
                <div class="avatar-strip">
                  ${AVATARS.map(
                    (a) => `
                    <button type="button" class="avatar-pick ${this.profile.avatar === a.id ? "selected" : ""}" data-avatar="${a.id}" title="${escapeHtml(a.name)}">
                      ${renderAvatarSvg(a.id, 38)}
                    </button>`
                  ).join("")}
                </div>
              </div>

              <h3 style="margin-top:6px;">Create Room</h3>
              <div>
                <label class="field-label" for="roomNameInput">Room Name</label>
                <input type="text" id="roomNameInput" maxlength="20" value="${escapeHtml(this.profile.name)}'s Island" />
              </div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                <div>
                  <label class="field-label" for="roomVis">Privacy</label>
                  <select id="roomVis">
                    <option value="private">Private (Code)</option>
                    <option value="public">Public Lobby</option>
                  </select>
                </div>
                <div>
                  <label class="field-label" for="roomMax">Max Players</label>
                  <select id="roomMax">
                    <option value="4" selected>4 (Recommended)</option>
                    <option value="2">2</option>
                    <option value="6">6</option>
                    <option value="8">8</option>
                  </select>
                </div>
              </div>
              <button class="btn btn-amber" id="btnCreateRoom">Create Room</button>
            </div>

            <div class="sub-section">
              <h3>Join Existing Room</h3>
              <div>
                <label class="field-label" for="joinCodeInput">Enter Room Code</label>
                <input type="text" id="joinCodeInput" maxlength="8" value="${escapeHtml(this.prefillRoomCode || "")}" placeholder="e.g. K7M4PX" style="text-transform:uppercase;letter-spacing:0.14em;font-weight:700;" />
              </div>
              <button class="btn btn-lagoon" id="btnJoinRoom">Join Room</button>

              <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;">
                <h3 style="margin:0;">Public Rooms</h3>
                <button class="btn btn-sm" id="btnRefreshRooms">Refresh</button>
              </div>
              <div style="display:flex;flex-direction:column;gap:6px;max-height:140px;overflow-y:auto;">
                ${
                  this.publicRooms.length === 0
                    ? `<div style="font-size:0.8rem;color:var(--sand-muted);padding:6px 0;">No public rooms open yet. Create one to invite friends!</div>`
                    : this.publicRooms
                        .map(
                          (r) => `
                        <div class="public-room-item">
                          <div>
                            <div style="font-size:0.84rem;font-weight:700;">${escapeHtml(r.name)}</div>
                            <div style="font-size:0.7rem;color:var(--sand-muted);">${escapeHtml(r.code)} • ${r.players}/${r.maxPlayers} • ${escapeHtml(r.phase)}</div>
                          </div>
                          <button class="btn btn-lagoon btn-sm" data-join-code="${escapeHtml(r.code)}">Join</button>
                        </div>`
                        )
                        .join("")
                }
              </div>

              <details style="margin-top:auto;" ${staticNoBackend ? "open" : ""}>
                <summary style="font-size:0.74rem;color:var(--sand-muted);cursor:pointer;">Multiplayer Server URL (Required on GitHub Pages)</summary>
                <div style="display:flex;gap:6px;margin-top:6px;">
                  <input type="url" id="serverUrlInput" placeholder="https://your-server.onrender.com" value="${escapeHtml(localStorage.getItem("island_survivor_server_url") || "")}" />
                  <button class="btn btn-sm" id="btnSaveServer">Save</button>
                </div>
                ${
                  staticNoBackend
                    ? `<div style="margin-top:6px;font-size:0.72rem;color:#ffd98a;line-height:1.35;">
                         GitHub Pages cannot run WebSockets. <a href="https://render.com/deploy?repo=https://github.com/aryannn661-ved/island-survivor" target="_blank" rel="noopener" style="color:#6df7d8;font-weight:700;text-decoration:underline;">Deploy Free Server on Render →</a>, then paste its URL above and click Save.
                       </div>`
                    : ""
                }
              </details>
            </div>
          </div>
        </div>
      </div>
    `;

    const syncProfileFromDom = () => {
      const nick = this.content.querySelector("#nickInput")?.value?.trim();
      if (nick) this.profile.name = nick.slice(0, 18);
      saveProfile(this.profile);
    };

    this.content.querySelector("#btnBackMenu")?.addEventListener("click", () => {
      syncProfileFromDom();
      this.gc.returnToMenu();
    });
    this.content.querySelectorAll("[data-avatar]").forEach((btn) => {
      btn.addEventListener("click", () => {
        syncProfileFromDom();
        this.profile.avatar = btn.dataset.avatar;
        saveProfile(this.profile);
        this.render();
      });
    });
    this.content.querySelector("#btnRefreshRooms")?.addEventListener("click", () => this.refreshServerInfo());
    this.content.querySelector("#btnSaveServer")?.addEventListener("click", () => {
      const url = this.content.querySelector("#serverUrlInput")?.value?.trim() || "";
      const res = this.net.setServerUrl(url);
      if (!res.ok) {
        this.toast("warn", res.error || "Invalid server URL.");
        return;
      }
      this.toast("ok", res.url ? `Server set to ${res.url}` : "Using default local server");
      this.refreshServerInfo();
    });

    this.content.querySelector("#btnCreateRoom")?.addEventListener("click", async () => {
      syncProfileFromDom();
      const roomName = this.content.querySelector("#roomNameInput")?.value || "Island Camp";
      const isPrivate = this.content.querySelector("#roomVis")?.value !== "public";
      const maxPlayers = Number(this.content.querySelector("#roomMax")?.value) || 4;
      this.setConnectionOverlay({ title: "Creating Room...", desc: "Setting up your shared island session." });
      try {
        await this.net.createRoom({
          roomName,
          isPrivate,
          maxPlayers,
          name: this.profile.name,
          avatar: this.profile.avatar,
          platform: this.platform,
        });
        this.setConnectionOverlay(null);
        this.render();
      } catch (err) {
        this.setConnectionOverlay({
          title: "Server Unavailable",
          desc: err.message || "Could not reach the multiplayer server.",
        });
      }
    });

    const doJoin = async (code) => {
      syncProfileFromDom();
      this.setConnectionOverlay({ title: "Searching for Room...", desc: `Connecting to ${code}...` });
      try {
        await this.net.joinRoomByCode(code, {
          name: this.profile.name,
          avatar: this.profile.avatar,
          platform: this.platform,
        });
        this.setConnectionOverlay(null);
        if (this.net.room?.state?.phase === "playing") {
          this.gc.enterMultiplayerGame(this.net.room);
        } else {
          this.render();
        }
      } catch (err) {
        this.setConnectionOverlay({
          title: "Unable to Join Room",
          desc: err.message || "Check the room code and try again.",
        });
      }
    };

    this.content.querySelector("#btnJoinRoom")?.addEventListener("click", () => {
      const code = this.content.querySelector("#joinCodeInput")?.value || "";
      doJoin(code);
    });
    this.content.querySelectorAll("[data-join-code]").forEach((btn) => {
      btn.addEventListener("click", () => doJoin(btn.dataset.joinCode));
    });
  }

  _renderHudShell() {
    const isTouch = this.gc.controls.isTouchDevice;
    this.content.innerHTML = `
      <div class="hud-layer">
        <div class="hud-top-left">
          <div class="hud-glass">
            <div class="stat-bars">
              <div class="stat-bar">
                <div class="stat-bar-head"><span>HP</span><span id="valHp">100</span></div>
                <div class="bar-track"><div class="bar-fill" id="barHp" style="width:100%;background:#48b87d;"></div></div>
              </div>
              <div class="stat-bar">
                <div class="stat-bar-head"><span>Food</span><span id="valFood">100</span></div>
                <div class="bar-track"><div class="bar-fill" id="barFood" style="width:100%;background:#e6a247;"></div></div>
              </div>
              <div class="stat-bar">
                <div class="stat-bar-head"><span>Water</span><span id="valWater">100</span></div>
                <div class="bar-track"><div class="bar-fill" id="barWater" style="width:100%;background:#2cb8b1;"></div></div>
              </div>
              <div class="stat-bar">
                <div class="stat-bar-head"><span>Boat</span><span id="valBoat">25%</span></div>
                <div class="bar-track"><div class="bar-fill" id="barBoat" style="width:25%;background:#d8b878;"></div></div>
              </div>
            </div>
            <div class="hud-meta-row" style="margin-top:7px;">
              <span id="hudDay">Day 1 • Clear</span>
              <span id="hudRoom">${this.mode === "multi" ? "Online" : "Solo"}</span>
            </div>
          </div>
        </div>

        <div class="hud-top-right">
          <div class="hud-icon-bar">
            <button class="btn btn-sm" id="btnHudCraft" title="Craft (C)">Craft</button>
            <button class="btn btn-sm" id="btnHudBuild" title="Build (B)">Build</button>
            <button class="btn btn-sm" id="btnHudBag" title="Inventory & Team">Bag</button>
            ${this.mode === "multi" ? `<button class="btn btn-sm" id="btnHudChat" title="Chat (T)">Chat</button>` : ""}
            <button class="btn btn-sm" id="btnHudPause" title="Menu">☰</button>
          </div>
          <canvas id="minimapCanvas" class="hud-minimap" width="120" height="120"></canvas>
          <div class="hud-glass mission-box" id="missionBox"></div>
        </div>

        <div id="chatAnchor"></div>

        <div class="hud-bottom-center">
          <div id="buildToolbar"></div>
          <div style="display:flex;gap:8px;align-items:center;justify-content:center;flex-wrap:wrap;">
            <button id="interactPrompt" class="interact-prompt hidden"></button>
            <button id="btnBoatConvert" class="boat-convert-btn hidden"></button>
          </div>
          <div class="hotbar-row" id="hotbarRow"></div>
        </div>

        ${
          isTouch
            ? `
          <div class="joystick-zone" id="joyZone"><div class="joystick-knob" id="joyKnob"></div></div>
          <div class="touch-actions">
            <button class="touch-btn" id="tBtnJump">Jump</button>
            <button class="touch-btn primary" id="tBtnAct">Act</button>
            <button class="touch-btn" id="tBtnSprint">Run</button>
            <button class="touch-btn" id="tBtnAtk">Hit</button>
          </div>`
            : ""
        }
      </div>
    `;

    this.content.querySelector("#btnHudCraft")?.addEventListener("click", () => this.togglePanel("craft"));
    this.content.querySelector("#btnHudBuild")?.addEventListener("click", () => this.togglePanel("build"));
    this.content.querySelector("#btnHudBag")?.addEventListener("click", () => this.togglePanel("bag"));
    this.content.querySelector("#btnHudChat")?.addEventListener("click", () => {
      this.chatOpen = !this.chatOpen;
      this._renderChatBox();
    });
    this.content.querySelector("#btnHudPause")?.addEventListener("click", () => this.togglePanel("pause"));
    this.content.querySelector("#minimapCanvas")?.setAttribute("title", "Open Island Map (M)");
    this.content.querySelector("#minimapCanvas")?.addEventListener("click", () => this.togglePanel("map"));
    this.content.querySelector("#interactPrompt")?.addEventListener("click", () => this.gc.triggerInteract());
    this.content.querySelector("#btnBoatConvert")?.addEventListener("click", () => this.gc.convertBoat());

    if (isTouch) this._bindMobileControls();
    this._renderChatBox();
    this._renderBuildToolbar();
  }

  _bindMobileControls() {
    const zone = this.content.querySelector("#joyZone");
    const knob = this.content.querySelector("#joyKnob");
    if (zone && knob) {
      let activePtrId = null;
      const maxR = 40;
      const deadzone = 0.1;

      const updateJoy = (cx, cy) => {
        const rect = zone.getBoundingClientRect();
        let dx = cx - (rect.left + rect.width / 2);
        let dy = cy - (rect.top + rect.height / 2);
        const dist = Math.hypot(dx, dy);
        if (dist > maxR) {
          dx = (dx / dist) * maxR;
          dy = (dy / dist) * maxR;
        }
        knob.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
        let nx = dx / maxR;
        let ny = dy / maxR;
        const mag = Math.hypot(nx, ny);
        if (mag < deadzone) {
          nx = 0;
          ny = 0;
        } else {
          // Rescale smoothly outside deadzone so slow walking feels natural
          const scaled = (mag - deadzone) / (1 - deadzone);
          nx = (nx / mag) * scaled;
          ny = (ny / mag) * scaled;
        }
        this.gc.controls.setJoystick(nx, ny);
      };

      const reset = () => {
        activePtrId = null;
        knob.style.transition = "transform 0.12s ease-out";
        knob.style.transform = "translate3d(0px, 0px, 0)";
        this.gc.controls.setJoystick(0, 0);
        zone.classList.remove("active");
      };

      zone.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (activePtrId !== null) return;
        activePtrId = e.pointerId;
        try { zone.setPointerCapture(e.pointerId); } catch {}
        knob.style.transition = "none";
        zone.classList.add("active");
        updateJoy(e.clientX, e.clientY);
      });

      zone.addEventListener("pointermove", (e) => {
        if (e.pointerId !== activePtrId) return;
        e.preventDefault();
        e.stopPropagation();
        updateJoy(e.clientX, e.clientY);
      });

      zone.addEventListener("pointerup", (e) => {
        if (e.pointerId === activePtrId) {
          e.preventDefault();
          reset();
        }
      });

      zone.addEventListener("pointercancel", (e) => {
        if (e.pointerId === activePtrId) reset();
      });

      zone.addEventListener("lostpointercapture", () => {
        if (activePtrId !== null) reset();
      });
    }

    const bindHold = (id, fn) => {
      const btn = this.content.querySelector(id);
      if (!btn) return;
      btn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        btn.classList.add("pressed");
        fn(true);
      });
      const stop = (e) => {
        e.stopPropagation();
        btn.classList.remove("pressed");
        fn(false);
      };
      btn.addEventListener("pointerup", stop);
      btn.addEventListener("pointercancel", stop);
      btn.addEventListener("pointerleave", stop);
    };

    bindHold("#tBtnSprint", (on) => this.gc.controls.setSprint(on));
    this.content.querySelector("#tBtnJump")?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.gc.controls.queueJump();
    });
    this.content.querySelector("#tBtnAct")?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.gc.triggerInteract();
    });
    this.content.querySelector("#tBtnAtk")?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.gc.triggerAttack();
    });
  }

  _renderChatBox() {
    const anchor = this.content.querySelector("#chatAnchor");
    if (!anchor) return;
    this.lastChatSig = "";
    if (this.mode !== "multi" || !this.chatOpen) {
      anchor.innerHTML = "";
      return;
    }
    anchor.innerHTML = `
      <div class="hud-glass chat-panel">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div style="display:flex;gap:5px;">
            <button class="btn btn-sm ${this.chatChannel === "all" ? "btn-amber" : ""}" id="chAll">All</button>
            <button class="btn btn-sm ${this.chatChannel === "team" ? "btn-lagoon" : ""}" id="chTeam">Team</button>
          </div>
          <button class="btn btn-sm" id="chClose">✕</button>
        </div>
        <div class="chat-log" id="chatLog"></div>
        <form class="chat-form" id="chatForm">
          <input type="text" id="chatInput" maxlength="180" placeholder="Message team..." style="padding:6px 8px;font-size:0.78rem;" />
          <button type="submit" class="btn btn-lagoon btn-sm">Send</button>
        </form>
      </div>
    `;
    anchor.querySelector("#chAll")?.addEventListener("click", () => { this.chatChannel = "all"; this._renderChatBox(); this._updateChatLog(this.hudSnap?.chat || []); });
    anchor.querySelector("#chTeam")?.addEventListener("click", () => { this.chatChannel = "team"; this._renderChatBox(); this._updateChatLog(this.hudSnap?.chat || []); });
    anchor.querySelector("#chClose")?.addEventListener("click", () => { this.chatOpen = false; this.gc.controls.setChatFocused(false); anchor.innerHTML = ""; });
    const input = anchor.querySelector("#chatInput");
    input?.addEventListener("focus", () => this.gc.controls.setChatFocused(true));
    input?.addEventListener("blur", () => this.gc.controls.setChatFocused(false));
    anchor.querySelector("#chatForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const text = input?.value?.trim();
      if (text) {
        this.net.send("chat", { text, channel: this.chatChannel });
        input.value = "";
      }
    });
    this._updateChatLog(this.hudSnap?.chat || []);
  }

  _updateChatLog(messages) {
    const log = this.content.querySelector("#chatLog");
    if (!log) return;
    const filtered = messages.filter((m) => m.channel === "system" || this.chatChannel === "all" || m.channel === "team");
    const sig = filtered.map((m) => m.id).join(",");
    if (sig === this.lastChatSig) return;
    this.lastChatSig = sig;
    log.innerHTML = filtered
      .slice(-24)
      .map(
        (m) => `
      <div class="chat-msg ${m.channel}">
        <strong>${escapeHtml(m.senderName)}:</strong> ${escapeHtml(m.text)}
      </div>`
      )
      .join("");
    log.scrollTop = log.scrollHeight;
  }

  _renderBuildToolbar() {
    const box = this.content.querySelector("#buildToolbar");
    if (!box) return;
    if (!this.gc.buildType) {
      box.innerHTML = "";
      return;
    }
    const spec = STRUCTURES[this.gc.buildType];
    box.innerHTML = `
      <div class="hud-glass build-bar">
        <span style="font-size:0.78rem;font-weight:700;color:#ffe09c;">Placing: ${escapeHtml(spec?.name || "")}</span>
        <button class="btn btn-sm" id="btnBuildRot">Rotate (R)</button>
        <button class="btn btn-amber btn-sm" id="btnBuildOk">Place</button>
        <button class="btn btn-danger btn-sm" id="btnBuildCancel">Cancel</button>
      </div>
    `;
    box.querySelector("#btnBuildRot")?.addEventListener("click", () => this.gc.rotateBuild());
    box.querySelector("#btnBuildOk")?.addEventListener("click", () => this.gc.confirmBuild());
    box.querySelector("#btnBuildCancel")?.addEventListener("click", () => this.gc.setBuildMode(null));
  }

  updateHud(snap) {
    this.hudSnap = snap;
    if (this.mode !== "solo" && this.mode !== "multi") return;

    const me = snap.me;
    if (me) {
      const setBar = (valId, barId, v) => {
        const vv = Math.round(v ?? 0);
        const ve = this.content.querySelector(valId);
        const be = this.content.querySelector(barId);
        if (ve) ve.textContent = String(vv);
        if (be) be.style.width = `${vv}%`;
      };
      setBar("#valHp", "#barHp", me.health);
      setBar("#valFood", "#barFood", me.hunger);
      setBar("#valWater", "#barWater", me.thirst);
    }

    const bp = snap.boat?.repairProgress ?? 0;
    const vb = this.content.querySelector("#valBoat");
    const bb = this.content.querySelector("#barBoat");
    if (vb) vb.textContent = snap.boat?.repaired ? "READY" : `${bp}%`;
    if (bb) bb.style.width = `${bp}%`;

    const hour = Math.floor((snap.dayTime * 24 + 6) % 24);
    const dayEl = this.content.querySelector("#hudDay");
    if (dayEl) dayEl.textContent = `Day ${snap.dayCount} • ${String(hour).padStart(2, "0")}:00 • ${snap.weather}`;

    const roomEl = this.content.querySelector("#hudRoom");
    if (roomEl) {
      roomEl.textContent =
        snap.mode === "multi"
          ? `${snap.roomCode} • ${snap.connectedCount}P • ${snap.ping}ms`
          : "SOLO SAVE";
    }

    // Proximity prompt
    const pEl = this.content.querySelector("#interactPrompt");
    if (pEl) {
      if (snap.prompt) {
        pEl.classList.remove("hidden");
        pEl.textContent = this.gc.controls.isTouchDevice
          ? snap.prompt.label
          : `[E] ${snap.prompt.label}`;
      } else {
        pEl.classList.add("hidden");
      }
    }

    // Boat <-> Ship convert button when sailing or near vessel
    const convBtn = this.content.querySelector("#btnBoatConvert");
    if (convBtn) {
      const distToBoat = snap.boat && me ? Math.hypot(me.x - snap.boat.x, me.z - snap.boat.z) : Infinity;
      const showConv = Boolean(snap.boat) && (me?.status === "sailing" || distToBoat < 9);
      convBtn.classList.toggle("hidden", !showConv);
      if (showConv) {
        convBtn.textContent = snap.boat.boatType === "ship" ? "Convert to Boat" : "Convert to Ship";
      }
    }

    // Hotbar (patch only when quantities/equipped change so clicks/taps never miss mid-press!)
    const hb = this.content.querySelector("#hotbarRow");
    if (hb) {
      const hbSig = `${snap.equipped}|${snap.hotbar.map((id) => `${id}:${snap.inventory[id] || 0}`).join(",")}`;
      if (hbSig !== this.lastHotbarSig) {
        this.lastHotbarSig = hbSig;
        hb.innerHTML = snap.hotbar
          .map((id, i) => {
            const qty = snap.inventory[id] || 0;
            const active = snap.equipped === id;
            return `
            <button class="hotbar-slot ${active ? "active" : ""}" data-hb="${i}">
              <span class="slot-key">${i + 1}</span>
              <span>${escapeHtml((ITEMS[id]?.name || id).split(" ").pop())}</span>
              ${qty > 0 ? `<span class="slot-qty">${qty}</span>` : ""}
            </button>`;
          })
          .join("");
        hb.querySelectorAll("[data-hb]").forEach((b) => {
          b.addEventListener("click", () => this.gc.selectHotbarSlot(Number(b.dataset.hb)));
        });
      }
    }

    // Team missions (patch only when progress/completion changes)
    const mb = this.content.querySelector("#missionBox");
    if (mb) {
      const mSig = `${snap.mode}|${snap.missions.slice(0, 5).map((m) => `${m.id}:${m.progress}/${m.target}:${m.completed ? 1 : 0}`).join(",")}`;
      if (mSig !== this.lastMissionSig) {
        this.lastMissionSig = mSig;
        mb.innerHTML = `
          <div style="font-weight:800;font-size:0.7rem;letter-spacing:0.08em;color:#f3d291;text-transform:uppercase;margin-bottom:4px;">
            ${snap.mode === "multi" ? "Team Objectives" : "Island Missions"}
          </div>
          ${snap.missions
            .slice(0, 5)
            .map(
              (m) => `
            <div class="mission-item ${m.completed ? "done" : ""}">
              <span>${escapeHtml(m.title)}</span>
              <span>${m.progress}/${m.target}</span>
            </div>`
            )
            .join("")}
        `;
      }
    }

    // Chat log update
    if (this.chatOpen && snap.mode === "multi") {
      this._updateChatLog(snap.chat);
    }

    this._drawMinimap(snap);

    // Keep open modals live without brittle fixed timeouts
    if (this.activeModal === "map") {
      this._drawIslandMap(this.modalLayer.querySelector("#fullMapCanvas"), snap);
    } else if (["craft", "build", "bag", "storage"].includes(this.activeModal)) {
      const st = this.activeModal === "storage"
        ? this.gc.getActiveState()?.structures?.get(this.activeStorageId)
        : null;
      const othersSig = this.activeModal === "bag"
        ? (snap.players || []).map((p) => `${p.sessionId}:${p.name}`).join(",")
        : "";
      const sig = `${this.activeModal}|${JSON.stringify(snap.inventory || {})}|${st?.storageJson || ""}|${othersSig}`;
      if (sig !== this.lastModalDataSig) {
        this.lastModalDataSig = sig;
        this.renderModal();
      }
    }
  }

  _drawIslandMap(canvas, snap) {
    if (!canvas || !snap) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const half = w / 2;
    ctx.clearRect(0, 0, w, w);

    const scale = w / 960; // Full 1 km × 1 km map ratio
    const toX = (wx) => half + wx * scale;
    const toY = (wz) => half + wz * scale;

    // Deep ocean backdrop
    ctx.fillStyle = "rgba(8, 42, 62, 0.94)";
    ctx.fillRect(0, 0, w, w);

    // Subtle 1 km grid lines on full map
    if (w >= 200) {
      ctx.strokeStyle = "rgba(160, 225, 240, 0.08)";
      ctx.lineWidth = 1;
      for (let g = 1; g < 4; g++) {
        const p = (w * g) / 4;
        ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, w); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(w, p); ctx.stroke();
      }
    }

    const drawIsland = (cx, cz, rSand, rGrass) => {
      ctx.fillStyle = "rgba(218, 198, 145, 0.8)";
      ctx.beginPath(); ctx.arc(toX(cx), toY(cz), rSand * scale, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(74, 134, 62, 0.9)";
      ctx.beginPath(); ctx.arc(toX(cx), toY(cz), rGrass * scale, 0, Math.PI * 2); ctx.fill();
    };

    // All 5 archipelago islands across 1 km × 1 km
    drawIsland(0, 0, 86, 66);
    drawIsland(64, 48, 32, 20);
    drawIsland(LIGHTHOUSE_ISLAND.x, LIGHTHOUSE_ISLAND.z, 26, 15);
    drawIsland(220, -260, 64, 46);
    drawIsland(-290, 180, 70, 52);

    // Landmarks
    const showLabels = w >= 200;
    const drawMark = (wx, wz, color, label, r = 4, labelBelow = false) => {
      const px = toX(wx);
      const py = toY(wz);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
      if (showLabels) {
        ctx.font = "bold 11px Plus Jakarta Sans, sans-serif";
        ctx.fillStyle = "#f7f3e8";
        ctx.textAlign = "center";
        ctx.fillText(label, px, labelBelow ? py + r + 12 : py - r - 4);
      }
    };

    drawMark(CAVE_CENTER.x, CAVE_CENTER.z, "#5ee7ff", "Cave", showLabels ? 5 : 3);
    drawMark(DOCK_POS.x, DOCK_POS.z, "#ffca62", "Dock", showLabels ? 5 : 3, true);
    drawMark(LIGHTHOUSE_ISLAND.x, LIGHTHOUSE_ISLAND.z, "#fff5ce", "Lighthouse", showLabels ? 5 : 3.2);
    drawMark(220, -260, "#7df2a8", "Atoll", showLabels ? 4.5 : 2.5);
    drawMark(-290, 180, "#ffb88c", "Coral Peak", showLabels ? 4.5 : 2.5);
    if (snap.boat) {
      drawMark(
        snap.boat.x,
        snap.boat.z,
        snap.boat.repaired ? "#6df7d8" : "#f08c4b",
        snap.boat.boatType === "ship" ? "Ship" : "Boat",
        showLabels ? 4.5 : 2.5,
        false
      );
    }

    // Players
    snap.players.forEach((p) => {
      if (!p.connected) return;
      const isMe = p.sessionId === snap.me?.sessionId;
      const color = isMe ? "#ffffff" : p.status === "downed" ? "#ff5c52" : "#3cf0e4";
      drawMark(p.x, p.z, color, isMe ? "You" : p.name, showLabels ? (isMe ? 5.5 : 4.5) : (isMe ? 4 : 3.2));
    });
  }

  _drawMinimap(snap) {
    const canvas = this.content.querySelector("#minimapCanvas");
    if (!canvas) return;
    this._drawIslandMap(canvas, snap);
  }

  renderModal() {
    if (!this.activeModal) {
      this.modalLayer.innerHTML = "";
      return;
    }
    const inv = this.gc.getLocalInventory();
    const costStr = (c) => Object.entries(c).map(([k, v]) => `${v} ${ITEMS[k]?.name || k}`).join(", ");
    const canAfford = (c) => Object.entries(c).every(([k, v]) => (inv[k] || 0) >= v);

    let title = "";
    let body = "";

    if (this.activeModal === "craft") {
      title = "Crafting & Cooking";
      body = `<div class="list-grid">
        ${RECIPES.map(
          (r) => `
          <div class="item-card">
            <strong>${escapeHtml(r.name)} (${r.output.qty}x)</strong>
            <small>Station: ${escapeHtml(r.station)} • Need: ${escapeHtml(costStr(r.cost))}</small>
            <button class="btn btn-sm ${canAfford(r.cost) ? "btn-amber" : ""}" data-craft="${r.id}">Craft</button>
          </div>`
        ).join("")}
      </div>`;
    } else if (this.activeModal === "build") {
      title = "Base Building";
      body = `<div class="list-grid">
        ${Object.values(STRUCTURES)
          .map(
            (s) => `
          <div class="item-card">
            <strong>${escapeHtml(s.name)}</strong>
            <small>Cost: ${escapeHtml(costStr(s.cost))}</small>
            <button class="btn btn-sm ${canAfford(s.cost) ? "btn-lagoon" : ""}" data-build="${s.id}">Place Blueprint</button>
          </div>`
          )
          .join("")}
      </div>`;
    } else if (this.activeModal === "bag") {
      title = this.mode === "multi" ? "Inventory & Team Players" : "Inventory";
      const items = Object.entries(inv);
      const others = (this.hudSnap?.players || []).filter((p) => p.sessionId !== this.hudSnap?.me?.sessionId);
      if (others.length > 0 && !others.some((p) => p.sessionId === this.selectedShareTarget)) {
        this.selectedShareTarget = others[0].sessionId;
      }
      body = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:8px;">
          <h3 style="margin:0;font-size:0.9rem;color:#f3d291;">Backpack</h3>
          ${
            others.length > 1
              ? `<div style="display:flex;align-items:center;gap:6px;font-size:0.76rem;color:var(--sand-muted);">
                   <span>Share with:</span>
                   <select id="shareTargetSelect" style="width:auto;padding:4px 8px;font-size:0.76rem;">
                     ${others.map((p) => `<option value="${escapeHtml(p.sessionId)}" ${p.sessionId === this.selectedShareTarget ? "selected" : ""}>${escapeHtml(p.name)}</option>`).join("")}
                   </select>
                 </div>`
              : ""
          }
        </div>
        <div class="list-grid" style="margin-bottom:14px;">
          ${
            items.length === 0
              ? `<small style="color:var(--sand-muted);">Your backpack is empty.</small>`
              : items
                  .map(([id, qty]) => {
                    const spec = ITEMS[id];
                    const usable = ["food", "drink", "medical"].includes(spec?.category);
                    return `
                  <div class="item-card">
                    <strong>${escapeHtml(spec?.name || id)} × ${qty}</strong>
                    <div style="display:flex;gap:5px;flex-wrap:wrap;">
                      ${usable ? `<button class="btn btn-amber btn-sm" data-use="${id}">Use</button>` : ""}
                      ${others.length > 0 ? `<button class="btn btn-lagoon btn-sm" data-share="${id}">Share 1</button>` : ""}
                    </div>
                  </div>`;
                  })
                  .join("")
          }
        </div>
        ${
          this.mode === "multi"
            ? `<h3 style="margin:0 0 8px;font-size:0.9rem;color:#f3d291;">Connected Players (${others.length + 1})</h3>
               <div class="player-list">
                ${others
                  .map((p) => {
                    const muted = this.gc.mutedPlayers.has(p.sessionId);
                    const blocked = this.gc.blockedPlayers.has(p.sessionId);
                    return `
                    <div class="player-row">
                      <div class="player-meta">${renderAvatarSvg(p.avatar, 32)}<strong>${escapeHtml(p.name)}</strong></div>
                      <div style="display:flex;gap:6px;">
                        <button class="btn btn-sm" data-mute="${p.sessionId}">${muted ? "Unmute" : "Mute"}</button>
                        <button class="btn btn-sm btn-danger" data-block="${p.sessionId}">${blocked ? "Unblock" : "Block"}</button>
                      </div>
                    </div>`;
                  })
                  .join("")}
               </div>`
            : ""
        }
      `;
    } else if (this.activeModal === "storage") {
      title = "Shared Storage Box";
      const st = this.gc.getActiveState()?.structures?.get(this.activeStorageId);
      let box = {};
      try { box = JSON.parse(st?.storageJson || "{}"); } catch {}
      body = st
        ? `
        <div class="lobby-grid">
          <div class="sub-section">
            <h3>Box Contents</h3>
            ${Object.entries(box).map(([id, q]) => `<div class="public-room-item"><span>${escapeHtml(ITEMS[id]?.name || id)} × ${q}</span><button class="btn btn-sm btn-lagoon" data-s-out="${id}">Take 1</button></div>`).join("") || "<small>Empty</small>"}
          </div>
          <div class="sub-section">
            <h3>Your Bag</h3>
            ${Object.entries(inv).map(([id, q]) => `<div class="public-room-item"><span>${escapeHtml(ITEMS[id]?.name || id)} × ${q}</span><button class="btn btn-sm btn-amber" data-s-in="${id}">Store 1</button></div>`).join("") || "<small>Empty</small>"}
          </div>
        </div>`
        : `<small style="color:var(--sand-muted);">This storage box is no longer available.</small>`;
    } else if (this.activeModal === "map") {
      title = "Island Map";
      body = `
        <div style="display:flex;flex-direction:column;align-items:center;gap:10px;">
          <canvas id="fullMapCanvas" width="320" height="320" style="width:100%;max-width:360px;aspect-ratio:1/1;border-radius:14px;border:1px solid var(--glass-border);"></canvas>
          <div style="display:flex;gap:12px;flex-wrap:wrap;justify-content:center;font-size:0.75rem;color:var(--sand-muted);">
            <span>⚪ You</span><span>🟦 Teammates</span><span>🔴 Downed</span><span>🟨 Dock</span><span>🔹 Cave</span><span>⬜ Lighthouse</span>
          </div>
        </div>
      `;
    } else if (this.activeModal === "settings") {
      const s = this.gc.settings;
      title = "Graphics & Performance Settings";
      body = `
        <div class="preset-row">
          ${[
            ["low", "Low", "Battery Saver"],
            ["medium", "Medium", "Balanced"],
            ["high", "High", "HD Quality"],
            ["ultra", "Ultra", "1080p+ Max"],
            ["4k", "4K", "Ultra HD 2160p"],
          ]
            .map(
              ([id, name, sub]) => `
            <button type="button" class="preset-btn ${s.preset === id ? "active" : ""}" data-preset="${id}">
              ${name}<small>${sub}</small>
            </button>`
            )
            .join("")}
        </div>
        <div class="settings-grid">
          <div class="setting-row">
            <div><label for="setRes">Resolution</label><small>Render buffer target</small></div>
            <select id="setRes">
              <option value="auto" ${s.resolution === "auto" ? "selected" : ""}>Auto</option>
              <option value="720p" ${s.resolution === "720p" ? "selected" : ""}>720p</option>
              <option value="1080p" ${s.resolution === "1080p" ? "selected" : ""}>1080p Full HD</option>
              <option value="4k" ${s.resolution === "4k" ? "selected" : ""}>4K Ultra HD (2160p)</option>
              <option value="native" ${s.resolution === "native" ? "selected" : ""}>Native DPR</option>
            </select>
          </div>
          <div class="setting-row">
            <div><label for="setShadows">Shadows</label><small>Live sunlight shadow map</small></div>
            <select id="setShadows">
              <option value="off" ${s.shadows === "off" ? "selected" : ""}>Off</option>
              <option value="1024" ${s.shadows === "1024" ? "selected" : ""}>Medium (1024)</option>
              <option value="2048" ${s.shadows === "2048" ? "selected" : ""}>High (2048)</option>
            </select>
          </div>
          <div class="setting-row">
            <div><label for="setWater">Water Quality</label><small>Caustics & double foam</small></div>
            <select id="setWater">
              <option value="fast" ${s.waterQuality === "fast" ? "selected" : ""}>Fast</option>
              <option value="high" ${s.waterQuality === "high" ? "selected" : ""}>High (Reef FX)</option>
            </select>
          </div>
          <div class="setting-row">
            <div><label for="setDist">View Distance</label><small>Horizon fog & draw range</small></div>
            <select id="setDist">
              <option value="short" ${s.viewDistance === "short" ? "selected" : ""}>Short</option>
              <option value="normal" ${s.viewDistance === "normal" ? "selected" : ""}>Normal</option>
              <option value="far" ${s.viewDistance === "far" ? "selected" : ""}>Far</option>
            </select>
          </div>
          <div class="setting-row">
            <div><label for="setParticles">Particles</label><small>Sparks, smoke & rain</small></div>
            <select id="setParticles">
              <option value="low" ${s.particles === "low" ? "selected" : ""}>Low</option>
              <option value="normal" ${s.particles === "normal" ? "selected" : ""}>Normal</option>
              <option value="high" ${s.particles === "high" ? "selected" : ""}>High</option>
            </select>
          </div>
          <div class="setting-row">
            <div><label for="setFpsCap">FPS Cap</label><small>Save heat on phones</small></div>
            <select id="setFpsCap">
              <option value="0" ${s.fpsCap === 0 ? "selected" : ""}>Uncapped</option>
              <option value="60" ${s.fpsCap === 60 ? "selected" : ""}>60 FPS</option>
              <option value="30" ${s.fpsCap === 30 ? "selected" : ""}>30 FPS</option>
            </select>
          </div>
          <div class="setting-row">
            <div><label for="setShowFps">Show FPS Counter</label><small>Live FPS, ms & resolution</small></div>
            <input type="checkbox" class="toggle-switch" id="setShowFps" ${s.showFps ? "checked" : ""} />
          </div>
          <div class="setting-row">
            <div><label for="setAA">Anti-Aliasing (FXAA)</label><small>Smooth jagged edges</small></div>
            <input type="checkbox" class="toggle-switch" id="setAA" ${s.antialias ? "checked" : ""} />
          </div>
          <div class="setting-row">
            <div><label for="setBloom">Bloom & Glow</label><small>Fire, crystal & beacon glow</small></div>
            <input type="checkbox" class="toggle-switch" id="setBloom" ${s.bloom ? "checked" : ""} />
          </div>
          <div class="setting-row">
            <div><label for="setSharpen">Crisp Sharpening</label><small>1080p edge clarity boost</small></div>
            <input type="checkbox" class="toggle-switch" id="setSharpen" ${s.sharpen ? "checked" : ""} />
          </div>
          <div class="setting-row">
            <div><label for="setAdaptive">Adaptive Resolution</label><small>Auto-smooth FPS drops</small></div>
            <input type="checkbox" class="toggle-switch" id="setAdaptive" ${s.adaptiveRes ? "checked" : ""} />
          </div>
          <div class="setting-row">
            <div><label for="setFov">Camera FOV (<span id="valFov">${s.fov}°</span>)</label><small>Field of view</small></div>
            <input type="range" id="setFov" min="50" max="88" step="1" value="${s.fov}" />
          </div>
          <div class="setting-row" style="grid-column:1 / -1;">
            <div><label for="setSens">Camera Sensitivity (<span id="valSens">${s.sensitivity.toFixed(1)}×</span>)</label><small>Touch & mouse look speed</small></div>
            <input type="range" id="setSens" min="0.4" max="2.2" step="0.1" value="${s.sensitivity}" style="width:160px;" />
          </div>
        </div>
        <div style="display:flex;gap:10px;justify-content:space-between;flex-wrap:wrap;margin-top:14px;">
          <button class="btn btn-sm" id="btnResetSettings">Reset Defaults</button>
          <button class="btn btn-lagoon btn-sm" id="btnOpenInfoFromSettings">Graphics & Game Info</button>
        </div>
      `;
    } else if (this.activeModal === "info") {
      const info = this.gc.getGraphicsInfo();
      title = "Game Info & Live Graphics";
      body = `
        <div class="info-stats-grid">
          <div class="info-stat-box"><span>Live FPS</span><strong id="infoLiveFps">${info.fps} FPS (${info.frameMs} ms)</strong></div>
          <div class="info-stat-box"><span>Render Resolution</span><strong id="infoLiveRes">${info.width}×${info.height}</strong></div>
          <div class="info-stat-box"><span>Quality Preset</span><strong>${escapeHtml(info.preset.toUpperCase())} (${escapeHtml(info.resolution.toUpperCase())})</strong></div>
          <div class="info-stat-box"><span>WebGL Engine</span><strong>${escapeHtml(info.webgl)} • DPR ${info.dpr}×</strong></div>
          <div class="info-stat-box"><span>Active Meshes</span><strong>${info.activeMeshes}</strong></div>
          <div class="info-stat-box"><span>Audio</span><strong>${this.gc.sound.muted ? "Muted" : "Enabled"}</strong></div>
          <div class="info-stat-box" style="grid-column:1 / -1;"><span>GPU Renderer</span><strong>${escapeHtml(info.gpu)}</strong></div>
        </div>
        <div class="guide-list">
          <div class="guide-card">
            <strong>PC Controls</strong>
            WASD / Arrows move • Shift sprint • Space jump • Drag mouse to look • Scroll zoom • E gather/interact • F attack • B build • C craft • M map • T/Enter chat • 1–5 hotbar.
          </div>
          <div class="guide-card">
            <strong>Mobile Controls</strong>
            Left virtual joystick move • Drag ocean/sky to turn camera • Act button gather/revive/open • Jump/Run/Hit buttons • Tap minimap for Island Map.
          </div>
          <div class="guide-card">
            <strong>Survival Objectives</strong>
            Gather Timber, Sandstone & Cave Crystals. Light Campfires to cook meals & heal. Repair the dock Sailboat to 100% and sail to Lighthouse Island.
          </div>
          <div class="guide-card">
            <strong>Multiplayer & Developer</strong>
            Up to 8 players (4 target). Create private/public rooms, revive downed friends, share items & storage. Built by <b>${escapeHtml(DEVELOPER_NAME)}</b> with Babylon.js & Colyseus.
          </div>
        </div>
        <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:14px;">
          <button class="btn btn-amber btn-sm" id="btnOpenSettingsFromInfo">Graphics Settings</button>
        </div>
      `;
    } else if (this.activeModal === "pause") {
      title = this.mode === "multi" ? `Room ${escapeHtml(this.hudSnap?.roomCode || "")}` : "Game Menu";
      body = `
        <div style="display:flex;flex-direction:column;gap:10px;max-width:340px;margin:0 auto;">
          <button class="btn btn-amber" id="btnResume">Resume Game</button>
          <button class="btn btn-lagoon" id="btnOpenSettings">Graphics & Performance (${this.gc.settings.preset.toUpperCase()})</button>
          <button class="btn" id="btnOpenInfo">Game Info & Controls</button>
          <button class="btn" id="btnMuteAudio">${this.gc.sound.muted ? "Unmute Audio" : "Mute Audio"}</button>
          ${this.mode === "solo" ? `<button class="btn btn-lagoon" id="btnSaveSolo">Save Progress</button>` : ""}
          ${this.mode === "multi" ? `<button class="btn" id="btnCopyRoomCode">Copy Room Code</button>` : ""}
          <button class="btn btn-danger" id="btnLeaveGame">${this.mode === "multi" ? "Leave Room" : "Exit to Menu"}</button>
        </div>
      `;
    }

    this.modalLayer.innerHTML = `
      <div class="overlay-backdrop" id="modalBackdrop">
        <div class="panel-card" style="max-width:680px;">
          <div class="panel-header">
            <h2>${title}</h2>
            <button class="btn btn-sm" id="modalClose">Close</button>
          </div>
          ${body}
        </div>
      </div>
    `;

    if (this.activeModal === "map") {
      this._drawIslandMap(this.modalLayer.querySelector("#fullMapCanvas"), this.hudSnap);
    }

    this.modalLayer.querySelector("#modalClose")?.addEventListener("click", () => { this.activeModal = null; this.renderModal(); });
    this.modalLayer.querySelector("#modalBackdrop")?.addEventListener("click", (e) => {
      if (e.target.id === "modalBackdrop") { this.activeModal = null; this.renderModal(); }
    });
    this.modalLayer.querySelector("#shareTargetSelect")?.addEventListener("change", (e) => {
      this.selectedShareTarget = e.target.value;
    });
    this.modalLayer.querySelectorAll("[data-craft]").forEach((b) => b.addEventListener("click", () => {
      this.gc.craftRecipe(b.dataset.craft);
      if (this.mode === "solo") this.renderModal();
    }));
    this.modalLayer.querySelectorAll("[data-build]").forEach((b) => b.addEventListener("click", () => {
      this.gc.setBuildMode(b.dataset.build);
      this.activeModal = null;
      this.renderModal();
      this._renderBuildToolbar();
    }));
    this.modalLayer.querySelectorAll("[data-use]").forEach((b) => b.addEventListener("click", () => {
      this.gc.consumeItem(b.dataset.use);
      if (this.mode === "solo") this.renderModal();
    }));
    this.modalLayer.querySelectorAll("[data-share]").forEach((b) => b.addEventListener("click", () => {
      const targetId = this.modalLayer.querySelector("#shareTargetSelect")?.value || this.selectedShareTarget;
      if (targetId) this.gc.shareItem(targetId, b.dataset.share, 1);
    }));
    this.modalLayer.querySelectorAll("[data-mute]").forEach((b) => b.addEventListener("click", () => {
      this.gc.toggleMutePlayer(b.dataset.mute);
      this.renderModal();
    }));
    this.modalLayer.querySelectorAll("[data-block]").forEach((b) => b.addEventListener("click", () => {
      this.gc.toggleBlockPlayer(b.dataset.block);
      this.renderModal();
    }));
    this.modalLayer.querySelectorAll("[data-s-in]").forEach((b) => b.addEventListener("click", () => {
      this.gc.storageTransfer(this.activeStorageId, b.dataset.sIn, "deposit", 1);
      if (this.mode === "solo") this.renderModal();
    }));
    this.modalLayer.querySelectorAll("[data-s-out]").forEach((b) => b.addEventListener("click", () => {
      this.gc.storageTransfer(this.activeStorageId, b.dataset.sOut, "withdraw", 1);
      if (this.mode === "solo") this.renderModal();
    }));

    // Graphics & Performance Settings bindings
    this.modalLayer.querySelectorAll("[data-preset]").forEach((b) => b.addEventListener("click", () => {
      const preset = b.dataset.preset;
      if (QUALITY_PRESETS[preset]) {
        this.gc.applyGraphicsPreset(preset);
        this.renderModal();
      }
    }));
    this.modalLayer.querySelector("#setRes")?.addEventListener("change", (e) => {
      this.gc.updateGraphicsSettings({ resolution: e.target.value });
    });
    this.modalLayer.querySelector("#setShadows")?.addEventListener("change", (e) => {
      this.gc.updateGraphicsSettings({ shadows: e.target.value });
    });
    this.modalLayer.querySelector("#setWater")?.addEventListener("change", (e) => {
      this.gc.updateGraphicsSettings({ waterQuality: e.target.value });
    });
    this.modalLayer.querySelector("#setDist")?.addEventListener("change", (e) => {
      this.gc.updateGraphicsSettings({ viewDistance: e.target.value });
    });
    this.modalLayer.querySelector("#setParticles")?.addEventListener("change", (e) => {
      this.gc.updateGraphicsSettings({ particles: e.target.value });
    });
    this.modalLayer.querySelector("#setFpsCap")?.addEventListener("change", (e) => {
      this.gc.updateGraphicsSettings({ fpsCap: Number(e.target.value) || 0 });
    });
    this.modalLayer.querySelector("#setShowFps")?.addEventListener("change", (e) => {
      this.gc.updateGraphicsSettings({ showFps: e.target.checked });
    });
    this.modalLayer.querySelector("#setAA")?.addEventListener("change", (e) => {
      this.gc.updateGraphicsSettings({ antialias: e.target.checked });
    });
    this.modalLayer.querySelector("#setBloom")?.addEventListener("change", (e) => {
      this.gc.updateGraphicsSettings({ bloom: e.target.checked });
    });
    this.modalLayer.querySelector("#setSharpen")?.addEventListener("change", (e) => {
      this.gc.updateGraphicsSettings({ sharpen: e.target.checked });
    });
    this.modalLayer.querySelector("#setAdaptive")?.addEventListener("change", (e) => {
      this.gc.updateGraphicsSettings({ adaptiveRes: e.target.checked });
    });
    this.modalLayer.querySelector("#setFov")?.addEventListener("input", (e) => {
      const fov = Number(e.target.value);
      const lbl = this.modalLayer.querySelector("#valFov");
      if (lbl) lbl.textContent = `${fov}°`;
      this.gc.updateGraphicsSettings({ fov });
    });
    this.modalLayer.querySelector("#setSens")?.addEventListener("input", (e) => {
      const sensitivity = Number(e.target.value);
      const lbl = this.modalLayer.querySelector("#valSens");
      if (lbl) lbl.textContent = `${sensitivity.toFixed(1)}×`;
      this.gc.updateGraphicsSettings({ sensitivity });
    });
    this.modalLayer.querySelector("#btnResetSettings")?.addEventListener("click", () => {
      this.gc.updateGraphicsSettings(getDefaultSettings());
      this.toast("ok", "Graphics settings reset to defaults.");
      this.renderModal();
    });
    this.modalLayer.querySelector("#btnOpenInfoFromSettings")?.addEventListener("click", () => {
      this.activeModal = "info";
      this.renderModal();
    });
    this.modalLayer.querySelector("#btnOpenSettingsFromInfo")?.addEventListener("click", () => {
      this.activeModal = "settings";
      this.renderModal();
    });

    this.modalLayer.querySelector("#btnResume")?.addEventListener("click", () => { this.activeModal = null; this.renderModal(); });
    this.modalLayer.querySelector("#btnOpenSettings")?.addEventListener("click", () => {
      this.activeModal = "settings";
      this.renderModal();
    });
    this.modalLayer.querySelector("#btnOpenInfo")?.addEventListener("click", () => {
      this.activeModal = "info";
      this.renderModal();
    });
    this.modalLayer.querySelector("#btnMuteAudio")?.addEventListener("click", () => {
      this.gc.sound.setMuted(!this.gc.sound.muted);
      this.renderModal();
    });
    this.modalLayer.querySelector("#btnSaveSolo")?.addEventListener("click", () => {
      this.gc.localSim?.save();
      this.toast("ok", "Single-player progress saved!");
    });
    this.modalLayer.querySelector("#btnCopyRoomCode")?.addEventListener("click", () => {
      navigator.clipboard?.writeText(this.hudSnap?.roomCode || "").catch(() => {});
      this.toast("ok", `Copied room code ${this.hudSnap?.roomCode || ""}`);
    });
    this.modalLayer.querySelector("#btnLeaveGame")?.addEventListener("click", async () => {
      this.activeModal = null;
      this.renderModal();
      if (this.mode === "multi") {
        await this.net.leave();
        this.gc.enterMultiplayerLobby();
      } else {
        this.gc.localSim?.save();
        this.gc.returnToMenu();
      }
    });
  }
}
