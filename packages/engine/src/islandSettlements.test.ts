import {describe,it,expect} from 'vitest';
import {generateArchipelago,islandAtVertex,legalIslandSettlements,legalIslandCities,applyIslandBuilding,islandDiscoveryPoints,emptyResources,RESOURCES,COSTS,OUTER_ISLAND_POINTS,type IslandSettlementState} from './index';

function fixture(){
 const board=generateArchipelago('colonization');
 const outer=board.islands.find(i=>i.kind==='outer')!;
 const coast=board.vertices.filter(v=>v.kind==='coast'&&islandAtVertex(board,v.id)===outer.id);
 const seaEdge=(id:string)=>board.edges.find(e=>e.kind==='sea'&&(e.a===id||e.b===id));
 const first=coast.find(v=>seaEdge(v.id))!;
 const second=coast.find(v=>v.id!==first.id&&!board.edges.some(e=>(e.a===first.id&&e.b===v.id)||(e.b===first.id&&e.a===v.id))&&seaEdge(v.id))!;
 const home=board.vertices.find(v=>v.kind==='coast'&&islandAtVertex(board,v.id)==='home')!;
 const state:IslandSettlementState={
  players:[{id:0,name:'A',color:'#fff',resources:{forest:5,pasture:5,field:5,hill:5,mountain:5}},{id:1,name:'B',color:'#000',resources:emptyResources()}],
  bank:{forest:14,pasture:14,field:14,hill:14,mountain:14},active:0,phase:'action',offer:null,turn:4,
  roads:[],ships:[first,second].map(v=>({edgeId:seaEdge(v.id)!.id,playerId:0})),
  settlements:[{vertexId:home.id,playerId:0,kind:'settlement'}],discoveredIslands:{}
 };
 return {board,state,first,second,outer,home};
}
describe('maritime settlement and discovery',()=>{
 it('settles an outer island from an owned ship, pays the bank, and grants a one-time reward',()=>{
  const {board,state,first,second,outer}=fixture(),before=structuredClone(state);
  expect(legalIslandSettlements(board,state)).toContain(first.id);
  const next=applyIslandBuilding(board,state,{kind:'buildIslandSettlement',playerId:0,vertexId:first.id});
  expect(next.settlements).toContainEqual({vertexId:first.id,playerId:0,kind:'settlement'});
  expect(next.discoveredIslands).toEqual({0:[outer.id]});
  expect(islandDiscoveryPoints(board,next,0)).toBe(OUTER_ISLAND_POINTS);
  expect(islandDiscoveryPoints(board,next,1)).toBe(0);
  for(const k of RESOURCES){
   expect(next.players[0].resources[k]).toBe(state.players[0].resources[k]-COSTS.settlement[k]);
   expect(next.bank[k]).toBe(state.bank[k]+COSTS.settlement[k]);
  }
  expect(state).toEqual(before);expect(next.ships).toEqual(state.ships);
  const more=applyIslandBuilding(board,next,{kind:'buildIslandSettlement',playerId:0,vertexId:second.id});
  expect(more.discoveredIslands).toEqual(next.discoveredIslands);
  expect(islandDiscoveryPoints(board,more,0)).toBe(OUTER_ISLAND_POINTS);
 });
 it('rejects sea-only sites, unconnected land, rival routes, occupied sites and adjacent buildings',()=>{
  const {board,state,first,home}=fixture();
  expect(legalIslandSettlements(board,{...state,ships:[]})).toEqual([]);
  expect(legalIslandSettlements(board,{...state,ships:state.ships.map(s=>({...s,playerId:1}))})).toEqual([]);
  const sea=board.vertices.find(v=>v.kind==='sea')!;
  expect(legalIslandSettlements(board,state)).not.toContain(sea.id);
  expect(legalIslandSettlements(board,state)).not.toContain(home.id);
  const neighbor=board.edges.filter(e=>e.a===first.id||e.b===first.id).map(e=>e.a===first.id?e.b:e.a).find(id=>islandAtVertex(board,id)!==undefined)!;
  expect(legalIslandSettlements(board,{...state,settlements:[...state.settlements,{vertexId:neighbor,playerId:1,kind:'settlement'}]})).not.toContain(first.id);
  expect(()=>applyIslandBuilding(board,state,{kind:'buildIslandSettlement',playerId:1,vertexId:first.id})).toThrow();
 });
 it('upgrades an owned settlement without adding discovery points or consuming another settlement slot',()=>{
  const {board,state,first}=fixture();
  const next=applyIslandBuilding(board,state,{kind:'buildIslandSettlement',playerId:0,vertexId:first.id});
  expect(legalIslandCities(board,next)).toContain(first.id);
  const city=applyIslandBuilding(board,next,{kind:'upgradeIslandCity',playerId:0,vertexId:first.id});
  expect(city.settlements).toHaveLength(next.settlements.length);
  expect(city.settlements.find(b=>b.vertexId===first.id)?.kind).toBe('city');
  expect(city.discoveredIslands).toEqual(next.discoveredIslands);
  for(const k of RESOURCES)expect(city.bank[k]).toBe(next.bank[k]+COSTS.city[k]);
 });
 it('enforces action window, affordability and unique valid outer-island rewards',()=>{
  const {board,state,outer,first}=fixture();
  expect(legalIslandSettlements(board,{...state,phase:'roll'})).toEqual([]);
  expect(legalIslandCities(board,{...state,phase:'roll'})).toEqual([]);
  expect(legalIslandSettlements(board,{...state,players:state.players.map(p=>({...p,resources:emptyResources()}))})).toEqual([]);
  expect(islandDiscoveryPoints(board,{discoveredIslands:{0:['home',outer.id,outer.id,'missing']}},0)).toBe(OUTER_ISLAND_POINTS);
  expect(()=>applyIslandBuilding(board,{...state,phase:'finished'},{kind:'buildIslandSettlement',playerId:0,vertexId:first.id})).toThrow();
 });
});
