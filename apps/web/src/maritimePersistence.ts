import {generateArchipelago,createMaritimeSetup,applyMaritimeSetup,islandAtVertex,refreshTradeRoute,awardHolder,maritimePlayerScore,MARITIME_VICTORY_TARGET,SHIP_LIMIT,RESOURCES,type ArchipelagoBoard,type BoardSize,type MaritimeSetupState,type MaritimeMatchState} from '@orvane/engine';
import {isPreferences,type Preferences,type Store} from './persistence';

export const MARITIME_SAVE_KEY='orvane.maritime.library.v1';
export const MARITIME_SCENARIO_ID='uncharted-seas-v1' as const;
export interface MaritimeSavedMatch {
 schema:1;scenario:typeof MARITIME_SCENARIO_ID;mapRevision:1;id:string;createdAt:number;updatedAt:number;
 seed:string;size:BoardSize;preferences:Preferences;setup:MaritimeSetupState;game:MaritimeMatchState|null;
 activity:string[];attempts:{turn:number;count:number};
}
export interface MaritimeLibrary{schema:1;matches:MaritimeSavedMatch[]}
const obj=(x:unknown):x is Record<string,any>=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const int=(x:unknown,min=0,max=Number.MAX_SAFE_INTEGER):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=min&&x<=max;
const one=(x:unknown,values:readonly unknown[])=>values.includes(x);
const res=(x:unknown,capacity:number)=>obj(x)&&Object.keys(x).length===RESOURCES.length&&RESOURCES.every(k=>int(x[k],0,capacity));
const sameResources=(a:Record<string,number>,b:Record<string,number>)=>RESOURCES.every(k=>a[k]===b[k]);
const cache=new Map<string,ArchipelagoBoard>();
function mapFor(seed:string,size:BoardSize):ArchipelagoBoard{
 const key=size+':'+seed,old=cache.get(key);if(old)return old;
 const board=generateArchipelago(seed,size);if(cache.size>=16)cache.delete(cache.keys().next().value!);
 cache.set(key,board);return board;
}
export function validateMaritimeSave(value:unknown):value is MaritimeSavedMatch{
 try{return validate(value);}catch{return false;}
}
function validate(v:unknown):boolean{
 if(!obj(v)||v.schema!==1||v.scenario!==MARITIME_SCENARIO_ID||v.mapRevision!==1||typeof v.id!=='string'||!v.id||!int(v.createdAt)||!int(v.updatedAt,v.createdAt)||typeof v.seed!=='string'||!v.seed||v.seed.length>80||!isPreferences(v.preferences)||v.size!==(v.preferences.count<=4?'standard':'extended')||!Array.isArray(v.activity)||!v.activity.every((x:unknown)=>typeof x==='string')||!obj(v.attempts)||!int(v.attempts.turn)||!int(v.attempts.count))return false;
 const count=v.preferences.count,capacity=v.size==='standard'?19:24,board=mapFor(v.seed,v.size);
 const ids=Array.from({length:count},(_,i)=>i),seat=(x:unknown)=>one(x,ids);
 const edges=new Map(board.edges.map(e=>[e.id,e])),vertices=new Map(board.vertices.map(x=>[x.id,x]));
 const players=(p:unknown)=>Array.isArray(p)&&p.length===count&&p.every((x,i)=>obj(x)&&x.id===i&&typeof x.name==='string'&&typeof x.color==='string'&&res(x.resources,capacity));
 const pieces=(s:Record<string,any>,game:boolean)=>{
  if(!Array.isArray(s.settlements)||!Array.isArray(s.roads)||!Array.isArray(s.ships))return false;
  if(!s.settlements.every((b:unknown)=>obj(b)&&seat(b.playerId)&&vertices.has(b.vertexId)&&vertices.get(b.vertexId)!.kind!=='sea'&&(game?one(b.kind,['settlement','city']):islandAtVertex(board,b.vertexId)==='home')))return false;
  if(!s.roads.every((b:unknown)=>obj(b)&&seat(b.playerId)&&edges.has(b.edgeId)&&edges.get(b.edgeId)!.kind!=='sea'))return false;
  if(!s.ships.every((b:unknown)=>obj(b)&&seat(b.playerId)&&edges.has(b.edgeId)&&edges.get(b.edgeId)!.kind!=='land'&&(b.builtTurn===undefined||game&&int(b.builtTurn,1,s.turn))))return false;
  const buildings=new Set(s.settlements.map((b:any)=>b.vertexId));
  const routes=[...s.roads,...s.ships];
  return buildings.size===s.settlements.length&&new Set(routes.map(b=>b.edgeId)).size===routes.length&&
   !board.edges.some(e=>buildings.has(e.a)&&buildings.has(e.b))&&
   ids.every(id=>s.roads.filter((b:any)=>b.playerId===id).length<=15&&s.ships.filter((b:any)=>b.playerId===id).length<=SHIP_LIMIT&&s.settlements.filter((b:any)=>b.playerId===id&&b.kind!=='city').length<=5&&s.settlements.filter((b:any)=>b.playerId===id&&b.kind==='city').length<=4);
 };
 const s=v.setup;
 if(!obj(s)||!players(s.players)||!pieces(s,false)||!Array.isArray(s.order)||s.order.length!==2*count||!seat(s.order[0])||!int(s.step,0,2*count)||!one(s.phase,['settlement','road','complete'])||(s.phase==='complete')!==(s.step===2*count)||s.roads.length+s.ships.length!==s.step||s.settlements.length!==s.step+(s.phase==='road'?1:0))return false;
 // Replay setup to validate snake order, free route adjacency and starting grants.
 let replay=createMaritimeSetup(board,count,s.order[0]);
 if(!replay.order.every((id,i)=>id===s.order[i]))return false;
 const routePool=[...s.roads.map((p:any)=>({...p,kind:'road' as const})),...s.ships.map((p:any)=>({...p,kind:'ship' as const}))];
 for(let i=0;i<s.settlements.length;i++){
  const b=s.settlements[i];
  replay=applyMaritimeSetup(board,replay,{kind:'settlement',playerId:b.playerId,id:b.vertexId});
  if(i>=s.step)break;
  const index=routePool.findIndex(p=>p.playerId===b.playerId&&[edges.get(p.edgeId)!.a,edges.get(p.edgeId)!.b].includes(b.vertexId));
  if(index<0)return false;
  const p=routePool.splice(index,1)[0];replay=applyMaritimeSetup(board,replay,{kind:p.kind,playerId:p.playerId,id:p.edgeId});
 }
 if(routePool.length||replay.step!==s.step||replay.phase!==s.phase||replay.pendingVertex!==s.pendingVertex||!replay.players.every((p,i)=>sameResources(p.resources,s.players[i].resources)))return false;
 if(v.game===null)return true;
 const g=v.game;
 if(s.phase!=='complete'||!obj(g)||g.scenario!==MARITIME_SCENARIO_ID||!players(g.players)||!int(g.turn,1)||!int(g.round,1,g.turn)||!pieces(g,true)||!res(g.bank,capacity)||!seat(g.active)||!seat(g.primary)||typeof g.paired!=='boolean'||(g.paired?(count<5||g.active!==(g.primary+3)%count):g.active!==g.primary)||!one(g.phase,['roll','action','discard','robber','freeRoad','finished'])||!(g.dice===null||Array.isArray(g.dice)&&g.dice.length===2&&g.dice.every((n:unknown)=>int(n,1,6)))||!Array.isArray(g.lastProduction)||g.lastProduction.length!==count||!g.lastProduction.every((x:unknown)=>res(x,capacity))||!Array.isArray(g.shortages)||!g.shortages.every((x:unknown)=>one(x,RESOURCES))||!(g.winner===null||seat(g.winner))||(g.phase==='finished')!==(g.winner!==null))return false;
 if(!RESOURCES.every(k=>g.bank[k]+g.players.reduce((n:number,p:any)=>n+p.resources[k],0)===capacity))return false;
 // Starting roads and buildings cannot disappear; starting ships may relocate.
 if(!s.roads.every((p:any)=>g.roads.some((q:any)=>q.edgeId===p.edgeId&&q.playerId===p.playerId))||!s.settlements.every((p:any)=>g.settlements.some((q:any)=>q.vertexId===p.vertexId&&q.playerId===p.playerId))||!ids.every(id=>g.ships.filter((p:any)=>p.playerId===id).length>=s.ships.filter((p:any)=>p.playerId===id).length))return false;
 if(g.offer!==null&&(!obj(g.offer)||!seat(g.offer.from)||!seat(g.offer.to)||g.offer.from===g.offer.to||!(g.offer.from===g.active||g.offer.to===g.active)||g.paired||!res(g.offer.give,capacity)||!res(g.offer.want,capacity)||!RESOURCES.some(k=>g.offer.give[k]>0)||!RESOURCES.some(k=>g.offer.want[k]>0)||!RESOURCES.every(k=>!(g.offer.give[k]&&g.offer.want[k])&&g.players[g.offer.from].resources[k]>=g.offer.give[k])||g.phase!=='action'))return false;
 const d=g.development,a=g.awards,kinds=['knight','roads','plenty','monopoly','victory'];
 if(!obj(d)||!Array.isArray(d.deck)||!d.deck.every((k:unknown)=>one(k,kinds))||!obj(d.hands)||!obj(d.knights)||!obj(d.discards)||typeof d.played!=='boolean'||!board.tiles.some(t=>t.id===d.robber&&t.terrain!=='sea')||!one(d.resume,['roll','action'])||!int(d.freeRoads,0,2)||(g.phase==='freeRoad')!==(d.freeRoads>0))return false;
 if(!ids.every(id=>Array.isArray(d.hands[id])&&d.hands[id].every((card:unknown)=>obj(card)&&int(card.id)&&one(card.kind,kinds)&&int(card.boughtTurn,0,g.turn))&&int(d.knights[id],0,20))||!Object.entries(d.discards).every(([id,n])=>seat(Number(id))&&int(n,1,60))||(g.phase==='discard')!==(Object.keys(d.discards).length>0))return false;
 const cardIds=ids.flatMap(id=>d.hands[id].map((c:any)=>c.id));
 if(new Set(cardIds).size!==cardIds.length)return false;
 if(!board.tiles.some(t=>t.id===g.pirateTile&&t.terrain==='sea')||!one(g.pirateResume,['roll','action'])||(g.phase==='robber'&&g.pirateResume!==d.resume)||!(g.lastShipMoveTurn===undefined||int(g.lastShipMoveTurn,1,g.turn))||!obj(g.discoveredIslands))return false;
 const outer=new Set(board.islands.filter(i=>i.kind==='outer').map(i=>i.id));
 if(!Object.entries(g.discoveredIslands).every(([id,found])=>seat(Number(id))&&Array.isArray(found)&&new Set(found).size===found.length&&found.every(x=>outer.has(x))))return false;
 for(const id of ids){
  const actual=new Set(g.settlements.filter((b:any)=>b.playerId===id).map((b:any)=>islandAtVertex(board,b.vertexId)).filter((x:string|undefined)=>x!==undefined&&outer.has(x)));
  const recorded=g.discoveredIslands[id]??[];
  if(actual.size!==recorded.length||!recorded.every((x:string)=>actual.has(x)))return false;
 }
 if(!obj(a)||!(a.longestRoad===null||seat(a.longestRoad))||!(a.largestArmy===null||seat(a.largestArmy))||!obj(a.roadLengths)||!ids.every(id=>int(a.roadLengths[id],0,30)))return false;
 const state=g as MaritimeMatchState,trade=refreshTradeRoute(board,state,a.longestRoad);
 if(trade.holder!==a.longestRoad||!ids.every(id=>trade.lengths[id]===a.roadLengths[id])||awardHolder(d.knights,3,a.largestArmy)!==a.largestArmy)return false;
 return g.winner===null||g.winner===g.active&&maritimePlayerScore(board,state,g.winner,true)>=MARITIME_VICTORY_TARGET;
}
export function validateMaritimeLibrary(v:unknown):v is MaritimeLibrary{
 return obj(v)&&v.schema===1&&Array.isArray(v.matches)&&v.matches.every(validateMaritimeSave)&&new Set(v.matches.map((m:MaritimeSavedMatch)=>m.id)).size===v.matches.length;
}
export function readMaritimeLibrary(store:Store):MaritimeLibrary{
 const raw=store.getItem(MARITIME_SAVE_KEY);
 if(raw===null)return {schema:1,matches:[]};
 let v:unknown;try{v=JSON.parse(raw);}catch{throw new Error('Maritime saves are damaged. Nothing was overwritten.');}
 if(!validateMaritimeLibrary(v))throw new Error('Maritime saves are incompatible or damaged. Nothing was overwritten.');
 return v;
}
export function saveMaritimeMatch(store:Store,match:MaritimeSavedMatch):MaritimeLibrary{
 if(!validateMaritimeSave(match))throw new Error('Invalid maritime match');
 const library=readMaritimeLibrary(store),previous=library.matches.find(m=>m.id===match.id);
 if(previous&&(previous.seed!==match.seed||previous.size!==match.size||previous.createdAt!==match.createdAt||previous.preferences.count!==match.preferences.count||previous.updatedAt>match.updatedAt))throw new Error('Maritime match identity mismatch');
 const next:MaritimeLibrary={schema:1,matches:[match,...library.matches.filter(m=>m.id!==match.id)].sort((a,b)=>b.updatedAt-a.updatedAt)};
 store.setItem(MARITIME_SAVE_KEY,JSON.stringify(next));return next;
}
export function removeMaritimeMatch(store:Store,id:string):MaritimeLibrary{
 const library=readMaritimeLibrary(store),next={...library,matches:library.matches.filter(m=>m.id!==id)};
 store.setItem(MARITIME_SAVE_KEY,JSON.stringify(next));return next;
}
export function latestMaritimeMatch(library:MaritimeLibrary){return library.matches.find(m=>m.game?.phase!=='finished');}
