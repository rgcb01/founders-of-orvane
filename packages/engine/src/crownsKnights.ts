import type {Board} from './index';
import {applyBaseAction,legalBuilds,type BuildKind,type GameAction} from './economy';
import {evaluateCrownsVictory,type CrownsMatchState,type BoardKnight,type KnightRank} from './crowns';
import {crownsActionWindow,crownsHand,exchangeCrownsBank} from './crownsEconomy';

export const KNIGHTS_PER_RANK=2;
export const KNIGHT_COST=Object.freeze({pasture:1,mountain:1});
export const KNIGHT_ACTIVATION_COST=1;
export const MIGHTY_KNIGHT_POLITICS_LEVEL=3;
export type KnightAction=
 | {kind:'recruitKnight';playerId:number;vertexId:string}
 | {kind:'activateKnight';playerId:number;vertexId:string}
 | {kind:'promoteKnight';playerId:number;vertexId:string}
 | {kind:'moveKnight';playerId:number;fromVertexId:string;toVertexId:string}
 | {kind:'retreatKnight';playerId:number;toVertexId:string};

export function remainingKnights(state:CrownsMatchState,id:number,rank:KnightRank):number{
 const pending=state.pendingKnightRetreat?.knight;
 return Math.max(0,KNIGHTS_PER_RANK-state.knights.filter(k=>k.playerId===id&&k.rank===rank).length-Number(pending?.playerId===id&&pending.rank===rank));
}
export function activeKnightStrength(state:CrownsMatchState,id?:number):number{
 return state.knights.filter(k=>k.active&&(id===undefined||k.playerId===id)).reduce((n,k)=>n+k.rank,0);
}
function canPayKnight(state:CrownsMatchState,id:number):boolean{
 const h=crownsHand(state,id);return h.pasture>=KNIGHT_COST.pasture&&h.mountain>=KNIGHT_COST.mountain;
}
function ownRoadVertices(board:Board,state:CrownsMatchState,id:number):Set<string>{
 const roads=new Set(state.base.roads.filter(r=>r.playerId===id).map(r=>r.edgeId));
 return new Set(board.edges.filter(e=>roads.has(e.id)).flatMap(e=>[e.a,e.b]));
}
export function legalKnightRecruitment(board:Board,state:CrownsMatchState):string[]{
 const id=state.base.active;
 if(!crownsActionWindow(state,id)||!remainingKnights(state,id,1)||!canPayKnight(state,id))return [];
 const occupied=new Set([...state.base.settlements,...state.knights].map(p=>p.vertexId)),network=ownRoadVertices(board,state,id);
 return board.vertices.filter(v=>network.has(v.id)&&!occupied.has(v.id)).map(v=>v.id);
}
export function legalKnightActivations(state:CrownsMatchState):string[]{
 const id=state.base.active;
 if(!crownsActionWindow(state,id)||crownsHand(state,id).field<KNIGHT_ACTIVATION_COST)return [];
 return state.knights.filter(k=>k.playerId===id&&!k.active).map(k=>k.vertexId);
}
export function legalKnightPromotions(state:CrownsMatchState):string[]{
 const id=state.base.active;
 if(!crownsActionWindow(state,id)||!canPayKnight(state,id))return [];
 return state.knights.filter(k=>k.playerId===id&&k.rank<3&&k.promotedTurn!==state.base.turn&&(k.rank!==2||state.seats[id].improvements.politics>=MIGHTY_KNIGHT_POLITICS_LEVEL)&&remainingKnights(state,id,(k.rank+1) as KnightRank)>0).map(k=>k.vertexId);
}
/** Reachability is confined to owned roads. Enemy buildings and knights end
 * traversal; only a weaker hostile knight is a legal occupied destination.
 * Retreat starts at the displaced vertex, even though the victor now holds it. */
function reachable(board:Board,state:CrownsMatchState,knight:BoardKnight,from:string,retreat:boolean):string[]{
 const id=knight.playerId,owned=new Set(state.base.roads.filter(r=>r.playerId===id).map(r=>r.edgeId));
 const graph=new Map<string,string[]>();
 for(const e of board.edges)if(owned.has(e.id)){
  graph.set(e.a,[...(graph.get(e.a)??[]),e.b]);graph.set(e.b,[...(graph.get(e.b)??[]),e.a]);
 }
 const buildings=new Map(state.base.settlements.map(b=>[b.vertexId,b]));
 const knights=new Map(state.knights.map(k=>[k.vertexId,k]));
 const seen=new Set([from]),queue=[from],targets:string[]=[];
 for(let i=0;i<queue.length;i++)for(const v of graph.get(queue[i])??[]){
  if(seen.has(v))continue;seen.add(v);
  const b=buildings.get(v),k=knights.get(v);
  if(b&&b.playerId!==id)continue;
  if(k&&k.playerId!==id){if(!retreat&&k.rank<knight.rank)targets.push(v);continue;}
  if(!b&&!k)targets.push(v);
  queue.push(v);
 }
 return targets;
}
export function legalKnightMoves(board:Board,state:CrownsMatchState,fromVertexId:string):string[]{
 const id=state.base.active;
 if(!crownsActionWindow(state,id))return [];
 const k=state.knights.find(k=>k.vertexId===fromVertexId&&k.playerId===id);
 if(!k||!k.active||k.activatedTurn===null||k.activatedTurn>=state.base.turn)return [];
 return reachable(board,state,k,fromVertexId,false);
}
export function legalKnightRetreats(board:Board,state:CrownsMatchState):string[]{
 const pending=state.pendingKnightRetreat;
 return pending?reachable(board,state,pending.knight,pending.fromVertexId,true):[];
}
export function applyKnightAction(board:Board,state:CrownsMatchState,action:KnightAction):CrownsMatchState{
 if(action.kind==='retreatKnight'){
  const pending=state.pendingKnightRetreat;
  if(!pending||pending.knight.playerId!==action.playerId||!legalKnightRetreats(board,state).includes(action.toVertexId))throw Error('Illegal knight retreat');
  return evaluateCrownsVictory(board,{...state,pendingKnightRetreat:null,knights:[...state.knights,{...pending.knight,vertexId:action.toVertexId}]});
 }
 if(!crownsActionWindow(state,action.playerId))throw Error('Knight action outside action window');
 const id=action.playerId;
 let next:CrownsMatchState;
 if(action.kind==='recruitKnight'){
  if(!legalKnightRecruitment(board,state).includes(action.vertexId))throw Error('Illegal knight recruitment');
  next=exchangeCrownsBank(state,id,{pasture:-KNIGHT_COST.pasture,mountain:-KNIGHT_COST.mountain});
  next={...next,knights:[...next.knights,{vertexId:action.vertexId,playerId:id,rank:1,active:false,activatedTurn:null}]};
 }else if(action.kind==='activateKnight'){
  if(!legalKnightActivations(state).includes(action.vertexId))throw Error('Illegal knight activation');
  next=exchangeCrownsBank(state,id,{field:-KNIGHT_ACTIVATION_COST});
  next={...next,knights:next.knights.map(k=>k.vertexId===action.vertexId?{...k,active:true,activatedTurn:state.base.turn}:k)};
 }else if(action.kind==='promoteKnight'){
  if(!legalKnightPromotions(state).includes(action.vertexId))throw Error('Illegal knight promotion');
  next=exchangeCrownsBank(state,id,{pasture:-KNIGHT_COST.pasture,mountain:-KNIGHT_COST.mountain});
  next={...next,knights:next.knights.map(k=>k.vertexId===action.vertexId?{...k,rank:(k.rank+1) as KnightRank,promotedTurn:state.base.turn}:k)};
 }else{
  if(!legalKnightMoves(board,state,action.fromVertexId).includes(action.toVertexId))throw Error('Illegal knight movement');
  const defender=state.knights.find(k=>k.vertexId===action.toVertexId);
  next={...state,knights:state.knights.filter(k=>k!==defender).map(k=>k.vertexId===action.fromVertexId?{...k,vertexId:action.toVertexId,active:false,activatedTurn:null}:k),
   pendingKnightRetreat:defender?{knight:{...defender},fromVertexId:action.toVertexId}:null};
  // A displaced piece with no legal retreat is returned to its reserve.
  if(next.pendingKnightRetreat&&!legalKnightRetreats(board,next).length)next={...next,pendingKnightRetreat:null};
 }
 return evaluateCrownsVictory(board,next);
}
/** Overlay knight occupancy on existing build legality without pretending a
 * knight is a real city/settlement when paying or enforcing piece limits. */
export function crownsLegalBuilds(board:Board,state:CrownsMatchState,kind:BuildKind):string[]{
 const id=state.base.active;if(!crownsActionWindow(state,id))return [];
 if(kind==='road'){
  const blockers=state.knights.filter(k=>k.playerId!==id).map(k=>({vertexId:k.vertexId,playerId:k.playerId,kind:'settlement' as const}));
  return legalBuilds(board,{...state.base,settlements:[...state.base.settlements,...blockers]},kind);
 }
 const sites=legalBuilds(board,state.base,kind);
 return kind==='settlement'?sites.filter(v=>!state.knights.some(k=>k.vertexId===v)):sites;
}
export function applyCrownsConstruction(board:Board,state:CrownsMatchState,action:Extract<GameAction,{kind:'build'}>):CrownsMatchState{
 if(action.playerId!==state.base.active||!crownsLegalBuilds(board,state,action.build).includes(action.id))throw Error('Illegal crowns construction');
 return evaluateCrownsVictory(board,{...state,base:applyBaseAction(board,state.base,action)});
}
