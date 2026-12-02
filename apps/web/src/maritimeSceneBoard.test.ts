import {describe,it,expect} from 'vitest';
import {generateArchipelago} from '@orvane/engine';
import {maritimeSceneBoard} from './maritimeSceneBoard';
describe('maritime 3D board projection',()=>{
 for(const size of ['standard','extended'] as const)it('retains all graph IDs and shore-oriented harbor edges in '+size,()=>{
  const source=generateArchipelago('maritime-3d-'+size,size);
  const scene=maritimeSceneBoard(source);
  expect(scene.tiles.map(t=>t.id)).toEqual(source.tiles.map(t=>t.id));
  expect(scene.tiles.filter(t=>t.terrain==='sea').length).toBeGreaterThan(0);
  expect(scene.vertices.map(v=>v.id)).toEqual(source.vertices.map(v=>v.id));
  expect(scene.edges.map(e=>e.id)).toEqual(source.edges.map(e=>e.id));
  expect(scene.edges.every(e=>source.edges.some(s=>s.id===e.id&&s.a===e.a&&s.b===e.b))).toBe(true);
  for(const h of scene.harbors){
   const e=scene.edges.find(e=>e.id===h.edgeId)!;
   expect(source.edges.find(x=>x.id===e.id)?.kind).toBe('coast');
   expect(scene.tiles.find(t=>t.id===e.tiles[0])?.terrain).not.toBe('sea');
  }
 });
});
