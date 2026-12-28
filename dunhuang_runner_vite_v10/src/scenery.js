import * as THREE from "three";

const ASSETS = {
  lanternLeft: "./assets/scenery/lantern_left.png",
  lanternRight: "./assets/scenery/lantern_right.png",
  railLeft: "./assets/scenery/rail_left.png",
  railRight: "./assets/scenery/rail_right.png"
};

function textureAspect(tex){
  const im=tex?.image;
  return im?.width && im?.height ? im.width/im.height : 1;
}

function makeSprite(tex,width,{opacity=1,depthTest=true,renderOrder=0}={}){
  const mat=new THREE.SpriteMaterial({
    map:tex,
    transparent:true,
    opacity,
    depthWrite:false,
    depthTest,
    toneMapped:true
  });
  const s=new THREE.Sprite(mat);
  s.scale.set(width,width/textureAspect(tex),1);
  s.renderOrder=renderOrder;
  return s;
}

export class ParallaxScenery {
  constructor({group,loader,maxAnisotropy=1}) {
    this.group=group;
    this.loader=loader;
    this.maxAnisotropy=maxAnisotropy;
    this.textures={};
    this.layers=[];
    this.recycled=[];
  }

  async load() {
    await Promise.all(Object.entries(ASSETS).map(async ([key,url])=>{
      const tex=await this.loader.loadAsync(url);
      tex.colorSpace=THREE.SRGBColorSpace;
      tex.anisotropy=this.maxAnisotropy;
      tex.minFilter=THREE.LinearMipmapLinearFilter;
      tex.magFilter=THREE.LinearFilter;
      this.textures[key]=tex;
    }));
  }

  create() {
    this.clear();
    // The distant PNG is already a complete panorama; only recycle foreground
    // bridge pieces here so the mural, moon and gate aren't drawn a second time.
    for(let i=0;i<6;i++){
      const z=-4-i*15;
      this.addRecycle("railLeft",-7.7,.05,z,5.8,.96,.92,90);
      this.addRecycle("railRight",7.7,.05,z,5.8,.96,.92,90);
    }

    for(let i=0;i<4;i++){
      const z=-10-i*24;
      this.addRecycle("lanternLeft",-7.25,1.22,z,2.2,1.0,.88,96,{glow:true});
      this.addRecycle("lanternRight",7.25,1.22,z,2.2,1.0,.88,96,{glow:true});
    }
  }

  clear() {
    while(this.group.children.length) this.group.remove(this.group.children[0]);
    this.layers=[];
    this.recycled=[];
  }

  addStatic(key,x,y,z,width,opacity=1,renderOrder=0) {
    const s=makeSprite(this.textures[key],width,{opacity,renderOrder});
    s.position.set(x,y,z);
    s.userData={type:"static",baseX:x,baseY:y,baseZ:z,phase:this.layers.length*.73};
    this.group.add(s);
    this.layers.push(s);
    return s;
  }

  addDrift(key,x,y,z,width,opacity=1,speedFactor=.12) {
    const s=makeSprite(this.textures[key],width,{opacity,renderOrder:-6});
    s.position.set(x,y,z);
    s.userData={type:"drift",baseX:x,baseY:y,baseZ:z,phase:this.layers.length*.91,speedFactor};
    this.group.add(s);
    this.layers.push(s);
    return s;
  }

  addRecycle(key,x,y,z,width,opacity=1,speedFactor=1,wrapDistance=80,{glow=false}={}) {
    const s=makeSprite(this.textures[key],width,{opacity,renderOrder:5});
    s.position.set(x,y,z);
    s.userData={
      type:"recycle",baseX:x,baseY:y,baseZ:z,phase:this.layers.length*.57,
      speedFactor,wrapDistance,glow
    };
    this.group.add(s);
    this.layers.push(s);
    this.recycled.push(s);
    return s;
  }

  update(dt,speed,time,{frozen=false}={}) {
    for(const s of this.layers){
      const d=s.userData;
      if(d.type==="drift"){
        if(!frozen) s.position.z += speed*dt*d.speedFactor;
        if(s.position.z>3) s.position.z-=85;
        s.position.x=d.baseX + Math.sin(time*.22+d.phase)*.55;
        s.position.y=d.baseY + Math.sin(time*.18+d.phase)*.10;
      }else if(d.type==="recycle"){
        if(!frozen) s.position.z += speed*dt*d.speedFactor;
        if(s.position.z>11) s.position.z-=d.wrapDistance;
        s.position.x=d.baseX + Math.sin(time*.8+d.phase)*.025;
        if(d.glow){
          s.material.opacity=.82 + Math.sin(time*4.2+d.phase)*.10;
        }
      }else if(d.type==="static"){
        s.position.x=d.baseX+Math.sin(time*.12+d.phase)*.035;
      }
    }
  }

  setHero() {
    // Deterministic presentation state for screenshot A/B.
    for(const s of this.layers){
      const d=s.userData;
      s.position.x=d.baseX;
      s.position.y=d.baseY;
      s.position.z=d.baseZ;
      if(d.glow) s.material.opacity=.9;
    }
  }
}
