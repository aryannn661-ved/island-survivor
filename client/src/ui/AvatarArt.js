// Crisp inline SVG survivor avatar portraits matching the 3D CharacterRig palettes
import { AVATARS } from "@shared/constants.js";

export function renderAvatarSvg(avatarId, size = 44) {
  const a = AVATARS.find((x) => x.id === avatarId) || AVATARS[0];
  return `
  <svg width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <rect width="64" height="64" rx="14" fill="rgba(11,34,44,0.85)" />
    <circle cx="32" cy="32" r="27" fill="${a.tunic}" fill-opacity="0.28" />
    <path d="M14 60C14 48 22 42 32 42C42 42 50 48 50 60" fill="${a.tunic}" />
    <path d="M22 46L32 54L42 46" stroke="${a.accent}" stroke-width="3.5" stroke-linecap="round" />
    <circle cx="32" cy="27" r="12" fill="${a.skin}" />
    <path d="M19 25C19 16 25 12 32 12C39 12 45 16 45 25C41 21 23 21 19 25Z" fill="${a.hair}" />
    <circle cx="27.5" cy="28" r="1.8" fill="#1b1512" />
    <circle cx="36.5" cy="28" r="1.8" fill="#1b1512" />
    <path d="M28 33.5C29.5 35 34.5 35 36 33.5" stroke="#5b3420" stroke-width="1.8" stroke-linecap="round" />
  </svg>`;
}
