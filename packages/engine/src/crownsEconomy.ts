import type {Board} from './index';
import {RESOURCES} from './economy';
import {emptyResources,type Resource,type Resources} from './setup';
import {tradeRate} from './trade';
import {COMMODITIES,CITY_PERK_LEVEL,emptyCommodities,type Commodity,type Commodities,type CrownsMatchState} from './crowns';

export type CrownsCard=Resource|Commodity;
export type CrownsBundle=Resources&Commodities;
export const CROWNS_CARDS:readonly CrownsCard[]=Object.freeze([...RESOURCES,...COMMODITIES]);
export const TERRAIN_COMMODITY:Readonly<Partial<Record<Resource,Commodity>>>=Object.freeze({forest:'paper',pasture:'cloth',mountain:'coin'});
export const WALL_LIMIT=3;
export const WALL_COST=2;
export const BASE_HAND_LIMIT=7;
export const WALL_HAND_BONUS=2;
export const emptyCrownsBundle=():CrownsBundle=>({...emptyResources(),...emptyCommodities()});
const isCommodity=(card:CrownsCard):card is Commodity=>(COMMODITIES as readonly string[]).includes(card);
export function crownsHand(state:CrownsMatchState,id:number):CrownsBundle{
 const p=state.base.players.find(p=>p.id===id);
 if(!p||!state.seats[id])throw Error('Unknown crowns player');
 return {...p.resources,...state.seats[id].commodities};
}
export function crownsHandSize(state:CrownsMatchState,id:number):number{
 const hand=crownsHand(state,id);return CROWNS_CARDS.reduce((n,k)=>n+hand[k],0);
}
export function crownsHandLimit(state:CrownsMatchState,id:number):number{
 return BASE_HAND_LIMIT+WALL_HAND_BONUS*state.base.settlements.filter(b=>b.playerId===id&&b.kind==='city'&&state.walls.includes(b.vertexId)).length;
}
/** Internal atomic card movement; scenario action handlers validate legality first. */
export function exchangeCrownsBank(state:CrownsMatchState,id:number,change:Partial<CrownsBundle>):CrownsMatchState{
 const bank={...state.base.bank},commodityBank={...state.commodityBank},resources={...crownsHand(state,id)};
 for(const card of CROWNS_CARDS){
  const delta=change[card]??0;
  const supply=isCommodity(card)?commodityBank[card]:bank[card];
  if(!Number.isSafeInteger(delta)||resources[card]+delta<0||supply-delta<0)throw Error('Insufficient cards');
  resources[card]+=delta;
  if(isCommodity(card))commodityBank[card]-=delta;else bank[card]-=delta;
 }
 return {...state,commodityBank,base:{...state.base,bank,players:state.base.players.map(p=>p.id===id?{...p,resources:Object.fromEntries(RESOURCES.map(k=>[k,resources[k]])) as Resources}:p)},seats:{...state.seats,[id]:{...state.seats[id],commodities:Object.fromEntries(COMMODITIES.map(k=>[k,resources[k]])) as Commodities}}};
}
export function produceCrowns(board:Board,state:CrownsMatchState,total:number):CrownsMatchState{
 if(!Number.isInteger(total)||total<2||total>12)throw Error('Invalid production total');
 const ids=state.base.players.map(p=>p.id),demand=Object.fromEntries(ids.map(id=>[id,emptyCrownsBundle()]));
 if(total!==7)for(const tile of board.tiles){
  if(tile.terrain==='desert'||tile.number!==total||tile.id===state.base.development.robber)continue;
  for(const b of state.base.settlements){
   if(!tile.vertices.includes(b.vertexId))continue;
   const hand=demand[b.playerId],commodity=TERRAIN_COMMODITY[tile.terrain];
   hand[tile.terrain]++;
   if(b.kind==='city'){if(commodity)hand[commodity]++;else hand[tile.terrain]++;}
  }
 }
 let next=state;
 const grants=Object.fromEntries(ids.map(id=>[id,emptyCrownsBundle()]));
 const shortages:Resource[]=[],commodityShortages:Commodity[]=[];
 for(const k of CROWNS_CARDS){
  let available=isCommodity(k)?state.commodityBank[k]:state.base.bank[k];
  const claimants=ids.filter(id=>demand[id][k]>0),required=claimants.reduce((n,id)=>n+demand[id][k],0);
  if(required>available){
   if(isCommodity(k))commodityShortages.push(k);else shortages.push(k);
   if(claimants.length>1)continue;
  }
  for(const id of claimants){const grant=Math.min(available,demand[id][k]);grants[id][k]=grant;available-=grant;}
 }
 for(const id of ids)next=exchangeCrownsBank(next,id,grants[id]);
 return {...next,base:{...next.base,lastProduction:ids.map(id=>Object.fromEntries(RESOURCES.map(k=>[k,grants[id][k]])) as Resources),shortages},lastCommodityProduction:Object.fromEntries(ids.map(id=>[id,Object.fromEntries(COMMODITIES.map(k=>[k,grants[id][k]])) as Commodities])),commodityShortages};
}
export function beginCrownsSeven(state:CrownsMatchState):CrownsMatchState{
 const discards=Object.fromEntries(state.base.players.filter(p=>crownsHandSize(state,p.id)>crownsHandLimit(state,p.id)).map(p=>[p.id,Math.floor(crownsHandSize(state,p.id)/2)]));
 return {...state,base:{...state.base,phase:Object.keys(discards).length?'discard':state.barbarian.attacks>0?'robber':'action',development:{...state.base.development,discards,resume:'action'}}};
}
/** Production-only roll transition. Event die and invasion decisions are composed by the Crowns event adapter. */
export function rollCrownsProduction(board:Board,state:CrownsMatchState,action:{playerId:number;dice:[number,number]}):CrownsMatchState{
 const b=state.base;
 if(b.phase!=='roll'||b.offer||state.offer||state.pendingInvasion||state.pendingKnightRetreat||state.pendingScience.length||b.active!==action.playerId||action.dice.length!==2||action.dice.some(n=>!Number.isInteger(n)||n<1||n>6))throw Error('Illegal crowns roll');
 const total=action.dice[0]+action.dice[1],produced=produceCrowns(board,state,total);
 const next:CrownsMatchState={...produced,base:{...produced.base,phase:'action',dice:[...action.dice]}};
 if(total===7)return beginCrownsSeven(next);
 // Science level three grants a choice only when no basic or commodity
 // production was actually received. Resolve seats in turn order.
 const ids=b.players.map(p=>p.id),start=ids.indexOf(b.active);
 const ordered=[...ids.slice(start),...ids.slice(0,start)];
 const pendingScience=RESOURCES.some(k=>next.base.bank[k]>0)?ordered.filter(id=>next.seats[id].improvements.science>=CITY_PERK_LEVEL&&next.base.settlements.some(s=>s.playerId===id&&s.kind==='city')&&RESOURCES.every(k=>next.base.lastProduction[ids.indexOf(id)][k]===0)&&COMMODITIES.every(k=>next.lastCommodityProduction[id][k]===0)):[];
 return {...next,pendingScience};
}
export interface CrownsDiscardAction{kind:'crownsDiscard';playerId:number;cards:CrownsBundle}
export function applyCrownsDiscard(state:CrownsMatchState,action:CrownsDiscardAction):CrownsMatchState{
 const b=state.base,required=b.development.discards[action.playerId],cards=action.cards;
 if(b.phase!=='discard'||b.offer||state.offer||state.pendingInvasion||state.pendingKnightRetreat||state.pendingScience.length||!required||!cards||Object.keys(cards).length!==CROWNS_CARDS.length||CROWNS_CARDS.some(k=>!Number.isSafeInteger(cards[k])||cards[k]<0)||CROWNS_CARDS.reduce((n,k)=>n+cards[k],0)!==required)throw Error('Invalid crowns discard');
 const next=exchangeCrownsBank(state,action.playerId,Object.fromEntries(CROWNS_CARDS.map(k=>[k,-cards[k]])) as CrownsBundle);
 const discards={...b.development.discards};delete discards[action.playerId];
 return {...next,base:{...next.base,phase:Object.keys(discards).length?'discard':state.barbarian.attacks>0?'robber':'action',development:{...b.development,discards}}};
}
export function crownsActionWindow(state:CrownsMatchState,id:number):boolean{
 return state.base.phase==='action'&&!state.base.offer&&!state.offer&&!state.pendingInvasion&&!state.pendingKnightRetreat&&!state.pendingScience.length&&!state.progress.pendingDiscards.length&&!Object.values(state.seats).some(seat=>seat.defenderProgressRewards>0)&&state.base.active===id&&!!state.seats[id];
}
export function crownsTradeRate(board:Board,state:CrownsMatchState,id:number,give:CrownsCard):2|3|4{
 if(!CROWNS_CARDS.includes(give))throw Error('Unknown card');
 if(!isCommodity(give))return tradeRate(board,state.base,id,give);
 if((state.seats[id]?.improvements.trade??0)>=CITY_PERK_LEVEL)return 2;
 const owned=new Set(state.base.settlements.filter(b=>b.playerId===id).map(b=>b.vertexId));
 return board.harbors.some(h=>h.resource===null&&board.edges.some(e=>e.id===h.edgeId&&(owned.has(e.a)||owned.has(e.b))))?3:4;
}
export interface CrownsBankTradeAction{kind:'crownsBankTrade';playerId:number;give:CrownsCard;want:CrownsCard}
export function applyCrownsBankTrade(board:Board,state:CrownsMatchState,action:CrownsBankTradeAction):CrownsMatchState{
 const {playerId,give,want}=action;
 if(!crownsActionWindow(state,playerId)||give===want||!CROWNS_CARDS.includes(give)||!CROWNS_CARDS.includes(want))throw Error('Illegal crowns bank trade');
 return exchangeCrownsBank(state,playerId,{[give]:-crownsTradeRate(board,state,playerId,give),[want]:1});
}
export function legalWallSites(state:CrownsMatchState):string[]{
 const id=state.base.active;
 if(!crownsActionWindow(state,id)||crownsHand(state,id).hill<WALL_COST)return [];
 const cities=state.base.settlements.filter(b=>b.playerId===id&&b.kind==='city');
 if(cities.filter(b=>state.walls.includes(b.vertexId)).length>=WALL_LIMIT)return [];
 return cities.filter(b=>!state.walls.includes(b.vertexId)).map(b=>b.vertexId);
}
export interface BuildWallAction{kind:'buildWall';playerId:number;vertexId:string}
export function applyWallBuild(state:CrownsMatchState,action:BuildWallAction):CrownsMatchState{
 if(action.playerId!==state.base.active||!legalWallSites(state).includes(action.vertexId))throw Error('Illegal city wall');
 const next=exchangeCrownsBank(state,action.playerId,{hill:-WALL_COST});
 return {...next,walls:[...state.walls,action.vertexId]};
}
