import * as THREE from 'three';

// Texture coordinates measured against the full camera frames, not a flat
// backdrop. Each wall follows its own 3D orientation and receives local light.
// Source photos, authors and licences: public/coast/CREDITS.txt.
type Panel = [number, number, number, number];

function photo(name:string) {
  const map = new THREE.TextureLoader().load('/coast/'+name+'.jpg');
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

function wallUvs(geo:THREE.BoxGeometry, front:Panel, side:Panel) {
  const uv=geo.attributes.uv;
  const normal=geo.attributes.normal;
  for(let i=0;i<uv.count;i++) {
    const [x,y,w,h]=Math.abs(normal.getZ(i))>0.5?front:side;
    const v=Math.abs(normal.getY(i))>0.5?0.98:uv.getY(i);
    uv.setXY(i,(x+uv.getX(i)*w)/1024,1-(y+(1-v)*h)/768);
  }
}

export function dressDistrict(blocks:THREE.InstancedMesh[],root:THREE.Group) {
  const siming=photo('siming'),wanshi=photo('wanshi');
  const facades:[THREE.Texture,Panel,Panel][]=[
    [wanshi,[363,427,112,218],[38,380,108,185]],
    [siming,[267,160,133,150],[520,244,78,190]],
    [siming,[744,310,62,142],[717,329,22,110]]
  ];
  const roofMaterial=new THREE.MeshStandardMaterial({color:'#918981',roughness:0.8});
  const roofs=new THREE.InstancedMesh(new THREE.BoxGeometry(),roofMaterial,480);
  const base=new THREE.Matrix4(),top=new THREE.Matrix4(),v=new THREE.Vector3();
  let count=0;
  blocks.forEach((batch,i)=>{
    const [map,front,side]=facades[i];
    const material=batch.material as THREE.MeshStandardMaterial;
    // The light atlas needs whole-wall UVs, independently of the photo crop.
    batch.geometry.setAttribute('uv1',batch.geometry.attributes.uv.clone());
    if(material.emissiveMap)material.emissiveMap.channel=1;
    wallUvs(batch.geometry as THREE.BoxGeometry,front,side);
    material.map?.dispose();
    material.map=map;
    material.color.setScalar(1.32);
    material.roughness=i===1?0.26:0.68;
    material.metalness=i===1?0.38:0.05;
    for(let j=0;j<batch.count;j++){
      batch.getMatrixAt(j,base);
      v.setFromMatrixScale(base);
      if(v.y<22 || j%3===0)continue;
      top.makeScale(0.50+0.18*Math.cos(j),3.2/v.y,0.48);
      top.setPosition(0.13*Math.sin(j),0.5+1.5/v.y,0);
      roofs.setMatrixAt(count++,top.premultiply(base));
    }
  });
  roofs.count=count;
  root.add(roofs);
}

// Sample wooded slopes from the Yanwu approach photo. Mirrored patches
// avoid hard seams. The mesh retains its original height and normals.
export function woodland() {
  const trees=photo('yanwu');
  return (surface:THREE.MeshStandardMaterial)=>{
    surface.onBeforeCompile=shader=>{
      shader.uniforms.uForest={value:trees};
      shader.fragmentShader='uniform sampler2D uForest;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        vec2 uvForest = abs(fract(vMapUv*vec2(0.28,0.38))*2.-1.);
        vec3 canopy = texture2D(uForest, vec2(0.732,0.369)+uvForest*vec2(0.115,0.108)).rgb;
        diffuseColor.rgb *= vec3(0.64)+canopy*vec3(28.,22.,18.);
      `);
    };
  };
}
