import {describe,it,expect} from 'vitest';
import {generateBoard,createCrownsSetup,crownsSetupKind,crownsSetupSites,applyCrownsSetup,startCrownsMatch,activePlayer,exchangeCrownsBank,cityImprovementOptions,applyCityImprovement,crownsScore,crownsTradeRate,rollCrownsProduction,scienceRewardOptions,applyScienceReward,crownsActionWindow,type CrownsMatchState,type CityTrack} from './index';
function fixture(){
 const board=generateBoard('crowns-city','standard');let s=createCrownsSetup(board,3);
 while(crownsSetupKind(s)!==null){const kind=crownsSetupKind(s)!;s=applyCrownsSetup(board,s,{kind,playerId:activePlayer(s.placement)!,id:crownsSetupSites(board,s,kind)[0]});}
 const match=startCrownsMatch(board,s);
 return {board,state:{...match,base:{...match.base,phase:'action' as const}}};
}
function improve(board:ReturnType<typeof generateBoard>,state:CrownsMatchState,track:CityTrack,vertexId?:string){
 return applyCityImprovement(board,state,{kind:'improveCity',playerId:state.base.active,track,vertexId});
}
function withLevel(state:CrownsMatchState,id:number,track:CityTrack,level:number):CrownsMatchState{
 return {...state,seats:{...state.seats,[id]:{...state.seats[id],improvements:{...state.seats[id].improvements,[track]:level}}}};
}
describe('Crowns city improvements',()=>{
 it('charges increasing commodity costs, conserves cards and requires a city',()=>{
  const {board,state}=fixture(),id=state.base.active;
  const funded=exchangeCrownsBank(state,id,{paper:6});
  let next=improve(board,funded,'science');
  expect(next.seats[id].commodities.paper).toBe(5);
  next=improve(board,next,'science');next=improve(board,next,'science');
  expect(next.seats[id].improvements.science).toBe(3);expect(next.seats[id].commodities.paper).toBe(0);expect(next.commodityBank.paper).toBe(12);
  expect(funded.seats[id].improvements.science).toBe(0);
  expect(()=>improve(board,next,'science')).toThrow();
  expect(cityImprovementOptions({...funded,base:{...funded.base,settlements:funded.base.settlements.filter(b=>b.playerId!==id||b.kind!=='city')}})).toEqual([]);
 });
 it('requires a free city for a level-four metropolis and awards two points',()=>{
  const {board,state}=fixture(),id=state.base.active;
  const funded=exchangeCrownsBank(withLevel(state,id,'science',3),id,{paper:4});
  const site=funded.base.settlements.find(b=>b.playerId===id&&b.kind==='city')!.vertexId;
  expect(cityImprovementOptions(funded).find(o=>o.track==='science')?.metropolisSites).toEqual([site]);
  expect(()=>improve(board,funded,'science')).toThrow();
  const next=improve(board,funded,'science',site);
  expect(next.metropolises).toEqual([{track:'science',playerId:id,vertexId:site}]);
  expect(crownsScore(next,id)).toBe(crownsScore(funded,id)+2);
  expect(cityImprovementOptions(exchangeCrownsBank(withLevel(next,id,'trade',3),id,{cloth:4})).some(o=>o.track==='trade')).toBe(false);
 });
 it('preserves an incumbent on a tie and transfers a metropolis on a higher level',()=>{
  const {board,state}=fixture(),id=state.base.active,rival=1;
  let s=exchangeCrownsBank(withLevel(state,id,'science',3),id,{paper:4});
  const city=s.base.settlements.find(b=>b.playerId===id&&b.kind==='city')!.vertexId;
  s=improve(board,s,'science',city);
  s={...s,base:{...s.base,active:rival}};
  s=exchangeCrownsBank(withLevel(s,rival,'science',3),rival,{paper:9});
  s=improve(board,s,'science');
  expect(s.metropolises[0].playerId).toBe(id);
  const otherCity=s.base.settlements.find(b=>b.playerId===rival&&b.kind==='city')!.vertexId;
  s=improve(board,s,'science',otherCity);
  expect(s.metropolises).toEqual([{track:'science',vertexId:otherCity,playerId:rival}]);
  expect(s.seats[id].improvements.science).toBe(4);
  s={...s,base:{...s.base,active:id}};
  s=improve(board,exchangeCrownsBank(s,id,{paper:5}),'science');
  expect(s.metropolises[0].playerId).toBe(rival);
  expect(cityImprovementOptions(s).some(o=>o.track==='science')).toBe(false);
 });
 it('unlocks commodity exchange at commerce three',()=>{
  const {board,state}=fixture(),id=state.base.active;
  expect(crownsTradeRate(board,withLevel(state,id,'trade',3),id,'cloth')).toBe(2);
  expect(crownsTradeRate(board,state,id,'cloth')).toBeGreaterThanOrEqual(3);
 });
 it('queues science choices after zero production, in active-seat order',()=>{
  const {board,state}=fixture();
  const s=withLevel(withLevel(state,0,'science',3),1,'science',3);
  const ready={...s,base:{...s.base,active:1,phase:'roll' as const}};
  const next=rollCrownsProduction({...board,tiles:[]},ready,{playerId:1,dice:[2,2]});
  expect(next.pendingScience).toEqual([1,0]);expect(crownsActionWindow(next,1)).toBe(false);
  expect(scienceRewardOptions(next,0)).toEqual([]);
  expect(()=>applyScienceReward(board,next,{kind:'scienceReward',playerId:0,resource:'field'})).toThrow();
  const n=applyScienceReward(board,next,{kind:'scienceReward',playerId:1,resource:'field'});
  expect(n.base.bank.field).toBe(next.base.bank.field-1);expect(n.pendingScience).toEqual([0]);
  const done=applyScienceReward(board,n,{kind:'scienceReward',playerId:0,resource:'hill'});
  expect(done.pendingScience).toEqual([]);expect(crownsActionWindow(done,1)).toBe(true);
  expect(rollCrownsProduction(board,ready,{playerId:1,dice:[3,4]}).pendingScience).toEqual([]);
 });
});
