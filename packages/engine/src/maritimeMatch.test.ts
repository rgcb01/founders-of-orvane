import {describe,it,expect} from 'vitest';
import {generateArchipelago,createMaritimeSetup,maritimeSetupSites,applyMaritimeSetup,startMaritimeMatch,applyMaritimeMatch,maritimeFreeRouteSites,maritimeRoadSites,maritimePlayerScore,evaluateMaritimeVictory,MARITIME_VICTORY_TARGET,initialPirateTile,islandAtVertex,RESOURCES,emptyResources,type PlayerCount,type MaritimeMatchState} from './index';

function fixture(count:PlayerCount=3){
 const board=generateArchipelago('maritime-match-'+count,count<=4?'standard':'extended');
 let setup=createMaritimeSetup(board,count,0);
 while(setup.phase!=='complete'){
  const playerId=setup.order[setup.step];
  if(setup.phase==='settlement'){
   const sites=maritimeSetupSites(board,setup,'settlement');
   const id=sites.find(v=>board.vertices.find(x=>x.id===v)?.kind==='coast')??sites[0];
   expect(islandAtVertex(board,id)).toBe('home');
   setup=applyMaritimeSetup(board,setup,{kind:'settlement',playerId,id});
  }else{
   const ship=maritimeSetupSites(board,setup,'ship')[0];
   const road=maritimeSetupSites(board,setup,'road')[0];
   setup=applyMaritimeSetup(board,setup,ship&&setup.step%2===0?{kind:'ship',id:ship,playerId}:{kind:'road',id:road,playerId});
  }
 }
 return {board,setup,state:startMaritimeMatch(board,setup,()=>.5)};
}
const assertBank=(s:MaritimeMatchState,capacity:number)=>{
 for(const k of RESOURCES)expect(s.bank[k]+s.players.reduce((n,p)=>n+p.resources[k],0)).toBe(capacity);
};
describe('integrated maritime match',()=>{
 for(const count of [3,4,5,6] as const)it('finishes initial placement and starts a legal match for '+count+' seats',()=>{
  const {board,setup,state}=fixture(count);
  expect(setup.settlements).toHaveLength(count*2);
  expect(setup.roads.length+setup.ships.length).toBe(count*2);
  expect(setup.ships.length).toBeGreaterThan(0);
  expect(new Set([...setup.roads,...setup.ships].map(p=>p.edgeId)).size).toBe(count*2);
  expect(state.scenario).toBe('uncharted-seas-v1');expect(state.phase).toBe('roll');
  expect(state.pirateTile).toBe(initialPirateTile(board));
  expect(state.discoveredIslands).toEqual({});
  expect(maritimePlayerScore(board,state,0)).toBe(2);
  assertBank(state,count<=4?19:24);
  const rolled=applyMaritimeMatch(board,state,{kind:'roll',playerId:0,dice:[1,1]});
  expect(rolled.phase).toBe('action');assertBank(rolled,count<=4?19:24);
  const ended=applyMaritimeMatch(board,rolled,{kind:'end',playerId:0});
  expect(ended.active).toBe(count>=5?3:1);expect(ended.phase).toBe(count>=5?'action':'roll');
 });
 it('rejects initial settlements on outer islands and the sea',()=>{
  const {board}=fixture();const s=createMaritimeSetup(board,3);
  const outer=board.vertices.find(v=>islandAtVertex(board,v.id)?.startsWith('outer'))!;
  const sea=board.vertices.find(v=>v.kind==='sea')!;
  for(const v of [outer,sea])expect(()=>applyMaritimeSetup(board,s,{kind:'settlement',id:v.id,playerId:0})).toThrow();
 });
 it('routes a seven through discards and pirate movement, then resumes action',()=>{
  const {board,state}=fixture();
  const hand={...emptyResources(),forest:8};
  const previous=state.players[0].resources;
  const rich={...state,players:state.players.map(p=>p.id===0?{...p,resources:hand}:p),bank:{...state.bank}};
  for(const k of RESOURCES)rich.bank[k]+=previous[k]-hand[k];
  let next=applyMaritimeMatch(board,rich,{kind:'roll',playerId:0,dice:[3,4]});
  expect(next.phase).toBe('discard');
  next=applyMaritimeMatch(board,next,{kind:'discard',playerId:0,resources:{...emptyResources(),forest:4}});
  expect(next.phase).toBe('robber');
  const occupied=new Set(next.ships.filter(s=>s.playerId!==0).map(s=>s.edgeId));
  const sea=board.tiles.find(t=>t.terrain==='sea'&&t.id!==next.pirateTile&&!t.edges.some(e=>occupied.has(e)))!;
  next=applyMaritimeMatch(board,next,{kind:'movePirate',playerId:0,tileId:sea.id,victim:null,random:0});
  expect(next.phase).toBe('action');expect(next.pirateTile).toBe(sea.id);assertBank(next,19);
 });
 it('supports free ships and roads from a route card without resource payment',()=>{
  const {board,state}=fixture();
  const card={id:999,kind:'roads' as const,boughtTurn:1};
  const s:MaritimeMatchState={...state,turn:4,phase:'action',development:{...state.development,hands:{...state.development.hands,0:[card]}}};
  let next=applyMaritimeMatch(board,s,{kind:'playCard',playerId:0,cardId:999});
  expect(next.phase).toBe('freeRoad');
  const ship=maritimeFreeRouteSites(board,next,'ship')[0];
  const road=maritimeFreeRouteSites(board,next,'road')[0];
  expect(ship||road).toBeTruthy();
  next=applyMaritimeMatch(board,next,ship?{kind:'freeShip',playerId:0,edgeId:ship}:{kind:'freeRoad',playerId:0,edgeId:road});
  expect(next.bank).toEqual(s.bank);expect(next.players).toEqual(s.players);
  expect(next.roads.length+next.ships.length).toBe(s.roads.length+s.ships.length+1);
  if(ship)expect(next.ships.find(p=>p.edgeId===ship)?.builtTurn).toBe(s.turn);
 });
 it('keeps ships out of road construction and uses the maritime victory threshold',()=>{
  const {board,state}=fixture();
  const s={...state,phase:'action' as const,players:state.players.map(p=>p.id===0?{...p,resources:{forest:5,pasture:5,field:5,hill:5,mountain:5}}:p)};
  const occupied=new Set(s.ships.map(p=>p.edgeId));
  expect(maritimeRoadSites(board,s).every(id=>!occupied.has(id)&&board.edges.find(e=>e.id===id)?.kind!=='sea')).toBe(true);
  const outer=board.islands.filter(i=>i.kind==='outer').map(i=>i.id);
  const won:MaritimeMatchState={...s,discoveredIslands:{0:outer},development:{...s.development,hands:{...s.development.hands,0:Array.from({length:MARITIME_VICTORY_TARGET-2-outer.length*2},(_,i)=>({id:i,kind:'victory' as const,boughtTurn:0}))}}};
  expect(maritimePlayerScore(board,won,0,true)).toBe(MARITIME_VICTORY_TARGET);
  expect(evaluateMaritimeVictory(board,won).winner).toBe(0);
 });
});
