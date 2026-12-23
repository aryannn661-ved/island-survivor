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
  ctx.fillStyle = "#362b21";
  ctx.fillRect(0, 0, size, size);

  const planks = 7;
  const pw = size / planks;
  for (let p = 0; p < planks; p++) {
    const y = p * pw;
    const tone = noise(p, 2.3);
    // Weathered driftwood-brown/grey cabin planks (Photo 2!)
    const r = Math.round(92 + tone * 34);
    const g = Math.round(78 + tone * 26);
    const b = Math.round(62 + tone * 20);
    const grad = ctx.createLinearGradient(0, y, 0, y + pw);
    grad.addColorStop(0, `rgb(${r + 12},${g + 10},${b + 8})`);
    grad.addColorStop(0.5, `rgb(${r},${g},${b})`);
    grad.addColorStop(1, `rgb(${r - 16},${g - 14},${b - 12})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, y + 2, size, pw - 4);

    // Subtle mossy streaks on weathered edges (Photo 2!)
    if (noise(p, 8.7) > 0.52) {
      ctx.fillStyle = "rgba(62,82,42,0.22)";
      ctx.fillRect(noise(p, 1.9) * 280, y + 2, 110 + noise(p, 3.1) * 90, pw * 0.35);
    }

    // Fine wood grain fibers
    for (let i = 0; i < 36; i++) {
      const gy = y + 3 + noise(i, p * 5) * (pw - 6);
      ctx.strokeStyle = i % 3 === 0 ? "rgba(210,190,160,0.10)" : "rgba(28,20,14,0.26)";
      ctx.lineWidth = 1 + (i % 2);
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(
        size * 0.33,
        gy + (noise(i, p) - 0.5) * 6,
        size * 0.66,
        gy + (noise(p, i) - 0.5) * 6,
        size,
        gy
      );
      ctx.stroke();
    }

    // Iron nails at plank ends
    ctx.fillStyle = "#221e1b";
    for (const nx of [14, size - 14]) {
      ctx.beginPath();
      ctx.arc(nx, y + pw * 0.28, 3, 0, Math.PI * 2);
      ctx.arc(nx, y + pw * 0.72, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  tex.update();
  tex.wrapU = tex.wrapV = 1;
  return tex;
}

export function createPalmBarkTexture(scene) {
  const tex = new DynamicTexture("palmBarkTex", { width: 256, height: 256 }, scene, true);
  const ctx = tex.getContext();
  ctx.fillStyle = "#6c5d4c";
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 11) {
    const t = noise(y, 1.7);
    ctx.fillStyle = t > 0.48 ? "rgba(138,122,98,0.48)" : "rgba(56,46,36,0.46)";
    ctx.fillRect(0, y, 256, 5);
    ctx.fillStyle = "rgba(38,30,22,0.38)";
    ctx.fillRect(0, y + 5, 256, 2);
    // Vertical fibrous bark ticks
    for (let x = 0; x < 256; x += 24) {
      ctx.fillStyle = "rgba(32,26,20,0.22)";
      ctx.fillRect(x + (noise(x, y) * 14), y, 2, 9);
    }
  }
  tex.update();
  tex.wrapU = tex.wrapV = 1;
  return tex;
}

export function createPalmFrondTexture(scene) {
  const tex = new DynamicTexture("palmFrondTex", { width: 256, height: 128 }, scene, true);
  const ctx = tex.getContext();
  ctx.clearRect(0, 0, 256, 128);

  // Sun-bleached natural olive-brown spine (Photo 3 & 5!)
  ctx.strokeStyle = "#5c6533";
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(0, 64);
  ctx.lineTo(250, 64);
  ctx.stroke();

  // Dense tapered realistic olive-emerald leaflets with sunlit golden tips
  for (let i = 8; i < 248; i += 6.5) {
    const frac = i / 256;
    const len = Math.sin(frac * Math.PI) * 57 + 9;
    const v = noise(i, 3.7);
    const r = Math.round(54 + frac * 34 + v * 20);
    const g = Math.round(78 + v * 34 + frac * 14);
    const b = Math.round(28 + v * 14);
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    // Upper leaflet
    ctx.beginPath();
    ctx.moveTo(i, 62);
    ctx.quadraticCurveTo(i + 9, 62 - len * 0.58, i + 20, 62 - len);
    ctx.quadraticCurveTo(i + 6, 62 - len * 0.34, i + 4.5, 62);
    ctx.fill();
    // Lower leaflet
    ctx.beginPath();
    ctx.moveTo(i, 66);
    ctx.quadraticCurveTo(i + 9, 66 + len * 0.58, i + 20, 66 + len);
    ctx.quadraticCurveTo(i + 6, 66 + len * 0.34, i + 4.5, 66);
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

// Smooth value-noise helper for natural rock strata, beaches, and clouds
function vnoise(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = noise(ix, iy);
  const b = noise(ix + 1, iy);
  const c = noise(ix, iy + 1);
  const d = noise(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2(x, y, oct = 3) {
  let v = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) {
    v += amp * vnoise(x * f, y * f);
    f *= 2.05;
    amp *= 0.48;
  }
  return v;
}

// Stratified warm limestone & mossy coastal cliff texture (Photo 1, 4 & 5!)
export function createStratifiedCliffTexture(scene) {
  const size = 256;
  const tex = new DynamicTexture("cliffTex", { width: size, height: size }, scene, true);
  const ctx = tex.getContext();
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const n = fbm2(x * 0.045, y * 0.045, 3);
      const strata = Math.sin(y * 0.14 + n * 5.2) * 0.5 + 0.5;
      const crack = Math.abs(Math.sin(x * 0.08 + n * 4.5));
      const shade = 0.62 + strata * 0.34 - (crack < 0.08 ? 0.28 : 0);
      const moss = y < size * 0.28 && n > 0.56 ? (1 - y / (size * 0.28)) * 0.7 : 0;
      const r = (132 + n * 38) * shade * (1 - moss) + 74 * moss;
      const g = (114 + n * 30) * shade * (1 - moss) + 92 * moss;
      const b = (88 + n * 24) * shade * (1 - moss) + 48 * moss;
      img.data[idx] = Math.max(0, Math.min(255, r));
      img.data[idx + 1] = Math.max(0, Math.min(255, g));
      img.data[idx + 2] = Math.max(0, Math.min(255, b));
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  tex.update();
  tex.wrapU = tex.wrapV = 1;
  return tex;
}

// Baked 512x512 terrain albedo (slope rock splatting, wet sand, forest soil) + 128x128 ocean heightmap!
export function createIslandTerrainMaps(scene, worldSize, getTerrainHeightFn, quality = "medium") {
  const size = quality === "low" ? 512 : 1024;
  const albedoTex = new DynamicTexture("islandAlbedo", { width: size, height: size }, scene, true);
  const actx = albedoTex.getContext();
  const aImg = actx.createImageData(size, size);

  const bumpSize = 256;
  const bumpTex = new DynamicTexture("islandBump", { width: bumpSize, height: bumpSize }, scene, true);
  const bctx = bumpTex.getContext();
  const bImg = bctx.createImageData(bumpSize, bumpSize);

  const eps = 1.1;
  for (let py = 0; py < size; py++) {
    // Babylon UV v=0 is bottom (vz = -size/2) when Canvas y=size-1
    const vz = (0.5 - py / (size - 1)) * worldSize;
    for (let px = 0; px < size; px++) {
      const vx = (px / (size - 1) - 0.5) * worldSize;
      const h = getTerrainHeightFn(vx, vz);
      const hx = getTerrainHeightFn(vx + eps, vz) - getTerrainHeightFn(vx - eps, vz);
      const hz = getTerrainHeightFn(vx, vz + eps) - getTerrainHeightFn(vx, vz - eps);
      const slope = Math.hypot(hx, hz) / (2 * eps);

      const n = fbm2(vx * 0.14 + 31.2, vz * 0.14 - 14.7, 3);
      const fine = noise(px * 0.9, py * 0.9);
      const reef = fbm2(vx * 0.1 + 7.1, vz * 0.1 + 21.4, 3);

      let r, g, b;
      if (h < -1.8) {
        // Deep reef seabed
        const d = reef > 0.56 ? 0.55 : 1.0;
        r = (48 + n * 30) * d;
        g = (88 + n * 32) * d;
        b = (92 + n * 28) * d;
      } else if (h < 0.04) {
        // Shallow coral sand + dark submerged reef patches (Photo 1 & 6!)
        const rockPatch = reef > 0.59 ? 0.52 : 1.0;
        r = (176 + n * 34) * rockPatch;
        g = (172 + n * 28) * rockPatch;
        b = (142 + n * 20) * rockPatch;
      } else if (h < 0.45) {
        // Wet damp shoreline sand (Photo 5!)
        const t = Math.max(0, h / 0.45);
        r = 152 + t * 62 + (fine - 0.5) * 14;
        g = 138 + t * 62 + (fine - 0.5) * 14;
        b = 112 + t * 56 + (fine - 0.5) * 12;
      } else if (h < 2.2) {
        // Soft pale ivory-cream tropical beach sand (Photo 1, 3, 5!)
        const t = (h - 0.45) / 1.75;
        const ripple = Math.sin(vz * 1.4 + vx * 0.5 + n * 4.0) * 5;
        r = 216 - t * 14 + ripple + (fine - 0.5) * 14;
        g = 203 - t * 16 + ripple + (fine - 0.5) * 14;
        b = 171 - t * 24 + ripple * 0.7 + (fine - 0.5) * 12;
      } else if (h < 6.5) {
        // Desaturated natural olive-moss grass + dirt patches (Photo 2 & 4!)
        const dirtMix = Math.max(0, Math.min(1, (n - 0.56) * 2.5));
        const gR = 86 + n * 28 + (fine - 0.5) * 14;
        const gG = 104 + n * 28 + (fine - 0.5) * 16;
        const gB = 56 + n * 18 + (fine - 0.5) * 10;
        const dR = 136 + (fine - 0.5) * 18;
        const dG = 118 + (fine - 0.5) * 16;
        const dB = 90 + (fine - 0.5) * 14;
        r = gR * (1 - dirtMix) + dR * dirtMix;
        g = gG * (1 - dirtMix) + dG * dirtMix;
        b = gB * (1 - dirtMix) + dB * dirtMix;
      } else {
        // High limestone rock & moss ridges (Photo 1 & 5!)
        const t = Math.min(1, (h - 6.5) / 4.0);
        r = 116 + t * 32 + (n - 0.5) * 32;
        g = 110 + t * 26 + (n - 0.5) * 28;
        b = 90 + t * 22 + (n - 0.5) * 24;
      }

      // Automatic slope-based stratified coastal cliff rock splatting (Photo 1 & 4!)
      if (slope > 0.28 && h > -0.2) {
        const rockBlend = Math.min(1, (slope - 0.28) / 0.36);
        const strata = Math.sin(h * 3.8 + n * 4.0) * 0.5 + 0.5;
        const shade = 0.68 + strata * 0.32;
        const cR = (132 + n * 34) * shade;
        const cG = (115 + n * 28) * shade;
        const cB = (92 + n * 22) * shade;
        r = r * (1 - rockBlend) + cR * rockBlend;
        g = g * (1 - rockBlend) + cG * rockBlend;
        b = b * (1 - rockBlend) + cB * rockBlend;
      }

      const idx = (py * size + px) * 4;
      aImg.data[idx] = Math.max(0, Math.min(255, r));
      aImg.data[idx + 1] = Math.max(0, Math.min(255, g));
      aImg.data[idx + 2] = Math.max(0, Math.min(255, b));
      aImg.data[idx + 3] = 255;
    }
  }
  actx.putImageData(aImg, 0, 0);
  albedoTex.wrapU = albedoTex.wrapV = 0; // clamp edges
  albedoTex.update();

  // Micro grain bump map for terrain surface depth
  for (let y = 0; y < bumpSize; y++) {
    for (let x = 0; x < bumpSize; x++) {
      const idx = (y * bumpSize + x) * 4;
      const g = fbm2(x * 0.2, y * 0.2, 2);
      const nx = (fbm2((x + 1) * 0.2, y * 0.2, 2) - g) * 6.0;
      const ny = (fbm2(x * 0.2, (y + 1) * 0.2, 2) - g) * 6.0;
      bImg.data[idx] = Math.max(0, Math.min(255, 128 + nx * 120));
      bImg.data[idx + 1] = Math.max(0, Math.min(255, 128 + ny * 120));
      bImg.data[idx + 2] = 240;
      bImg.data[idx + 3] = 255;
    }
  }
  bctx.putImageData(bImg, 0, 0);
  bumpTex.wrapU = bumpTex.wrapV = 1;
  bumpTex.uScale = 22;
  bumpTex.vScale = 22;
  bumpTex.update();

  // 128x128 heightmap texture sampled by the custom GLSL Ocean shader
  const hSize = 128;
  const hTex = new DynamicTexture("oceanHeightMap", { width: hSize, height: hSize }, scene, false);
  const hctx = hTex.getContext();
  const hImg = hctx.createImageData(hSize, hSize);
  for (let py = 0; py < hSize; py++) {
    const vz = (0.5 - py / (hSize - 1)) * worldSize;
    for (let px = 0; px < hSize; px++) {
      const vx = (px / (hSize - 1) - 0.5) * worldSize;
      const h = getTerrainHeightFn(vx, vz);
      const reef = fbm2(vx * 0.14 + 4.3, vz * 0.14 - 9.1, 3);
      // Map height [-5.5 .. +5.5] -> [0 .. 255]
      const hByte = Math.max(0, Math.min(255, Math.round(((h + 5.5) / 11.0) * 255)));
      const idx = (py * hSize + px) * 4;
      hImg.data[idx] = hByte;
      hImg.data[idx + 1] = Math.round(reef * 255);
      hImg.data[idx + 2] = 0;
      hImg.data[idx + 3] = 255;
    }
  }
  hctx.putImageData(hImg, 0, 0);
  hTex.wrapU = hTex.wrapV = 0;
  hTex.update();

  return { albedoTex, bumpTex, heightMapTex: hTex };
}

// Soft feathery olive-green broadleaf canopy cluster card (Photo 1, 5, 6!)
export function createForestCanopyTexture(scene) {
  const tex = new DynamicTexture("canopyTex", { width: 128, height: 128 }, scene, true);
  const ctx = tex.getContext();
  ctx.clearRect(0, 0, 128, 128);
  for (let i = 0; i < 160; i++) {
    const ang = noise(i, 1.3) * Math.PI * 2;
    const rad = Math.sqrt(noise(2.7, i)) * 44;
    const cx = 64 + Math.cos(ang) * rad;
    const cy = 66 + Math.sin(ang) * rad * 0.82;
    const lw = 6 + noise(i, i * 0.4) * 9;
    const lh = 3 + noise(i * 0.3, i) * 4.5;
    const rot = noise(i, 4.4) * Math.PI;
    const topLight = Math.max(0, Math.min(1, 1 - (cy - 18) / 96));
    const r = Math.round(44 + topLight * 46 + noise(i, 5) * 18);
    const g = Math.round(64 + topLight * 56 + noise(5, i) * 22);
    const b = Math.round(28 + topLight * 20);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, lw, lh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  tex.hasAlpha = true;
  tex.update();
  return tex;
}

// Painted golden-hour tropical sky dome tuned to the camera's visible horizon band (Photo 1, 3, 5!)
export function createGoldenSkyTexture(scene) {
  const w = 512, h = 256;
  const tex = new DynamicTexture("goldenSkyTex", { width: w, height: h }, scene, false);
  const ctx = tex.getContext();

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, "#14498a");
  grad.addColorStop(0.32, "#2f78c4");
  grad.addColorStop(0.42, "#5fa4df");
  grad.addColorStop(0.485, "#b7d8ee");
  grad.addColorStop(0.515, "#f3e6ca");
  grad.addColorStop(0.56, "#d9e4e8");
  grad.addColorStop(1.0, "#245770");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft sunlit puffy cumulus clouds placed right in the visible horizon band (y = 0.28..0.49)
  const img = ctx.getImageData(0, 0, w, h);
  for (let y = Math.floor(h * 0.24); y < Math.floor(h * 0.50); y++) {
    const ny = y / h;
    const band = Math.sin(((ny - 0.24) / 0.26) * Math.PI);
    for (let x = 0; x < w; x++) {
      const ang = (x / w) * Math.PI * 2;
      const cx = Math.cos(ang) * 2.8 + 4.2;
      const cz = Math.sin(ang) * 2.8 + 4.2;
      const c = fbm2(cx + ny * 2.0, cz + ny * 7.5, 3);
      const cloud = Math.max(0, (c - 0.45) * 3.2) * band;
      if (cloud <= 0.01) continue;
      const alpha = Math.min(0.92, cloud);
      const idx = (y * w + x) * 4;
      const warm = Math.max(0, (ny - 0.41) / 0.09);
      const shade = 0.9 + Math.min(0.1, (1 - ny * 2) * 0.15);
      img.data[idx] = Math.min(255, img.data[idx] * (1 - alpha) + (252 * shade + warm * 6) * alpha);
      img.data[idx + 1] = Math.min(255, img.data[idx + 1] * (1 - alpha) + (250 * shade - warm * 6) * alpha);
      img.data[idx + 2] = Math.min(255, img.data[idx + 2] * (1 - alpha) + (248 * shade - warm * 22) * alpha);
    }
  }
  ctx.putImageData(img, 0, 0);
  tex.update();
  return tex;
}

// Organic layered feathered flame tongue texture (replaces solid orange cone!)
export function createFlameBillboardTexture(scene) {
  const tex = new DynamicTexture("flameBillTex", { width: 128, height: 128 }, scene, false);
  const ctx = tex.getContext();
  ctx.clearRect(0, 0, 128, 128);
  const grad = ctx.createRadialGradient(64, 92, 6, 64, 72, 54);
  grad.addColorStop(0.0, "rgba(255,252,220,1)");
  grad.addColorStop(0.28, "rgba(255,205,95,0.95)");
  grad.addColorStop(0.58, "rgba(255,112,28,0.68)");
  grad.addColorStop(0.85, "rgba(180,45,10,0.22)");
  grad.addColorStop(1.0, "rgba(90,15,0,0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(64, 8);
  ctx.bezierCurveTo(96, 48, 114, 82, 88, 114);
  ctx.quadraticCurveTo(64, 126, 40, 114);
  ctx.bezierCurveTo(14, 82, 32, 48, 64, 8);
  ctx.closePath();
  ctx.fill();
  tex.hasAlpha = true;
  tex.update();
  return tex;
}

// Glowing ember coal bed texture beneath campfire logs (Photo 2!)
export function createEmberBedTexture(scene) {
  const tex = new DynamicTexture("emberBedTex", { width: 128, height: 128 }, scene, false);
  const ctx = tex.getContext();
  ctx.fillStyle = "#1c1512";
  ctx.beginPath();
  ctx.arc(64, 64, 60, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 65; i++) {
    const a = noise(i, 4.1) * Math.PI * 2;
    const r = Math.sqrt(noise(1.9, i)) * 46;
    const x = 64 + Math.cos(a) * r;
    const y = 64 + Math.sin(a) * r;
    ctx.fillStyle = i % 3 === 0 ? "#ffb44d" : "#d94f14";
    ctx.beginPath();
    ctx.arc(x, y, 2 + noise(i, 7) * 5, 0, Math.PI * 2);
    ctx.fill();
  }
  tex.update();
  return tex;
}

// Low natural olive coastal grass clump (Photo 3!)
export function createBeachGrassTexture(scene) {
  const tex = new DynamicTexture("beachGrassTex", { width: 128, height: 128 }, scene, true);
  const ctx = tex.getContext();
  ctx.clearRect(0, 0, 128, 128);
  for (let b = 0; b < 16; b++) {
    const bx = 12 + b * 6.8;
    const lean = (b - 7.5) * 4.2 + (noise(b, 2) - 0.5) * 8;
    const bh = 38 + noise(3, b) * 46;
    const shade = noise(b, 9);
    ctx.strokeStyle = `rgb(${Math.round(78 + shade * 30)},${Math.round(98 + shade * 34)},${Math.round(44 + shade * 16)})`;
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(bx, 126);
    ctx.quadraticCurveTo(bx + lean * 0.45, 126 - bh * 0.55, bx + lean, 126 - bh);
    ctx.stroke();
  }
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
