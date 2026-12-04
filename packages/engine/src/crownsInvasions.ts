import type {Board} from './index';
import {BARBARIAN_DISTANCE,evaluateCrownsVictory,type CrownsEventFace,type CrownsMatchState,type InvasionReport} from './crowns';
import {rollCrownsProduction,crownsActionWindow,crownsHand,crownsHandSize,CROWNS_CARDS,exchangeCrownsBank,type CrownsCard} from './crownsEconomy';
import {awardEventProgress} from './crownsProgress';
import {activeKnightStrength} from './crownsKnights';

export const CROWNS_EVENT_FACES=['barbarian','barbarian','barbarian','science','trade','politics'] as const;
export function rollCrownsEvent(random:()=>number=Math.random):CrownsEventFace{
 const value=random();
 if(!Number.isFinite(value)||value<0||value>=1)throw Error('Invalid event randomness');
 return CROWNS_EVENT_FACES[Math.floor(value*6)];
}
export interface CrownsRollAction{kind:'crownsRoll';playerId:number;dice:[number,number];event:CrownsEventFace}
export interface LoseCityAction{kind:'loseCity';playerId:number;vertexId:string}
export interface CrownsRobberAction{kind:'crownsRobber';playerId:number;tileId:string;victim:number|null;random:number}
export interface ChaseRobberAction{kind:'chaseRobber';playerId:number;vertexId:string;tileId:string;victim:number|null;random:number}

export function barbarianStrength(state:CrownsMatchState):number{
 return state.base.settlements.filter(b=>b.kind==='city').length;
}
function vulnerableCities(state:CrownsMatchState,id:number):string[]{
 return state.base.settlements.filter(b=>b.playerId===id&&b.kind==='city'&&!state.metropolises.some(m=>m.vertexId===b.vertexId)).map(b=>b.vertexId);
}
export function invasionCityChoices(state:CrownsMatchState,id:number):string[]{
 return state.pendingInvasion?.losers[0]===id?vulnerableCities(state,id):[];
}
function completeRoll(board:Board,state:CrownsMatchState,dice:[number,number]):CrownsMatchState{
 const produced=rollCrownsProduction(board,{...state,pendingInvasion:null},{playerId:state.base.active,dice});
 return evaluateCrownsVictory(board,state.lastEvent&&state.lastEvent!=='barbarian'?awardEventProgress(produced,state.lastEvent,dice[0]):produced);
}
function attack(board:Board,state:CrownsMatchState,dice:[number,number]):CrownsMatchState{
 const ids=state.base.players.map(p=>p.id),start=ids.indexOf(state.base.active);
 const ordered=[...ids.slice(start),...ids.slice(0,start)];
 const strength=barbarianStrength(state),defense=activeKnightStrength(state);
 const contributions=Object.fromEntries(ids.map(id=>[id,activeKnightStrength(state,id)]));
 const defended=defense>=strength;
 const maximum=Math.max(0,...Object.values(contributions));
 const defenders=defended&&maximum>0?ordered.filter(id=>contributions[id]===maximum):[];
 const eligible=ordered.filter(id=>vulnerableCities(state,id).length>0);
 const minimum=Math.min(...eligible.map(id=>contributions[id]));
 const losers=!defended?eligible.filter(id=>contributions[id]===minimum):[];
 const attacks=state.barbarian.attacks+1;
 const report:InvasionReport={attack:attacks,strength,defense,outcome:defended?'defended':'defeated',contributions,defenders,losses:[]};
 const seats={...state.seats};
 for(const id of defenders)seats[id]={...seats[id],defenderPoints:seats[id].defenderPoints+Number(defenders.length===1),defenderProgressRewards:seats[id].defenderProgressRewards+Number(defenders.length>1)};
 const next:CrownsMatchState={...state,seats,barbarian:{distance:BARBARIAN_DISTANCE,attacks},lastInvasion:report,knights:state.knights.map(k=>({...k,active:false,activatedTurn:null})),pendingInvasion:losers.length?{dice:[...dice],losers}:null};
 return losers.length?next:completeRoll(board,next,dice);
}
export function applyCrownsRoll(board:Board,state:CrownsMatchState,action:CrownsRollAction):CrownsMatchState{
 const b=state.base;
 if(b.phase!=='roll'||b.offer||state.pendingInvasion||state.pendingKnightRetreat||state.pendingScience.length||action.playerId!==b.active||action.dice.length!==2||action.dice.some(n=>!Number.isInteger(n)||n<1||n>6)||!CROWNS_EVENT_FACES.includes(action.event))throw Error('Illegal event roll');
 const next={...state,lastEvent:action.event};
 if(action.event!=='barbarian')return completeRoll(board,next,action.dice);
 if(state.barbarian.distance===1)return attack(board,next,action.dice);
 return completeRoll(board,{...next,barbarian:{...state.barbarian,distance:state.barbarian.distance-1}},action.dice);
}
export function applyInvasionCityLoss(board:Board,state:CrownsMatchState,action:LoseCityAction):CrownsMatchState{
 const pending=state.pendingInvasion,report=state.lastInvasion;
 if(!pending||!report||!invasionCityChoices(state,action.playerId).includes(action.vertexId))throw Error('Illegal invasion city loss');
 const removed=state.base.settlements.filter(b=>b.playerId===action.playerId&&b.kind==='settlement').length>=5;
 const settlements=state.base.settlements.flatMap(b=>b.vertexId===action.vertexId?(removed?[]:[{...b,kind:'settlement' as const}]):[b]);
 const losers=pending.losers.slice(1);
 const next:CrownsMatchState={...state,base:{...state.base,settlements},walls:state.walls.filter(v=>v!==action.vertexId),lastInvasion:{...report,losses:[...report.losses,{playerId:action.playerId,vertexId:action.vertexId,removed}]},pendingInvasion:losers.length?{...pending,losers}:null};
 return losers.length?next:completeRoll(board,next,pending.dice);
}
export function crownsRobberVictims(board:Board,state:CrownsMatchState,tileId:string):number[]{
 const tile=board.tiles.find(t=>t.id===tileId);
 if(!tile||tileId===state.base.development.robber)return [];
 return state.base.players.filter(p=>p.id!==state.base.active&&crownsHandSize(state,p.id)>0&&state.base.settlements.some(b=>b.playerId===p.id&&tile.vertices.includes(b.vertexId))).map(p=>p.id);
}
function relocateRobber(board:Board,state:CrownsMatchState,tileId:string,victim:number|null,random:number):CrownsMatchState{
 if(!board.tiles.some(t=>t.id===tileId)||tileId===state.base.development.robber||!Number.isFinite(random)||random<0||random>=1)throw Error('Invalid robber relocation');
 const victims=crownsRobberVictims(board,state,tileId);
 if(victims.length?(victim===null||!victims.includes(victim)):victim!==null)throw Error('Invalid robber victim');
 let next=state;
 if(victim!==null){
  const hand=crownsHand(state,victim);
  const cards=CROWNS_CARDS.flatMap(k=>Array<CrownsCard>(hand[k]).fill(k));
  const card=cards[Math.floor(random*cards.length)];
  next=exchangeCrownsBank(exchangeCrownsBank(next,victim,{[card]:-1}),state.base.active,{[card]:1});
 }
 return {...next,base:{...next.base,development:{...next.base.development,robber:tileId}}};
}
export function applyCrownsRobber(board:Board,state:CrownsMatchState,action:CrownsRobberAction):CrownsMatchState{
 if(state.barbarian.attacks===0||state.base.phase!=='robber'||state.base.active!==action.playerId||state.base.offer||state.pendingInvasion||state.pendingKnightRetreat||state.pendingScience.length)throw Error('Robber unavailable');
 const next=relocateRobber(board,state,action.tileId,action.victim,action.random);
 return evaluateCrownsVictory(board,{...next,base:{...next.base,phase:'action'}});
}
export function legalRobberChasers(board:Board,state:CrownsMatchState):string[]{
 const id=state.base.active;
 if(!crownsActionWindow(state,id)||state.barbarian.attacks===0)return [];
 const tile=board.tiles.find(t=>t.id===state.base.development.robber);
 return tile?state.knights.filter(k=>k.playerId===id&&k.active&&k.activatedTurn!==null&&k.activatedTurn<state.base.turn&&tile.vertices.includes(k.vertexId)).map(k=>k.vertexId):[];
}
export function applyChaseRobber(board:Board,state:CrownsMatchState,action:ChaseRobberAction):CrownsMatchState{
 if(state.base.active!==action.playerId||!legalRobberChasers(board,state).includes(action.vertexId))throw Error('Illegal robber chase');
 const next=relocateRobber(board,state,action.tileId,action.victim,action.random);
 return evaluateCrownsVictory(board,{...next,knights:next.knights.map(k=>k.vertexId===action.vertexId?{...k,active:false,activatedTurn:null}:k)});
}
