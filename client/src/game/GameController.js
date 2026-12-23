// Core Babylon.js game controller orchestrating scene rendering, LocalSimulation (Single Player),
// NetworkClient (Multiplayer Colyseus), player physics/interpolation, interactions, build ghost, and HUD updates.
import { Engine } from "@babylonjs/core/Engines/engine.js";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera.js";
import { Scene } from "@babylonjs/core/scene.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import {
  BOAT_TYPES,
  CAMP_CENTER,
  findNearestNavigableWater,
  getSpawnPoint,
  getTerrainHeight,
  ITEMS,
  NODE_TYPES,
  PHYSICS,
  resolveEntityCollisions,
  STRUCTURES,
  WATER_LEVEL,
  WORLD_RADIUS,
} from "@shared/constants.js";
import { clamp } from "@shared/sanitize.js";
import { WorldBuilder } from "./WorldBuilder.js";
import { CharacterRig } from "./CharacterRig.js";
import { WildlifeRig } from "./WildlifeRig.js";
import { ControlsManager } from "./ControlsManager.js";
import { LocalSimulation } from "./LocalSimulation.js";
import { SoundEngine } from "../audio/SoundEngine.js";
import {
  computeHardwareScalingLevel,
  loadGraphicsSettings,
  QUALITY_PRESETS,
  saveGraphicsSettings,
} from "./GraphicsSettings.js";

export class GameController {
  constructor(canvas, net, callbacks = {}) {
    this.canvas = canvas;
    this.net = net;
    this.cb = callbacks;
    this.sound = new SoundEngine();

    this.settings = loadGraphicsSettings();
    this.quality = this.settings.preset;
    this.mode = "menu"; // menu | lobby | solo | multi
    this.localSim = null;

    this.engine = null;
    this.scene = null;
    this.camera = null;
    this.world = null;
    this.controls = null;

    this.playerRigs = new Map();
    this.wildlifeRigs = new Map();
    this.remoteTargets = new Map(); // id -> { x, y, z, rot, action, status, health, equipped, name, avatar }

    // Local physics state for responsive movement & client-side prediction
    this.localPos = { x: CAMP_CENTER.x, y: 2.3, z: CAMP_CENTER.z - 4, rot: 0, vy: 0 };
    this.grounded = true;
    this.equipped = "axe";
    this.hotbar = ["axe", "spear", "coconut", "water", "torch"];
    this.buildType = null;
    this.buildRot = 0;

    this.mutedPlayers = new Set();
    this.blockedPlayers = new Set();
    this.activePrompt = null;
    this.timeSec = 0;
    this.lastHudPush = 0;
    this.menuOrbitAngle = 0.35;
    this.lastLocalStatus = null;

    // Performance & FPS monitoring
    this.fps = 60;
    this.frameMs = 16.6;
    this._frameCount = 0;
    this._fpsSampleAt = performance.now();
    this._lastFrameRenderAt = 0;
    this._adaptiveFactor = 1.0;

    this._initEngine();
  }

  _initEngine() {
    this.engine = new Engine(this.canvas, this.settings.antialias, {
      preserveDrawingBuffer: true,
      stencil: false,
      powerPreference: "high-performance",
      adaptToDeviceRatio: true,
    });
    this._applyResolution();

    this.scene = new Scene(this.engine);
    this.camera = new FreeCamera("mainCam", new Vector3(38, 22, -48), this.scene);
    this.camera.minZ = 0.2;
    this.camera.maxZ = 480;
    this.camera.setTarget(new Vector3(0, 2.5, 0));

    this.world = new WorldBuilder(this.scene, this.quality === "ultra" ? "high" : this.quality);
    this.world.buildBaseWorld();
    this.world.applyGraphicsSettings(this.settings, this.camera);
    this._populateMenuPreview();

    this.controls = new ControlsManager(this.canvas, {
      onInteract: () => this.triggerInteract(),
      onAttack: () => this.triggerAttack(),
      onToggleBuild: () => this.cb.onTogglePanel?.("build"),
      onToggleCraft: () => this.cb.onTogglePanel?.("craft"),
      onToggleMap: () => this.cb.onTogglePanel?.("map"),
      onFocusChat: () => this.cb.onFocusChat?.(),
      onEscape: () => {
        if (this.buildType) {
          this.setBuildMode(null);
        } else {
          this.cb.onEscape?.();
        }
      },
      onHotbar: (idx) => this.selectHotbarSlot(idx),
    });
    this.controls.setSensitivity(this.settings.sensitivity);

    window.addEventListener("resize", () => {
      this._applyResolution();
      this.engine.resize();
    });

    this.engine.runRenderLoop(() => {
      const now = performance.now();
      const cap = this.settings.fpsCap || 0;
      if (cap > 0) {
        const minGap = 1000 / cap;
        if (now - this._lastFrameRenderAt < minGap - 1.5) return;
      }
      this._lastFrameRenderAt = now;

      const dt = Math.min(0.05, this.engine.getDeltaTime() / 1000);
      this.timeSec += dt;
      this._update(dt);
      this.scene.render();

      // Track rolling FPS & frame time cleanly
      this._frameCount++;
      const elapsed = now - this._fpsSampleAt;
      if (elapsed >= 500) {
        this.fps = Math.max(1, Math.round((this._frameCount * 1000) / elapsed));
        this.frameMs = Number((elapsed / this._frameCount).toFixed(1));
        this._frameCount = 0;
        this._fpsSampleAt = now;

        // Optional adaptive resolution for thermal/battery smoothing
        if (this.settings.adaptiveRes) {
          if (this.fps < 28 && this._adaptiveFactor < 1.35) {
            this._adaptiveFactor = Math.min(1.35, Number((this._adaptiveFactor + 0.08).toFixed(2)));
            this._applyResolution();
          } else if (this.fps > 52 && this._adaptiveFactor > 1.0) {
            this._adaptiveFactor = Math.max(1.0, Number((this._adaptiveFactor - 0.06).toFixed(2)));
            this._applyResolution();
          }
        }
        this.cb.onPerfUpdate?.(this.getPerfStats());
      }
    });
  }

  _applyResolution() {
    if (!this.engine) return;
    const baseLevel = computeHardwareScalingLevel(this.settings);
    const level = this.settings.adaptiveRes
      ? Math.min(1.5, baseLevel * this._adaptiveFactor)
      : baseLevel;
    this.engine.setHardwareScalingLevel(level);
  }

  getPerfStats() {
    return {
      fps: this.fps,
      frameMs: this.frameMs,
      width: this.engine?.getRenderWidth() || this.canvas.width || 0,
      height: this.engine?.getRenderHeight() || this.canvas.height || 0,
      preset: this.settings.preset,
      resolution: this.settings.resolution,
      ping: this.net?.ping || 0,
      mode: this.mode,
    };
  }

  getGraphicsInfo() {
    let gpu = "WebGL";
    try {
      const gl = this.engine?._gl;
      if (gl) {
        const ext = gl.getExtension("WEBGL_debug_renderer_info");
        gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      }
    } catch {}
    const perf = this.getPerfStats();
    return {
      ...perf,
      gpu: String(gpu || "WebGL").slice(0, 120),
      webgl: this.engine?.webGLVersion === 2 ? "WebGL 2.0" : "WebGL 1.0",
      dpr: Number((window.devicePixelRatio || 1).toFixed(2)),
      activeMeshes: this.scene?.getActiveMeshes()?.length || 0,
    };
  }

  _populateMenuPreview() {
    // Load deterministic island preview nodes & starter camp so the Title screen looks alive immediately!
    const preview = new LocalSimulation({}, () => {}, () => {});
    this.previewState = preview.state;
    preview.state.nodes.forEach((n) => this.world.syncResourceNode(n));
    preview.state.structures.forEach((st) => this.world.syncStructure(st));
    preview.state.wildlife.forEach((w) => this._syncWildlifeMesh(w));
  }

  applyGraphicsPreset(preset) {
    const p = QUALITY_PRESETS[preset];
    if (!p) return;
    this.updateGraphicsSettings({ ...p });
    this.cb.onToast?.("ok", `Graphics preset: ${p.label}`);
  }

  updateGraphicsSettings(patch) {
    this.settings = { ...this.settings, ...patch };
    this.quality = this.settings.preset;
    this._adaptiveFactor = 1.0;
    saveGraphicsSettings(this.settings);
    this._applyResolution();
    this.world?.applyGraphicsSettings(this.settings, this.camera);
    this.controls?.setSensitivity(this.settings.sensitivity);
    this.cb.onSettingsChanged?.(this.settings);
    this.cb.onPerfUpdate?.(this.getPerfStats());
  }

  setQuality(q) {
    this.applyGraphicsPreset(q);
  }

  startSinglePlayer(profile) {
    this.sound.unlock();
    this._clearDynamicEntities();
    this.mode = "solo";
    this.localSim = new LocalSimulation(
      profile,
      (kind, text) => this.cb.onToast?.(kind, text),
      (m) => {
        this.sound.playMission();
        this.cb.onMission?.(m);
      }
    );
    const p = this.localSim.getLocalPlayer();
    this.localPos = { x: p.x, y: p.y, z: p.z, rot: p.rot || 0, vy: 0 };
    this.equipped = p.equipped || "axe";
    this.lastLocalStatus = p.status || "alive";
    this.syncFromState(this.localSim.state, this.localSim.localId);
    this.controls.setEnabled(true);
    this.cb.onModeChanged?.("solo");
  }

  enterMultiplayerLobby() {
    this.sound.unlock();
    this.buildType = null;
    this.world.setBuildGhost(false);
    this.mode = "lobby";
    this.lastLocalStatus = null;
    this.controls.setEnabled(false);
    this.cb.onModeChanged?.("lobby");
  }

  enterMultiplayerGame(room) {
    this.sound.unlock();
    this._clearDynamicEntities();
    this.mode = "multi";
    this.localSim = null;
    if (room?.state) {
      const me = room.state.players?.get(room.sessionId);
      if (me) {
        this.localPos = { x: me.x, y: me.y, z: me.z, rot: me.rot || 0, vy: 0 };
        this.equipped = me.equipped || "axe";
        this.lastLocalStatus = me.status || "alive";
      } else {
        const sp = getSpawnPoint(0);
        this.localPos = { x: sp.x, y: sp.y, z: sp.z, rot: 0, vy: 0 };
        this.lastLocalStatus = "alive";
      }
      this.syncFromState(room.state, room.sessionId);
    }
    this.controls.setEnabled(true);
    this.cb.onModeChanged?.("multi");
  }

  returnToMenu() {
    this.buildType = null;
    this.world.setBuildGhost(false);
    this.controls.setEnabled(false);
    this.mode = "menu";
    this.localSim = null;
    this.lastLocalStatus = null;
    this._clearDynamicEntities();
    this._populateMenuPreview();
    this.cb.onModeChanged?.("menu");
  }

  _clearDynamicEntities() {
    this.playerRigs.forEach((rig) => rig.dispose());
    this.playerRigs.clear();
    this.wildlifeRigs.forEach((rig) => rig.dispose());
    this.wildlifeRigs.clear();
    this.remoteTargets.clear();
  }

  getActiveState() {
    if (this.mode === "solo" && this.localSim) return this.localSim.state;
    if (this.mode === "multi" && this.net?.room?.state) return this.net.room.state;
    return this.previewState;
  }

  getLocalSessionId() {
    if (this.mode === "solo" && this.localSim) return this.localSim.localId;
    if (this.mode === "multi" && this.net?.room) return this.net.room.sessionId;
    return null;
  }

  getLocalInventory() {
    if (this.mode === "solo" && this.localSim) return this.localSim.getInventory();
    const state = this.getActiveState();
    const id = this.getLocalSessionId();
    const p = state?.players?.get(id);
    if (!p?.inventoryJson) return {};
    try { return JSON.parse(p.inventoryJson); } catch { return {}; }
  }

  syncFromState(state, localId) {
    if (!state) return;

    // Resource nodes
    state.nodes?.forEach((node) => this.world.syncResourceNode(node));

    // Structures (track removals too)
    const liveIds = new Set();
    state.structures?.forEach((st) => {
      liveIds.add(st.id);
      this.world.syncStructure(st);
    });
    for (const oldId of this.world.structureMeshes.keys()) {
      if (!liveIds.has(oldId)) this.world.removeStructure(oldId);
    }

    // Wildlife
    state.wildlife?.forEach((w) => this._syncWildlifeMesh(w));

    // Players
    const seenPlayers = new Set();
    state.players?.forEach((p, sid) => {
      seenPlayers.add(sid);
      const isLocal = sid === localId;
      let rig = this.playerRigs.get(sid);
      if (!rig) {
        rig = new CharacterRig(this.scene, p, isLocal);
        this.playerRigs.set(sid, rig);
      }
      rig.setProfile(p.name, p.avatar);
      rig.setStatus(p.status, p.health, isLocal ? this.equipped : p.equipped);
      const shouldEnablePlayer = p.connected !== false;
      if (rig.root.isEnabled(false) !== shouldEnablePlayer) {
        rig.root.setEnabled(shouldEnablePlayer);
      }

      if (!isLocal) {
        this.remoteTargets.set(sid, {
          x: p.x, y: p.y, z: p.z, rot: p.rot,
          action: p.action || "idle",
        });
      }
    });
    for (const [sid, rig] of this.playerRigs.entries()) {
      if (!seenPlayers.has(sid)) {
        rig.dispose();
        this.playerRigs.delete(sid);
        this.remoteTargets.delete(sid);
      }
    }
  }

  _syncWildlifeMesh(w) {
    let rig = this.wildlifeRigs.get(w.id);
    if (!rig) {
      rig = new WildlifeRig(this.scene, w);
      this.wildlifeRigs.set(w.id, rig);
    }
    const shouldEnable = Boolean(w.alive);
    if (rig.root.isEnabled(false) !== shouldEnable) {
      rig.root.setEnabled(shouldEnable);
    }
    rig.target = { x: w.x, y: w.y, z: w.z, rot: w.rot };
  }

  reconcileLocal(msg) {
    if (!msg) return;
    this.localPos.x = msg.x;
    this.localPos.y = msg.y;
    this.localPos.z = msg.z;
  }

  selectHotbarSlot(idx) {
    const itemId = this.hotbar[idx];
    if (!itemId) return;
    const inv = this.getLocalInventory();
    if (!inv[itemId]) {
      this.cb.onToast?.("info", `No ${ITEMS[itemId]?.name || itemId} in inventory.`);
      return;
    }
    const spec = ITEMS[itemId];
    if (["food", "drink", "medical"].includes(spec.category)) {
      this.consumeItem(itemId);
    } else {
      this.equipped = itemId;
      this.sound.playClick();
    }
  }

  setBuildMode(type) {
    this.buildType = type || null;
    if (!type) this.world.setBuildGhost(false);
    this.cb.onBuildModeChanged?.(this.buildType);
  }

  rotateBuild() {
    this.buildRot += Math.PI / 4;
  }

  confirmBuild() {
    if (!this.buildType) return;
    const target = this._getBuildTargetPos();
    if (this.mode === "solo" && this.localSim) {
      if (this.localSim.build(this.buildType, target.x, target.z, this.buildRot)) {
        this.sound.playBuild();
      }
    } else if (this.mode === "multi") {
      this.net.send("build", { type: this.buildType, x: target.x, z: target.z, rot: this.buildRot });
    }
  }

  _getBuildTargetPos() {
    const dist = 4.6;
    const x = clamp(this.localPos.x + Math.sin(this.localPos.rot) * dist, -WORLD_RADIUS + 8, WORLD_RADIUS - 8);
    const z = clamp(this.localPos.z + Math.cos(this.localPos.rot) * dist, -WORLD_RADIUS + 8, WORLD_RADIUS - 8);
    const y = Math.max(WATER_LEVEL, getTerrainHeight(x, z));
    return { x, y, z };
  }

  craftRecipe(recipeId) {
    this.sound.unlock();
    if (this.mode === "solo" && this.localSim) {
      if (this.localSim.craft(recipeId)) this.sound.playCraft();
    } else if (this.mode === "multi") {
      this.net.send("craft", { recipeId });
    }
  }

  consumeItem(itemId) {
    if (this.mode === "solo" && this.localSim) {
      if (this.localSim.consume(itemId)) this.sound.playPickup();
    } else if (this.mode === "multi") {
      this.net.send("consume", { itemId });
    }
  }

  shareItem(targetId, itemId, qty = 1) {
    if (this.mode === "multi" && targetId) {
      this.net.send("share_item", { targetId, itemId, qty });
    }
  }

  storageTransfer(structureId, itemId, dir, qty = 1) {
    if (this.mode === "solo" && this.localSim) {
      if (this.localSim.storageTransfer(structureId, itemId, dir, qty)) {
        this.sound.playClick();
      }
    } else if (this.mode === "multi") {
      this.net.send("storage_transfer", { structureId, itemId, dir, qty });
      this.sound.playClick();
    }
  }

  toggleMutePlayer(sid) {
    if (this.mutedPlayers.has(sid)) this.mutedPlayers.delete(sid);
    else this.mutedPlayers.add(sid);
    return this.mutedPlayers.has(sid);
  }

  toggleBlockPlayer(sid) {
    if (this.blockedPlayers.has(sid)) this.blockedPlayers.delete(sid);
    else this.blockedPlayers.add(sid);
    return this.blockedPlayers.has(sid);
  }

  convertBoat() {
    this.sound.unlock();
    if (this.mode === "solo" && this.localSim) {
      this.localSim.convertBoat();
      this.sound.playBuild();
    } else if (this.mode === "multi") {
      this.net.send("convert_boat");
      this.sound.playBuild();
    }
  }

  triggerInteract() {
    this.sound.unlock();
    if (this.buildType) {
      this.confirmBuild();
      return;
    }
    const prompt = this.activePrompt;
    const localRig = this.playerRigs.get(this.getLocalSessionId());
    if (!prompt) {
      this.triggerAttack();
      return;
    }
    if (localRig) localRig.triggerSwing();

    if (prompt.kind === "revive") {
      if (this.mode === "multi") {
        this.net.send("revive", { targetId: prompt.id });
        this.sound.playPickup();
      }
    } else if (prompt.kind === "node") {
      if (this.mode === "solo" && this.localSim) this.localSim.harvest(prompt.id);
      else this.net.send("harvest", { nodeId: prompt.id });
      if (prompt.nodeType === "rock" || prompt.nodeType === "iron_ore" || prompt.nodeType === "crystal") {
        this.sound.playMine();
      } else {
        this.sound.playChop();
      }
    } else if (prompt.kind === "door" || prompt.kind === "fire") {
      if (this.mode === "solo" && this.localSim) this.localSim.toggleStructure(prompt.id);
      else this.net.send("toggle_structure", { id: prompt.id });
      this.sound.playClick();
    } else if (prompt.kind === "storage") {
      this.cb.onOpenStorage?.(prompt.id);
    } else if (prompt.kind === "boat_repair") {
      if (this.mode === "solo" && this.localSim) this.localSim.repairBoat();
      else this.net.send("repair_boat");
      this.sound.playBuild();
    } else if (prompt.kind === "boat_sail" || prompt.kind === "boat_exit") {
      if (this.mode === "solo" && this.localSim) this.localSim.toggleBoat();
      else this.net.send("toggle_boat");
      this.sound.playSplash();
    } else if (prompt.kind === "wildlife") {
      this.triggerAttack();
    }
  }

  triggerAttack() {
    this.sound.unlock();
    const localRig = this.playerRigs.get(this.getLocalSessionId());
    if (localRig) localRig.triggerSwing();
    const state = this.getActiveState();
    let best = null;
    let bestD = PHYSICS.ATTACK_RANGE + 1.5;
    state?.wildlife?.forEach((w) => {
      if (!w.alive) return;
      const d = Math.hypot(this.localPos.x - w.x, this.localPos.z - w.z);
      if (d < bestD) { bestD = d; best = w; }
    });
    if (best) {
      if (this.mode === "solo" && this.localSim) this.localSim.attackWildlife(best.id);
      else this.net.send("attack_wildlife", { id: best.id });
      this.sound.playChop();
    }
  }

  _findClosestPrompt(state, localId) {
    const me = state?.players?.get(localId);
    if (!me || me.status === "downed") return null;
    if (me.status === "sailing") {
      return { kind: "boat_exit", id: "boat", label: "Leave Boat Helm" };
    }

    // 1. Injured teammate revive priority!
    let best = null;
    let bestD = Infinity;
    state.players?.forEach((p, sid) => {
      if (sid === localId || p.status !== "downed") return;
      const d = Math.hypot(this.localPos.x - p.x, this.localPos.z - p.z);
      if (d < PHYSICS.REVIVE_RANGE && d < bestD) {
        bestD = d;
        best = { kind: "revive", id: sid, label: `Revive ${p.name} (${p.reviveProgress || 0}%)` };
      }
    });
    if (best) return best;

    // 2. Sailboat repair or sail
    if (state.boat) {
      const bd = Math.hypot(this.localPos.x - state.boat.x, this.localPos.z - state.boat.z);
      if (bd < 6.8) {
        if (!state.boat.repaired) {
          return { kind: "boat_repair", id: "boat", label: `Repair Sailboat (${state.boat.repairProgress}%)` };
        }
        return { kind: "boat_sail", id: "boat", label: "Board & Sail Boat" };
      }
    }

    // 3. Structures (storage, doors, campfires)
    state.structures?.forEach((st) => {
      const d = Math.hypot(this.localPos.x - st.x, this.localPos.z - st.z);
      if (d > 4.2 || d >= bestD) return;
      if (st.type === "storage") {
        bestD = d; best = { kind: "storage", id: st.id, label: "Open Storage Box" };
      } else if (st.type === "doorway") {
        bestD = d; best = { kind: "door", id: st.id, label: st.isOpen ? "Close Door" : "Open Door" };
      } else if (st.type === "campfire") {
        bestD = d; best = { kind: "fire", id: st.id, label: st.lit ? "Extinguish Fire" : "Light Campfire" };
      }
    });
    if (best) return best;

    // 4. Resource nodes
    state.nodes?.forEach((n) => {
      if (n.depleted) return;
      const d = Math.hypot(this.localPos.x - n.x, this.localPos.z - n.z);
      if (d < PHYSICS.INTERACT_RANGE && d < bestD) {
        bestD = d;
        const spec = NODE_TYPES[n.type];
        const locked = n.claimedBy && n.claimedBy !== localId;
        best = {
          kind: "node",
          id: n.id,
          nodeType: n.type,
          label: locked ? `${spec?.name} (In Use)` : `Gather ${spec?.name || n.type}`,
        };
      }
    });
    if (best) return best;

    // 5. Wildlife hunt prompt
    state.wildlife?.forEach((w) => {
      if (!w.alive) return;
      const d = Math.hypot(this.localPos.x - w.x, this.localPos.z - w.z);
      if (d < PHYSICS.ATTACK_RANGE && d < bestD) {
        bestD = d;
        best = { kind: "wildlife", id: w.id, label: `Hunt ${w.type.toUpperCase()}` };
      }
    });

    return best;
  }

  _update(dt) {
    const state = this.getActiveState();

    // Cinematic orbiting camera on Title & Lobby screens (showcasing the gorgeous island!)
    if (this.mode === "menu" || this.mode === "lobby") {
      this.menuOrbitAngle += dt * 0.085;
      const rad = 52;
      const camX = Math.cos(this.menuOrbitAngle) * rad;
      const camZ = Math.sin(this.menuOrbitAngle) * rad;
      this.camera.position.set(camX, 17.5 + Math.sin(this.timeSec * 0.35) * 1.4, camZ);
      this.camera.setTarget(new Vector3(4, 2.2, -6));
      this.world.update(dt, this.timeSec, 0.28 + Math.sin(this.timeSec * 0.03) * 0.05, "clear", state?.boat, this.camera.position);
      this._animateWildlife(dt);
      return;
    }

    // Active Solo / Multiplayer gameplay
    if (this.mode === "solo" && this.localSim) {
      this.localSim.tick(dt);
      this.syncFromState(this.localSim.state, this.localSim.localId);
    } else if (this.mode === "multi" && this.net?.room?.state) {
      this.syncFromState(this.net.room.state, this.net.room.sessionId);
    }

    const localId = this.getLocalSessionId();
    const me = state?.players?.get(localId);
    if (me) {
      const prevStatus = this.lastLocalStatus;
      this.lastLocalStatus = me.status;
      if (this.mode === "multi" && prevStatus !== me.status) {
        if ((prevStatus === "downed" && me.status === "alive") || me.status === "sailing") {
          this.localPos.x = me.x;
          this.localPos.y = me.y;
          this.localPos.z = me.z;
          this.localPos.vy = 0;
          this.grounded = true;
        }
      }
    }
    const input = this.controls.getInputVector();
    let action = "idle";

    if (me && me.status !== "downed") {
      const groundH = getTerrainHeight(this.localPos.x, this.localPos.z);
      const isSailing = me.status === "sailing";
      const inWater = !isSailing && groundH < WATER_LEVEL - 0.15;

      // Exact Babylon.js left-handed camera basis: forward = (-sin, -cos), right = up × forward = (-cos, +sin)
      const forwardX = -Math.sin(this.controls.camYaw);
      const forwardZ = -Math.cos(this.controls.camYaw);
      const rightX = -Math.cos(this.controls.camYaw);
      const rightZ = Math.sin(this.controls.camYaw);

      const moveDirX = forwardX * input.z + rightX * input.x;
      const moveDirZ = forwardZ * input.z + rightZ * input.x;
      const moveLen = Math.hypot(moveDirX, moveDirZ);

      const boatType = state?.boat?.boatType === "ship" ? "ship" : "boat";
      const vessel = BOAT_TYPES[boatType];
      const speed = isSailing
        ? vessel.speed
        : inWater
          ? PHYSICS.SWIM_SPEED
          : input.sprint
            ? PHYSICS.SPRINT_SPEED
            : PHYSICS.WALK_SPEED;

      if (moveLen > 0.05) {
        const dxStep = (moveDirX / moveLen) * speed * dt;
        const dzStep = (moveDirZ / moveLen) * speed * dt;
        let nx = clamp(this.localPos.x + dxStep, -WORLD_RADIUS + 6, WORLD_RADIUS - 6);
        let nz = clamp(this.localPos.z + dzStep, -WORLD_RADIUS + 6, WORLD_RADIUS - 6);

        if (isSailing) {
          // Smooth shoreline sliding so Boat/Ship NEVER gets stuck on coasts!
          const curH = getTerrainHeight(this.localPos.x, this.localPos.z);
          if (curH >= WATER_LEVEL - 0.15) {
            const safe = findNearestNavigableWater(this.localPos.x, this.localPos.z, 0.45);
            nx = safe.x;
            nz = safe.z;
          } else if (getTerrainHeight(nx, nz) >= WATER_LEVEL - 0.25) {
            if (getTerrainHeight(nx, this.localPos.z) < WATER_LEVEL - 0.25) {
              nz = this.localPos.z;
            } else if (getTerrainHeight(this.localPos.x, nz) < WATER_LEVEL - 0.25) {
              nx = this.localPos.x;
            } else {
              nx = this.localPos.x;
              nz = this.localPos.z;
            }
          }
        }

        // Solid rock / cliff / cave pillar / boulder / palm trunk collision resolution
        const res = resolveEntityCollisions(nx, nz, isSailing ? (boatType === "ship" ? 3.2 : 2.1) : 0.52, state, isSailing);
        this.localPos.x = res.x;
        this.localPos.z = res.z;

        const targetRot = Math.atan2(moveDirX, moveDirZ);
        let diff = targetRot - this.localPos.rot;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.localPos.rot += diff * Math.min(1, dt * (isSailing ? 7 : 12));

        action = isSailing ? "sail" : inWater ? "swim" : input.sprint ? "run" : "walk";
      } else {
        action = isSailing ? "sail" : inWater ? "swim" : "idle";
      }

      // Gravity & jump physics
      const floorY = isSailing ? WATER_LEVEL + vessel.heightOffset : Math.max(WATER_LEVEL - 0.2, getTerrainHeight(this.localPos.x, this.localPos.z));
      if (!isSailing && this.grounded && this.controls.consumeJump()) {
        this.localPos.vy = PHYSICS.JUMP_VELOCITY;
        this.grounded = false;
      } else {
        this.controls.consumeJump();
      }
      if (!this.grounded && !isSailing) {
        this.localPos.vy -= PHYSICS.GRAVITY * dt;
        this.localPos.y += this.localPos.vy * dt;
        if (this.localPos.y <= floorY) {
          this.localPos.y = floorY;
          this.localPos.vy = 0;
          this.grounded = true;
        } else {
          action = "jump";
        }
      } else {
        this.localPos.y = floorY;
        this.localPos.vy = 0;
        this.grounded = true;
      }

      if (this.mode === "solo" && this.localSim) {
        this.localSim.updatePlayer(this.localPos.x, this.localPos.y, this.localPos.z, this.localPos.rot, this.localPos.vy, action, this.equipped);
      } else if (this.mode === "multi") {
        this.net.sendMove({
          x: this.localPos.x,
          y: this.localPos.y,
          z: this.localPos.z,
          rot: this.localPos.rot,
          vy: this.localPos.vy,
          action,
          equipped: this.equipped,
        });
      }
    } else if (me?.status === "downed") {
      this.controls.consumeJump();
      action = "downed";
    }

    // Update local player rig
    const localRig = this.playerRigs.get(localId);
    if (localRig) {
      localRig.root.position.set(this.localPos.x, this.localPos.y, this.localPos.z);
      localRig.root.rotation.y = this.localPos.rot;
      localRig.animate(dt, action);
    }

    // Smooth interpolation for remote players
    this.remoteTargets.forEach((t, sid) => {
      const rig = this.playerRigs.get(sid);
      if (!rig) return;
      const alpha = Math.min(1, dt * 10);
      rig.root.position.x += (t.x - rig.root.position.x) * alpha;
      rig.root.position.y += (t.y - rig.root.position.y) * alpha;
      rig.root.position.z += (t.z - rig.root.position.z) * alpha;
      let diff = t.rot - rig.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      rig.root.rotation.y += diff * alpha;
      rig.animate(dt, t.action);
    });

    // Smooth wildlife interpolation
    this._animateWildlife(dt);

    // Follow third-person orbit camera
    const camOffX = Math.sin(this.controls.camYaw) * Math.cos(this.controls.camPitch) * this.controls.camDist;
    const camOffY = Math.sin(this.controls.camPitch) * this.controls.camDist + 2.2;
    const camOffZ = Math.cos(this.controls.camYaw) * Math.cos(this.controls.camPitch) * this.controls.camDist;
    const desiredCamX = this.localPos.x + camOffX;
    const desiredCamZ = this.localPos.z + camOffZ;
    const minCamY = getTerrainHeight(desiredCamX, desiredCamZ) + 1.4;
    const desiredCamY = Math.max(minCamY, this.localPos.y + camOffY);

    this.camera.position.x += (desiredCamX - this.camera.position.x) * Math.min(1, dt * 9);
    this.camera.position.y += (desiredCamY - this.camera.position.y) * Math.min(1, dt * 9);
    this.camera.position.z += (desiredCamZ - this.camera.position.z) * Math.min(1, dt * 9);
    this.camera.setTarget(new Vector3(this.localPos.x, this.localPos.y + 1.45, this.localPos.z));

    // Build ghost preview
    if (this.buildType) {
      const bt = this._getBuildTargetPos();
      this.world.setBuildGhost(true, this.buildType, bt.x, bt.y, bt.z, this.buildRot);
    }

    // World environment update
    this.world.update(dt, this.timeSec, state?.dayTime ?? 0.28, state?.weather ?? "clear", state?.boat, this.localPos);

    // Proximity prompt & throttled HUD updates (~10 Hz to keep mobile CPU ultra-light!)
    const now = performance.now();
    if (now - this.lastHudPush >= 100) {
      this.lastHudPush = now;
      this.activePrompt = this._findClosestPrompt(state, localId);
      this.cb.onHudUpdate?.(this._buildHudSnapshot(state, localId));
    }
  }

  _animateWildlife(dt) {
    this.wildlifeRigs.forEach((rig) => {
      if (rig.target) {
        const a = Math.min(1, dt * 6);
        rig.root.position.x += (rig.target.x - rig.root.position.x) * a;
        rig.root.position.y += (rig.target.y - rig.root.position.y) * a;
        rig.root.position.z += (rig.target.z - rig.root.position.z) * a;
        rig.root.rotation.y = rig.target.rot;
      }
      rig.animate(dt);
    });
  }

  _buildHudSnapshot(state, localId) {
    const me = state?.players?.get(localId);
    const players = [];
    state?.players?.forEach((p, sid) => {
      players.push({
        sessionId: sid,
        name: p.name,
        avatar: p.avatar,
        x: p.x, z: p.z,
        health: p.health,
        status: p.status,
        connected: p.connected !== false,
        platform: p.platform || "pc",
        isHost: Boolean(p.isHost),
        isReady: Boolean(p.isReady),
        ping: p.ping || 0,
      });
    });

    const missions = [];
    if (state?.missions) {
      state.missions.forEach((m) => {
        missions.push({ id: m.id, title: m.title, desc: m.desc, progress: m.progress, target: m.target, completed: m.completed });
      });
    }

    const chat = [];
    if (state?.chat) {
      state.chat.forEach((c) => {
        if (this.blockedPlayers.has(c.senderId)) return;
        chat.push({
          id: c.id,
          senderId: c.senderId,
          senderName: c.senderName,
          channel: c.channel,
          text: c.text,
          ts: c.ts,
        });
      });
    }

    return {
      mode: this.mode,
      roomCode: state?.roomCode || "SOLO",
      dayTime: state?.dayTime ?? 0.28,
      dayCount: state?.dayCount ?? 1,
      weather: state?.weather ?? "clear",
      me: me ? {
        sessionId: localId,
        name: me.name,
        avatar: me.avatar,
        x: this.localPos.x,
        z: this.localPos.z,
        health: me.health,
        hunger: me.hunger,
        thirst: me.thirst,
        stamina: me.stamina,
        status: me.status,
      } : null,
      inventory: this.getLocalInventory(),
      equipped: this.equipped,
      hotbar: this.hotbar,
      prompt: this.activePrompt,
      players,
      connectedCount: players.filter((p) => p.connected).length,
      missions,
      chat,
      boat: state?.boat ? {
        x: state.boat.x, z: state.boat.z,
        repairProgress: state.boat.repairProgress,
        repaired: state.boat.repaired,
        boatType: state.boat.boatType || "boat",
      } : null,
      ping: this.net?.ping || 0,
      buildType: this.buildType,
      isTouch: this.controls.isTouchDevice,
    };
  }
}
