// High-craft procedural Canvas textures for Babylon.js (fast loading on mobile, rich visual texture!)
// Crafted to evoke the sunlit sand, sandstone fort bricks, palm bark, timber planks, grass, and ocean ripples of the reference images.
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture.js";

function noise(x, y, s = 1) {
  const n = Math.sin(x * 12.9898 * s + y * 78.233 * s) * 43758.5453;
  return n - Math.floor(n);
}

export function createSandstoneTexture(scene) {
  const size = 512;
  const tex = new DynamicTexture("sandstoneTex", { width: size, height: size }, scene, true);
  const ctx = tex.getContext();

  // Warm mortar base (Photo 4)
  ctx.fillStyle = "#6e4e2a";
  ctx.fillRect(0, 0, size, size);

  const rows = 8;
  const rowH = size / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 4 + (r % 2);
    const colW = size / cols;
    const offset = (r % 2) * (colW * 0.48);
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + offset;
      const by = r * rowH;
      const pad = 4;
      const v = noise(c + 3, r + 7);
      const red = Math.round(176 + v * 42);
      const grn = Math.round(126 + v * 34);
      const blu = Math.round(64 + v * 26);

      const grad = ctx.createLinearGradient(bx, by, bx, by + rowH);
      grad.addColorStop(0, `rgb(${red + 18}, ${grn + 14}, ${blu + 8})`);
      grad.addColorStop(0.7, `rgb(${red}, ${grn}, ${blu})`);
      grad.addColorStop(1, `rgb(${red - 24}, ${grn - 18}, ${blu - 12})`);
      ctx.fillStyle = grad;

      roundRect(ctx, bx + pad, by + pad, colW - pad * 2, rowH - pad * 2, 7);
      ctx.fill();

      // Subtle mineral speckles
      for (let i = 0; i < 18; i++) {
        const sx = bx + pad + noise(i, r * 11 + c) * (colW - pad * 2);
        const sy = by + pad + noise(c * 13 + i, r) * (rowH - pad * 2);
        ctx.fillStyle = i % 2 === 0 ? "rgba(255,240,200,0.14)" : "rgba(70,40,15,0.18)";
        ctx.fillRect(sx, sy, 3 + (i % 4), 2 + (i % 3));
      }
    }
  }
  tex.update();
  tex.wrapU = tex.wrapV = 1;
  return tex;
}

export function createTimberTexture(scene) {
  const size = 512;
  const tex = new DynamicTexture("timberTex", { width: size, height: size }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#5a3d24";
  ctx.fillRect(0, 0, size, size);

  const planks = 6;
  const pw = size / planks;
  for (let p = 0; p < planks; p++) {
    const y = p * pw;
    const tone = noise(p, 2.3);
    const r = Math.round(132 + tone * 34);
    const g = Math.round(92 + tone * 26);
    const b = Math.round(54 + tone * 18);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, y + 2, size, pw - 4);

    // Wood grain streaks
    for (let i = 0; i < 28; i++) {
      const gy = y + 4 + noise(i, p * 5) * (pw - 8);
      ctx.strokeStyle = i % 3 === 0 ? "rgba(240,200,140,0.14)" : "rgba(48,28,12,0.22)";
      ctx.lineWidth = 1 + (i % 2);
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(
        size * 0.3,
        gy + (noise(i, p) - 0.5) * 8,
        size * 0.7,
        gy + (noise(p, i) - 0.5) * 8,
        size,
        gy
      );
      ctx.stroke();
    }

    // Iron nails at plank ends
    ctx.fillStyle = "#2b2522";
    ctx.beginPath();
    ctx.arc(16, y + pw * 0.3, 3.5, 0, Math.PI * 2);
    ctx.arc(16, y + pw * 0.7, 3.5, 0, Math.PI * 2);
    ctx.arc(size - 16, y + pw * 0.3, 3.5, 0, Math.PI * 2);
    ctx.arc(size - 16, y + pw * 0.7, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  tex.update();
  tex.wrapU = tex.wrapV = 1;
  return tex;
}

export function createPalmBarkTexture(scene) {
  const tex = new DynamicTexture("palmBarkTex", { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#7b6248";
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 14) {
    const t = noise(y, 1.7);
    ctx.fillStyle = t > 0.5 ? "rgba(160,132,96,0.45)" : "rgba(70,50,32,0.45)";
    ctx.fillRect(0, y, 256, 6);
    ctx.fillStyle = "rgba(45,32,20,0.35)";
    ctx.fillRect(0, y + 6, 256, 2);
  }
  tex.update();
  tex.wrapU = tex.wrapV = 1;
  return tex;
}

export function createPalmFrondTexture(scene) {
  const tex = new DynamicTexture("palmFrondTex", { width: 256, height: 128 }, scene, true);
  const ctx = tex.getContext();
  ctx.clearRect(0, 0, 256, 128);

  // Spine
  ctx.strokeStyle = "#48742a";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, 64);
  ctx.lineTo(250, 64);
  ctx.stroke();

  // Individual feathery leaflets
  for (let i = 10; i < 245; i += 8) {
    const frac = i / 256;
    const len = Math.sin(frac * Math.PI) * 56 + 10;
    const g = Math.round(115 + noise(i, 3) * 45);
    ctx.fillStyle = `rgb(${52 + Math.round(frac * 28)}, ${g}, 34)`;
    // Upper leaflet
    ctx.beginPath();
    ctx.moveTo(i, 62);
    ctx.quadraticCurveTo(i + 10, 62 - len * 0.6, i + 18, 62 - len);
    ctx.quadraticCurveTo(i + 6, 62 - len * 0.4, i + 5, 62);
    ctx.fill();
    // Lower leaflet
    ctx.beginPath();
    ctx.moveTo(i, 66);
    ctx.quadraticCurveTo(i + 10, 66 + len * 0.6, i + 18, 66 + len);
    ctx.quadraticCurveTo(i + 6, 66 + len * 0.4, i + 5, 66);
    ctx.fill();
  }
  tex.hasAlpha = true;
  tex.update();
  return tex;
}

export function createWaterBumpTexture(scene) {
  const size = 256;
  const tex = new DynamicTexture("waterBumpTex", { width: size, height: size }, scene, true);
  const ctx = tex.getContext();
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const nx =
        Math.sin((x / size) * Math.PI * 8 + Math.sin((y / size) * Math.PI * 4) * 1.3) * 0.5 +
        Math.cos((y / size) * Math.PI * 10 - (x / size) * Math.PI * 6) * 0.35;
      const ny =
        Math.cos((y / size) * Math.PI * 8 + Math.cos((x / size) * Math.PI * 6) * 1.1) * 0.5 +
        Math.sin((x / size) * Math.PI * 12 + (y / size) * Math.PI * 4) * 0.3;
      img.data[idx] = Math.round(128 + nx * 60);
      img.data[idx + 1] = Math.round(128 + ny * 60);
      img.data[idx + 2] = 240;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  tex.update();
  tex.wrapU = tex.wrapV = 1;
  tex.uScale = 12;
  tex.vScale = 12;
  return tex;
}

export function createSandDetailTexture(scene) {
  const size = 256;
  const tex = new DynamicTexture("sandDetailTex", { width: size, height: size }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#e2d8c5";
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 8) {
    const wave = Math.sin((y / size) * Math.PI * 16) * 12;
    ctx.strokeStyle = "rgba(255,248,230,0.35)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(size * 0.33, y + wave, size * 0.66, y - wave, size, y);
    ctx.stroke();
  }
  for (let i = 0; i < 650; i++) {
    const x = noise(i, 1.3) * size;
    const y = noise(2.7, i) * size;
    ctx.fillStyle = i % 2 === 0 ? "rgba(180,155,115,0.22)" : "rgba(255,255,240,0.2)";
    ctx.fillRect(x, y, 2, 2);
  }
  tex.update();
  tex.wrapU = tex.wrapV = 1;
  tex.uScale = 18;
  tex.vScale = 18;
  return tex;
}

export function createSailTexture(scene) {
  const tex = new DynamicTexture("sailTex", { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext();
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, "#f2e7cc");
  grad.addColorStop(1, "#d9c297");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle stitched horizontal seams
  ctx.strokeStyle = "rgba(110,82,48,0.25)";
  ctx.lineWidth = 2;
  for (let y = 40; y < 256; y += 44) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  // Stylized teal sun-wave emblem
  ctx.strokeStyle = "#2b6f78";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(128, 122, 42, Math.PI, 0, false);
  ctx.stroke();
  ctx.fillStyle = "#c95b38";
  ctx.beginPath();
  ctx.arc(128, 122, 18, Math.PI, 0, false);
  ctx.fill();
  tex.update();
  return tex;
}

export function createBananaLeafTexture(scene) {
  const tex = new DynamicTexture("bananaLeafTex", { width: 256, height: 128 }, scene, true);
  const ctx = tex.getContext();
  ctx.clearRect(0, 0, 256, 128);

  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, "#3b7520");
  grad.addColorStop(0.55, "#599b2a");
  grad.addColorStop(1, "#74ad33");
  ctx.fillStyle = grad;

  ctx.beginPath();
  ctx.moveTo(0, 64);
  ctx.quadraticCurveTo(85, 6, 210, 18);
  ctx.quadraticCurveTo(250, 40, 252, 64);
  ctx.quadraticCurveTo(248, 92, 206, 110);
  ctx.quadraticCurveTo(88, 122, 0, 64);
  ctx.closePath();
  ctx.fill();

  // Natural wind-split notches (iconic tropical banana leaves!)
  ctx.globalCompositeOperation = "destination-out";
  [76, 130, 178].forEach((nx, i) => {
    ctx.beginPath();
    ctx.moveTo(nx, i % 2 === 0 ? 0 : 128);
    ctx.lineTo(nx + 7, 64);
    ctx.lineTo(nx + 13, i % 2 === 0 ? 0 : 128);
    ctx.fill();
  });
  ctx.globalCompositeOperation = "source-over";

  // Bright center midrib & lateral leaf veins
  ctx.strokeStyle = "#8bc24d";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 64);
  ctx.lineTo(246, 64);
  ctx.stroke();

  ctx.strokeStyle = "rgba(180,225,110,0.45)";
  ctx.lineWidth = 1.5;
  for (let x = 22; x < 228; x += 18) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 14, 18);
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 14, 110);
    ctx.stroke();
  }
  tex.hasAlpha = true;
  tex.update();
  return tex;
}

export function createRockTexture(scene) {
  const size = 256;
  const tex = new DynamicTexture("rockTex", { width: size, height: size }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#7a7368";
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 420; i++) {
    const x = noise(i, 3.1) * size;
    const y = noise(4.7, i) * size;
    const r = 4 + noise(i, i * 0.3) * 18;
    const tone = noise(i * 0.7, 9.2);
    if (tone > 0.76) {
      ctx.fillStyle = "rgba(210,198,176,0.22)"; // warm sunlit mineral
    } else if (tone < 0.25) {
      ctx.fillStyle = "rgba(44,40,36,0.26)"; // crevice shade
    } else if (tone > 0.62 && y < size * 0.45) {
      ctx.fillStyle = "rgba(88,118,62,0.2)"; // subtle coastal moss
    } else {
      ctx.fillStyle = "rgba(116,104,88,0.2)";
    }
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  tex.update();
  tex.wrapU = tex.wrapV = 1;
  return tex;
}

export function createRadialGlowTexture(scene, inner = "rgba(255,180,75,0.55)", outer = "rgba(255,110,20,0)") {
  const tex = new DynamicTexture(`glow_${inner.slice(5, 14)}`, { width: 128, height: 128 }, scene, false);
  const ctx = tex.getContext();
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.55, inner.replace(/[\d.]+\)$/, "0.22)"));
  grad.addColorStop(1, outer);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  tex.hasAlpha = true;
  tex.update();
  return tex;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
