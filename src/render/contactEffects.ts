import * as THREE from 'three';
import type { VehicleState } from '../types/game';

// A single dynamic buffer of ballistic incandescent fragments. At a grazing
// contact most of the car's tangential momentum survives in the fragments.
export class RailSparks {
  private readonly positions = new THREE.BufferAttribute(new Float32Array(96*6),3);
  private readonly colors = new THREE.BufferAttribute(new Float32Array(96*6),3);
  readonly lines: THREE.LineSegments;
  private readonly particles = Array.from({length:96},()=>({
    pos:new THREE.Vector3(),vel:new THREE.Vector3(),life:0,ground:0
  }));
  private cursor = 0;
  private last = 0;
  private cooldown = 0;

  constructor() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',this.positions.setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color',this.colors.setUsage(THREE.DynamicDrawUsage));
    this.lines=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({
      vertexColors:true,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false
    }));
    this.lines.frustumCulled=false;
    this.lines.visible=false;
  }

  reset() {
    this.last=this.cooldown=0;
    for(const p of this.particles)p.life=0;
    this.lines.visible=false;
  }

  update(dt:number,s:VehicleState|null) {
    if(!s) { if(this.lines.visible)this.reset(); return; }
    this.cooldown-=dt;
    const hit=s.wallHitIntensity;
    if(this.cooldown<=0 && hit>0.045 && hit>this.last && s.speedMs>3) {
      const side=Math.sign(s.lateralOffset), x=-Math.cos(s.heading)*side,z=Math.sin(s.heading)*side;
      for(let i=0;i<8+hit*55;i++) {
        const p=this.particles[this.cursor++%this.particles.length];
        p.ground=s.position.y;
        p.life=0.11+Math.random()*0.29;
        const length=Math.random()*1.9-0.96;
        p.pos.set(s.position.x+x*1.04+Math.sin(s.heading)*length,p.ground+0.32+Math.random()*0.37,
          s.position.z+z*1.04+Math.cos(s.heading)*length);
        const retained=0.18+Math.random()*0.65, bounce=0.5+Math.random()*6;
        p.vel.set(s.velocity.x*retained-x*bounce,Math.random()*(3+hit*5)-2,s.velocity.z*retained-z*bounce);
      }
      this.cooldown=0.065;
    }
    this.last=hit;
    let count=0;
    for(const p of this.particles) {
      if(p.life<=0)continue;
      p.life-=dt;
      p.vel.y-=14*dt;
      p.pos.addScaledVector(p.vel,dt);
      if(p.pos.y<p.ground){ p.pos.y=p.ground+0.04;p.vel.y*=-0.36; }
      const {x,y,z}=p.pos, v=p.vel, hot=Math.min(1,Math.max(0,p.life*6));
      this.positions.setXYZ(count,x,y,z);
      this.colors.setXYZ(count++,5*hot,1.65*hot,0.32*hot);
      this.positions.setXYZ(count,x-v.x*0.014,y-v.y*0.014,z-v.z*0.014);
      this.colors.setXYZ(count++,0.54*hot,0.06*hot,0);
    }
    this.lines.visible=count>0;
    this.lines.geometry.setDrawRange(0,count);
    if(count)this.positions.needsUpdate=this.colors.needsUpdate=true;
  }
}

// Crossed translucent sheets with a hot core, turbulent fringe and tapered
// falloff. The electric drivetrain has a much shorter, cooler vent glow.
export function exhaustJet(electric:boolean) {
  const mat=new THREE.ShaderMaterial({
    uniforms:{uTime:{value:0},uPower:{value:0},uElectric:{value:electric?1:0}},
    blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,side:THREE.DoubleSide,
    vertexShader:`
      varying vec2 vUv;
      void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}
    `,
    fragmentShader:`
      varying vec2 vUv;
      uniform float uTime,uPower,uElectric;
      void main(){
        float t=vUv.y;
        float waves=sin(t*27.-uTime*45.)*0.06+sin(t*15.-uTime*34.)*0.11;
        float x=abs(vUv.x*2.-1.+waves*t);
        float w=(0.58+0.24*sin(t*6.1)+waves*0.6)*(1.-t*0.71);
        float fade=(1.-smoothstep(0.09,0.98,t))*uPower;
        float edge=1.-smoothstep(w*0.06,w,x);
        float core=exp(-9.*x*x/max(w*w,0.012))*(1.-smoothstep(0.08,0.54,t));
        vec3 flame=mix(vec3(0.05,0.42,1.45),vec3(1.45,0.23,0.04),smoothstep(0.16,0.78,t)*(1.-uElectric));
        gl_FragColor=vec4(flame+vec3(1.8,1.46,1.12)*core,fade*edge);
      }`
  });
  const geo=new THREE.PlaneGeometry(0.42,1,1,1).translate(0,0.5,0).rotateX(-Math.PI/2);
  const jet=new THREE.Mesh(geo,mat);
  const cross=new THREE.Mesh(geo,mat);
  cross.rotation.z=1.57;
  jet.add(cross);
  return jet;
}
