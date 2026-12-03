import {describe,it,expect} from 'vitest';
import {generateBoard,createCrownsSetup,crownsSetupKind,crownsSetupSites,applyCrownsSetup,startCrownsMatch,activePlayer,emptyResources,exchangeCrownsBank,applyCrownsRoll,rollCrownsEvent,applyInvasionCityLoss,invasionCityChoices,barbarianStrength,activeKnightStrength,crownsActionWindow,applyCrownsRobber,applyChaseRobber,legalRobberChasers,crownsRobberVictims,RESOURCES,COMMODITIES,BARBARIAN_DISTANCE,type CrownsMatchState,type BoardKnight} from './index';
function fixture(){
 const board=generateBoard('crowns-invasion','standard');let setup=createCrownsSetup(board,3);
 while(crownsSetupKind(setup)!==null){const kind=crownsSetupKind(setup)!;setup=applyCrownsSetup(board,setup,{kind,id:crownsSetupSites(board,setup,kind)[0],playerId:activePlayer(setup.placement)!});}
 const match=startCrownsMatch(board,setup);
 const state:CrownsMatchState={...match,barbarian:{distance:1,attacks:0},base:{...match.base,players:match.base.players.map(p=>({...p,resources:emptyResources()})),bank:{forest:19,pasture:19,field:19,hill:19,mountain:19}}};
 return {board,state};
}
function knight(id:number,rank:1|2|3,active=true):BoardKnight{return {vertexId:'knight-'+id,playerId:id,rank,active,activatedTurn:active?0:null};}
function totals(s:CrownsMatchState){
 for(const k of RESOURCES)expect(s.base.bank[k]+s.base.players.reduce((n,p)=>n+p.resources[k],0)).toBe(19);
 for(const k of COMMODITIES)expect(s.commodityBank[k]+Object.values(s.seats).reduce((n,p)=>n+p.commodities[k],0)).toBe(12);
}
describe('Crowns invasion event',()=>{
 it('has three fleet faces and three progress faces, with injectable randomness',()=>{
  expect(Array.from({length:6},(_,i)=>rollCrownsEvent(()=>((i+.5)/6)))).toEqual(['barbarian','barbarian','barbarian','science','trade','politics']);
  expect(()=>rollCrownsEvent(()=>1)).toThrow();
 });
 it('advances only on a fleet face and validates the rolling actor',()=>{
  const {board,state}=fixture(),s={...state,barbarian:{distance:3,attacks:0}};
  const next=applyCrownsRoll(board,s,{kind:'crownsRoll',playerId:0,dice:[2,2],event:'barbarian'});
  expect(next.barbarian.distance).toBe(2);expect(next.base.phase).toBe('action');
  expect(applyCrownsRoll(board,s,{kind:'crownsRoll',playerId:0,dice:[2,2],event:'science'}).barbarian.distance).toBe(3);
  expect(()=>applyCrownsRoll(board,s,{kind:'crownsRoll',playerId:1,dice:[2,2],event:'barbarian'})).toThrow();
 });
 it('awards a unique defender at equal collective strength and deactivates knights',()=>{
  const {board,state}=fixture(),s={...state,knights:[knight(0,2),knight(1,1),knight(2,3,false)]};
  expect(barbarianStrength(s)).toBe(3);expect(activeKnightStrength(s)).toBe(3);
  const next=applyCrownsRoll(board,s,{kind:'crownsRoll',playerId:0,dice:[2,2],event:'barbarian'});
  expect(next.lastInvasion?.outcome).toBe('defended');expect(next.lastInvasion?.defenders).toEqual([0]);
  expect(next.seats[0].defenderPoints).toBe(1);expect(next.seats[1].defenderPoints).toBe(0);
  expect(activeKnightStrength(next)).toBe(0);expect(next.barbarian).toEqual({distance:BARBARIAN_DISTANCE,attacks:1});
  expect(next.pendingInvasion).toBeNull();totals(next);
 });
 it('reserves progress rewards instead of victory points for tied top defenders',()=>{
  const {board,state}=fixture(),s={...state,knights:[knight(0,2),knight(1,2)]};
  const next=applyCrownsRoll(board,s,{kind:'crownsRoll',playerId:0,dice:[2,2],event:'barbarian'});
  expect(next.lastInvasion?.defenders).toEqual([0,1]);
  expect(next.seats[0].defenderProgressRewards).toBe(1);expect(next.seats[1].defenderProgressRewards).toBe(1);
  expect(next.seats[0].defenderPoints).toBe(0);
 });
 it('queues weakest vulnerable cities, protects metropolises and removes walls on loss',()=>{
  const {board,state}=fixture(),city1=state.base.settlements.find(b=>b.playerId===1&&b.kind==='city')!.vertexId,city2=state.base.settlements.find(b=>b.playerId===2&&b.kind==='city')!.vertexId;
  const s:CrownsMatchState={...state,knights:[knight(0,1)],walls:[city2],metropolises:[{track:'science',vertexId:city1,playerId:1}]};
  const next=applyCrownsRoll(board,s,{kind:'crownsRoll',playerId:0,dice:[2,2],event:'barbarian'});
  expect(next.pendingInvasion?.losers).toEqual([2]);expect(next.base.phase).toBe('roll');expect(next.lastInvasion?.outcome).toBe('defeated');
  expect(invasionCityChoices(next,1)).toEqual([]);expect(invasionCityChoices(next,2)).toEqual([city2]);expect(crownsActionWindow(next,0)).toBe(false);
  expect(()=>applyInvasionCityLoss(board,next,{kind:'loseCity',playerId:1,vertexId:city1})).toThrow();
  const done=applyInvasionCityLoss(board,next,{kind:'loseCity',playerId:2,vertexId:city2});
  expect(done.base.settlements.find(b=>b.vertexId===city2)?.kind).toBe('settlement');
  expect(done.base.settlements.find(b=>b.vertexId===city1)?.kind).toBe('city');expect(done.walls).toEqual([]);
  expect(done.pendingInvasion).toBeNull();expect(done.base.phase).toBe('action');expect(done.lastInvasion?.losses).toEqual([{playerId:2,vertexId:city2,removed:false}]);totals(done);
 });
 it('resolves all tied losses in seat order before the first seven unlocks the robber',()=>{
  const {board,state}=fixture();let s=applyCrownsRoll(board,state,{kind:'crownsRoll',playerId:0,dice:[3,4],event:'barbarian'});
  expect(s.pendingInvasion?.losers).toEqual([0,1,2]);
  for(const id of [0,1,2])s=applyInvasionCityLoss(board,s,{kind:'loseCity',playerId:id,vertexId:invasionCityChoices(s,id)[0]});
  expect(s.lastInvasion?.losses).toHaveLength(3);expect(barbarianStrength(s)).toBe(0);expect(s.base.phase).toBe('robber');
  expect(applyCrownsRoll(board,state,{kind:'crownsRoll',playerId:0,dice:[3,4],event:'trade'}).base.phase).toBe('action');
 });
 it('steals a commodity from a legal victim and conserves both banks',()=>{
  const {board,state}=fixture(),victim=1;
  const tile=board.tiles.find(t=>t.id!==state.base.development.robber&&state.base.settlements.some(b=>b.playerId===victim&&t.vertices.includes(b.vertexId)))!;
  const funded=exchangeCrownsBank(state,victim,{coin:1});
  const s:CrownsMatchState={...funded,barbarian:{distance:7,attacks:1},base:{...funded.base,phase:'robber'}};
  expect(crownsRobberVictims(board,s,tile.id)).toContain(victim);
  const next=applyCrownsRobber(board,s,{kind:'crownsRobber',playerId:0,tileId:tile.id,victim,random:0});
  expect(next.seats[0].commodities.coin).toBe(1);expect(next.seats[victim].commodities.coin).toBe(0);expect(next.base.phase).toBe('action');totals(next);
  expect(()=>applyCrownsRobber(board,{...s,barbarian:{distance:7,attacks:0}},{kind:'crownsRobber',playerId:0,tileId:tile.id,victim,random:0})).toThrow();
 });
 it('lets an adjacent previously activated knight chase the robber at the cost of activation',()=>{
  const {board,state}=fixture(),robber=board.tiles.find(t=>t.id===state.base.development.robber)!;
  const s:CrownsMatchState={...state,barbarian:{distance:7,attacks:1},base:{...state.base,phase:'action',turn:3},knights:[{...knight(0,1),vertexId:robber.vertices[0]}]};
  expect(legalRobberChasers(board,s)).toEqual([robber.vertices[0]]);
  const tile=board.tiles.find(t=>t.id!==robber.id)!;
  const next=applyChaseRobber(board,s,{kind:'chaseRobber',playerId:0,vertexId:robber.vertices[0],tileId:tile.id,victim:null,random:0});
  expect(next.base.development.robber).toBe(tile.id);expect(next.knights[0].active).toBe(false);
 });
});
