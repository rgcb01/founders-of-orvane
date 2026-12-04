import type {Board} from './index';
import {RESOURCES} from './economy';
import {CITY_TRACKS,COMMODITIES,evaluateCrownsVictory,type CityTrack,type CrownsMatchState} from './crowns';
import {CROWNS_CARDS,crownsActionWindow,crownsHand,exchangeCrownsBank,legalWallSites,type CrownsCard,type CrownsBundle} from './crownsEconomy';
import {legalKnightRecruitment,legalKnightActivations} from './crownsKnights';
import {PROGRESS_HAND_LIMIT,PROGRESS_VICTORY_KINDS,type ProgressCard} from './progressDeck';

function overflow(state:CrownsMatchState):number[]{
 const ids=state.base.players.map(p=>p.id),i=ids.indexOf(state.base.active);
 return [...ids.slice(i),...ids.slice(0,i)].filter(id=>state.progress.hands[id].length>PROGRESS_HAND_LIMIT);
}
export function drawProgress(state:CrownsMatchState,id:number,track:CityTrack):CrownsMatchState{
 const card=state.progress.decks[track][0];if(!card)return state;
 const progress={...state.progress,decks:{...state.progress.decks,[track]:state.progress.decks[track].slice(1)}};
 if(PROGRESS_VICTORY_KINDS.includes(card.kind))progress.scored={...progress.scored,[id]:[...progress.scored[id],card]};
 else progress.hands={...progress.hands,[id]:[...progress.hands[id],card]};
 const next={...state,progress};
 return {...next,progress:{...progress,pendingDiscards:overflow(next)}};
}
/** A colored event uses the first (red) numbered die, not the dice sum.
 * Level one qualifies on 1–2, level five on all six faces. */
export function awardEventProgress(state:CrownsMatchState,track:CityTrack,redDie:number):CrownsMatchState{
 if(!CITY_TRACKS.includes(track)||!Number.isInteger(redDie)||redDie<1||redDie>6)throw Error('Invalid progress event');
 const ids=state.base.players.map(p=>p.id),i=ids.indexOf(state.base.active);
 let next=state;
 for(const id of [...ids.slice(i),...ids.slice(0,i)])if(state.seats[id].improvements[track]>0&&redDie<=state.seats[id].improvements[track]+1)next=drawProgress(next,id,track);
 return next;
}
function rewardWindow(state:CrownsMatchState):boolean{
 return state.base.phase==='action'&&!state.base.offer&&!state.pendingInvasion&&!state.pendingKnightRetreat&&!state.pendingScience.length;
}
export function progressDecisionPlayer(state:CrownsMatchState):number|null{
 if(!rewardWindow(state))return null;
 if(state.progress.pendingDiscards.length)return state.progress.pendingDiscards[0];
 const ids=state.base.players.map(p=>p.id),i=ids.indexOf(state.base.active);
 return [...ids.slice(i),...ids.slice(0,i)].find(id=>state.seats[id].defenderProgressRewards>0)??null;
}
export interface RedeemDefenderAction{kind:'redeemDefender';playerId:number;track:CityTrack|null}
export function applyDefenderReward(board:Board,state:CrownsMatchState,action:RedeemDefenderAction):CrownsMatchState{
 const id=action.playerId,available=CITY_TRACKS.filter(t=>state.progress.decks[t].length>0);
 if(progressDecisionPlayer(state)!==id||state.progress.pendingDiscards.length||state.seats[id].defenderProgressRewards<1||(available.length?action.track===null||!available.includes(action.track):action.track!==null))throw Error('Illegal defender reward');
 const next={...state,seats:{...state.seats,[id]:{...state.seats[id],defenderProgressRewards:state.seats[id].defenderProgressRewards-1}}};
 return evaluateCrownsVictory(board,action.track===null?next:drawProgress(next,id,action.track));
}
function returnCard(state:CrownsMatchState,id:number,card:ProgressCard):CrownsMatchState{
 const progress={...state.progress,hands:{...state.progress.hands,[id]:state.progress.hands[id].filter(c=>c.id!==card.id)},decks:{...state.progress.decks,[card.track]:[...state.progress.decks[card.track],card]}};
 const next={...state,progress};
 return {...next,progress:{...progress,pendingDiscards:overflow(next)}};
}
export interface DiscardProgressAction{kind:'discardProgress';playerId:number;cardId:string}
export function applyProgressDiscard(board:Board,state:CrownsMatchState,action:DiscardProgressAction):CrownsMatchState{
 const id=action.playerId;
 if(progressDecisionPlayer(state)!==id||state.progress.pendingDiscards[0]!==id)throw Error('No progress overflow for player');
 const card=state.progress.hands[id].find(c=>c.id===action.cardId);
 if(!card)throw Error('Unknown progress card');
 return evaluateCrownsVictory(board,returnCard(state,id,card));
}
export interface PlayProgressAction{kind:'playProgress';playerId:number;cardId:string;resource?:CrownsCard;give?:CrownsCard;vertexId?:string}
/** Free-piece cards use a temporary affordability probe for geometry and
 * piece-limit checks, but never modify the real player's hand or bank. */
function probe(state:CrownsMatchState,id:number):CrownsMatchState{
 return {...state,base:{...state.base,players:state.base.players.map(p=>p.id===id?{...p,resources:{...p.resources,hill:Math.max(2,p.resources.hill),pasture:Math.max(1,p.resources.pasture),mountain:Math.max(1,p.resources.mountain),field:Math.max(1,p.resources.field)}}:p)}};
}
function grant(state:CrownsMatchState,id:number,change:Partial<CrownsBundle>):CrownsMatchState{
 return exchangeCrownsBank(state,id,change);
}
export function applyProgressCard(board:Board,state:CrownsMatchState,action:PlayProgressAction):CrownsMatchState{
 const id=action.playerId;
 if(!crownsActionWindow(state,id))throw Error('Progress card outside action window');
 const card=state.progress.hands[id].find(c=>c.id===action.cardId);
 if(!card)throw Error('Unknown progress card');
 let next=state;
 const resource=action.resource,vertex=action.vertexId;
 switch(card.kind){
  case 'harvest':next=grant(state,id,{field:2});break;
  case 'survey':next=grant(state,id,{forest:1,hill:1});break;
  case 'scribe':next=grant(state,id,{paper:2});break;
  case 'market':next=grant(state,id,{cloth:2});break;
  case 'diplomacy':next=grant(state,id,{coin:2});break;
  case 'fortify':next=grant(state,id,{mountain:1,field:1});break;
  case 'caravan':
   if(!resource||!(RESOURCES as readonly string[]).includes(resource))throw Error('Choose basic resource');
   next=grant(state,id,{[resource]:2});break;
  case 'guild':
   if(!resource||!(COMMODITIES as readonly string[]).includes(resource))throw Error('Choose commodity');
   next=grant(state,id,{forest:1,[resource]:1});break;
  case 'broker':
   if(!resource||!action.give||resource===action.give||!CROWNS_CARDS.includes(resource)||!CROWNS_CARDS.includes(action.give)||crownsHand(state,id)[action.give]<1)throw Error('Choose a valid exchange');
   next=grant(state,id,{[action.give]:-1,[resource]:1});break;
  case 'masonry':
   if(!vertex||!legalWallSites(probe(state,id)).includes(vertex))throw Error('No legal wall');
   next={...state,walls:[...state.walls,vertex]};break;
  case 'muster':
   if(!vertex||!legalKnightRecruitment(board,probe(state,id)).includes(vertex))throw Error('No legal knight recruitment');
   next={...state,knights:[...state.knights,{vertexId:vertex,playerId:id,rank:1,active:false,activatedTurn:null}]};break;
  case 'drill':
   if(!vertex||!legalKnightActivations(probe(state,id)).includes(vertex))throw Error('No legal activation');
   next={...state,knights:state.knights.map(k=>k.vertexId===vertex?{...k,active:true,activatedTurn:state.base.turn}:k)};break;
  default:throw Error('Victory cards score on draw');
 }
 return evaluateCrownsVictory(board,returnCard(next,id,card));
}
