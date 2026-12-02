import type {Board} from './index';
import {seededRandom} from './index';
import type {ArchipelagoBoard} from './archipelago';
import {createSetup,activePlayer,applySetup,legalSettlements,legalRoads,type PlayerCount,type SetupState} from './setup';
import {startGame,applyBaseAction,legalBuilds,type GameState,type GameAction} from './economy';
import {generateHarbors} from './trade';
import {canPlay,freeRoadSites} from './development';
import {awardHolder} from './victory';
import {applyShipBuild,remainingShips,shipConnectionSites,type Ship,type BuildShipAction} from './ships';
import {applyShipMove,refreshTradeRoute,TRADE_ROUTE_POINTS,type MoveShipAction} from './maritimeRoutes';
import {applyIslandBuilding,islandDiscoveryPoints,type IslandSettlementState,type BuildIslandSettlementAction,type UpgradeIslandCityAction} from './islandSettlements';
import {applyPirateMove,initialPirateTile,pirateBlockedEdges,type PirateState,type MovePirateAction} from './pirate';

export const MARITIME_VICTORY_TARGET=13;
export interface MaritimeSetupState extends SetupState{ships:Ship[]}
export type MaritimeSetupAction={kind:'settlement'|'road'|'ship';playerId:number;id:string};
export type MaritimeMatchState=GameState&IslandSettlementState&PirateState&{scenario:'uncharted-seas-v1'};
export type MaritimeMatchAction=GameAction|BuildShipAction|MoveShipAction|BuildIslandSettlementAction|UpgradeIslandCityAction|MovePirateAction|{kind:'freeShip';playerId:number;edgeId:string};

/** Land-only projection for shared classic production, trade and card mechanics.
 * The original archipelago remains the authority for ships and mixed routes. */
export function maritimeLandBoard(board:ArchipelagoBoard,homeOnly=false):Board{
 const tiles=board.tiles.flatMap(t=>t.terrain==='sea'||(homeOnly&&t.islandId!=='home')?[]:[{id:t.id,q:t.q,r:t.r,terrain:t.terrain,number:t.number,vertices:[...t.vertices],edges:[...t.edges]}]);
 const ids=new Set(tiles.map(t=>t.id));
 const vertices=board.vertices.filter(v=>v.tiles.some(id=>ids.has(id))).map(v=>({id:v.id,x:v.x,y:v.y,tiles:v.tiles.filter(id=>ids.has(id))}));
 const edges=board.edges.filter(e=>e.tiles.some(id=>ids.has(id))).map(e=>({id:e.id,a:e.a,b:e.b,tiles:e.tiles.filter(id=>ids.has(id))}));
 const homeIds=new Set(board.islands.find(i=>i.kind==='home')?.tileIds??[]);
 const homeEdges=edges.filter(e=>e.tiles.some(id=>homeIds.has(id)));
 const harbors=generateHarbors(homeEdges,vertices,board.size==='extended',seededRandom('seas-harbors-v1:'+board.size+':'+board.seed));
 return {seed:board.seed,size:board.size,tiles,vertices,edges,harbors};
}
export function createMaritimeSetup(board:ArchipelagoBoard,count:PlayerCount,firstPlayer=0):MaritimeSetupState{
 return {...createSetup(maritimeLandBoard(board,true),count,firstPlayer),ships:[]};
}
export function maritimeSetupSites(board:ArchipelagoBoard,state:MaritimeSetupState,kind:MaritimeSetupAction['kind']):string[]{
 if(kind==='settlement')return legalSettlements(maritimeLandBoard(board,true),state);
 if(state.phase!=='road'||state.pendingVertex===null)return [];
 const occupied=new Set([...state.roads,...state.ships].map(p=>p.edgeId));
 if(kind==='road')return legalRoads(maritimeLandBoard(board,true),state).filter(id=>!occupied.has(id));
 const pirate=pirateBlockedEdges(board,initialPirateTile(board));
 return board.edges.filter(e=>e.kind!=='land'&&!occupied.has(e.id)&&!pirate.has(e.id)&&(e.a===state.pendingVertex||e.b===state.pendingVertex)).map(e=>e.id);
}
export function applyMaritimeSetup(board:ArchipelagoBoard,state:MaritimeSetupState,action:MaritimeSetupAction):MaritimeSetupState{
 if(activePlayer(state)!==action.playerId||!maritimeSetupSites(board,state,action.kind).includes(action.id))throw new Error('Illegal maritime setup');
 if(action.kind!=='ship')return {...state,...applySetup(maritimeLandBoard(board,true),state,{kind:action.kind,id:action.id,playerId:action.playerId})};
 const step=state.step+1;
 return {...state,step,phase:step===state.order.length?'complete':'settlement',pendingVertex:null,ships:[...state.ships,{edgeId:action.id,playerId:action.playerId}]};
}
export function startMaritimeMatch(board:ArchipelagoBoard,setup:MaritimeSetupState,random:()=>number=Math.random):MaritimeMatchState{
 return evaluateMaritimeVictory(board,{...startGame(maritimeLandBoard(board),setup,random),scenario:'uncharted-seas-v1',ships:setup.ships.map(s=>({...s})),pirateTile:initialPirateTile(board),pirateResume:'action',discoveredIslands:{}});
}
export function maritimeRoadBoard(board:ArchipelagoBoard,state:MaritimeMatchState):Board{
 const land=maritimeLandBoard(board),occupied=new Set(state.ships.map(s=>s.edgeId));
 return {...land,edges:land.edges.filter(e=>!occupied.has(e.id)),harbors:land.harbors.filter(h=>!occupied.has(h.edgeId))};
}
export function maritimeRoadSites(board:ArchipelagoBoard,state:MaritimeMatchState):string[]{
 return legalBuilds(maritimeRoadBoard(board,state),state,'road');
}
export function maritimeFreeRouteSites(board:ArchipelagoBoard,state:MaritimeMatchState,kind:'road'|'ship'):string[]{
 if(state.phase!=='freeRoad'||state.development.freeRoads<=0)return [];
 return kind==='road'?freeRoadSites(maritimeRoadBoard(board,state),state):remainingShips(state,state.active)>0?shipConnectionSites(board,state,state.active):[];
}
export function maritimePlayerScore(board:ArchipelagoBoard,state:MaritimeMatchState,id:number,revealHidden=false):number{
 const buildings=state.settlements.filter(b=>b.playerId===id).reduce((n,b)=>n+(b.kind==='city'?2:1),0);
 const route=state.awards.longestRoad===id?TRADE_ROUTE_POINTS:0;
 const army=state.awards.largestArmy===id?2:0;
 const hidden=revealHidden?(state.development.hands[id]??[]).filter(c=>c.kind==='victory').length:0;
 return buildings+route+army+hidden+islandDiscoveryPoints(board,state,id);
}
export function evaluateMaritimeVictory(board:ArchipelagoBoard,state:MaritimeMatchState):MaritimeMatchState{
 const trade=refreshTradeRoute(board,state,state.awards.longestRoad);
 const next:MaritimeMatchState={...state,awards:{roadLengths:trade.lengths,longestRoad:trade.holder,largestArmy:awardHolder(state.development.knights,3,state.awards.largestArmy)}};
 return (next.phase==='action'||next.phase==='roll')&&maritimePlayerScore(board,next,next.active,true)>=MARITIME_VICTORY_TARGET?{...next,phase:'finished',winner:next.active}:next;
}
function finishFreeRoutes(board:ArchipelagoBoard,state:MaritimeMatchState):MaritimeMatchState{
 if(state.development.freeRoads>0&&(maritimeFreeRouteSites(board,state,'road').length||maritimeFreeRouteSites(board,state,'ship').length))return state;
 return {...state,phase:state.development.resume,development:{...state.development,freeRoads:0}};
}
export function applyMaritimeMatch(board:ArchipelagoBoard,state:MaritimeMatchState,action:MaritimeMatchAction):MaritimeMatchState{
 if(state.phase==='finished')throw new Error('Game is finished');
 let next:MaritimeMatchState;
 if(action.kind==='buildShip')next=applyShipBuild(board,state,action);
 else if(action.kind==='moveShip')next=applyShipMove(board,state,action);
 else if(action.kind==='buildIslandSettlement'||action.kind==='upgradeIslandCity')next={...state,...applyIslandBuilding(board,state,action)};
 else if(action.kind==='movePirate')next=applyPirateMove(board,state,action);
 else if(action.kind==='build'&&action.build!=='road')next={...state,...applyIslandBuilding(board,state,{kind:action.build==='city'?'upgradeIslandCity':'buildIslandSettlement',playerId:action.playerId,vertexId:action.id})};
 else if(action.kind==='freeRoad'||action.kind==='freeShip'){
  const kind=action.kind==='freeRoad'?'road':'ship';
  if(state.active!==action.playerId||state.offer||!maritimeFreeRouteSites(board,state,kind).includes(action.edgeId))throw new Error('Illegal free maritime route');
  const piece={edgeId:action.edgeId,playerId:action.playerId};
  next=finishFreeRoutes(board,{...state,roads:kind==='road'?[...state.roads,piece]:state.roads,ships:kind==='ship'?[...state.ships,{...piece,builtTurn:state.turn}]:state.ships,development:{...state.development,freeRoads:state.development.freeRoads-1}});
 }else if(action.kind==='playCard'&&state.development.hands[action.playerId]?.some(c=>c.id===action.cardId&&c.kind==='roads')){
  const card=state.development.hands[action.playerId].find(c=>c.id===action.cardId)!;
  if(state.active!==action.playerId||!canPlay(state,card))throw new Error('Cannot play route card');
  next={...state,phase:'freeRoad',development:{...state.development,played:true,resume:state.phase as 'roll'|'action',freeRoads:2,hands:{...state.development.hands,[action.playerId]:state.development.hands[action.playerId].filter(c=>c.id!==card.id)}}};
  if(!maritimeFreeRouteSites(board,next,'road').length&&!maritimeFreeRouteSites(board,next,'ship').length)throw new Error('No legal route sites');
 }else{
  const land=action.kind==='build'?maritimeRoadBoard(board,state):maritimeLandBoard(board);
  next={...state,...applyBaseAction(land,state,action)};
 }
 // Seven, completed discards and knight actions all enter the same threat window.
 if(next.phase==='robber')next={...next,pirateResume:next.development.resume};
 return evaluateMaritimeVictory(board,next);
}
