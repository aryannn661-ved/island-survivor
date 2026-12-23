// Lightweight JSON snapshot store for session recovery across server restarts
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DIR = path.resolve(__dirname, "../data");

export class SnapshotStore {
  constructor(dir = DEFAULT_DIR) {
    this.dir = dir;
    this.filePath = path.join(dir, "snapshots.json");
    this.snapshots = {};
    this._ensureLoaded();
  }

  _ensureLoaded() {
    try {
      if (!fs.existsSync(this.dir)) {
        fs.mkdirSync(this.dir, { recursive: true });
      }
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, "utf8");
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          this.snapshots = parsed;
        }
      }
    } catch (err) {
      console.warn("[SnapshotStore] Failed to load snapshots:", err.message);
      this.snapshots = {};
    }
  }

  saveRoom(roomCode, snapshot) {
    if (!roomCode || !snapshot) return;
    this.snapshots[roomCode] = {
      ...snapshot,
      savedAt: Date.now(),
    };
    this._flush();
  }

  getRoom(roomCode) {
    const snap = this.snapshots[roomCode];
    if (!snap) return null;
    // Expire snapshots older than 24 hours
    if (Date.now() - (snap.savedAt || 0) > 24 * 60 * 60 * 1000) {
      delete this.snapshots[roomCode];
      this._flush();
      return null;
    }
    return snap;
  }

  deleteRoom(roomCode) {
    if (roomCode && this.snapshots[roomCode]) {
      delete this.snapshots[roomCode];
      this._flush();
    }
  }

  listRoomCodes() {
    return Object.keys(this.snapshots);
  }

  _flush() {
    try {
      if (!fs.existsSync(this.dir)) {
        fs.mkdirSync(this.dir, { recursive: true });
      }
      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.snapshots), "utf8");
      fs.renameSync(tmp, this.filePath);
    } catch (err) {
      console.warn("[SnapshotStore] Failed to save snapshots:", err.message);
    }
  }
}
