import type { VehicleId, VehicleState } from '../types/game';

// Two crank revolutions per cycle. A bank of slightly unequal combustion
// pulses gives a six-cylinder engine a third-order growl under load.
function combustion(ctx: BaseAudioContext, inline: boolean) {
  const cycles = 64, frames = cycles * 2048;
  const buffer = ctx.createBuffer(1, frames, 40960);
  const data = buffer.getChannelData(0);
  const levels = inline ? [1,0.24,0.63,0.83,0.32,0.88] : [1,0.22,0.74,0.19,0.85,0.31];
  let seed = 1103, turbulence = 0;
  const rand = () => (seed = Math.imul(seed,16807) >>> 0) / 4294967296;
  for (let n=0;n<cycles*6;n++) {
    const offset = Math.round(n*frames/(cycles*6)+12*Math.sin(n*13.3)+19*rand());
    const strength = levels[n%6]*(0.58+rand()*0.66);
    for(let i=0;i<850;i++) {
      const t=i/342;
      const exhaust = Math.sin(6.283*t*(inline?1.22:0.67))*Math.exp(-t*2.7);
      const bank = Math.sin(6.283*t*0.32)*Math.exp(-t*1.5);
      turbulence = turbulence*0.94+(rand()-0.5)*0.19;
      const intake = Math.sin(6.283*t*3.65)*Math.exp(-t*5.4);
      data[(offset+i)%frames] += strength*(exhaust*0.83+intake*0.52+bank*0.43+turbulence*Math.exp(-t*1.84));
    }
  }
  return buffer;
}

export class DrivetrainAudio {
  private gear = 0;
  private shiftUntil = 0;
  private readonly flat;
  private readonly inline;
  private readonly motor;
  private readonly air;
  private readonly tyres;
  private readonly induction;
  private readonly noise;
  private readonly filter;
  private sample?: ReturnType<DrivetrainAudio['loop']>;

  constructor(private ctx:BaseAudioContext, private output:AudioNode) {
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.Q.value = -2;
    this.filter.connect(output);
    this.flat = this.loop(combustion(ctx,false), this.filter);
    this.inline = this.loop(combustion(ctx,true), this.filter);

    // Quiet electric motor with speed-linked inverter partials, no gearbox pitch steps.
    const electric = ctx.createBuffer(1,4096,40960);
    const wave = electric.getChannelData(0);
    for(let i=0;i<wave.length;i++) {
      const t = i*2*Math.PI/wave.length;
      wave[i]=0.43*Math.sin(8*t)+0.24*Math.sin(16*t)+0.09*Math.sin(33*t)+0.04*Math.sin(49*t);
    }
    this.motor=this.loop(electric,output);
    this.noise = ctx.createBuffer(2,ctx.sampleRate*3,ctx.sampleRate);
    for(let c=0;c<2;c++){
      const channel=this.noise.getChannelData(c);
      for(let i=0;i<channel.length;i++) channel[i]=Math.random()*2-1;
    }
    const layer=(hz:number)=>{
      const eq=ctx.createBiquadFilter();
      eq.type='bandpass';
      eq.frequency.value=hz;
      eq.Q.value=0.63;
      eq.connect(output);
      return this.loop(this.noise,eq);
    };
    this.air=layer(495);
    this.tyres=layer(148);
    this.induction=layer(1180);
    // The recording is optional. The crank layers also work during decode.
    void fetch('/coast/idle.wav').then(r=>r.arrayBuffer())
      .then(bytes=>ctx.decodeAudioData(bytes))
      .then(buf=>{this.sample=this.loop(buf,this.filter);})
      .catch(()=>console.warn('Using combustion audio without the idle layer'));
  }

  private loop(buffer:AudioBuffer, destination:AudioNode) {
    const src=this.ctx.createBufferSource(), volume=this.ctx.createGain();
    volume.gain.value=0;
    src.buffer=buffer;
    src.loop=true;
    src.connect(volume).connect(destination);
    src.start();
    return {rate:src.playbackRate,gain:volume.gain};
  }

  reset() {
    this.gear=0;
    this.shiftUntil=0;
  }

  private shift(t:number) {
    const src=this.ctx.createBufferSource(), eq=this.ctx.createBiquadFilter(), env=this.ctx.createGain();
    src.buffer=this.noise;
    eq.type='lowpass';
    eq.frequency.setValueAtTime(820,t);
    eq.frequency.exponentialRampToValueAtTime(106,t+0.13);
    env.gain.setValueAtTime(0.001,t);
    env.gain.exponentialRampToValueAtTime(0.42,t+0.009);
    env.gain.exponentialRampToValueAtTime(0.001,t+0.16);
    src.connect(eq).connect(env).connect(this.output);
    src.start(t);
    src.stop(t+0.17);
  }

  update(state:VehicleState|null,id:VehicleId,throttle:number) {
    const t=this.ctx.currentTime;
    const electric=id==='xmu-volt', inline=id==='phoenix-drift';
    const speed=Math.min(1,Math.abs(state?.speedKmh??0)/300);
    const rpm=state?.rpm??900;
    if(!state) this.reset();
    else {
      if(!electric && this.gear>0 && state.gear>this.gear && throttle>0.25) {
        this.shiftUntil=t+0.082;
        this.shift(t);
      }
      this.gear=state.gear;
    }
    const load=t<this.shiftUntil?0.06:throttle;
    const level=state&&!electric?(0.11+0.345*load+0.07*rpm/8000):0;
    const mix=(node:typeof this.flat,rate:number,gain:number)=>{
      node.rate.setTargetAtTime(rate,t,0.032);
      node.gain.setTargetAtTime(gain,t,0.025);
    };
    // 20 cycles/s at unity pitch. At 2,400 RPM one four-stroke cycle lasts 50 ms.
    mix(this.flat,rpm/2400,inline?0:level);
    mix(this.inline,rpm/2400,inline?level:0);
    mix(this.motor,0.52+speed*3.7,electric&&state?(0.026+load*0.085+0.045*speed):0);
    if(this.sample) mix(this.sample,0.67+rpm/2600,level*(0.55-0.44*rpm/8500));
    this.filter.frequency.setTargetAtTime(310+rpm*0.107+load*(inline?1150:740),t,0.05);
    mix(this.induction,0.57+rpm/10900,level*(0.12+0.105*load));
    mix(this.air,0.74+speed*0.56,0.23*speed**1.45+(state?0.022*load:0));
    mix(this.tyres,0.80+speed*0.61,state?.isGrounded?0.115*Math.sqrt(speed):0);
  }
}
