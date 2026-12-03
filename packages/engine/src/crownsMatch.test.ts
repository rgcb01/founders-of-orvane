import {describe,it,expect} from 'vitest';
import {generateBoard,seededRandom,createCrownsSetup,crownsSetupKind,applyCrownsSetup,startCrownsMatch,chooseCrownsSetupAction,chooseCrownsMatchAction,crownsDecision,applyCrownsMatch,crownsBotView,crownsHandSize,emptyCrownsBundle,exchangeCrownsBank,RESOURCES,COMMODITIES,commodityCapacity,crownsScore,type PlayerCount,type CrownsMatchState} from './index';
function setup(count:PlayerCount,seed:string){
 const random=seededRandom(seed+':actions'),board=generateBoard(seed,count<=4?'standard':'extended');
 let s=createCrownsSetup(board,count);
 while(crownsSetupKind(s)!==null){
  const a=chooseCrownsSetupAction(board,s,{difficulty:'normal',random});
  if(!a)throw Error('Setup bot stalled');
  s=applyCrownsSetup(board,s,a);
 }
 return {board,random,state:startCrownsMatch(board,s,seededRandom(seed+':decks'))};
}
function invariants(s:CrownsMatchState,count:PlayerCount){
 const size=count<=4?'standard':'extended';
 for(const k of RESOURCES)expect(s.base.bank[k]+s.base.players.reduce((n,p)=>n+p.resources[k],0)).toBe(size==='standard'?19:24);
 for(const k of COMMODITIES)expect(s.commodityBank[k]+Object.values(s.seats).reduce((n,p)=>n+p.commodities[k],0)).toBe(commodityCapacity(size));
 const all=[...Object.values(s.progress.decks),...Object.values(s.progress.hands),...Object.values(s.progress.scored)].flat();
 expect(new Set(all.map(c=>c.id)).size).toBe(39);expect(all).toHaveLength(39);
 const occupied=[...s.base.settlements,...s.knights].map(p=>p.vertexId);
 expect(new Set(occupied).size).toBe(occupied.length);
 for(const p of s.base.players){
  expect(s.base.settlements.filter(b=>b.playerId===p.id&&b.kind==='settlement').length).toBeLessThanOrEqual(5);
  expect(s.base.settlements.filter(b=>b.playerId===p.id&&b.kind==='city').length).toBeLessThanOrEqual(4);
 }
}
describe('Integrated Crowns match',()=>{
 it('transfers mixed domestic offers without changing either supply',()=>{
  const {board,state}=setup(3,'crowns-offer');
  let s:CrownsMatchState={...state,base:{...state.base,phase:'action'}};
  s=exchangeCrownsBank(s,0,{paper:1});s=exchangeCrownsBank(s,1,{coin:1});
  const give={...emptyCrownsBundle(),paper:1},want={...emptyCrownsBundle(),coin:1};
  const offered=applyCrownsMatch(board,s,{kind:'crownsOffer',playerId:0,to:1,give,want});
  expect(crownsDecision(offered)).toEqual({kind:'offer',playerId:1});
  expect(()=>applyCrownsMatch(board,offered,{kind:'end',playerId:0})).toThrow();
  expect(()=>applyCrownsMatch(board,offered,{kind:'crownsAccept',playerId:2})).toThrow();
  const accepted=applyCrownsMatch(board,offered,{kind:'crownsAccept',playerId:1});
  expect(accepted.seats[0].commodities.coin).toBe(1);expect(accepted.seats[1].commodities.paper).toBe(1);
  expect(accepted.commodityBank).toEqual(s.commodityBank);expect(accepted.offer).toBeNull();invariants(accepted,3);
 });
 it('masks the exact opponent composition and all deck identities',()=>{
  const {state}=setup(3,'crowns-privacy'),s=exchangeCrownsBank(state,1,{coin:3,paper:2}),view=crownsBotView(s,0);
  expect(view.base.players[0]).toEqual(s.base.players[0]);expect(view.seats[0]).toEqual(s.seats[0]);
  expect(view.seats[1].commodities.coin).toBe(0);expect(crownsHandSize(view,1)).toBe(crownsHandSize(s,1));
  expect(view.progress.decks.science[0].id).not.toBe(s.progress.decks.science[0].id);
  expect(view.progress.decks.science.length).toBe(s.progress.decks.science.length);
 });
 for(const count of [3,4,5,6] as const)it('advances seeded autonomous play with legal decisions and conservation: '+count,()=>{
  const {board,state,random}=setup(count,'crowns-auto-'+count);
  let s=state,steps=0;
  for(;steps<650&&s.base.phase!=='finished';steps++){
   const d=crownsDecision(s),a=chooseCrownsMatchAction(board,s,{difficulty:'normal',random});
   if(!d||!a)throw Error('Bot stalled at '+JSON.stringify(d));
   expect(a.playerId).toBe(d.playerId);
   s=applyCrownsMatch(board,s,a);
   if(steps%30===0)invariants(s,count);
  }
  invariants(s,count);
  expect(s.barbarian.attacks).toBeGreaterThan(0);
  expect(s.base.round).toBeGreaterThan(5);
  if(s.base.winner!==null)expect(crownsScore(s,s.base.winner)).toBeGreaterThanOrEqual(13);
  // Completion is measured separately from bounded legality smoke coverage.
  expect(steps).toBeGreaterThan(10);
 },30000);
});
