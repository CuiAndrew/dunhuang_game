import * as THREE from "three";

function makeShadowTexture(){
  const c=document.createElement("canvas");
  c.width=256;c.height=128;
  const g=c.getContext("2d");
  const grad=g.createRadialGradient(128,64,6,128,64,110);
  grad.addColorStop(0,"rgba(16,9,8,.60)");
  grad.addColorStop(.42,"rgba(20,12,10,.34)");
  grad.addColorStop(1,"rgba(20,12,10,0)");
  g.fillStyle=grad;
  g.fillRect(0,0,c.width,c.height);
  return new THREE.CanvasTexture(c);
}

function makeShieldMaterial(){
  return new THREE.ShaderMaterial({
    transparent:true,
    depthWrite:false,
    depthTest:true,
    side:THREE.DoubleSide,
    blending:THREE.AdditiveBlending,
    uniforms:{
      uTime:{value:0},
      uOpacity:{value:0}
    },
    vertexShader:`
      varying vec2 vUv;
      void main(){
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
      }
    `,
    fragmentShader:`
      varying vec2 vUv;
      uniform float uTime;
      uniform float uOpacity;

      void main(){
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);

        float outer = (1.0 - smoothstep(0.91, 1.03, r)) * smoothstep(0.72, 0.90, r);
        float inner = (1.0 - smoothstep(0.10, 0.96, r)) * 0.07;
        float wave = 0.5 + 0.5 * sin(r * 31.0 - uTime * 4.8);
        float arc = 0.5 + 0.5 * sin(atan(p.y,p.x) * 4.0 + uTime * 1.7);
        float glint = smoothstep(0.82,1.0,wave) * smoothstep(0.35,0.95,arc);

        vec3 cyan = vec3(0.30, 0.95, 0.90);
        vec3 gold = vec3(1.0, 0.72, 0.30);
        vec3 col = mix(cyan, gold, glint * 0.52);

        float alpha = (outer * (0.48 + glint * 0.35) + inner) * uOpacity;
        if(r > 1.04 || alpha < 0.006) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
}

export class PlayerPresentationFX {
  constructor({scene,camera,roadY,playerZ}) {
    this.scene=scene;
    this.camera=camera;
    this.roadY=roadY;
    this.playerZ=playerZ;

    const shadowTex=makeShadowTexture();
    this.shadow=new THREE.Mesh(
      new THREE.PlaneGeometry(3.8,1.55),
      new THREE.MeshBasicMaterial({
        map:shadowTex,
        transparent:true,
        depthWrite:false,
        depthTest:true,
        opacity:.38,
        color:0x2c1b14
      })
    );
    this.shadow.rotation.x=-Math.PI/2;
    this.shadow.position.set(0,roadY+.025,playerZ+.06);
    this.shadow.renderOrder=2;
    scene.add(this.shadow);

    this.rimTeal=new THREE.Sprite(new THREE.SpriteMaterial({
      transparent:true,
      depthWrite:false,
      depthTest:true,
      blending:THREE.AdditiveBlending,
      color:0x78e8db,
      opacity:.16
    }));
    this.rimGold=new THREE.Sprite(new THREE.SpriteMaterial({
      transparent:true,
      depthWrite:false,
      depthTest:true,
      blending:THREE.AdditiveBlending,
      color:0xffd58a,
      opacity:.085
    }));
    this.rimTeal.renderOrder=13;
    this.rimGold.renderOrder=12;
    scene.add(this.rimGold,this.rimTeal);

    this.shield=new THREE.Mesh(
      new THREE.PlaneGeometry(1,1),
      makeShieldMaterial()
    );
    this.shield.visible=false;
    this.shield.renderOrder=17;
    scene.add(this.shield);
  }

  update({player,state,shieldActive,time,baseY}) {
    if(!player?.material?.map)return;

    const height=Math.max(0,player.position.y-baseY);
    const heightNorm=THREE.MathUtils.clamp(height/3.25,0,1);

    this.shadow.position.x=player.position.x;
    this.shadow.position.z=player.position.z+.10;
    const shadowScale=1-heightNorm*.44;
    const slideBoost=state==="slide"?1.18:1;
    this.shadow.scale.set(shadowScale*slideBoost,shadowScale*(state==="slide"?1.22:1),1);
    this.shadow.material.opacity=.36*(1-heightNorm*.62);

    const tex=player.material.map;
    if (this.rimTeal.material.map !== tex) {
      const first=!this.rimTeal.material.map;
      this.rimTeal.material.map=tex;
      this.rimGold.material.map=tex;
      if(first){this.rimTeal.material.needsUpdate=true;this.rimGold.material.needsUpdate=true;}
    }

    this.rimTeal.center.copy(player.center);
    this.rimGold.center.copy(player.center);
    this.rimTeal.position.copy(player.position);
    this.rimGold.position.copy(player.position);
    this.rimTeal.position.z-=.045;
    this.rimGold.position.z-=.070;
    this.rimTeal.position.x-=.025;
    this.rimGold.position.x+=.035;

    this.rimTeal.scale.copy(player.scale).multiplyScalar(1.045);
    this.rimGold.scale.copy(player.scale).multiplyScalar(1.075);
    this.rimTeal.material.opacity=state==="jump"?.20:.15;
    this.rimGold.material.opacity=state==="jump"?.105:.078;

    this.shield.visible=shieldActive;
    if(shieldActive){
      this.shield.position.copy(player.position);
      this.shield.position.y+=.16;
      this.shield.position.z-=.09;
      this.shield.quaternion.copy(this.camera.quaternion);
      const pulse=1+Math.sin(time*3.2)*.025;
      this.shield.scale.set(5.6*pulse,5.6*pulse,1);
      this.shield.material.uniforms.uTime.value=time;
      this.shield.material.uniforms.uOpacity.value=.72;
    }
  }

  reset(player){
    if(player){
      this.shadow.position.x=player.position.x;
      this.rimTeal.center.copy(player.center);
      this.rimGold.center.copy(player.center);
      this.rimTeal.position.copy(player.position);
      this.rimGold.position.copy(player.position);
    }
    this.shield.visible=false;
  }
}

export class MotionStreakField {
  constructor({group,count=42,seed=20260923}) {
    this.group=group;
    this.count=count;
    this.activeCount=count;
    this.enabled=true;
    this.state=[];
    let s=seed>>>0;
    const rand=()=>{
      s+=0x6D2B79F5;
      let t=s;
      t=Math.imul(t^t>>>15,t|1);
      t^=t+Math.imul(t^t>>>7,t|61);
      return ((t^t>>>14)>>>0)/4294967296;
    };

    const pos=new Float32Array(count*2*3);
    const colors=new Float32Array(count*2*3);

    for(let i=0;i<count;i++){
      const side=rand()<.5?-1:1;
      const x=side*(4.6+rand()*6.8);
      const y=.18+rand()*4.6;
      const z=-5-rand()*92;
      const len=2.2+rand()*7.5;
      const speed=.82+rand()*.52;
      const warm=rand()>.23;
      const c=new THREE.Color(warm?0xffd58a:0x78e8db);
      this.state.push({x,y,z,len,speed,side});

      for(let v=0;v<2;v++){
        const k=(i*2+v)*3;
        colors[k]=c.r;colors[k+1]=c.g;colors[k+2]=c.b;
      }
    }

    const geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.BufferAttribute(pos,3));
    geo.setAttribute("color",new THREE.BufferAttribute(colors,3));

    this.material=new THREE.LineBasicMaterial({
      vertexColors:true,
      transparent:true,
      opacity:.14,
      depthWrite:false,
      depthTest:true,
      blending:THREE.AdditiveBlending
    });
    this.lines=new THREE.LineSegments(geo,this.material);
    this.lines.renderOrder=7;
    group.add(this.lines);
    this.setActiveCount(count);
    this.write();
  }

  setActiveCount(count){
    this.activeCount=Math.max(0,Math.min(this.count,count));
    this.lines.geometry.setDrawRange(0,this.activeCount*2);
    this.lines.visible=this.activeCount>0;
  }

  write(){
    const a=this.lines.geometry.attributes.position.array;
    for(let i=0;i<this.activeCount;i++){
      const d=this.state[i];
      let k=(i*2)*3;
      a[k]=d.x;a[k+1]=d.y;a[k+2]=d.z;
      k=(i*2+1)*3;
      a[k]=d.x;a[k+1]=d.y+.02;a[k+2]=d.z-d.len;
    }
    this.lines.geometry.attributes.position.needsUpdate=true;
  }

  update(dt,speed,visible=true){
    this.lines.visible=visible;
    if(!visible)return;
    const intensity=THREE.MathUtils.clamp((speed-15.2)/5.0,.12,1);
    this.material.opacity=.075+intensity*.17;

    for(let i=0;i<this.activeCount;i++){
      const d=this.state[i];
      d.z+=speed*dt*1.45*d.speed;
      if(d.z>12)d.z=-88-Math.random()*18;
    }
    this.write();
  }

  reset(){
    this.lines.visible=false;
  }
}
