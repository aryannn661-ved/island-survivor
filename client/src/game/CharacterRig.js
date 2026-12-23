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

    // Legs (pivoted from hip)
    this.leftLegPivot = new TransformNode(`ll_${this.id}`, s);
    this.leftLegPivot.position.set(-0.16, 0.85, 0);
    this.leftLegPivot.parent = this.bodyGroup;
    const ll = MeshBuilder.CreateBox(`llm_${this.id}`, { width: 0.22, height: 0.82, depth: 0.22 }, s);
    ll.position.y = -0.42;
    ll.material = pantsMat;
    ll.parent = this.leftLegPivot;

    this.rightLegPivot = new TransformNode(`rl_${this.id}`, s);
    this.rightLegPivot.position.set(0.16, 0.85, 0);
    this.rightLegPivot.parent = this.bodyGroup;
    const rl = MeshBuilder.CreateBox(`rlm_${this.id}`, { width: 0.22, height: 0.82, depth: 0.22 }, s);
    rl.position.y = -0.42;
    rl.material = pantsMat;
    rl.parent = this.rightLegPivot;

    // Torso & belt sash (Photo 2 & 5 explorer look!)
    const torso = MeshBuilder.CreateBox(`torso_${this.id}`, { width: 0.56, height: 0.72, depth: 0.34 }, s);
    torso.position.y = 1.22;
    torso.material = tunicMat;
    torso.parent = this.bodyGroup;

    const belt = MeshBuilder.CreateBox(`belt_${this.id}`, { width: 0.6, height: 0.14, depth: 0.38 }, s);
    belt.position.y = 0.92;
    belt.material = accentMat;
    belt.parent = this.bodyGroup;

    // Survivor backpack
    const pack = MeshBuilder.CreateBox(`pack_${this.id}`, { width: 0.42, height: 0.5, depth: 0.22 }, s);
    pack.position.set(0, 1.28, -0.25);
    pack.material = accentMat;
    pack.parent = this.bodyGroup;

    // Head & hair
    const head = MeshBuilder.CreateSphere(`head_${this.id}`, { diameter: 0.48, segments: 10 }, s);
    head.position.y = 1.84;
    head.material = skinMat;
    head.parent = this.bodyGroup;

    const hair = MeshBuilder.CreateSphere(`hair_${this.id}`, { diameter: 0.51, segments: 8 }, s);
    hair.scaling.set(1.0, 0.7, 1.05);
    hair.position.set(0, 1.97, -0.04);
    hair.material = hairMat;
    hair.parent = this.bodyGroup;

    // Arms pivoted at shoulder
    this.leftArmPivot = new TransformNode(`la_${this.id}`, s);
    this.leftArmPivot.position.set(-0.38, 1.5, 0);
    this.leftArmPivot.parent = this.bodyGroup;
    const la = MeshBuilder.CreateBox(`lam_${this.id}`, { width: 0.18, height: 0.68, depth: 0.18 }, s);
    la.position.y = -0.3;
    la.material = skinMat;
    la.parent = this.leftArmPivot;

    this.rightArmPivot = new TransformNode(`ra_${this.id}`, s);
    this.rightArmPivot.position.set(0.38, 1.5, 0);
    this.rightArmPivot.parent = this.bodyGroup;
    const ra = MeshBuilder.CreateBox(`ram_${this.id}`, { width: 0.18, height: 0.68, depth: 0.18 }, s);
    ra.position.y = -0.3;
    ra.material = skinMat;
    ra.parent = this.rightArmPivot;

    // Equipped tool attachment
    this.toolRoot = new TransformNode(`tool_${this.id}`, s);
    this.toolRoot.position.set(0, -0.58, 0.16);
    this.toolRoot.parent = this.rightArmPivot;
    this._rebuildTool(this.equipped);
  }

  _rebuildTool(equipped) {
    this.toolRoot.getChildMeshes().forEach((m) => m.dispose());
    const s = this.scene;
    if (!equipped || equipped === "hand") return;

    const woodMat = new StandardMaterial(`tw_${this.id}`, s);
    woodMat.diffuseColor = new Color3(0.48, 0.31, 0.18);
    const metalMat = new StandardMaterial(`tm_${this.id}`, s);
    metalMat.diffuseColor = equipped === "pickaxe" ? new Color3(0.55, 0.62, 0.72) : new Color3(0.42, 0.44, 0.46);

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
    this.root.dispose();
  }
}
