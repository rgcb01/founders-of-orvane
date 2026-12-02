import type {ArchipelagoBoard} from './archipelago';
import type {Difficulty} from './bot';
import {RESOURCES} from './economy';
import {emptyResources} from './setup';
import {legalShipBuilds,type BuildShipAction} from './ships';
import {legalShipMoveTargets,movableShips,type MoveShipAction} from './maritimeRoutes';
import {islandAtVertex,legalIslandSettlements,legalIslandCities,type IslandSettlementState,type BuildIslandSettlementAction,type UpgradeIslandCityAction} from './islandSettlements';
import {legalPirateTiles,pirateBlockedEdges,type PirateState,type MovePirateAction} from './pirate';

export type MaritimeBotState=IslandSettlementState&PirateState;
export type MaritimeBotAction=BuildShipAction|MoveShipAction|BuildIslandSettlementAction|UpgradeIslandCityAction|MovePirateAction;
export interface MaritimeBotView {
 state:MaritimeBotState;
 /** Public hand sizes, never specific rival resources. */
 handSizes:Record<number,number>;
}
export interface MaritimeBotOptions{difficulty:Difficulty;random?:()=>number}

export function maritimeBotView(raw:MaritimeBotState):MaritimeBotView{
 const {active,phase,offer,turn,lastShipMoveTurn,pirateTile,pirateResume,discoveredIslands,players,bank,roads,ships,settlements}=raw;
 return {
  state:{active,phase,offer:offer?structuredClone(offer):null,turn,lastShipMoveTurn,pirateTile,pirateResume,discoveredIslands:structuredClone(discoveredIslands),
   players:players.map(p=>({id:p.id,name:p.name,color:p.color,resources:p.id===active?{...p.resources}:emptyResources()})),
   bank:{...bank},roads:roads.map(p=>({...p})),ships:ships.map(p=>({...p})),settlements:settlements.map(p=>({...p}))},
  handSizes:Object.fromEntries(players.map(p=>[p.id,RESOURCES.reduce((n,k)=>n+p.resources[k],0)]))
 };
}
const pips=(n:number|null)=>n===null?0:6-Math.abs(7-n);
function siteValue(board:ArchipelagoBoard,id:string):number{
 return board.tiles.filter(t=>t.vertices.includes(id)).reduce((n,t)=>n+pips(t.number),0);
}
function discoveryTargets(board:ArchipelagoBoard,s:MaritimeBotState):Set<string>{
 const discovered=new Set(s.discoveredIslands[s.active]??[]);
 const outer=new Set(board.islands.filter(i=>i.kind==='outer'&&!discovered.has(i.id)).map(i=>i.id));
 const occupied=new Set(s.settlements.map(b=>b.vertexId)),blocked=new Set(occupied);
 for(const e of board.edges){if(occupied.has(e.a))blocked.add(e.b);if(occupied.has(e.b))blocked.add(e.a);}
 return new Set(board.vertices.filter(v=>v.kind!=='sea'&&!blocked.has(v.id)&&outer.has(islandAtVertex(board,v.id)??'')).map(v=>v.id));
}
/** Multi-source BFS over vacant ship edges, from eligible undiscovered coastal sites.
 * Existing ships/buildings act as anchors; other pieces and the pirate block new edges. */
export function distanceToDiscovery(board:ArchipelagoBoard,s:MaritimeBotState):number{
 const targets=discoveryTargets(board,s);
 const occupied=new Set([...s.roads,...s.ships].map(p=>p.edgeId));
 const blocked=new Set(s.settlements.filter(p=>p.playerId!==s.active).map(p=>p.vertexId));
 const pirate=pirateBlockedEdges(board,s.pirateTile);
 const graph=new Map<string,string[]>();
 for(const e of board.edges){
  if(e.kind==='land'||occupied.has(e.id)||pirate.has(e.id)||blocked.has(e.a)||blocked.has(e.b))continue;
  graph.set(e.a,[...(graph.get(e.a)??[]),e.b]);graph.set(e.b,[...(graph.get(e.b)??[]),e.a]);
 }
 const anchors=new Set(s.settlements.filter(p=>p.playerId===s.active).map(p=>p.vertexId));
 const mine=new Set(s.ships.filter(p=>p.playerId===s.active).map(p=>p.edgeId));
 for(const e of board.edges)if(e.kind!=='land'&&mine.has(e.id)){anchors.add(e.a);anchors.add(e.b);}
 const queue=[...targets],dist=new Map(queue.map(v=>[v,0]));
 for(let i=0;i<queue.length;i++){
  const v=queue[i],d=dist.get(v)!;
  if(anchors.has(v)&&!blocked.has(v))return d;
  for(const next of graph.get(v)??[])if(!dist.has(next)){dist.set(next,d+1);queue.push(next);}
 }
 return Infinity;
}
function best<T>(items:T[],score:(item:T)=>number):T|undefined{
 let chosen:T|undefined,value=-Infinity;
 for(const item of items){const n=score(item);if(n>value){chosen=item;value=n;}}
 return chosen;
}
function threatValue(s:MaritimeBotState,id:number):number{
 return s.settlements.filter(b=>b.playerId===id).reduce((n,b)=>n+(b.kind==='city'?2:1),0)+2*new Set(s.discoveredIslands[id]??[]).size;
}
function choosePirate(board:ArchipelagoBoard,view:MaritimeBotView,random:()=>number):MovePirateAction|null{
 const s=view.state;
 const candidates=legalPirateTiles(board,s).map(tileId=>{
  const edges=pirateBlockedEdges(board,tileId);
  const ships=s.ships.filter(p=>edges.has(p.edgeId));
  const owners=[...new Set(ships.filter(p=>p.playerId!==s.active&&(view.handSizes[p.playerId]??0)>0).map(p=>p.playerId))];
  const victim=best(owners,id=>threatValue(s,id)+Math.min(view.handSizes[id],8)*.1)??null;
  const score=ships.reduce((n,p)=>n+(p.playerId===s.active?-4:1+threatValue(s,p.playerId)*.2),0)+(victim===null?0:2);
  return {tileId,victim,score};
 });
 const chosen=best(candidates,c=>c.score);
 return chosen?{kind:'movePirate',playerId:s.active,tileId:chosen.tileId,victim:chosen.victim,random:random()}:null;
}
/** Maritime-only policy. Null hands control back to the future match policy
 * for land construction, trade, cards, dice, discards and ending the turn. */
export function chooseMaritimeBotAction(board:ArchipelagoBoard,view:MaritimeBotView,options:MaritimeBotOptions):MaritimeBotAction|null{
 const s=view.state,playerId=s.active,random=options.random??Math.random;
 if(s.phase==='robber')return choosePirate(board,view,random);
 if(s.phase!=='action'||s.offer!==null)return null;
 const settlements=legalIslandSettlements(board,s),cities=legalIslandCities(board,s);
 const outer=new Set(board.islands.filter(i=>i.kind==='outer').map(i=>i.id));
 const unclaimed=(id:string)=>{const island=islandAtVertex(board,id);return island!==undefined&&outer.has(island)&&!(s.discoveredIslands[playerId]??[]).includes(island);};
 const settlement=best(settlements,id=>(unclaimed(id)?100:0)+siteValue(board,id));
 if(settlement!==undefined)return {kind:'buildIslandSettlement',playerId,vertexId:settlement};
 const city=best(cities,id=>siteValue(board,id));
 if(city!==undefined)return {kind:'upgradeIslandCity',playerId,vertexId:city};
 const before=distanceToDiscovery(board,s);
 const buildSites=legalShipBuilds(board,s);
 if(!Number.isFinite(before))return null;
 // A ship or relocation must strictly improve the path to new land.
 // This prevents spending repeatedly on aimless branches.
 const evaluate=(next:MaritimeBotState)=>distanceToDiscovery(board,next);
 const moveCandidates=movableShips(board,s).flatMap(fromEdgeId=>legalShipMoveTargets(board,s,fromEdgeId).map(toEdgeId=>({
  fromEdgeId,toEdgeId,distance:evaluate({...s,ships:s.ships.map(p=>p.edgeId===fromEdgeId?{...p,edgeId:toEdgeId}:p)})
 }))).filter(c=>c.distance<before);
 const move=best(moveCandidates,c=>-c.distance);
 if(move&&options.difficulty!=='easy')return {kind:'moveShip',playerId,fromEdgeId:move.fromEdgeId,toEdgeId:move.toEdgeId};
 const builds=buildSites.map(edgeId=>({edgeId,distance:evaluate({...s,ships:[...s.ships,{edgeId,playerId}]})})).filter(c=>c.distance<before);
 if(!builds.length)return null;
 const hand=s.players.find(p=>p.id===playerId)?.resources;
 if(!hand)return null;
 const selected=options.difficulty==='easy'?builds[Math.min(builds.length-1,Math.floor(random()*builds.length))]:best(builds,c=>-c.distance)!;
 return {kind:'buildShip',playerId,edgeId:selected.edgeId};
}
