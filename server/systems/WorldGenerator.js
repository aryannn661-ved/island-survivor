// Deterministic island resource, cave, wildlife, and initial camp generator
import {
  getTerrainHeight,
  MAIN_ISLAND,
  SPIT_ISLAND,
  LIGHTHOUSE_ISLAND,
  ATOLL_ISLAND,
  CORAL_PEAK_ISLAND,
  CAVE_CENTER,
  DOCK_POS,
  SPRING_POS,
  CAMP_CENTER,
  NODE_TYPES,
  WATER_LEVEL,
  findNearestNavigableWater,
} from "../../shared/constants.js";

function seededRng(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function tooClose(list, x, z, minDist) {
  const m2 = minDist * minDist;
  for (const item of list) {
    const dx = item.x - x;
    const dz = item.z - z;
    if (dx * dx + dz * dz < m2) return true;
  }
  return false;
}

export function generateWorldData(seed = 202612) {
  const rand = seededRng(seed);
  const nodes = [];
  let nextId = 1;

  const pushNode = (type, x, z, scale = 1, rot = 0) => {
    const spec = NODE_TYPES[type];
    const y = type === "fish_spot" ? WATER_LEVEL : getTerrainHeight(x, z);
    nodes.push({
      id: `n_${nextId++}`,
      type,
      x: Number(x.toFixed(2)),
      y: Number(y.toFixed(2)),
      z: Number(z.toFixed(2)),
      rot: Number(rot.toFixed(2)),
      scale: Number(scale.toFixed(2)),
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      depleted: false,
      respawnAt: 0,
      claimedBy: "",
      claimExpiresAt: 0,
    });
  };

  // Fresh water spring near center-north of camp
  pushNode("spring", SPRING_POS.x, SPRING_POS.z, 1.0, 0);

  // Fishing spots around the dock cove and shoreline (matching Photo 5)
  const fishSpots = [
    { x: DOCK_POS.x + 8, z: DOCK_POS.z - 4 },
    { x: DOCK_POS.x - 10, z: DOCK_POS.z - 8 },
    { x: DOCK_POS.x + 2, z: DOCK_POS.z - 14 },
    { x: 42, z: 4 },
    { x: -38, z: -28 },
  ];
  for (const fs of fishSpots) {
    pushNode("fish_spot", fs.x, fs.z, 1.0, rand() * Math.PI * 2);
  }

  // Cave iron ore & glowing crystal veins inside/around NW cave ridge
  const caveOffsets = [
    { x: -2.5, z: -1.5, t: "iron_ore" },
    { x: 2.8, z: -1.2, t: "crystal" },
    { x: -0.5, z: 3.0, t: "iron_ore" },
    { x: 3.4, z: 2.5, t: "crystal" },
    { x: -3.6, z: 2.2, t: "iron_ore" },
    { x: -7.2, z: -4.0, t: "rock" },
    { x: 6.2, z: -5.2, t: "iron_ore" },
  ];
  for (const o of caveOffsets) {
    pushNode(o.t, CAVE_CENTER.x + o.x, CAVE_CENTER.z + o.z, 0.95 + rand() * 0.35, rand() * Math.PI * 2);
  }

  // Helper to place scattered nodes on valid land
  const scatter = (type, count, minH, maxH, minDist, center, maxR, avoidCamp = 9) => {
    let placed = 0;
    let tries = 0;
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
      if (Math.hypot(x - SPRING_POS.x, z - SPRING_POS.z) < 4.5) continue;
      if (tooClose(nodes, x, z, minDist)) continue;
      pushNode(type, x, z, 0.85 + rand() * 0.45, rand() * Math.PI * 2);
      placed++;
    }
  };

  // Lush palm groves (Photo 1 & 2)
  scatter("palm", 46, 0.9, 9.5, 5.2, MAIN_ISLAND, MAIN_ISLAND.r - 4, 8.5);
  scatter("palm", 12, 0.7, 5.0, 4.5, SPIT_ISLAND, SPIT_ISLAND.r - 3, 4);
  scatter("palm", 6, 1.0, 8.0, 5.0, LIGHTHOUSE_ISLAND, LIGHTHOUSE_ISLAND.r - 4, 4);

  // Banana plants near jungle edge (Photo 2 lush broad leaves)
  scatter("banana", 22, 1.5, 8.0, 4.2, MAIN_ISLAND, MAIN_ISLAND.r - 8, 9.0);

  // Sandstone boulders (Photo 1 & 4)
  scatter("rock", 24, 0.6, 10.5, 5.6, MAIN_ISLAND, MAIN_ISLAND.r - 3, 9.5);
  scatter("rock", 6, 0.4, 4.0, 5.0, SPIT_ISLAND, SPIT_ISLAND.r - 2, 4);

  // Berry bushes for food/rope
  scatter("bush", 20, 1.4, 8.5, 4.2, MAIN_ISLAND, MAIN_ISLAND.r - 10, 8.0);

  // Driftwood along the golden beaches
  scatter("driftwood", 18, 0.15, 1.9, 5.0, MAIN_ISLAND, MAIN_ISLAND.r, 8.0);
  scatter("driftwood", 6, 0.15, 1.6, 4.5, SPIT_ISLAND, SPIT_ISLAND.r, 3);

  // Wildlife (crabs on beach, boars in jungle, circling shark near sailboat!)
  const wildlife = [
    { id: "w_shark_1", type: "shark", x: DOCK_POS.x + 14, y: -0.25, z: DOCK_POS.z - 16, homeX: DOCK_POS.x + 4, homeZ: DOCK_POS.z - 22, hp: 90, maxHp: 90, rot: 0, speed: 5.2, alive: true, respawnAt: 0 },
    { id: "w_shark_2", type: "shark", x: -30, y: -0.25, z: -48, homeX: -32, homeZ: -44, hp: 90, maxHp: 90, rot: 1.5, speed: 4.8, alive: true, respawnAt: 0 },
  ];

  // Add beach crabs
  let crabCount = 0;
  for (let i = 0; i < 60 && crabCount < 7; i++) {
    const a = rand() * Math.PI * 2;
    const r = 34 + rand() * 18;
    const x = MAIN_ISLAND.x + Math.cos(a) * r;
    const z = MAIN_ISLAND.z + Math.sin(a) * r;
    const y = getTerrainHeight(x, z);
    if (y >= 0.25 && y <= 1.9) {
      wildlife.push({
        id: `w_crab_${crabCount + 1}`,
        type: "crab",
        x: Number(x.toFixed(2)),
        y: Number(y.toFixed(2)),
        z: Number(z.toFixed(2)),
        homeX: Number(x.toFixed(2)),
        homeZ: Number(z.toFixed(2)),
        hp: 30,
        maxHp: 30,
        rot: rand() * Math.PI * 2,
        speed: 2.3,
        alive: true,
        respawnAt: 0,
      });
      crabCount++;
    }
  }

  // Add jungle boars
  let boarCount = 0;
  for (let i = 0; i < 60 && boarCount < 5; i++) {
    const a = rand() * Math.PI * 2;
    const r = 14 + rand() * 32;
    const x = MAIN_ISLAND.x + Math.cos(a) * r;
    const z = MAIN_ISLAND.z + Math.sin(a) * r;
    const y = getTerrainHeight(x, z);
    if (y >= 2.2 && y <= 7.5 && Math.hypot(x - CAMP_CENTER.x, z - CAMP_CENTER.z) > 14) {
      wildlife.push({
        id: `w_boar_${boarCount + 1}`,
        type: "boar",
        x: Number(x.toFixed(2)),
        y: Number(y.toFixed(2)),
        z: Number(z.toFixed(2)),
        homeX: Number(x.toFixed(2)),
        homeZ: Number(z.toFixed(2)),
        hp: 60,
        maxHp: 60,
        rot: rand() * Math.PI * 2,
        speed: 3.6,
        alive: true,
        respawnAt: 0,
      });
      boarCount++;
    }
  }

  // Helper to spawn friendly/island animals cleanly on land
  const addLandAnimal = (type, count, minR, maxR, minH, maxH, hp, speed, avoidCamp = 6) => {
    let added = 0;
    for (let i = 0; i < 90 && added < count; i++) {
      const a = rand() * Math.PI * 2;
      const r = minR + rand() * (maxR - minR);
      const x = MAIN_ISLAND.x + Math.cos(a) * r;
      const z = MAIN_ISLAND.z + Math.sin(a) * r;
      const y = getTerrainHeight(x, z);
      if (y < minH || y > maxH) continue;
      if (Math.hypot(x - CAMP_CENTER.x, z - CAMP_CENTER.z) < avoidCamp) continue;
      wildlife.push({
        id: `w_${type}_${added + 1}`,
        type,
        x: Number(x.toFixed(2)),
        y: Number(y.toFixed(2)),
        z: Number(z.toFixed(2)),
        homeX: Number(x.toFixed(2)),
        homeZ: Number(z.toFixed(2)),
        hp,
        maxHp: hp,
        rot: rand() * Math.PI * 2,
        speed,
        alive: true,
        respawnAt: 0,
      });
      added++;
    }
  };

  // Rabbits in grassy clearings & meadows
  addLandAnimal("rabbit", 6, 8, 36, 1.4, 6.8, 20, 3.8, 6);
  // Monkeys in palm groves & jungle hills
  addLandAnimal("monkey", 5, 16, 46, 2.0, 8.8, 40, 4.0, 11);
  // Fluffy sheep on sunny grassy terraces
  addLandAnimal("sheep", 5, 10, 40, 1.8, 7.2, 45, 2.2, 8);
  // Pigs near camp outskirts & jungle edge
  addLandAnimal("pig", 5, 11, 38, 1.6, 6.8, 45, 2.6, 9);

  // Friendly island dogs near camp & beach!
  const dogSpots = [
    { x: CAMP_CENTER.x + 5.2, z: CAMP_CENTER.z - 2.4 },
    { x: CAMP_CENTER.x - 4.8, z: CAMP_CENTER.z - 3.6 },
  ];
  dogSpots.forEach((ds, idx) => {
    wildlife.push({
      id: `w_dog_${idx + 1}`,
      type: "dog",
      x: Number(ds.x.toFixed(2)),
      y: Number(Math.max(WATER_LEVEL + 0.15, getTerrainHeight(ds.x, ds.z)).toFixed(2)),
      z: Number(ds.z.toFixed(2)),
      homeX: Number(ds.x.toFixed(2)),
      homeZ: Number(ds.z.toFixed(2)),
      hp: 80,
      maxHp: 80,
      rot: rand() * Math.PI * 2,
      speed: 3.4,
      alive: true,
      respawnAt: 0,
    });
  });

  // Starter landmark props around the camp clearing (so Photo 3 & 4 vibe exists from frame 1!)
  const starterStructures = [
    {
      id: "st_starter_fire",
      type: "campfire",
      x: CAMP_CENTER.x,
      y: getTerrainHeight(CAMP_CENTER.x, CAMP_CENTER.z),
      z: CAMP_CENTER.z,
      rot: 0,
      hp: 120,
      maxHp: 120,
      ownerId: "island",
      isOpen: true,
      lit: true,
      storageJson: "{}",
    },
    {
      id: "st_starter_box",
      type: "storage",
      x: CAMP_CENTER.x - 3.0,
      y: getTerrainHeight(CAMP_CENTER.x - 3.0, CAMP_CENTER.z + 1.2),
      z: CAMP_CENTER.z + 1.2,
      rot: 0.45,
      hp: 180,
      maxHp: 180,
      ownerId: "island",
      isOpen: false,
      lit: false,
      storageJson: JSON.stringify({ wood: 4, stone: 2, coconut: 3, water: 2, rope: 2 }),
    },
    {
      id: "st_starter_bench",
      type: "workbench",
      x: CAMP_CENTER.x + 3.2,
      y: getTerrainHeight(CAMP_CENTER.x + 3.2, CAMP_CENTER.z + 1.0),
      z: CAMP_CENTER.z + 1.0,
      rot: -0.5,
      hp: 180,
      maxHp: 180,
      ownerId: "island",
      isOpen: false,
      lit: false,
      storageJson: "{}",
    },
  ];

  // Spawn palms & rocks on the two outer 1 km exploration islands!
  scatter("palm", 14, 0.9, 9.5, 6.0, ATOLL_ISLAND, ATOLL_ISLAND.r - 5, 6);
  scatter("rock", 8, 0.6, 10.5, 6.5, ATOLL_ISLAND, ATOLL_ISLAND.r - 4, 6);
  scatter("palm", 16, 0.9, 11.5, 6.0, CORAL_PEAK_ISLAND, CORAL_PEAK_ISLAND.r - 5, 6);
  scatter("rock", 10, 0.6, 12.5, 6.5, CORAL_PEAK_ISLAND, CORAL_PEAK_ISLAND.r - 4, 6);

  // Dock sailboat spawned in guaranteed deep navigable water (prevents shoreline stuck glitch!)
  const boatPos = findNearestNavigableWater(DOCK_POS.x + 5.5, DOCK_POS.z - 9.0, 0.65);
  const boat = {
    x: boatPos.x,
    y: WATER_LEVEL,
    z: boatPos.z,
    rot: -0.65,
    repairProgress: 25, // partially damaged, team repairs to 100% to sail!
    repaired: false,
    boatType: "boat", // can convert between "boat" and "ship"!
    driverId: "",
  };

  return { nodes, wildlife, starterStructures, boat };
}
