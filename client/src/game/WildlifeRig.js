// Stylized animated wildlife rigs: Shark (Photo 5!), Jungle Boar, and Beach Crab
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";

export class WildlifeRig {
  constructor(scene, data) {
    this.scene = scene;
    this.id = data.id;
    this.type = data.type;
    this.phase = Math.random() * 6.28;
    this.root = new TransformNode(`wild_${this.id}`, scene);
    this.tailPivot = null;
    this._build();
    this.root.position.set(data.x || 0, data.y || 0, data.z || 0);
    this.root.rotation.y = data.rot || 0;
  }

  _build() {
    const s = this.scene;
    if (this.type === "shark") {
      const mat = new StandardMaterial(`shk_${this.id}`, s);
      mat.diffuseColor = new Color3(0.32, 0.42, 0.5);
      mat.specularColor = new Color3(0.45, 0.55, 0.65);

      const body = MeshBuilder.CreateSphere(`shkb_${this.id}`, { diameter: 1.0, segments: 10 }, s);
      body.scaling.set(0.9, 0.72, 3.2);
      body.material = mat;
      body.parent = this.root;

      // Iconic dorsal fin breaking the water surface (Photo 5!)
      const fin = MeshBuilder.CreateBox(`shkf_${this.id}`, { width: 0.14, height: 1.15, depth: 0.75 }, s);
      fin.position.set(0, 0.68, 0.1);
      fin.rotation.x = -0.38;
      fin.material = mat;
      fin.parent = this.root;

      // Animated tail
      this.tailPivot = new TransformNode(`shktp_${this.id}`, s);
      this.tailPivot.position.set(0, 0, -1.55);
      this.tailPivot.parent = this.root;
      const tail = MeshBuilder.CreateBox(`shkt_${this.id}`, { width: 0.14, height: 0.95, depth: 0.8 }, s);
      tail.position.z = -0.35;
      tail.material = mat;
      tail.parent = this.tailPivot;
    } else if (this.type === "boar") {
      const mat = new StandardMaterial(`br_${this.id}`, s);
      mat.diffuseColor = new Color3(0.38, 0.25, 0.18);
      const tuskMat = new StandardMaterial(`bt_${this.id}`, s);
      tuskMat.diffuseColor = new Color3(0.92, 0.88, 0.76);

      const body = MeshBuilder.CreateBox(`brb_${this.id}`, { width: 0.82, height: 0.68, depth: 1.38 }, s);
      body.position.y = 0.58;
      body.material = mat;
      body.parent = this.root;

      const snout = MeshBuilder.CreateBox(`brs_${this.id}`, { width: 0.42, height: 0.34, depth: 0.36 }, s);
      snout.position.set(0, 0.56, 0.82);
      snout.material = mat;
      snout.parent = this.root;

      [-0.18, 0.18].forEach((tx, i) => {
        const tusk = MeshBuilder.CreateCylinder(`btk_${this.id}_${i}`, { diameterBottom: 0.08, diameterTop: 0.01, height: 0.28 }, s);
        tusk.rotation.x = Math.PI / 2 - 0.5;
        tusk.position.set(tx, 0.52, 0.98);
        tusk.material = tuskMat;
        tusk.parent = this.root;
      });
    } else {
      // Beach crab
      const mat = new StandardMaterial(`cb_${this.id}`, s);
      mat.diffuseColor = new Color3(0.84, 0.32, 0.22);
      const shell = MeshBuilder.CreateSphere(`cbs_${this.id}`, { diameter: 0.65, segments: 8 }, s);
      shell.scaling.set(1.3, 0.5, 0.95);
      shell.position.y = 0.24;
      shell.material = mat;
      shell.parent = this.root;

      [-0.45, 0.45].forEach((cx, i) => {
        const claw = MeshBuilder.CreateSphere(`cbc_${this.id}_${i}`, { diameter: 0.24, segments: 6 }, s);
        claw.position.set(cx, 0.22, 0.38);
        claw.material = mat;
        claw.parent = this.root;
      });
    }
  }

  animate(dt) {
    this.phase += dt * 5.2;
    if (this.tailPivot) {
      this.tailPivot.rotation.y = Math.sin(this.phase) * 0.42;
    }
  }

  dispose() {
    this.root.dispose(false, true);
  }
}
