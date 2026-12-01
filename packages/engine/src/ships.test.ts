import {describe,it,expect} from 'vitest';
import {generateArchipelago,emptyResources,RESOURCES,SHIP_COST,SHIP_LIMIT,remainingShips,legalShipBuilds,applyShipBuild,type MaritimeConstructionState,type Resources} from './index';

function fixture(){
 const board=generateArchipelago('ships-test');
 const coast=board.edges.find(e=>e.kind==='coast'&&[e.a,e.b].some(v=>board.edges.some(s=>s.kind==='sea'&&(s.a===v||s.b===v))))!;
 const tip=[coast.a,coast.b].find(v=>board.edges.some(s=>s.kind==='sea'&&(s.a===v||s.b===v)))!;
 const home=coast.a===tip?coast.b:coast.a;
 const sea=board.edges.find(e=>e.kind==='sea'&&(e.a===tip||e.b===tip))!;
 const hand:Resources={...emptyResources(),forest:5,pasture:5};
 const state:MaritimeConstructionState={
  players:[{id:0,name:'A',color:'#fff',resources:hand},{id:1,name:'B',color:'#000',resources:emptyResources()}],
  bank:{forest:14,pasture:14,field:19,hill:19,mountain:19},active:0,phase:'action',offer:null,
  roads:[],ships:[],settlements:[{vertexId:home,playerId:0,kind:'settlement'}]
 };
 return {board,state,coast,tip,home,sea};
}
describe('maritime ship construction',()=>{
 it('builds at a coastal settlement and extends into the ocean, conserving resources',()=>{
  const {board,state,coast,sea}=fixture(),before=structuredClone(state);
  expect(legalShipBuilds(board,state)).toContain(coast.id);
  expect(legalShipBuilds(board,state)).not.toContain(sea.id);
  const next=applyShipBuild(board,state,{kind:'buildShip',playerId:0,edgeId:coast.id});
  expect(next.ships).toEqual([{edgeId:coast.id,playerId:0}]);
  expect(remainingShips(next,0)).toBe(SHIP_LIMIT-1);
  expect(remainingShips(next,1)).toBe(SHIP_LIMIT);
  expect(legalShipBuilds(board,next)).toContain(sea.id);
  const after=applyShipBuild(board,next,{kind:'buildShip',playerId:0,edgeId:sea.id});
  expect(after.ships).toHaveLength(2);
  for(const k of RESOURCES){
   expect(after.players[0].resources[k]).toBe(state.players[0].resources[k]-2*SHIP_COST[k]);
   expect(after.bank[k]).toBe(state.bank[k]+2*SHIP_COST[k]);
  }
  expect(after.players[1]).toEqual(state.players[1]);expect(after.roads).toEqual(state.roads);
  expect(state).toEqual(before);
 });
 it('rejects occupied edges, inland edges, unrelated ocean and wrong actor',()=>{
  const {board,state,coast,sea}=fixture();
  for(const id of [sea.id,board.edges.find(e=>e.kind==='land')!.id,'missing']){
   expect(()=>applyShipBuild(board,state,{kind:'buildShip',playerId:0,edgeId:id})).toThrow();
  }
  expect(()=>applyShipBuild(board,state,{kind:'buildShip',playerId:1,edgeId:coast.id})).toThrow();
  for(const playerId of [0,1]){
   expect(legalShipBuilds(board,{...state,roads:[{edgeId:coast.id,playerId}]})).not.toContain(coast.id);
   expect(legalShipBuilds(board,{...state,ships:[{edgeId:coast.id,playerId}]})).not.toContain(coast.id);
  }
 });
 it('does not allow a bare road or an opponent building to anchor a new ship',()=>{
  const {board,state,coast,tip,sea}=fixture();
  expect(legalShipBuilds(board,{...state,settlements:[],roads:[{edgeId:coast.id,playerId:0}]})).toEqual([]);
  const next=applyShipBuild(board,state,{kind:'buildShip',playerId:0,edgeId:coast.id});
  expect(legalShipBuilds(board,{...next,settlements:[...next.settlements,{vertexId:tip,playerId:1,kind:'settlement'}]})).not.toContain(sea.id);
  expect(legalShipBuilds(board,{...state,settlements:[{...state.settlements[0],playerId:1}]})).toEqual([]);
 });
 it('requires an action window, available pieces and sufficient resources',()=>{
  const {board,state}=fixture();
  for(const phase of ['roll','discard','robber','freeRoad','finished'] as const)expect(legalShipBuilds(board,{...state,phase})).toEqual([]);
  expect(legalShipBuilds(board,{...state,offer:{from:0,to:1,give:emptyResources(),want:emptyResources()}})).toEqual([]);
  for(const k of ['forest','pasture'] as const){
   const players=state.players.map(p=>p.id===0?{...p,resources:{...p.resources,[k]:0}}:p);
   expect(legalShipBuilds(board,{...state,players})).toEqual([]);
  }
  const ships=board.edges.filter(e=>e.kind==='sea').slice(0,SHIP_LIMIT).map(e=>({edgeId:e.id,playerId:0}));
  expect(remainingShips({ships},0)).toBe(0);
  expect(legalShipBuilds(board,{...state,ships})).toEqual([]);
 });
});
