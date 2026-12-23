// Centralized Graphics & Performance settings store (persisted in localStorage)
// Supports 1080p target resolution, Low / Medium / High / Ultra presets, live shadows,
// FXAA/sharpen/bloom post-processing, water quality, FPS counter, frame cap, FOV & sensitivity.

const SETTINGS_KEY = "island_survivor_graphics_settings_v1";

export const QUALITY_PRESETS = {
  low: {
    preset: "low",
    label: "Low (Battery Saver)",
    resolution: "720p",
    shadows: "off",
    antialias: false,
    bloom: false,
    sharpen: false,
    waterQuality: "fast",
    viewDistance: "short",
    particles: "low",
    exposure: 1.04,
    contrast: 1.08,
  },
  medium: {
    preset: "medium",
    label: "Medium (Balanced)",
    resolution: "auto",
    shadows: "1024",
    antialias: true,
    bloom: false,
    sharpen: false,
    waterQuality: "high",
    viewDistance: "normal",
    particles: "normal",
    exposure: 1.06,
    contrast: 1.12,
  },
  high: {
    preset: "high",
    label: "High (HD)",
    resolution: "1080p",
    shadows: "1024",
    antialias: true,
    bloom: true,
    sharpen: true,
    waterQuality: "high",
    viewDistance: "normal",
    particles: "high",
    exposure: 1.08,
    contrast: 1.15,
  },
  ultra: {
    preset: "ultra",
    label: "Ultra (1080p+ Cinematic)",
    resolution: "1080p",
    shadows: "2048",
    antialias: true,
    bloom: true,
    sharpen: true,
    waterQuality: "high",
    viewDistance: "far",
    particles: "high",
    exposure: 1.1,
    contrast: 1.18,
  },
  "4k": {
    preset: "4k",
    label: "4K Ultra HD (2160p)",
    resolution: "4k",
    shadows: "2048",
    antialias: true,
    bloom: true,
    sharpen: true,
    waterQuality: "high",
    viewDistance: "far",
    particles: "high",
    exposure: 1.12,
    contrast: 1.2,
  },
};

export function detectDefaultPreset() {
  if (typeof navigator === "undefined") return "high";
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const mem = navigator.deviceMemory || 4;
  if (isMobile && mem <= 3) return "low";
  if (isMobile) return "medium";
  return "high";
}

export function getDefaultSettings() {
  const preset = detectDefaultPreset();
  return {
    ...QUALITY_PRESETS[preset],
    showFps: true,
    fpsCap: 0, // 0 = auto/uncapped, 30, 60
    adaptiveRes: false,
    fov: 62, // degrees
    sensitivity: 1.0,
  };
}

export function loadGraphicsSettings() {
  const defaults = getDefaultSettings();
  try {
    const legacyQ = localStorage.getItem("island_survivor_quality");
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      if (legacyQ && QUALITY_PRESETS[legacyQ]) {
        return { ...defaults, ...QUALITY_PRESETS[legacyQ] };
      }
      return defaults;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return defaults;
    const validPreset = QUALITY_PRESETS[parsed.preset] ? parsed.preset : defaults.preset;
    const validRes = ["auto", "720p", "1080p", "4k", "native"].includes(parsed.resolution)
      ? parsed.resolution
      : defaults.resolution;
    const validShadows = ["off", "1024", "2048"].includes(parsed.shadows)
      ? parsed.shadows
      : defaults.shadows;
    const validWater = ["fast", "high"].includes(parsed.waterQuality) ? parsed.waterQuality : defaults.waterQuality;
    const validDist = ["short", "normal", "far"].includes(parsed.viewDistance)
      ? parsed.viewDistance
      : defaults.viewDistance;
    const validParticles = ["low", "normal", "high"].includes(parsed.particles)
      ? parsed.particles
      : defaults.particles;
    const fpsCap = [0, 30, 60].includes(Number(parsed.fpsCap)) ? Number(parsed.fpsCap) : 0;
    const fov = Math.max(50, Math.min(88, Number(parsed.fov) || 62));
    const sensitivity = Math.max(0.4, Math.min(2.2, Number(parsed.sensitivity) || 1.0));
    const exposure = Math.max(0.85, Math.min(1.35, Number(parsed.exposure) || defaults.exposure));
    const contrast = Math.max(0.95, Math.min(1.35, Number(parsed.contrast) || defaults.contrast));

    return {
      preset: validPreset,
      label: QUALITY_PRESETS[validPreset].label,
      resolution: validRes,
      shadows: validShadows,
      antialias: typeof parsed.antialias === "boolean" ? parsed.antialias : defaults.antialias,
      bloom: typeof parsed.bloom === "boolean" ? parsed.bloom : defaults.bloom,
      sharpen: typeof parsed.sharpen === "boolean" ? parsed.sharpen : defaults.sharpen,
      waterQuality: validWater,
      viewDistance: validDist,
      particles: validParticles,
      showFps: typeof parsed.showFps === "boolean" ? parsed.showFps : true,
      fpsCap,
      adaptiveRes: typeof parsed.adaptiveRes === "boolean" ? parsed.adaptiveRes : false,
      fov,
      sensitivity,
      exposure,
      contrast,
    };
  } catch {
    return defaults;
  }
}

export function saveGraphicsSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    localStorage.setItem("island_survivor_quality", settings.preset === "ultra" || settings.preset === "4k" ? "high" : settings.preset);
  } catch {
    // ignore storage errors
  }
}

/**
 * Computes Babylon hardwareScalingLevel so:
 * - "720p" targets ~1280×720 pixel budget
 * - "1080p" targets full 1920×1080 pixel budget
 * - "4k" targets 3840×2160 pixel budget (safely capped at 2.5× DPR)
 * - "native" uses full devicePixelRatio (capped at 2.0× for thermal safety)
 * - "auto" adapts smoothly for mobile vs PC
 */
export function computeHardwareScalingLevel(settings) {
  const cssW = Math.max(320, window.innerWidth || 1280);
  const cssH = Math.max(240, window.innerHeight || 720);
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  let targetScale = 1.0;
  if (settings.resolution === "720p") {
    const targetPixels = 1280 * 720;
    const desiredRatio = Math.sqrt(targetPixels / (cssW * cssH));
    targetScale = Math.max(0.75, Math.min(dpr, desiredRatio));
  } else if (settings.resolution === "1080p") {
    const targetPixels = 1920 * 1080;
    const desiredRatio = Math.sqrt(targetPixels / (cssW * cssH));
    targetScale = Math.max(1.0, Math.min(Math.max(dpr, 1.5), Math.min(2.0, desiredRatio)));
    if (cssW * dpr >= 1920) {
      targetScale = Math.min(2.0, Math.max(1.0, 1920 / cssW));
    }
  } else if (settings.resolution === "4k") {
    const targetPixels = 3840 * 2160;
    const desiredRatio = Math.sqrt(targetPixels / (cssW * cssH));
    // Clamp safely so WebGL framebuffer never crashes on mobile GPUs
    const maxScale = isMobile ? 2.0 : 2.5;
    targetScale = Math.max(1.5, Math.min(maxScale, desiredRatio));
  } else if (settings.resolution === "native") {
    targetScale = Math.min(2.0, dpr);
  } else {
    // "auto"
    const cap = settings.preset === "low" ? 1.0 : isMobile ? 1.5 : 1.75;
    targetScale = Math.min(cap, dpr);
  }

  return Math.max(0.4, Math.min(1.5, 1 / targetScale));
}
