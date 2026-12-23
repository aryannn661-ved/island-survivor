// Real multi-client integration test suite for ISLAND SURVIVOR (VEDANSHHH GAMES)
// Uses actual Colyseus WebSocket server + real colyseus.js clients (no bots or mocks).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import os from "os";
import path from "path";
import { createRequire } from "module";
import { createIslandServer } from "../server/index.js";

const require = createRequire(import.meta.url);
const { Client } = require("../client/node_modules/colyseus.js");

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(predicate, timeoutMs = 4000, stepMs = 40) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (predicate()) return true;
    await wait(stepMs);
  }
  return false;
}

async function startTempServer(snapshotDir) {
  const srv = createIslandServer({ port: 0, snapshotDir });
  const addr = await srv.listen();
  const port = typeof addr === "object" && addr ? addr.port : srv.port;
  return {
    srv,
    port,
    httpUrl: `http://127.0.0.1:${port}`,
    wsUrl: `ws://127.0.0.1:${port}`,
  };
}

function attachQuietListeners(room) {
  for (const type of ["welcome", "toast", "game_started", "reconcile", "build_ok", "harvest_ok", "harvest_hit", "craft_ok", "mission_complete", "pong"]) {
    room.onMessage(type, () => {});
  }
  return room;
}

test("ISLAND SURVIVOR — Full Authoritative Multiplayer Test Suite (10 scenarios)", async (t) => {
  const snapDir = fs.mkdtempSync(path.join(os.tmpdir(), "island-snap-"));
  let server = await startTempServer(snapDir);

  const clientA = new Client(server.wsUrl);
  const clientB = new Client(server.wsUrl);
  const clientC = new Client(server.wsUrl);
  const clientD = new Client(server.wsUrl);

  let roomCode = "";
  let rA, rB, rC, rD;

  try {
    await t.test("1. Two players join one room & real player count is reported", async () => {
      roomCode = "TST4AB";
      rA = attachQuietListeners(await clientA.create("island", {
        roomCode,
        roomName: "Explorer's Cove",
        isPrivate: true,
        maxPlayers: 4,
        name: "Vedansh",
        avatar: "scout",
        platform: "pc",
        playerKey: "key_vedansh",
      }));
      await wait(120);

      const lookup = await fetch(`${server.httpUrl}/api/room-by-code/${roomCode}`).then((r) => r.json());
      assert.equal(lookup.found, true);
      assert.equal(lookup.live, true);
      assert.equal(lookup.players, 1);
      assert.equal(lookup.maxPlayers, 4);

      rB = attachQuietListeners(await clientB.joinOrCreate("island", {
        roomCode,
        name: "Aarav",
        avatar: "warden",
        platform: "mobile",
        playerKey: "key_aarav",
      }));
      await waitFor(() => rA.state.players.size === 2 && rB.state.players.size === 2);
      assert.equal(rA.state.players.size, 2);
      assert.equal(rA.state.players.get(rA.sessionId).isHost, true);
      assert.equal(rA.state.players.get(rB.sessionId).isHost, false);
    });

    await t.test("2 & 8. Four players (Android/PC mix) explore together after host starts", async () => {
      rC = attachQuietListeners(await clientC.joinOrCreate("island", {
        roomCode,
        name: "Maya",
        avatar: "coral",
        platform: "mobile",
        playerKey: "key_maya",
      }));
      rD = attachQuietListeners(await clientD.joinOrCreate("island", {
        roomCode,
        name: "Rohan",
        avatar: "helm",
        platform: "pc",
        playerKey: "key_rohan",
      }));
      await waitFor(() => rA.state.players.size === 4);

      // Non-host cannot start the game!
      rB.send("start_game");
      await wait(150);
      assert.equal(rA.state.phase, "lobby");

      // Host starts game
      rA.send("start_game");
      assert.equal(await waitFor(() => rA.state.phase === "playing" && rD.state.phase === "playing"), true);

      const meA = rA.state.players.get(rA.sessionId);
      const targetX = meA.x + 2.5;
      rA.send("move", { x: targetX, y: meA.y, z: meA.z, rot: 1.2, action: "run", seq: 1 });
      assert.equal(await waitFor(() => Math.abs(rB.state.players.get(rA.sessionId).x - targetX) < 0.2), true);

      // Cross-platform metadata preserved
      assert.equal(rA.state.players.get(rB.sessionId).platform, "mobile");
      assert.equal(rA.state.players.get(rD.sessionId).platform, "pc");
    });

    await t.test("3. Two players collecting the same resource simultaneously (lock protection)", async () => {
      // Find the closest active driftwood, bush, or palm node to player A
      const pA = rA.state.players.get(rA.sessionId);
      const pB = rB.state.players.get(rB.sessionId);
      let node = null;
      let bestDist = Infinity;
      rA.state.nodes.forEach((n) => {
        if (!n.depleted && (n.type === "driftwood" || n.type === "bush" || n.type === "palm")) {
          const d = Math.hypot(n.x - pA.x, n.z - pA.z);
          if (d < bestDist) {
            bestDist = d;
            node = n;
          }
        }
      });
      assert.ok(node, "Expected an active resource node");

      // Move both within range via normal steps (avoid anti-cheat clamp)
      const moveClose = async (room, p, tx, tz) => {
        for (let i = 1; i <= 8; i++) {
          room.send("move", {
            x: p.x + ((tx - p.x) * i) / 8,
            y: 3.0,
            z: p.z + ((tz - p.z) * i) / 8,
            rot: 0,
            action: "run",
            seq: 10 + i,
          });
          await wait(120);
        }
      };
      await Promise.all([
        moveClose(rA, { x: pA.x, z: pA.z }, node.x, node.z + 1.0),
        moveClose(rB, { x: pB.x, z: pB.z }, node.x, node.z - 1.0),
      ]);

      let bWarned = false;
      rB.onMessage("toast", (m) => {
        if (m.text && m.text.includes("Another survivor")) bWarned = true;
      });
      let aOk = false;
      rA.onMessage("harvest_ok", () => { aOk = true; });
      rA.onMessage("harvest_hit", () => { aOk = true; });

      // Simultaneous harvest requests!
      rA.send("harvest", { nodeId: node.id });
      rB.send("harvest", { nodeId: node.id });
      await wait(250);

      assert.equal(aOk, true, "First harvester should succeed");
      assert.equal(bWarned, true, "Second simultaneous harvester should be blocked by exclusive lock");
    });

    await t.test("4. Players building together syncs structures to everyone & enforces cost", async () => {
      const meA = rA.state.players.get(rA.sessionId);
      const before = rA.state.structures.size;
      // Verify server blocks unaffordable wall (starter has 2 stone, wall costs 4)
      let rejected = false;
      rA.onMessage("toast", (m) => {
        if (m.text && m.text.includes("Need more materials")) rejected = true;
      });
      rA.send("build", { type: "wall", x: meA.x + 2, z: meA.z + 1, rot: 0 });
      await wait(160);
      assert.equal(rejected, true, "Server must block building without enough materials");
      assert.equal(rA.state.structures.size, before);

      // Build affordable Timber Deck (costs 3 wood, starter has 3 wood)
      rA.send("build", { type: "floor", x: meA.x + 2, z: meA.z + 1, rot: 0 });
      assert.equal(await waitFor(() => rD.state.structures.size === before + 1), true);

      // Boat <-> Ship conversion: server rejects if player is too far
      assert.equal(rA.state.boat.boatType, "boat");
      let farWarn = false;
      rA.onMessage("toast", (m) => {
        if (m.text && m.text.includes("near the boat")) farWarn = true;
      });
      rA.send("convert_boat");
      await wait(160);
      assert.equal(farWarn, true, "Server must reject convert_boat when player is far from vessel");

      // Walk rA within range of the boat using valid steps
      const bx = rA.state.boat.x;
      const bz = rA.state.boat.z;
      const startX = rA.state.players.get(rA.sessionId).x;
      const startZ = rA.state.players.get(rA.sessionId).z;
      const totalD = Math.hypot(bx - startX, bz - startZ);
      const steps = Math.max(1, Math.ceil(totalD / 2.2));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        rA.send("move", {
          x: startX + (bx - startX) * t * 0.92,
          y: 2.0,
          z: startZ + (bz - startZ) * t * 0.92,
          rot: 0,
          action: "run",
          seq: 50 + i,
        });
        await wait(180);
      }
      rA.send("convert_boat");
      assert.equal(await waitFor(() => rD.state.boat.boatType === "ship"), true);
      rA.send("convert_boat");
      assert.equal(await waitFor(() => rB.state.boat.boatType === "boat"), true);
    });

    await t.test("9. Anti-cheat speed hack clamping, chat anti-spam, & share maxStack protection", async () => {
      let reconciled = false;
      rC.onMessage("reconcile", () => { reconciled = true; });
      rC.send("move", { x: 115, y: 5, z: -115, rot: 0, action: "run", seq: 99 });
      assert.equal(await waitFor(() => reconciled), true, "Server must reject impossible teleport");

      // Sharing a maxStack=1 tool (axe) when recipient already has 1 axe must NOT destroy sender's axe
      const cInvBefore = JSON.parse(rC.state.players.get(rC.sessionId).inventoryJson);
      let fullWarn = false;
      rC.onMessage("toast", (m) => {
        if (m.text && m.text.includes("cannot hold more")) fullWarn = true;
      });
      rC.send("share_item", { targetId: rD.sessionId, itemId: "axe", qty: 1 });
      await wait(180);
      const cInvAfter = JSON.parse(rC.state.players.get(rC.sessionId).inventoryJson);
      assert.equal(fullWarn, true, "Server must warn when target cannot hold more of item");
      assert.equal(cInvAfter.axe, cInvBefore.axe, "Sender must not lose item when recipient stack is full");

      // Chat anti-spam check
      let spamWarn = false;
      rC.onMessage("toast", (m) => {
        if (m.text && m.text.toLowerCase().includes("anti-spam")) spamWarn = true;
      });
      rC.send("chat", { text: "Hello <script>alert(1)</script> team!", channel: "all" });
      rC.send("chat", { text: "spam burst 2", channel: "all" });
      await wait(200);
      assert.equal(spamWarn, true, "Rapid back-to-back chat must trigger anti-spam");
      const lastChat = rA.state.chat.find((c) => c.senderId === rC.sessionId);
      assert.ok(lastChat && !lastChat.text.includes("<script>"), "Chat must strip HTML tags");
    });

    await t.test("5 & 6. Unexpected disconnect & reconnection restores player", async () => {
      const reconnectToken = rD.reconnectionToken;
      const oldSid = rD.sessionId;
      // Drop WS unexpectedly (consented = false)
      rD.connection.close(4001);
      assert.equal(await waitFor(() => rA.state.players.get(oldSid)?.connected === false), true);

      // Reconnect using token
      rD = attachQuietListeners(await clientD.reconnect(reconnectToken));
      assert.equal(await waitFor(() => rA.state.players.get(oldSid)?.connected === true), true);
      assert.equal(rD.sessionId, oldSid);
    });

    await t.test("7. Host leaving transfers host to next connected player", async () => {
      const oldHost = rA.sessionId;
      await rA.leave(true);
      assert.equal(await waitFor(() => rB.state.hostId && rB.state.hostId !== oldHost), true);
      const newHost = rB.state.players.get(rB.state.hostId);
      assert.equal(newHost.isHost, true);
    });

    await t.test("10. Server restart & session recovery preserves structures, roomName, and maxPlayers", async () => {
      const savedStructCount = rB.state.structures.size;
      // Shut down server cleanly (persists snapshot)
      await rB.leave(true);
      await rC.leave(true);
      await rD.leave(true);
      await wait(150);
      await server.srv.shutdown();

      // Restart brand new server instance pointing at same snapshotDir
      server = await startTempServer(snapDir);

      // Lookup confirms recoverable snapshot exists with preserved metadata
      const lookup = await fetch(`${server.httpUrl}/api/room-by-code/${roomCode}`).then((r) => r.json());
      assert.equal(lookup.found, true);
      assert.equal(lookup.recoverable, true);
      assert.equal(lookup.name, "Explorer's Cove");
      assert.equal(lookup.maxPlayers, 4);

      // Rejoin room by code -> world restored!
      const freshClient = new Client(server.wsUrl);
      const recoveredRoom = attachQuietListeners(await freshClient.joinOrCreate("island", {
        roomCode,
        name: "Vedansh",
        playerKey: "key_vedansh",
      }));
      await wait(200);
      assert.equal(recoveredRoom.state.structures.size, savedStructCount, "Player-built structures must survive server restart");
      assert.equal(recoveredRoom.state.roomName, "Explorer's Cove", "Apostrophe in room name must survive restart");
      assert.equal(recoveredRoom.state.maxPlayers, 4, "maxPlayers must survive restart");
      await recoveredRoom.leave(true);
    });
  } finally {
    await server.srv.shutdown();
    fs.rmSync(snapDir, { recursive: true, force: true });
  }
});
