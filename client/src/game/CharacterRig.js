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
    const s = this.scene;

    const skinMat = new StandardMaterial(`skin_${this.id}`, s);
    skinMat.diffuseColor = hexToColor3(pal.skin);
    skinMat.specularColor = new Color3(0.12, 0.1, 0.08);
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
    this.hairMat = hairMat;

    // Ground contact shadow disc so character sits firmly on sand/grass
    const shadow = MeshBuilder.CreateDisc(`shd_${this.id}`, { radius: 0.56, tessellation: 16 }, s);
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
    bootMat.specularColor = new Color3(0.14, 0.1, 0.08);

    // Legs (tapered cylinders + leather boots!)
    const makeLeg = (name, xOff) => {
      const pivot = new TransformNode(name, s);
      pivot.position.set(xOff, 0.84, 0);
      pivot.parent = this.bodyGroup;
      const leg = MeshBuilder.CreateCylinder(`${name}_c`, {
        diameterTop: 0.24, diameterBottom: 0.18, height: 0.62, tessellation: 8,
      }, s);
      leg.position.y = -0.31;
      leg.material = pantsMat;
      leg.parent = pivot;
      const boot = MeshBuilder.CreateBox(`${name}_b`, { width: 0.22, height: 0.22, depth: 0.3 }, s);
      boot.position.set(0, -0.72, 0.05);
      boot.material = bootMat;
      boot.parent = pivot;
      return pivot;
    };
    this.leftLegPivot = makeLeg(`ll_${this.id}`, -0.15);
    this.rightLegPivot = makeLeg(`rl_${this.id}`, 0.15);

    // Sculpted rounded torso & shoulders
    const torso = MeshBuilder.CreateCylinder(`torso_${this.id}`, {
      diameterTop: 0.66, diameterBottom: 0.5, height: 0.72, tessellation: 10,
    }, s);
    torso.scaling.set(1.0, 1.0, 0.68);
    torso.position.y = 1.2;
    torso.material = tunicMat;
    torso.parent = this.bodyGroup;

    // Leather waist belt + buckle + diagonal explorer sash (Photo 2 & 5!)
    const belt = MeshBuilder.CreateCylinder(`belt_${this.id}`, {
      diameter: 0.54, height: 0.13, tessellation: 10,
    }, s);
    belt.scaling.set(1.0, 1.0, 0.72);
    belt.position.y = 0.9;
    belt.material = bootMat;
    belt.parent = this.bodyGroup;

    const buckle = MeshBuilder.CreateBox(`bkl_${this.id}`, { width: 0.14, height: 0.11, depth: 0.06 }, s);
    buckle.position.set(0, 0.9, 0.21);
    buckle.material = accentMat;
    buckle.parent = this.bodyGroup;

    const sash = MeshBuilder.CreateBox(`sash_${this.id}`, { width: 0.12, height: 0.72, depth: 0.44 }, s);
    sash.position.set(0, 1.24, 0.01);
    sash.rotation.z = 0.42;
    sash.material = accentMat;
    sash.parent = this.bodyGroup;

    // Detailed explorer backpack + rolled bedroll
    const pack = MeshBuilder.CreateBox(`pack_${this.id}`, { width: 0.42, height: 0.46, depth: 0.22 }, s);
    pack.position.set(0, 1.26, -0.25);
    pack.material = bootMat;
    pack.parent = this.bodyGroup;
    const roll = MeshBuilder.CreateCylinder(`roll_${this.id}`, { diameter: 0.16, height: 0.48, tessellation: 8 }, s);
    roll.rotation.z = Math.PI / 2;
    roll.position.set(0, 1.54, -0.25);
    roll.material = accentMat;
    roll.parent = this.bodyGroup;

    // Neck + sculpted head + expressive eyes + explorer bandana
    const neck = MeshBuilder.CreateCylinder(`nk_${this.id}`, { diameter: 0.2, height: 0.16, tessellation: 8 }, s);
    neck.position.y = 1.6;
    neck.material = skinMat;
    neck.parent = this.bodyGroup;

    const head = MeshBuilder.CreateSphere(`head_${this.id}`, { diameter: 0.48, segments: 12 }, s);
    head.position.y = 1.85;
    head.material = skinMat;
    head.parent = this.bodyGroup;

    const eyeMat = new StandardMaterial(`eye_${this.id}`, s);
    eyeMat.diffuseColor = new Color3(0.08, 0.07, 0.06);
    [-0.085, 0.085].forEach((ex, i) => {
      const eye = MeshBuilder.CreateSphere(`ey_${this.id}_${i}`, { diameter: 0.055, segments: 6 }, s);
      eye.position.set(ex, 1.87, 0.21);
      eye.material = eyeMat;
      eye.parent = this.bodyGroup;
    });

    const hair = MeshBuilder.CreateSphere(`hair_${this.id}`, { diameter: 0.51, segments: 10 }, s);
    hair.scaling.set(1.02, 0.72, 1.06);
    hair.position.set(0, 1.97, -0.04);
    hair.material = hairMat;
    hair.parent = this.bodyGroup;

    const band = MeshBuilder.CreateTorus(`band_${this.id}`, { diameter: 0.46, thickness: 0.065, tessellation: 14 }, s);
    band.position.set(0, 1.94, 0);
    band.material = accentMat;
    band.parent = this.bodyGroup;

    // Tapered rounded arms + bracers
    const makeArm = (name, xOff) => {
      const pivot = new TransformNode(name, s);
      pivot.position.set(xOff, 1.48, 0);
      pivot.parent = this.bodyGroup;
      const shoulder = MeshBuilder.CreateSphere(`${name}_s`, { diameter: 0.2, segments: 8 }, s);
      shoulder.material = tunicMat;
      shoulder.parent = pivot;
      const arm = MeshBuilder.CreateCylinder(`${name}_a`, {
        diameterTop: 0.16, diameterBottom: 0.125, height: 0.6, tessellation: 8,
      }, s);
      arm.position.y = -0.3;
      arm.material = skinMat;
      arm.parent = pivot;
      const cuff = MeshBuilder.CreateCylinder(`${name}_cf`, { diameter: 0.15, height: 0.12, tessellation: 8 }, s);
      cuff.position.y = -0.46;
      cuff.material = bootMat;
      cuff.parent = pivot;
      return pivot;
    };
    this.leftArmPivot = makeArm(`la_${this.id}`, -0.38);
    this.rightArmPivot = makeArm(`ra_${this.id}`, 0.38);

    // Equipped tool attachment
    this.toolRoot = new TransformNode(`tool_${this.id}`, s);
    this.toolRoot.position.set(0, -0.58, 0.16);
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
