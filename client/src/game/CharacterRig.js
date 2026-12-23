// Articulated 3D survivor character rig with avatar palettes, equipped tools, smooth procedural animations,
// and crisp overhead name/health/status billboards (respecting mute & block filters).
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture.js";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { AVATARS } from "@shared/constants.js";

function hexToColor3(hex) {
  const c = Color3.FromHexString(hex || "#888888");
  return c;
}

export class CharacterRig {
  constructor(scene, data, isLocal = false) {
    this.scene = scene;
    this.isLocal = isLocal;
    this.id = data.sessionId || data.id || "local";
    this.name = data.name || "Survivor";
    this.avatarId = data.avatar || "scout";
    this.equipped = data.equipped || "axe";
    this.status = data.status || "alive";
    this.health = data.health ?? 100;
    this.animPhase = Math.random() * 6.28;
    this.swingTimer = 0;

    this.root = new TransformNode(`player_${this.id}`, scene);
    this.bodyGroup = new TransformNode(`pBody_${this.id}`, scene);
    this.bodyGroup.parent = this.root;

    this._buildBody();
    this._buildLabel();

    this.root.position.set(data.x || 0, data.y || 2, data.z || 0);
    this.root.rotation.y = data.rot || 0;
  }

  _getAvatarPalette() {
    return AVATARS.find((a) => a.id === this.avatarId) || AVATARS[0];
  }

  _buildBody() {
    const pal = this._getAvatarPalette();
    const isGirl = pal.gender === "girl";
    const s = this.scene;

    const skinMat = new StandardMaterial(`skin_${this.id}`, s);
    skinMat.diffuseColor = hexToColor3(pal.skin);
    skinMat.specularColor = new Color3(0.14, 0.11, 0.08);
    this.skinMat = skinMat;

    const tunicMat = new StandardMaterial(`tunic_${this.id}`, s);
    tunicMat.diffuseColor = hexToColor3(pal.tunic);
    tunicMat.specularColor = new Color3(0.1, 0.1, 0.1);
    this.tunicMat = tunicMat;

    const accentMat = new StandardMaterial(`accent_${this.id}`, s);
    accentMat.diffuseColor = hexToColor3(pal.accent);
    this.accentMat = accentMat;

    const pantsMat = new StandardMaterial(`pants_${this.id}`, s);
    pantsMat.diffuseColor = hexToColor3(pal.pants);
    this.pantsMat = pantsMat;

    const hairMat = new StandardMaterial(`hair_${this.id}`, s);
    hairMat.diffuseColor = hexToColor3(pal.hair);
    hairMat.specularColor = new Color3(0.22, 0.18, 0.15);
    this.hairMat = hairMat;

    // Ground contact shadow disc
    const shadow = MeshBuilder.CreateDisc(`shd_${this.id}`, { radius: 0.56, tessellation: 18 }, s);
    shadow.rotation.x = Math.PI / 2;
    shadow.position.y = 0.04;
    const shdMat = new StandardMaterial(`shdm_${this.id}`, s);
    shdMat.diffuseColor = new Color3(0, 0, 0);
    shdMat.specularColor = Color3.Black();
    shdMat.alpha = 0.34;
    shdMat.disableLighting = true;
    shadow.material = shdMat;
    shadow.parent = this.root;
    shadow.isPickable = false;

    const bootMat = new StandardMaterial(`boot_${this.id}`, s);
    bootMat.diffuseColor = new Color3(0.24, 0.16, 0.1);
    bootMat.specularColor = new Color3(0.16, 0.12, 0.08);

    // Realistic tapered legs with knee joints & boots
    const makeLeg = (name, xOff) => {
      const pivot = new TransformNode(name, s);
      pivot.position.set(xOff, 0.88, 0);
      pivot.parent = this.bodyGroup;
      const thigh = MeshBuilder.CreateCylinder(`${name}_th`, {
        diameterTop: isGirl ? 0.23 : 0.24, diameterBottom: 0.185, height: 0.42, tessellation: 10,
      }, s);
      thigh.position.y = -0.21;
      thigh.material = pantsMat;
      thigh.parent = pivot;
      const calf = MeshBuilder.CreateCylinder(`${name}_cf`, {
        diameterTop: 0.175, diameterBottom: 0.14, height: 0.36, tessellation: 10,
      }, s);
      calf.position.y = -0.56;
      calf.material = pantsMat;
      calf.parent = pivot;
      const boot = MeshBuilder.CreateBox(`${name}_b`, { width: 0.2, height: 0.19, depth: 0.3 }, s);
      boot.position.set(0, -0.78, 0.055);
      boot.material = bootMat;
      boot.parent = pivot;
      return pivot;
    };
    this.leftLegPivot = makeLeg(`ll_${this.id}`, isGirl ? -0.135 : -0.15);
    this.rightLegPivot = makeLeg(`rl_${this.id}`, isGirl ? 0.135 : 0.15);

    // Hips & pelvis for realistic human silhouette
    const hips = MeshBuilder.CreateCylinder(`hips_${this.id}`, {
      diameterTop: isGirl ? 0.44 : 0.48,
      diameterBottom: isGirl ? 0.52 : 0.49,
      height: 0.22,
      tessellation: 12,
    }, s);
    hips.scaling.set(1.0, 1.0, 0.72);
    hips.position.y = 0.88;
    hips.material = isGirl ? tunicMat : pantsMat;
    hips.parent = this.bodyGroup;

    // Sculpted upper torso (broader athletic shoulders for boy, tapered waist for girl)
    const torso = MeshBuilder.CreateCylinder(`torso_${this.id}`, {
      diameterTop: isGirl ? 0.56 : 0.66,
      diameterBottom: isGirl ? 0.42 : 0.48,
      height: 0.62,
      tessellation: 12,
    }, s);
    torso.scaling.set(1.0, 1.0, 0.68);
    torso.position.y = 1.24;
    torso.material = tunicMat;
    torso.parent = this.bodyGroup;

    // Leather waist belt + buckle + diagonal explorer sash
    const belt = MeshBuilder.CreateCylinder(`belt_${this.id}`, {
      diameter: isGirl ? 0.45 : 0.51, height: 0.1, tessellation: 12,
    }, s);
    belt.scaling.set(1.0, 1.0, 0.72);
    belt.position.y = 0.94;
    belt.material = bootMat;
    belt.parent = this.bodyGroup;

    const buckle = MeshBuilder.CreateBox(`bkl_${this.id}`, { width: 0.13, height: 0.1, depth: 0.06 }, s);
    buckle.position.set(0, 0.94, 0.19);
    buckle.material = accentMat;
    buckle.parent = this.bodyGroup;

    const sash = MeshBuilder.CreateBox(`sash_${this.id}`, { width: 0.11, height: 0.68, depth: 0.42 }, s);
    sash.position.set(0, 1.24, 0.01);
    sash.rotation.z = 0.42;
    sash.material = accentMat;
    sash.parent = this.bodyGroup;

    // Detailed explorer backpack + rolled bedroll
    const pack = MeshBuilder.CreateBox(`pack_${this.id}`, { width: 0.4, height: 0.44, depth: 0.2 }, s);
    pack.position.set(0, 1.28, -0.24);
    pack.material = bootMat;
    pack.parent = this.bodyGroup;
    const roll = MeshBuilder.CreateCylinder(`roll_${this.id}`, { diameter: 0.15, height: 0.44, tessellation: 10 }, s);
    roll.rotation.z = Math.PI / 2;
    roll.position.set(0, 1.54, -0.24);
    roll.material = accentMat;
    roll.parent = this.bodyGroup;

    // Neck + sculpted head + realistic face features (eyes w/ sclera, brows, nose, ears, smile)
    const neck = MeshBuilder.CreateCylinder(`nk_${this.id}`, { diameterTop: 0.16, diameterBottom: 0.19, height: 0.16, tessellation: 10 }, s);
    neck.position.y = 1.62;
    neck.material = skinMat;
    neck.parent = this.bodyGroup;

    const head = MeshBuilder.CreateSphere(`head_${this.id}`, { diameter: 0.45, segments: 14 }, s);
    head.scaling.set(0.94, 1.06, 0.98);
    head.position.y = 1.88;
    head.material = skinMat;
    head.parent = this.bodyGroup;

    // Ears
    [-0.21, 0.21].forEach((ex, i) => {
      const ear = MeshBuilder.CreateSphere(`ear_${this.id}_${i}`, { diameter: 0.085, segments: 6 }, s);
      ear.scaling.set(0.55, 1.05, 0.7);
      ear.position.set(ex, 1.88, -0.01);
      ear.material = skinMat;
      ear.parent = this.bodyGroup;
    });

    // Eyes (white sclera + dark iris/pupil) + eyebrows
    const scleraMat = new StandardMaterial(`scl_${this.id}`, s);
    scleraMat.diffuseColor = new Color3(0.97, 0.97, 0.96);
    const eyeMat = new StandardMaterial(`eye_${this.id}`, s);
    eyeMat.diffuseColor = new Color3(0.08, 0.07, 0.06);
    [-0.08, 0.08].forEach((ex, i) => {
      const sclera = MeshBuilder.CreateSphere(`sc_${this.id}_${i}`, { diameter: 0.07, segments: 6 }, s);
      sclera.position.set(ex, 1.9, 0.19);
      sclera.material = scleraMat;
      sclera.parent = this.bodyGroup;
      const pupil = MeshBuilder.CreateSphere(`ey_${this.id}_${i}`, { diameter: 0.042, segments: 6 }, s);
      pupil.position.set(ex, 1.9, 0.218);
      pupil.material = eyeMat;
      pupil.parent = this.bodyGroup;
      const brow = MeshBuilder.CreateBox(`brw_${this.id}_${i}`, { width: 0.075, height: 0.016, depth: 0.02 }, s);
      brow.position.set(ex, 1.955, 0.205);
      brow.rotation.z = ex > 0 ? -0.08 : 0.08;
      brow.material = hairMat;
      brow.parent = this.bodyGroup;
    });

    // Subtle nose bridge & smile
    const nose = MeshBuilder.CreateSphere(`ns_${this.id}`, { diameter: 0.055, segments: 6 }, s);
    nose.scaling.set(0.85, 0.9, 1.15);
    nose.position.set(0, 1.855, 0.22);
    nose.material = skinMat;
    nose.parent = this.bodyGroup;

    const mouthMat = new StandardMaterial(`mth_${this.id}`, s);
    mouthMat.diffuseColor = new Color3(0.58, 0.28, 0.26);
    const mouth = MeshBuilder.CreateBox(`mt_${this.id}`, { width: 0.095, height: 0.018, depth: 0.02 }, s);
    mouth.position.set(0, 1.795, 0.202);
    mouth.material = mouthMat;
    mouth.parent = this.bodyGroup;

    // Distinct sculpted Boy vs Girl hairstyle + explorer bandana
    const hairCrown = MeshBuilder.CreateSphere(`hair_${this.id}`, { diameter: 0.49, segments: 12 }, s);
    hairCrown.scaling.set(1.0, 0.74, 1.06);
    hairCrown.position.set(0, 1.99, -0.03);
    hairCrown.material = hairMat;
    hairCrown.parent = this.bodyGroup;

    if (isGirl) {
      // Flowing ponytail + side locks for Girl characters
      const pony = MeshBuilder.CreateCylinder(`pony_${this.id}`, { diameterTop: 0.14, diameterBottom: 0.08, height: 0.42, tessellation: 8 }, s);
      pony.position.set(0, 1.82, -0.26);
      pony.rotation.x = 0.28;
      pony.material = hairMat;
      pony.parent = this.bodyGroup;
      [-0.2, 0.2].forEach((hx, i) => {
        const lock = MeshBuilder.CreateCylinder(`hlk_${this.id}_${i}`, { diameterTop: 0.09, diameterBottom: 0.06, height: 0.26, tessellation: 6 }, s);
        lock.position.set(hx, 1.82, 0.06);
        lock.material = hairMat;
        lock.parent = this.bodyGroup;
      });
    } else {
      // Sculpted short forward fringe for Boy characters
      const fringe = MeshBuilder.CreateBox(`frg_${this.id}`, { width: 0.34, height: 0.08, depth: 0.14 }, s);
      fringe.position.set(0, 2.02, 0.16);
      fringe.rotation.x = 0.22;
      fringe.material = hairMat;
      fringe.parent = this.bodyGroup;
    }

    const band = MeshBuilder.CreateTorus(`band_${this.id}`, { diameter: 0.44, thickness: 0.055, tessellation: 16 }, s);
    band.position.set(0, 1.97, 0);
    band.material = accentMat;
    band.parent = this.bodyGroup;

    // Tapered sculpted arms with shoulders, forearms, bracers & hands
    const makeArm = (name, xOff) => {
      const pivot = new TransformNode(name, s);
      pivot.position.set(xOff, 1.48, 0);
      pivot.parent = this.bodyGroup;
      const shoulder = MeshBuilder.CreateSphere(`${name}_s`, { diameter: isGirl ? 0.175 : 0.2, segments: 8 }, s);
      shoulder.material = tunicMat;
      shoulder.parent = pivot;
      const arm = MeshBuilder.CreateCylinder(`${name}_a`, {
        diameterTop: isGirl ? 0.14 : 0.16,
        diameterBottom: isGirl ? 0.11 : 0.125,
        height: 0.54,
        tessellation: 8,
      }, s);
      arm.position.y = -0.27;
      arm.material = skinMat;
      arm.parent = pivot;
      const cuff = MeshBuilder.CreateCylinder(`${name}_cf`, { diameter: 0.135, height: 0.1, tessellation: 8 }, s);
      cuff.position.y = -0.44;
      cuff.material = bootMat;
      cuff.parent = pivot;
      const hand = MeshBuilder.CreateSphere(`${name}_h`, { diameter: 0.125, segments: 8 }, s);
      hand.position.y = -0.56;
      hand.material = skinMat;
      hand.parent = pivot;
      return pivot;
    };
    this.leftArmPivot = makeArm(`la_${this.id}`, isGirl ? -0.33 : -0.37);
    this.rightArmPivot = makeArm(`ra_${this.id}`, isGirl ? 0.33 : 0.37);

    // Equipped tool attachment
    this.toolRoot = new TransformNode(`tool_${this.id}`, s);
    this.toolRoot.position.set(0, -0.56, 0.15);
    this.toolRoot.parent = this.rightArmPivot;
    this._rebuildTool(this.equipped);
  }

  _rebuildTool(equipped) {
    this.toolRoot.getChildMeshes().forEach((m) => m.dispose());
    if (this.toolMaterials) {
      this.toolMaterials.forEach((mat) => mat.dispose());
    }
    this.toolMaterials = [];
    const s = this.scene;
    if (!equipped || equipped === "hand") return;

    const woodMat = new StandardMaterial(`tw_${this.id}`, s);
    woodMat.diffuseColor = new Color3(0.48, 0.31, 0.18);
    const metalMat = new StandardMaterial(`tm_${this.id}`, s);
    metalMat.diffuseColor = equipped === "pickaxe" ? new Color3(0.55, 0.62, 0.72) : new Color3(0.42, 0.44, 0.46);
    this.toolMaterials.push(woodMat, metalMat);

    if (equipped === "axe" || equipped === "pickaxe") {
      const handle = MeshBuilder.CreateCylinder(`th_${this.id}`, { diameter: 0.06, height: 0.9 }, s);
      handle.rotation.x = Math.PI / 2 - 0.35;
      handle.position.z = 0.25;
      handle.material = woodMat;
      handle.parent = this.toolRoot;
      const head = MeshBuilder.CreateBox(`thead_${this.id}`, {
        width: equipped === "pickaxe" ? 0.56 : 0.12,
        height: 0.28,
        depth: equipped === "pickaxe" ? 0.1 : 0.36,
      }, s);
      head.position.set(0, 0.16, 0.62);
      head.material = metalMat;
      head.parent = this.toolRoot;
    } else if (equipped === "spear" || equipped === "rod") {
      const shaft = MeshBuilder.CreateCylinder(`ts_${this.id}`, { diameter: 0.05, height: 2.1 }, s);
      shaft.rotation.x = Math.PI / 2 - 0.2;
      shaft.position.z = 0.55;
      shaft.material = woodMat;
      shaft.parent = this.toolRoot;
      if (equipped === "spear") {
        const tip = MeshBuilder.CreateCylinder(`ttip_${this.id}`, { diameterBottom: 0.16, diameterTop: 0.01, height: 0.38 }, s);
        tip.rotation.x = Math.PI / 2 - 0.2;
        tip.position.set(0, 0.2, 1.62);
        tip.material = metalMat;
        tip.parent = this.toolRoot;
      }
    } else if (equipped === "torch") {
      const stick = MeshBuilder.CreateCylinder(`ttr_${this.id}`, { diameter: 0.07, height: 0.78 }, s);
      stick.rotation.x = Math.PI / 2 - 0.55;
      stick.position.z = 0.2;
      stick.material = woodMat;
      stick.parent = this.toolRoot;
      const ember = MeshBuilder.CreateSphere(`temb_${this.id}`, { diameter: 0.22 }, s);
      ember.position.set(0, 0.25, 0.45);
      const em = new StandardMaterial(`tembm_${this.id}`, s);
      em.disableLighting = true;
      em.emissiveColor = new Color3(1.0, 0.62, 0.16);
      this.toolMaterials.push(em);
      ember.material = em;
      ember.parent = this.toolRoot;
    }
  }

  _buildLabel() {
    if (this.isLocal) {
      this.labelPlane = null;
      return;
    }
    const plane = MeshBuilder.CreatePlane(`lbl_${this.id}`, { width: 2.4, height: 0.62 }, this.scene);
    plane.position.y = 2.65;
    plane.billboardMode = 7; // always face camera
    plane.parent = this.root;
    plane.isPickable = false;

    const tex = new DynamicTexture(`lblTex_${this.id}`, { width: 320, height: 84 }, this.scene, false);
    tex.hasAlpha = true;
    const mat = new StandardMaterial(`lblMat_${this.id}`, this.scene);
    mat.diffuseTexture = tex;
    mat.emissiveTexture = tex;
    mat.useAlphaFromDiffuseTexture = true;
    mat.disableLighting = true;
    plane.material = mat;

    this.labelPlane = plane;
    this.labelTex = tex;
    this._redrawLabel();
  }

  _redrawLabel() {
    if (!this.labelTex) return;
    const ctx = this.labelTex.getContext();
    ctx.clearRect(0, 0, 320, 84);

    // Translucent pill background
    ctx.fillStyle = this.status === "downed" ? "rgba(165,34,26,0.88)" : "rgba(12,26,34,0.72)";
    ctx.beginPath();
    ctx.roundRect(14, 10, 292, 62, 16);
    ctx.fill();

    // Player username
    ctx.font = "bold 28px Plus Jakarta Sans, sans-serif";
    ctx.fillStyle = "#f7f3e8";
    ctx.textAlign = "center";
    ctx.fillText(
      this.status === "downed" ? `${this.name} [HELP!]` : this.name,
      160,
      44
    );

    // Health bar
    const hpRatio = Math.max(0, Math.min(1, this.health / 100));
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(46, 56, 228, 8);
    ctx.fillStyle = hpRatio > 0.5 ? "#57d18c" : hpRatio > 0.25 ? "#f2b84b" : "#e35648";
    ctx.fillRect(46, 56, 228 * hpRatio, 8);

    this.labelTex.update();
  }

  setProfile(name, avatarId) {
    if (name && name !== this.name) {
      this.name = name;
      this._redrawLabel();
    }
    if (avatarId && avatarId !== this.avatarId) {
      this.avatarId = avatarId;
      const pal = this._getAvatarPalette();
      this.skinMat.diffuseColor = hexToColor3(pal.skin);
      this.tunicMat.diffuseColor = hexToColor3(pal.tunic);
      this.accentMat.diffuseColor = hexToColor3(pal.accent);
      this.pantsMat.diffuseColor = hexToColor3(pal.pants);
      this.hairMat.diffuseColor = hexToColor3(pal.hair);
    }
  }

  setStatus(status, health, equipped) {
    let redraw = false;
    if (status !== this.status) {
      this.status = status;
      redraw = true;
    }
    if (Math.abs((health ?? 100) - this.health) >= 1) {
      this.health = health ?? 100;
      redraw = true;
    }
    if (equipped && equipped !== this.equipped) {
      this.equipped = equipped;
      this._rebuildTool(equipped);
    }
    if (redraw) this._redrawLabel();
  }

  triggerSwing() {
    this.swingTimer = 0.34;
  }

  animate(dt, action = "idle") {
    this.animPhase += dt * (action === "run" ? 13 : action === "walk" ? 8.5 : action === "swim" ? 6.5 : 2.6);
    if (this.swingTimer > 0) this.swingTimer = Math.max(0, this.swingTimer - dt);

    if (action === "downed" || this.status === "downed") {
      this.bodyGroup.rotation.x = Math.PI * 0.48;
      this.bodyGroup.position.y = 0.25;
      return;
    }

    this.bodyGroup.rotation.x = 0;
    this.bodyGroup.position.y = action === "swim" ? -0.45 : action === "sail" ? 0.62 : 0;

    if (action === "walk" || action === "run") {
      const amp = action === "run" ? 0.85 : 0.48;
      const swing = Math.sin(this.animPhase) * amp;
      this.leftLegPivot.rotation.x = swing;
      this.rightLegPivot.rotation.x = -swing;
      this.leftArmPivot.rotation.x = -swing * 0.8;
      this.rightArmPivot.rotation.x = this.swingTimer > 0 ? -1.45 * Math.sin(this.swingTimer * 9) : swing * 0.8;
    } else if (action === "swim") {
      const stroke = Math.sin(this.animPhase) * 0.9;
      this.bodyGroup.rotation.x = 0.6;
      this.leftArmPivot.rotation.x = -1.2 + stroke;
      this.rightArmPivot.rotation.x = -1.2 - stroke;
      this.leftLegPivot.rotation.x = stroke * 0.5;
      this.rightLegPivot.rotation.x = -stroke * 0.5;
    } else if (action === "jump") {
      this.leftLegPivot.rotation.x = 0.45;
      this.rightLegPivot.rotation.x = -0.35;
      this.leftArmPivot.rotation.x = -0.5;
      this.rightArmPivot.rotation.x = -0.5;
    } else if (action === "sail") {
      this.leftLegPivot.rotation.x = 0;
      this.rightLegPivot.rotation.x = 0;
      this.leftArmPivot.rotation.x = -0.5;
      this.rightArmPivot.rotation.x = -0.5;
    } else {
      // Gentle idle breathing
      const b = Math.sin(this.animPhase) * 0.04;
      this.leftLegPivot.rotation.x = 0;
      this.rightLegPivot.rotation.x = 0;
      this.leftArmPivot.rotation.x = b;
      this.rightArmPivot.rotation.x =
        this.swingTimer > 0 || action === "chop" || action === "attack"
          ? -1.35 * Math.abs(Math.sin(this.animPhase * 2.2))
          : -b;
    }
  }

  dispose() {
    if (this.toolMaterials) {
      this.toolMaterials.forEach((mat) => mat.dispose());
      this.toolMaterials = [];
    }
    if (this.labelTex) {
      this.labelTex.dispose();
      this.labelTex = null;
    }
    this.root.dispose(false, true);
  }
}
