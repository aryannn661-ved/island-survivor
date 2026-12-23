// Authoritative Colyseus multiplayer room for ISLAND SURVIVOR (VEDANSHHH GAMES)
import { Room } from "@colyseus/core";
import {
  IslandState,
  PlayerState,
  ResourceNode,
  StructureState,
  WildlifeState,
  MissionState,
  ChatEntry,
} from "../schema/IslandState.js";
import {
  AVATARS,
  BOAT_MAX_REPAIR,
  BOAT_TYPES,
  CHAT_BURST_MAX,
  CHAT_BURST_WINDOW_MS,
  CHAT_MAX_LEN,
  CHAT_MIN_INTERVAL_MS,
  DAY_CYCLE_SECONDS,
  findNearestNavigableWater,
  getSpawnPoint,
  getTerrainHeight,
  ITEMS,
  LIGHTHOUSE_ISLAND,
  MAX_CHAT_HISTORY,
  MAX_PLAYERS,
  MISSIONS,
  NODE_TYPES,
  PHYSICS,
  RECIPES,
  RECONNECT_TIMEOUT_SECONDS,
  resolveEntityCollisions,
  SNAPSHOT_INTERVAL_MS,
  STRUCTURES,
  WATER_LEVEL,
  WEATHER_TYPES,
  WORLD_RADIUS,
} from "../../shared/constants.js";
import {
  clamp,
  isValidCoord,
  normalizeRoomCode,
  sanitizeChatMessage,
  sanitizeNickname,
  sanitizeRoomName,
} from "../../shared/sanitize.js";
import { RateLimiter } from "../systems/RateLimiter.js";
import { generateWorldData } from "../systems/WorldGenerator.js";
import { roomRegistry } from "../systems/RoomRegistry.js";

function parseJsonObj(str) {
  try {
    const o = JSON.parse(str || "{}");
    return o && typeof o === "object" ? o : {};
  } catch {
    return {};
  }
}

export class IslandRoom extends Room {
  onCreate(options = {}) {
    this.maxClients = clamp(Number(options.maxPlayers) || MAX_PLAYERS, 2, MAX_PLAYERS);
    this.snapshotStore = options.snapshotStore || globalThis.__islandSnapshotStore || null;

    const requestedCode = normalizeRoomCode(options.roomCode || "");
    const code = roomRegistry.allocateCode(requestedCode);
    const state = new IslandState();
    state.roomCode = code;
    state.roomName = sanitizeRoomName(options.roomName || "Island Camp", "Island Camp");
    state.isPrivate = options.isPrivate !== false;
    state.maxPlayers = this.maxClients;
    state.phase = "lobby";
    state.serverTime = Date.now();
    this.setState(state);

    this.rateLimiter = new RateLimiter();
    this.nodeRespawns = new Map(); // nodeId -> respawnTimestamp
    this.nodeLocks = new Map(); // nodeId -> { sessionId, until }
    this.wildMeta = new Map(); // wildId -> { homeX, homeZ, speed, angle, respawnAt }
    this.playerInventories = new Map(); // sessionId -> { itemId: qty }
    this.savedPlayerInventories = new Map(); // playerKey -> { itemId: qty }
    this.lastMoveTime = new Map(); // sessionId -> ts
    this.lastAttackTime = new Map(); // sessionId -> ts
    this.chatHistoryTimes = new Map(); // sessionId -> ts[]
    this.nextStructId = 1;
    this.nextChatId = 1;
    this.weatherTimer = 55;
    this.lastTickAt = Date.now();
    this.lastSnapshotAt = Date.now();
    this.lighthouseVisited = false;
    this.roomPassword = typeof options.password === "string" ? options.password.slice(0, 24) : "";

    // Restore snapshot if recovering a persisted session after server restart
    const saved = requestedCode && this.snapshotStore ? this.snapshotStore.getRoom(requestedCode) : null;
    if (saved && saved.roomCode === requestedCode) {
      this._restoreFromSnapshot(saved);
      this._pushSystemChat(`Session ${code} restored after server restart.`);
    } else {
      this._initFreshWorld();
    }

    this.setMetadata({
      roomCode: code,
      roomName: state.roomName,
      isPrivate: state.isPrivate,
      phase: state.phase,
    });

    roomRegistry.register(code, {
      roomId: this.roomId,
      name: state.roomName,
      isPrivate: state.isPrivate,
      hostName: "Waiting...",
      players: 0,
      maxPlayers: this.maxClients,
      phase: state.phase,
    });

    this.setPatchRate(66); // ~15 Hz efficient delta sync for mobile networks
    this.setSimulationInterval((dtMs) => this._tick(dtMs), 100);
    this._bindMessages();
  }

  _initFreshWorld() {
    const world = generateWorldData(202612);
    for (const n of world.nodes) {
      const node = new ResourceNode();
      Object.assign(node, {
        id: n.id,
        type: n.type,
        x: n.x,
        y: n.y,
        z: n.z,
        rot: n.rot,
        scale: n.scale,
        hp: n.hp,
        maxHp: n.maxHp,
        depleted: false,
        claimedBy: "",
      });
      this.state.nodes.set(node.id, node);
    }

    for (const st of world.starterStructures) {
      const s = new StructureState();
      Object.assign(s, st);
      this.state.structures.set(s.id, s);
    }

    for (const w of world.wildlife) {
      const ws = new WildlifeState();
      ws.id = w.id;
      ws.type = w.type;
      ws.x = w.x;
      ws.y = w.y;
      ws.z = w.z;
      ws.rot = w.rot;
      ws.hp = w.hp;
      ws.maxHp = w.maxHp;
      ws.alive = true;
      this.state.wildlife.set(ws.id, ws);
      this.wildMeta.set(ws.id, {
        homeX: w.homeX,
        homeZ: w.homeZ,
        speed: w.speed,
        angle: Math.random() * Math.PI * 2,
        respawnAt: 0,
      });
    }

    Object.assign(this.state.boat, world.boat);

    for (const m of MISSIONS) {
      const ms = new MissionState();
      ms.id = m.id;
      ms.title = m.title;
      ms.desc = m.desc;
      ms.progress = m.id === "repair_boat" ? this.state.boat.repairProgress : 0;
      ms.target = m.target;
      ms.completed = false;
      this.state.missions.push(ms);
    }
  }

  _restoreFromSnapshot(snap) {
    this._initFreshWorld();
    this.state.roomName = sanitizeRoomName(snap.roomName || this.state.roomName, "Island Camp");
    if (typeof snap.isPrivate === "boolean") this.state.isPrivate = snap.isPrivate;
    if (Number.isFinite(Number(snap.maxPlayers))) {
      this.maxClients = clamp(Number(snap.maxPlayers), 2, MAX_PLAYERS);
      this.state.maxPlayers = this.maxClients;
    }
    if (typeof snap.roomPassword === "string") {
      this.roomPassword = snap.roomPassword.slice(0, 24);
    }
    this.state.dayTime = Number.isFinite(Number(snap.dayTime)) ? Number(snap.dayTime) : 0.28;
    this.state.dayCount = Number(snap.dayCount) || 1;
    this.state.weather = WEATHER_TYPES.includes(snap.weather) ? snap.weather : "clear";
    this.state.phase = snap.phase === "playing" ? "playing" : "lobby";
    this.nextStructId = Number(snap.nextStructId) || 1;
    this.lighthouseVisited = Boolean(snap.lighthouseVisited);

    if (snap.boat) {
      const safeBoat = findNearestNavigableWater(
        Number(snap.boat.x) || this.state.boat.x,
        Number(snap.boat.z) || this.state.boat.z,
        0.5
      );
      Object.assign(this.state.boat, {
        x: safeBoat.x,
        y: Number(snap.boat.y) || WATER_LEVEL,
        z: safeBoat.z,
        rot: Number(snap.boat.rot) || 0,
        repairProgress: clamp(Number(snap.boat.repairProgress) || 0, 0, 100),
        repaired: Boolean(snap.boat.repaired),
        boatType: snap.boat.boatType === "ship" ? "ship" : "boat",
        driverId: "",
      });
    }

    if (Array.isArray(snap.structures)) {
      this.state.structures.clear();
      for (const st of snap.structures) {
        const s = new StructureState();
        Object.assign(s, st);
        this.state.structures.set(s.id, s);
      }
    }

    if (Array.isArray(snap.depletedNodes)) {
      const now = Date.now();
      for (const item of snap.depletedNodes) {
        const node = this.state.nodes.get(item.id);
        if (node) {
          node.depleted = true;
          node.hp = 0;
          this.nodeRespawns.set(item.id, Math.max(now + 5000, item.respawnAt || now + 30000));
        }
      }
    }

    if (Array.isArray(snap.missions)) {
      for (const savedM of snap.missions) {
        const target = this.state.missions.find((m) => m.id === savedM.id);
        if (target) {
          target.progress = clamp(Number(savedM.progress) || 0, 0, target.target);
          target.completed = Boolean(savedM.completed);
        }
      }
    }

    if (snap.inventories && typeof snap.inventories === "object") {
      for (const [k, inv] of Object.entries(snap.inventories)) {
        this.savedPlayerInventories.set(k, inv);
      }
    }
  }

  _buildSnapshot() {
    const structures = [];
    this.state.structures.forEach((s) => {
      structures.push({
        id: s.id,
        type: s.type,
        x: s.x,
        y: s.y,
        z: s.z,
        rot: s.rot,
        hp: s.hp,
        maxHp: s.maxHp,
        ownerId: s.ownerId,
        isOpen: s.isOpen,
        lit: s.lit,
        storageJson: s.storageJson,
      });
    });

    const depletedNodes = [];
    this.nodeRespawns.forEach((respawnAt, id) => {
      depletedNodes.push({ id, respawnAt });
    });

    const missions = [];
    this.state.missions.forEach((m) => {
      missions.push({ id: m.id, progress: m.progress, completed: m.completed });
    });

    const inventories = {};
    this.savedPlayerInventories.forEach((inv, key) => {
      inventories[key] = inv;
    });
    this.state.players.forEach((p, sid) => {
      const inv = this.playerInventories.get(sid);
      if (p.playerKey && inv) {
        inventories[p.playerKey] = inv;
      }
    });

    return {
      roomCode: this.state.roomCode,
      roomName: this.state.roomName,
      isPrivate: this.state.isPrivate,
      maxPlayers: this.maxClients,
      roomPassword: this.roomPassword,
      phase: this.state.phase,
      dayTime: this.state.dayTime,
      dayCount: this.state.dayCount,
      weather: this.state.weather,
      nextStructId: this.nextStructId,
      lighthouseVisited: this.lighthouseVisited,
      boat: {
        x: this.state.boat.x,
        y: this.state.boat.y,
        z: this.state.boat.z,
        rot: this.state.boat.rot,
        repairProgress: this.state.boat.repairProgress,
        repaired: this.state.boat.repaired,
        boatType: this.state.boat.boatType || "boat",
      },
      structures,
      depletedNodes,
      missions,
      inventories,
    };
  }

  _persistSnapshot() {
    if (this.snapshotStore) {
      this.snapshotStore.saveRoom(this.state.roomCode, this._buildSnapshot());
    }
  }

  onAuth(_client, options = {}) {
    if (this.roomPassword && options.password !== this.roomPassword) {
      throw new Error("Invalid room password");
    }
    return true;
  }

  onJoin(client, options = {}) {
    const cleanName = sanitizeNickname(options.name, `Survivor ${this.state.players.size + 1}`);
    const validAvatar = AVATARS.some((a) => a.id === options.avatar)
      ? options.avatar
      : AVATARS[this.state.players.size % AVATARS.length].id;
    const playerKey =
      typeof options.playerKey === "string" && options.playerKey.length >= 4
        ? options.playerKey.replace(/[^a-zA-Z0-9_\-]/g, "").slice(0, 40)
        : client.sessionId;
    const platform = options.platform === "mobile" ? "mobile" : "pc";

    const spawn = getSpawnPoint(this.state.players.size);
    const player = new PlayerState();
    player.sessionId = client.sessionId;
    player.playerKey = playerKey;
    player.name = cleanName;
    player.avatar = validAvatar;
    player.x = spawn.x;
    player.y = spawn.y;
    player.z = spawn.z;
    player.rot = 0;
    player.health = 100;
    player.hunger = 100;
    player.thirst = 100;
    player.stamina = 100;
    player.status = "alive";
    player.action = "idle";
    player.equipped = "axe";
    player.platform = platform;
    player.connected = true;

    // Assign host if none exists
    const isFirst = !this.state.hostId || !this.state.players.has(this.state.hostId);
    if (isFirst) {
      this.state.hostId = client.sessionId;
      player.isHost = true;
      player.isReady = true;
    }

    // Restore inventory if returning by playerKey, else grant starter kit
    const savedInv = this.savedPlayerInventories.get(playerKey);
    const inv = savedInv
      ? { ...savedInv }
      : {
          axe: 1,
          spear: 1,
          coconut: 2,
          water: 1,
          wood: 3,
          stone: 2,
        };
    this.playerInventories.set(client.sessionId, inv);
    player.inventoryJson = JSON.stringify(inv);

    this.state.players.set(client.sessionId, player);
    this.lastMoveTime.set(client.sessionId, Date.now());
    this._syncRegistry();

    this._pushSystemChat(`${cleanName} joined the island (${platform.toUpperCase()}).`);
    client.send("welcome", {
      sessionId: client.sessionId,
      roomCode: this.state.roomCode,
      isHost: player.isHost,
    });
    this._persistSnapshot();
  }

  async onLeave(client, consented) {
    const player = this.state.players.get(client.sessionId);
    if (!player) return;

    // Release any active boat helm or node lock held by this client
    if (this.state.boat.driverId === client.sessionId) {
      this.state.boat.driverId = "";
      if (player.status === "sailing") player.status = "alive";
    }
    this._releaseLocksBy(client.sessionId);

    // Save player inventory for seamless reconnection / server restart recovery
    const inv = this.playerInventories.get(client.sessionId);
    if (inv && player.playerKey) {
      this.savedPlayerInventories.set(player.playerKey, { ...inv });
    }

    if (consented) {
      this._removePlayer(client.sessionId, `${player.name} left the room.`);
      return;
    }

    // Unexpected disconnect: keep slot for RECONNECT_TIMEOUT_SECONDS
    player.connected = false;
    this._pushSystemChat(`${player.name} disconnected. Waiting to reconnect...`);
    this._syncRegistry();

    // Transfer host immediately if host disconnected while others remain? Keep short grace or transfer if still gone
    try {
      await this.allowReconnection(client, RECONNECT_TIMEOUT_SECONDS);
      player.connected = true;
      this.lastMoveTime.set(client.sessionId, Date.now());
      this._pushSystemChat(`${player.name} reconnected!`);
      this._syncRegistry();
    } catch {
      this._removePlayer(client.sessionId, `${player.name} timed out and left.`);
    }
  }

  _removePlayer(sessionId, reasonMsg) {
    const player = this.state.players.get(sessionId);
    const wasHost = this.state.hostId === sessionId;
    this.state.players.delete(sessionId);
    this.playerInventories.delete(sessionId);
    this.lastMoveTime.delete(sessionId);
    this.lastAttackTime.delete(sessionId);
    this.chatHistoryTimes.delete(sessionId);
    this.rateLimiter.clearClient(sessionId);
    this._releaseLocksBy(sessionId);

    if (reasonMsg) {
      this._pushSystemChat(reasonMsg);
    }

    // Transfer host cleanly if host left!
    if (wasHost) {
      let newHost = null;
      this.state.players.forEach((p) => {
        if (!newHost && p.connected) newHost = p;
      });
      if (!newHost) {
        this.state.players.forEach((p) => {
          if (!newHost) newHost = p;
        });
      }
      if (newHost) {
        this.state.hostId = newHost.sessionId;
        newHost.isHost = true;
        newHost.isReady = true;
        this._pushSystemChat(`${newHost.name} is now the room host.`);
      } else {
        this.state.hostId = "";
      }
    }

    this._syncRegistry();
    this._persistSnapshot();
  }

  onDispose() {
    this._persistSnapshot();
    roomRegistry.removeByRoomId(this.roomId);
  }

  _syncRegistry() {
    const host = this.state.players.get(this.state.hostId);
    let connectedCount = 0;
    this.state.players.forEach((p) => {
      if (p.connected) connectedCount++;
    });
    roomRegistry.updateByRoomId(this.roomId, {
      hostName: host ? host.name : "Waiting...",
      players: connectedCount,
      phase: this.state.phase,
    });
    this.setMetadata({
      roomCode: this.state.roomCode,
      roomName: this.state.roomName,
      isPrivate: this.state.isPrivate,
      phase: this.state.phase,
    });
  }

  _releaseLocksBy(sessionId) {
    for (const [nodeId, lock] of this.nodeLocks.entries()) {
      if (lock.sessionId === sessionId) {
        this.nodeLocks.delete(nodeId);
        const node = this.state.nodes.get(nodeId);
        if (node && node.claimedBy === sessionId) node.claimedBy = "";
      }
    }
  }

  _syncInventory(sessionId) {
    const player = this.state.players.get(sessionId);
    const inv = this.playerInventories.get(sessionId);
    if (player && inv) {
      player.inventoryJson = JSON.stringify(inv);
    }
  }

  _addItem(sessionId, itemId, qty) {
    const spec = ITEMS[itemId];
    if (!spec || !Number.isFinite(qty) || qty <= 0) return false;
    const inv = this.playerInventories.get(sessionId);
    if (!inv) return false;
    const cur = Number(inv[itemId]) || 0;
    inv[itemId] = clamp(cur + Math.floor(qty), 0, spec.maxStack);
    this._syncInventory(sessionId);
    return true;
  }

  _hasCost(sessionId, costObj) {
    const inv = this.playerInventories.get(sessionId);
    if (!inv) return false;
    for (const [itemId, need] of Object.entries(costObj)) {
      if ((Number(inv[itemId]) || 0) < need) return false;
    }
    return true;
  }

  _consumeCost(sessionId, costObj) {
    const inv = this.playerInventories.get(sessionId);
    if (!inv) return;
    for (const [itemId, need] of Object.entries(costObj)) {
      inv[itemId] = Math.max(0, (Number(inv[itemId]) || 0) - need);
      if (inv[itemId] === 0) delete inv[itemId];
    }
    this._syncInventory(sessionId);
  }

  _advanceMission(type, amount = 1) {
    const missionMap = {
      gather_wood: "gather_wood",
      build_campfire: "light_camp",
      build_shelter: "build_shelter",
      cook: "cook_food",
      gather_ore: "mine_cave",
      hunt: "hunt_wild",
      boat_repair: "repair_boat",
      visit_lighthouse: "lighthouse",
    };
    const mId = missionMap[type];
    if (!mId) return;
    const mission = this.state.missions.find((m) => m.id === mId);
    if (!mission || mission.completed) return;
    if (type === "boat_repair") {
      mission.progress = clamp(Math.floor(amount), 0, mission.target);
    } else {
      mission.progress = clamp(mission.progress + Math.floor(amount), 0, mission.target);
    }
    if (mission.progress >= mission.target) {
      mission.completed = true;
      const def = MISSIONS.find((d) => d.id === mId);
      if (def && def.reward) {
        this.state.players.forEach((_p, sid) => {
          for (const [itemId, qty] of Object.entries(def.reward)) {
            this._addItem(sid, itemId, qty);
          }
        });
      }
      this._pushSystemChat(`Team Mission Complete: ${mission.title}! Shared rewards granted.`);
      this.broadcast("mission_complete", { id: mission.id, title: mission.title, reward: def?.reward || {} });
    }
  }

  _pushSystemChat(text) {
    this._appendChat("system", "Island", "system", text);
  }

  _appendChat(senderId, senderName, channel, text) {
    const entry = new ChatEntry();
    entry.id = `c_${this.nextChatId++}`;
    entry.senderId = senderId;
    entry.senderName = senderName;
    entry.channel = channel;
    entry.text = text;
    entry.ts = Date.now();
    this.state.chat.push(entry);
    while (this.state.chat.length > MAX_CHAT_HISTORY) {
      this.state.chat.shift();
    }
  }

  _bindMessages() {
    // Heartbeat ping for live latency display
    this.onMessage("ping", (client, msg) => {
      const p = this.state.players.get(client.sessionId);
      if (p && msg && Number.isFinite(msg.rtt)) {
        p.ping = clamp(Math.round(msg.rtt), 0, 9999);
      }
      client.send("pong", { t: msg?.t || Date.now() });
    });

    // Lobby controls
    this.onMessage("set_ready", (client, msg) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || !this.rateLimiter.allow(client.sessionId, "ready", 6, 2000)) return;
      p.isReady = Boolean(msg?.ready);
    });

    this.onMessage("set_profile", (client, msg) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || !this.rateLimiter.allow(client.sessionId, "profile", 4, 3000)) return;
      if (msg?.name) p.name = sanitizeNickname(msg.name, p.name);
      if (msg?.avatar && AVATARS.some((a) => a.id === msg.avatar)) p.avatar = msg.avatar;
      this._syncRegistry();
    });

    this.onMessage("start_game", (client) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || !p.isHost || this.state.hostId !== client.sessionId) {
        client.send("toast", { kind: "warn", text: "Only the room host can start the game." });
        return;
      }
      this.state.phase = "playing";
      this._pushSystemChat("The survival expedition has begun!");
      this._syncRegistry();
      this.broadcast("game_started", { ts: Date.now() });
      this._persistSnapshot();
    });

    // Authoritative player movement with speed/teleport/bounds anti-cheat checks
    this.onMessage("move", (client, msg) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || !p.connected || this.state.phase !== "playing") return;
      if (p.status === "downed" || p.status === "dead") return;
      if (!this.rateLimiter.allow(client.sessionId, "move", 45, 1000)) return;
      if (!msg || !isValidCoord(msg.x, WORLD_RADIUS) || !isValidCoord(msg.z, WORLD_RADIUS)) return;

      const now = Date.now();
      const prevAt = this.lastMoveTime.get(client.sessionId) || now - 50;
      const dt = clamp((now - prevAt) / 1000, 0.02, 1.0);
      this.lastMoveTime.set(client.sessionId, now);

      const dx = msg.x - p.x;
      const dz = msg.z - p.z;
      const dist = Math.hypot(dx, dz);

      const maxAllowedSpeed =
        p.status === "sailing"
          ? (BOAT_TYPES[this.state.boat.boatType]?.speed || BOAT_TYPES.ship.speed)
          : PHYSICS.SPRINT_SPEED;
      const maxDist = Math.min(
        PHYSICS.SERVER_MAX_TELEPORT_DIST + (p.status === "sailing" ? 6 : 0),
        maxAllowedSpeed * PHYSICS.SERVER_MAX_SPEED_MARGIN * dt + 1.4
      );

      if (dist > maxDist) {
        // Rubber-band back if client attempted impossible teleport/speed hack
        const ratio = maxDist / dist;
        p.x = Number((p.x + dx * ratio).toFixed(3));
        p.z = Number((p.z + dz * ratio).toFixed(3));
        client.send("reconcile", { x: p.x, y: p.y, z: p.z, seq: Number(msg.seq) || 0 });
      } else {
        p.x = Number(clamp(msg.x, -WORLD_RADIUS + 6, WORLD_RADIUS - 6).toFixed(3));
        p.z = Number(clamp(msg.z, -WORLD_RADIUS + 6, WORLD_RADIUS - 6).toFixed(3));
      }

      // Server-side solid rock/cliff/cave/lighthouse collision check (never walk inside rocks!)
      const isBoat = p.status === "sailing";
      const resolved = resolveEntityCollisions(p.x, p.z, isBoat ? 2.4 : 0.52, this.state, isBoat);
      p.x = Number(resolved.x.toFixed(3));
      p.z = Number(resolved.z.toFixed(3));

      // Ground/water height authoritative validation
      const groundH = getTerrainHeight(p.x, p.z);
      if (isBoat) {
        if (groundH >= WATER_LEVEL - 0.15) {
          const safe = findNearestNavigableWater(p.x, p.z, 0.45);
          p.x = safe.x;
          p.z = safe.z;
          client.send("reconcile", { x: p.x, y: WATER_LEVEL + (BOAT_TYPES[this.state.boat.boatType]?.heightOffset || 0.55), z: p.z, seq: Number(msg.seq) || 0 });
        }
        p.y = Number((WATER_LEVEL + (BOAT_TYPES[this.state.boat.boatType]?.heightOffset || 0.55)).toFixed(3));
      } else {
        const minY = Math.max(WATER_LEVEL - 0.35, groundH);
        const reqY = Number.isFinite(msg.y) ? msg.y : minY;
        p.y = Number(clamp(reqY, minY, minY + 4.8).toFixed(3));
      }
      p.rot = Number.isFinite(msg.rot) ? msg.rot : p.rot;
      p.vy = Number.isFinite(msg.vy) ? clamp(msg.vy, -25, 16) : 0;

      const allowedActions = ["idle", "walk", "run", "jump", "swim", "chop", "attack", "sit", "sail"];
      if (typeof msg.action === "string" && allowedActions.includes(msg.action)) {
        p.action = msg.action;
      }

      if (typeof msg.equipped === "string" && (msg.equipped === "hand" || ITEMS[msg.equipped])) {
        const inv = this.playerInventories.get(client.sessionId) || {};
        if (msg.equipped === "hand" || (inv[msg.equipped] || 0) > 0) {
          p.equipped = msg.equipped;
        }
      }

      p.lastSeq = Number.isFinite(msg.seq) ? msg.seq >>> 0 : p.lastSeq;

      // Sync boat if this player is piloting it!
      if (p.status === "sailing" && this.state.boat.driverId === client.sessionId) {
        this.state.boat.x = p.x;
        this.state.boat.z = p.z;
        this.state.boat.y = WATER_LEVEL;
        this.state.boat.rot = p.rot;
      }

      // Check Lighthouse Island mission
      if (
        !this.lighthouseVisited &&
        Math.hypot(p.x - LIGHTHOUSE_ISLAND.x, p.z - LIGHTHOUSE_ISLAND.z) < LIGHTHOUSE_ISLAND.r - 2
      ) {
        this.lighthouseVisited = true;
        this._advanceMission("visit_lighthouse", 1);
      }
    });

    // Atomic resource collection with server-side exclusive lock check
    this.onMessage("harvest", (client, msg) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || p.status === "downed" || this.state.phase !== "playing") return;
      if (!this.rateLimiter.allow(client.sessionId, "harvest", 5, 1000)) return;
      const nodeId = typeof msg?.nodeId === "string" ? msg.nodeId : "";
      const node = this.state.nodes.get(nodeId);
      if (!node || node.depleted) {
        client.send("toast", { kind: "warn", text: "Resource already collected." });
        return;
      }
      const dist = Math.hypot(p.x - node.x, p.z - node.z);
      if (dist > PHYSICS.INTERACT_RANGE + 1.5) {
        client.send("toast", { kind: "warn", text: "Move closer to gather." });
        return;
      }

      // Check exclusive short lock so two players cannot harvest the exact same node simultaneously
      const now = Date.now();
      const lock = this.nodeLocks.get(nodeId);
      if (lock && lock.sessionId !== client.sessionId && lock.until > now) {
        client.send("toast", { kind: "warn", text: "Another survivor is gathering this right now." });
        return;
      }
      this.nodeLocks.set(nodeId, { sessionId: client.sessionId, until: now + 900 });
      node.claimedBy = client.sessionId;

      const spec = NODE_TYPES[node.type];
      const inv = this.playerInventories.get(client.sessionId) || {};
      const hasPreferred = spec.preferredTool === "hand" || p.equipped === spec.preferredTool || (inv[spec.preferredTool] || 0) > 0;
      const damage = hasPreferred && spec.preferredTool !== "hand" ? 2 : 1;

      p.action = "chop";

      if (spec.infinite) {
        const gainQty = spec.yieldQty;
        this._addItem(client.sessionId, spec.yieldItem, gainQty);
        let bonus = null;
        if (spec.bonusItem && Math.random() < spec.bonusChance) {
          this._addItem(client.sessionId, spec.bonusItem, 1);
          bonus = spec.bonusItem;
        }
        client.send("harvest_ok", { nodeId, item: spec.yieldItem, qty: gainQty, bonus, depleted: false });
        return;
      }

      node.hp = Math.max(0, node.hp - damage);
      if (node.hp <= 0) {
        node.depleted = true;
        node.claimedBy = "";
        this.nodeLocks.delete(nodeId);
        this.nodeRespawns.set(nodeId, now + spec.respawnSec * 1000);

        this._addItem(client.sessionId, spec.yieldItem, spec.yieldQty);
        let bonus = null;
        if (spec.bonusItem && Math.random() < spec.bonusChance) {
          this._addItem(client.sessionId, spec.bonusItem, 1);
          bonus = spec.bonusItem;
        }

        if (spec.yieldItem === "wood") this._advanceMission("gather_wood", spec.yieldQty);
        if (spec.yieldItem === "iron" || spec.yieldItem === "crystal") {
          this._advanceMission("gather_ore", spec.yieldQty);
        }

        client.send("harvest_ok", {
          nodeId,
          item: spec.yieldItem,
          qty: spec.yieldQty,
          bonus,
          depleted: true,
        });
      } else {
        // Partial hit gives 1 wood/stone chip feedback
        client.send("harvest_hit", { nodeId, hp: node.hp, maxHp: node.maxHp });
      }
    });

    // Craft item (hand, workbench, or campfire recipes verified by server!)
    this.onMessage("craft", (client, msg) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || p.status === "downed" || this.state.phase !== "playing") return;
      if (!this.rateLimiter.allow(client.sessionId, "craft", 6, 2000)) return;
      const recipe = RECIPES.find((r) => r.id === msg?.recipeId);
      if (!recipe) return;

      if (recipe.station !== "hand" && !this._isNearStation(p, recipe.station, 6.5)) {
        client.send("toast", { kind: "warn", text: `Move near a ${recipe.station} to craft this.` });
        return;
      }
      if (!this._hasCost(client.sessionId, recipe.cost)) {
        client.send("toast", { kind: "warn", text: "Not enough resources." });
        return;
      }
      this._consumeCost(client.sessionId, recipe.cost);
      this._addItem(client.sessionId, recipe.output.item, recipe.output.qty);
      if (recipe.station === "campfire") {
        this._advanceMission("cook", 1);
      }
      client.send("craft_ok", { recipeId: recipe.id, item: recipe.output.item, qty: recipe.output.qty });
    });

    // Build shared structure on island
    this.onMessage("build", (client, msg) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || p.status === "downed" || this.state.phase !== "playing") return;
      if (!this.rateLimiter.allow(client.sessionId, "build", 4, 2000)) return;
      const spec = STRUCTURES[msg?.type];
      if (!spec) return;
      if (!isValidCoord(msg.x, WORLD_RADIUS) || !isValidCoord(msg.z, WORLD_RADIUS)) return;
      if (Math.hypot(p.x - msg.x, p.z - msg.z) > PHYSICS.BUILD_RANGE + 2) {
        client.send("toast", { kind: "warn", text: "Too far away to build there." });
        return;
      }
      const groundH = getTerrainHeight(msg.x, msg.z);
      if (groundH < WATER_LEVEL - 0.1) {
        client.send("toast", { kind: "warn", text: "Cannot build in deep water." });
        return;
      }
      if (this.state.structures.size >= 140) {
        client.send("toast", { kind: "warn", text: "Island building limit reached." });
        return;
      }
      if (!this._hasCost(client.sessionId, spec.cost)) {
        client.send("toast", { kind: "warn", text: `Need more materials for ${spec.name}.` });
        return;
      }
      this._consumeCost(client.sessionId, spec.cost);

      const s = new StructureState();
      s.id = `st_${this.nextStructId++}`;
      s.type = spec.id;
      s.x = Number(msg.x.toFixed(2));
      s.y = Number((spec.id === "roof" ? groundH + 2.95 : groundH).toFixed(2));
      s.z = Number(msg.z.toFixed(2));
      s.rot = Number.isFinite(msg.rot) ? Number(msg.rot.toFixed(2)) : 0;
      s.hp = spec.maxHp;
      s.maxHp = spec.maxHp;
      s.ownerId = client.sessionId;
      s.isOpen = false;
      s.lit = spec.id === "campfire" || spec.id === "torch_post";
      s.storageJson = "{}";
      this.state.structures.set(s.id, s);

      if (spec.id === "campfire") this._advanceMission("build_campfire", 1);
      if (spec.id === "wall" || spec.id === "doorway" || spec.id === "floor" || spec.id === "roof") {
        this._advanceMission("build_shelter", 1);
      }

      this._pushSystemChat(`${p.name} built a ${spec.name}.`);
      client.send("build_ok", { id: s.id, type: s.type });
      this._persistSnapshot();
    });

    // Toggle door or campfire lit state
    this.onMessage("toggle_structure", (client, msg) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || !this.rateLimiter.allow(client.sessionId, "toggle", 6, 1000)) return;
      const st = this.state.structures.get(msg?.id);
      if (!st || Math.hypot(p.x - st.x, p.z - st.z) > PHYSICS.INTERACT_RANGE + 1.5) return;
      if (st.type === "doorway") {
        st.isOpen = !st.isOpen;
      } else if (st.type === "campfire" || st.type === "torch_post") {
        st.lit = !st.lit;
      }
    });

    // Shared Storage Box deposit / withdraw (server validates counts!)
    this.onMessage("storage_transfer", (client, msg) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || !this.rateLimiter.allow(client.sessionId, "storage", 10, 2000)) return;
      const st = this.state.structures.get(msg?.structureId);
      if (!st || st.type !== "storage") return;
      if (Math.hypot(p.x - st.x, p.z - st.z) > PHYSICS.INTERACT_RANGE + 2) return;
      const itemId = msg?.itemId;
      const spec = ITEMS[itemId];
      const qty = clamp(Math.floor(Number(msg?.qty) || 1), 1, 20);
      if (!spec) return;

      const box = parseJsonObj(st.storageJson);
      const inv = this.playerInventories.get(client.sessionId) || {};

      if (msg?.dir === "deposit") {
        const have = Number(inv[itemId]) || 0;
        const curBox = Number(box[itemId]) || 0;
        const free = Math.max(0, spec.maxStack - curBox);
        const move = Math.min(have, qty, free);
        if (move <= 0) {
          if (have > 0 && free <= 0) {
            client.send("toast", { kind: "warn", text: `Storage box is full of ${spec.name}.` });
          }
          return;
        }
        inv[itemId] = have - move;
        if (inv[itemId] === 0) delete inv[itemId];
        box[itemId] = curBox + move;
      } else if (msg?.dir === "withdraw") {
        const have = Number(box[itemId]) || 0;
        const curInv = Number(inv[itemId]) || 0;
        const free = Math.max(0, spec.maxStack - curInv);
        const move = Math.min(have, qty, free);
        if (move <= 0) {
          if (have > 0 && free <= 0) {
            client.send("toast", { kind: "warn", text: `Inventory full for ${spec.name}.` });
          }
          return;
        }
        box[itemId] = have - move;
        if (box[itemId] === 0) delete box[itemId];
        inv[itemId] = curInv + move;
      }

      st.storageJson = JSON.stringify(box);
      this._syncInventory(client.sessionId);
    });

    // Share food/water/material directly with a teammate!
    this.onMessage("share_item", (client, msg) => {
      const p = this.state.players.get(client.sessionId);
      const target = this.state.players.get(msg?.targetId);
      if (!p || !target || p.sessionId === target.sessionId) return;
      if (!this.rateLimiter.allow(client.sessionId, "share", 8, 2000)) return;
      const itemId = msg?.itemId;
      const spec = ITEMS[itemId];
      if (!spec) return;
      const qty = clamp(Math.floor(Number(msg?.qty) || 1), 1, 10);
      const targetInv = this.playerInventories.get(target.sessionId) || {};
      const free = Math.max(0, spec.maxStack - (Number(targetInv[itemId]) || 0));
      const move = Math.min(qty, free);
      if (move <= 0) {
        client.send("toast", { kind: "warn", text: `${target.name} cannot hold more ${spec.name}.` });
        return;
      }
      if (!this._hasCost(client.sessionId, { [itemId]: move })) return;
      this._consumeCost(client.sessionId, { [itemId]: move });
      this._addItem(target.sessionId, itemId, move);
      this._pushSystemChat(`${p.name} shared ${move}x ${spec.name} with ${target.name}.`);
      client.send("toast", { kind: "ok", text: `Shared ${move}x ${spec.name} with ${target.name}.` });
    });

    // Consume food, water, or bandage
    this.onMessage("consume", (client, msg) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || p.status === "downed" || !this.rateLimiter.allow(client.sessionId, "use", 5, 1500)) return;
      const spec = ITEMS[msg?.itemId];
      if (!spec || !["food", "drink", "medical"].includes(spec.category)) return;
      if (!this._hasCost(client.sessionId, { [spec.id]: 1 })) return;
      this._consumeCost(client.sessionId, { [spec.id]: 1 });
      if (spec.hunger) p.hunger = clamp(p.hunger + spec.hunger, 0, 100);
      if (spec.thirst) p.thirst = clamp(p.thirst + spec.thirst, 0, 100);
      if (spec.health) p.health = clamp(p.health + spec.health, 1, 100);
      client.send("toast", { kind: "ok", text: `Used ${spec.name}.` });
    });

    // Hunt wildlife
    this.onMessage("attack_wildlife", (client, msg) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || p.status === "downed" || this.state.phase !== "playing") return;
      const now = Date.now();
      if (now - (this.lastAttackTime.get(client.sessionId) || 0) < 420) return;
      this.lastAttackTime.set(client.sessionId, now);

      const wild = this.state.wildlife.get(msg?.id);
      if (!wild || !wild.alive) return;
      if (Math.hypot(p.x - wild.x, p.z - wild.z) > PHYSICS.ATTACK_RANGE + 2.2) return;

      const inv = this.playerInventories.get(client.sessionId) || {};
      const dmg = p.equipped === "spear" ? 28 : inv.spear > 0 ? 22 : 12;
      p.action = "attack";
      wild.hp = Math.max(0, wild.hp - dmg);
      if (wild.hp <= 0) {
        wild.alive = false;
        const meta = this.wildMeta.get(wild.id);
        if (meta) meta.respawnAt = now + 70000;
        const dropQty = wild.type === "shark" ? 3 : wild.type === "boar" ? 2 : 1;
        this._addItem(client.sessionId, "raw_meat", dropQty);
        this._advanceMission("hunt", 1);
        client.send("toast", { kind: "ok", text: `Hunted ${wild.type}! +${dropQty} Raw Meat` });
      }
    });

    // Repair cooperative sailboat
    this.onMessage("repair_boat", (client) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || p.status === "downed" || !this.rateLimiter.allow(client.sessionId, "boat", 4, 2000)) return;
      if (Math.hypot(p.x - this.state.boat.x, p.z - this.state.boat.z) > 8.5) {
        client.send("toast", { kind: "warn", text: "Stand near the dock sailboat to repair it." });
        return;
      }
      if (this.state.boat.repaired) return;

      let gain = 0;
      if (this._hasCost(client.sessionId, { repair_kit: 1 })) {
        this._consumeCost(client.sessionId, { repair_kit: 1 });
        gain = 40;
      } else if (this._hasCost(client.sessionId, { wood: 3, rope: 1 })) {
        this._consumeCost(client.sessionId, { wood: 3, rope: 1 });
        gain = 25;
      } else if (this._hasCost(client.sessionId, { wood: 2 })) {
        this._consumeCost(client.sessionId, { wood: 2 });
        gain = 15;
      } else {
        client.send("toast", { kind: "warn", text: "Need Timber, Rope, or a Sail Repair Kit." });
        return;
      }

      this.state.boat.repairProgress = clamp(this.state.boat.repairProgress + gain, 0, BOAT_MAX_REPAIR);
      this._advanceMission("boat_repair", this.state.boat.repairProgress);
      if (this.state.boat.repairProgress >= BOAT_MAX_REPAIR) {
        this.state.boat.repaired = true;
        this._pushSystemChat(`${p.name} finished repairing the Sailboat! Ready to sail!`);
      } else {
        this._pushSystemChat(`${p.name} repaired the Sailboat (${this.state.boat.repairProgress}%).`);
      }
      this._persistSnapshot();
    });

    // Convert vessel between Original Sailboat and tall Explorer Ship!
    this.onMessage("convert_boat", (client) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || p.status === "downed" || !this.rateLimiter.allow(client.sessionId, "boat_conv", 4, 2000)) return;
      if (Math.hypot(p.x - this.state.boat.x, p.z - this.state.boat.z) > 10.5) {
        client.send("toast", { kind: "warn", text: "Stand near the boat to convert it." });
        return;
      }
      const next = this.state.boat.boatType === "ship" ? "boat" : "ship";
      this.state.boat.boatType = next;
      const safe = findNearestNavigableWater(this.state.boat.x, this.state.boat.z, 0.55);
      this.state.boat.x = safe.x;
      this.state.boat.z = safe.z;
      this._pushSystemChat(`${p.name} converted the vessel into the ${BOAT_TYPES[next].name}!`);
      client.send("toast", { kind: "ok", text: `Converted to ${BOAT_TYPES[next].name}!` });
      this._persistSnapshot();
    });

    // Board / disembark sailboat or ship
    this.onMessage("toggle_boat", (client) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || p.status === "downed") return;
      if (this.state.boat.driverId === client.sessionId) {
        this.state.boat.driverId = "";
        p.status = "alive";
        p.action = "idle";
        return;
      }
      if (!this.state.boat.repaired) {
        client.send("toast", { kind: "warn", text: `Repair the boat first (${this.state.boat.repairProgress}%).` });
        return;
      }
      if (this.state.boat.driverId && this.state.boat.driverId !== client.sessionId) {
        client.send("toast", { kind: "warn", text: "Another survivor is steering the boat." });
        return;
      }
      if (Math.hypot(p.x - this.state.boat.x, p.z - this.state.boat.z) > 8.5) return;
      const safe = findNearestNavigableWater(this.state.boat.x, this.state.boat.z, 0.55);
      this.state.boat.x = safe.x;
      this.state.boat.z = safe.z;
      this.state.boat.driverId = client.sessionId;
      p.status = "sailing";
      p.action = "sail";
      p.x = this.state.boat.x;
      p.z = this.state.boat.z;
      p.y = WATER_LEVEL + (BOAT_TYPES[this.state.boat.boatType]?.heightOffset || 0.55);
    });

    // Revive downed teammate
    this.onMessage("revive", (client, msg) => {
      const p = this.state.players.get(client.sessionId);
      const target = this.state.players.get(msg?.targetId);
      if (!p || !target || p.status === "downed" || target.status !== "downed") return;
      if (!this.rateLimiter.allow(client.sessionId, "revive", 5, 1000)) return;
      if (Math.hypot(p.x - target.x, p.z - target.z) > PHYSICS.REVIVE_RANGE + 1.2) return;
      target.reviveProgress = clamp(target.reviveProgress + 34, 0, 100);
      if (target.reviveProgress >= 100) {
        target.status = "alive";
        target.action = "idle";
        target.health = 55;
        target.hunger = Math.max(target.hunger, 25);
        target.thirst = Math.max(target.thirst, 25);
        target.reviveProgress = 0;
        target.downedAt = 0;
        this._pushSystemChat(`${p.name} revived ${target.name}!`);
      }
    });

    // Text chat with anti-spam protections
    this.onMessage("chat", (client, msg) => {
      const p = this.state.players.get(client.sessionId);
      if (!p) return;
      const now = Date.now();
      let times = this.chatHistoryTimes.get(client.sessionId) || [];
      times = times.filter((t) => now - t < CHAT_BURST_WINDOW_MS);
      if (
        (times.length > 0 && now - times[times.length - 1] < CHAT_MIN_INTERVAL_MS) ||
        times.length >= CHAT_BURST_MAX
      ) {
        client.send("toast", { kind: "warn", text: "Slow down — anti-spam active." });
        return;
      }
      const text = sanitizeChatMessage(msg?.text, CHAT_MAX_LEN);
      if (!text) return;
      times.push(now);
      this.chatHistoryTimes.set(client.sessionId, times);
      const channel = msg?.channel === "team" ? "team" : "all";
      this._appendChat(client.sessionId, p.name, channel, text);
    });
  }

  _isNearStation(player, stationType, range) {
    let found = false;
    this.state.structures.forEach((st) => {
      if (found || st.type !== stationType) return;
      if (stationType === "campfire" && !st.lit) return;
      if (Math.hypot(player.x - st.x, player.z - st.z) <= range) {
        found = true;
      }
    });
    return found;
  }

  _tick(dtMs) {
    const now = Date.now();
    const dt = clamp(dtMs / 1000, 0.02, 0.25);
    this.state.serverTime = now;

    if (this.state.phase !== "playing") return;

    // 1. Day/Night cycle
    this.state.dayTime += dt / DAY_CYCLE_SECONDS;
    if (this.state.dayTime >= 1) {
      this.state.dayTime -= 1;
      this.state.dayCount += 1;
      this._pushSystemChat(`Dawn of Day ${this.state.dayCount}!`);
    }

    // 2. Dynamic weather transitions
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      this.weatherTimer = 45 + Math.random() * 55;
      const roll = Math.random();
      if (roll < 0.45) this.state.weather = "clear";
      else if (roll < 0.72) this.state.weather = "breeze";
      else if (roll < 0.90) this.state.weather = "rain";
      else this.state.weather = "storm";
    }

    // 3. Respawn depleted resource nodes
    for (const [nodeId, respawnAt] of this.nodeRespawns.entries()) {
      if (now >= respawnAt) {
        const node = this.state.nodes.get(nodeId);
        if (node) {
          node.depleted = false;
          node.hp = node.maxHp;
          node.claimedBy = "";
        }
        this.nodeRespawns.delete(nodeId);
      }
    }

    // 4. Clear expired node locks
    for (const [nodeId, lock] of this.nodeLocks.entries()) {
      if (now >= lock.until) {
        this.nodeLocks.delete(nodeId);
        const node = this.state.nodes.get(nodeId);
        if (node) node.claimedBy = "";
      }
    }

    // 5. Wildlife AI & respawns
    this.state.wildlife.forEach((w) => {
      const meta = this.wildMeta.get(w.id);
      if (!meta) return;
      if (!w.alive) {
        if (now >= meta.respawnAt) {
          w.alive = true;
          w.hp = w.maxHp;
          w.x = meta.homeX;
          w.z = meta.homeZ;
        }
        return;
      }

      if (w.type === "shark") {
        meta.angle += dt * 0.34;
        const nx = meta.homeX + Math.cos(meta.angle) * 14.5;
        const nz = meta.homeZ + Math.sin(meta.angle) * 10.5;
        w.rot = Math.atan2(nx - w.x, nz - w.z);
        w.x = nx;
        w.z = nz;
        w.y = -0.22;
      } else {
        meta.angle += (Math.random() - 0.5) * dt * 1.4;
        const orbitR = w.type === "crab" ? 4.5 : 8.5;
        const targetX = meta.homeX + Math.cos(meta.angle) * orbitR;
        const targetZ = meta.homeZ + Math.sin(meta.angle) * orbitR;
        const dx = targetX - w.x;
        const dz = targetZ - w.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.1) {
          const step = Math.min(d, meta.speed * 0.35 * dt);
          w.x += (dx / d) * step;
          w.z += (dz / d) * step;
          w.rot = Math.atan2(dx, dz);
          w.y = Math.max(WATER_LEVEL + 0.15, getTerrainHeight(w.x, w.z));
        }
      }
    });

    // 6. Player survival stats drain (gentle so gameplay stays fun!), warmth near campfires, downed bleedout
    // Matches client HUD clock: 0.0=06:00 sunrise, 0.25=12:00 noon, 0.50=18:00 sunset, 0.75=00:00 midnight
    const isNight = this.state.dayTime > 0.54 && this.state.dayTime < 0.96;
    this.state.players.forEach((p, sid) => {
      if (!p.connected) return;
      if (p.status === "downed") {
        if (now - p.downedAt > PHYSICS.DOWNED_BLEEDOUT_SECONDS * 1000) {
          const spawn = getSpawnPoint(0);
          p.x = spawn.x;
          p.y = spawn.y;
          p.z = spawn.z;
          p.health = 65;
          p.hunger = 65;
          p.thirst = 65;
          p.status = "alive";
          p.action = "idle";
          p.reviveProgress = 0;
          const client = this.clients.find((c) => c.sessionId === sid);
          client?.send("reconcile", { x: p.x, y: p.y, z: p.z, seq: p.lastSeq });
          this._pushSystemChat(`${p.name} respawned at camp.`);
        }
        return;
      }

      if (Math.random() < dt * 0.35) {
        p.hunger = clamp(p.hunger - (p.action === "run" ? 0.55 : 0.22), 0, 100);
        p.thirst = clamp(p.thirst - (p.action === "run" ? 0.7 : 0.3), 0, 100);
        const nearFire = this._isNearStation(p, "campfire", 7.0);
        if (nearFire && p.health < 100 && p.hunger > 30) {
          p.health = clamp(p.health + 1.0, 0, 100);
        } else if (p.hunger <= 5 || p.thirst <= 5 || (isNight && !nearFire && this.state.weather === "storm")) {
          p.health = clamp(p.health - 1.2, 0, 100);
        }

        if (p.health <= 0) {
          p.status = "downed";
          p.action = "downed";
          p.downedAt = now;
          p.reviveProgress = 0;
          if (this.state.boat.driverId === sid) this.state.boat.driverId = "";
          this._pushSystemChat(`${p.name} is injured! Revive them nearby!`);
        }
      }
    });

    // 7. Periodic snapshot persistence for server restart recovery
    if (now - this.lastSnapshotAt >= SNAPSHOT_INTERVAL_MS) {
      this.lastSnapshotAt = now;
      this._persistSnapshot();
    }
  }
}
