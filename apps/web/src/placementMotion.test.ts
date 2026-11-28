import {describe,it,expect} from 'vitest';
import {placementPose,placementDuration} from './placementMotion';
describe('miniature placement',()=>{
 for(const kind of ['road','settlement','city'] as const){
  it(kind+' falls, contacts, rebounds and settles without deformation',()=>{
   expect(placementPose(0,kind).lift).toBeGreaterThan(0);
   expect(placementPose(.68,kind).lift).toBeCloseTo(0);
   expect(placementPose(.84,kind).lift).toBeGreaterThan(0);
   expect(placementPose(1,kind)).toEqual({lift:0,scaleY:1});
   for(let i=-10;i<=110;i++){const p=placementPose(i/100,kind);expect(p.lift).toBeGreaterThanOrEqual(0);expect(p.scaleY).toBe(1);}
  });
 }
 it('gives heavier structures a longer landing',()=>{
  expect(placementDuration('road')).toBeLessThan(placementDuration('settlement'));
  expect(placementDuration('settlement')).toBeLessThan(placementDuration('city'));
 });
});
