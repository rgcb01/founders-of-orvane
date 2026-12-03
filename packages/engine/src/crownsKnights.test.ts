import {describe,it,expect} from 'vitest';
import {generateBoard,createCrownsSetup,crownsSetupKind,crownsSetupSites,applyCrownsSetup,startCrownsMatch,activePlayer,emptyResources,applyKnightAction,legalKnightRecruitment,legalKnightActivations,legalKnightPromotions,legalKnightMoves,legalKnightRetreats,activeKnightStrength,remainingKnights,crownsLongestRoad,crownsLegalBuilds,legalWallSites,evaluateCrownsVictory,RESOURCES,type CrownsMatchState,type Board,type BoardKnight} from './index';
function fixture(){
 const real=generateBoard('knight-fixture','standard');let setup=createCrownsSetup(real,3);
 while(crownsSetupKind(setup)!==null){const kind=crownsSetupKind(setup)!;setup=applyCrownsSetup(real,setup,{kind,id:crownsSetupSites(real,setup,kind)[0],playerId:activePlayer(setup.placement)!});}
 const initial=startCrownsMatch(real,setup);
 // Small deterministic road topology; production tiles aren't relevant to knight geometry.
 const vertices='abcdefghi'.split('').map((id,x)=>({id,x,y:0,tiles:[]}));
 const edges=['ab','bc','cd','de','ef','cg','gh','hi','ci'].map(id=>({id,a:id[0],b:id[1],tiles:[]}));
 const board:Board={...real,vertices,edges,harbors:[],tiles:[]};
 const state:CrownsMatchState={...initial,base:{...initial.base,active:0,phase:'action',turn:3,roads:['ab','bc','cd','de','ef'].map(edgeId=>({edgeId,playerId:0})).concat(['cg','gh'].map(edgeId=>({edgeId,playerId:1}))),settlements:[{vertexId:'a',playerId:0,kind:'city'}],players:initial.base.players.map(p=>({...p,resources:p.id===0?{forest:3,pasture:6,field:4,hill:3,mountain:6}:emptyResources()})),bank:{forest:16,pasture:13,field:15,hill:16,mountain:13}}};
 return {board,state};
}
function knight(vertexId:string,playerId:number,rank:1|2|3=1,active=true):BoardKnight{return {vertexId,playerId,rank,active,activatedTurn:active?1:null};}
function conservation(s:CrownsMatchState){for(const k of RESOURCES)expect(s.base.bank[k]+s.base.players.reduce((n,p)=>n+p.resources[k],0)).toBe(19);}
describe('Crowns knights',()=>{
 it('recruits an inactive knight on its own network and pays wool and ore',()=>{
  const {board,state}=fixture();
  expect(legalKnightRecruitment(board,state)).toEqual(['b','c','d','e','f']);
  const next=applyKnightAction(board,state,{kind:'recruitKnight',playerId:0,vertexId:'b'});
  expect(next.knights).toEqual([knight('b',0,1,false)]);
  expect(next.base.players[0].resources.pasture).toBe(5);expect(next.base.players[0].resources.mountain).toBe(5);conservation(next);
  expect(remainingKnights(next,0,1)).toBe(1);
  expect(()=>applyKnightAction(board,next,{kind:'recruitKnight',playerId:0,vertexId:'b'})).toThrow();
  expect(legalKnightRecruitment(board,{...next,knights:[...next.knights,knight('c',0)]})).toEqual([]);
 });
 it('activates immediately for defense but cannot move until a later turn',()=>{
  const {board,state}=fixture(),s={...state,knights:[knight('b',0,1,false)]};
  expect(legalKnightActivations(s)).toEqual(['b']);
  const next=applyKnightAction(board,s,{kind:'activateKnight',playerId:0,vertexId:'b'});
  expect(activeKnightStrength(next)).toBe(1);expect(next.base.players[0].resources.field).toBe(3);conservation(next);
  expect(legalKnightMoves(board,next,'b')).toEqual([]);
  expect(legalKnightMoves(board,{...next,base:{...next.base,turn:4}},'b')).toContain('f');
 });
 it('promotes once per turn and unlocks rank three at politics level three',()=>{
  const {board,state}=fixture(),s={...state,knights:[knight('b',0)]};
  const next=applyKnightAction(board,s,{kind:'promoteKnight',playerId:0,vertexId:'b'});
  expect(next.knights[0].rank).toBe(2);expect(activeKnightStrength(next,0)).toBe(2);conservation(next);
  const later={...next,base:{...next.base,turn:4}};
  expect(legalKnightPromotions(next)).toEqual([]);expect(legalKnightPromotions(later)).toEqual([]);
  const unlocked={...later,seats:{...later.seats,0:{...later.seats[0],improvements:{...later.seats[0].improvements,politics:3}}}};
  expect(applyKnightAction(board,unlocked,{kind:'promoteKnight',playerId:0,vertexId:'b'}).knights[0].rank).toBe(3);
 });
 it('blocks movement beyond an enemy knight and rejects equal-rank displacement',()=>{
  const {board,state}=fixture(),s={...state,knights:[knight('b',0,2),knight('d',1,2)]};
  expect(legalKnightMoves(board,s,'b')).toEqual(['c']);
  expect(()=>applyKnightAction(board,s,{kind:'moveKnight',playerId:0,fromVertexId:'b',toVertexId:'d'})).toThrow();
 });
 it('moves and deactivates an active knight without changing cards',()=>{
  const {board,state}=fixture(),s={...state,knights:[knight('b',0,2)]};
  const next=applyKnightAction(board,s,{kind:'moveKnight',playerId:0,fromVertexId:'b',toVertexId:'f'});
  expect(next.knights).toEqual([knight('f',0,2,false)]);expect(next.base.players).toEqual(s.base.players);
 });
 it('opens a mandatory retreat controlled by the displaced owner',()=>{
  const {board,state}=fixture(),s={...state,knights:[knight('b',0,2),knight('c',1)]};
  const next=applyKnightAction(board,s,{kind:'moveKnight',playerId:0,fromVertexId:'b',toVertexId:'c'});
  expect(next.pendingKnightRetreat?.knight.playerId).toBe(1);
  expect(legalKnightRetreats(board,next)).toEqual(['g','h']);expect(legalKnightRecruitment(board,next)).toEqual([]);expect(legalWallSites(next)).toEqual([]);
  expect(()=>applyKnightAction(board,next,{kind:'retreatKnight',playerId:0,toVertexId:'h'})).toThrow();
  const retreated=applyKnightAction(board,next,{kind:'retreatKnight',playerId:1,toVertexId:'h'});
  expect(retreated.pendingKnightRetreat).toBeNull();expect(retreated.knights).toContainEqual(knight('h',1));
 });
 it('returns a trapped displaced knight to reserve',()=>{
  const {board,state}=fixture(),s={...state,knights:[knight('b',0,2),knight('c',1),knight('g',0)]};
  const next=applyKnightAction(board,s,{kind:'moveKnight',playerId:0,fromVertexId:'b',toVertexId:'c'});
  expect(next.pendingKnightRetreat).toBeNull();expect(remainingKnights(next,1,1)).toBe(2);
 });
 it('interrupts longest road and excludes occupied settlement locations',()=>{
  const {board,state}=fixture(),s={...state,knights:[knight('c',1,1,false)]};
  expect(crownsLongestRoad(board,state,0)).toBe(5);
  expect(crownsLongestRoad(board,s,0)).toBe(3);
  expect(evaluateCrownsVictory(board,s).base.awards.longestRoad).toBeNull();
  expect(crownsLegalBuilds(board,s,'settlement')).not.toContain('c');
  expect(crownsLegalBuilds(board,state,'road')).toContain('ci');
  expect(crownsLegalBuilds(board,s,'road')).not.toContain('ci');
 });
});
