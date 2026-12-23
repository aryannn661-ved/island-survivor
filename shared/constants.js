// Shared constants, deterministic terrain math, recipes, and game rules
// Used by both the authoritative Colyseus server and the Babylon.js client.

export const GAME_TITLE = "ISLAND SURVIVOR";
export const DEVELOPER_NAME = "VEDANSHHH GAMES";
export const WORLD_RADIUS = 500; // Full 1 km × 1 km (1000m × 1000m) map
export const MAP_SIZE_METERS = 1000;
export const WATER_LEVEL = 0;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const TARGET_PLAYERS = 4;

// Island geometry centers across the 1 km × 1 km archipelago
export const MAIN_ISLAND = { x: 0, z: 0, r: 88 };
export const SPIT_ISLAND = { x: 64, z: 48, r: 34 };
export const LIGHTHOUSE_ISLAND = { x: -96, z: -102, r: 28 };
export const ATOLL_ISLAND = { x: 220, z: -260, r: 68 };
export const CORAL_PEAK_ISLAND = { x: -290, z: 180, r: 74 };
export const CAVE_CENTER = { x: -24, z: 18 };
export const DOCK_POS = { x: 19.5, z: -19.5 };
export const SPRING_POS = { x: 4, z: 16 };
export const CAMP_CENTER = { x: 6, z: -8 };

// Vessel types: original wooden boat can be converted/upgraded into the tall Explorer Ship!
export const BOAT_TYPES = {
  boat: { id: "boat", name: "Original Sailboat", speed: 14.0, heightOffset: 0.55 },
  ship: { id: "ship", name: "Explorer Ship", speed: 21.5, heightOffset: 1.05 },
};

// Movement & anti-cheat bounds
export const PHYSICS = {
  WALK_SPEED: 6.4,
  SPRINT_SPEED: 10.2,
  SWIM_SPEED: 4.6,
  BOAT_SPEED: 13.5,
  JUMP_VELOCITY: 8.6,
  GRAVITY: 22.0,
  SERVER_MAX_SPEED_MARGIN: 1.55, // network jitter tolerance
  SERVER_MAX_TELEPORT_DIST: 16.0,
  INTERACT_RANGE: 5.2,
  BUILD_RANGE: 12.0,
  REVIVE_RANGE: 4.8,
  ATTACK_RANGE: 4.6,
  RESPAWN_SECONDS: 4.0,
  DOWNED_BLEEDOUT_SECONDS: 60.0,
  REVIVE_DURATION_SECONDS: 2.2,
};

// Cycle & weather
export const DAY_CYCLE_SECONDS = 240; // 4 minutes full day-night cycle
export const WEATHER_TYPES = ["clear", "breeze", "rain", "storm"];

// Reconnect & session settings
export const RECONNECT_TIMEOUT_SECONDS = 45;
export const SNAPSHOT_INTERVAL_MS = 10000;

// Anti-spam limits
export const CHAT_MAX_LEN = 180;
export const CHAT_MIN_INTERVAL_MS = 750;
export const CHAT_BURST_MAX = 5;
export const CHAT_BURST_WINDOW_MS = 8000;
export const MAX_CHAT_HISTORY = 40;

// Avatar roster (multiple Boy & Girl tropical survival explorers)
export const AVATARS = [
  { id: "scout", name: "Reef Scout (Boy)", gender: "boy", skin: "#d9a982", tunic: "#2c6f78", accent: "#e8a54b", hair: "#2b211a", pants: "#4d4035" },
  { id: "warden", name: "Dune Warden (Boy)", gender: "boy", skin: "#c9966e", tunic: "#8c6239", accent: "#d4b26a", hair: "#1e1612", pants: "#3e3024" },
  { id: "smith", name: "Ember Smith (Boy)", gender: "boy", skin: "#b87c54", tunic: "#9e4b32", accent: "#f0b65e", hair: "#3d2316", pants: "#2f2c2a" },
  { id: "helm", name: "Storm Helm (Boy)", gender: "boy", skin: "#cfa17e", tunic: "#5a4b3c", accent: "#c94f3b", hair: "#5a3d28", pants: "#28323d" },
  { id: "ranger", name: "Cliff Ranger (Boy)", gender: "boy", skin: "#e0b794", tunic: "#355e47", accent: "#e3c57b", hair: "#241913", pants: "#3e3730" },
  { id: "tide", name: "Tide Watcher (Girl)", gender: "girl", skin: "#e0b794", tunic: "#365c87", accent: "#6bd4c8", hair: "#4a3222", pants: "#3b3a36" },
  { id: "coral", name: "Coral Medic (Girl)", gender: "girl", skin: "#e6c3a4", tunic: "#b85f4d", accent: "#f5e3c3", hair: "#2b1e16", pants: "#4e5359" },
  { id: "grove", name: "Grove Keeper (Girl)", gender: "girl", skin: "#b57e58", tunic: "#3e6b43", accent: "#d9c275", hair: "#191512", pants: "#473728" },
  { id: "mystic", name: "Sun Runner (Girl)", gender: "girl", skin: "#c88d65", tunic: "#b5853b", accent: "#39a09f", hair: "#1a1412", pants: "#3d332a" },
  { id: "lagoon", name: "Lagoon Star (Girl)", gender: "girl", skin: "#d9a982", tunic: "#7d4b7a", accent: "#f5c77e", hair: "#362018", pants: "#323540" },
];

// Resource / Item catalog
export const ITEMS = {
  wood: { id: "wood", name: "Timber", icon: "wood", category: "material", maxStack: 99 },
  stone: { id: "stone", name: "Sandstone", icon: "stone", category: "material", maxStack: 99 },
  iron: { id: "iron", name: "Iron Ore", icon: "iron", category: "material", maxStack: 99 },
  crystal: { id: "crystal", name: "Cave Crystal", icon: "crystal", category: "material", maxStack: 50 },
  rope: { id: "rope", name: "Rope", icon: "rope", category: "material", maxStack: 50 },
  coconut: { id: "coconut", name: "Coconut", icon: "coconut", category: "food", hunger: 16, thirst: 22, maxStack: 30 },
  berries: { id: "berries", name: "Island Berries", icon: "berries", category: "food", hunger: 14, thirst: 8, maxStack: 40 },
  raw_fish: { id: "raw_fish", name: "Raw Fish", icon: "fish", category: "food", hunger: 12, health: -2, maxStack: 20 },
  cooked_fish: { id: "cooked_fish", name: "Grilled Fish", icon: "cooked_fish", category: "food", hunger: 36, health: 12, maxStack: 20 },
  raw_meat: { id: "raw_meat", name: "Raw Meat", icon: "meat", category: "food", hunger: 14, health: -2, maxStack: 20 },
  cooked_meat: { id: "cooked_meat", name: "Roast Meat", icon: "cooked_meat", category: "food", hunger: 42, health: 18, maxStack: 20 },
  water: { id: "water", name: "Fresh Water", icon: "water", category: "drink", thirst: 40, maxStack: 20 },
  bandage: { id: "bandage", name: "Herbal Bandage", icon: "bandage", category: "medical", health: 38, maxStack: 15 },
  axe: { id: "axe", name: "Stone Axe", icon: "axe", category: "tool", harvestBonus: 2, maxStack: 1 },
  pickaxe: { id: "pickaxe", name: "Iron Pickaxe", icon: "pickaxe", category: "tool", harvestBonus: 2, maxStack: 1 },
  spear: { id: "spear", name: "Hunting Spear", icon: "spear", category: "weapon", damage: 28, maxStack: 1 },
  rod: { id: "rod", name: "Fishing Rod", icon: "rod", category: "tool", maxStack: 1 },
  torch: { id: "torch", name: "Fire Torch", icon: "torch", category: "tool", maxStack: 1 },
  repair_kit: { id: "repair_kit", name: "Sail Repair Kit", icon: "sail", category: "quest", maxStack: 10 },
};

// Crafting recipes
export const RECIPES = [
  { id: "rope", name: "Rope", output: { item: "rope", qty: 2 }, cost: { wood: 2, berries: 1 }, station: "hand" },
  { id: "axe", name: "Stone Axe", output: { item: "axe", qty: 1 }, cost: { wood: 3, stone: 2 }, station: "hand" },
  { id: "spear", name: "Hunting Spear", output: { item: "spear", qty: 1 }, cost: { wood: 3, stone: 2, rope: 1 }, station: "hand" },
  { id: "pickaxe", name: "Iron Pickaxe", output: { item: "pickaxe", qty: 1 }, cost: { wood: 3, stone: 3, rope: 1 }, station: "workbench" },
  { id: "rod", name: "Fishing Rod", output: { item: "rod", qty: 1 }, cost: { wood: 3, rope: 2 }, station: "hand" },
  { id: "torch", name: "Fire Torch", output: { item: "torch", qty: 1 }, cost: { wood: 2, rope: 1 }, station: "hand" },
  { id: "bandage", name: "Herbal Bandage", output: { item: "bandage", qty: 1 }, cost: { berries: 3, rope: 1 }, station: "hand" },
  { id: "cooked_fish", name: "Grilled Fish", output: { item: "cooked_fish", qty: 1 }, cost: { raw_fish: 1 }, station: "campfire" },
  { id: "cooked_meat", name: "Roast Meat", output: { item: "cooked_meat", qty: 1 }, cost: { raw_meat: 1 }, station: "campfire" },
  { id: "water", name: "Purified Water", output: { item: "water", qty: 1 }, cost: { coconut: 1 }, station: "campfire" },
  { id: "repair_kit", name: "Sail Repair Kit", output: { item: "repair_kit", qty: 1 }, cost: { wood: 4, rope: 3, iron: 2 }, station: "workbench" },
];

// Buildable structures (matching Photo 3 & Photo 4 sandstone fort + campfires + benches)
export const STRUCTURES = {
  campfire: { id: "campfire", name: "Campfire", cost: { wood: 4, stone: 3 }, maxHp: 120, height: 0.7 },
  floor: { id: "floor", name: "Timber Deck", cost: { wood: 3 }, maxHp: 150, height: 0.25 },
  wall: { id: "wall", name: "Sandstone Wall", cost: { stone: 4, wood: 1 }, maxHp: 260, height: 3.0 },
  doorway: { id: "doorway", name: "Fort Doorway", cost: { stone: 3, wood: 3 }, maxHp: 240, height: 3.0 },
  workbench: { id: "workbench", name: "Workbench", cost: { wood: 5, stone: 2 }, maxHp: 180, height: 1.1 },
  storage: { id: "storage", name: "Storage Box", cost: { wood: 4, rope: 1 }, maxHp: 180, height: 0.9 },
  torch_post: { id: "torch_post", name: "Camp Torch", cost: { wood: 2, stone: 1 }, maxHp: 80, height: 2.6 },
  roof: { id: "roof", name: "Timber Roof", cost: { wood: 4, stone: 1 }, maxHp: 160, height: 0.35 },
};

// Resource node definitions
export const NODE_TYPES = {
  palm: { id: "palm", name: "Palm Tree", yieldItem: "wood", yieldQty: 3, bonusItem: "coconut", bonusChance: 0.65, maxHp: 3, respawnSec: 55, preferredTool: "axe" },
  banana: { id: "banana", name: "Banana Plant", yieldItem: "berries", yieldQty: 3, bonusItem: "coconut", bonusChance: 0.35, maxHp: 2, respawnSec: 40, preferredTool: "hand" },
  rock: { id: "rock", name: "Sandstone Boulder", yieldItem: "stone", yieldQty: 3, bonusItem: "iron", bonusChance: 0.25, maxHp: 4, respawnSec: 65, preferredTool: "pickaxe" },
  iron_ore: { id: "iron_ore", name: "Iron Vein", yieldItem: "iron", yieldQty: 2, bonusItem: "crystal", bonusChance: 0.4, maxHp: 4, respawnSec: 80, preferredTool: "pickaxe" },
  crystal: { id: "crystal", name: "Cave Crystal", yieldItem: "crystal", yieldQty: 2, bonusItem: "iron", bonusChance: 0.35, maxHp: 3, respawnSec: 90, preferredTool: "pickaxe" },
  bush: { id: "bush", name: "Berry Bush", yieldItem: "berries", yieldQty: 2, bonusItem: "rope", bonusChance: 0.4, maxHp: 2, respawnSec: 35, preferredTool: "hand" },
  driftwood: { id: "driftwood", name: "Driftwood", yieldItem: "wood", yieldQty: 2, bonusItem: "rope", bonusChance: 0.55, maxHp: 2, respawnSec: 45, preferredTool: "hand" },
  spring: { id: "spring", name: "Fresh Spring", yieldItem: "water", yieldQty: 2, bonusItem: null, bonusChance: 0, maxHp: 999, respawnSec: 8, preferredTool: "hand", infinite: true },
  fish_spot: { id: "fish_spot", name: "Fishing Spot", yieldItem: "raw_fish", yieldQty: 1, bonusItem: "rope", bonusChance: 0.2, maxHp: 999, respawnSec: 10, preferredTool: "rod", infinite: true },
};

// Cooperative boat repair requirements
export const BOAT_REPAIR_STEPS = [
  { wood: 6, rope: 4, iron: 2 },
];
export const BOAT_MAX_REPAIR = 100;

// Shared team missions
export const MISSIONS = [
  { id: "gather_wood", title: "Gather Timber", desc: "Collect 12 Timber as a team", target: 12, type: "gather_wood", reward: { wood: 4, rope: 2 } },
  { id: "light_camp", title: "Warm the Camp", desc: "Build a Campfire on the island", target: 1, type: "build_campfire", reward: { cooked_fish: 2, water: 2 } },
  { id: "build_shelter", title: "Fortify Base", desc: "Build 3 shelter pieces (walls/doors/floors)", target: 3, type: "build_shelter", reward: { stone: 6, wood: 6 } },
  { id: "cook_food", title: "Island Feast", desc: "Cook 2 meals at a campfire", target: 2, type: "cook", reward: { bandage: 2, coconut: 3 } },
  { id: "mine_cave", title: "Cave Expedition", desc: "Collect 4 Iron Ore or Crystals from the cave", target: 4, type: "gather_ore", reward: { rope: 4, iron: 2 } },
  { id: "hunt_wild", title: "Tame the Wilds", desc: "Hunt 2 island wildlife creatures", target: 2, type: "hunt", reward: { cooked_meat: 2, bandage: 1 } },
  { id: "repair_boat", title: "Repair the Sailboat", desc: "Restore the dock sailboat to 100%", target: 100, type: "boat_repair", reward: { water: 4, cooked_meat: 4 } },
  { id: "lighthouse", title: "Reach Lighthouse Island", desc: "Sail or swim to the Lighthouse beacon", target: 1, type: "visit_lighthouse", reward: { crystal: 5, cooked_fish: 3 } },
];

// Deterministic pseudo-noise helpers for smooth natural island contours
function hash2(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothNoise(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x, z) {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 3; i++) {
    v += amp * smoothNoise(x * freq, z * freq);
    freq *= 2.04;
    amp *= 0.48;
  }
  return v;
}

// Deterministic terrain height function shared between server physics & client Babylon mesh
export function getTerrainHeight(x, z) {
  const n = fbm(x * 0.032 + 11.4, z * 0.032 - 5.2);
  const detail = (smoothNoise(x * 0.11, z * 0.11) - 0.5) * 0.55;

  // Main tropical island (slightly kidney/lagoon shaped like photo-1)
  const dx = x - MAIN_ISLAND.x;
  const dz = z - MAIN_ISLAND.z;
  const distMain = Math.sqrt(dx * dx + dz * dz);
  const angle = Math.atan2(dz, dx);
  const lobe = Math.sin(angle * 2.0 + 0.6) * 5.0 + Math.cos(angle * 3.0 - 0.4) * 3.5;
  // Carve a gorgeous turquoise cove bay on the NE side (near the dock!)
  const coveDx = x - 18;
  const coveDz = z + 26;
  const coveCarve = Math.exp(-(coveDx * coveDx + coveDz * coveDz) / 280) * 5.8;

  const rMain = Math.max(0, 1 - distMain / (MAIN_ISLAND.r + lobe));
  let hMain = Math.pow(rMain, 1.35) * (9.5 + n * 4.5) - 2.6 - coveCarve;

  // Flatter beach apron & central grassy terrace for easy base-building
  if (distMain < 18 && distMain > 6) {
    hMain = Math.max(hMain, 2.2 + detail * 0.6);
  }
  // Gentle camp clearing around CAMP_CENTER
  const cDx = x - CAMP_CENTER.x;
  const cDz = z - CAMP_CENTER.z;
  const campBlend = Math.exp(-(cDx * cDx + cDz * cDz) / 145);
  hMain = hMain * (1 - campBlend * 0.72) + 2.05 * (campBlend * 0.72);

  // NW rocky cave ridge
  const rvDx = x - CAVE_CENTER.x;
  const rvDz = z - CAVE_CENTER.z;
  const ridge = Math.exp(-(rvDx * rvDx + rvDz * rvDz) / 260) * 5.6;
  hMain += ridge;

  // SE sandy spit island (photo-1 foreground spit!)
  const sx = x - SPIT_ISLAND.x;
  const sz = z - SPIT_ISLAND.z;
  const distSpit = Math.sqrt(sx * sx + sz * sz);
  const rSpit = Math.max(0, 1 - distSpit / (SPIT_ISLAND.r + Math.sin(x * 0.08) * 3));
  const hSpit = Math.pow(rSpit, 1.3) * 5.2 - 2.2;

  // Outer Lighthouse Island
  const lx = x - LIGHTHOUSE_ISLAND.x;
  const lz = z - LIGHTHOUSE_ISLAND.z;
  const distLight = Math.sqrt(lx * lx + lz * lz);
  const lAng = Math.atan2(lz, lx);
  const lLobe = Math.sin(lAng * 3.0 + 0.8) * 2.2 + Math.cos(lAng * 2.0 - 0.5) * 1.4;
  const rLight = Math.max(0, 1 - distLight / (LIGHTHOUSE_ISLAND.r + lLobe));
  const hLight = Math.pow(rLight, 1.55) * 10.6 - 2.3;

  // Far NE Emerald Atoll Island (1 km map exploration destination!)
  const ax = x - ATOLL_ISLAND.x;
  const az = z - ATOLL_ISLAND.z;
  const distAtoll = Math.sqrt(ax * ax + az * az);
  const aAng = Math.atan2(az, ax);
  const aLobe = Math.sin(aAng * 2.0 + 1.1) * 7.5 + Math.cos(aAng * 3.0) * 4.0;
  const rAtoll = Math.max(0, 1 - distAtoll / (ATOLL_ISLAND.r + aLobe));
  const hAtoll = Math.pow(rAtoll, 1.35) * (10.5 + n * 4.2) - 2.4;

  // Far SW Coral Peak Island (1 km map exploration destination!)
  const px = x - CORAL_PEAK_ISLAND.x;
  const pz = z - CORAL_PEAK_ISLAND.z;
  const distPeak = Math.sqrt(px * px + pz * pz);
  const pAng = Math.atan2(pz, px);
  const pLobe = Math.sin(pAng * 3.0 - 0.6) * 8.0 + Math.cos(pAng * 2.0 + 0.4) * 5.0;
  const rPeak = Math.max(0, 1 - distPeak / (CORAL_PEAK_ISLAND.r + pLobe));
  const hPeak = Math.pow(rPeak, 1.3) * (14.5 + n * 5.5) - 2.6;

  // Combine islands smoothly with seabed floor
  let h = Math.max(hMain, hSpit, hLight, hAtoll, hPeak);
  h += detail * Math.max(0, Math.min(1, (h + 1) * 0.25));

  // Clamp deep seabed
  if (h < -5.2) h = -5.2;
  return h;
}

// Solid static colliders (sea-stack cliffs, coastal rocks, cave arch pillars, lighthouse tower)
// Shared identically between client prediction and server physics so players NEVER walk inside rocks!
export const STATIC_COLLIDERS = [
  // Sea-stack cliffs
  { x: 46, z: 16, r: 4.1 },
  { x: -34, z: 12, r: 5.5 },
  { x: -16, z: 32, r: 6.4 },
  { x: -40, z: 24, r: 5.2 },
  { x: 38, z: -26, r: 2.8 },
  { x: 18, z: 42, r: 3.6 },
  // Cave arch rock pillars (keeps cavern entrance open while blocking rock interiors)
  { x: CAVE_CENTER.x - 4.8, z: CAVE_CENTER.z, r: 2.8 },
  { x: CAVE_CENTER.x + 4.8, z: CAVE_CENTER.z, r: 2.8 },
  { x: CAVE_CENTER.x - 2.2, z: CAVE_CENTER.z + 5.2, r: 2.5 },
  { x: CAVE_CENTER.x + 2.2, z: CAVE_CENTER.z + 5.2, r: 2.5 },
  // Lighthouse tower solid base
  { x: LIGHTHOUSE_ISLAND.x, z: LIGHTHOUSE_ISLAND.z, r: 3.2 },
  // Large coastal boulders
  { x: 26, z: -42, r: 1.8 },
  { x: 18, z: -50, r: 1.9 },
  { x: -42, z: 32, r: 2.0 },
  { x: -50, z: 20, r: 1.8 },
  { x: 58, z: 12, r: 1.9 },
  { x: 48, z: -18, r: 1.7 },
  { x: 34, z: 48, r: 1.8 },
  { x: -16, z: -48, r: 1.9 },
  { x: -48, z: -42, r: 1.8 },
  { x: 62, z: 38, r: 1.9 },
  { x: 2, z: -52, r: 1.8 },
  { x: 42, z: -32, r: 1.7 },
  { x: -28, z: -28, r: 1.9 },
  { x: 22, z: 38, r: 1.8 },
  { x: -12, z: 46, r: 1.9 },
  { x: 52, z: 24, r: 1.8 },
  { x: 38, z: -22, r: 1.7 },
  { x: -34, z: 44, r: 1.9 },
];

// Push entity smoothly out of rocks, boulders, iron veins, crystals, and cliff stacks
export function resolveEntityCollisions(x, z, entityRadius = 0.55, state = null, isBoat = false) {
  let outX = x;
  let outZ = z;
  let hit = false;

  // 1. Static rock/cliff/cave/lighthouse colliders
  for (let i = 0; i < STATIC_COLLIDERS.length; i++) {
    const c = STATIC_COLLIDERS[i];
    const minD = c.r + entityRadius;
    const dx = outX - c.x;
    const dz = outZ - c.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < minD * minD) {
      hit = true;
      const d = Math.sqrt(d2);
      if (d > 0.0001) {
        outX = c.x + (dx / d) * minD;
        outZ = c.z + (dz / d) * minD;
      } else {
        outX = c.x + minD;
      }
    }
  }

  // 2. Dynamic solid resource nodes (rocks, iron veins, crystals, palm trunks)
  if (!isBoat && state?.nodes) {
    state.nodes.forEach((n) => {
      if (n.depleted) return;
      let nodeR = 0;
      if (n.type === "rock") nodeR = 1.25 * (n.scale || 1);
      else if (n.type === "iron_ore") nodeR = 1.05 * (n.scale || 1);
      else if (n.type === "crystal") nodeR = 0.85 * (n.scale || 1);
      else if (n.type === "palm") nodeR = 0.42 * (n.scale || 1);
      if (nodeR <= 0) return;
      const minD = nodeR + entityRadius;
      const dx = outX - n.x;
      const dz = outZ - n.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD * minD) {
        hit = true;
        const d = Math.sqrt(d2);
        if (d > 0.0001) {
          outX = n.x + (dx / d) * minD;
          outZ = n.z + (dz / d) * minD;
        } else {
          outX = n.x + minD;
        }
      }
    });
  }

  return {
    x: Math.max(-WORLD_RADIUS + 6, Math.min(WORLD_RADIUS - 6, outX)),
    z: Math.max(-WORLD_RADIUS + 6, Math.min(WORLD_RADIUS - 6, outZ)),
    hit,
  };
}

// Find the closest deep navigable water spot so boats/ships NEVER get stuck on shore or dock!
export function findNearestNavigableWater(x, z, minDepth = 0.45) {
  if (getTerrainHeight(x, z) < WATER_LEVEL - minDepth) return { x, z };
  for (let r = 2; r <= 32; r += 2) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const tx = x + Math.cos(a) * r;
      const tz = z + Math.sin(a) * r;
      if (getTerrainHeight(tx, tz) < WATER_LEVEL - minDepth) {
        return { x: Number(tx.toFixed(2)), z: Number(tz.toFixed(2)) };
      }
    }
  }
  return { x: DOCK_POS.x + 8, z: DOCK_POS.z - 12 };
}

// Spawn points evenly spaced on the sunny south-east beach near camp
export function getSpawnPoint(index = 0) {
  const angle = -Math.PI * 0.35 + (index % 8) * 0.42;
  const radius = 3.2 + (index % 2) * 1.4;
  const x = CAMP_CENTER.x + Math.cos(angle) * radius;
  const z = CAMP_CENTER.z + Math.sin(angle) * radius;
  const y = Math.max(WATER_LEVEL + 0.3, getTerrainHeight(x, z));
  return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)), z: Number(z.toFixed(2)) };
}
