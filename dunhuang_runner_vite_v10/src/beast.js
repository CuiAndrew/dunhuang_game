import * as THREE from "three";

// Camera-relative foreground, below the runner's feet. The rightmost 18%
// belongs to the dash control, even during a double lane change.
export function guardianBounds(gap,lane,phase) {
  const pressure=THREE.MathUtils.clamp((7-gap)/7,0,1);
  const width=.19+.04*pressure;
  const x=.46+.218*THREE.MathUtils.clamp(lane,-1,1);
  const bottom=.997-.009*Math.abs(Math.sin(phase));
  return {x,width,bottom,top:bottom-width*9/16};
}

export function createBeast(texture) {
  const beast=new THREE.Sprite(new THREE.SpriteMaterial({
    map:texture,transparent:true,depthWrite:false,depthTest:false,fog:false
  }));
  beast.center.set(.5,0);
  beast.renderOrder=10; // runner and silk rims are above the guardian
  beast.visible=false;
  beast.userData.lane=0;
  return beast;
}

export function placeGuardian(beast,camera,gap,lane,phase,dt) {
  beast.visible=gap>0 && gap<7;
  if(!beast.visible) return;
  beast.userData.lane=THREE.MathUtils.damp(beast.userData.lane,lane,3,dt);
  const box=guardianBounds(gap,beast.userData.lane,phase);
  const depth=6;
  const height=2*depth*Math.tan(THREE.MathUtils.degToRad(camera.fov*.5));
  const width=height*camera.aspect;
  beast.scale.setScalar(width*box.width);
  beast.position.set((box.x-.5)*width,(.5-box.bottom)*height,-depth)
    .applyQuaternion(camera.quaternion).add(camera.position);
}
