import {describe,it,expect} from 'vitest';
import {generateBoard,createCrownsSetup,crownsSetupKind,crownsSetupSites,applyCrownsSetup,startCrownsMatch,activePlayer,emptyResources,emptyCommodities,emptyCrownsBundle,produceCrowns,crownsHandLimit,crownsHandSize,applyWallBuild,legalWallSites,rollCrownsProduction,applyCrownsDiscard,applyCrownsBankTrade,crownsTradeRate,TERRAIN_COMMODITY,COMMODITIES,RESOURCES,type CrownsMatchState,type Terrain,type Tile} from './index';
function fixture(){
 const board=generateBoard('crowns-economy','standard');let setup=createCrownsSetup(board,3);
 while(crownsSetupKind(setup)!==null){const kind=crownsSetupKind(setup)!;setup=applyCrownsSetup(board,setup,{kind,playerId:activePlayer(setup.placement)!,id:crownsSetupSites(board,setup,kind)[0]});}
 const initial=startCrownsMatch(board,setup);
 const state:CrownsMatchState={...initial,base:{...initial.base,phase:'action',players:initial.base.players.map(p=>({...p,resources:emptyResources()})),bank:{forest:19,pasture:19,field:19,hill:19,mountain:19}}};
 return {board,state};
}
function tileFixture(terrain:Exclude<Terrain,'desert'>){
 const {board,state}=fixture(),tile:Tile={...board.tiles.find(t=>t.terrain===terrain)!,number:6};
 const [a,b]=tile.vertices;
 const s={...state,base:{...state.base,settlements:[{vertexId:a,playerId:0,kind:'city' as const},{vertexId:b,playerId:1,kind:'settlement' as const}]}};
 return {board:{...board,tiles:[tile]},state:s,tile};
}
function totals(s:CrownsMatchState){
 for(const k of RESOURCES)expect(s.base.bank[k]+s.base.players.reduce((n,p)=>n+p.resources[k],0)).toBe(19);
 for(const k of COMMODITIES)expect(s.commodityBank[k]+Object.values(s.seats).reduce((n,p)=>n+p.commodities[k],0)).toBe(12);
}
describe('Crowns economy',()=>{
 for(const terrain of RESOURCES)it('produces correct city and settlement yield for '+terrain,()=>{
  const {board,state}=tileFixture(terrain),next=produceCrowns(board,state,6),commodity=TERRAIN_COMMODITY[terrain];
  expect(next.base.players[0].resources[terrain]).toBe(commodity?1:2);
  expect(next.base.players[1].resources[terrain]).toBe(1);
  expect(next.lastCommodityProduction[0]).toEqual(commodity?{...emptyCommodities(),[commodity]:1}:emptyCommodities());
  expect(next.lastCommodityProduction[1]).toEqual(emptyCommodities());
  expect(state.base.players[0].resources).toEqual(emptyResources());totals(next);
 });
 it('blocks all production on the robber tile',()=>{
  const {board,state,tile}=tileFixture('forest');
  const next=produceCrowns(board,{...state,base:{...state.base,development:{...state.base.development,robber:tile.id}}},6);
  expect(next.lastCommodityProduction[0]).toEqual(emptyCommodities());expect(next.base.players[0].resources).toEqual(emptyResources());
 });
 it('applies independent commodity shortages without suppressing wood production',()=>{
  const {board,state,tile}=tileFixture('forest');
  const s:CrownsMatchState={...state,base:{...state.base,settlements:[{vertexId:tile.vertices[0],playerId:0,kind:'city'},{vertexId:tile.vertices[2],playerId:1,kind:'city'}]},commodityBank:{...state.commodityBank,paper:1},seats:{...state.seats,2:{...state.seats[2],commodities:{...emptyCommodities(),paper:11}}}};
  const next=produceCrowns(board,s,6);
  expect(next.commodityShortages).toEqual(['paper']);expect(next.lastCommodityProduction[0].paper).toBe(0);expect(next.lastCommodityProduction[1].paper).toBe(0);
  expect(next.base.players[0].resources.forest).toBe(1);expect(next.commodityBank.paper).toBe(1);totals(next);
 });
 it('trades both card families and preserves the two banks',()=>{
  const {board,state}=fixture(),id=state.base.active;
  const funded:CrownsMatchState={...state,base:{...state.base,bank:{...state.base.bank,forest:15},players:state.base.players.map(p=>p.id===id?{...p,resources:{...p.resources,forest:4}}:p)}};
  const rate=crownsTradeRate(board,funded,id,'forest'),next=applyCrownsBankTrade(board,funded,{kind:'crownsBankTrade',playerId:id,give:'forest',want:'paper'});
  expect(next.seats[id].commodities.paper).toBe(1);expect(next.base.players[id].resources.forest).toBe(4-rate);totals(next);
  expect(()=>applyCrownsBankTrade(board,next,{kind:'crownsBankTrade',playerId:id,give:'paper',want:'coin'})).toThrow();
  expect(()=>applyCrownsBankTrade(board,next,{kind:'crownsBankTrade',playerId:id,give:'paper',want:'paper'})).toThrow();
 });
 it('builds a wall for two bricks and protects two additional mixed cards',()=>{
  const {state}=fixture(),id=state.base.active;
  const funded:CrownsMatchState={...state,base:{...state.base,bank:{...state.base.bank,hill:17},players:state.base.players.map(p=>p.id===id?{...p,resources:{...p.resources,hill:2}}:p)}};
  const vertexId=legalWallSites(funded)[0],next=applyWallBuild(funded,{kind:'buildWall',playerId:id,vertexId});
  expect(crownsHandLimit(next,id)).toBe(9);expect(next.walls).toEqual([vertexId]);expect(next.base.bank.hill).toBe(19);totals(next);
  expect(()=>applyWallBuild(next,{kind:'buildWall',playerId:id,vertexId})).toThrow();
 });
 it('counts and discards basic cards and commodities together on seven',()=>{
  const {board,state}=fixture(),id=state.base.active;
  const funded:CrownsMatchState={...state,base:{...state.base,phase:'roll',bank:{...state.base.bank,forest:14},players:state.base.players.map(p=>p.id===id?{...p,resources:{...p.resources,forest:5}}:p)},commodityBank:{...state.commodityBank,paper:7},seats:{...state.seats,[id]:{...state.seats[id],commodities:{...emptyCommodities(),paper:5}}}};
  const rolled=rollCrownsProduction(board,funded,{playerId:id,dice:[3,4]});
  expect(crownsHandSize(rolled,id)).toBe(10);expect(rolled.base.development.discards[id]).toBe(5);
  expect(()=>applyCrownsDiscard(rolled,{kind:'crownsDiscard',playerId:id,cards:{...emptyCrownsBundle(),coin:5}})).toThrow();
  const next=applyCrownsDiscard(rolled,{kind:'crownsDiscard',playerId:id,cards:{...emptyCrownsBundle(),forest:2,paper:3}});
  expect(crownsHandSize(next,id)).toBe(5);expect(next.base.phase).toBe('action');totals(next);
 });
});
