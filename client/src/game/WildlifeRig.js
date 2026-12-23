// Stylized animated wildlife rigs:
// Shark, Jungle Boar, Beach Crab, Rabbit, Monkey, Sheep, Pig, and Friendly Dog
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";

function mkMat(scene, name, r, g, b, spec = 0.08) {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = new Color3(r, g, b);
  m.specularColor = new Color3(spec, spec, spec);
  return m;
}

export class WildlifeRig {
  constructor(scene, data) {
    this.scene = scene;
    this.id = data.id;
    this.type = data.type;
    this.phase = Math.random() * 6.28;
    this.root = new TransformNode(`wild_${this.id}`, scene);
    this.bodyGroup = new TransformNode(`wb_${this.id}`, scene);
    this.bodyGroup.parent = this.root;
    this.tailPivot = null;
    this.legPivots = [];
    this._build();
    this.root.position.set(data.x || 0, data.y || 0, data.z || 0);
    this.root.rotation.y = data.rot || 0;
  }

  _addLegs(parent, xOff, zFront, zBack, legH, legRad, mat) {
    const coords = [
      [-xOff, zFront],
      [xOff, zFront],
      [-xOff, zBack],
      [xOff, zBack],
    ];
    coords.forEach(([lx, lz], i) => {
      const p = new TransformNode(`wl_${this.id}_${i}`, this.scene);
      p.position.set(lx, legH, lz);
      p.parent = parent;
      const leg = MeshBuilder.CreateCylinder(`wlm_${this.id}_${i}`, {
        diameter: legRad * 2,
        height: legH,
        tessellation: 6,
      }, this.scene);
      leg.position.y = -legH * 0.5;
      leg.material = mat;
      leg.parent = p;
      this.legPivots.push(p);
    });
  }

  _addEyes(parent, y, z, xOff, size = 0.055) {
    const eyeMat = mkMat(this.scene, `weye_${this.id}`, 0.06, 0.05, 0.05, 0.4);
    [-xOff, xOff].forEach((ex, i) => {
      const eye = MeshBuilder.CreateSphere(`wey_${this.id}_${i}`, { diameter: size, segments: 6 }, this.scene);
      eye.position.set(ex, y, z);
      eye.material = eyeMat;
      eye.parent = parent;
    });
  }

  _build() {
    const s = this.scene;
    const g = this.bodyGroup;

    if (this.type === "shark") {
      const mat = mkMat(s, `shk_${this.id}`, 0.32, 0.42, 0.5, 0.45);
      const body = MeshBuilder.CreateSphere(`shkb_${this.id}`, { diameter: 1.0, segments: 10 }, s);
      body.scaling.set(0.9, 0.72, 3.2);
      body.material = mat;
      body.parent = g;

      const fin = MeshBuilder.CreateBox(`shkf_${this.id}`, { width: 0.14, height: 1.15, depth: 0.75 }, s);
      fin.position.set(0, 0.68, 0.1);
      fin.rotation.x = -0.38;
      fin.material = mat;
      fin.parent = g;

      this.tailPivot = new TransformNode(`shktp_${this.id}`, s);
      this.tailPivot.position.set(0, 0, -1.55);
      this.tailPivot.parent = g;
      const tail = MeshBuilder.CreateBox(`shkt_${this.id}`, { width: 0.14, height: 0.95, depth: 0.8 }, s);
      tail.position.z = -0.35;
      tail.material = mat;
      tail.parent = this.tailPivot;
    } else if (this.type === "boar") {
      const mat = mkMat(s, `br_${this.id}`, 0.38, 0.25, 0.18);
      const tuskMat = mkMat(s, `bt_${this.id}`, 0.92, 0.88, 0.76);
      this._addLegs(g, 0.26, 0.42, -0.42, 0.38, 0.08, mat);

      const body = MeshBuilder.CreateSphere(`brb_${this.id}`, { diameter: 0.9, segments: 8 }, s);
      body.scaling.set(0.92, 0.76, 1.55);
      body.position.y = 0.62;
      body.material = mat;
      body.parent = g;

      const snout = MeshBuilder.CreateCylinder(`brs_${this.id}`, { diameter: 0.32, height: 0.28, tessellation: 8 }, s);
      snout.rotation.x = Math.PI / 2;
      snout.position.set(0, 0.56, 0.78);
      snout.material = mat;
      snout.parent = g;
      this._addEyes(g, 0.72, 0.62, 0.18, 0.06);

      [-0.14, 0.14].forEach((tx, i) => {
        const tusk = MeshBuilder.CreateCylinder(`btk_${this.id}_${i}`, { diameterBottom: 0.07, diameterTop: 0.01, height: 0.26 }, s);
        tusk.rotation.x = Math.PI / 2 - 0.5;
        tusk.position.set(tx, 0.52, 0.92);
        tusk.material = tuskMat;
        tusk.parent = g;
      });
    } else if (this.type === "rabbit") {
      const furMat = mkMat(s, `rb_${this.id}`, 0.86, 0.82, 0.76, 0.04);
      const earMat = mkMat(s, `rbe_${this.id}`, 0.92, 0.74, 0.74, 0.04);
      const body = MeshBuilder.CreateSphere(`rbb_${this.id}`, { diameter: 0.44, segments: 8 }, s);
      body.scaling.set(0.9, 0.82, 1.25);
      body.position.set(0, 0.22, 0);
      body.material = furMat;
      body.parent = g;

      const head = MeshBuilder.CreateSphere(`rbh_${this.id}`, { diameter: 0.28, segments: 8 }, s);
      head.position.set(0, 0.36, 0.24);
      head.material = furMat;
      head.parent = g;
      this._addEyes(g, 0.4, 0.35, 0.07, 0.04);

      // Long bunny ears
      [-0.06, 0.06].forEach((ex, i) => {
        const ear = MeshBuilder.CreateCylinder(`rber_${this.id}_${i}`, { diameterBottom: 0.07, diameterTop: 0.035, height: 0.28, tessellation: 6 }, s);
        ear.position.set(ex, 0.56, 0.2);
        ear.rotation.x = -0.18;
        ear.rotation.z = ex > 0 ? -0.12 : 0.12;
        ear.material = i === 0 ? furMat : earMat;
        ear.parent = g;
      });

      // Fluffy cotton tail
      const tail = MeshBuilder.CreateSphere(`rbt_${this.id}`, { diameter: 0.14, segments: 6 }, s);
      tail.position.set(0, 0.22, -0.28);
      tail.material = mkMat(s, `rbwt_${this.id}`, 0.98, 0.98, 0.96, 0.02);
      tail.parent = g;
    } else if (this.type === "monkey") {
      const furMat = mkMat(s, `mk_${this.id}`, 0.46, 0.29, 0.16, 0.06);
      const faceMat = mkMat(s, `mkf_${this.id}`, 0.82, 0.66, 0.5, 0.04);
      this._addLegs(g, 0.16, 0.18, -0.18, 0.42, 0.055, furMat);

      const torso = MeshBuilder.CreateSphere(`mkt_${this.id}`, { diameter: 0.48, segments: 8 }, s);
      torso.scaling.set(0.88, 1.15, 0.85);
      torso.position.set(0, 0.58, 0);
      torso.material = furMat;
      torso.parent = g;

      const head = MeshBuilder.CreateSphere(`mkh_${this.id}`, { diameter: 0.36, segments: 8 }, s);
      head.position.set(0, 0.92, 0.12);
      head.material = furMat;
      head.parent = g;

      const face = MeshBuilder.CreateSphere(`mkfc_${this.id}`, { diameter: 0.24, segments: 8 }, s);
      face.position.set(0, 0.9, 0.23);
      face.material = faceMat;
      face.parent = g;
      this._addEyes(g, 0.94, 0.33, 0.065, 0.042);

      // Round monkey ears
      [-0.19, 0.19].forEach((ex, i) => {
        const ear = MeshBuilder.CreateSphere(`mke_${this.id}_${i}`, { diameter: 0.11, segments: 6 }, s);
        ear.position.set(ex, 0.93, 0.1);
        ear.material = faceMat;
        ear.parent = g;
      });

      // Curled swinging tail
      this.tailPivot = new TransformNode(`mktp_${this.id}`, s);
      this.tailPivot.position.set(0, 0.52, -0.22);
      this.tailPivot.parent = g;
      const tail = MeshBuilder.CreateCylinder(`mktl_${this.id}`, { diameter: 0.05, height: 0.65, tessellation: 6 }, s);
      tail.rotation.x = -0.9;
      tail.position.set(0, 0.2, -0.24);
      tail.material = furMat;
      tail.parent = this.tailPivot;
    } else if (this.type === "sheep") {
      const woolMat = mkMat(s, `sh_${this.id}`, 0.93, 0.91, 0.85, 0.02);
      const darkMat = mkMat(s, `shd_${this.id}`, 0.22, 0.2, 0.19, 0.06);
      this._addLegs(g, 0.2, 0.32, -0.32, 0.42, 0.06, darkMat);

      // Fluffy layered wool body
      const body = MeshBuilder.CreateSphere(`shb_${this.id}`, { diameter: 0.86, segments: 9 }, s);
      body.scaling.set(0.95, 0.85, 1.32);
      body.position.set(0, 0.68, 0);
      body.material = woolMat;
      body.parent = g;

      const puff = MeshBuilder.CreateSphere(`shp_${this.id}`, { diameter: 0.5, segments: 8 }, s);
      puff.position.set(0, 0.88, 0.38);
      puff.material = woolMat;
      puff.parent = g;

      const head = MeshBuilder.CreateSphere(`shh_${this.id}`, { diameter: 0.38, segments: 8 }, s);
      head.scaling.set(0.88, 0.88, 1.15);
      head.position.set(0, 0.78, 0.62);
      head.material = darkMat;
      head.parent = g;
      this._addEyes(g, 0.84, 0.78, 0.09, 0.048);

      [-0.2, 0.2].forEach((ex, i) => {
        const ear = MeshBuilder.CreateBox(`she_${this.id}_${i}`, { width: 0.16, height: 0.06, depth: 0.09 }, s);
        ear.position.set(ex, 0.82, 0.56);
        ear.rotation.z = ex > 0 ? -0.35 : 0.35;
        ear.material = darkMat;
        ear.parent = g;
      });
    } else if (this.type === "pig") {
      const pinkMat = mkMat(s, `pg_${this.id}`, 0.92, 0.66, 0.68, 0.06);
      const snoutMat = mkMat(s, `pgs_${this.id}`, 0.85, 0.5, 0.54, 0.08);
      this._addLegs(g, 0.22, 0.34, -0.34, 0.32, 0.075, pinkMat);

      const body = MeshBuilder.CreateSphere(`pgb_${this.id}`, { diameter: 0.8, segments: 8 }, s);
      body.scaling.set(0.95, 0.78, 1.42);
      body.position.set(0, 0.54, 0);
      body.material = pinkMat;
      body.parent = g;

      const head = MeshBuilder.CreateSphere(`pgh_${this.id}`, { diameter: 0.48, segments: 8 }, s);
      head.position.set(0, 0.62, 0.56);
      head.material = pinkMat;
      head.parent = g;

      const snout = MeshBuilder.CreateCylinder(`pgsn_${this.id}`, { diameter: 0.22, height: 0.14, tessellation: 8 }, s);
      snout.rotation.x = Math.PI / 2;
      snout.position.set(0, 0.56, 0.79);
      snout.material = snoutMat;
      snout.parent = g;
      this._addEyes(g, 0.7, 0.74, 0.11, 0.048);

      [-0.16, 0.16].forEach((ex, i) => {
        const ear = MeshBuilder.CreateBox(`pge_${this.id}_${i}`, { width: 0.12, height: 0.14, depth: 0.06 }, s);
        ear.position.set(ex, 0.8, 0.52);
        ear.rotation.z = ex > 0 ? -0.3 : 0.3;
        ear.material = snoutMat;
        ear.parent = g;
      });
    } else if (this.type === "dog") {
      const coatMat = mkMat(s, `dg_${this.id}`, 0.74, 0.52, 0.3, 0.06);
      const collarMat = mkMat(s, `dgc_${this.id}`, 0.82, 0.22, 0.18, 0.15);
      const noseMat = mkMat(s, `dgn_${this.id}`, 0.12, 0.1, 0.09, 0.4);
      this._addLegs(g, 0.16, 0.34, -0.34, 0.42, 0.055, coatMat);

      const body = MeshBuilder.CreateSphere(`dgb_${this.id}`, { diameter: 0.58, segments: 8 }, s);
      body.scaling.set(0.84, 0.76, 1.65);
      body.position.set(0, 0.56, 0);
      body.material = coatMat;
      body.parent = g;

      const collar = MeshBuilder.CreateTorus(`dgcl_${this.id}`, { diameter: 0.3, thickness: 0.06, tessellation: 12 }, s);
      collar.rotation.x = Math.PI / 2 - 0.35;
      collar.position.set(0, 0.72, 0.36);
      collar.material = collarMat;
      collar.parent = g;

      const head = MeshBuilder.CreateSphere(`dgh_${this.id}`, { diameter: 0.38, segments: 8 }, s);
      head.position.set(0, 0.84, 0.48);
      head.material = coatMat;
      head.parent = g;

      const muzzle = MeshBuilder.CreateBox(`dgm_${this.id}`, { width: 0.16, height: 0.12, depth: 0.22 }, s);
      muzzle.position.set(0, 0.79, 0.68);
      muzzle.material = coatMat;
      muzzle.parent = g;

      const nose = MeshBuilder.CreateSphere(`dgns_${this.id}`, { diameter: 0.075, segments: 6 }, s);
      nose.position.set(0, 0.82, 0.8);
      nose.material = noseMat;
      nose.parent = g;
      this._addEyes(g, 0.89, 0.63, 0.085, 0.046);

      // Pointy friendly dog ears
      [-0.12, 0.12].forEach((ex, i) => {
        const ear = MeshBuilder.CreateCylinder(`dge_${this.id}_${i}`, { diameterBottom: 0.11, diameterTop: 0.02, height: 0.18, tessellation: 6 }, s);
        ear.position.set(ex, 1.04, 0.44);
        ear.rotation.z = ex > 0 ? -0.18 : 0.18;
        ear.material = coatMat;
        ear.parent = g;
      });

      // Wagging tail!
      this.tailPivot = new TransformNode(`dgtp_${this.id}`, s);
      this.tailPivot.position.set(0, 0.62, -0.44);
      this.tailPivot.parent = g;
      const tail = MeshBuilder.CreateCylinder(`dgt_${this.id}`, { diameterBottom: 0.06, diameterTop: 0.03, height: 0.42, tessellation: 6 }, s);
      tail.rotation.x = -0.65;
      tail.position.set(0, 0.16, -0.14);
      tail.material = coatMat;
      tail.parent = this.tailPivot;
    } else {
      // Beach crab
      const mat = mkMat(s, `cb_${this.id}`, 0.84, 0.32, 0.22);
      const shell = MeshBuilder.CreateSphere(`cbs_${this.id}`, { diameter: 0.65, segments: 8 }, s);
      shell.scaling.set(1.3, 0.5, 0.95);
      shell.position.y = 0.24;
      shell.material = mat;
      shell.parent = g;

      [-0.45, 0.45].forEach((cx, i) => {
        const claw = MeshBuilder.CreateSphere(`cbc_${this.id}_${i}`, { diameter: 0.24, segments: 6 }, s);
        claw.position.set(cx, 0.22, 0.38);
        claw.material = mat;
        claw.parent = g;
      });
    }
  }

  animate(dt) {
    this.phase += dt * (this.type === "rabbit" ? 7.0 : this.type === "dog" ? 8.5 : 5.2);

    if (this.type === "rabbit") {
      // Cute bunny hop!
      this.bodyGroup.position.y = Math.abs(Math.sin(this.phase * 0.7)) * 0.16;
      this.bodyGroup.rotation.x = Math.sin(this.phase * 0.7) * 0.12;
      return;
    }

    if (this.tailPivot) {
      if (this.type === "dog") {
        this.tailPivot.rotation.z = Math.sin(this.phase * 1.4) * 0.52;
      } else {
        this.tailPivot.rotation.y = Math.sin(this.phase) * 0.42;
      }
    }

    if (this.legPivots.length === 4) {
      const s = Math.sin(this.phase * 0.9) * 0.22;
      this.legPivots[0].rotation.x = s;
      this.legPivots[1].rotation.x = -s;
      this.legPivots[2].rotation.x = -s;
      this.legPivots[3].rotation.x = s;
    }
  }

  dispose() {
    this.root.dispose(false, true);
  }
}
