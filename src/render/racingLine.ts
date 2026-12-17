import * as THREE from 'three';
import type { Guidance, RouteGuide } from '../physics/routeGuide';

// One dynamic batch for the entire visible ribbon. Every arrow is anchored
// in track space so it stays still as the vehicle accelerates or brakes.
export class RacingLine {
  readonly root = new THREE.Group();
  private readonly cursor = new THREE.Object3D();
  private readonly chevrons: THREE.InstancedMesh;
  private readonly posts: THREE.InstancedMesh;
  private readonly color = new THREE.Color();
  private readonly up = new THREE.Vector3();
  private readonly forward = new THREE.Vector3();
  private readonly right = new THREE.Vector3();

  constructor() {
    const shape=new THREE.Shape();
    shape.moveTo(-1,-0.62);
    shape.lineTo(0,0.14);shape.lineTo(1,-0.62);shape.lineTo(1,-0.03);
    shape.lineTo(0,0.77);shape.lineTo(-1,-0.03);shape.closePath();
    const geometry = new THREE.ShapeGeometry(shape).rotateX(Math.PI/2);
    this.chevrons=new THREE.InstancedMesh(geometry,new THREE.MeshBasicMaterial({
      side:THREE.DoubleSide,transparent:true,opacity:0.79,depthWrite:false,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
    }),52);
    const banner=document.createElement('canvas');
    banner.width=128;
    banner.height=768;
    const ink=banner.getContext('2d')!;
    ink.fillStyle='#ffca30';
    ink.fillRect(0,0,128,768);
    ink.fillStyle='#0c1e30';
    for(let row=0;row<4;row++)for(let col=0;col<4;col++){
      if((row+col)%2===0)ink.fillRect(col*32,row*32,32,32);
    }
    ink.translate(90,436);
    ink.rotate(-Math.PI/2);
    ink.textAlign='center';
    ink.font='900 76px Arial';
    ink.fillText('CHECKPOINT',0,0,540);
    const flag=new THREE.CanvasTexture(banner);
    flag.colorSpace=THREE.SRGBColorSpace;
    this.posts=new THREE.InstancedMesh(new THREE.BoxGeometry(0.84,5.1,0.085),
      new THREE.MeshBasicMaterial({map:flag}),2);
    for(const batch of [this.chevrons,this.posts]) {
      batch.frustumCulled=false;
      batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.root.add(batch);
    }
    this.root.visible=false;
  }

  update(route:RouteGuide, nav:Guidance) {
    const o=this.cursor, arrows=this.chevrons;
    const step=Math.max(2,Math.round(5.8/route.stride));
    const start=Math.ceil((nav.index+5/route.stride)/step)*step;
    const count=Math.min(52,Math.ceil(180/(step*route.stride)));
    const n=route.samples.length;
    for(let j=0;j<count;j++) {
      const i=start+j*step, d=(i-nav.index)*route.stride;
      const s=route.at(i);
      this.right.copy(s.right);
      this.up.copy(s.normal);
      this.forward.copy(s.tangent);
      o.position.copy(s.position).addScaledVector(this.right,route.offset[i%n]).addScaledVector(this.up,0.055);
      o.quaternion.setFromRotationMatrix(o.matrix.makeBasis(this.right.negate(),this.up,this.forward));
      const fade = Math.min(1,(count-j)/5);
      o.scale.set(0.74*fade,1,1.35*fade);
      o.updateMatrix();
      arrows.setMatrixAt(j,o.matrix);
      const dist = Math.max(0,nav.brakeIn)-d;
      const tint = dist<=0 && dist>-52 ? 0xff2813 : dist>0 && dist<38 ? 0xffbd28 : 0x0de8d5;
      arrows.setColorAt(j,this.color.setHex(tint).multiplyScalar(1.38));
    }
    arrows.count=count;
    arrows.instanceMatrix.needsUpdate=true;
    if(arrows.instanceColor)arrows.instanceColor.needsUpdate=true;
    const gate=route.at(nav.gate*n);
    o.quaternion.setFromRotationMatrix(o.matrix.makeBasis(
      this.right.copy(gate.right),this.up.copy(gate.normal),this.forward.copy(gate.tangent).negate()
    ));
    o.scale.setScalar(1);
    for(let i=0;i<2;i++) {
      o.position.copy(gate.position).addScaledVector(this.right.copy(gate.right),(i-0.5)*(gate.width+1.1));
      o.position.addScaledVector(this.up,2.55);
      o.updateMatrix();
      this.posts.setMatrixAt(i,o.matrix);
    }
    this.posts.instanceMatrix.needsUpdate=true;
    this.posts.visible=nav.gate!==1 && nav.gateMeters<320;
    this.root.visible=!nav.wrongWay;
  }
}
