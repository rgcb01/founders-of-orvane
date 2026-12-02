import {describe,it,expect} from 'vitest';
import {generateArchipelago,initialPirateTile,pirateBlockedEdges,legalPirateTiles,pirateVictims,applyPirateMove,legalShipBuilds,legalShipMoveTargets,longestTradeRoute,emptyResources,type ArchipelagoBoard,type MaritimeEdge,type MaritimeTile,type PirateState,type MaritimeRouteState} from './index';

const edge=(id:string,a:string,b:string):MaritimeEdge=>({id,a,b,kind:'sea',tiles:[]});
const tile=(id:string,terrain:MaritimeTile['terrain'],edges:string[]):MaritimeTile=>({id,q:0,r:0,terrain,edges,vertices:[],number:null,islandId:terrain==='sea'?null:'home'});
const board:ArchipelagoBoard={kind:'archipelago',revision:1,seed:'pirate-fixture',size:'standard',islands:[],vertices:[],edges:[
 edge('s1','a','b'),edge('s2','b','c'),edge('alt','b','d'),edge('alt2','b','e'),edge('rival','x','y'),edge('rival2','y','z')
],tiles:[tile('start','sea',[]),tile('threat','sea',['s2','alt','rival','rival2']),tile('safe','sea',['alt2']),tile('land','forest',[])]};
function fixture():PirateState&MaritimeRouteState{
 return {players:[
  {id:0,name:'A',color:'#fff',resources:{...emptyResources(),forest:3,pasture:3}},
  {id:1,name:'B',color:'#000',resources:{...emptyResources(),field:2}},
  {id:2,name:'C',color:'#aaa',resources:emptyResources()}
 ],bank:{forest:16,pasture:16,field:17,hill:19,mountain:19},active:0,phase:'robber',offer:null,turn:4,
 roads:[],settlements:[{vertexId:'a',playerId:0,kind:'settlement'}],
 ships:[{edgeId:'s1',playerId:0,builtTurn:2},{edgeId:'s2',playerId:0,builtTurn:2},{edgeId:'rival',playerId:1},{edgeId:'rival2',playerId:2}],
 pirateTile:'start',pirateResume:'action'};
}
describe('maritime pirate',()=>{
 it('selects a deterministic real ocean starting tile',()=>{
  for(const size of ['standard','extended'] as const){
   const b=generateArchipelago('pirate-test',size),id=initialPirateTile(b);
   expect(b.tiles.find(t=>t.id===id)?.terrain).toBe('sea');
   expect(initialPirateTile(generateArchipelago('pirate-test',size))).toBe(id);
   expect(pirateBlockedEdges(b,id).size).toBe(6);
  }
 });
 it('moves only to a different sea tile, steals from an adjacent rival with cards and conserves resources',()=>{
  const state=fixture(),before=structuredClone(state);
  expect(legalPirateTiles(board,state)).toEqual(['threat','safe']);
  expect(pirateVictims(board,state,'threat')).toEqual([1]);
  const next=applyPirateMove(board,state,{kind:'movePirate',playerId:0,tileId:'threat',victim:1,random:0});
  expect(next.pirateTile).toBe('threat');expect(next.phase).toBe('action');
  expect(next.players[0].resources.field).toBe(1);expect(next.players[1].resources.field).toBe(1);
  expect(next.players[2]).toEqual(state.players[2]);expect(next.bank).toEqual(state.bank);
  expect(next.ships).toEqual(state.ships);expect(state).toEqual(before);
 });
 it('requires a valid victim when available, supports empty destinations and resumes the prior window',()=>{
  const state=fixture(),base={kind:'movePirate' as const,playerId:0,tileId:'threat',victim:1,random:0};
  for(const patch of [{tileId:'land'},{tileId:'start'},{playerId:1},{victim:null},{victim:2},{random:1},{random:NaN}]){
   expect(()=>applyPirateMove(board,state,{...base,...patch})).toThrow();
  }
  expect(()=>applyPirateMove(board,{...state,phase:'action'},base)).toThrow();
  const next=applyPirateMove(board,{...state,pirateResume:'roll'},{...base,tileId:'safe',victim:null});
  expect(next.players).toEqual(state.players);expect(next.phase).toBe('roll');
 });
 it('blocks ship building and both relocation endpoints without deleting or shortening existing routes',()=>{
  const state={...fixture(),phase:'action' as const};
  expect(legalShipBuilds(board,state)).toContain('alt');
  expect(legalShipMoveTargets(board,state,'s2')).toContain('alt');
  const blocked={...state,pirateTile:'threat'};
  expect(legalShipBuilds(board,blocked)).not.toContain('alt');
  expect(legalShipBuilds(board,blocked)).toContain('alt2');
  expect(legalShipMoveTargets(board,blocked,'s2')).toEqual([]);
  const destinationBlocked={...state,pirateTile:'safe'};
  expect(legalShipMoveTargets(board,destinationBlocked,'s2')).not.toContain('alt2');
  expect(legalShipMoveTargets(board,destinationBlocked,'s2')).toContain('alt');
  expect(longestTradeRoute(board,blocked,0)).toBe(longestTradeRoute(board,state,0));
 });
});
