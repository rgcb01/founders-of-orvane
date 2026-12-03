import {describe,it,expect} from 'vitest';
import {generateBoard,activePlayer,startGame,createCrownsSetup,crownsSetupKind,crownsSetupSites,applyCrownsSetup,startCrownsMatch,crownsScore,evaluateCrownsVictory,commodityCapacity,CROWNS_SCENARIO_ID,CROWNS_VICTORY_TARGET,COMMODITIES,CITY_TRACKS,playableScenario,generateScenarioBoard,type PlayerCount,type CrownsMatchState} from './index';
function complete(count:PlayerCount){
 const board=generateBoard('crowns-foundation-'+count,count<=4?'standard':'extended');
 let s=createCrownsSetup(board,count,1);
 while(crownsSetupKind(s)!==null){
  const kind=crownsSetupKind(s)!,playerId=activePlayer(s.placement)!;
  const id=crownsSetupSites(board,s,kind)[0];
  expect(id).toBeDefined();
  s=applyCrownsSetup(board,s,{kind,id,playerId});
 }
 return {board,s,match:startCrownsMatch(board,s)};
}
describe('Crowns & Knights foundation',()=>{
 for(const count of [3,4,5,6] as const)it('starts each seat with a settlement, city, two roads and conserved bank: '+count,()=>{
  const {board,s,match}=complete(count);
  for(const p of match.base.players){
   expect(match.base.settlements.filter(b=>b.playerId===p.id).map(b=>b.kind).sort()).toEqual(['city','settlement']);
   expect(match.base.roads.filter(r=>r.playerId===p.id)).toHaveLength(2);
   expect(crownsScore(match,p.id)).toBe(3);
   expect(match.seats[p.id].commodities).toEqual({paper:0,cloth:0,coin:0});
   expect(CITY_TRACKS.every(t=>match.seats[p.id].improvements[t]===0)).toBe(true);
  }
  expect(COMMODITIES.every(k=>match.commodityBank[k]===commodityCapacity(board.size))).toBe(true);
  expect(match.base.development.deck).toEqual([]);
  expect(match.base.awards.largestArmy).toBeNull();
  expect(match.base.active).toBe(s.placement.order[0]);
  expect(match.base.phase).toBe('roll');
  for(const k of Object.keys(match.base.bank) as (keyof typeof match.base.bank)[]){
   expect(match.base.bank[k]+match.base.players.reduce((n,p)=>n+p.resources[k],0)).toBe(board.size==='standard'?19:24);
  }
  const classic=startGame(board,s.placement,()=>0);
  expect(classic.settlements.every(b=>b.kind==='settlement')).toBe(true);
  expect(classic.development.deck.length).toBeGreaterThan(0);
 });
 it('enforces placement order and rejects wrong kinds and actors',()=>{
  const board=generateBoard('crowns-order','standard'),s=createCrownsSetup(board,3);
  const id=crownsSetupSites(board,s,'settlement')[0];
  expect(crownsSetupSites(board,s,'city')).toEqual([]);
  expect(()=>applyCrownsSetup(board,s,{kind:'city',id,playerId:0})).toThrow();
  expect(()=>applyCrownsSetup(board,s,{kind:'settlement',id,playerId:1})).toThrow();
  expect(()=>startCrownsMatch(board,s)).toThrow();
  expect(s.placement.settlements).toEqual([]);
 });
 it('uses thirteen points and suppresses classic largest army',()=>{
  const {board,match}=complete(3),id=match.base.active;
  const probe:CrownsMatchState={...match,seats:{...match.seats,[id]:{...match.seats[id],defenderPoints:CROWNS_VICTORY_TARGET-3}},base:{...match.base,awards:{...match.base.awards,largestArmy:id}}};
  expect(crownsScore(probe,id)).toBe(CROWNS_VICTORY_TARGET);
  const won=evaluateCrownsVictory(board,probe);
  expect(won.base.winner).toBe(id);expect(won.base.phase).toBe('finished');expect(won.base.awards.largestArmy).toBeNull();
  expect(evaluateCrownsVictory(board,{...probe,base:{...probe.base,phase:'robber'}}).base.winner).toBeNull();
 });
 it('cannot enter an unfinished scenario through the classic generator',()=>{
  expect(playableScenario(CROWNS_SCENARIO_ID)).toBeUndefined();
  expect(()=>generateScenarioBoard(CROWNS_SCENARIO_ID,'test','standard')).toThrow();
 });
});
