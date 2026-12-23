// Registry tracking live multiplayer rooms by unique 6-character code
import { generateRoomCode, normalizeRoomCode } from "../../shared/sanitize.js";

export class RoomRegistry {
  constructor() {
    this.byCode = new Map(); // code -> { roomId, isPrivate, hostName, players, maxPlayers, phase, createdAt }
    this.byRoomId = new Map(); // roomId -> code
  }

  allocateCode(preferred = "") {
    const normalized = normalizeRoomCode(preferred);
    if (normalized && normalized.length >= 4 && !this.byCode.has(normalized)) {
      return normalized;
    }
    for (let i = 0; i < 64; i++) {
      const code = generateRoomCode(6);
      if (!this.byCode.has(code)) return code;
    }
    return generateRoomCode(8);
  }

  register(code, info) {
    this.byCode.set(code, {
      code,
      roomId: info.roomId,
      name: info.name || "Island Camp",
      isPrivate: Boolean(info.isPrivate),
      hostName: info.hostName || "Host",
      players: info.players || 0,
      maxPlayers: info.maxPlayers || 8,
      phase: info.phase || "lobby",
      createdAt: Date.now(),
    });
    this.byRoomId.set(info.roomId, code);
  }

  updateByRoomId(roomId, patch) {
    const code = this.byRoomId.get(roomId);
    if (!code) return;
    const entry = this.byCode.get(code);
    if (!entry) return;
    Object.assign(entry, patch);
  }

  removeByRoomId(roomId) {
    const code = this.byRoomId.get(roomId);
    if (code) {
      this.byCode.delete(code);
      this.byRoomId.delete(roomId);
    }
  }

  lookup(code) {
    const norm = normalizeRoomCode(code);
    if (!norm) return null;
    return this.byCode.get(norm) || null;
  }

  listPublic() {
    const out = [];
    for (const entry of this.byCode.values()) {
      if (!entry.isPrivate && entry.players > 0) {
        out.push({
          code: entry.code,
          roomId: entry.roomId,
          name: entry.name,
          hostName: entry.hostName,
          players: entry.players,
          maxPlayers: entry.maxPlayers,
          phase: entry.phase,
        });
      }
    }
    return out;
  }

  getTotalConnectedPlayers() {
    let total = 0;
    for (const entry of this.byCode.values()) {
      total += entry.players || 0;
    }
    return total;
  }
}

export const roomRegistry = new RoomRegistry();
