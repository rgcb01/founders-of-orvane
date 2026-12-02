import {describe,it,expect} from 'vitest';
import {generateArchipelago,generateBoard,hexDistance,maritimeRoadEdges,maritimeShipEdges,maritimeSettlementVertices,maritimeCoastEdges,playableScenario,generateScenarioBoard,generateMaritimeScenarioBoard,adjacent,type MaritimeTile} from './index';

function connected(tiles:MaritimeTile[]){
 if(!tiles.length)return false;
 const seen=new Set([tiles[0].id]),queue=[tiles[0]];
 for(let i=0;i<queue.length;i++)for(const t of tiles)if(!seen.has(t.id)&&adjacent(queue[i],t)){seen.add(t.id);queue.push(t);}
 return seen.size===tiles.length;
}
describe('Uncharted Seas map generation',()=>{
 for(const size of ['standard','extended'] as const){
  it('creates deterministic, separated islands, connected seas and correct inventory: '+size,()=>{
   for(let i=0;i<30;i++){
    const seed='seas-'+i,b=generateArchipelago(seed,size),classic=generateBoard(seed,size);
    expect(generateArchipelago(seed,size)).toEqual(b);
    const land=b.tiles.filter(t=>t.terrain!=='sea'),sea=b.tiles.filter(t=>t.terrain==='sea');
    expect(b.islands.map(x=>x.tileIds.length)).toEqual(size==='standard'?[13,3,3]:[19,4,4,3]);
    expect(land.map(t=>t.terrain).sort()).toEqual(classic.tiles.map(t=>t.terrain).sort());
    expect(land.flatMap(t=>t.number===null?[]:[t.number]).sort()).toEqual(classic.tiles.flatMap(t=>t.number===null?[]:[t.number]).sort());
    expect(sea.every(t=>t.number===null&&t.islandId===null)).toBe(true);
    expect(land.every(t=>t.islandId!==null&&(t.terrain==='desert'?t.number===null:t.number!==null))).toBe(true);
    expect(connected(sea)).toBe(true);
    for(const island of b.islands){
     const members=land.filter(t=>t.islandId===island.id);
     expect(members.map(t=>t.id).sort()).toEqual([...island.tileIds].sort());
     expect(connected(members)).toBe(true);
     expect(members.every(t=>land.every(other=>other.islandId===island.id||hexDistance(t,other)>=2))).toBe(true);
    }
    const red=land.filter(t=>t.number===6||t.number===8);
    expect(red.every((t,i)=>red.slice(i+1).every(other=>!adjacent(t,other)))).toBe(true);
   }
  });
  it('maintains reciprocal topology and distinct road and ship domains: '+size,()=>{
   const b=generateArchipelago('topology',size),tiles=new Map(b.tiles.map(t=>[t.id,t])),edges=new Map(b.edges.map(e=>[e.id,e])),vertices=new Map(b.vertices.map(v=>[v.id,v]));
   expect(tiles.size).toBe(b.tiles.length);expect(edges.size).toBe(b.edges.length);expect(vertices.size).toBe(b.vertices.length);
   for(const t of b.tiles){
    expect(new Set(t.vertices).size).toBe(6);expect(new Set(t.edges).size).toBe(6);
    t.vertices.forEach(v=>expect(vertices.get(v)?.tiles).toContain(t.id));
    t.edges.forEach(id=>{const e=edges.get(id)!;expect(e.tiles).toContain(t.id);expect(t.vertices).toContain(e.a);expect(t.vertices).toContain(e.b);});
   }
   for(const e of b.edges){
    expect(e.tiles.length).toBeGreaterThanOrEqual(1);expect(e.tiles.length).toBeLessThanOrEqual(2);
    const lands=e.tiles.filter(id=>tiles.get(id)!.terrain!=='sea').length;
    expect(e.kind).toBe(lands===0?'sea':lands===e.tiles.length?'land':'coast');
    expect(vertices.get(e.a)).toBeDefined();expect(vertices.get(e.b)).toBeDefined();
    if(e.kind==='coast')expect(e.tiles.length).toBe(2);
   }
   for(const v of b.vertices){
    const lands=v.tiles.filter(id=>tiles.get(id)!.terrain!=='sea').length;
    expect(v.kind).toBe(lands===0?'sea':lands===v.tiles.length?'land':'coast');
    expect(v.tiles.length).toBeLessThanOrEqual(3);
   }
   const roads=new Set(maritimeRoadEdges(b).map(e=>e.id)),ships=new Set(maritimeShipEdges(b).map(e=>e.id));
   expect([...roads].filter(id=>ships.has(id)).sort()).toEqual(maritimeCoastEdges(b).map(e=>e.id).sort());
   expect(maritimeSettlementVertices(b).every(v=>v.kind!=='sea')).toBe(true);
   expect(maritimeCoastEdges(b).length).toBeGreaterThan(0);
  });
 }
 it('varies the land map by seed and routes the playable scenario to the maritime generator',()=>{
  expect(new Set(Array.from({length:12},(_,i)=>JSON.stringify(generateArchipelago('variation-'+i).islands))).size).toBeGreaterThan(1);
  expect(playableScenario('uncharted-seas-v1')?.boardKind).toBe('archipelago');
  expect(generateMaritimeScenarioBoard('uncharted-seas-v1','test','standard')).toEqual(generateArchipelago('test','standard'));
  expect(()=>generateScenarioBoard('uncharted-seas-v1','test','standard')).toThrow();
 });
});
