import type { Guidance, RouteGuide } from '../physics/routeGuide';
import type { LapProgress, TrackZone, VehicleState } from '../types/game';

const zones: Record<TrackZone,string> = {
  bridge:'跨海桥', beach:'滨海路', avenue:'林荫道', tunnel:'隧道', mountain:'山路', jump:'飞跃坡'
};
const cyan = '#46f4e2', yellow = '#ffcd57', red = '#ff625b';
const distance = (m:number) => m >= 1000 ? (m/1000).toFixed(2)+' km' : Math.round(m)+' m';

export class Navigation {
  private ctx: CanvasRenderingContext2D;
  private overview = false;
  private showLine = true;
  constructor(canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
  }

  toggleMap() { this.overview = !this.overview; }
  toggleLine() { this.showLine = !this.showLine; }
  get lineVisible() { return this.showLine; }

  draw(route:RouteGuide, nav:Guidance, car:VehicleState, lap:LapProgress) {
    const c = this.ctx, all = this.overview;
    this.ctx.canvas.parentElement?.classList.toggle('overview',all);
    const { samples, bounds } = route;
    const n = samples.length;
    const dir = all ? Math.PI : car.heading;
    const sin = Math.sin(dir), cos = Math.cos(dir);
    const center = all ? bounds : car.position;
    const cx=126, cy=all?139:176;
    const scale = all ? 136/bounds.span : 152/(180+car.speedMs*1.56);
    const project = (p:{x:number;z:number}) => {
      const x=p.x-center.x, z=p.z-center.z;
      return { x:cx+scale*(z*sin-x*cos), y:cy-scale*(x*sin+z*cos) };
    };
    const text = (str:string,x:number,y:number,size:number,color:string,align:CanvasTextAlign='left')=>{
      c.fillStyle=color;
      c.font='bold '+size+'px "Segoe UI","Microsoft YaHei",sans-serif';
      c.textAlign=align;
      c.fillText(str,x,y);
    };
    const mark = (x:number,y:number,r:number,color:string)=>{
      c.fillStyle=color;
      c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
    };
    const arrow = (x:number,y:number,a:number,size:number,color:string)=>{
      c.save();c.translate(x,y);c.rotate(a);c.scale(size,size);
      c.beginPath();c.moveTo(0,-1);c.lineTo(0.71,0.82);c.lineTo(0,0.52);c.lineTo(-0.71,0.82);c.closePath();
      c.fillStyle=color;c.fill();c.lineWidth=0.13;c.strokeStyle='#132936';c.stroke();c.restore();
    };
    c.setTransform(2,0,0,2,0,0);
    c.clearRect(0,0,252,248);
    c.fillStyle='rgba(7,18,32,0.85)';c.fillRect(0,0,252,248);
    c.save();c.beginPath();c.rect(0,57,252,161);c.clip();
    c.fillStyle='rgba(70,166,179,0.11)';c.fillRect(0,57,252,161);
    c.lineWidth=0.7;c.strokeStyle='#b3eaff18';c.beginPath();
    for (let k=-5;k<=5;k++) {
      c.moveTo(cx+32*k+0.5,57);c.lineTo(cx+32*k,219);
      c.moveTo(0,cy+32*k);c.lineTo(252,cy+32*k);
    }
    c.stroke();
    c.lineJoin=c.lineCap='round';
    const stride=all?4:2;
    const trace=(from:number,to:number,color:string,width:number)=>{
      c.beginPath();
      for(let j=from;j<=to;j+=stride) {
        const p=project(route.at(j).position);
        if(j===from)c.moveTo(p.x,p.y);else c.lineTo(p.x,p.y);
      }
      c.strokeStyle=color;c.lineWidth=width;c.stroke();
    };
    const ahead=Math.ceil(350/route.stride);
    const a=all?0:nav.index-ahead,b=all?n:nav.index+ahead;
    trace(a,b,'#04121e',all?8:16);
    trace(a,b,'#78909f',all?5:12);
    trace(a,b,'#314554',all?3:9);
    const end = all ? Math.min(n,Math.ceil(nav.gate*n)) : b;
    trace(nav.index,end,cyan,all?3:5);
    if (!all && !nav.wrongWay && nav.brakeIn<270) {
      const brake = nav.index+Math.max(0,Math.floor(nav.brakeIn/route.stride));
      trace(Math.max(nav.index,brake-Math.ceil(34/route.stride)),brake,yellow,5);
      trace(brake,Math.min(end,brake+Math.round(49/route.stride)),red,5);
    }
    for(let gate=1;gate<=lap.checkpointCount;gate++) {
      const p=project(route.at(n*gate/lap.checkpointCount).position);
      const next=gate===lap.nextCheckpointIndex+1;
      if(!next&&!all&&gate!==lap.checkpointCount)continue;
      mark(p.x,p.y,next?7:4,'#071723');
      mark(p.x,p.y,next?5:2.5,next?yellow:gate===lap.checkpointCount?'white':gate<=lap.nextCheckpointIndex?cyan:'#748899');
      if(next&&!all&&p.y>69&&p.y<202&&p.x>4&&p.x<248)text(gate===lap.checkpointCount?'终点':'CP '+String(gate).padStart(2,'0'),p.x+(p.x>155?-12:12),p.y+4,12,yellow,p.x>155?'right':'left');
    }
    if(all) {
      // Labels use the actual tagged segments. Reserve the margins for text
      // so even the hairpins and nearby gate markers remain readable.
      const labels: {x:number;y:number;name:string}[]=[];
      for(let i=0;i<n;) {
        const start=i, zone=samples[i].zone;
        while(i<n && samples[i].zone===zone)i++;
        if(i-start<n*0.022)continue;
        const mid=project(route.at((start+i)/2).position);
        if(i===n && zone===samples[0].zone) {
          labels.push({...project(samples[0].position),name:'起终点'});
        } else labels.push({...mid,name:zones[zone]});
      }
      for(const left of [true,false]){
        const items=labels.filter(p=>(p.x<cx)===left).sort((a,b)=>a.y-b.y);
        let last=81;
        items.forEach((p,i)=>{
          const y=Math.min(207-16*(items.length-1-i),Math.max(last+16,p.y));
          last=y;
          c.strokeStyle='#a4cbde77';c.lineWidth=0.8;c.beginPath();
          c.moveTo(p.x+(left?-5:5),p.y);c.lineTo(left?46:206,y);c.stroke();
          text(p.name,left?8:244,y+4,11,'#c8deec',left?'left':'right');
        });
      }
      text('CP '+String(lap.nextCheckpointIndex+1).padStart(2,'0'),11,75,12,yellow);
      text(distance(route.length),241,75,11,'#d2e7f2','right');
    } else {
      for(let i=1;i<=3;i++){
        const s=route.at(nav.index+i*55/route.stride), p=project(s.position);
        if(Math.abs(i*55-nav.gateMeters)<19)continue;
        arrow(p.x,p.y,dir-Math.atan2(s.tangent.x,s.tangent.z),6,'white');
      }
    }
    const p=project(car.position);
    mark(p.x,p.y,all?8:14,'#071422aa');
    arrow(p.x,p.y,dir-car.heading,all?8:12,'white');
    if(!all)text(zones[car.currentZone],11,74,11,'#c0d4de');
    if(!all)text('跟随',241,74,11,'#c0d4de','right');
    c.restore();
    const braking=nav.brakeIn<=0;
    const warn=nav.wrongWay||braking;
    const col=warn?red:nav.brakeIn<55?yellow:cyan;
    const side=nav.turn>0?'右':'左';
    const turn=Math.abs(nav.turn);
    const title=nav.wrongWay?'逆行 · 请掉头':turn?side+(turn>0.022?'急弯':turn>0.01?'转弯':'缓弯'):'保持直行';
    const detail=nav.wrongWay?'按 R 回正':braking?'立即减速':turn?'建议 '+nav.speedKmh+' km/h':'沿引导线行驶';
    c.save();c.translate(26,29);c.scale(nav.turn<0?-1:1,1);
    c.strokeStyle=col;c.lineWidth=3.5;c.beginPath();
    c.moveTo(-7,12);
    if(nav.wrongWay){c.bezierCurveTo(-7,-18,9,-18,9,3);c.lineTo(4,-2);c.moveTo(9,3);c.lineTo(14,-2);}
    else if(turn){c.lineTo(-7,0);c.quadraticCurveTo(-7,-6,-1,-6);c.lineTo(12,-6);c.lineTo(6,-12);c.moveTo(12,-6);c.lineTo(6,0);}
    else {c.moveTo(6,11);c.lineTo(6,-13);c.lineTo(0,-6);c.moveTo(6,-13);c.lineTo(12,-6);}
    c.stroke();c.restore();
    text(title,54,25,17,'white');
    text(detail,54,44,12,col);
    if(turn&&!nav.wrongWay)text(nav.meters<6?'弯中':distance(nav.meters),240,34,17,col,'right');
    text(lap.isFinished?'已完赛':nav.gate===1?'冲线':('检查点 '+(lap.nextCheckpointIndex+1)+'/'+lap.checkpointCount),10,238,12,yellow);
    text(distance(nav.gateMeters),134,238,12,'white','right');
    text('Tab 地图  N '+(this.showLine?'隐线':'显线'),242,238,11,'#bfced9','right');
  }
}
