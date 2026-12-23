// Authoritative Colyseus Schema definitions (pure JavaScript via defineTypes)
import { Schema, MapSchema, ArraySchema, defineTypes } from "@colyseus/schema";

export class PlayerState extends Schema {
  constructor() {
    super();
    this.sessionId = "";
    this.playerKey = "";
    this.name = "Survivor";
    this.avatar = "scout";
    this.x = 0;
    this.y = 2;
    this.z = 0;
    this.rot = 0;
    this.vy = 0;
    this.health = 100;
    this.hunger = 100;
    this.thirst = 100;
    this.stamina = 100;
    this.status = "alive"; // alive | downed | dead | sailing
    this.action = "idle"; // idle | walk | run | jump | swim | chop | attack | sit | downed | sail
    this.equipped = "hand";
    this.isHost = false;
    this.isReady = false;
    this.connected = true;
    this.platform = "pc"; // pc | mobile
    this.lastSeq = 0;
    this.inventoryJson = "{}";
    this.downedAt = 0;
    this.reviveProgress = 0;
    this.ping = 0;
  }
}

defineTypes(PlayerState, {
  sessionId: "string",
  playerKey: "string",
  name: "string",
  avatar: "string",
  x: "float32",
  y: "float32",
  z: "float32",
  rot: "float32",
  vy: "float32",
  health: "uint8",
  hunger: "uint8",
  thirst: "uint8",
  stamina: "uint8",
  status: "string",
  action: "string",
  equipped: "string",
  isHost: "boolean",
  isReady: "boolean",
  connected: "boolean",
  platform: "string",
  lastSeq: "uint32",
  inventoryJson: "string",
  downedAt: "float64",
  reviveProgress: "uint8",
  ping: "uint16",
});

export class ResourceNode extends Schema {
  constructor() {
    super();
    this.id = "";
    this.type = "palm";
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.rot = 0;
    this.scale = 1;
    this.hp = 3;
    this.maxHp = 3;
    this.depleted = false;
    this.claimedBy = "";
  }
}

defineTypes(ResourceNode, {
  id: "string",
  type: "string",
  x: "float32",
  y: "float32",
  z: "float32",
  rot: "float32",
  scale: "float32",
  hp: "uint16",
  maxHp: "uint16",
  depleted: "boolean",
  claimedBy: "string",
});

export class StructureState extends Schema {
  constructor() {
    super();
    this.id = "";
    this.type = "wall";
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.rot = 0;
    this.hp = 100;
    this.maxHp = 100;
    this.ownerId = "";
    this.isOpen = false;
    this.lit = true;
    this.storageJson = "{}";
  }
}

defineTypes(StructureState, {
  id: "string",
  type: "string",
  x: "float32",
  y: "float32",
  z: "float32",
  rot: "float32",
  hp: "uint16",
  maxHp: "uint16",
  ownerId: "string",
  isOpen: "boolean",
  lit: "boolean",
  storageJson: "string",
});

export class WildlifeState extends Schema {
  constructor() {
    super();
    this.id = "";
    this.type = "crab";
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.rot = 0;
    this.hp = 30;
    this.maxHp = 30;
    this.alive = true;
  }
}

defineTypes(WildlifeState, {
  id: "string",
  type: "string",
  x: "float32",
  y: "float32",
  z: "float32",
  rot: "float32",
  hp: "uint16",
  maxHp: "uint16",
  alive: "boolean",
});

export class BoatState extends Schema {
  constructor() {
    super();
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.rot = 0;
    this.repairProgress = 25;
    this.repaired = false;
    this.boatType = "boat"; // "boat" | "ship"
    this.driverId = "";
  }
}

defineTypes(BoatState, {
  x: "float32",
  y: "float32",
  z: "float32",
  rot: "float32",
  repairProgress: "uint8",
  repaired: "boolean",
  boatType: "string",
  driverId: "string",
});

export class MissionState extends Schema {
  constructor() {
    super();
    this.id = "";
    this.title = "";
    this.desc = "";
    this.progress = 0;
    this.target = 1;
    this.completed = false;
  }
}

defineTypes(MissionState, {
  id: "string",
  title: "string",
  desc: "string",
  progress: "uint16",
  target: "uint16",
  completed: "boolean",
});

export class ChatEntry extends Schema {
  constructor() {
    super();
    this.id = "";
    this.senderId = "";
    this.senderName = "";
    this.channel = "all"; // all | team | system
    this.text = "";
    this.ts = 0;
  }
}

defineTypes(ChatEntry, {
  id: "string",
  senderId: "string",
  senderName: "string",
  channel: "string",
  text: "string",
  ts: "float64",
});

export class IslandState extends Schema {
  constructor() {
    super();
    this.roomCode = "";
    this.roomName = "Island Camp";
    this.isPrivate = true;
    this.maxPlayers = 8;
    this.phase = "lobby"; // lobby | playing
    this.hostId = "";
    this.dayTime = 0.28; // 0..1 (0.28 = bright golden morning!)
    this.dayCount = 1;
    this.weather = "clear"; // clear | breeze | rain | storm
    this.players = new MapSchema();
    this.nodes = new MapSchema();
    this.structures = new MapSchema();
    this.wildlife = new MapSchema();
    this.boat = new BoatState();
    this.missions = new ArraySchema();
    this.chat = new ArraySchema();
    this.serverTime = 0;
  }
}

defineTypes(IslandState, {
  roomCode: "string",
  roomName: "string",
  isPrivate: "boolean",
  maxPlayers: "uint8",
  phase: "string",
  hostId: "string",
  dayTime: "float32",
  dayCount: "uint16",
  weather: "string",
  players: { map: PlayerState },
  nodes: { map: ResourceNode },
  structures: { map: StructureState },
  wildlife: { map: WildlifeState },
  boat: BoatState,
  missions: [MissionState],
  chat: [ChatEntry],
  serverTime: "float64",
});
