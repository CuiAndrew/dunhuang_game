import * as THREE from "three";

// Bronze guardian, adapted from the original Dunhuang theme.
export function createBeast() {
  const root=new THREE.Group();
  const bronze=new THREE.MeshStandardMaterial({color:0x375155,metalness:.36,roughness:.54});
  const gold=new THREE.MeshStandardMaterial({color:0xe8ad53,metalness:.42});
  const ember=new THREE.MeshBasicMaterial({color:0xff5322});
  function add(shape,material,x,y,z) {
    const mesh=new THREE.Mesh(shape,material);
    mesh.position.set(x,y,z);
    root.add(mesh);
    return mesh;
  }
  add(new THREE.DodecahedronGeometry(1,1),bronze,0,1,0).scale.set(1.22,.94,1);
  add(new THREE.TorusGeometry(.91,.09,5,12),gold,0,1,.39);
  for(const side of [-1,1]){
    add(new THREE.ConeGeometry(.22,1,7),gold,.68*side,1.95,0).rotation.z=-side*.42;
    add(new THREE.OctahedronGeometry(.2),ember,.4*side,1.15,.91).scale.set(1,.55,1);
    add(new THREE.DodecahedronGeometry(.35),bronze,.27*side,.78,.94);
  }
  add(new THREE.OctahedronGeometry(.23),gold,0,1.53,.86);
  root.visible=false;
  return root;
}
