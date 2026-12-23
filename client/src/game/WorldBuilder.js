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
  createPalmBarkTexture,
  createPalmFrondTexture,
  createRadialGlowTexture,
  createRockTexture,
  createSailTexture,
  createSandDetailTexture,
  createSandstoneTexture,
  createTimberTexture,
  createWaterBumpTexture,
} from "./ProceduralTextures.js";

export class WorldBuilder {
  constructor(scene, quality = "medium") {
    this.scene = scene;
    this.quality = quality;
    this.materials = {};
    this.nodeMeshes = new Map();
    this.structureMeshes = new Map();
    this.campLights = [];
    this.flames = [];
    this.waterTex = null;
    this.sunLight = null;
    this.hemiLight = null;
    this.shadowGen = null;
    this.boatRoot = null;
    this.boatSail = null;
    this.lighthouseBeam = null;
    this.starSystem = null;
    this.rainSystem = null;
    this.clouds = [];
    this.skyDome = null;
    this.sunDisc = null;
    this.moonDisc = null;
    this.buildGhost = null;
    this.sparkTex = null;
  }

  buildBaseWorld() {
    this._createLightingAndSky();
    this._createMaterials();
    this._createTerrain();
    this._createOceanAndFoam();
    this._createCaveLandmark();
    this._createDock();
    this._createSailboat();
    this._createLighthouse();
    this._createCloudsAndGrass();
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

  _createLightingAndSky() {
    const scene = this.scene;
    scene.clearColor = new Color4(0.56, 0.78, 0.9, 1);
    scene.fogMode = 2; // EXP2 atmospheric haze (Photo 1 & 3!)
    scene.fogDensity = 0.0042;
    scene.fogColor = new Color3(0.76, 0.86, 0.9);

    this.hemiLight = new HemisphericLight("hemi", new Vector3(0.15, 1, 0.1), scene);
    this.hemiLight.intensity = 0.95;
    this.hemiLight.diffuse = new Color3(0.95, 0.97, 1.0);
    this.hemiLight.groundColor = new Color3(0.32, 0.42, 0.45);

    this.sunLight = new DirectionalLight("sun", new Vector3(-0.62, -0.78, 0.45), scene);
    this.sunLight.position = new Vector3(58, 72, -44);
    this.sunLight.intensity = 1.65;
    this.sunLight.diffuse = new Color3(1.0, 0.94, 0.82);
    this.sunLight.specular = new Color3(1.0, 0.96, 0.88);

    if (this.quality !== "low") {
      const mapSize = this.quality === "high" ? 2048 : 1024;
      this.shadowGen = new ShadowGenerator(mapSize, this.sunLight);
      this.shadowGen.useBlurExponentialShadowMap = true;
      this.shadowGen.blurKernel = 12;
      this.shadowGen.bias = 0.0015;
    }

    // Sky dome gradient
    this.skyDome = MeshBuilder.CreateSphere("skyDome", { diameter: 360, segments: 20 }, scene);
    const skyMat = new StandardMaterial("skyMat", scene);
    skyMat.backFaceCulling = false;
    skyMat.disableLighting = true;
    const skyTex = new DynamicTexture("skyTex", { width: 64, height: 256 }, scene, false);
    const ctx = skyTex.getContext();
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, "#1d5fa0");
    grad.addColorStop(0.36, "#4f9ad1");
    grad.addColorStop(0.55, "#a9d6ec");
    grad.addColorStop(0.68, "#e6efe8");
    grad.addColorStop(1.0, "#1f6174");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 256);
    skyTex.update();
    skyMat.emissiveTexture = skyTex;
    this.skyDome.material = skyMat;
    this.skyDome.isPickable = false;

    // Sun & Moon discs
    this.sunDisc = MeshBuilder.CreateSphere("sunDisc", { diameter: 14, segments: 12 }, scene);
    const sunMat = new StandardMaterial("sunMat", scene);
    sunMat.disableLighting = true;
    sunMat.emissiveColor = new Color3(1.0, 0.92, 0.68);
    this.sunDisc.material = sunMat;
    this.sunDisc.isPickable = false;

    this.moonDisc = MeshBuilder.CreateSphere("moonDisc", { diameter: 10, segments: 12 }, scene);
    const moonMat = new StandardMaterial("moonMat", scene);
    moonMat.disableLighting = true;
    moonMat.emissiveColor = new Color3(0.86, 0.91, 1.0);
    this.moonDisc.material = moonMat;
    this.moonDisc.isPickable = false;

    // Star field dome for night scenes (Photo 3!)
    const starPositions = [];
    for (let i = 0; i < 220; i++) {
      const a = Math.random() * Math.PI * 2;
      const elev = 0.15 + Math.random() * 1.35;
      const r = 162;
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
    starMat.pointSize = 2.6;
    starMat.alpha = 0;
    this.starSystem.material = starMat;
    this.starSystem.isPickable = false;

    this.sparkTex = this._createSparkTexture();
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
    frondMat.specularColor = new Color3(0.08, 0.1, 0.05);
    this.materials.frond = frondMat;

    const leafMat = new StandardMaterial("leafMat", s);
    leafMat.diffuseColor = new Color3(0.24, 0.51, 0.21);
    leafMat.backFaceCulling = false;
    leafMat.specularColor = new Color3(0.08, 0.12, 0.06);
    this.materials.leaf = leafMat;

    const bananaMat = new StandardMaterial("bananaMat", s);
    bananaMat.diffuseTexture = createBananaLeafTexture(s);
    bananaMat.diffuseTexture.hasAlpha = true;
    bananaMat.useAlphaFromDiffuseTexture = true;
    bananaMat.backFaceCulling = false;
    bananaMat.specularColor = new Color3(0.18, 0.24, 0.1);
    this.materials.banana = bananaMat;

    const rockMat = new StandardMaterial("rockMat", s);
    rockMat.diffuseTexture = createRockTexture(s);
    rockMat.specularColor = new Color3(0.12, 0.11, 0.09);
    this.materials.rock = rockMat;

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
    const size = 260;
    const segs = this.quality === "low" ? 96 : 132;
    const positions = [];
    const indices = [];
    const uvs = [];
    const colors = [];

    for (let z = 0; z <= segs; z++) {
      const vz = (z / segs - 0.5) * size;
      for (let x = 0; x <= segs; x++) {
        const vx = (x / segs - 0.5) * size;
        const h = getTerrainHeight(vx, vz);
        positions.push(vx, h, vz);
        uvs.push(x / segs, z / segs);

        // Rich coastal biome vertex colors matching Photo 1!
        let r = 0.92, g = 0.84, b = 0.66;
        if (h < -1.9) {
          // Deep tropical lagoon floor
          r = 0.06; g = 0.32; b = 0.44;
        } else if (h < 0.02) {
          // Glowing crystal turquoise shallow sandbar!
          const t = (h + 1.9) / 1.92;
          r = 0.14 + t * 0.64;
          g = 0.62 + t * 0.2;
          b = 0.62 + t * 0.02;
        } else if (h < 0.42) {
          // Wet darker shoreline sand
          const t = h / 0.42;
          r = 0.72 + t * 0.2;
          g = 0.63 + t * 0.21;
          b = 0.46 + t * 0.2;
        } else if (h < 2.05) {
          // Bright sunlit creamy-gold beach sand
          const t = (h - 0.42) / 1.63;
          r = 0.94 - t * 0.03;
          g = 0.86 - t * 0.04;
          b = 0.66 - t * 0.08;
        } else if (h < 6.4) {
          // Rich mottled emerald/olive tropical grass
          const t = (h - 2.05) / 4.35;
          const patch = Math.sin(vx * 0.14) * Math.cos(vz * 0.14) * 0.05;
          r = 0.32 - t * 0.09 + patch;
          g = 0.56 - t * 0.05 + patch * 1.1;
          b = 0.20 - t * 0.04;
        } else {
          // Warm limestone & volcanic hilltops
          const t = Math.min(1, (h - 6.4) / 4.2);
          r = 0.44 + t * 0.12;
          g = 0.43 + t * 0.09;
          b = 0.35 + t * 0.09;
        }
        // Subtle organic micro-grain variation
        const n = Math.sin(vx * 0.26 + vz * 0.19) * 0.035;
        colors.push(
          Math.max(0, Math.min(1, r + n)),
          Math.max(0, Math.min(1, g + n)),
          Math.max(0, Math.min(1, b + n * 0.5)),
          1
        );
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
    // Ensure all terrain normals point upward (+Y) for Babylon's left-handed lighting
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
    vd.colors = colors;
    vd.applyToMesh(mesh);

    const mat = new StandardMaterial("terrainMat", this.scene);
    mat.diffuseTexture = createSandDetailTexture(this.scene);
    mat.diffuseColor = new Color3(1, 1, 1);
    mat.specularColor = new Color3(0.06, 0.06, 0.05);
    mat.backFaceCulling = false;
    mesh.material = mat;
    mesh.hasVertexAlpha = false;
    mesh.receiveShadows = true;
    mesh.freezeWorldMatrix();
    this.terrainMesh = mesh;

    // Scatter decorative submerged boulders visible through crystal water (Photo 1!)
    const rockCoords = [
      [26, -42], [18, -50], [-42, 32], [-50, 20], [58, 12], [48, -18],
      [34, 48], [-16, -48], [-48, -42], [62, 38], [2, -52], [42, -32],
    ];
    rockCoords.forEach(([rx, rz], i) => {
      const boulder = MeshBuilder.CreatePolyhedron(`seaRock_${i}`, {
        type: 2,
        size: 1.0 + (i % 3) * 0.55,
      }, this.scene);
      boulder.scaling = new Vector3(1.2, 0.62, 1.0);
      boulder.position.set(rx, getTerrainHeight(rx, rz) + 0.3, rz);
      boulder.rotation.y = i * 1.1;
      boulder.material = this.materials.rock;
      boulder.freezeWorldMatrix();
      boulder.isPickable = false;
    });
  }

  _createOceanAndFoam() {
    // Rich translucent tropical ocean surface
    const water = MeshBuilder.CreateGround("ocean", { width: 420, height: 420, subdivisions: 2 }, this.scene);
    water.position.y = WATER_LEVEL;
    const wMat = new StandardMaterial("oceanMat", this.scene);
    wMat.diffuseColor = new Color3(0.06, 0.42, 0.56);
    wMat.specularColor = new Color3(0.85, 0.96, 1.0);
    wMat.specularPower = 84;
    wMat.emissiveColor = new Color3(0.02, 0.16, 0.24);
    wMat.alpha = 0.78;
    this.waterTex = createWaterBumpTexture(this.scene);
    wMat.bumpTexture = this.waterTex;
    wMat.bumpTexture.level = 0.65;
    water.material = wMat;
    water.receiveShadows = true;
    water.isPickable = false;
    this.waterMesh = water;

    // Luminous turquoise shallow lagoon halo around main & spit islands (Photo 1!)
    const lagoons = [
      { x: MAIN_ISLAND.x, z: MAIN_ISLAND.z, d: 132, a: 0.24 },
      { x: SPIT_ISLAND.x, z: SPIT_ISLAND.z, d: 58, a: 0.24 },
      { x: LIGHTHOUSE_ISLAND.x, z: LIGHTHOUSE_ISLAND.z, d: 46, a: 0.2 },
    ];
    lagoons.forEach((lg, idx) => {
      const disc = MeshBuilder.CreateDisc(`lagoon_${idx}`, { radius: lg.d * 0.5, tessellation: 42 }, this.scene);
      disc.rotation.x = Math.PI / 2;
      disc.position.set(lg.x, WATER_LEVEL - 0.12, lg.z);
      const lm = new StandardMaterial(`lagoonMat_${idx}`, this.scene);
      lm.diffuseColor = new Color3(0.12, 0.78, 0.76);
      lm.emissiveColor = new Color3(0.06, 0.42, 0.45);
      lm.alpha = lg.a;
      lm.disableLighting = false;
      disc.material = lm;
      disc.isPickable = false;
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

    // Walkway planks from beach into cove water
    for (let i = 0; i < 12; i++) {
      const plank = MeshBuilder.CreateBox(`dockPlank_${i}`, { width: 3.4, height: 0.14, depth: 0.78 }, this.scene);
      plank.position.set(0, baseY, 4.5 - i * 0.9);
      plank.material = this.materials.timber;
      plank.receiveShadows = true;
      plank.parent = dock;
    }

    // Pilings anchored down into seabed
    for (let i = 0; i < 4; i++) {
      const pz = 3.2 - i * 3.0;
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
    // Multi-part wooden raft/sailboat inspired by Photo 5!
    const root = new TransformNode("sailboat", this.scene);
    root.position.set(DOCK_POS.x + 3, WATER_LEVEL, DOCK_POS.z - 5.2);
    root.rotation.y = -0.65;

    // Lower log pontoons
    [-1.4, -0.7, 0, 0.7, 1.4].forEach((lx, i) => {
      const log = MeshBuilder.CreateCylinder(`raftLog_${i}`, { diameter: 0.48, height: 6.4 }, this.scene);
      log.rotation.x = Math.PI / 2;
      log.position.set(lx, 0.12, 0);
      log.material = this.materials.darkTimber;
      log.parent = root;
    });

    // Main plank deck
    const deck = MeshBuilder.CreateBox("raftDeck", { width: 3.5, height: 0.22, depth: 6.2 }, this.scene);
    deck.position.y = 0.44;
    deck.material = this.materials.timber;
    deck.receiveShadows = true;
    deck.parent = root;

    // Rear raised helm deck (Photo 5!)
    const cabin = MeshBuilder.CreateBox("raftCabin", { width: 2.9, height: 0.85, depth: 2.0 }, this.scene);
    cabin.position.set(0, 0.92, -1.9);
    cabin.material = this.materials.darkTimber;
    cabin.parent = root;

    // Corner railing posts
    [[-1.6, 2.7], [1.6, 2.7], [-1.6, 0.2], [1.6, 0.2], [-1.5, -2.7], [1.5, -2.7]].forEach(([px, pz], i) => {
      const p = MeshBuilder.CreateCylinder(`railP_${i}`, { diameter: 0.14, height: 1.0 }, this.scene);
      p.position.set(px, 1.0, pz);
      p.material = this.materials.darkTimber;
      p.parent = root;
    });

    // Tall wooden mast & yardarm
    const mast = MeshBuilder.CreateCylinder("mast", { diameter: 0.22, height: 6.2 }, this.scene);
    mast.position.set(0, 3.4, 0.6);
    mast.material = this.materials.darkTimber;
    mast.parent = root;

    const boom = MeshBuilder.CreateCylinder("boom", { diameter: 0.12, height: 3.6 }, this.scene);
    boom.rotation.z = Math.PI / 2;
    boom.position.set(0, 5.4, 0.82);
    boom.material = this.materials.darkTimber;
    boom.parent = root;

    // Billowing canvas sail with emblem
    const sail = MeshBuilder.CreatePlane("boatSail", { width: 3.3, height: 3.2 }, this.scene);
    sail.position.set(0, 3.8, 0.9);
    sail.material = this.materials.sail;
    sail.parent = root;
    this.boatSail = sail;

    // Red pennant flag at mast top
    const flag = MeshBuilder.CreateBox("mastFlag", { width: 0.06, height: 0.45, depth: 1.0 }, this.scene);
    flag.position.set(0, 6.25, 0.15);
    const fm = new StandardMaterial("flagMat", this.scene);
    fm.diffuseColor = new Color3(0.84, 0.19, 0.15);
    flag.material = fm;
    flag.parent = root;

    // Stern lantern
    const sternLight = MeshBuilder.CreateSphere("boatLantern", { diameter: 0.26 }, this.scene);
    sternLight.position.set(0, 1.7, -2.85);
    sternLight.material = this.materials.flameInner;
    sternLight.parent = root;

    // Deck supply props (crate, blue water barrel, lifebuoy ring — Photo 5!)
    const crate = MeshBuilder.CreateBox("boatCrate", { width: 0.85, height: 0.65, depth: 0.85 }, this.scene);
    crate.position.set(-0.95, 0.88, 1.55);
    crate.rotation.y = 0.22;
    crate.material = this.materials.timber;
    crate.parent = root;

    const barrelMat = new StandardMaterial("barrelBlueMat", this.scene);
    barrelMat.diffuseColor = new Color3(0.16, 0.44, 0.66);
    const barrel = MeshBuilder.CreateCylinder("boatBarrel", { diameter: 0.62, height: 0.85, tessellation: 10 }, this.scene);
    barrel.position.set(0.95, 0.96, 1.4);
    barrel.material = barrelMat;
    barrel.parent = root;

    const buoyMat = new StandardMaterial("buoyMat", this.scene);
    buoyMat.diffuseColor = new Color3(0.92, 0.34, 0.16);
    const buoy = MeshBuilder.CreateTorus("boatBuoy", { diameter: 0.72, thickness: 0.18, tessellation: 14 }, this.scene);
    buoy.rotation.z = Math.PI / 2;
    buoy.position.set(-1.68, 1.05, -0.4);
    buoy.material = buoyMat;
    buoy.parent = root;

    if (this.shadowGen) {
      this.shadowGen.addShadowCaster(deck);
      this.shadowGen.addShadowCaster(mast);
      this.shadowGen.addShadowCaster(crate);
    }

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

  _createCloudsAndGrass() {
    // Soft puffy sunlit clouds (Photo 1 & 5)
    const cloudMat = new StandardMaterial("cloudMat", this.scene);
    cloudMat.diffuseColor = new Color3(0.96, 0.97, 0.99);
    cloudMat.emissiveColor = new Color3(0.28, 0.3, 0.34);
    cloudMat.specularColor = Color3.Black();
    cloudMat.alpha = 0.82;

    for (let i = 0; i < 12; i++) {
      const cluster = new TransformNode(`cloud_${i}`, this.scene);
      const ang = (i / 12) * Math.PI * 2;
      const dist = 75 + (i % 3) * 32;
      cluster.position.set(Math.cos(ang) * dist, 38 + (i % 4) * 5, Math.sin(ang) * dist);
      for (let p = 0; p < 3; p++) {
        const puff = MeshBuilder.CreateSphere(`cp_${i}_${p}`, { diameter: 14 + (p % 2) * 6, segments: 8 }, this.scene);
        puff.scaling.set(1.5, 0.55, 1.1);
        puff.position.set((p - 1) * 9, (p === 1 ? 2.5 : 0), (p % 2) * 3);
        puff.material = cloudMat;
        puff.parent = cluster;
        puff.isPickable = false;
      }
      this.clouds.push({ node: cluster, speed: 0.35 + (i % 3) * 0.18 });
    }

    // Organic alpha-cutout tropical grass tufts around camp & hillsides (Photo 4!)
    const grassTex = new DynamicTexture("grassTuftTex", { width: 128, height: 128 }, this.scene, false);
    const gctx = grassTex.getContext();
    gctx.clearRect(0, 0, 128, 128);
    for (let b = 0; b < 9; b++) {
      const bx = 18 + b * 11;
      const lean = (b - 4) * 5;
      const bh = 68 + (b % 3) * 18;
      gctx.strokeStyle = b % 2 === 0 ? "#4d8528" : "#6ea137";
      gctx.lineWidth = 6;
      gctx.lineCap = "round";
      gctx.beginPath();
      gctx.moveTo(bx, 126);
      gctx.quadraticCurveTo(bx + lean * 0.5, 126 - bh * 0.5, bx + lean, 126 - bh);
      gctx.stroke();
    }
    grassTex.hasAlpha = true;
    grassTex.update();

    const tuftMat = new StandardMaterial("grassTuftMat", this.scene);
    tuftMat.diffuseTexture = grassTex;
    tuftMat.useAlphaFromDiffuseTexture = true;
    tuftMat.backFaceCulling = false;
    tuftMat.specularColor = Color3.Black();

    const tuftCount = this.quality === "low" ? 36 : 80;
    for (let i = 0; i < tuftCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 4 + Math.random() * 44;
      const gx = MAIN_ISLAND.x + Math.cos(a) * r;
      const gz = MAIN_ISLAND.z + Math.sin(a) * r;
      const gy = getTerrainHeight(gx, gz);
      if (gy < 2.05 || gy > 7.5) continue;
      const rot = Math.random() * Math.PI;
      for (let p = 0; p < 2; p++) {
        const blade = MeshBuilder.CreatePlane(`grass_${i}_${p}`, { width: 1.15, height: 0.9 }, this.scene);
        blade.position.set(gx, gy + 0.36, gz);
        blade.rotation.y = rot + p * (Math.PI / 2);
        blade.material = tuftMat;
        blade.isPickable = false;
        blade.freezeWorldMatrix();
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
        if (this.shadowGen && i === 2) this.shadowGen.addShadowCaster(seg);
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
          if (this.shadowGen && tIdx === 0 && f % 2 === 0) this.shadowGen.addShadowCaster(frond);
        }
      });
    } else if (node.type === "banana") {
      const stalk = MeshBuilder.CreateCylinder(`bs_${node.id}`, { diameter: 0.28, height: 1.8, tessellation: 6 }, this.scene);
      stalk.position.y = 0.85;
      stalk.material = this.materials.leaf;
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
      if (this.shadowGen) this.shadowGen.addShadowCaster(rock);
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
      entry.particles.emitRate = st.lit ? 26 : 0;
    }
  }

  removeStructure(id) {
    const entry = this.structureMeshes.get(id);
    if (entry) {
      if (entry.particles) entry.particles.dispose();
      if (entry.light) entry.light.dispose();
      entry.root.dispose();
      this.structureMeshes.delete(id);
    }
  }

  _createStructureMesh(st) {
    const root = new TransformNode(`st_${st.id}`, this.scene);
    root.position.set(st.x, st.y, st.z);
    root.rotation.y = st.rot || 0;
    const entry = { root, doorPivot: null, fireGroup: null, light: null, particles: null };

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
      if (this.shadowGen) this.shadowGen.addShadowCaster(wall);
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

    // Warm radial orange ground light pool (Photo 3 & 4!)
    if (st.type === "campfire") {
      const glowDisc = MeshBuilder.CreateDisc(`fglow_${st.id}`, { radius: 4.8, tessellation: 24 }, this.scene);
      glowDisc.rotation.x = Math.PI / 2;
      glowDisc.position.set(0, -offset.y + 0.06, 0);
      glowDisc.material = this.materials.fireGlow;
      glowDisc.parent = fireGroup;
      glowDisc.isPickable = false;
    }

    const outer = MeshBuilder.CreateCylinder(`fo_${st.id}`, {
      diameterBottom: 0.65,
      diameterTop: 0.05,
      height: 1.05,
      tessellation: 7,
    }, this.scene);
    outer.position.y = 0.38;
    outer.material = this.materials.flame;
    outer.parent = fireGroup;

    const inner = MeshBuilder.CreateCylinder(`fi_${st.id}`, {
      diameterBottom: 0.35,
      diameterTop: 0.04,
      height: 0.72,
      tessellation: 6,
    }, this.scene);
    inner.position.y = 0.26;
    inner.material = this.materials.flameInner;
    inner.parent = fireGroup;

    this.flames.push({ outer, inner, phase: Math.random() * 6.28 });

    // Warm flickering dynamic PointLight (Photo 3 & 4!)
    const light = new PointLight(`flLight_${st.id}`, new Vector3(st.x + offset.x, st.y + offset.y + 0.8, st.z + offset.z), this.scene);
    light.diffuse = new Color3(1.0, 0.56, 0.2);
    light.specular = new Color3(1.0, 0.68, 0.3);
    light.intensity = baseIntensity;
    light.range = range;
    this.campLights.push({ light, base: baseIntensity });

    // Rising glowing sparks & embers (Photo 3!)
    const ps = new ParticleSystem(`sparks_${st.id}`, 70, this.scene);
    ps.particleTexture = this.sparkTex;
    ps.emitter = new Vector3(st.x + offset.x, st.y + offset.y + 0.2, st.z + offset.z);
    ps.minEmitBox = new Vector3(-0.35, 0, -0.35);
    ps.maxEmitBox = new Vector3(0.35, 0.1, 0.35);
    ps.color1 = new Color4(1.0, 0.82, 0.32, 1.0);
    ps.color2 = new Color4(1.0, 0.42, 0.08, 0.85);
    ps.colorDead = new Color4(0.3, 0.1, 0.0, 0.0);
    ps.minSize = 0.09;
    ps.maxSize = 0.28;
    ps.minLifeTime = 0.6;
    ps.maxLifeTime = 1.6;
    ps.emitRate = st.lit ? 26 : 0;
    ps.direction1 = new Vector3(-0.6, 1.8, -0.6);
    ps.direction2 = new Vector3(0.6, 3.6, 0.6);
    ps.start();

    entry.fireGroup = fireGroup;
    entry.light = light;
    entry.particles = ps;
  }

  // Per-frame atmospheric animation (day/night cycle, waves, clouds, sparks, boat bobbing, lighthouse beam)
  update(dt, timeSec, dayTime, weather, boatState, focusPos) {
    // Scroll water ripple normal map
    if (this.waterTex) {
      this.waterTex.uOffset += dt * 0.022;
      this.waterTex.vOffset += dt * 0.015;
    }

    // Drift clouds gently
    for (const c of this.clouds) {
      c.node.position.x += c.speed * dt;
      if (c.node.position.x > 130) c.node.position.x = -130;
    }

    // Rotate lighthouse beacon beam (Photo 5!)
    if (this.lighthouseBeam) {
      this.lighthouseBeam.rotation.y += dt * 0.52;
    }

    // Sync sailboat position with gentle wave bobbing
    if (this.boatRoot && boatState) {
      this.boatRoot.position.x = boatState.x;
      this.boatRoot.position.z = boatState.z;
      this.boatRoot.position.y = WATER_LEVEL + Math.sin(timeSec * 1.9) * 0.1;
      this.boatRoot.rotation.y = boatState.rot;
      this.boatRoot.rotation.z = Math.sin(timeSec * 1.4) * 0.03;
      if (this.boatSail) {
        this.boatSail.scaling.z = 1.0 + Math.sin(timeSec * 2.2) * 0.08;
        this.boatSail.isVisible = boatState.repaired;
      }
    }

    // Flicker campfire flames & warm radial lights (Photo 3!)
    for (const f of this.flames) {
      const s = 0.88 + Math.sin(timeSec * 14 + f.phase) * 0.14 + Math.cos(timeSec * 23 + f.phase) * 0.08;
      f.outer.scaling.set(1, s, 1);
      f.inner.scaling.set(1, s * 1.08, 1);
    }
    for (const cl of this.campLights) {
      cl.light.intensity = cl.base * (0.9 + Math.sin(timeSec * 11 + cl.base) * 0.12);
    }

    // Day/night solar arc
    const angle = (dayTime - 0.25) * Math.PI * 2;
    const sunElev = Math.sin(angle); // >0 day, <0 night
    const daylight = Math.max(0, Math.min(1, (sunElev + 0.15) / 0.55));
    const twilight = Math.max(0, 1 - Math.abs(sunElev) / 0.28);

    const sx = Math.cos(angle) * 140;
    const sy = Math.sin(angle) * 120;
    this.sunDisc.position.set(sx, sy, -75);
    this.moonDisc.position.set(-sx, -sy, 75);
    this.sunLight.direction.set(-sx * 0.008, -Math.max(0.25, Math.abs(sunElev)), 0.45);

    const stormDim = weather === "storm" ? 0.55 : weather === "rain" ? 0.72 : 1.0;

    this.sunLight.intensity = (0.18 + daylight * 1.55) * stormDim;
    this.hemiLight.intensity = (0.28 + daylight * 0.72) * stormDim;

    if (daylight > 0.4) {
      this.sunLight.diffuse.set(1.0, 0.94 - twilight * 0.22, 0.84 - twilight * 0.36);
    } else {
      // Cool moonlight blue (Photo 3!)
      this.sunLight.diffuse.set(0.32, 0.46, 0.72);
    }

    // Atmospheric fog & sky tint
    const dayFogR = 0.72, dayFogG = 0.84, dayFogB = 0.9;
    const nightFogR = 0.04, nightFogG = 0.08, nightFogB = 0.16;
    const r = nightFogR + (dayFogR - nightFogR) * daylight * stormDim;
    const g = nightFogG + (dayFogG - nightFogG) * daylight * stormDim;
    const b = nightFogB + (dayFogB - nightFogB) * daylight * stormDim;
    this.scene.fogColor.set(r + twilight * 0.18, g + twilight * 0.05, b);
    this.scene.clearColor.set(r + twilight * 0.12, g + twilight * 0.03, b, 1);
    this.scene.fogDensity = weather === "storm" ? 0.0095 : weather === "rain" ? 0.0068 : 0.0042;

    if (this.starSystem) {
      this.starSystem.material.alpha = Math.max(0, 1 - daylight * 1.8);
    }

    // Rain particles follow player
    if (this.rainSystem) {
      if (focusPos) {
        this.rainSystem.emitter.set(focusPos.x, focusPos.y + 18, focusPos.z);
      }
      this.rainSystem.emitRate = weather === "storm" ? 360 : weather === "rain" ? 180 : 0;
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
