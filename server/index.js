// ISLAND SURVIVOR — Authoritative Multiplayer Server (VEDANSHHH GAMES)
// Node.js + Express + Colyseus WebSocket Transport (free-tier compatible)
import http from "http";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import express from "express";
import cors from "cors";
import { Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { Encoder } from "@colyseus/schema";
import { IslandRoom } from "./rooms/IslandRoom.js";

Encoder.BUFFER_SIZE = 32 * 1024;
import { roomRegistry } from "./systems/RoomRegistry.js";
import { SnapshotStore } from "./systems/SnapshotStore.js";
import { DEVELOPER_NAME, GAME_TITLE, MAX_PLAYERS } from "../shared/constants.js";
import { normalizeRoomCode } from "../shared/sanitize.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createIslandServer(options = {}) {
  const port = Number(options.port ?? process.env.PORT ?? 2567);
  const snapshotDir = options.snapshotDir || undefined;
  const snapshotStore = new SnapshotStore(snapshotDir);
  globalThis.__islandSnapshotStore = snapshotStore;

  const app = express();
  app.use(cors({ origin: true, credentials: false, methods: ["GET", "POST", "OPTIONS"] }));
  app.use(express.json({ limit: "64kb" }));

  // Health & real server status endpoint (never fabricates fake player counts!)
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      game: GAME_TITLE,
      developer: DEVELOPER_NAME,
      connectedPlayers: roomRegistry.getTotalConnectedPlayers(),
      activeRooms: roomRegistry.byRoomId.size,
      publicRooms: roomRegistry.listPublic().length,
      persistedSessions: snapshotStore.listRoomCodes().length,
      maxPlayersPerRoom: MAX_PLAYERS,
      uptimeSec: Math.round(process.uptime()),
    });
  });

  // Public room directory (real connected rooms & counts only)
  app.get("/api/rooms", (_req, res) => {
    res.json({
      rooms: roomRegistry.listPublic(),
      connectedPlayers: roomRegistry.getTotalConnectedPlayers(),
    });
  });

  // Lookup room by 6-char room code (supports active rooms & restart-recoverable snapshots)
  app.get("/api/room-by-code/:code", (req, res) => {
    const code = normalizeRoomCode(req.params.code);
    if (!code) return res.status(400).json({ error: "Invalid room code" });
    const entry = roomRegistry.lookup(code);
    if (entry) {
      return res.json({ found: true, live: true, ...entry });
    }
    const snap = snapshotStore.getRoom(code);
    if (snap) {
      return res.json({
        found: true,
        live: false,
        recoverable: true,
        code,
        name: snap.roomName || "Island Camp",
        phase: snap.phase || "playing",
        players: 0,
        maxPlayers: snap.maxPlayers || MAX_PLAYERS,
        isPrivate: Boolean(snap.isPrivate),
      });
    }
    return res.status(404).json({ found: false, error: "Room code not found" });
  });

  // Serve built client static assets in production
  const clientDist = path.resolve(__dirname, "../client/dist");
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api/") || req.path.startsWith("/matchmake")) return next();
      res.sendFile(path.join(clientDist, "index.html"));
    });
  }

  const httpServer = http.createServer(app);
  const gameServer = new Server({
    transport: new WebSocketTransport({
      server: httpServer,
      pingInterval: 5000,
      pingMaxRetries: 4,
    }),
  });

  gameServer.define("island", IslandRoom).filterBy(["roomCode"]);

  return {
    app,
    httpServer,
    gameServer,
    snapshotStore,
    port,
    async listen() {
      await gameServer.listen(port);
      return httpServer.address();
    },
    async shutdown() {
      await gameServer.gracefullyShutdown(false);
    },
  };
}

// Run standalone when invoked directly
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const srv = createIslandServer();
  srv.listen().then((addr) => {
    const boundPort = typeof addr === "object" && addr ? addr.port : srv.port;
    console.log(`[${GAME_TITLE}] Server by ${DEVELOPER_NAME} listening on :${boundPort}`);
  });
}
