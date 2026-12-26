// Builds the lush tropical island 3D world in Babylon.js matching the 5 reference images:
// Photo 1: Turquoise shallow cove, golden-white beaches, grassy hills, submerged boulders
// Photo 2: Palm groves, feathery arching fronds, banana plants, sunlit sand shadows
// Photo 3: Twilight campfire glow, rising sparks, stars, moon, atmospheric mist
// Photo 4: Sandstone brick forts, swinging doors, torches, workbench, storage chests, grass tufts
// Photo 5: Wooden dock, repairable sailboat with billowing sail, distant Lighthouse beacon
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight.js";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight.js";
import { PointLight } from "@babylonjs/core/Lights/pointLight.js";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator.js";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import { ParticleSystem } from "@babylonjs/core/Particles/particleSystem.js";
import "@babylonjs/core/Particles/particleSystemComponent.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture.js";
import { ImageProcessingConfiguration } from "@babylonjs/core/Materials/imageProcessingConfiguration.js";
import { GlowLayer } from "@babylonjs/core/Layers/glowLayer.js";
import { DefaultRenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline.js";
import {
  CAVE_CENTER,
  DOCK_POS,
  getTerrainHeight,
  LIGHTHOUSE_ISLAND,
  MAIN_ISLAND,
  SPIT_ISLAND,
  SPRING_POS,
  WATER_LEVEL,
} from "@shared/constants.js";
import {
  createBananaLeafTexture,
  createBeachGrassTexture,
  createEmberBedTexture,
  createFlameBillboardTexture,
  createForestCanopyTexture,
  createGoldenSkyTexture,
  createIslandTerrainMaps,
  createPalmBarkTexture,
  createPalmFrondTexture,
  createRadialGlowTexture,
  createRockTexture,
  createSailTexture,
  createSandstoneTexture,
  createStratifiedCliffTexture,
  createTimberTexture,
} from "./ProceduralTextures.js";
import { createOceanShaderMaterial } from "./OceanShader.js";

export class WorldBuilder {
  constructor(scene, quality = "medium") {
    this.scene = scene;
    this.quality = quality;
    this.materials = {};
    this.nodeMeshes = new Map();
    this.structureMeshes = new Map();
    this.shadowCasters = [];
    this.campLights = [];
    this.flames = [];
    this.oceanMat = null;
    this.oceanHeightMapTex = null;
    this.sunLight = null;
    this.hemiLight = null;
    this.shadowGen = null;
    this.glowLayer = null;
    this.pipeline = null;
    this.waterQuality = quality === "low" ? 0.0 : 1.0;
    this.fogMult = 1.0;
    this.sparkEmitRate = quality === "low" ? 12 : quality === "medium" ? 20 : 28;
    this.rainMult = quality === "low" ? 0.5 : quality === "medium" ? 0.85 : 1.25;
    this.boatRoot = null;
    this.boatSail = null;
    this.lighthouseBeam = null;
    this.starSystem = null;
    this.rainSystem = null;
    this.skyDome = null;
    this.sunDisc = null;
    this.sunHalo = null;
    this.sunRays = null;
    this.godRayGroup = null;
    this.godRayShafts = [];
    this.godRayMat = null;
    this.sunRaysMat = null;
    this.moonDisc = null;
    this.buildGhost = null;
    this.sparkTex = null;
    this.smokeTex = null;
  }

  _addShadowCaster(mesh) {
    if (!mesh) return;
    this.shadowCasters.push(mesh);
    if (this.shadowGen) {
      try { this.shadowGen.addShadowCaster(mesh); } catch {}
    }
  }

  applyGraphicsSettings(settings, camera) {
    if (!settings) return;
    this.quality = settings.preset === "ultra" ? "high" : settings.preset;
    this.waterQuality = settings.waterQuality === "high" ? 1.0 : 0.0;
    this.fogMult = settings.viewDistance === "far" ? 0.68 : settings.viewDistance === "short" ? 1.5 : 1.0;
    this.sparkEmitRate = settings.particles === "low" ? 10 : settings.particles === "normal" ? 20 : 32;
    this.rainMult = settings.particles === "low" ? 0.45 : settings.particles === "normal" ? 0.9 : 1.35;

    // Live image processing (ACES Filmic tone mapping)
    const ipc = this.scene.imageProcessingConfiguration;
    ipc.toneMappingEnabled = true;
    ipc.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
    ipc.exposure = settings.exposure ?? 1.08;
    ipc.contrast = settings.contrast ?? 1.14;

    // Camera FOV & view distance (1 km full ratio map support)
    if (camera) {
      camera.fov = ((settings.fov || 62) * Math.PI) / 180;
      camera.maxZ = settings.viewDistance === "far" ? 1850 : settings.viewDistance === "short" ? 950 : 1400;
    }

    // Live shadows (Off / 1024 / 2048)
    const desiredSize = settings.shadows === "2048" ? 2048 : settings.shadows === "1024" ? 1024 : 0;
    const currentSize = this.shadowGen ? this.shadowGen.getShadowMap()?.getSize()?.width || 0 : 0;
    if (desiredSize === 0 && this.shadowGen) {
      this.shadowGen.dispose();
      this.shadowGen = null;
    } else if (desiredSize > 0 && desiredSize !== currentSize && this.sunLight) {
      if (this.shadowGen) this.shadowGen.dispose();
      this.shadowGen = new ShadowGenerator(desiredSize, this.sunLight);
      this.shadowGen.useBlurExponentialShadowMap = true;
      this.shadowGen.useKernelBlur = true;
      this.shadowGen.blurKernel = desiredSize >= 2048 ? 28 : 20;
      this.shadowGen.darkness = 0.36;
      this.shadowGen.frustumEdgeFalloff = 0.25;
      this.shadowGen.bias = 0.0009;
      this.shadowGen.normalBias = 0.025;
      for (const m of this.shadowCasters) {
        if (m && !m.isDisposed()) {
          try { this.shadowGen.addShadowCaster(m); } catch {}
        }
      }
    }

    // Live GlowLayer for fire, torches, cave crystals & lighthouse beacon
    if (settings.bloom) {
      if (!this.glowLayer) {
        try {
          this.glowLayer = new GlowLayer("islandGlow", this.scene, {
            mainTextureFixedSize: 256,
            blurKernelSize: 24,
          });
          this.glowLayer.intensity = 0.42;
        } catch {
          this.glowLayer = null;
        }
      }
      if (this.glowLayer) this.glowLayer.isEnabled = true;
    } else if (this.glowLayer) {
      this.glowLayer.isEnabled = false;
    }

    // Live post-processing pipeline (FXAA, Bloom, Sharpen)
    if (camera) {
      const wantPipe = Boolean(settings.antialias || settings.bloom || settings.sharpen);
      if (wantPipe && !this.pipeline) {
        try {
          this.pipeline = new DefaultRenderingPipeline("islandPipeline", true, this.scene, [camera]);
          this.pipeline.samples = settings.preset === "ultra" ? 4 : 1;
          this.pipeline.imageProcessingEnabled = false; // managed directly on scene IPC
        } catch {
          this.pipeline = null;
        }
      }
      if (this.pipeline) {
        this.pipeline.fxaaEnabled = Boolean(settings.antialias);
        this.pipeline.bloomEnabled = Boolean(settings.bloom);
        this.pipeline.bloomThreshold = 0.82;
        this.pipeline.bloomWeight = settings.preset === "ultra" ? 0.24 : 0.16;
        this.pipeline.bloomKernel = 32;
        this.pipeline.sharpenEnabled = Boolean(settings.sharpen);
        if (this.pipeline.sharpen) {
          this.pipeline.sharpen.edgeAmount = settings.preset === "ultra" ? 0.22 : 0.14;
          this.pipeline.sharpen.colorAmount = 1.0;
        }
      }
    }

    // Update ocean water quality uniform immediately
    if (this.oceanMat) {
      this.oceanMat.setFloat("uWaterQuality", this.waterQuality);
    }

    // Update live campfire/torch particle emit rates
    this.structureMeshes.forEach((entry) => {
      if (entry.particles && entry.fireGroup?.isEnabled()) {
        entry.particles.emitRate = this.sparkEmitRate;
      }
    });
  }

  buildBaseWorld() {
    this._createLightingAndSky();
    this._createMaterials();
    this._createTerrain();
    this._createOceanAndFoam();
    this._createDramaticLandmarks();
    this._createCaveLandmark();
    this._createDock();
    this._createSailboat();
    this._createLighthouse();
    this._createForestAndGrass();
    this._createRainSystem();
    this._createBuildGhost();
  }

  _createSparkTexture() {
    const tex = new DynamicTexture("sparkTex", { width: 64, height: 64 }, this.scene, false);
    const ctx = tex.getContext();
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, "rgba(255,250,210,1)");
    grad.addColorStop(0.35, "rgba(255,165,55,0.9)");
    grad.addColorStop(0.75, "rgba(255,80,15,0.35)");
    grad.addColorStop(1, "rgba(255,40,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    tex.hasAlpha = true;
    tex.update();
    return tex;
  }

  _createSmokeTexture() {
    const tex = new DynamicTexture("smokeTex", { width: 64, height: 64 }, this.scene, false);
    const ctx = tex.getContext();
    const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, "rgba(215,208,198,0.52)");
    grad.addColorStop(0.55, "rgba(170,165,158,0.22)");
    grad.addColorStop(1, "rgba(120,120,120,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    tex.hasAlpha = true;
    tex.update();
    return tex;
  }

  _createGodRays(scene) {
    // 1. Soft radial Golden Sun Burst texture (lightweight 256×256)
    const burstTex = new DynamicTexture("sunBurstTex", { width: 256, height: 256 }, scene, false);
    const bctx = burstTex.getContext();
    bctx.clearRect(0, 0, 256, 256);
    bctx.save();
    bctx.translate(128, 128);
    const rayCount = 12;
    for (let i = 0; i < rayCount; i++) {
      bctx.save();
      bctx.rotate((i / rayCount) * Math.PI * 2);
      const rg = bctx.createLinearGradient(0, 0, 0, -124);
      const peak = i % 2 === 0 ? 0.34 : 0.18;
      rg.addColorStop(0, `rgba(255,238,185,${peak})`);
      rg.addColorStop(0.45, `rgba(255,208,125,${peak * 0.45})`);
      rg.addColorStop(1, "rgba(255,190,100,0)");
      bctx.fillStyle = rg;
      bctx.beginPath();
      bctx.moveTo(-4, -6);
      bctx.lineTo(4, -6);
      bctx.lineTo(i % 2 === 0 ? 20 : 12, -124);
      bctx.lineTo(i % 2 === 0 ? -20 : -12, -124);
      bctx.closePath();
      bctx.fill();
      bctx.restore();
    }
    bctx.restore();
    burstTex.hasAlpha = true;
    burstTex.update();

    this.sunRays = MeshBuilder.CreatePlane("sunGoldenRays", { size: 138 }, scene);
    this.sunRays.billboardMode = 7;
    this.sunRaysMat = new StandardMaterial("sunRaysMat", scene);
    this.sunRaysMat.diffuseTexture = burstTex;
    this.sunRaysMat.emissiveTexture = burstTex;
    this.sunRaysMat.useAlphaFromDiffuseTexture = true;
    this.sunRaysMat.disableLighting = true;
    this.sunRaysMat.fogEnabled = false;
    this.sunRaysMat.alphaMode = 2; // BLENDMODE_ADD
    this.sunRaysMat.disableDepthWrite = true;
    this.sunRaysMat.alpha = 0.55;
    this.sunRays.material = this.sunRaysMat;
    this.sunRays.isPickable = false;

    // 2. Diagonal atmospheric God Ray shafts drifting across the island canopy
    const shaftTex = new DynamicTexture("godRayShaftTex", { width: 128, height: 256 }, scene, false);
    const sctx = shaftTex.getContext();
    sctx.clearRect(0, 0, 128, 256);
    const vg = sctx.createLinearGradient(0, 0, 0, 256);
    vg.addColorStop(0, "rgba(255,232,168,0.0)");
    vg.addColorStop(0.18, "rgba(255,224,148,0.68)");
    vg.addColorStop(0.6, "rgba(255,204,120,0.34)");
    vg.addColorStop(1, "rgba(255,190,100,0.0)");
    sctx.fillStyle = vg;
    sctx.fillRect(0, 0, 128, 256);
    // Soft horizontal feather mask
    sctx.globalCompositeOperation = "destination-in";
    const hg = sctx.createLinearGradient(0, 0, 128, 0);
    hg.addColorStop(0, "rgba(255,255,255,0)");
    hg.addColorStop(0.35, "rgba(255,255,255,1)");
    hg.addColorStop(0.65, "rgba(255,255,255,1)");
    hg.addColorStop(1, "rgba(255,255,255,0)");
    sctx.fillStyle = hg;
    sctx.fillRect(0, 0, 128, 256);
    shaftTex.hasAlpha = true;
    shaftTex.update();

    this.godRayMat = new StandardMaterial("godRayShaftMat", scene);
    this.godRayMat.diffuseTexture = shaftTex;
    this.godRayMat.emissiveTexture = shaftTex;
    this.godRayMat.useAlphaFromDiffuseTexture = true;
    this.godRayMat.disableLighting = true;
    this.godRayMat.fogEnabled = false;
    this.godRayMat.backFaceCulling = false;
    this.godRayMat.alphaMode = 2; // BLENDMODE_ADD
    this.godRayMat.disableDepthWrite = true;
    this.godRayMat.alpha = 0.14;

    this.godRayGroup = new TransformNode("godRayGroup", scene);
    this.godRayShafts = [];
    const layout = [
      { ox: -22, oz: -10, w: 12, h: 68, tilt: 0.42 },
      { ox: -4, oz: -16, w: 15, h: 76, tilt: 0.39 },
      { ox: 14, oz: -6, w: 11, h: 64, tilt: 0.45 },
      { ox: -12, oz: 12, w: 13, h: 72, tilt: 0.4 },
      { ox: 8, oz: 16, w: 10, h: 62, tilt: 0.44 },
      { ox: 26, oz: 6, w: 14, h: 74, tilt: 0.41 },
    ];
    for (let i = 0; i < layout.length; i++) {
      const s = layout[i];
      const shaft = MeshBuilder.CreatePlane(`godRay_${i}`, { width: s.w, height: s.h }, scene);
      shaft.position.set(s.ox, 28, s.oz);
      shaft.rotation.z = s.tilt;
      shaft.rotation.y = (i * 0.55) - 0.8;
      shaft.material = this.godRayMat;
      shaft.isPickable = false;
      shaft.parent = this.godRayGroup;
      this.godRayShafts.push({ mesh: shaft, phase: i * 1.15, baseX: s.ox, baseZ: s.oz, baseTilt: s.tilt });
    }
  }

  _createLightingAndSky() {
    const scene = this.scene;
    // Cinematic ACES Filmic tone mapping (lightweight on mobile, huge photorealism boost!)
    scene.imageProcessingConfiguration.toneMappingEnabled = true;
    scene.imageProcessingConfiguration.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
    scene.imageProcessingConfiguration.exposure = 1.08;
    scene.imageProcessingConfiguration.contrast = 1.12;

    scene.clearColor = new Color4(0.84, 0.85, 0.82, 1);
    scene.fogMode = 2; // EXP2 golden atmospheric mist (Photo 1 & 3!)
    scene.fogDensity = 0.0044;
    scene.fogColor = new Color3(0.84, 0.83, 0.77);

    // Soft sky-bounce hemisphere lighting (no harsh black shadows!)
    this.hemiLight = new HemisphericLight("hemi", new Vector3(0.15, 1, 0.1), scene);
    this.hemiLight.intensity = 0.92;
    this.hemiLight.diffuse = new Color3(0.86, 0.91, 0.96);
    this.hemiLight.groundColor = new Color3(0.36, 0.34, 0.28);

    // Warm golden-hour directional sunlight (Photo 1, 3, 5!)
    this.sunLight = new DirectionalLight("sun", new Vector3(-0.72, -0.52, 0.45), scene);
    this.sunLight.position = new Vector3(68, 52, -46);
    this.sunLight.intensity = 1.85;
    this.sunLight.diffuse = new Color3(1.0, 0.91, 0.74);
    this.sunLight.specular = new Color3(1.0, 0.92, 0.76);

    if (this.quality !== "low") {
      const mapSize = this.quality === "high" ? 2048 : 1024;
      this.shadowGen = new ShadowGenerator(mapSize, this.sunLight);
      this.shadowGen.useBlurExponentialShadowMap = true;
      this.shadowGen.useKernelBlur = true;
      this.shadowGen.blurKernel = mapSize >= 2048 ? 28 : 20;
      this.shadowGen.darkness = 0.36;
      this.shadowGen.frustumEdgeFalloff = 0.25;
      this.shadowGen.bias = 0.0009;
      this.shadowGen.normalBias = 0.025;
    }

    // Painted tropical sky dome sized for full 1 km × 1 km world
    this.skyDome = MeshBuilder.CreateSphere("skyDome", { diameter: 1600, segments: 24 }, scene);
    const skyMat = new StandardMaterial("skyMat", scene);
    skyMat.backFaceCulling = false;
    skyMat.disableLighting = true;
    skyMat.fogEnabled = false;
    skyMat.emissiveColor = Color3.Black();
    skyMat.emissiveTexture = createGoldenSkyTexture(scene);
    this.skyDome.material = skyMat;
    this.skyDome.isPickable = false;

    // Bright warm sun disc + soft atmospheric scattering halo (Photo 1!)
    this.sunDisc = MeshBuilder.CreateSphere("sunDisc", { diameter: 14, segments: 12 }, scene);
    const sunMat = new StandardMaterial("sunMat", scene);
    sunMat.disableLighting = true;
    sunMat.emissiveColor = new Color3(1.0, 0.94, 0.78);
    this.sunDisc.material = sunMat;
    this.sunDisc.isPickable = false;

    this.sunHalo = MeshBuilder.CreatePlane("sunHalo", { size: 78 }, scene);
    this.sunHalo.billboardMode = 7;
    const haloMat = new StandardMaterial("sunHaloMat", scene);
    haloMat.diffuseTexture = createRadialGlowTexture(scene, "rgba(255,232,182,0.82)", "rgba(255,214,150,0)");
    haloMat.emissiveTexture = haloMat.diffuseTexture;
    haloMat.useAlphaFromDiffuseTexture = true;
    haloMat.disableLighting = true;
    haloMat.alpha = 0.85;
    this.sunHalo.material = haloMat;
    this.sunHalo.isPickable = false;

    // Mobile-friendly Golden Rays (radial sun burst) & diagonal God Ray shafts
    this._createGodRays(scene);

    this.moonDisc = MeshBuilder.CreateSphere("moonDisc", { diameter: 10, segments: 12 }, scene);
    const moonMat = new StandardMaterial("moonMat", scene);
    moonMat.disableLighting = true;
    moonMat.emissiveColor = new Color3(0.86, 0.91, 1.0);
    this.moonDisc.material = moonMat;
    this.moonDisc.isPickable = false;

    // Star field dome for night scenes
    const starPositions = [];
    for (let i = 0; i < 220; i++) {
      const a = Math.random() * Math.PI * 2;
      const elev = 0.15 + Math.random() * 1.35;
      const r = 185;
      starPositions.push(
        Math.cos(a) * Math.cos(elev) * r,
        Math.sin(elev) * r,
        Math.sin(a) * Math.cos(elev) * r
      );
    }
    this.starSystem = new Mesh("stars", scene);
    this.starSystem.setVerticesData("position", starPositions);
    const starMat = new StandardMaterial("starMat", scene);
    starMat.disableLighting = true;
    starMat.emissiveColor = new Color3(0.95, 0.97, 1.0);
    starMat.pointsCloud = true;
    starMat.pointSize = 2.4;
    starMat.alpha = 0;
    this.starSystem.material = starMat;
    this.starSystem.isPickable = false;

    this.sparkTex = this._createSparkTexture();
    this.smokeTex = this._createSmokeTexture();
  }

  _createMaterials() {
    const s = this.scene;

    const sandstoneMat = new StandardMaterial("sandstoneMat", s);
    sandstoneMat.diffuseTexture = createSandstoneTexture(s);
    sandstoneMat.specularColor = new Color3(0.08, 0.07, 0.05);
    this.materials.sandstone = sandstoneMat;

    const timberMat = new StandardMaterial("timberMat", s);
    timberMat.diffuseTexture = createTimberTexture(s);
    timberMat.specularColor = new Color3(0.09, 0.07, 0.05);
    this.materials.timber = timberMat;

    const darkTimberMat = new StandardMaterial("darkTimberMat", s);
    darkTimberMat.diffuseTexture = createTimberTexture(s);
    darkTimberMat.diffuseColor = new Color3(0.72, 0.62, 0.5);
    darkTimberMat.specularColor = new Color3(0.06, 0.05, 0.04);
    this.materials.darkTimber = darkTimberMat;

    const palmBarkMat = new StandardMaterial("palmBarkMat", s);
    palmBarkMat.diffuseTexture = createPalmBarkTexture(s);
    palmBarkMat.specularColor = new Color3(0.04, 0.04, 0.03);
    this.materials.palmBark = palmBarkMat;

    const frondMat = new StandardMaterial("frondMat", s);
    frondMat.diffuseTexture = createPalmFrondTexture(s);
    frondMat.diffuseTexture.hasAlpha = true;
    frondMat.useAlphaFromDiffuseTexture = true;
    frondMat.backFaceCulling = false;
    frondMat.specularColor = new Color3(0.24, 0.28, 0.08);
    frondMat.emissiveColor = new Color3(0.08, 0.13, 0.03); // backlit leaf translucency
    this.materials.frond = frondMat;

    const leafMat = new StandardMaterial("leafMat", s);
    leafMat.diffuseColor = new Color3(0.18, 0.34, 0.14);
    leafMat.backFaceCulling = false;
    leafMat.specularColor = new Color3(0.12, 0.16, 0.05);
    leafMat.emissiveColor = new Color3(0.06, 0.11, 0.025);
    this.materials.leaf = leafMat;

    const bananaMat = new StandardMaterial("bananaMat", s);
    bananaMat.diffuseTexture = createBananaLeafTexture(s);
    bananaMat.diffuseTexture.hasAlpha = true;
    bananaMat.useAlphaFromDiffuseTexture = true;
    bananaMat.backFaceCulling = false;
    bananaMat.specularColor = new Color3(0.28, 0.34, 0.12);
    bananaMat.emissiveColor = new Color3(0.09, 0.15, 0.03);
    this.materials.banana = bananaMat;

    const rockMat = new StandardMaterial("rockMat", s);
    rockMat.diffuseTexture = createRockTexture(s);
    rockMat.specularColor = new Color3(0.12, 0.11, 0.09);
    this.materials.rock = rockMat;

    const cliffMat = new StandardMaterial("cliffMat", s);
    cliffMat.diffuseTexture = createStratifiedCliffTexture(s);
    cliffMat.specularColor = new Color3(0.08, 0.07, 0.06);
    this.materials.cliff = cliffMat;

    const canopyMat = new StandardMaterial("canopyMat", s);
    canopyMat.diffuseTexture = createForestCanopyTexture(s);
    canopyMat.diffuseTexture.hasAlpha = true;
    canopyMat.useAlphaFromDiffuseTexture = true;
    canopyMat.backFaceCulling = false;
    canopyMat.specularColor = new Color3(0.08, 0.11, 0.03);
    canopyMat.emissiveColor = new Color3(0.05, 0.09, 0.02);
    this.materials.canopy = canopyMat;

    const beachGrassMat = new StandardMaterial("beachGrassMat", s);
    beachGrassMat.diffuseTexture = createBeachGrassTexture(s);
    beachGrassMat.useAlphaFromDiffuseTexture = true;
    beachGrassMat.backFaceCulling = false;
    beachGrassMat.specularColor = Color3.Black();
    this.materials.beachGrass = beachGrassMat;

    const flameBillMat = new StandardMaterial("flameBillMat", s);
    flameBillMat.diffuseTexture = createFlameBillboardTexture(s);
    flameBillMat.emissiveTexture = flameBillMat.diffuseTexture;
    flameBillMat.useAlphaFromDiffuseTexture = true;
    flameBillMat.disableLighting = true;
    flameBillMat.backFaceCulling = false;
    this.materials.flameBill = flameBillMat;

    const emberMat = new StandardMaterial("emberMat", s);
    emberMat.diffuseTexture = createEmberBedTexture(s);
    emberMat.emissiveTexture = emberMat.diffuseTexture;
    emberMat.emissiveColor = new Color3(0.85, 0.42, 0.14);
    this.materials.ember = emberMat;

    const fireGlowMat = new StandardMaterial("fireGlowMat", s);
    fireGlowMat.diffuseTexture = createRadialGlowTexture(s, "rgba(255,165,65,0.68)", "rgba(255,95,10,0)");
    fireGlowMat.emissiveTexture = fireGlowMat.diffuseTexture;
    fireGlowMat.useAlphaFromDiffuseTexture = true;
    fireGlowMat.disableLighting = true;
    fireGlowMat.alpha = 0.72;
    this.materials.fireGlow = fireGlowMat;

    const ironMat = new StandardMaterial("ironMat", s);
    ironMat.diffuseColor = new Color3(0.29, 0.34, 0.39);
    ironMat.specularColor = new Color3(0.55, 0.58, 0.65);
    this.materials.iron = ironMat;

    const crystalMat = new StandardMaterial("crystalMat", s);
    crystalMat.diffuseColor = new Color3(0.3, 0.85, 0.95);
    crystalMat.emissiveColor = new Color3(0.12, 0.48, 0.62);
    crystalMat.specularColor = new Color3(0.9, 0.98, 1.0);
    this.materials.crystal = crystalMat;

    const berryMat = new StandardMaterial("berryMat", s);
    berryMat.diffuseColor = new Color3(0.76, 0.18, 0.22);
    berryMat.specularColor = new Color3(0.3, 0.2, 0.2);
    this.materials.berry = berryMat;

    const coconutMat = new StandardMaterial("coconutMat", s);
    coconutMat.diffuseColor = new Color3(0.38, 0.25, 0.14);
    this.materials.coconut = coconutMat;

    const flameMat = new StandardMaterial("flameMat", s);
    flameMat.disableLighting = true;
    flameMat.emissiveColor = new Color3(1.0, 0.62, 0.14);
    flameMat.alpha = 0.92;
    this.materials.flame = flameMat;

    const flameInnerMat = new StandardMaterial("flameInnerMat", s);
    flameInnerMat.disableLighting = true;
    flameInnerMat.emissiveColor = new Color3(1.0, 0.92, 0.45);
    this.materials.flameInner = flameInnerMat;

    const sailMat = new StandardMaterial("sailMat", s);
    sailMat.diffuseTexture = createSailTexture(s);
    sailMat.backFaceCulling = false;
    sailMat.specularColor = new Color3(0.05, 0.05, 0.05);
    this.materials.sail = sailMat;

    const springMat = new StandardMaterial("springMat", s);
    springMat.diffuseColor = new Color3(0.18, 0.72, 0.86);
    springMat.emissiveColor = new Color3(0.05, 0.22, 0.28);
    springMat.alpha = 0.82;
    springMat.specularColor = new Color3(0.9, 0.95, 1.0);
    this.materials.spring = springMat;
  }

  _createTerrain() {
    const size = 1000; // Full 1 km × 1 km (1000m × 1000m) tropical archipelago map
    const segs = this.quality === "low" ? 112 : 164;
    const positions = [];
    const indices = [];
    const uvs = [];

    for (let z = 0; z <= segs; z++) {
      const vz = (z / segs - 0.5) * size;
      for (let x = 0; x <= segs; x++) {
        const vx = (x / segs - 0.5) * size;
        const h = getTerrainHeight(vx, vz);
        positions.push(vx, h, vz);
        uvs.push(x / segs, z / segs);
      }
    }

    const row = segs + 1;
    for (let z = 0; z < segs; z++) {
      for (let x = 0; x < segs; x++) {
        const a = z * row + x;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;
        indices.push(a, b, c);
        indices.push(b, d, c);
      }
    }

    const normals = [];
    VertexData.ComputeNormals(positions, indices, normals);
    for (let i = 1; i < normals.length; i += 3) {
      if (normals[i] < 0) {
        normals[i - 1] = -normals[i - 1];
        normals[i] = -normals[i];
        normals[i + 1] = -normals[i + 1];
      }
    }

    const mesh = new Mesh("terrain", this.scene);
    const vd = new VertexData();
    vd.positions = positions;
    vd.indices = indices;
    vd.normals = normals;
    vd.uvs = uvs;
    vd.applyToMesh(mesh);

    // Baked slope-splatted albedo (cliffs, wet sand, ivory beach, olive moss) + bump + ocean heightmap
    const maps = createIslandTerrainMaps(this.scene, size, getTerrainHeight, this.quality);
    this.oceanHeightMapTex = maps.heightMapTex;

    const mat = new StandardMaterial("terrainMat", this.scene);
    mat.diffuseTexture = maps.albedoTex;
    mat.bumpTexture = maps.bumpTex;
    mat.bumpTexture.level = 0.55;
    mat.diffuseColor = new Color3(1, 1, 1);
    mat.specularColor = new Color3(0.08, 0.08, 0.07);
    mat.backFaceCulling = false;
    mesh.material = mat;
    mesh.receiveShadows = true;
    mesh.freezeWorldMatrix();
    this.terrainMesh = mesh;

    // Scatter natural coastal boulders & submerged reef rocks
    const rockCoords = [
      [26, -42], [18, -50], [-42, 32], [-50, 20], [58, 12], [48, -18],
      [34, 48], [-16, -48], [-48, -42], [62, 38], [2, -52], [42, -32],
      [-28, -28], [22, 38], [-12, 46], [52, 24], [38, -22], [-34, 44],
      [74, 24], [-68, 42], [68, -42], [-58, -58], [82, 54], [-86, -62],
    ];
    rockCoords.forEach(([rx, rz], i) => {
      const h = getTerrainHeight(rx, rz);
      const boulder = MeshBuilder.CreatePolyhedron(`seaRock_${i}`, {
        type: 2,
        size: 0.9 + (i % 4) * 0.48,
      }, this.scene);
      boulder.scaling = new Vector3(1.25, 0.58 + (i % 2) * 0.16, 1.05);
      boulder.position.set(rx, h + 0.18, rz);
      boulder.rotation.set(0.1 * (i % 3), i * 1.15, 0.08);
      boulder.material = i % 2 === 0 ? this.materials.cliff : this.materials.rock;
      boulder.freezeWorldMatrix();
      boulder.isPickable = false;
    });
  }

  _createOceanAndFoam() {
    // High-craft single-pass GLSL reef ocean matching the full 1 km (1000m) terrain
    const sub = this.quality === "low" ? 32 : 56;
    const water = MeshBuilder.CreateGround("ocean", { width: 1500, height: 1500, subdivisions: sub }, this.scene);
    water.position.y = WATER_LEVEL;
    this.oceanMat = createOceanShaderMaterial(this.scene, this.oceanHeightMapTex, 1000);
    water.material = this.oceanMat;
    water.isPickable = false;
    this.waterMesh = water;
  }

  _createDramaticLandmarks() {
    // 1. Iconic distant misty volcanic mountain peak behind the cove
    const peakRoot = new TransformNode("volcanicPeak", this.scene);
    peakRoot.position.set(-106, -3.0, 128);

    const pSegs = 28;
    const pSize = 128;
    const pPos = [], pIdx = [], pUv = [];
    for (let z = 0; z <= pSegs; z++) {
      const vz = (z / pSegs - 0.5) * pSize;
      for (let x = 0; x <= pSegs; x++) {
        const vx = (x / pSegs - 0.5) * pSize;
        const d = Math.hypot(vx, vz) / (pSize * 0.48);
        const ridge = Math.sin(vx * 0.075) * Math.cos(vz * 0.065) * 6.5 + Math.cos((vx + vz) * 0.14) * 2.5;
        const cone = Math.max(0, 1 - d);
        const h = Math.pow(cone, 1.45) * 46 + ridge * cone * 0.85 - 1.0;
        pPos.push(vx, h, vz);
        pUv.push(x / pSegs, z / pSegs);
      }
    }
    const prow = pSegs + 1;
    for (let z = 0; z < pSegs; z++) {
      for (let x = 0; x < pSegs; x++) {
        const a = z * prow + x;
        pIdx.push(a, a + 1, a + prow, a + 1, a + prow + 1, a + prow);
      }
    }
    const pNorm = [];
    VertexData.ComputeNormals(pPos, pIdx, pNorm);
    const peakMesh = new Mesh("peakMesh", this.scene);
    const pvd = new VertexData();
    pvd.positions = pPos; pvd.indices = pIdx; pvd.normals = pNorm; pvd.uvs = pUv;
    pvd.applyToMesh(peakMesh);
    const peakMat = new StandardMaterial("peakMat", this.scene);
    peakMat.diffuseTexture = this.materials.cliff.diffuseTexture;
    peakMat.diffuseColor = new Color3(0.56, 0.64, 0.48);
    peakMat.specularColor = Color3.Black();
    peakMat.backFaceCulling = false;
    peakMesh.material = peakMat;
    peakMesh.parent = peakRoot;
    peakMesh.isPickable = false;
    peakMesh.freezeWorldMatrix();

    // 2. Sculpted leaning coastal sea-stack rock & rugged shoreline cliffs (exact silhouette of Photo 1 & 5!)
    const stacks = [
      { x: 46, z: 16, sx: 4.8, sy: 6.2, sz: 3.4, rx: 0.1, ry: 0.5, rz: -0.48 },
      { x: -34, z: 12, sx: 6.5, sy: 9.2, sz: 5.2, rx: 0.05, ry: 0.2, rz: 0.12 },
      { x: -16, z: 32, sx: 8.5, sy: 7.4, sz: 5.8, rx: -0.05, ry: 0.8, rz: 0.08 },
      { x: -40, z: 24, sx: 6.2, sy: 8.5, sz: 5.0, rx: 0.04, ry: -0.4, rz: -0.1 },
      { x: 38, z: -26, sx: 3.2, sy: 2.2, sz: 2.6, rx: 0.1, ry: 1.2, rz: 0.25 },
      { x: 18, z: 42, sx: 4.5, sy: 3.6, sz: 3.4, rx: 0.0, ry: 0.6, rz: -0.2 },
    ];
    stacks.forEach((s, i) => {
      const h = getTerrainHeight(s.x, s.z);
      const slab = MeshBuilder.CreatePolyhedron(`cliffStack_${i}`, { type: 2, size: 1.0 }, this.scene);
      slab.scaling.set(s.sx, s.sy, s.sz);
      slab.position.set(s.x, h + s.sy * 0.28, s.z);
      slab.rotation.set(s.rx, s.ry, s.rz);
      slab.material = this.materials.cliff;
      slab.receiveShadows = true;
      slab.isPickable = false;
      slab.freezeWorldMatrix();
    });
  }

  _createCaveLandmark() {
    const caveRoot = new TransformNode("caveLandmark", this.scene);
    const cy = getTerrainHeight(CAVE_CENTER.x, CAVE_CENTER.z);
    caveRoot.position.set(CAVE_CENTER.x, cy - 1.2, CAVE_CENTER.z);

    // Sculpted rocky cavern arch
    const archConfigs = [
      [-4.8, 2.2, 0, 2.6, 5.2, 4.4],
      [4.8, 2.2, 0, 2.6, 5.2, 4.4],
      [0, 5.6, 1.2, 7.6, 3.0, 5.6],
      [-2.2, 3.0, 5.2, 4.4, 5.4, 2.8],
      [2.2, 3.0, 5.2, 4.4, 5.4, 2.8],
    ];
    archConfigs.forEach(([x, y, z, sx, sy, sz], i) => {
      const slab = MeshBuilder.CreatePolyhedron(`caveRock_${i}`, { type: 2, size: 1.0 }, this.scene);
      slab.scaling.set(sx, sy, sz);
      slab.position.set(x, y, z);
      slab.rotation.set(i * 0.2, i * 0.7, 0);
      slab.material = this.materials.rock;
      slab.parent = caveRoot;
      slab.freezeWorldMatrix();
    });

    // Subtle mystic cyan crystal lantern glow inside cave
    const caveGlow = new PointLight("caveGlow", new Vector3(CAVE_CENTER.x, cy + 2.2, CAVE_CENTER.z + 1.5), this.scene);
    caveGlow.diffuse = new Color3(0.35, 0.85, 1.0);
    caveGlow.intensity = 1.6;
    caveGlow.range = 16;
  }

  _createDock() {
    const dock = new TransformNode("woodenDock", this.scene);
    const baseY = WATER_LEVEL + 0.52;
    dock.position.set(DOCK_POS.x, 0, DOCK_POS.z);
    dock.rotation.y = -0.3;

    // Walkway planks reaching solidly from golden beach sand out into deep cove water
    for (let i = 0; i < 18; i++) {
      const plank = MeshBuilder.CreateBox(`dockPlank_${i}`, { width: 3.4, height: 0.14, depth: 0.8 }, this.scene);
      plank.position.set(0, baseY, 9.6 - i * 0.9);
      plank.material = this.materials.timber;
      plank.receiveShadows = true;
      plank.parent = dock;
    }

    // Pilings anchored down into seabed & beach sand
    for (let i = 0; i < 6; i++) {
      const pz = 9.0 - i * 2.9;
      [-1.55, 1.55].forEach((px, side) => {
        const post = MeshBuilder.CreateCylinder(`dockPost_${i}_${side}`, { diameter: 0.28, height: 3.8 }, this.scene);
        post.position.set(px, baseY - 0.9, pz);
        post.material = this.materials.darkTimber;
        post.parent = dock;
      });
    }

    // Warm dock lantern post
    const lantern = MeshBuilder.CreateSphere("dockLantern", { diameter: 0.32, segments: 8 }, this.scene);
    lantern.position.set(1.55, baseY + 1.25, -5.8);
    lantern.material = this.materials.flameInner;
    lantern.parent = dock;
    const lp = new PointLight("dockLight", new Vector3(DOCK_POS.x + 1.5, baseY + 1.5, DOCK_POS.z - 5.8), this.scene);
    lp.diffuse = new Color3(1.0, 0.72, 0.35);
    lp.intensity = 1.2;
    lp.range = 14;
    this.campLights.push({ light: lp, base: 1.2 });
  }

  _createSailboat() {
    const root = new TransformNode("sailboat", this.scene);
    root.position.set(DOCK_POS.x + 5.5, WATER_LEVEL, DOCK_POS.z - 9.0);
    root.rotation.y = -0.65;

    // 1. ORIGINAL WOODEN SAILBOAT
    const boatGroup = new TransformNode("originalBoatGroup", this.scene);
    boatGroup.parent = root;

    [-1.4, -0.7, 0, 0.7, 1.4].forEach((lx, i) => {
      const log = MeshBuilder.CreateCylinder(`raftLog_${i}`, { diameter: 0.48, height: 6.4 }, this.scene);
      log.rotation.x = Math.PI / 2;
      log.position.set(lx, 0.12, 0);
      log.material = this.materials.darkTimber;
      log.parent = boatGroup;
    });

    const deck = MeshBuilder.CreateBox("raftDeck", { width: 3.5, height: 0.22, depth: 6.2 }, this.scene);
    deck.position.y = 0.44;
    deck.material = this.materials.timber;
    deck.receiveShadows = true;
    deck.parent = boatGroup;

    const cabin = MeshBuilder.CreateBox("raftCabin", { width: 2.9, height: 0.85, depth: 2.0 }, this.scene);
    cabin.position.set(0, 0.92, -1.9);
    cabin.material = this.materials.darkTimber;
    cabin.parent = boatGroup;

    [[-1.6, 2.7], [1.6, 2.7], [-1.6, 0.2], [1.6, 0.2], [-1.5, -2.7], [1.5, -2.7]].forEach(([px, pz], i) => {
      const p = MeshBuilder.CreateCylinder(`railP_${i}`, { diameter: 0.14, height: 1.0 }, this.scene);
      p.position.set(px, 1.0, pz);
      p.material = this.materials.darkTimber;
      p.parent = boatGroup;
    });

    const mast = MeshBuilder.CreateCylinder("mast", { diameter: 0.22, height: 6.2 }, this.scene);
    mast.position.set(0, 3.4, 0.6);
    mast.material = this.materials.darkTimber;
    mast.parent = boatGroup;

    const boom = MeshBuilder.CreateCylinder("boom", { diameter: 0.12, height: 3.6 }, this.scene);
    boom.rotation.z = Math.PI / 2;
    boom.position.set(0, 5.4, 0.82);
    boom.material = this.materials.darkTimber;
    boom.parent = boatGroup;

    const sail = MeshBuilder.CreatePlane("boatSail", { width: 3.3, height: 3.2 }, this.scene);
    sail.position.set(0, 3.8, 0.9);
    sail.material = this.materials.sail;
    sail.parent = boatGroup;
    this.boatSail = sail;

    const fm = new StandardMaterial("flagMat", this.scene);
    fm.diffuseColor = new Color3(0.84, 0.19, 0.15);
    const flag = MeshBuilder.CreateBox("mastFlag", { width: 0.06, height: 0.45, depth: 1.0 }, this.scene);
    flag.position.set(0, 6.25, 0.15);
    flag.material = fm;
    flag.parent = boatGroup;

    const sternLight = MeshBuilder.CreateSphere("boatLantern", { diameter: 0.26 }, this.scene);
    sternLight.position.set(0, 1.7, -2.85);
    sternLight.material = this.materials.flameInner;
    sternLight.parent = boatGroup;

    const crate = MeshBuilder.CreateBox("boatCrate", { width: 0.85, height: 0.65, depth: 0.85 }, this.scene);
    crate.position.set(-0.95, 0.88, 1.55);
    crate.rotation.y = 0.22;
    crate.material = this.materials.timber;
    crate.parent = boatGroup;

    const barrelMat = new StandardMaterial("barrelBlueMat", this.scene);
    barrelMat.diffuseColor = new Color3(0.16, 0.44, 0.66);
    const barrel = MeshBuilder.CreateCylinder("boatBarrel", { diameter: 0.62, height: 0.85, tessellation: 10 }, this.scene);
    barrel.position.set(0.95, 0.96, 1.4);
    barrel.material = barrelMat;
    barrel.parent = boatGroup;

    const buoyMat = new StandardMaterial("buoyMat", this.scene);
    buoyMat.diffuseColor = new Color3(0.92, 0.34, 0.16);
    const buoy = MeshBuilder.CreateTorus("boatBuoy", { diameter: 0.72, thickness: 0.18, tessellation: 14 }, this.scene);
    buoy.rotation.z = Math.PI / 2;
    buoy.position.set(-1.68, 1.05, -0.4);
    buoy.material = buoyMat;
    buoy.parent = boatGroup;

    // 2. CONVERTIBLE TALL EXPLORER SHIP (faster, grand double-mast vessel!)
    const shipGroup = new TransformNode("explorerShipGroup", this.scene);
    shipGroup.parent = root;
    shipGroup.setEnabled(false);

    const hull = MeshBuilder.CreateBox("shipHull", { width: 5.4, height: 1.85, depth: 11.4 }, this.scene);
    hull.position.set(0, 0.45, 0);
    hull.material = this.materials.darkTimber;
    hull.parent = shipGroup;

    const bow = MeshBuilder.CreateCylinder("shipBow", { diameterBottom: 5.2, diameterTop: 0.4, height: 3.4, tessellation: 6 }, this.scene);
    bow.rotation.x = Math.PI / 2;
    bow.rotation.y = Math.PI / 6;
    bow.position.set(0, 0.55, 7.0);
    bow.scaling.set(0.96, 1.0, 0.55);
    bow.material = this.materials.darkTimber;
    bow.parent = shipGroup;

    const bowsprit = MeshBuilder.CreateCylinder("shipBowsprit", { diameterBottom: 0.34, diameterTop: 0.16, height: 4.4 }, this.scene);
    bowsprit.rotation.x = Math.PI / 2 - 0.25;
    bowsprit.position.set(0, 2.05, 8.2);
    bowsprit.material = this.materials.timber;
    bowsprit.parent = shipGroup;

    const shipDeck = MeshBuilder.CreateBox("shipDeck", { width: 5.0, height: 0.22, depth: 10.6 }, this.scene);
    shipDeck.position.set(0, 1.42, -0.1);
    shipDeck.material = this.materials.timber;
    shipDeck.receiveShadows = true;
    shipDeck.parent = shipGroup;

    // Raised captain's quarterdeck & cabin
    const shipCabin = MeshBuilder.CreateBox("shipCabin", { width: 4.8, height: 1.9, depth: 3.4 }, this.scene);
    shipCabin.position.set(0, 2.35, -3.7);
    shipCabin.material = this.materials.darkTimber;
    shipCabin.parent = shipGroup;

    const helm = MeshBuilder.CreateTorus("shipHelm", { diameter: 0.9, thickness: 0.12, tessellation: 12 }, this.scene);
    helm.position.set(0, 3.65, -2.0);
    helm.material = this.materials.timber;
    helm.parent = shipGroup;

    // Double tall masts & billowing sails
    const shipSails = [];
    [{ z: 2.0, h: 10.2, w: 5.4, sh: 4.6, sy: 6.4 }, { z: -1.6, h: 8.6, w: 4.6, sh: 3.9, sy: 5.6 }].forEach((m, idx) => {
      const mPole = MeshBuilder.CreateCylinder(`shipMast_${idx}`, { diameter: 0.3, height: m.h }, this.scene);
      mPole.position.set(0, m.h * 0.5 + 1.0, m.z);
      mPole.material = this.materials.darkTimber;
      mPole.parent = shipGroup;
      const yard = MeshBuilder.CreateCylinder(`shipYard_${idx}`, { diameter: 0.16, height: m.w + 0.6 }, this.scene);
      yard.rotation.z = Math.PI / 2;
      yard.position.set(0, m.sy + m.sh * 0.52, m.z + 0.2);
      yard.material = this.materials.darkTimber;
      yard.parent = shipGroup;
      const sPlane = MeshBuilder.CreatePlane(`shipSail_${idx}`, { width: m.w, height: m.sh }, this.scene);
      sPlane.position.set(0, m.sy, m.z + 0.32);
      sPlane.material = this.materials.sail;
      sPlane.parent = shipGroup;
      shipSails.push(sPlane);
      const sFlag = MeshBuilder.CreateBox(`shipFlag_${idx}`, { width: 0.08, height: 0.55, depth: 1.5 }, this.scene);
      sFlag.position.set(0, m.h + 0.9, m.z - 0.6);
      sFlag.material = fm;
      sFlag.parent = shipGroup;
    });

    // Side lanterns & deck barrels
    [-2.4, 2.4].forEach((lx, i) => {
      const l = MeshBuilder.CreateSphere(`shipLantern_${i}`, { diameter: 0.38 }, this.scene);
      l.position.set(lx, 3.55, -5.2);
      l.material = this.materials.flameInner;
      l.parent = shipGroup;
    });

    this.boatGroup = boatGroup;
    this.shipGroup = shipGroup;
    this.shipSails = shipSails;

    this._addShadowCaster(deck);
    this._addShadowCaster(mast);
    this._addShadowCaster(crate);
    this._addShadowCaster(shipDeck);

    this.boatRoot = root;
  }

  _createLighthouse() {
    // Iconic distant island Lighthouse (Photo 5!)
    const lx = LIGHTHOUSE_ISLAND.x;
    const lz = LIGHTHOUSE_ISLAND.z;
    const ly = getTerrainHeight(lx, lz);
    const root = new TransformNode("lighthouse", this.scene);
    root.position.set(lx, ly - 0.5, lz);

    const whiteMat = new StandardMaterial("lhWhite", this.scene);
    whiteMat.diffuseColor = new Color3(0.92, 0.9, 0.85);
    const redMat = new StandardMaterial("lhRed", this.scene);
    redMat.diffuseColor = new Color3(0.76, 0.22, 0.18);

    const base = MeshBuilder.CreateCylinder("lhBase", { diameterBottom: 5.8, diameterTop: 4.5, height: 5.5, tessellation: 14 }, this.scene);
    base.position.y = 2.75;
    base.material = whiteMat;
    base.parent = root;

    const stripe = MeshBuilder.CreateCylinder("lhStripe", { diameterBottom: 4.5, diameterTop: 3.8, height: 3.2, tessellation: 14 }, this.scene);
    stripe.position.y = 7.1;
    stripe.material = redMat;
    stripe.parent = root;

    const top = MeshBuilder.CreateCylinder("lhTop", { diameterBottom: 3.8, diameterTop: 3.4, height: 4.0, tessellation: 14 }, this.scene);
    top.position.y = 10.7;
    top.material = whiteMat;
    top.parent = root;

    const cap = MeshBuilder.CreateCylinder("lhCap", { diameterBottom: 3.6, diameterTop: 0.2, height: 2.2, tessellation: 14 }, this.scene);
    cap.position.y = 14.8;
    cap.material = redMat;
    cap.parent = root;

    const lamp = MeshBuilder.CreateSphere("lhLamp", { diameter: 2.0 }, this.scene);
    lamp.position.y = 13.2;
    lamp.material = this.materials.flameInner;
    lamp.parent = root;

    // Grounded coastal rock boulders ringing Lighthouse Island so it meets the sea naturally
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.35;
      const dist = 12.5 + (i % 2) * 2.2;
      const rx = lx + Math.cos(ang) * dist;
      const rz = lz + Math.sin(ang) * dist;
      const ry = getTerrainHeight(rx, rz);
      const rk = MeshBuilder.CreatePolyhedron(`lhShoreRock_${i}`, { type: 2, size: 1.8 + (i % 3) * 0.7 }, this.scene);
      rk.scaling.set(1.35, 0.72, 1.1);
      rk.position.set(rx, Math.max(-0.4, ry) + 0.35, rz);
      rk.rotation.y = ang * 1.4;
      rk.material = i % 2 === 0 ? this.materials.cliff : this.materials.rock;
      rk.isPickable = false;
      rk.freezeWorldMatrix();
    }

    // Rotating translucent golden beam
    const beam = MeshBuilder.CreateCylinder("lhBeam", { diameterBottom: 0.8, diameterTop: 9.0, height: 36, tessellation: 12 }, this.scene);
    beam.rotation.z = Math.PI / 2;
    beam.position.set(18, 0, 0);
    const bm = new StandardMaterial("lhBeamMat", this.scene);
    bm.disableLighting = true;
    bm.emissiveColor = new Color3(1.0, 0.9, 0.55);
    bm.alpha = 0.14;
    beam.material = bm;
    const beamPivot = new TransformNode("lhBeamPivot", this.scene);
    beamPivot.position.y = 13.2;
    beamPivot.parent = root;
    beam.parent = beamPivot;
    beam.isPickable = false;
    this.lighthouseBeam = beamPivot;
  }

  _createForestAndGrass() {
    // 1. Dense rainforest broadleaf canopy crowning hillsides & cliffs (merged for 60 FPS on phones!)
    const canopyMeshes = [];
    const trunkMeshes = [];
    const treeCount = this.quality === "low" ? 42 : 76;

    // Seeded pseudo-random for deterministic lush look across all devices
    let s = 918273;
    const rng = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };

    for (let i = 0; i < treeCount; i++) {
      const a = rng() * Math.PI * 2;
      const r = 16 + rng() * 34;
      const tx = MAIN_ISLAND.x + Math.cos(a) * r;
      const tz = MAIN_ISLAND.z + Math.sin(a) * r;
      const ty = getTerrainHeight(tx, tz);
      if (ty < 3.6) continue;
      if (Math.hypot(tx - 6, tz + 8) < 12) continue; // keep camp clearing open
      if (Math.hypot(tx - CAVE_CENTER.x, tz - CAVE_CENTER.z) < 7) continue;

      const scale = 0.85 + rng() * 0.75;
      const trunkH = 3.2 * scale;
      const trunk = MeshBuilder.CreateCylinder(`ctrk_${i}`, {
        diameterBottom: 0.55 * scale, diameterTop: 0.34 * scale, height: trunkH, tessellation: 5,
      }, this.scene);
      trunk.position.set(tx, ty + trunkH * 0.45, tz);
      trunk.rotation.z = (rng() - 0.5) * 0.14;
      trunkMeshes.push(trunk);

      // Crossed layered olive-emerald foliage cards (Photo 1, 5, 6!)
      const crownSize = 5.4 * scale;
      for (let p = 0; p < 3; p++) {
        const card = MeshBuilder.CreatePlane(`ccard_${i}_${p}`, { size: crownSize }, this.scene);
        card.position.set(tx + (rng() - 0.5) * 1.1, ty + trunkH + 1.2 * scale, tz + (rng() - 0.5) * 1.1);
        card.rotation.y = (p / 3) * Math.PI + rng() * 0.4;
        card.rotation.x = (p === 2 ? Math.PI * 0.38 : 0.12);
        canopyMeshes.push(card);
      }
    }

    if (trunkMeshes.length > 0) {
      const mergedTrunks = Mesh.MergeMeshes(trunkMeshes, true, true, undefined, false, false);
      if (mergedTrunks) {
        mergedTrunks.material = this.materials.palmBark;
        mergedTrunks.isPickable = false;
        mergedTrunks.freezeWorldMatrix();
      }
    }
    if (canopyMeshes.length > 0) {
      const mergedCanopy = Mesh.MergeMeshes(canopyMeshes, true, true, undefined, false, false);
      if (mergedCanopy) {
        mergedCanopy.material = this.materials.canopy;
        mergedCanopy.isPickable = false;
        mergedCanopy.freezeWorldMatrix();
      }
    }

    // 2. Low natural olive coastal beach grass patches & jungle floor tufts (merged for mobile FPS — Photo 3!)
    const grassMeshes = [];
    const tuftCount = this.quality === "low" ? 45 : 95;
    for (let i = 0; i < tuftCount; i++) {
      const a = rng() * Math.PI * 2;
      const r = 6 + rng() * 44;
      const gx = MAIN_ISLAND.x + Math.cos(a) * r;
      const gz = MAIN_ISLAND.z + Math.sin(a) * r;
      const gy = getTerrainHeight(gx, gz);
      if (gy < 1.15 || gy > 6.8) continue;
      const rot = rng() * Math.PI;
      const gw = 1.05 + rng() * 0.85;
      const gh = 0.48 + rng() * 0.35;
      for (let p = 0; p < 2; p++) {
        const blade = MeshBuilder.CreatePlane(`grass_${i}_${p}`, { width: gw, height: gh }, this.scene);
        blade.position.set(gx, gy + gh * 0.42, gz);
        blade.rotation.y = rot + p * (Math.PI / 2);
        grassMeshes.push(blade);
      }
    }
    if (grassMeshes.length > 0) {
      const mergedGrass = Mesh.MergeMeshes(grassMeshes, true, true, undefined, false, false);
      if (mergedGrass) {
        mergedGrass.material = this.materials.beachGrass;
        mergedGrass.isPickable = false;
        mergedGrass.freezeWorldMatrix();
      }
    }

    // 3. Small weathered beach pebbles scattered near the sand/water transition (Photo 1 & 5!)
    const pebbleMeshes = [];
    for (let i = 0; i < 38; i++) {
      const a = rng() * Math.PI * 2;
      const r = 24 + rng() * 28;
      const px = Math.cos(a) * r;
      const pz = Math.sin(a) * r;
      const py = getTerrainHeight(px, pz);
      if (py < 0.05 || py > 2.1) continue;
      const peb = MeshBuilder.CreatePolyhedron(`peb_${i}`, { type: 2, size: 0.22 + rng() * 0.32 }, this.scene);
      peb.scaling.set(1.3, 0.55, 1.0);
      peb.position.set(px, py + 0.06, pz);
      peb.rotation.y = rng() * Math.PI * 2;
      pebbleMeshes.push(peb);
    }
    if (pebbleMeshes.length > 0) {
      const mergedPebbles = Mesh.MergeMeshes(pebbleMeshes, true, true, undefined, false, false);
      if (mergedPebbles) {
        mergedPebbles.material = this.materials.rock;
        mergedPebbles.isPickable = false;
        mergedPebbles.freezeWorldMatrix();
      }
    }
  }

  _createRainSystem() {
    const rain = new ParticleSystem("rain", 260, this.scene);
    rain.particleTexture = this.sparkTex;
    rain.emitter = new Vector3(0, 22, 0);
    rain.minEmitBox = new Vector3(-24, 0, -24);
    rain.maxEmitBox = new Vector3(24, 0, 24);
    rain.color1 = new Color4(0.75, 0.88, 1.0, 0.55);
    rain.color2 = new Color4(0.65, 0.8, 0.96, 0.3);
    rain.colorDead = new Color4(0.7, 0.85, 1.0, 0);
    rain.minSize = 0.08;
    rain.maxSize = 0.14;
    rain.minLifeTime = 0.6;
    rain.maxLifeTime = 0.9;
    rain.emitRate = 0;
    rain.direction1 = new Vector3(-1.5, -24, 0.6);
    rain.direction2 = new Vector3(-0.8, -28, 1.2);
    rain.start();
    this.rainSystem = rain;
  }

  _createBuildGhost() {
    const ghost = MeshBuilder.CreateBox("buildGhost", { width: 3.0, height: 2.2, depth: 0.6 }, this.scene);
    const gm = new StandardMaterial("ghostMat", this.scene);
    gm.diffuseColor = new Color3(0.28, 0.9, 0.72);
    gm.emissiveColor = new Color3(0.1, 0.5, 0.38);
    gm.alpha = 0.45;
    ghost.material = gm;
    ghost.isVisible = false;
    ghost.isPickable = false;
    this.buildGhost = ghost;
  }

  // Spawn or update a resource node mesh
  syncResourceNode(node) {
    let mesh = this.nodeMeshes.get(node.id);
    if (!mesh) {
      mesh = this._createNodeMesh(node);
      this.nodeMeshes.set(node.id, mesh);
    }
    mesh.setEnabled(!node.depleted);
  }

  _createNodeMesh(node) {
    const root = new TransformNode(`node_${node.id}`, this.scene);
    root.position.set(node.x, node.y, node.z);
    root.rotation.y = node.rot || 0;
    root.scaling.setAll(node.scale || 1);

    if (node.type === "palm") {
      // Curved segmented trunk
      const segs = 4;
      let tx = 0, ty = 0;
      const lean = 0.22 + (Math.abs(Math.sin(node.x)) * 0.22);
      for (let i = 0; i < segs; i++) {
        const seg = MeshBuilder.CreateCylinder(`pt_${node.id}_${i}`, {
          diameterBottom: 0.52 - i * 0.06,
          diameterTop: 0.45 - i * 0.06,
          height: 1.65,
          tessellation: 7,
        }, this.scene);
        seg.position.set(tx, ty + 0.78, 0);
        seg.rotation.z = -lean * (0.4 + i * 0.18);
        seg.material = this.materials.palmBark;
        seg.parent = root;
        if (i === 2) this._addShadowCaster(seg);
        tx += Math.sin(lean * (0.4 + i * 0.18)) * 1.48;
        ty += Math.cos(lean * (0.4 + i * 0.18)) * 1.48;
      }

      // Coconut cluster under crown
      for (let c = 0; c < 3; c++) {
        const nut = MeshBuilder.CreateSphere(`nut_${node.id}_${c}`, { diameter: 0.34, segments: 6 }, this.scene);
        nut.position.set(tx + Math.cos(c * 2.1) * 0.34, ty - 0.1, Math.sin(c * 2.1) * 0.34);
        nut.material = this.materials.coconut;
        nut.parent = root;
      }

      // Two-tier lush arching feathery palm crown (Photo 1 & 2!)
      const crown = new TransformNode(`crown_${node.id}`, this.scene);
      crown.position.set(tx, ty + 0.16, 0);
      crown.parent = root;
      const tiers = this.quality === "low" ? [{ n: 5, tilt: -0.36, len: 3.6 }] : [
        { n: 6, tilt: -0.22, len: 3.5 },
        { n: 5, tilt: -0.56, len: 3.85 },
      ];
      tiers.forEach((tier, tIdx) => {
        for (let f = 0; f < tier.n; f++) {
          const frond = MeshBuilder.CreatePlane(`fr_${node.id}_${tIdx}_${f}`, { width: tier.len, height: 1.38 }, this.scene);
          frond.material = this.materials.frond;
          const pivot = new TransformNode(`fp_${node.id}_${tIdx}_${f}`, this.scene);
          pivot.rotation.y = ((f + tIdx * 0.5) / tier.n) * Math.PI * 2;
          pivot.rotation.z = tier.tilt - (f % 2) * 0.12;
          pivot.parent = crown;
          frond.position.set(tier.len * 0.45, 0, 0);
          frond.rotation.x = Math.PI / 2 - 0.34;
          frond.parent = pivot;
          if (tIdx === 0 && f % 2 === 0) this._addShadowCaster(frond);
        }
      });
    } else if (node.type === "banana") {
      const stalk = MeshBuilder.CreateCylinder(`bs_${node.id}`, { diameterBottom: 0.34, diameterTop: 0.24, height: 1.85, tessellation: 7 }, this.scene);
      stalk.position.y = 0.88;
      stalk.material = this.materials.palmBark;
      stalk.parent = root;
      for (let i = 0; i < 7; i++) {
        const leaf = MeshBuilder.CreatePlane(`bl_${node.id}_${i}`, { width: 2.3, height: 0.96 }, this.scene);
        const p = new TransformNode(`bp_${node.id}_${i}`, this.scene);
        p.position.y = 1.65;
        p.rotation.y = (i / 7) * Math.PI * 2;
        p.rotation.z = -0.35 - (i % 2) * 0.22;
        p.parent = root;
        leaf.position.set(1.02, 0, 0);
        leaf.rotation.x = Math.PI / 2 - 0.24;
        leaf.material = this.materials.banana;
        leaf.parent = p;
      }
    } else if (node.type === "rock") {
      const rock = MeshBuilder.CreatePolyhedron(`rk_${node.id}`, { type: 2, size: 1.15 }, this.scene);
      rock.scaling.set(1.3, 0.82, 1.08);
      rock.position.y = 0.55;
      rock.material = this.materials.rock;
      rock.parent = root;
      const sub = MeshBuilder.CreatePolyhedron(`rks_${node.id}`, { type: 2, size: 0.62 }, this.scene);
      sub.scaling.set(1.15, 0.65, 1.0);
      sub.position.set(0.85, 0.28, 0.45);
      sub.rotation.y = 0.9;
      sub.material = this.materials.rock;
      sub.parent = root;
      this._addShadowCaster(rock);
    } else if (node.type === "iron_ore") {
      const base = MeshBuilder.CreatePolyhedron(`io_${node.id}`, { type: 2, size: 0.95 }, this.scene);
      base.position.y = 0.45;
      base.material = this.materials.rock;
      base.parent = root;
      for (let i = 0; i < 3; i++) {
        const vein = MeshBuilder.CreateBox(`iv_${node.id}_${i}`, { width: 0.42, height: 0.6, depth: 0.42 }, this.scene);
        vein.position.set((i - 1) * 0.4, 0.75, (i % 2) * 0.25);
        vein.rotation.set(i * 0.4, i * 0.6, 0.2);
        vein.material = this.materials.iron;
        vein.parent = root;
      }
    } else if (node.type === "crystal") {
      for (let i = 0; i < 4; i++) {
        const shard = MeshBuilder.CreateCylinder(`cr_${node.id}_${i}`, {
          diameterBottom: 0.36,
          diameterTop: 0.04,
          height: 1.2 + (i % 2) * 0.55,
          tessellation: 5,
        }, this.scene);
        shard.position.set(Math.cos(i * 1.6) * 0.35, 0.55, Math.sin(i * 1.6) * 0.35);
        shard.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.26;
        shard.material = this.materials.crystal;
        shard.parent = root;
      }
    } else if (node.type === "bush") {
      const foliage = MeshBuilder.CreateSphere(`bu_${node.id}`, { diameter: 1.45, segments: 7 }, this.scene);
      foliage.scaling.set(1.2, 0.78, 1.1);
      foliage.position.y = 0.45;
      foliage.material = this.materials.leaf;
      foliage.parent = root;
      for (let i = 0; i < 5; i++) {
        const berry = MeshBuilder.CreateSphere(`br_${node.id}_${i}`, { diameter: 0.16, segments: 5 }, this.scene);
        berry.position.set(Math.cos(i * 1.2) * 0.62, 0.6 + (i % 2) * 0.14, Math.sin(i * 1.2) * 0.58);
        berry.material = this.materials.berry;
        berry.parent = root;
      }
    } else if (node.type === "driftwood") {
      const log = MeshBuilder.CreateCylinder(`dw_${node.id}`, { diameter: 0.32, height: 2.2, tessellation: 6 }, this.scene);
      log.rotation.z = Math.PI / 2;
      log.position.y = 0.16;
      log.material = this.materials.darkTimber;
      log.parent = root;
    } else if (node.type === "spring") {
      const pool = MeshBuilder.CreateDisc(`sp_${node.id}`, { radius: 2.6, tessellation: 18 }, this.scene);
      pool.rotation.x = Math.PI / 2;
      pool.position.y = 0.16;
      pool.material = this.materials.spring;
      pool.parent = root;
      for (let i = 0; i < 8; i++) {
        const rk = MeshBuilder.CreatePolyhedron(`sprk_${i}`, { type: 2, size: 0.48 }, this.scene);
        rk.position.set(Math.cos(i * 0.78) * 2.55, 0.18, Math.sin(i * 0.78) * 2.55);
        rk.scaling.set(1.2, 0.65, 1.0);
        rk.material = this.materials.rock;
        rk.parent = root;
      }
    } else if (node.type === "fish_spot") {
      const ripple = MeshBuilder.CreateTorus(`fs_${node.id}`, { diameter: 2.6, thickness: 0.12, tessellation: 20 }, this.scene);
      ripple.position.y = 0.08;
      ripple.material = this.materials.spring;
      ripple.parent = root;
    }

    return root;
  }

  // Spawn or update a player-built structure (Photo 3 & 4!)
  syncStructure(st) {
    let entry = this.structureMeshes.get(st.id);
    if (!entry) {
      entry = this._createStructureMesh(st);
      this.structureMeshes.set(st.id, entry);
    }
    if (entry.doorPivot) {
      entry.doorPivot.rotation.y = st.isOpen ? -Math.PI * 0.52 : 0;
    }
    if (entry.fireGroup) {
      entry.fireGroup.setEnabled(Boolean(st.lit));
    }
    if (entry.light) {
      entry.light.setEnabled(Boolean(st.lit));
    }
    if (entry.particles) {
      entry.particles.emitRate = st.lit ? this.sparkEmitRate : 0;
    }
    if (entry.smoke) {
      entry.smoke.emitRate = st.lit ? Math.max(3, Math.round(this.sparkEmitRate * 0.35)) : 0;
    }
  }

  removeStructure(id) {
    const entry = this.structureMeshes.get(id);
    if (entry) {
      if (entry.flameRecord) {
        this.flames = this.flames.filter((f) => f !== entry.flameRecord);
      }
      if (entry.lightRecord) {
        this.campLights = this.campLights.filter((cl) => cl !== entry.lightRecord);
      }
      if (entry.particles) entry.particles.dispose();
      if (entry.smoke) entry.smoke.dispose();
      if (entry.light) entry.light.dispose();
      entry.root.dispose();
      this.structureMeshes.delete(id);
    }
  }

  _createStructureMesh(st) {
    const root = new TransformNode(`st_${st.id}`, this.scene);
    root.position.set(st.x, st.y, st.z);
    root.rotation.y = st.rot || 0;
    const entry = { root, doorPivot: null, fireGroup: null, light: null, particles: null, smoke: null };

    if (st.type === "wall") {
      const wall = MeshBuilder.CreateBox(`wall_${st.id}`, { width: 3.2, height: 3.0, depth: 0.58 }, this.scene);
      wall.position.y = 1.5;
      wall.material = this.materials.sandstone;
      wall.receiveShadows = true;
      wall.parent = root;
      // Timber battlement rafters (Photo 4!)
      for (let i = -1; i <= 1; i++) {
        const beam = MeshBuilder.CreateBox(`beam_${st.id}_${i}`, { width: 0.22, height: 0.18, depth: 0.95 }, this.scene);
        beam.position.set(i * 1.0, 2.7, 0);
        beam.material = this.materials.darkTimber;
        beam.parent = root;
      }
      this._addShadowCaster(wall);
    } else if (st.type === "doorway") {
      const left = MeshBuilder.CreateBox(`dl_${st.id}`, { width: 0.95, height: 3.0, depth: 0.58 }, this.scene);
      left.position.set(-1.12, 1.5, 0);
      left.material = this.materials.sandstone;
      left.parent = root;
      const right = MeshBuilder.CreateBox(`dr_${st.id}`, { width: 0.95, height: 3.0, depth: 0.58 }, this.scene);
      right.position.set(1.12, 1.5, 0);
      right.material = this.materials.sandstone;
      right.parent = root;
      const lintel = MeshBuilder.CreateBox(`dt_${st.id}`, { width: 1.4, height: 0.72, depth: 0.58 }, this.scene);
      lintel.position.set(0, 2.64, 0);
      lintel.material = this.materials.sandstone;
      lintel.parent = root;

      const pivot = new TransformNode(`dp_${st.id}`, this.scene);
      pivot.position.set(-0.62, 0, 0);
      pivot.parent = root;
      const door = MeshBuilder.CreateBox(`door_${st.id}`, { width: 1.24, height: 2.24, depth: 0.12 }, this.scene);
      door.position.set(0.62, 1.12, 0);
      door.material = this.materials.timber;
      door.parent = pivot;
      entry.doorPivot = pivot;
    } else if (st.type === "floor" || st.type === "roof") {
      const slab = MeshBuilder.CreateBox(`fl_${st.id}`, { width: 3.25, height: 0.24, depth: 3.25 }, this.scene);
      slab.position.y = 0.12;
      slab.material = this.materials.timber;
      slab.receiveShadows = true;
      slab.parent = root;
    } else if (st.type === "workbench") {
      const top = MeshBuilder.CreateBox(`wbTop_${st.id}`, { width: 2.4, height: 0.18, depth: 1.2 }, this.scene);
      top.position.y = 0.92;
      top.material = this.materials.timber;
      top.parent = root;
      [[-1.0, -0.45], [1.0, -0.45], [-1.0, 0.45], [1.0, 0.45]].forEach(([x, z], i) => {
        const leg = MeshBuilder.CreateBox(`wbLeg_${st.id}_${i}`, { width: 0.16, height: 0.92, depth: 0.16 }, this.scene);
        leg.position.set(x, 0.46, z);
        leg.material = this.materials.darkTimber;
        leg.parent = root;
      });
      // Anvil / tool prop on bench
      const anvil = MeshBuilder.CreateBox(`wbAnv_${st.id}`, { width: 0.55, height: 0.26, depth: 0.35 }, this.scene);
      anvil.position.set(-0.55, 1.14, 0);
      anvil.material = this.materials.iron;
      anvil.parent = root;
      const log = MeshBuilder.CreateCylinder(`wbLog_${st.id}`, { diameter: 0.28, height: 1.0 }, this.scene);
      log.rotation.z = Math.PI / 2;
      log.position.set(0.55, 1.15, 0.1);
      log.material = this.materials.palmBark;
      log.parent = root;
    } else if (st.type === "storage") {
      const box = MeshBuilder.CreateBox(`bx_${st.id}`, { width: 1.5, height: 0.95, depth: 0.95 }, this.scene);
      box.position.y = 0.48;
      box.material = this.materials.timber;
      box.parent = root;
      const lid = MeshBuilder.CreateBox(`lid_${st.id}`, { width: 1.56, height: 0.16, depth: 1.0 }, this.scene);
      lid.position.y = 1.0;
      lid.material = this.materials.darkTimber;
      lid.parent = root;
      const clasp = MeshBuilder.CreateBox(`cl_${st.id}`, { width: 0.24, height: 0.24, depth: 0.1 }, this.scene);
      clasp.position.set(0, 0.85, 0.5);
      clasp.material = this.materials.iron;
      clasp.parent = root;
    } else if (st.type === "campfire") {
      // Ring of campfire stones (Photo 3!)
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const stone = MeshBuilder.CreatePolyhedron(`cs_${st.id}_${i}`, { type: 2, size: 0.26 }, this.scene);
        stone.position.set(Math.cos(a) * 0.92, 0.14, Math.sin(a) * 0.92);
        stone.scaling.set(1.15, 0.65, 1.0);
        stone.material = this.materials.rock;
        stone.parent = root;
      }
      // Crossed firewood logs
      for (let l = 0; l < 3; l++) {
        const log = MeshBuilder.CreateCylinder(`cl_${st.id}_${l}`, { diameter: 0.2, height: 1.45 }, this.scene);
        log.position.y = 0.22;
        log.rotation.z = Math.PI / 2 - 0.16;
        log.rotation.y = (l / 3) * Math.PI;
        log.material = this.materials.darkTimber;
        log.parent = root;
      }
      this._attachFireEffect(entry, st, new Vector3(0, 0.45, 0), 22, 2.8);
    } else if (st.type === "torch_post") {
      const pole = MeshBuilder.CreateCylinder(`tp_${st.id}`, { diameter: 0.16, height: 2.5 }, this.scene);
      pole.position.y = 1.25;
      pole.material = this.materials.darkTimber;
      pole.parent = root;
      const bowl = MeshBuilder.CreateCylinder(`tb_${st.id}`, { diameterBottom: 0.18, diameterTop: 0.36, height: 0.28 }, this.scene);
      bowl.position.y = 2.5;
      bowl.material = this.materials.iron;
      bowl.parent = root;
      this._attachFireEffect(entry, st, new Vector3(0, 2.75, 0), 16, 1.9);
    }

    return entry;
  }

  _attachFireEffect(entry, st, offset, range, baseIntensity) {
    const fireGroup = new TransformNode(`fg_${st.id}`, this.scene);
    fireGroup.position.copyFrom(offset);
    fireGroup.parent = entry.root;

    // Warm radial orange ground light pool + glowing ember coal bed (Photo 2!)
    if (st.type === "campfire") {
      const glowDisc = MeshBuilder.CreateDisc(`fglow_${st.id}`, { radius: 5.2, tessellation: 24 }, this.scene);
      glowDisc.rotation.x = Math.PI / 2;
      glowDisc.position.set(0, -offset.y + 0.05, 0);
      glowDisc.material = this.materials.fireGlow;
      glowDisc.parent = fireGroup;
      glowDisc.isPickable = false;

      const coals = MeshBuilder.CreateDisc(`coals_${st.id}`, { radius: 0.72, tessellation: 14 }, this.scene);
      coals.rotation.x = Math.PI / 2;
      coals.position.set(0, -offset.y + 0.14, 0);
      coals.material = this.materials.ember;
      coals.parent = fireGroup;
      coals.isPickable = false;
    }

    // Layered crossed alpha-blended flame billboards (replaces blocky cone!)
    const flameSize = st.type === "campfire" ? 1.25 : 0.72;
    const f1 = MeshBuilder.CreatePlane(`fb1_${st.id}`, { width: flameSize * 0.9, height: flameSize * 1.15 }, this.scene);
    f1.position.y = flameSize * 0.42;
    f1.material = this.materials.flameBill;
    f1.parent = fireGroup;
    f1.isPickable = false;

    const f2 = MeshBuilder.CreatePlane(`fb2_${st.id}`, { width: flameSize * 0.85, height: flameSize * 1.05 }, this.scene);
    f2.position.y = flameSize * 0.38;
    f2.rotation.y = Math.PI * 0.5;
    f2.material = this.materials.flameBill;
    f2.parent = fireGroup;
    f2.isPickable = false;

    const f3 = MeshBuilder.CreatePlane(`fb3_${st.id}`, { width: flameSize * 0.72, height: flameSize * 0.9 }, this.scene);
    f3.position.y = flameSize * 0.32;
    f3.rotation.y = Math.PI * 0.25;
    f3.material = this.materials.flameBill;
    f3.parent = fireGroup;
    f3.isPickable = false;

    const flameRecord = { outer: f1, inner: f2, extra: f3, phase: Math.random() * 6.28 };
    this.flames.push(flameRecord);

    // Warm flickering dynamic PointLight
    const light = new PointLight(`flLight_${st.id}`, new Vector3(st.x + offset.x, st.y + offset.y + 0.9, st.z + offset.z), this.scene);
    light.diffuse = new Color3(1.0, 0.58, 0.22);
    light.specular = new Color3(1.0, 0.68, 0.3);
    light.intensity = baseIntensity;
    light.range = range;
    const lightRecord = { light, base: baseIntensity };
    this.campLights.push(lightRecord);

    // Fine bright rising ember sparks (Photo 2!)
    const ps = new ParticleSystem(`sparks_${st.id}`, 60, this.scene);
    ps.particleTexture = this.sparkTex;
    ps.emitter = new Vector3(st.x + offset.x, st.y + offset.y + 0.25, st.z + offset.z);
    ps.minEmitBox = new Vector3(-0.28, 0, -0.28);
    ps.maxEmitBox = new Vector3(0.28, 0.12, 0.28);
    ps.color1 = new Color4(1.0, 0.85, 0.42, 1.0);
    ps.color2 = new Color4(1.0, 0.45, 0.1, 0.85);
    ps.colorDead = new Color4(0.3, 0.1, 0.0, 0.0);
    ps.minSize = 0.035;
    ps.maxSize = 0.09;
    ps.minLifeTime = 0.7;
    ps.maxLifeTime = 1.9;
    ps.emitRate = st.lit ? 22 : 0;
    ps.direction1 = new Vector3(-0.45, 1.6, -0.45);
    ps.direction2 = new Vector3(0.45, 3.2, 0.45);
    ps.start();

    // Soft drifting smoke wisps above campfire (BLENDMODE_STANDARD avoids glowing white additive circles!)
    let smoke = null;
    if (st.type === "campfire") {
      smoke = new ParticleSystem(`smoke_${st.id}`, 24, this.scene);
      smoke.particleTexture = this.smokeTex;
      smoke.blendMode = ParticleSystem.BLENDMODE_STANDARD;
      smoke.emitter = new Vector3(st.x + offset.x, st.y + offset.y + 0.95, st.z + offset.z);
      smoke.minEmitBox = new Vector3(-0.18, 0, -0.18);
      smoke.maxEmitBox = new Vector3(0.18, 0.1, 0.18);
      smoke.color1 = new Color4(0.45, 0.44, 0.42, 0.22);
      smoke.color2 = new Color4(0.62, 0.60, 0.58, 0.14);
      smoke.colorDead = new Color4(0.68, 0.68, 0.68, 0.0);
      smoke.minSize = 0.35;
      smoke.maxSize = 1.05;
      smoke.minLifeTime = 1.4;
      smoke.maxLifeTime = 2.6;
      smoke.emitRate = st.lit ? 6 : 0;
      smoke.direction1 = new Vector3(-0.28, 1.0, -0.15);
      smoke.direction2 = new Vector3(0.42, 1.7, 0.28);
      smoke.start();
    }

    entry.fireGroup = fireGroup;
    entry.flameRecord = flameRecord;
    entry.light = light;
    entry.lightRecord = lightRecord;
    entry.particles = ps;
    entry.smoke = smoke;
  }

  // Per-frame atmospheric animation (GLSL ocean waves, day/night golden hour, sun halo, sparks, boat, lighthouse)
  update(dt, timeSec, dayTime, weather, boatState, focusPos) {
    // Rotate lighthouse beacon beam
    if (this.lighthouseBeam) {
      this.lighthouseBeam.rotation.y += dt * 0.52;
    }

    // Sync sailboat / Explorer Ship position with gentle wave bobbing
    if (this.boatRoot && boatState) {
      const isShip = boatState.boatType === "ship";
      if (this.boatGroup) this.boatGroup.setEnabled(!isShip);
      if (this.shipGroup) this.shipGroup.setEnabled(isShip);

      this.boatRoot.position.x = boatState.x;
      this.boatRoot.position.z = boatState.z;
      this.boatRoot.position.y = WATER_LEVEL + Math.sin(timeSec * (isShip ? 1.3 : 1.9)) * (isShip ? 0.14 : 0.1);
      this.boatRoot.rotation.y = boatState.rot;
      this.boatRoot.rotation.z = Math.sin(timeSec * 1.4) * (isShip ? 0.022 : 0.03);
      if (this.boatSail && !isShip) {
        const repairFrac = boatState.repaired ? 1.0 : Math.max(0.22, (boatState.repairProgress || 0) / 100);
        this.boatSail.isVisible = true;
        this.boatSail.scaling.y = 0.28 + repairFrac * 0.72;
        this.boatSail.scaling.z = 1.0 + Math.sin(timeSec * 2.2) * (boatState.repaired ? 0.08 : 0.03);
        this.boatSail.position.y = boatState.repaired ? 3.8 : 4.2 + (1 - repairFrac) * 0.75;
      }
      if (this.shipSails && isShip) {
        const repairFrac = boatState.repaired ? 1.0 : Math.max(0.35, (boatState.repairProgress || 0) / 100);
        this.shipSails.forEach((s, i) => {
          s.scaling.y = 0.35 + repairFrac * 0.65;
          s.scaling.z = 1.0 + Math.sin(timeSec * 2.0 + i) * 0.07;
        });
      }
    }

    // Organic flickering flame billboards & warm radial lights
    for (const f of this.flames) {
      const s1 = 0.88 + Math.sin(timeSec * 13 + f.phase) * 0.16 + Math.cos(timeSec * 21 + f.phase) * 0.08;
      const s2 = 0.85 + Math.cos(timeSec * 16 + f.phase * 1.4) * 0.18;
      f.outer.scaling.set(0.92 + Math.sin(timeSec * 9 + f.phase) * 0.08, s1, 1);
      f.inner.scaling.set(0.92 + Math.cos(timeSec * 11 + f.phase) * 0.08, s2, 1);
      if (f.extra) f.extra.scaling.set(1, 0.86 + Math.sin(timeSec * 19 + f.phase) * 0.18, 1);
    }
    for (const cl of this.campLights) {
      cl.light.intensity = cl.base * (0.9 + Math.sin(timeSec * 11 + cl.base) * 0.12);
    }

    // Day/night solar arc aligned with HUD clock (0.0=06:00 sunrise, 0.25=12:00 noon, 0.50=18:00 sunset, 0.75=00:00)
    const angle = dayTime * Math.PI * 2;
    const sunElev = Math.sin(angle); // >0 day, <0 night
    const daylight = Math.max(0, Math.min(1, (sunElev + 0.15) / 0.55));
    const twilight = Math.max(0, 1 - Math.abs(sunElev) / 0.34);

    const sx = Math.cos(angle) * 145;
    const sy = Math.sin(angle) * 115;
    const sz = -75;
    this.sunDisc.position.set(sx, sy, sz);
    if (this.sunHalo) {
      this.sunHalo.position.set(sx * 0.96, sy * 0.96, sz * 0.96);
      this.sunHalo.material.alpha = daylight * 0.85;
    }
    this.moonDisc.position.set(-sx, -sy, -sz);
    const sunDir = new Vector3(-sx, -Math.max(22, Math.abs(sy)), -sz).normalize();
    this.sunLight.direction.copyFrom(sunDir);

    const stormDim = weather === "storm" ? 0.52 : weather === "rain" ? 0.72 : 1.0;

    // Golden solar starburst rays orbiting the sun disc
    if (this.sunRays && this.sunRaysMat) {
      this.sunRays.position.set(sx * 0.94, sy * 0.94, sz * 0.94);
      this.sunRays.rotation.z = timeSec * 0.06;
      const goldenBoost = 1.0 + twilight * 0.65;
      this.sunRaysMat.alpha = Math.min(0.85, daylight * 0.48 * goldenBoost * stormDim);
      this.sunRays.setEnabled(daylight > 0.08 && stormDim > 0.6);
    }

    // Diagonal atmospheric God Ray shafts drifting gently around the player
    if (this.godRayGroup && this.godRayMat) {
      const fx = focusPos ? focusPos.x : 0;
      const fz = focusPos ? focusPos.z : 0;
      this.godRayGroup.position.set(fx, 0, fz);
      const rayAlpha = daylight * (0.11 + twilight * 0.09) * stormDim;
      this.godRayMat.alpha = rayAlpha;
      const raysVisible = rayAlpha > 0.015;
      this.godRayGroup.setEnabled(raysVisible);
      if (raysVisible) {
        const sunTilt = Math.max(0.24, Math.min(0.58, Math.abs(sunDir.x) * 0.65 + 0.25)) * (sunDir.x >= 0 ? -1 : 1);
        for (const r of this.godRayShafts) {
          r.mesh.rotation.z = sunTilt + Math.sin(timeSec * 0.25 + r.phase) * 0.03;
          r.mesh.position.x = r.baseX + Math.sin(timeSec * 0.18 + r.phase) * 2.5;
        }
      }
    }

    // Dynamic Leaf Translucency (backlit emerald-gold subsurface glow stronger at golden hour!)
    const transGlow = daylight * stormDim * (0.85 + twilight * 0.95);
    if (this.materials.frond) {
      this.materials.frond.emissiveColor.set(0.09 * transGlow, 0.14 * transGlow, 0.03 * transGlow);
    }
    if (this.materials.banana) {
      this.materials.banana.emissiveColor.set(0.11 * transGlow, 0.17 * transGlow, 0.035 * transGlow);
    }
    if (this.materials.leaf) {
      this.materials.leaf.emissiveColor.set(0.06 * transGlow, 0.11 * transGlow, 0.025 * transGlow);
    }
    if (this.materials.canopy) {
      this.materials.canopy.emissiveColor.set(0.055 * transGlow, 0.095 * transGlow, 0.02 * transGlow);
    }

    this.sunLight.intensity = (0.2 + daylight * 1.65) * stormDim;
    this.hemiLight.intensity = (0.26 + daylight * 0.74) * stormDim;

    if (daylight > 0.35) {
      this.sunLight.diffuse.set(1.0, 0.91 - twilight * 0.18, 0.74 - twilight * 0.28);
    } else {
      // Cool moonlight blue
      this.sunLight.diffuse.set(0.32, 0.46, 0.72);
    }

    // Crisp sunlit tropical sky-blue horizon haze (matches sky dome!)
    const dayFogR = 0.72, dayFogG = 0.85, dayFogB = 0.94;
    const nightFogR = 0.04, nightFogG = 0.07, nightFogB = 0.14;
    const r = Math.min(1, nightFogR + (dayFogR - nightFogR) * daylight * stormDim + twilight * 0.12);
    const g = Math.min(1, nightFogG + (dayFogG - nightFogG) * daylight * stormDim + twilight * 0.04);
    const b = Math.min(1, nightFogB + (dayFogB - nightFogB) * daylight * stormDim);
    this.scene.fogColor.set(r, g, b);
    this.scene.clearColor.set(r, g, b, 1);
    const fogD = (weather === "storm" ? 0.0082 : weather === "rain" ? 0.0054 : 0.0024) * this.fogMult;
    this.scene.fogDensity = fogD;

    // Drive custom GLSL reef ocean shader uniforms
    if (this.oceanMat) {
      this.oceanMat.setFloat("uTime", timeSec);
      const camPos = this.scene.activeCamera ? this.scene.activeCamera.position : new Vector3(0, 10, -40);
      this.oceanMat.setVector3("uCameraPos", camPos);
      this.oceanMat.setVector3("uSunDir", sunDir);
      this.oceanMat.setColor3("uSunColor", this.sunLight.diffuse);
      this.oceanMat.setColor3("uSkyColor", new Color3(0.36 + twilight * 0.24, 0.72, 0.96 - twilight * 0.18));
      this.oceanMat.setColor3("uFogColor", this.scene.fogColor);
      this.oceanMat.setFloat("uFogDensity", fogD);
      this.oceanMat.setFloat("uDaylight", daylight * stormDim);
      this.oceanMat.setFloat("uWaterQuality", this.waterQuality);
    }

    if (this.skyDome?.material) {
      this.skyDome.material.emissiveColor.set(0, 0, 0);
      if (this.skyDome.material.emissiveTexture) {
        this.skyDome.material.emissiveTexture.level = Math.max(0.14, daylight * (1.08 - (1 - stormDim) * 0.36));
      }
    }

    if (this.starSystem) {
      this.starSystem.material.alpha = Math.max(0, 1 - daylight * 1.8);
    }

    // Rain particles follow player
    if (this.rainSystem) {
      if (focusPos) {
        this.rainSystem.emitter.set(focusPos.x, focusPos.y + 18, focusPos.z);
      }
      const baseRain = weather === "storm" ? 360 : weather === "rain" ? 180 : 0;
      this.rainSystem.emitRate = Math.round(baseRain * this.rainMult);
    }
  }

  setBuildGhost(visible, type, x, y, z, rot) {
    if (!this.buildGhost) return;
    this.buildGhost.isVisible = visible;
    if (!visible) return;
    this.buildGhost.position.set(x, y + (type === "floor" ? 0.2 : 1.1), z);
    this.buildGhost.rotation.y = rot;
    if (type === "wall" || type === "doorway") {
      this.buildGhost.scaling.set(1.05, 1.35, 1.0);
    } else if (type === "floor" || type === "roof") {
      this.buildGhost.scaling.set(1.05, 0.15, 5.2);
    } else if (type === "campfire" || type === "storage") {
      this.buildGhost.scaling.set(0.55, 0.45, 2.2);
    } else {
      this.buildGhost.scaling.set(0.8, 0.55, 2.0);
    }
  }
}
