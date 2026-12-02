import {describe,it,expect} from 'vitest';
import {chooseMaritimeBotAction,maritimeBotView,applyShipBuild,applyIslandBuilding,applyPirateMove,legalShipBuilds,emptyResources,type ArchipelagoBoard,type MaritimeBotState,type MaritimeEdge,type MaritimeTile,type MaritimeVertex} from './index';
const edge=(id:string,a:string,b:string):MaritimeEdge=>({id,a,b,kind:'sea',tiles:[]});
const tile=(id:string,terrain:MaritimeTile['terrain'],islandId:string|null,vertices:string[],edges:string[]):MaritimeTile=>({id,q:0,r:0,terrain,islandId,vertices,edges,number:terrain==='sea'?null:6});
const vertex=(id:string,kind:MaritimeVertex['kind'],tiles:string[]):MaritimeVertex=>({id,x:0,y:0,kind,tiles});
const board:ArchipelagoBoard={kind:'archipelago',revision:1,seed:'bot-fixture',size:'standard',
 islands:[{id:'home',kind:'home',tileIds:['home-land']},{id:'outer-1',kind:'outer',tileIds:['outer-land']}],
 vertices:[vertex('a','coast',['home-land']),vertex('b','sea',[]),vertex('c','sea',[]),vertex('d','coast',['outer-land']),vertex('e','sea',[]),vertex('x','sea',[]),vertex('y','sea',[])],
 edges:[edge('s1','a','b'),edge('s2','b','c'),edge('s3','c','d'),edge('dead','b','e'),edge('rival','x','y')],
 tiles:[tile('home-land','forest','home',['a'],[]),tile('outer-land','field','outer-1',['d'],[]),tile('start','sea',null,[],[]),tile('threat','sea',null,[],['rival']),tile('blocked','sea',null,[],['s1'])]
};
function fixture():MaritimeBotState{
 return {players:[
  {id:0,name:'A',color:'#fff',resources:{forest:5,pasture:5,field:1,hill:1,mountain:0}},
  {id:1,name:'B',color:'#000',resources:{...emptyResources(),field:2}}
 ],bank:{forest:14,pasture:14,field:16,hill:18,mountain:19},active:0,phase:'action',offer:null,turn:4,
 roads:[],ships:[{edgeId:'rival',playerId:1}],settlements:[{vertexId:'a',playerId:0,kind:'settlement'}],
 discoveredIslands:{},pirateTile:'start',pirateResume:'action'};
}
const options={difficulty:'hard' as const,random:()=>.25};
const choose=(s:MaritimeBotState)=>chooseMaritimeBotAction(board,maritimeBotView(s),options);
describe('maritime bot policy',()=>{
 it('builds a purposeful three-ship route and settles the outer island',()=>{
  let s=fixture();const before=structuredClone(s);
  for(const id of ['s1','s2','s3']){
   const a=choose(s);
   expect(a).toEqual({kind:'buildShip',playerId:0,edgeId:id});
   if(a?.kind!=='buildShip')throw Error('Expected ship');
   expect(legalShipBuilds(board,s)).toContain(id);s=applyShipBuild(board,s,a);
  }
  const a=choose(s);expect(a).toEqual({kind:'buildIslandSettlement',playerId:0,vertexId:'d'});
  if(a?.kind!=='buildIslandSettlement')throw Error('Expected settlement');
  const next=applyIslandBuilding(board,s,a);
  expect(next.discoveredIslands[0]).toEqual(['outer-1']);
  expect(choose({...s,discoveredIslands:{0:['outer-1']},players:s.players.map(p=>p.id===0?{...p,resources:emptyResources()}:p)})).toBeNull();
  expect(fixture()).toEqual(before);
 });
 it('relocates an old unproductive ship instead of spending resources',()=>{
  const s=fixture();
  s.ships.push({edgeId:'s1',playerId:0,builtTurn:1},{edgeId:'dead',playerId:0,builtTurn:1});
  expect(choose(s)).toEqual({kind:'moveShip',playerId:0,fromEdgeId:'dead',toEdgeId:'s2'});
 });
 it('avoids blocked routes and yields to the enclosing policy when no action is useful',()=>{
  const s=fixture();expect(choose({...s,pirateTile:'blocked'})).toBeNull();
  expect(choose({...s,phase:'roll'})).toBeNull();
  expect(choose({...s,offer:{from:0,to:1,give:emptyResources(),want:emptyResources()}})).toBeNull();
 });
 it('upgrades an affordable city when no settlement can be built',()=>{
  const s=fixture();s.players[0].resources={...emptyResources(),field:2,mountain:3};
  expect(choose(s)).toEqual({kind:'upgradeIslandCity',playerId:0,vertexId:'a'});
 });
 it('uses public hand sizes only and selects a legal rival for the pirate',()=>{
  const s={...fixture(),phase:'robber' as const};
  const other={...s,players:s.players.map(p=>p.id===1?{...p,resources:{...emptyResources(),forest:2}}:p)};
  expect(maritimeBotView(s)).toEqual(maritimeBotView(other));
  expect(maritimeBotView(s).state.players[1].resources).toEqual(emptyResources());
  const action=choose(s);expect(action).toEqual({kind:'movePirate',playerId:0,tileId:'threat',victim:1,random:.25});
  expect(choose(other)).toEqual(action);
  if(action?.kind!=='movePirate')throw Error('Expected pirate move');
  expect(applyPirateMove(board,s,action).players[0].resources.field).toBe(2);
 });
});
