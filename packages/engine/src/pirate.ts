import type {ArchipelagoBoard} from './archipelago';
import type {MaritimeConstructionState} from './ships';
import {RESOURCES} from './economy';

export interface PirateState extends MaritimeConstructionState {
 pirateTile:string;
 /** Set by the future maritime turn/card reducer when a threat must move. */
 pirateResume:'roll'|'action';
}
export interface MovePirateAction {
 kind:'movePirate';playerId:number;tileId:string;victim:number|null;random:number;
}
export function initialPirateTile(board:ArchipelagoBoard):string{
 // Start away from land when possible; ordering is deterministic for a map.
 const sea=board.tiles.filter(t=>t.terrain==='sea');
 const open=sea.find(t=>t.edges.every(id=>board.edges.find(e=>e.id===id)?.kind==='sea'));
 const tile=open??sea[0];
 if(!tile)throw new Error('Maritime map has no sea');
 return tile.id;
}
export function pirateBlockedEdges(board:ArchipelagoBoard,tileId:string|undefined):Set<string>{
 const tile=board.tiles.find(t=>t.id===tileId&&t.terrain==='sea');
 return new Set(tile?.edges??[]);
}
export function legalPirateTiles(board:ArchipelagoBoard,state:PirateState):string[]{
 if(state.phase!=='robber'||state.offer!==null||!state.players.some(p=>p.id===state.active))return [];
 return board.tiles.filter(t=>t.terrain==='sea'&&t.id!==state.pirateTile).map(t=>t.id);
}
export function pirateVictims(board:ArchipelagoBoard,state:PirateState,tileId:string):number[]{
 if(!legalPirateTiles(board,state).includes(tileId))return [];
 const edges=pirateBlockedEdges(board,tileId);
 const owners=new Set(state.ships.filter(s=>edges.has(s.edgeId)).map(s=>s.playerId));
 return state.players.filter(p=>p.id!==state.active&&owners.has(p.id)&&RESOURCES.some(k=>p.resources[k]>0)).map(p=>p.id);
}
export function applyPirateMove<T extends PirateState>(board:ArchipelagoBoard,state:T,action:MovePirateAction):T{
 if(action.kind!=='movePirate'||action.playerId!==state.active||!legalPirateTiles(board,state).includes(action.tileId)||!Number.isFinite(action.random)||action.random<0||action.random>=1)throw new Error('Illegal pirate move');
 const victims=pirateVictims(board,state,action.tileId);
 if(victims.length===0?action.victim!==null:action.victim===null||!victims.includes(action.victim))throw new Error('Illegal pirate victim');
 let players=state.players;
 if(action.victim!==null){
  const victim=players.find(p=>p.id===action.victim)!;
  const bag=RESOURCES.flatMap(k=>Array<typeof k>(victim.resources[k]).fill(k));
  const resource=bag[Math.floor(action.random*bag.length)];
  players=players.map(p=>p.id===victim.id?{...p,resources:{...p.resources,[resource]:p.resources[resource]-1}}:p.id===state.active?{...p,resources:{...p.resources,[resource]:p.resources[resource]+1}}:p);
 }
 return {...state,players,pirateTile:action.tileId,phase:state.pirateResume};
}
