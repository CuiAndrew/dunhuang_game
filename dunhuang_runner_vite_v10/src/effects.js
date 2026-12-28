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
    this.group=group;
    this.items=[];
    this.texture=this.makeTexture();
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

  emit(position,{count=5,size=.36,color=0xffcb75,vertical=.45}={}) {
    for(let i=0;i<count;i++){
      const mat=new THREE.SpriteMaterial({
        map:this.texture,
        transparent:true,
        depthWrite:false,
        blending:THREE.AdditiveBlending,
        color,
        opacity:.68
      });
      const s=new THREE.Sprite(mat);
      const scale=size*(.72+Math.random()*.55);
      s.scale.set(scale,scale,1);
      s.position.copy(position);
      s.position.x+=(Math.random()-.5)*.55;
      s.position.y=.05+Math.random()*.12;
      s.position.z+=(Math.random()-.5)*.35;
      s.userData.life=.34+Math.random()*.20;
      s.userData.maxLife=s.userData.life;
      s.userData.v=new THREE.Vector3(
        (Math.random()-.5)*.9,
        vertical+Math.random()*.55,
        .55+Math.random()*1.15
      );
      this.items.push(s);
      this.group.add(s);
    }
  }

  land(position) {
    this.emit(position,{count:13,size:.52,color:0xffbd68,vertical:.72});
  }

  update(dt) {
    for(let i=this.items.length-1;i>=0;i--){
      const s=this.items[i];
      s.userData.life-=dt;
      s.position.addScaledVector(s.userData.v,dt);
      s.userData.v.y-=1.5*dt;
      const t=Math.max(0,s.userData.life/s.userData.maxLife);
      s.material.opacity=.66*t;
      s.scale.multiplyScalar(1+dt*1.8);
      if(s.userData.life<=0){
        s.removeFromParent();
        s.material.dispose();
        this.items.splice(i,1);
      }
    }
  }

  clear() {
    for(const s of this.items) { s.removeFromParent(); s.material.dispose(); }
    this.items.length=0;
  }
}
