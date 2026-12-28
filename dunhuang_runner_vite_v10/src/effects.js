import * as THREE from "three";

export function createFlameTexture() {
  const c=document.createElement("canvas");
  c.width=128;c.height=192;
  const g=c.getContext("2d");

  const grad=g.createRadialGradient(64,126,4,64,126,70);
  grad.addColorStop(0,"rgba(255,249,190,1)");
  grad.addColorStop(.22,"rgba(255,211,75,.95)");
  grad.addColorStop(.55,"rgba(255,111,30,.68)");
  grad.addColorStop(1,"rgba(255,64,10,0)");

  g.save();
  g.translate(64,145);
  g.beginPath();
  g.moveTo(0,-135);
  g.bezierCurveTo(34,-86,45,-57,23,-17);
  g.bezierCurveTo(55,-45,61,-5,32,26);
  g.bezierCurveTo(13,45,-15,44,-33,24);
  g.bezierCurveTo(-58,-6,-43,-52,-14,-84);
  g.bezierCurveTo(-10,-102,-6,-119,0,-135);
  g.closePath();
  g.clip();
  g.fillStyle=grad;
  g.fillRect(-70,-150,140,210);
  g.restore();

  const tex=new THREE.CanvasTexture(c);
  tex.colorSpace=THREE.SRGBColorSpace;
  return tex;
}

export function attachBrazierFlames(owner, fxGroup, flameTexture) {
  const flames=[];
  for(let i=0;i<3;i++){
    const mat=new THREE.SpriteMaterial({
      map:flameTexture,
      transparent:true,
      depthWrite:false,
      blending:THREE.AdditiveBlending,
      opacity:.76 - i*.13
    });
    const s=new THREE.Sprite(mat);
    const base=.80-i*.12;
    s.scale.set(base,base*1.55,1);
    s.userData.owner=owner;
    s.userData.index=i;
    s.userData.base=base;
    fxGroup.add(s);
    flames.push(s);
  }
  owner.userData.flames=flames;
  return flames;
}

export function updateBrazierFlames(owner,time) {
  const flames=owner.userData.flames;
  if(!flames)return;
  for(const s of flames){
    const i=s.userData.index;
    const pulse=1+Math.sin(time*(7+i*.8)+i*1.9)*.12;
    s.position.copy(owner.position);
    s.position.x += (i-1)*.10 + Math.sin(time*5+i)*.035;
    s.position.y += .83 + i*.13;
    s.position.z += .03+i*.01;
    s.scale.set(s.userData.base*pulse,s.userData.base*1.55*(1+Math.sin(time*8+i)*.16),1);
    s.material.opacity=.60 + .18*Math.sin(time*6+i*2.2);
  }
}

export function disposeBrazierFlames(owner) {
  const flames=owner.userData.flames;
  if(!flames)return;
  for(const s of flames) { s.removeFromParent(); s.material.dispose(); }
  owner.userData.flames=null;
}


export class FootstepFX {
  constructor(group) {
    this.capacity=96;
    this.live=0;
    this.particles=Array.from({length:this.capacity},()=>({
      position:new THREE.Vector3(), velocity:new THREE.Vector3(), color:new THREE.Color()
    }));
    const geometry=new THREE.BufferGeometry();
    for(const key of ['position','color']){
      const attr=new THREE.BufferAttribute(new Float32Array(this.capacity*3),3);
      geometry.setAttribute(key,attr.setUsage(THREE.DynamicDrawUsage));
    }
    geometry.setDrawRange(0,0);
    this.points=new THREE.Points(geometry,new THREE.PointsMaterial({
      map:this.makeTexture(),size:.58,vertexColors:true,transparent:true,
      blending:THREE.AdditiveBlending,depthWrite:false
    }));
    this.points.frustumCulled=false;
    this.points.renderOrder=18;
    group.add(this.points);
  }

  makeTexture() {
    const c=document.createElement("canvas");
    c.width=c.height=96;
    const g=c.getContext("2d");
    const grad=g.createRadialGradient(48,48,0,48,48,48);
    grad.addColorStop(0,"rgba(255,245,194,.95)");
    grad.addColorStop(.18,"rgba(255,203,92,.72)");
    grad.addColorStop(.48,"rgba(199,126,58,.24)");
    grad.addColorStop(1,"rgba(160,96,40,0)");
    g.fillStyle=grad;g.fillRect(0,0,96,96);
    const tex=new THREE.CanvasTexture(c);
    tex.colorSpace=THREE.SRGBColorSpace;
    return tex;
  }

  // Pickup and footfall particles share one draw call and a bounded pool.
  emit(position,{count=5,size=.36,color=0xffcb75,vertical=.45,pickup=false}={}) {
    for(let i=0;i<count && this.live<this.capacity;i++){
      const p=this.particles[this.live++];
      p.position.copy(position);
      if(!pickup){
        p.position.x+=(Math.random()-.5)*.55;
        p.position.y=-.41+Math.random()*.12;
      }
      p.velocity.set((Math.random()-.5)*(pickup?4:.9),
        vertical+Math.random()*(pickup?2.7:.55),
        pickup?(Math.random()-.5)*2:.55+Math.random()*1.15);
      p.life=p.duration=(pickup?.55:.34)+Math.random()*.18;
      p.color.setHex(color).multiplyScalar(size*1.8);
    }
  }

  burst(position,color) {
    this.emit(position,{count:12,size:.49,color,vertical:.7,pickup:true});
  }

  land(position) {
    this.emit(position,{count:13,size:.52,color:0xffbd68,vertical:.72});
  }

  update(dt) {
    if(!this.live)return;
    const g=this.points.geometry;
    for(let i=0;i<this.live;){
      const p=this.particles[i];
      p.life-=dt;
      if(p.life<=0){
        this.particles[i]=this.particles[--this.live];
        this.particles[this.live]=p;
        continue;
      }
      p.position.addScaledVector(p.velocity,dt);
      p.velocity.y-=3.6*dt;
      const alpha=p.life/p.duration;
      g.attributes.position.setXYZ(i,p.position.x,p.position.y,p.position.z);
      g.attributes.color.setXYZ(i,p.color.r*alpha,p.color.g*alpha,p.color.b*alpha);
      i++;
    }
    g.attributes.position.needsUpdate=g.attributes.color.needsUpdate=true;
    g.setDrawRange(0,this.live);
  }

  clear() {
    this.live=0;
    this.points.geometry.setDrawRange(0,0);
  }
}
