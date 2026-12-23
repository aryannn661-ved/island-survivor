// Shared sanitization, validation, and room-code helpers

const BANNED_PATTERNS = [
  /\b(fuck|shit|bitch|asshole|nigger|faggot|cunt)\b/gi,
];

const SAFE_NICK_RE = /[^a-zA-Z0-9 _\-\u00C0-\u024F\u0900-\u097F]/g;

export function sanitizeNickname(raw, fallback = "Survivor") {
  if (typeof raw !== "string") return fallback;
  let cleaned = raw
    .replace(/[\x00-\x1F\x7F]/g, "")
    .replace(SAFE_NICK_RE, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 18);
  if (cleaned.length < 2) return fallback;
  for (const re of BANNED_PATTERNS) {
    cleaned = cleaned.replace(re, "***");
  }
  return cleaned;
}

export function sanitizeRoomName(raw, fallback = "Island Camp") {
  if (typeof raw !== "string") return fallback;
  let cleaned = raw
    .replace(/[\x00-\x1F\x7F<>]/g, "")
    .replace(/[^a-zA-Z0-9 _'\-\u00C0-\u024F\u0900-\u097F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 24);
  if (cleaned.length < 2) return fallback;
  for (const re of BANNED_PATTERNS) {
    cleaned = cleaned.replace(re, "***");
  }
  return cleaned;
}

export function sanitizeChatMessage(raw, maxLen = 180) {
  if (typeof raw !== "string") return "";
  let cleaned = raw
    .replace(/[\x00-\x1F\x7F]/g, " ")
    .replace(/[<>]/g, "") // neutralize any accidental HTML injection
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
  for (const re of BANNED_PATTERNS) {
    cleaned = cleaned.replace(re, "***");
  }
  return cleaned;
}

const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no confusing O/0/I/1

export function generateRoomCode(length = 6) {
  let code = "";
  for (let i = 0; i < length; i++) {
    code += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  }
  return code;
}

export function normalizeRoomCode(raw) {
  if (typeof raw !== "string") return "";
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8);
}

export function isValidCoord(v, limit = 160) {
  return typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= limit;
}

export function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
