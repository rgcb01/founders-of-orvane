import type {ArchipelagoBoard} from './archipelago';
import {pirateBlockedEdges} from './pirate';
import type {Player,Resources,Road} from './setup';
import {RESOURCES,type Building,type GameState} from './economy';

export const SHIP_LIMIT=15;
export const SHIP_COST:Readonly<Resources>=Object.freeze({forest:1,pasture:1,field:0,hill:0,mountain:0});
export interface Ship {edgeId:string;playerId:number;builtTurn?:number}
export interface MaritimeConstructionState {
 players:Player[];
 bank:Resources;
 active:number;
 phase:GameState['phase'];
 offer:GameState['offer'];
 roads:Road[];
 settlements:Building[];
 ships:Ship[];
 turn?:number;
 pirateTile?:string;
}
export interface BuildShipAction {kind:'buildShip';playerId:number;edgeId:string}
export function remainingShips(state:Pick<MaritimeConstructionState,'ships'>,playerId:number):number{
 return Math.max(0,SHIP_LIMIT-state.ships.filter(s=>s.playerId===playerId).length);
}

/** A ship extends an owned building or ship chain, not a bare road.
 * Opponent buildings interrupt connectivity at their vertex.
 * Coast edges are shared with roads, and each edge holds one piece. */
export function legalShipBuilds(board:ArchipelagoBoard,state:MaritimeConstructionState):string[]{
 if(state.phase!=='action'||state.offer!==null)return [];
 const player=state.players.find(p=>p.id===state.active);
 if(!player||!remainingShips(state,player.id)||!RESOURCES.every(k=>Number.isSafeInteger(player.resources[k])&&player.resources[k]>=SHIP_COST[k]))return [];
 return shipConnectionSites(board,state,player.id);
}

/** Geometry only; used by paid construction and free relocation. */
export function shipConnectionSites(board:ArchipelagoBoard,state:MaritimeConstructionState,playerId:number):string[]{
 const pirateEdges=pirateBlockedEdges(board,state.pirateTile);
 const occupied=new Set([...state.roads,...state.ships].map(p=>p.edgeId));
 const ownBuildings=new Set(state.settlements.filter(s=>s.playerId===playerId).map(s=>s.vertexId));
 const blocked=new Set(state.settlements.filter(s=>s.playerId!==playerId).map(s=>s.vertexId));
 const ownedShipEdges=new Set(state.ships.filter(s=>s.playerId===playerId).map(s=>s.edgeId));
 const network=new Set(board.edges.filter(e=>e.kind!=='land'&&ownedShipEdges.has(e.id)).flatMap(e=>[e.a,e.b]));
 return board.edges.filter(e=>e.kind!=='land'&&!pirateEdges.has(e.id)&&!occupied.has(e.id)&&[e.a,e.b].some(v=>!blocked.has(v)&&(ownBuildings.has(v)||network.has(v)))).map(e=>e.id);
}
export function applyShipBuild<T extends MaritimeConstructionState>(board:ArchipelagoBoard,state:T,action:BuildShipAction):T{
 if(action.kind!=='buildShip'||action.playerId!==state.active||!legalShipBuilds(board,state).includes(action.edgeId))throw new Error('Illegal ship construction');
 const bank={...state.bank};
 const players=state.players.map(p=>{
  if(p.id!==action.playerId)return p;
  const resources={...p.resources};
  for(const k of RESOURCES){resources[k]-=SHIP_COST[k];bank[k]+=SHIP_COST[k];}
  return {...p,resources};
 });
 return {...state,players,bank,ships:[...state.ships,{edgeId:action.edgeId,playerId:action.playerId,...(state.turn===undefined?{}:{builtTurn:state.turn})}]};
}
