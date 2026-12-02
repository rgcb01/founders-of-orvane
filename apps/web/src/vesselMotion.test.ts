import {describe,it,expect} from 'vitest';
import {vesselPose,vesselTransitions,type VesselLocation} from './vesselMotion';
const ship=(id:string,x:number,z:number,owner='red',angle=0):VesselLocation=>({id,x,z,owner,angle});
describe('maritime motion',()=>{
 it('places new ships above their legal destination and settles without distortion',()=>{
  const target=ship('ship:b',2,3),transition=vesselTransitions([], [target]).get(target.id)!;
  expect(transition.kind).toBe('place');
  expect(vesselPose(target,0,transition,0,false)).toMatchObject({x:2,z:3,y:.34});
  expect(vesselPose(target,0,transition,1,false)).toMatchObject({x:2,z:3,y:0});
 });
 it('pairs one relocation by owner and keeps unrelated ships stationary',()=>{
  const a=ship('ship:a',0,0),b=ship('ship:b',4,2),other=ship('ship:c',1,1,'blue');
  const transitions=vesselTransitions([a,other],[b,other]),move=transitions.get(b.id)!;
  expect(transitions.size).toBe(1);expect(move.kind).toBe('sail');
  expect(vesselPose(b,0,move,0,false)).toMatchObject({x:0,z:0});
  expect(vesselPose(b,0,move,.5,false)).toMatchObject({x:2,z:1});
  expect(vesselPose(b,0,move,1,false)).toMatchObject({x:4,z:2,y:0});
 });
 it('animates the unique pirate across hexes and does not move stationary pieces',()=>{
  const a=ship('pirate',0,0,'pirate'),b=ship('pirate',3,5,'pirate');
  expect(vesselTransitions([a],[a]).size).toBe(0);
  expect(vesselTransitions([a],[b]).get('pirate')?.kind).toBe('sail');
 });
 it('uses bounded wave displacement and supports reduced motion',()=>{
  const v=ship('ship:a',1,2);
  for(let t=0;t<10;t+=.2){const pose=vesselPose(v,t);expect(Math.abs(pose.y)).toBeLessThanOrEqual(.025);expect(Math.abs(pose.roll)).toBeLessThanOrEqual(.045);}
  expect(vesselPose(v,4,undefined,1,false)).toEqual({x:1,y:0,z:2,angle:0,pitch:0,roll:0});
 });
 it('does not invent relocation when several old and new ships change together',()=>{
  const next=[ship('ship:c',3,3),ship('ship:d',4,4)];
  const moves=vesselTransitions([ship('ship:a',1,1),ship('ship:b',2,2)],next);
  expect([...moves.values()].every(m=>m.kind==='place')).toBe(true);
 });
});
