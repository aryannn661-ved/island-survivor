// Shared constants, deterministic terrain math, recipes, and game rules
// Used by both the authoritative Colyseus server and the Babylon.js client.

export const GAME_TITLE = "ISLAND SURVIVOR";
export const DEVELOPER_NAME = "VEDANSHHH GAMES";
export const WORLD_RADIUS = 195;
export const WATER_LEVEL = 0;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const TARGET_PLAYERS = 4;

// Island geometry centers (extended tropical archipelago)
export const MAIN_ISLAND = { x: 0, z: 0, r: 72 };
export const SPIT_ISLAND = { x: 48, z: 38, r: 28 };
export const LIGHTHOUSE_ISLAND = { x: -78, z: -84, r: 24 };
export const CAVE_CENTER = { x: -24, z: 18 };
export const DOCK_POS = { x: 19.5, z: -19.5 };
export const SPRING_POS = { x: 4, z: 16 };
export const CAMP_CENTER = { x: 6, z: -8 };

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

  // Outer Lighthouse Island (photo-5 dramatic island in the distance!)
  const lx = x - LIGHTHOUSE_ISLAND.x;
  const lz = z - LIGHTHOUSE_ISLAND.z;
  const distLight = Math.sqrt(lx * lx + lz * lz);
  const lAng = Math.atan2(lz, lx);
  const lLobe = Math.sin(lAng * 3.0 + 0.8) * 2.2 + Math.cos(lAng * 2.0 - 0.5) * 1.4;
  const rLight = Math.max(0, 1 - distLight / (LIGHTHOUSE_ISLAND.r + lLobe));
  const hLight = Math.pow(rLight, 1.55) * 10.6 - 2.3;

  // Combine islands smoothly with seabed floor
  let h = Math.max(hMain, hSpit, hLight);
  h += detail * Math.max(0, Math.min(1, (h + 1) * 0.25));

  // Clamp deep seabed
  if (h < -5.2) h = -5.2;
  return h;
}

// Spawn points evenly spaced on the sunny south-east beach near camp (like photo-2!)
export function getSpawnPoint(index = 0) {
  const angle = -Math.PI * 0.35 + (index % 8) * 0.42;
  const radius = 3.2 + (index % 2) * 1.4;
  const x = CAMP_CENTER.x + Math.cos(angle) * radius;
  const z = CAMP_CENTER.z + Math.sin(angle) * radius;
  const y = Math.max(WATER_LEVEL + 0.3, getTerrainHeight(x, z));
  return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)), z: Number(z.toFixed(2)) };
}
