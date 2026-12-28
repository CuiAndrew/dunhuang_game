import * as THREE from "three";

export class SpriteSequence {
  constructor(textures, fps=12) {
    this.textures = textures;
    this.fps = fps;
    this.time = 0;
    this.frame = 0;
  }

  reset(material) {
    this.time = 0;
    this.frame = 0;
    if (material && this.textures.length) material.map = this.textures[0];
  }

  update(dt, material) {
    if (!this.textures.length || !material) return 0;
    this.time += dt;
    const next = Math.floor(this.time * this.fps) % this.textures.length;
    if (next !== this.frame || material.map !== this.textures[next]) {
      this.frame = next;
      material.map = this.textures[next];
      material.needsUpdate = true;
    }
    return this.frame;
  }

  setFrame(frame, material) {
    if (!this.textures.length || !material) return;
    this.frame = ((frame % this.textures.length) + this.textures.length) % this.textures.length;
    material.map = this.textures[this.frame];
    material.needsUpdate = true;
  }
}

export class RibbonTrail {
  constructor({
    color,
    opacity=.45,
    segments=22,
    length=3.8,
    side=1,
    zOffset=.08
  }) {
    this.segments = segments;
    this.length = length;
    this.side = side;
    this.zOffset = zOffset;

    const positions = new Float32Array(segments * 2 * 3);
    const colors = new Float32Array(segments * 2 * 3);
    const uvs = new Float32Array(segments * 2 * 2);
    const c = new THREE.Color(color);

    for (let i=0; i<segments; i++) {
      const t = i/(segments-1);
      const fade = 1 - t;
      for (let j=0; j<2; j++) {
        const k=(i*2+j)*3;
        const u=(i*2+j)*2;
        colors[k]   = c.r * (0.62 + fade*.38);
        colors[k+1] = c.g * (0.62 + fade*.38);
        colors[k+2] = c.b * (0.62 + fade*.38);
        uvs[u] = t;
        uvs[u+1] = j;
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions,3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors,3));
    geometry.setAttribute("uv", new THREE.BufferAttribute(uvs,2));

    const indices = [];
    for (let i=0; i<segments-1; i++) {
      const a=i*2, b=a+1, c0=a+2, d=a+3;
      indices.push(a,b,c0,b,d,c0);
    }
    geometry.setIndex(indices);

    const material = new THREE.ShaderMaterial({
      transparent:true,
      side:THREE.DoubleSide,
      depthWrite:false,
      depthTest:true,
      blending:THREE.NormalBlending,
      vertexColors:true,
      uniforms:{
        uTime:{value:0},
        uOpacity:{value:opacity},
        uHighlight:{value:new THREE.Color(0xffe6b0)}
      },
      vertexShader:`
        // color is supplied by ShaderMaterial when vertexColors is true.
        varying vec3 vColor;
        varying vec2 vUv;
        void main(){
          vColor = color;
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader:`
        uniform float uTime;
        uniform float uOpacity;
        uniform vec3 uHighlight;
        varying vec3 vColor;
        varying vec2 vUv;

        void main(){
          float edgeA = smoothstep(0.0, 0.24, vUv.y);
          float edgeB = smoothstep(0.0, 0.24, 1.0 - vUv.y);
          float edge = edgeA * edgeB;

          float tail = pow(max(0.0, 1.0 - vUv.x), 0.42);
          float silk = 0.5 + 0.5 * sin(vUv.x * 24.0 - uTime * 5.2 + vUv.y * 2.3);
          float shimmer = smoothstep(0.62, 1.0, silk);

          vec3 color = vColor * (0.92 + shimmer * 0.28);
          color = mix(color, uHighlight, shimmer * 0.16);

          float alpha = uOpacity * edge * tail * (0.84 + shimmer * 0.16);
          if(alpha < 0.015) discard;
          gl_FragColor = vec4(color, alpha);
        }
      `
    });

    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
  }

  update(anchor, time, runPhase=0, intensity=1) {
    const pos = this.mesh.geometry.attributes.position;
    const n = this.segments;
    const phaseOffset = runPhase * Math.PI * 2;

    for (let i=0; i<n; i++) {
      const t=i/(n-1);
      const centerX =
        anchor.x
        + this.side*(.15 + t*1.45)
        + Math.sin(time*5.0 - t*8.5 + phaseOffset)*(.08 + t*.20)*intensity;
      const centerY =
        anchor.y + .72
        - t*1.10
        + Math.sin(time*4.1 - t*7.3 + phaseOffset*.7)*(.04+t*.11)*intensity;
      const centerZ =
        anchor.z - this.zOffset - t*this.length*.18;

      const halfWidth = (.13*(1-t) + .025) * intensity;
      const k0=(i*2)*3, k1=(i*2+1)*3;

      pos.array[k0]   = centerX;
      pos.array[k0+1] = centerY + halfWidth;
      pos.array[k0+2] = centerZ;

      pos.array[k1]   = centerX;
      pos.array[k1+1] = centerY - halfWidth;
      pos.array[k1+2] = centerZ;
    }

    this.mesh.material.uniforms.uTime.value = time;
    pos.needsUpdate=true;
  }
}

export class CameraImpulse {
  constructor() {
    this.value = 0;
    this.velocity = 0;
  }

  kick(amount) {
    this.velocity += amount;
  }

  update(dt) {
    this.velocity += (-this.value*42 - this.velocity*10) * dt;
    this.value += this.velocity * dt;
    return this.value;
  }
}
