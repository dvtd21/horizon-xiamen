import { describe, expect, it, vi } from 'vitest';
import { TRACK_LIST } from '../../data/tracks';
import { VEHICLES } from '../../data/vehicles';
import { WEATHER_CONFIGS } from '../../data/weather';
import { createPhysicsWorld } from '..';
import { RouteGuide } from '../routeGuide';

describe.each(TRACK_LIST)('$id navigation',track=>{
  vi.stubGlobal('localStorage',undefined);
  const w=createPhysicsWorld({track,vehicle:VEHICLES['egret-gt'],weather:WEATHER_CONFIGS.sunny});
  vi.unstubAllGlobals();
  const route=new RouteGuide(w.getTrackSamples(960),w.getTrackLengthMeters());
  const lap=w.getLapProgress(), car=w.getVehicleState();

  it('follows ordered gates including the finish and lap seam',()=>{
    for(let j=0;j<lap.checkpointCount;j++){
      const t=(j+1)/lap.checkpointCount-0.01;
      const info=route.read({...car,trackProgress:t},{...lap,nextCheckpointIndex:j});
      expect(info.gateMeters).toBeCloseTo(route.length*0.01);
    }
    expect(route.read({...car,trackProgress:0.999},lap).gateMeters).toBeCloseTo(route.length*(1/12+0.001));
    expect(route.read(car,{...lap,isFinished:true}).gateMeters).toBe(0);
  });

  it('flags actual reverse motion rather than the nose angle',()=>{
    const t=route.at(0).tangent;
    const vehicle={...car,speedMs:16, velocity:{x:-t.x*16,y:0,z:-t.z*16}};
    expect(route.read(vehicle,lap).wrongWay).toBe(true);
    expect(route.read({...car,heading:car.heading+Math.PI},lap).wrongWay).toBe(false);
  });

  it('warns earlier on low grip and keeps the line inside both rails',()=>{
    const turn=route.curvature.indexOf(Math.max(...route.curvature));
    const fast={...car,trackProgress:(turn-8)/route.samples.length,speedMs:72,speedKmh:259.2};
    const dry=route.read(fast,lap);
    const wet=route.read({...fast,effectiveGrip:0.67},lap);
    expect(wet.brakeIn).toBeLessThan(dry.brakeIn);
    expect(dry.turn).toBeGreaterThan(0);
    expect(wet.speedKmh).toBeLessThan(dry.speedKmh);
    expect(route.offset.every((x,i)=>Math.abs(x)<route.at(i).width/2-1.5)).toBe(true);
  });
});
