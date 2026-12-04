import {describe,it,expect} from 'vitest';
import {generateBoard,createCrownsSetup,crownsSetupKind,crownsSetupSites,applyCrownsSetup,startCrownsMatch,activePlayer,createProgress,PROGRESS_KINDS,PROGRESS_VICTORY_KINDS,drawProgress,awardEventProgress,applyCrownsRoll,applyDefenderReward,applyProgressDiscard,applyProgressCard,progressDecisionPlayer,crownsActionWindow,crownsScore,RESOURCES,COMMODITIES,type CityTrack,type ProgressKind,type CrownsMatchState} from './index';
function fixture(){
 const board=generateBoard('progress-fixture','standard');let setup=createCrownsSetup(board,3);
 while(crownsSetupKind(setup)!==null){const kind=crownsSetupKind(setup)!;setup=applyCrownsSetup(board,setup,{kind,id:crownsSetupSites(board,setup,kind)[0],playerId:activePlayer(setup.placement)!});}
 const match=startCrownsMatch(board,setup,()=>0);
 return {board,state:{...match,base:{...match.base,phase:'action' as const}}};
}
function specific(state:CrownsMatchState,id:number,track:CityTrack,kind:ProgressKind){
 const deck=state.progress.decks[track],card=deck.find(c=>c.kind===kind)!;
 return drawProgress({...state,progress:{...state.progress,decks:{...state.progress.decks,[track]:[card,...deck.filter(c=>c.id!==card.id)]}}},id,track);
}
function totals(s:CrownsMatchState){
 for(const k of RESOURCES)expect(s.base.bank[k]+s.base.players.reduce((n,p)=>n+p.resources[k],0)).toBe(19);
 for(const k of COMMODITIES)expect(s.commodityBank[k]+Object.values(s.seats).reduce((n,p)=>n+p.commodities[k],0)).toBe(12);
 const all=[...Object.values(s.progress.decks),...Object.values(s.progress.hands),...Object.values(s.progress.scored)].flat();
 expect(all).toHaveLength(39);expect(new Set(all.map(c=>c.id)).size).toBe(39);
}
describe('Crowns progress cards',()=>{
 it('creates independently shuffled decks with unique identities and a single VP per track',()=>{
  const s=createProgress([0,1,2],()=>0);
  expect(s).toEqual(createProgress([0,1,2],()=>0));
  for(const track of Object.keys(PROGRESS_KINDS) as CityTrack[]){
   expect(s.decks[track]).toHaveLength(13);
   expect(s.decks[track].filter(c=>PROGRESS_VICTORY_KINDS.includes(c.kind))).toHaveLength(1);
  }
 });
 it('awards colored event draws by red die and level without granting level-zero seats cards',()=>{
  const {board,state}=fixture();
  const s:CrownsMatchState={...state,base:{...state.base,phase:'roll'},seats:{...state.seats,0:{...state.seats[0],improvements:{science:1,trade:0,politics:0}},1:{...state.seats[1],improvements:{science:3,trade:0,politics:0}}}};
  const next=applyCrownsRoll(board,s,{kind:'crownsRoll',playerId:0,dice:[4,2],event:'science'});
  expect(next.progress.hands[0]).toHaveLength(0);expect(next.progress.hands[1].length+next.progress.scored[1].length).toBe(1);
  expect(next.progress.hands[2]).toHaveLength(0);expect(next.progress.decks.science).toHaveLength(12);totals(next);
  expect(awardEventProgress(s,'science',2).progress.decks.science).toHaveLength(11);
 });
 it('scores a revealed victory card immediately',()=>{
  const {state}=fixture(),next=specific(state,0,'politics','charter');
  expect(next.progress.hands[0]).toHaveLength(0);expect(crownsScore(next,0)).toBe(crownsScore(state,0)+1);totals(next);
 });
 it('enforces mandatory overflow discard and returns the chosen card to the bottom',()=>{
  const {board,state}=fixture();let s:CrownsMatchState=state;
  for(let i=0;i<3;i++)s=specific(s,1,'science','harvest');
  for(let i=0;i<2;i++)s=specific(s,1,'trade','market');
  expect(progressDecisionPlayer(s)).toBe(1);expect(crownsActionWindow(s,0)).toBe(false);
  const card=s.progress.hands[1][0];
  expect(()=>applyProgressDiscard(board,s,{kind:'discardProgress',playerId:0,cardId:card.id})).toThrow();
  const done=applyProgressDiscard(board,s,{kind:'discardProgress',playerId:1,cardId:card.id});
  expect(done.progress.hands[1]).toHaveLength(4);expect(done.progress.decks.science.at(-1)?.id).toBe(card.id);expect(progressDecisionPlayer(done)).toBeNull();totals(done);
 });
 it('redeems tied defender rewards in seat order',()=>{
  const {board,state}=fixture(),s={...state,seats:{...state.seats,1:{...state.seats[1],defenderProgressRewards:1},2:{...state.seats[2],defenderProgressRewards:1}}};
  expect(progressDecisionPlayer(s)).toBe(1);
  const next=applyDefenderReward(board,s,{kind:'redeemDefender',playerId:1,track:'trade'});
  expect(next.seats[1].defenderProgressRewards).toBe(0);expect(progressDecisionPlayer(next)).toBe(2);totals(next);
 });
 it('plays a bank reward atomically and rejects repeated or foreign cards',()=>{
  const {board,state}=fixture(),s=specific(state,0,'science','harvest'),card=s.progress.hands[0][0];
  const next=applyProgressCard(board,s,{kind:'playProgress',playerId:0,cardId:card.id});
  expect(next.base.players[0].resources.field).toBe(s.base.players[0].resources.field+2);
  expect(next.progress.hands[0]).toHaveLength(0);
  expect(()=>applyProgressCard(board,next,{kind:'playProgress',playerId:0,cardId:card.id})).toThrow();
  expect(()=>applyProgressCard(board,s,{kind:'playProgress',playerId:1,cardId:card.id})).toThrow();totals(next);
 });
 it('builds a free wall only on an owned city and does not spend resources',()=>{
  const {board,state}=fixture(),s=specific(state,0,'science','masonry'),card=s.progress.hands[0][0],city=s.base.settlements.find(b=>b.playerId===0&&b.kind==='city')!.vertexId;
  expect(()=>applyProgressCard(board,s,{kind:'playProgress',playerId:0,cardId:card.id,vertexId:'invalid'})).toThrow();
  const next=applyProgressCard(board,s,{kind:'playProgress',playerId:0,cardId:card.id,vertexId:city});
  expect(next.walls).toEqual([city]);expect(next.base.players).toEqual(s.base.players);totals(next);
 });
});
