import {describe,it,expect} from 'vitest';
import * as THREE from 'three';
import {vesselParts,type VesselKind} from './VesselArt3D';
function measure(kind:VesselKind,color:string){
 const parts=vesselParts(kind,color),bounds=new THREE.Box3();
 try{
  for(const p of parts){
   p.geometry.computeBoundingBox();
   const o=new THREE.Object3D();o.position.set(...p.position);o.rotation.set(...p.rotation);o.scale.set(...p.scale);o.updateMatrix();
   bounds.union(p.geometry.boundingBox!.clone().applyMatrix4(o.matrix));
  }
  return {count:parts.length,colors:parts.map(p=>p.color),bounds,size:bounds.getSize(new THREE.Vector3())};
 }finally{parts.forEach(p=>p.geometry.dispose());}
}
describe('tabletop vessel models',()=>{
 it('uses owner colour without changing geometry or footprint',()=>{
  const red=measure('merchant','#c5413b'),blue=measure('merchant','#3375af');
  expect(red.colors).toContain('#c5413b');expect(blue.colors).toContain('#3375af');
  expect(red.colors).not.toContain('#3375af');expect(red.size.toArray()).toEqual(blue.size.toArray());
  expect(red.size.x).toBeLessThan(1);expect(red.size.z).toBeLessThan(.4);expect(red.bounds.max.y).toBeLessThan(.9);
 });
 it('makes the pirate distinct from a merchant while retaining the same board scale',()=>{
  const pirate=measure('pirate','#ff00ff'),merchant=measure('merchant','#ff00ff');
  expect(pirate.count).toBeGreaterThan(merchant.count);
  expect(pirate.colors).not.toContain('#ff00ff');expect(pirate.colors).toContain('#292b33');
  expect(pirate.colors).toContain('#aa5142');expect(pirate.size.x).toBeLessThan(1);
 });
});
