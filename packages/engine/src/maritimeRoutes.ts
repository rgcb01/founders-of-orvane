import type {ArchipelagoBoard,MaritimeEdge} from './archipelago';
import {shipConnectionSites,type MaritimeConstructionState} from './ships';
import {awardHolder} from './victory';
import {pirateBlockedEdges} from './pirate';

type RouteKind='road'|'ship';
interface RouteEdge {edge:MaritimeEdge;kind:RouteKind}
type RouteState=Pick<MaritimeConstructionState,'roads'|'ships'|'settlements'>;
export const TRADE_ROUTE_MINIMUM=5;
export const TRADE_ROUTE_POINTS=2;

/** Longest trail: no edge reuse. Road/ship transitions require an owned
 * settlement or city; rival buildings terminate traversal. */
export function longestTradeRoute(board:Pick<ArchipelagoBoard,'edges'>,state:RouteState,playerId:number):number{
 const roads=new Set(state.roads.filter(r=>r.playerId===playerId).map(r=>r.edgeId));
 const ships=new Set(state.ships.filter(s=>s.playerId===playerId).map(s=>s.edgeId));
 const own=new Set(state.settlements.filter(s=>s.playerId===playerId).map(s=>s.vertexId));
 const blocked=new Set(state.settlements.filter(s=>s.playerId!==playerId).map(s=>s.vertexId));
 const graph=new Map<string,RouteEdge[]>();
 for(const edge of board.edges){
  const road=roads.has(edge.id)&&edge.kind!=='sea',ship=ships.has(edge.id)&&edge.kind!=='land';
  if(road===ship)continue;
  const route:RouteEdge={edge,kind:road?'road':'ship'};
  for(const v of [edge.a,edge.b])graph.set(v,[...(graph.get(v)??[]),route]);
 }
 let best=0;
 const used=new Set<string>();
 function visit(v:string,previous:RouteKind|null){
  best=Math.max(best,used.size);
  if(previous!==null&&blocked.has(v))return;
  for(const {edge,kind} of graph.get(v)??[]){
   if(used.has(edge.id)||(previous!==null&&previous!==kind&&!own.has(v)))continue;
   used.add(edge.id);visit(edge.a===v?edge.b:edge.a,kind);used.delete(edge.id);
  }
 }
 for(const v of graph.keys())visit(v,null);
 return best;
}
export function refreshTradeRoute(board:Pick<ArchipelagoBoard,'edges'>,state:MaritimeConstructionState,previous:number|null){
 const lengths=Object.fromEntries(state.players.map(p=>[p.id,longestTradeRoute(board,state,p.id)]));
 return {lengths,holder:awardHolder(lengths,TRADE_ROUTE_MINIMUM,previous)};
}

export interface MaritimeRouteState extends MaritimeConstructionState {
 turn:number;
 lastShipMoveTurn?:number;
}
export interface MoveShipAction {kind:'moveShip';playerId:number;fromEdgeId:string;toEdgeId:string}
function moveWindow(state:MaritimeRouteState):boolean{
 return state.phase==='action'&&state.offer===null&&Number.isSafeInteger(state.turn)&&state.turn>0&&state.lastShipMoveTurn!==state.turn&&state.players.some(p=>p.id===state.active);
}

/** Only a preexisting ship on an open end of an anchored shipping chain
 * can be moved. A free end has no building or other owned ship. */
function isOpenShip(board:ArchipelagoBoard,state:MaritimeRouteState,id:string):boolean{
 const ship=state.ships.find(s=>s.edgeId===id&&s.playerId===state.active);
 const edge=board.edges.find(e=>e.id===id&&e.kind!=='land');
 if(!ship||!edge||(ship.builtTurn!==undefined&&ship.builtTurn>=state.turn))return false;
 const ownBuildings=new Set(state.settlements.filter(s=>s.playerId===state.active).map(s=>s.vertexId));
 const blocked=new Set(state.settlements.filter(s=>s.playerId!==state.active).map(s=>s.vertexId));
 const occupied=new Set([...ownBuildings,...blocked]);
 const other=new Set(state.ships.filter(s=>s.playerId===state.active&&s.edgeId!==id).map(s=>s.edgeId));
 const graph=new Map<string,MaritimeEdge[]>();
 for(const e of board.edges.filter(e=>e.kind!=='land'&&other.has(e.id)))for(const v of [e.a,e.b])graph.set(v,[...(graph.get(v)??[]),e]);
 const anchored=(start:string)=>{
  const queue=[start],seen=new Set(queue);
  for(let i=0;i<queue.length;i++){
   const v=queue[i];if(blocked.has(v))continue;if(ownBuildings.has(v))return true;
   for(const e of graph.get(v)??[]){const next=e.a===v?e.b:e.a;if(!seen.has(next)){seen.add(next);queue.push(next);}}
  }
  return false;
 };
 return [[edge.a,edge.b],[edge.b,edge.a]].some(([tip,base])=>!occupied.has(tip)&&!(graph.get(tip)?.length)&&anchored(base));
}
export function legalShipMoveTargets(board:ArchipelagoBoard,state:MaritimeRouteState,fromEdgeId:string):string[]{
 if(!moveWindow(state)||pirateBlockedEdges(board,state.pirateTile).has(fromEdgeId)||!isOpenShip(board,state,fromEdgeId))return [];
 const without={...state,ships:state.ships.filter(s=>s.edgeId!==fromEdgeId)};
 return shipConnectionSites(board,without,state.active).filter(id=>id!==fromEdgeId);
}
export function movableShips(board:ArchipelagoBoard,state:MaritimeRouteState):string[]{
 return state.ships.filter(s=>s.playerId===state.active&&legalShipMoveTargets(board,state,s.edgeId).length>0).map(s=>s.edgeId);
}
export function applyShipMove<T extends MaritimeRouteState>(board:ArchipelagoBoard,state:T,action:MoveShipAction):T{
 if(action.kind!=='moveShip'||action.playerId!==state.active||!legalShipMoveTargets(board,state,action.fromEdgeId).includes(action.toEdgeId))throw new Error('Illegal ship relocation');
 return {...state,lastShipMoveTurn:state.turn,ships:state.ships.map(s=>s.edgeId===action.fromEdgeId?{...s,edgeId:action.toEdgeId}:s)};
}
