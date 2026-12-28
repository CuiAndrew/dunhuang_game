import * as THREE from "three";

export const BRIDGE_LAYOUT = Object.freeze({
  sectionCount: 26,
  sectionLength: 6.4,
  nearLimit: 12,
  leftEdge: -6.55,
  rightEdge: 6.55,
  railHeight: 1.18
});

const bridgeSpan = BRIDGE_LAYOUT.sectionCount * BRIDGE_LAYOUT.sectionLength;

export function layoutBridgeSections(layout = BRIDGE_LAYOUT) {
  return Array.from(
    { length: layout.sectionCount },
    (_, index) => layout.nearLimit - index * layout.sectionLength
  );
}

export function advanceBridgeZ(z, dt, speed, layout = BRIDGE_LAYOUT) {
  const next = z + Math.max(0, dt) * Math.max(0, speed);
  if (next <= layout.nearLimit) return next;
  const span = layout.sectionCount * layout.sectionLength;
  return next - Math.ceil((next - layout.nearLimit) / span) * span;
}

function createMuralTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext("2d");
  const wash = ctx.createLinearGradient(0, 0, 0, canvas.height);
  wash.addColorStop(0, "#557e77");
  wash.addColorStop(.5, "#315e59");
  wash.addColorStop(1, "#244842");
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = "#d8b779";
  ctx.lineWidth = 5;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.strokeStyle = "rgba(242,218,168,.56)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(16, 16, 480, 128);

  for (const x of [64, 448]) {
    ctx.save();
    ctx.translate(x, 80);
    ctx.strokeStyle = "#d5ae69";
    ctx.fillStyle = "#a65e4d";
    ctx.lineWidth = 2;
    for (let petal = 0; petal < 8; petal++) {
      ctx.save();
      ctx.rotate(petal * Math.PI / 4);
      ctx.beginPath();
      ctx.ellipse(0, -23, 9, 19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fillStyle = "#e5c276";
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ctx.strokeStyle = "rgba(230,199,129,.66)";
  ctx.lineWidth = 2;
  for (let x = 112; x < 410; x += 38) {
    ctx.beginPath();
    ctx.moveTo(x, 48);
    ctx.bezierCurveTo(x + 14, 28, x + 25, 70, x + 38, 50);
    ctx.moveTo(x, 112);
    ctx.bezierCurveTo(x + 14, 92, x + 25, 134, x + 38, 114);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function instanced(geometry, material, count) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}

export class DunhuangBridge {
  constructor() {
    this.group = new THREE.Group();
    this.sectionZ = layoutBridgeSections();
    this.transform = new THREE.Object3D();
    const count = BRIDGE_LAYOUT.sectionCount * 2;
    const length = BRIDGE_LAYOUT.sectionLength;
    const edgeX = [BRIDGE_LAYOUT.leftEdge, BRIDGE_LAYOUT.rightEdge];

    this.wall = instanced(
      new THREE.BoxGeometry(.48, .40, length + .04),
      new THREE.MeshStandardMaterial({ color: 0x73513e, roughness: .86 }),
      count
    );
    this.topRail = instanced(
      new THREE.BoxGeometry(.34, .15, length + .08),
      new THREE.MeshStandardMaterial({
        color: 0xb38a55, roughness: .48, metalness: .20,
        emissive: 0x261606, emissiveIntensity: .24
      }),
      count
    );
    this.posts = instanced(
      new THREE.BoxGeometry(.52, BRIDGE_LAYOUT.railHeight, .48),
      new THREE.MeshStandardMaterial({ color: 0x7b5742, roughness: .82 }),
      count
    );
    this.caps = instanced(
      new THREE.BoxGeometry(.66, .13, .62),
      new THREE.MeshStandardMaterial({ color: 0xc3975b, roughness: .50, metalness: .16 }),
      count
    );

    const panelTexture = createMuralTexture();
    this.panels = instanced(
      new THREE.PlaneGeometry(length - .64, .58),
      new THREE.MeshBasicMaterial({ map: panelTexture, side: THREE.DoubleSide, toneMapped: false }),
      count
    );

    this.meshes = [this.wall, this.topRail, this.posts, this.caps, this.panels];
    this.group.add(...this.meshes);
    this.#updateMatrices(edgeX);
  }

  #updateMatrices(edgeX = [BRIDGE_LAYOUT.leftEdge, BRIDGE_LAYOUT.rightEdge]) {
    this.sectionZ.forEach((z, sectionIndex) => {
      edgeX.forEach((x, sideIndex) => {
        const side = sideIndex === 0 ? -1 : 1;
        const index = sectionIndex * 2 + sideIndex;
        this.#setInstance(this.wall, index, x, -.37, z);
        this.#setInstance(this.topRail, index, x, .49, z);
        this.#setInstance(this.posts, index, x, .02, z);
        this.#setInstance(this.caps, index, x, .66, z);
        this.#setInstance(this.panels, index, side * 6.28, .12, z, -side * Math.PI / 2);
      });
    });
    for (const mesh of this.meshes) mesh.instanceMatrix.needsUpdate = true;
  }

  #setInstance(mesh, index, x, y, z, rotationY = 0) {
    this.transform.position.set(x, y, z);
    this.transform.rotation.set(0, rotationY, 0);
    this.transform.scale.set(1, 1, 1);
    this.transform.updateMatrix();
    mesh.setMatrixAt(index, this.transform.matrix);
  }

  update(dt, speed) {
    for (let i = 0; i < this.sectionZ.length; i++) {
      this.sectionZ[i] = advanceBridgeZ(this.sectionZ[i], dt, speed);
    }
    this.#updateMatrices();
  }

  reset() {
    this.sectionZ = layoutBridgeSections();
    this.#updateMatrices();
  }

  dispose() {
    for (const mesh of this.meshes) {
      this.group.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.meshes.length = 0;
  }
}
