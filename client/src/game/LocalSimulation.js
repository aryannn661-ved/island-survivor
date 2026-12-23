// Full offline SINGLE PLAYER simulation engine with localStorage progress persistence.
// Mirrors the shared world rules so solo gameplay and multiplayer stay cohesive.
import {
  BOAT_MAX_REPAIR,
  BOAT_TYPES,
  CAMP_CENTER,
  CAVE_CENTER,
  DAY_CYCLE_SECONDS,
  DOCK_POS,
  findNearestNavigableWater,
  getSpawnPoint,
  getTerrainHeight,
  ITEMS,
  LIGHTHOUSE_ISLAND,
  MAIN_ISLAND,
  MISSIONS,
  NODE_TYPES,
  RECIPES,
  SPIT_ISLAND,
  SPRING_POS,
  STRUCTURES,
  WATER_LEVEL,
  WORLD_RADIUS,
} from "@shared/constants.js";
import { clamp } from "@shared/sanitize.js";

const SAVE_KEY = "island_survivor_singleplayer_v2";

function seededRng(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export class LocalSimulation {
  constructor(profile = {}, onToast = () => {}, onMission = () => {}) {
    this.onToast = onToast;
    this.onMission = onMission;
    this.nextStructId = 1;
    this.nodeRespawns = new Map();
    this.weatherTimer = 50;
    this.lastSaveAt = 0;

    this.state = {
      phase: "playing",
      roomCode: "SOLO",
      dayTime: 0.28,
      dayCount: 1,
      weather: "clear",
      players: new Map(),
      nodes: new Map(),
      structures: new Map(),
      wildlife: new Map(),
      boat: (() => {
        const bp = findNearestNavigableWater(DOCK_POS.x + 5.5, DOCK_POS.z - 9.0, 0.65);
        return { x: bp.x, y: WATER_LEVEL, z: bp.z, rot: -0.65, repairProgress: 25, repaired: false, boatType: "boat", driverId: "" };
      })(),
      missions: [],
      chat: [],
    };

    this.wildMeta = new Map();
    this._initWorld();

    const spawn = getSpawnPoint(0);
    this.localId = "solo_player";
    this.inventory = { axe: 1, spear: 1, coconut: 2, water: 1, wood: 4, stone: 2 };
    this.state.players.set(this.localId, {
      sessionId: this.localId,
      name: profile.name || "Survivor",
      avatar: profile.avatar || "scout",
      x: spawn.x,
      y: spawn.y,
      z: spawn.z,
      rot: 0,
      vy: 0,
      health: 100,
      hunger: 100,
      thirst: 100,
      stamina: 100,
      status: "alive",
      action: "idle",
      equipped: "axe",
      isHost: true,
      isReady: true,
      connected: true,
      platform: profile.platform || "pc",
      inventoryJson: JSON.stringify(this.inventory),
    });

    if (profile.loadSave) {
      this.load();
    }
  }

  static hasSave() {
    try {
      return Boolean(localStorage.getItem(SAVE_KEY));
    } catch {
      return false;
    }
  }

  _initWorld() {
    const rand = seededRng(202612);
    let id = 1;
    const addNode = (type, x, z, scale = 1, rot = 0) => {
      const spec = NODE_TYPES[type];
      const y = type === "fish_spot" ? WATER_LEVEL : getTerrainHeight(x, z);
      this.state.nodes.set(`n_${id}`, {
        id: `n_${id}`,
        type,
        x, y, z, rot, scale,
        hp: spec.maxHp,
        maxHp: spec.maxHp,
        depleted: false,
        claimedBy: "",
      });
      id++;
    };

    addNode("spring", SPRING_POS.x, SPRING_POS.z, 1, 0);
    [
      [DOCK_POS.x + 8, DOCK_POS.z - 4],
      [DOCK_POS.x - 10, DOCK_POS.z - 8],
      [DOCK_POS.x + 2, DOCK_POS.z - 14],
    ].forEach(([x, z]) => addNode("fish_spot", x, z, 1, rand() * 6.28));

    [
      [-2.5, -1.5, "iron_ore"], [2.8, -1.2, "crystal"], [-0.5, 3.0, "iron_ore"],
      [3.4, 2.5, "crystal"], [-3.6, 2.2, "iron_ore"], [-7.2, -4.0, "rock"], [6.2, -5.2, "iron_ore"],
    ].forEach(([dx, dz, t]) => addNode(t, CAVE_CENTER.x + dx, CAVE_CENTER.z + dz, 1.0, rand() * 6.28));

    const scatter = (type, count, minH, maxH, minDist, center, maxR, avoidCamp = 9) => {
      let placed = 0, tries = 0;
      while (placed < count && tries < count * 28) {
        tries++;
        const a = rand() * Math.PI * 2;
        const r = Math.sqrt(rand()) * maxR;
        const x = center.x + Math.cos(a) * r;
        const z = center.z + Math.sin(a) * r;
        const y = getTerrainHeight(x, z);
        if (y < minH || y > maxH) continue;
        if (Math.hypot(x - CAMP_CENTER.x, z - CAMP_CENTER.z) < avoidCamp) continue;
        if (Math.hypot(x - DOCK_POS.x, z - DOCK_POS.z) < 9) continue;
        if (Math.hypot(x - CAVE_CENTER.x, z - CAVE_CENTER.z) < 6.5) continue;
        let hit = false;
        this.state.nodes.forEach((n) => {
          if (Math.hypot(n.x - x, n.z - z) < minDist) hit = true;
        });
        if (hit) continue;
        addNode(type, x, z, 0.85 + rand() * 0.45, rand() * 6.28);
        placed++;
      }
    };

    scatter("palm", 44, 0.9, 9.5, 5.2, MAIN_ISLAND, MAIN_ISLAND.r - 4, 8.5);
    scatter("palm", 11, 0.7, 5.0, 4.5, SPIT_ISLAND, SPIT_ISLAND.r - 3, 4);
    scatter("palm", 6, 1.0, 8.0, 5.0, LIGHTHOUSE_ISLAND, LIGHTHOUSE_ISLAND.r - 4, 4);
    scatter("banana", 20, 1.5, 8.0, 4.2, MAIN_ISLAND, MAIN_ISLAND.r - 8, 9);
    scatter("rock", 22, 0.6, 10.5, 5.6, MAIN_ISLAND, MAIN_ISLAND.r - 3, 9.5);
    scatter("bush", 18, 1.4, 8.5, 4.2, MAIN_ISLAND, MAIN_ISLAND.r - 10, 8);
    scatter("driftwood", 16, 0.15, 1.9, 5.0, MAIN_ISLAND, MAIN_ISLAND.r, 8);

    // Starter camp (Photo 3 & 4!)
    this.state.structures.set("st_starter_fire", {
      id: "st_starter_fire", type: "campfire",
      x: CAMP_CENTER.x, y: getTerrainHeight(CAMP_CENTER.x, CAMP_CENTER.z), z: CAMP_CENTER.z,
      rot: 0, hp: 120, maxHp: 120, ownerId: "island", isOpen: true, lit: true, storageJson: "{}",
    });
    this.state.structures.set("st_starter_box", {
      id: "st_starter_box", type: "storage",
      x: CAMP_CENTER.x - 3.0, y: getTerrainHeight(CAMP_CENTER.x - 3.0, CAMP_CENTER.z + 1.2), z: CAMP_CENTER.z + 1.2,
      rot: 0.45, hp: 180, maxHp: 180, ownerId: "island", isOpen: false, lit: false,
      storageJson: JSON.stringify({ wood: 4, stone: 2, coconut: 3, water: 2, rope: 2 }),
    });
    this.state.structures.set("st_starter_bench", {
      id: "st_starter_bench", type: "workbench",
      x: CAMP_CENTER.x + 3.2, y: getTerrainHeight(CAMP_CENTER.x + 3.2, CAMP_CENTER.z + 1.0), z: CAMP_CENTER.z + 1.0,
      rot: -0.5, hp: 180, maxHp: 180, ownerId: "island", isOpen: false, lit: false, storageJson: "{}",
    });

    // Wildlife
    const addWild = (id, type, x, z, speed, hp) => {
      const y = type === "shark" ? -0.22 : Math.max(0.15, getTerrainHeight(x, z));
      this.state.wildlife.set(id, { id, type, x, y, z, rot: 0, hp, maxHp: hp, alive: true });
      this.wildMeta.set(id, { homeX: x, homeZ: z, speed, angle: rand() * 6.28, respawnAt: 0 });
    };
    addWild("w_shark_1", "shark", DOCK_POS.x + 6, DOCK_POS.z - 22, 5.2, 90);
    addWild("w_shark_2", "shark", -32, -44, 4.8, 90);
    for (let i = 0; i < 6; i++) {
      const a = rand() * 6.28;
      const x = Math.cos(a) * (36 + rand() * 14);
      const z = Math.sin(a) * (36 + rand() * 14);
      if (getTerrainHeight(x, z) > 0.25) addWild(`w_crab_${i}`, "crab", x, z, 2.2, 30);
    }
    for (let i = 0; i < 4; i++) {
      const a = rand() * 6.28;
      const x = Math.cos(a) * (18 + rand() * 18);
      const z = Math.sin(a) * (18 + rand() * 18);
      if (getTerrainHeight(x, z) > 2.2) addWild(`w_boar_${i}`, "boar", x, z, 3.5, 60);
    }

    const scatterAnimal = (type, count, minR, maxR, minH, maxH, speed, hp, avoidCamp = 6) => {
      let added = 0;
      for (let i = 0; i < 80 && added < count; i++) {
        const a = rand() * 6.28;
        const r = minR + rand() * (maxR - minR);
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        const y = getTerrainHeight(x, z);
        if (y < minH || y > maxH) continue;
        if (Math.hypot(x - CAMP_CENTER.x, z - CAMP_CENTER.z) < avoidCamp) continue;
        addWild(`w_${type}_${added + 1}`, type, x, z, speed, hp);
        added++;
      }
    };
    scatterAnimal("rabbit", 6, 8, 36, 1.4, 6.8, 3.8, 20, 6);
    scatterAnimal("monkey", 5, 16, 46, 2.0, 8.8, 4.0, 40, 11);
    scatterAnimal("sheep", 5, 10, 40, 1.8, 7.2, 2.2, 45, 8);
    scatterAnimal("pig", 5, 11, 38, 1.6, 6.8, 2.6, 45, 9);
    addWild("w_dog_1", "dog", CAMP_CENTER.x + 5.2, CAMP_CENTER.z - 2.4, 3.4, 80);
    addWild("w_dog_2", "dog", CAMP_CENTER.x - 4.8, CAMP_CENTER.z - 3.6, 3.4, 80);

    this.state.missions = MISSIONS.map((m) => ({
      id: m.id,
      title: m.title,
      desc: m.desc,
      progress: m.id === "repair_boat" ? this.state.boat.repairProgress : 0,
      target: m.target,
      completed: false,
    }));
  }

  getLocalPlayer() {
    return this.state.players.get(this.localId);
  }

  getInventory() {
    return { ...this.inventory };
  }

  _syncInv() {
    const p = this.getLocalPlayer();
    if (p) p.inventoryJson = JSON.stringify(this.inventory);
  }

  _addItem(id, qty) {
    const spec = ITEMS[id];
    if (!spec) return;
    this.inventory[id] = clamp((this.inventory[id] || 0) + qty, 0, spec.maxStack);
    this._syncInv();
  }

  _hasCost(cost) {
    return Object.entries(cost).every(([id, q]) => (this.inventory[id] || 0) >= q);
  }

  _consumeCost(cost) {
    for (const [id, q] of Object.entries(cost)) {
      this.inventory[id] = Math.max(0, (this.inventory[id] || 0) - q);
      if (this.inventory[id] === 0) delete this.inventory[id];
    }
    this._syncInv();
  }

  _advanceMission(type, amount = 1) {
    const map = {
      gather_wood: "gather_wood",
      build_campfire: "light_camp",
      build_shelter: "build_shelter",
      cook: "cook_food",
      gather_ore: "mine_cave",
      hunt: "hunt_wild",
      boat_repair: "repair_boat",
      visit_lighthouse: "lighthouse",
    };
    const m = this.state.missions.find((x) => x.id === map[type]);
    if (!m || m.completed) return;
    m.progress = type === "boat_repair" ? clamp(amount, 0, m.target) : clamp(m.progress + amount, 0, m.target);
    if (m.progress >= m.target) {
      m.completed = true;
      const def = MISSIONS.find((d) => d.id === m.id);
      if (def?.reward) {
        Object.entries(def.reward).forEach(([k, v]) => this._addItem(k, v));
      }
      this.onMission({ id: m.id, title: m.title, reward: def?.reward || {} });
      this.onToast("ok", `Mission Complete: ${m.title}!`);
      this.save();
    }
  }

  updatePlayer(x, y, z, rot, vy, action, equipped) {
    const p = this.getLocalPlayer();
    if (!p) return;
    p.x = x; p.y = y; p.z = z; p.rot = rot; p.vy = vy;
    p.action = action;
    if (equipped) p.equipped = equipped;
    if (p.status === "sailing" && this.state.boat.driverId === this.localId) {
      this.state.boat.x = x;
      this.state.boat.z = z;
      this.state.boat.rot = rot;
    }
    if (Math.hypot(x - LIGHTHOUSE_ISLAND.x, z - LIGHTHOUSE_ISLAND.z) < LIGHTHOUSE_ISLAND.r - 2) {
      this._advanceMission("visit_lighthouse", 1);
    }
  }

  harvest(nodeId) {
    const node = this.state.nodes.get(nodeId);
    const p = this.getLocalPlayer();
    if (!node || node.depleted || !p) return null;
    const spec = NODE_TYPES[node.type];
    const dmg = spec.preferredTool !== "hand" && (this.inventory[spec.preferredTool] || 0) > 0 ? 2 : 1;
    if (spec.infinite) {
      this._addItem(spec.yieldItem, spec.yieldQty);
      this.onToast("ok", `+${spec.yieldQty} ${ITEMS[spec.yieldItem].name}`);
      return { item: spec.yieldItem, qty: spec.yieldQty };
    }
    node.hp = Math.max(0, node.hp - dmg);
    if (node.hp <= 0) {
      node.depleted = true;
      this.nodeRespawns.set(node.id, Date.now() + spec.respawnSec * 1000);
      this._addItem(spec.yieldItem, spec.yieldQty);
      let bonusText = "";
      if (spec.bonusItem && Math.random() < spec.bonusChance) {
        this._addItem(spec.bonusItem, 1);
        bonusText = ` +1 ${ITEMS[spec.bonusItem].name}`;
      }
      if (spec.yieldItem === "wood") this._advanceMission("gather_wood", spec.yieldQty);
      if (spec.yieldItem === "iron" || spec.yieldItem === "crystal") this._advanceMission("gather_ore", spec.yieldQty);
      this.onToast("ok", `+${spec.yieldQty} ${ITEMS[spec.yieldItem].name}${bonusText}`);
      return { item: spec.yieldItem, qty: spec.yieldQty, depleted: true };
    }
    this.onToast("info", `Gathering ${spec.name} (${node.hp}/${node.maxHp})`);
    return { hit: true };
  }

  craft(recipeId) {
    const recipe = RECIPES.find((r) => r.id === recipeId);
    const p = this.getLocalPlayer();
    if (!recipe || !p) return false;
    if (recipe.station !== "hand" && !this._isNearStation(p, recipe.station, 6.5)) {
      this.onToast("warn", `Move near a ${recipe.station} to craft this.`);
      return false;
    }
    if (!this._hasCost(recipe.cost)) {
      this.onToast("warn", "Not enough resources.");
      return false;
    }
    this._consumeCost(recipe.cost);
    this._addItem(recipe.output.item, recipe.output.qty);
    if (recipe.station === "campfire") this._advanceMission("cook", 1);
    this.onToast("ok", `Crafted ${recipe.output.qty}x ${recipe.name}!`);
    this.save();
    return true;
  }

  build(type, x, z, rot) {
    const spec = STRUCTURES[type];
    if (!spec) return false;
    const groundH = getTerrainHeight(x, z);
    if (groundH < WATER_LEVEL - 0.1) {
      this.onToast("warn", "Cannot build in deep water.");
      return false;
    }
    if (!this._hasCost(spec.cost)) {
      this.onToast("warn", `Need more materials for ${spec.name}.`);
      return false;
    }
    this._consumeCost(spec.cost);
    const id = `st_solo_${this.nextStructId++}`;
    this.state.structures.set(id, {
      id, type, x, y: type === "roof" ? groundH + 2.95 : groundH, z, rot,
      hp: spec.maxHp, maxHp: spec.maxHp, ownerId: this.localId,
      isOpen: false, lit: type === "campfire" || type === "torch_post", storageJson: "{}",
    });
    if (type === "campfire") this._advanceMission("build_campfire", 1);
    if (["wall", "doorway", "floor", "roof"].includes(type)) this._advanceMission("build_shelter", 1);
    this.onToast("ok", `Built ${spec.name}!`);
    this.save();
    return true;
  }

  toggleStructure(id) {
    const st = this.state.structures.get(id);
    if (!st) return;
    if (st.type === "doorway") st.isOpen = !st.isOpen;
    if (st.type === "campfire" || st.type === "torch_post") st.lit = !st.lit;
    this.save();
  }

  storageTransfer(structureId, itemId, dir, qty = 1) {
    const st = this.state.structures.get(structureId);
    const spec = ITEMS[itemId];
    if (!st || !spec) return false;
    let box = {};
    try { box = JSON.parse(st.storageJson || "{}"); } catch {}
    if (dir === "deposit") {
      const curBox = Number(box[itemId]) || 0;
      const free = Math.max(0, spec.maxStack - curBox);
      const m = Math.min(Number(this.inventory[itemId]) || 0, qty, free);
      if (m <= 0) {
        if ((Number(this.inventory[itemId]) || 0) > 0 && free <= 0) {
          this.onToast("warn", `Storage box is full of ${spec.name}.`);
        }
        return false;
      }
      this.inventory[itemId] = (Number(this.inventory[itemId]) || 0) - m;
      if (this.inventory[itemId] <= 0) delete this.inventory[itemId];
      box[itemId] = curBox + m;
    } else {
      const curInv = Number(this.inventory[itemId]) || 0;
      const free = Math.max(0, spec.maxStack - curInv);
      const m = Math.min(Number(box[itemId]) || 0, qty, free);
      if (m <= 0) {
        if ((Number(box[itemId]) || 0) > 0 && free <= 0) {
          this.onToast("warn", `Inventory full for ${spec.name}.`);
        }
        return false;
      }
      box[itemId] = (Number(box[itemId]) || 0) - m;
      if (box[itemId] <= 0) delete box[itemId];
      this.inventory[itemId] = curInv + m;
    }
    st.storageJson = JSON.stringify(box);
    this._syncInv();
    this.save();
    return true;
  }

  consume(itemId) {
    const spec = ITEMS[itemId];
    const p = this.getLocalPlayer();
    if (!spec || !["food", "drink", "medical"].includes(spec.category) || !p || !this._hasCost({ [itemId]: 1 })) {
      return false;
    }
    this._consumeCost({ [itemId]: 1 });
    if (spec.hunger) p.hunger = clamp(p.hunger + spec.hunger, 0, 100);
    if (spec.thirst) p.thirst = clamp(p.thirst + spec.thirst, 0, 100);
    if (spec.health) p.health = clamp(p.health + spec.health, 1, 100);
    this.onToast("ok", `Used ${spec.name}.`);
    this.save();
    return true;
  }

  attackWildlife(id) {
    const w = this.state.wildlife.get(id);
    const p = this.getLocalPlayer();
    if (!w || !w.alive || !p) return;
    const dmg = p.equipped === "spear" ? 28 : this.inventory.spear > 0 ? 22 : 12;
    w.hp = Math.max(0, w.hp - dmg);
    if (w.hp <= 0) {
      w.alive = false;
      const meta = this.wildMeta.get(id);
      if (meta) meta.respawnAt = Date.now() + 60000;
      const drop = w.type === "shark" ? 3 : w.type === "boar" ? 2 : 1;
      this._addItem("raw_meat", drop);
      this._advanceMission("hunt", 1);
      this.onToast("ok", `Hunted ${w.type}! +${drop} Raw Meat`);
    }
  }

  repairBoat() {
    if (this.state.boat.repaired) return;
    let gain = 0;
    if (this._hasCost({ repair_kit: 1 })) { this._consumeCost({ repair_kit: 1 }); gain = 40; }
    else if (this._hasCost({ wood: 3, rope: 1 })) { this._consumeCost({ wood: 3, rope: 1 }); gain = 25; }
    else if (this._hasCost({ wood: 2 })) { this._consumeCost({ wood: 2 }); gain = 15; }
    else { this.onToast("warn", "Need Timber, Rope, or a Sail Repair Kit."); return; }
    this.state.boat.repairProgress = clamp(this.state.boat.repairProgress + gain, 0, BOAT_MAX_REPAIR);
    this._advanceMission("boat_repair", this.state.boat.repairProgress);
    if (this.state.boat.repairProgress >= 100) {
      this.state.boat.repaired = true;
      this.onToast("ok", "Sailboat fully repaired! Ready to sail!");
    } else {
      this.onToast("ok", `Sailboat repaired to ${this.state.boat.repairProgress}%`);
    }
    this.save();
  }

  convertBoat() {
    const next = this.state.boat.boatType === "ship" ? "boat" : "ship";
    this.state.boat.boatType = next;
    const safe = findNearestNavigableWater(this.state.boat.x, this.state.boat.z, 0.55);
    this.state.boat.x = safe.x;
    this.state.boat.z = safe.z;
    this.onToast("ok", next === "ship" ? "Converted to Explorer Ship!" : "Switched to Original Sailboat!");
    this.save();
  }

  toggleBoat() {
    const p = this.getLocalPlayer();
    if (!p) return;
    if (this.state.boat.driverId === this.localId) {
      this.state.boat.driverId = "";
      p.status = "alive";
      return;
    }
    if (!this.state.boat.repaired) {
      this.onToast("warn", `Repair the boat first (${this.state.boat.repairProgress}%).`);
      return;
    }
    const safe = findNearestNavigableWater(this.state.boat.x, this.state.boat.z, 0.55);
    this.state.boat.x = safe.x;
    this.state.boat.z = safe.z;
    this.state.boat.driverId = this.localId;
    p.status = "sailing";
    p.x = this.state.boat.x;
    p.z = this.state.boat.z;
    p.y = WATER_LEVEL + (BOAT_TYPES[this.state.boat.boatType]?.heightOffset || 0.55);
  }

  _isNearStation(player, stationType, range) {
    let found = false;
    this.state.structures.forEach((st) => {
      if (found || st.type !== stationType) return;
      if (stationType === "campfire" && !st.lit) return;
      if (Math.hypot(player.x - st.x, player.z - st.z) <= range) found = true;
    });
    return found;
  }

  tick(dt) {
    const now = Date.now();
    this.state.dayTime += dt / DAY_CYCLE_SECONDS;
    if (this.state.dayTime >= 1) {
      this.state.dayTime -= 1;
      this.state.dayCount++;
    }

    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      this.weatherTimer = 50 + Math.random() * 50;
      const r = Math.random();
      this.state.weather = r < 0.45 ? "clear" : r < 0.72 ? "breeze" : r < 0.9 ? "rain" : "storm";
    }

    for (const [id, at] of this.nodeRespawns.entries()) {
      if (now >= at) {
        const n = this.state.nodes.get(id);
        if (n) { n.depleted = false; n.hp = n.maxHp; }
        this.nodeRespawns.delete(id);
      }
    }

    this.state.wildlife.forEach((w) => {
      const meta = this.wildMeta.get(w.id);
      if (!meta) return;
      if (!w.alive) {
        if (now >= meta.respawnAt) { w.alive = true; w.hp = w.maxHp; }
        return;
      }
      if (w.type === "shark") {
        meta.angle += dt * 0.34;
        const nx = meta.homeX + Math.cos(meta.angle) * 14.5;
        const nz = meta.homeZ + Math.sin(meta.angle) * 10.5;
        w.rot = Math.atan2(nx - w.x, nz - w.z);
        w.x = nx; w.z = nz;
      } else {
        meta.angle += (Math.random() - 0.5) * dt * 1.3;
        const tx = meta.homeX + Math.cos(meta.angle) * (w.type === "crab" ? 4.5 : 8.5);
        const tz = meta.homeZ + Math.sin(meta.angle) * (w.type === "crab" ? 4.5 : 8.5);
        const dx = tx - w.x, dz = tz - w.z;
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

    const p = this.getLocalPlayer();
    if (p && Math.random() < dt * 0.3) {
      p.hunger = clamp(p.hunger - 0.2, 0, 100);
      p.thirst = clamp(p.thirst - 0.26, 0, 100);
      if (this._isNearStation(p, "campfire", 7) && p.health < 100 && p.hunger > 30) {
        p.health = clamp(p.health + 1, 0, 100);
      }
    }

    if (now - this.lastSaveAt > 15000) {
      this.lastSaveAt = now;
      this.save();
    }
  }

  save() {
    try {
      const p = this.getLocalPlayer();
      const structures = [];
      this.state.structures.forEach((s) => structures.push(s));
      const payload = {
        dayTime: this.state.dayTime,
        dayCount: this.state.dayCount,
        weather: this.state.weather,
        nextStructId: this.nextStructId,
        player: p
          ? {
              x: p.x,
              y: p.y,
              z: p.z,
              health: p.health,
              hunger: p.hunger,
              thirst: p.thirst,
              equipped: p.equipped || "axe",
            }
          : null,
        inventory: this.inventory,
        boat: { ...this.state.boat, driverId: "" },
        structures,
        missions: this.state.missions.map((m) => ({ id: m.id, progress: m.progress, completed: m.completed })),
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    } catch {
      // localStorage blocked or full
    }
  }

  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (!d || typeof d !== "object") return;
      if (Number.isFinite(d.dayTime)) this.state.dayTime = ((d.dayTime % 1) + 1) % 1;
      if (Number.isFinite(d.dayCount) && d.dayCount >= 1) this.state.dayCount = Math.floor(d.dayCount);
      if (d.weather) this.state.weather = d.weather;
      if (Number.isFinite(d.nextStructId) && d.nextStructId >= 1) this.nextStructId = Math.floor(d.nextStructId);
      if (d.inventory && typeof d.inventory === "object") {
        const cleanInv = {};
        for (const [k, v] of Object.entries(d.inventory)) {
          if (ITEMS[k] && Number.isFinite(Number(v)) && Number(v) > 0) {
            cleanInv[k] = clamp(Math.floor(Number(v)), 1, ITEMS[k].maxStack);
          }
        }
        this.inventory = cleanInv;
        this._syncInv();
      }
      if (d.player && typeof d.player === "object") {
        const p = this.getLocalPlayer();
        if (p) {
          if (Number.isFinite(d.player.x)) p.x = clamp(d.player.x, -WORLD_RADIUS + 6, WORLD_RADIUS - 6);
          if (Number.isFinite(d.player.z)) p.z = clamp(d.player.z, -WORLD_RADIUS + 6, WORLD_RADIUS - 6);
          const minY = Math.max(WATER_LEVEL - 0.2, getTerrainHeight(p.x, p.z));
          p.y = Number.isFinite(d.player.y) ? clamp(d.player.y, minY, minY + 4) : minY;
          if (Number.isFinite(d.player.health)) p.health = clamp(d.player.health, 1, 100);
          if (Number.isFinite(d.player.hunger)) p.hunger = clamp(d.player.hunger, 0, 100);
          if (Number.isFinite(d.player.thirst)) p.thirst = clamp(d.player.thirst, 0, 100);
          if (d.player.equipped && (d.player.equipped === "hand" || this.inventory[d.player.equipped])) {
            p.equipped = d.player.equipped;
          }
          p.status = "alive"; // boat.driverId is always cleared on save
          p.action = "idle";
        }
      }
      if (d.boat && typeof d.boat === "object") {
        this.state.boat.x = Number.isFinite(d.boat.x) ? clamp(d.boat.x, -WORLD_RADIUS + 6, WORLD_RADIUS - 6) : this.state.boat.x;
        this.state.boat.z = Number.isFinite(d.boat.z) ? clamp(d.boat.z, -WORLD_RADIUS + 6, WORLD_RADIUS - 6) : this.state.boat.z;
        this.state.boat.y = WATER_LEVEL;
        this.state.boat.rot = Number.isFinite(d.boat.rot) ? d.boat.rot : this.state.boat.rot;
        this.state.boat.repairProgress = clamp(Number(d.boat.repairProgress) || 0, 0, BOAT_MAX_REPAIR);
        this.state.boat.repaired = Boolean(d.boat.repaired);
        this.state.boat.driverId = "";
      }
      if (Array.isArray(d.structures)) {
        this.state.structures.clear();
        d.structures.forEach((s) => {
          if (s && s.id && s.type && Number.isFinite(s.x) && Number.isFinite(s.z)) {
            this.state.structures.set(s.id, s);
          }
        });
      }
      if (Array.isArray(d.missions)) {
        d.missions.forEach((sm) => {
          if (!sm || !sm.id) return;
          const m = this.state.missions.find((x) => x.id === sm.id);
          if (m) {
            m.progress = clamp(Number(sm.progress) || 0, 0, m.target);
            m.completed = Boolean(sm.completed);
          }
        });
      }
      this.onToast("ok", "Solo progress restored!");
    } catch {
      // ignore corrupted save
    }
  }
}
