import {describe,it,expect} from 'vitest';
import {longestTradeRoute,refreshTradeRoute,legalShipMoveTargets,movableShips,applyShipMove,applyShipBuild,emptyResources,type ArchipelagoBoard,type MaritimeRouteState,type MaritimeEdge} from './index';

const edge=(id:string,a:string,b:string,kind:MaritimeEdge['kind']):MaritimeEdge=>({id,a,b,kind,tiles:[]});
const board:ArchipelagoBoard={kind:'archipelago',revision:1,seed:'route-fixture',size:'standard',tiles:[],vertices:[],islands:[],edges:[
 edge('r1','a','b','land'),edge('r2','b','c','land'),
 edge('s1','c','d','coast'),edge('s2','d','e','sea'),edge('s3','e','f','coast'),
 edge('alt','d','g','sea'),edge('other','x','y','sea')
]};
const fixture=():MaritimeRouteState=>({
 players:[{id:0,name:'A',color:'#fff',resources:{...emptyResources(),forest:2,pasture:2}},{id:1,name:'B',color:'#000',resources:emptyResources()}],
 bank:{forest:17,pasture:17,field:19,hill:19,mountain:19},active:0,phase:'action',offer:null,turn:4,
 roads:['r1','r2'].map(edgeId=>({edgeId,playerId:0})),ships:['s1','s2','s3'].map(edgeId=>({edgeId,playerId:0,builtTurn:2})),
 settlements:[{vertexId:'c',playerId:0,kind:'settlement'}]
});
describe('mixed trade routes',()=>{
 it('joins roads and ships only at an owned building and awards a five-edge route',()=>{
  const s=fixture();expect(longestTradeRoute(board,s,0)).toBe(5);
  expect(refreshTradeRoute(board,s,null)).toEqual({lengths:{0:5,1:0},holder:0});
  expect(longestTradeRoute(board,{...s,settlements:[]},0)).toBe(3);
  expect(longestTradeRoute(board,{...s,settlements:[{vertexId:'c',playerId:0,kind:'city'},{vertexId:'d',playerId:1,kind:'settlement'}]},0)).toBe(3);
  expect(longestTradeRoute(board,s,1)).toBe(0);
 });
 it('counts edges once in loops and does not sum all branches',()=>{
  const s=fixture();
  const loop={...board,edges:[edge('s1','a','b','sea'),edge('s2','b','c','sea'),edge('s3','c','a','sea'),edge('alt','b','d','sea'),edge('other','b','e','sea')]};
  expect(longestTradeRoute(loop,{...s,roads:[],settlements:[],ships:[...s.ships,{edgeId:'alt',playerId:0},{edgeId:'other',playerId:0}]},0)).toBe(5);
  const star={...board,edges:[edge('s1','a','b','sea'),edge('s2','a','c','sea'),edge('s3','a','d','sea')]};
  expect(longestTradeRoute(star,{...s,roads:[],settlements:[]},0)).toBe(2);
 });
});
describe('ship relocation',()=>{
 it('moves only an open-end ship once per action turn without resource or inventory cost',()=>{
  const s=fixture(),before=structuredClone(s);
  expect(movableShips(board,s)).toEqual(['s3']);
  expect(legalShipMoveTargets(board,s,'s3')).toEqual(['alt']);
  const next=applyShipMove(board,s,{kind:'moveShip',playerId:0,fromEdgeId:'s3',toEdgeId:'alt'});
  expect(next.lastShipMoveTurn).toBe(4);expect(next.ships.map(x=>x.edgeId)).toEqual(['s1','s2','alt']);
  expect(next.players).toEqual(s.players);expect(next.bank).toEqual(s.bank);expect(s).toEqual(before);
  expect(movableShips(board,next)).toEqual([]);
  expect(legalShipMoveTargets(board,{...next,turn:5},'alt')).toContain('s3');
 });
 it('rejects closed chains, same-turn ships, wrong actor, blocked phases and disconnected targets',()=>{
  const s=fixture();
  expect(movableShips(board,{...s,settlements:[...s.settlements,{vertexId:'f',playerId:0,kind:'settlement'}]})).toEqual([]);
  expect(movableShips(board,{...s,ships:s.ships.map(x=>({...x,builtTurn:4}))})).toEqual([]);
  expect(movableShips(board,{...s,phase:'roll'})).toEqual([]);
  expect(movableShips(board,{...s,settlements:[]})).toEqual([]);
  for(const action of [
   {kind:'moveShip',playerId:1,fromEdgeId:'s3',toEdgeId:'alt'},
   {kind:'moveShip',playerId:0,fromEdgeId:'s3',toEdgeId:'other'},
   {kind:'moveShip',playerId:0,fromEdgeId:'s2',toEdgeId:'alt'}
  ] as const)expect(()=>applyShipMove(board,s,action)).toThrow();
 });
 it('records build turn so newly purchased ships cannot move until later',()=>{
  const s:MaritimeRouteState={...fixture(),ships:[]};
  const next=applyShipBuild(board,s,{kind:'buildShip',playerId:0,edgeId:'s1'});
  expect(next.ships[0].builtTurn).toBe(4);expect(movableShips(board,next)).toEqual([]);
 });
});
