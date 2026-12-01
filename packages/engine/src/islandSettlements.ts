import type {ArchipelagoBoard} from './archipelago';
import {COSTS,RESOURCES,type Building} from './economy';
import type {MaritimeRouteState} from './maritimeRoutes';

export const OUTER_ISLAND_POINTS=2;
export const MARITIME_SETTLEMENT_LIMIT=5;
export const MARITIME_CITY_LIMIT=4;
export interface IslandSettlementState extends MaritimeRouteState{
 /** Persistent first-settlement achievements, by player; never counted twice. */
 discoveredIslands:Record<number,string[]>;
}
export interface BuildIslandSettlementAction{kind:'buildIslandSettlement';playerId:number;vertexId:string}
export interface UpgradeIslandCityAction{kind:'upgradeIslandCity';playerId:number;vertexId:string}
type IslandBuildingAction=BuildIslandSettlementAction|UpgradeIslandCityAction;

export function islandAtVertex(board:ArchipelagoBoard,vertexId:string):string|undefined{
 const vertex=board.vertices.find(v=>v.id===vertexId);
 if(!vertex)return undefined;
 const ids=new Set(board.tiles.filter(t=>vertex.tiles.includes(t.id)&&t.islandId!==null).map(t=>t.islandId!));
 return ids.size===1?[...ids][0]:undefined;
}
function canBuild(state:IslandSettlementState,kind:'settlement'|'city'):boolean{
 const player=state.players.find(p=>p.id===state.active);
 return state.phase==='action'&&state.offer===null&&!!player&&RESOURCES.every(k=>Number.isSafeInteger(player.resources[k])&&player.resources[k]>=COSTS[kind][k]);
}
export function legalIslandSettlements(board:ArchipelagoBoard,state:IslandSettlementState):string[]{
 if(!canBuild(state,'settlement')||state.settlements.filter(b=>b.playerId===state.active&&b.kind==='settlement').length>=MARITIME_SETTLEMENT_LIMIT)return [];
 const occupied=new Set(state.settlements.map(b=>b.vertexId));
 const blocked=new Set(occupied);
 const roads=new Set(state.roads.filter(r=>r.playerId===state.active).map(r=>r.edgeId));
 const ships=new Set(state.ships.filter(s=>s.playerId===state.active).map(s=>s.edgeId));
 const network=new Set<string>();
 for(const e of board.edges){
  if(occupied.has(e.a))blocked.add(e.b);
  if(occupied.has(e.b))blocked.add(e.a);
  if((e.kind!=='sea'&&roads.has(e.id))||(e.kind!=='land'&&ships.has(e.id))){network.add(e.a);network.add(e.b);}
 }
 return board.vertices.filter(v=>v.kind!=='sea'&&!blocked.has(v.id)&&network.has(v.id)&&islandAtVertex(board,v.id)!==undefined).map(v=>v.id);
}
export function legalIslandCities(board:ArchipelagoBoard,state:IslandSettlementState):string[]{
 if(!canBuild(state,'city')||state.settlements.filter(b=>b.playerId===state.active&&b.kind==='city').length>=MARITIME_CITY_LIMIT)return [];
 return state.settlements.filter(b=>b.playerId===state.active&&b.kind==='settlement'&&islandAtVertex(board,b.vertexId)!==undefined).map(b=>b.vertexId);
}
export function islandDiscoveryPoints(board:ArchipelagoBoard,state:Pick<IslandSettlementState,'discoveredIslands'>,playerId:number):number{
 const outer=new Set(board.islands.filter(i=>i.kind==='outer').map(i=>i.id));
 return new Set((state.discoveredIslands[playerId]??[]).filter(id=>outer.has(id))).size*OUTER_ISLAND_POINTS;
}
export function applyIslandBuilding(board:ArchipelagoBoard,state:IslandSettlementState,action:IslandBuildingAction):IslandSettlementState{
 const kind=action.kind==='buildIslandSettlement'?'settlement':action.kind==='upgradeIslandCity'?'city':undefined;
 if(!kind||action.playerId!==state.active||!(kind==='settlement'?legalIslandSettlements(board,state):legalIslandCities(board,state)).includes(action.vertexId))throw new Error('Illegal maritime building');
 const bank={...state.bank};
 const players=state.players.map(p=>{
  if(p.id!==action.playerId)return p;
  const resources={...p.resources};
  for(const k of RESOURCES){resources[k]-=COSTS[kind][k];bank[k]+=COSTS[kind][k];}
  return {...p,resources};
 });
 const buildings:Building[]=kind==='settlement'?[...state.settlements,{vertexId:action.vertexId,playerId:action.playerId,kind}]:state.settlements.map(b=>b.vertexId===action.vertexId?{...b,kind:'city'}:b);
 let discoveredIslands=state.discoveredIslands;
 const id=islandAtVertex(board,action.vertexId)!;
 if(kind==='settlement'&&board.islands.some(i=>i.id===id&&i.kind==='outer')&&!(discoveredIslands[action.playerId]??[]).includes(id)){
  discoveredIslands={...discoveredIslands,[action.playerId]:[...(discoveredIslands[action.playerId]??[]),id]};
 }
 return {...state,players,bank,settlements:buildings,discoveredIslands};
}
