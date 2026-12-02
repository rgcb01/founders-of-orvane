import type {ArchipelagoBoard} from './archipelago';
import {chooseBotAction,decisionPlayer,BOT_POLICY,type BotOptions} from './bot';
import {COSTS,RESOURCES,type GameAction} from './economy';
import {activePlayer,type Resources} from './setup';
import {canPlay,CARD_COST} from './development';
import {tradeRate} from './trade';
import {SHIP_COST,legalShipBuilds} from './ships';
import {legalIslandSettlements,legalIslandCities,islandAtVertex} from './islandSettlements';
import {chooseMaritimeBotAction,distanceToDiscovery,maritimeBotView} from './maritimeBot';
import {maritimeSetupSites,maritimeLandBoard,maritimeRoadBoard,maritimeRoadSites,maritimeFreeRouteSites,maritimePlayerScore,type MaritimeSetupState,type MaritimeSetupAction,type MaritimeMatchState,type MaritimeMatchAction} from './maritimeMatch';

const pips=(n:number|null)=>n===null?0:6-Math.abs(7-n);
function best<T>(items:T[],score:(item:T)=>number):T|undefined{
 let winner:T|undefined,high=-Infinity;for(const item of items){const n=score(item);if(n>high){winner=item;high=n;}}return winner;
}
function siteValue(board:ArchipelagoBoard,vertex:string,owned:string[]):number{
 const tiles=board.tiles.filter(t=>t.vertices.includes(vertex)&&t.terrain!=='sea'&&t.terrain!=='desert');
 const types=new Set(board.tiles.filter(t=>owned.some(v=>t.vertices.includes(v))).map(t=>t.terrain));
 return tiles.reduce((n,t)=>n+pips(t.number)+(types.has(t.terrain)?0:1.5),0);
}
export function chooseMaritimeSetupAction(board:ArchipelagoBoard,s:MaritimeSetupState,options:BotOptions):MaritimeSetupAction|null{
 const playerId=activePlayer(s);if(playerId===null)return null;
 const random=options.random??Math.random,policy=BOT_POLICY[options.difficulty];
 const own=s.settlements.filter(b=>b.playerId===playerId).map(b=>b.vertexId);
 if(s.phase==='settlement'){
  const sites=maritimeSetupSites(board,s,'settlement');
  const id=best(sites,v=>siteValue(board,v,own)+(board.vertices.find(x=>x.id===v)?.kind==='coast'?2:0)+random()*policy.setupNoise);
  return id===undefined?null:{kind:'settlement',playerId,id};
 }
 const ships=maritimeSetupSites(board,s,'ship'),roads=maritimeSetupSites(board,s,'road');
 const candidates:MaritimeSetupAction[]=[...ships.map(id=>({kind:'ship' as const,id,playerId})),...roads.map(id=>({kind:'road' as const,id,playerId}))];
 const blocked=new Set(s.settlements.map(b=>b.vertexId));
 for(const e of board.edges)if(s.settlements.some(b=>b.vertexId===e.a))blocked.add(e.b);else if(s.settlements.some(b=>b.vertexId===e.b))blocked.add(e.a);
 return best(candidates,a=>{
  const e=board.edges.find(x=>x.id===a.id)!;
  const next=e.a===s.pendingVertex?e.b:e.a;
  if(a.kind==='ship'){
   const anchor=board.vertices.find(v=>v.id===next)!;
   const outer=new Set(board.islands.filter(i=>i.kind==='outer').flatMap(i=>i.tileIds));
   const distance=Math.min(...board.vertices.filter(v=>v.tiles.some(id=>outer.has(id))).map(v=>Math.hypot(v.x-anchor.x,v.y-anchor.y)));
   return 10-distance*.35+(s.ships.some(p=>p.playerId===playerId)?0:3)+random()*policy.buildNoise;
  }
  const reachable=board.edges.filter(x=>x.kind!=='sea'&&(x.a===next||x.b===next)).map(x=>x.a===next?x.b:x.a).filter(v=>!blocked.has(v)&&islandAtVertex(board,v)==='home');
  return Math.max(0,...reachable.map(v=>siteValue(board,v,own)))*.8+random()*policy.buildNoise;
 })??null;
}

function bankPlan(board:ArchipelagoBoard,s:MaritimeMatchState):GameAction|null{
 const id=s.active,hand=s.players.find(p=>p.id===id)!.resources;
 const rich={...s,players:s.players.map(p=>p.id===id?{...p,resources:{forest:24,pasture:24,field:24,hill:24,mountain:24}}:p)};
 const goals:{cost:Readonly<Resources>;weight:number}[]=[];
 if(legalIslandSettlements(board,rich).length)goals.push({cost:COSTS.settlement,weight:18});
 if(legalIslandCities(board,rich).length)goals.push({cost:COSTS.city,weight:15});
 if(legalShipBuilds(board,rich).length&&Number.isFinite(distanceToDiscovery(board,maritimeBotView(s).state))&&distanceToDiscovery(board,maritimeBotView(s).state)>0)goals.push({cost:SHIP_COST,weight:10});
 if(maritimeRoadSites(board,rich).length)goals.push({cost:COSTS.road,weight:6});
 if(s.development.deck.length)goals.push({cost:CARD_COST,weight:5});
 const value=(h:Resources)=>goals.reduce((n,g)=>n+g.weight/(1+RESOURCES.reduce((m,k)=>m+Math.max(0,g.cost[k]-h[k]),0))**2,0);
 const base=value(hand),land=maritimeLandBoard(board);
 const trades=RESOURCES.flatMap(give=>RESOURCES.filter(want=>want!==give&&s.bank[want]>0&&hand[give]>=tradeRate(land,s,id,give)).map(want=>{
  const rate=tradeRate(land,s,id,give);
  return {give,want,gain:value({...hand,[give]:hand[give]-rate,[want]:hand[want]+1})-base};
 }));
 const trade=best(trades,t=>t.gain);
 return trade&&trade.gain>.35?{kind:'bankTrade',playerId:id,give:trade.give,want:trade.want}:null;
}

/** Composes maritime heuristics with the existing masked classic policy.
 * The caller supplies a bounded negotiation attempt count, reset each turn. */
export function chooseMaritimeMatchAction(board:ArchipelagoBoard,s:MaritimeMatchState,options:BotOptions):MaritimeMatchAction|null{
 const id=decisionPlayer(s);if(id===null)return null;
 const land=maritimeLandBoard(board);
 const classic=(roads=false)=>chooseBotAction(roads?maritimeRoadBoard(board,s):land,s,options);
 if(s.offer||s.phase==='discard'){
  if(s.offer&&(options.offers??0)>=6)return {kind:'reject',playerId:s.offer.to};
  return classic();
 }
 if(s.phase==='robber'){
  const pirate=chooseMaritimeBotAction(board,maritimeBotView(s),options);
  const robber=classic();
  if(pirate?.kind!=='movePirate')return robber;
  if(robber?.kind!=='moveRobber')return pirate;
  const sea=board.tiles.find(t=>t.id===pirate.tileId)!;
  const seaValue=s.ships.filter(p=>sea.edges.includes(p.edgeId)).reduce((n,p)=>n+(p.playerId===id?-4:2+maritimePlayerScore(board,s,p.playerId)*.3),0)+(pirate.victim===null?0:2);
  const tile=land.tiles.find(t=>t.id===robber.tileId)!;
  const landValue=s.settlements.filter(p=>tile.vertices.includes(p.vertexId)).reduce((n,p)=>n+(p.playerId===id?-2:1+maritimePlayerScore(board,s,p.playerId)*.15)*pips(tile.number)*(p.kind==='city'?2:1),0)+(robber.victim===null?0:2);
  return seaValue>landValue?pirate:robber;
 }
 if(s.phase==='freeRoad'){
  const ships=maritimeFreeRouteSites(board,s,'ship'),roads=maritimeFreeRouteSites(board,s,'road');
  const view=maritimeBotView(s).state,before=distanceToDiscovery(board,view);
  const candidates=ships.map(edgeId=>({edgeId,d:distanceToDiscovery(board,{...view,ships:[...view.ships,{edgeId,playerId:id}]})})).filter(x=>x.d<before);
  const ship=best(candidates,x=>-x.d);
  if(ship)return {kind:'freeShip',playerId:id,edgeId:ship.edgeId};
  if(roads.length){const a=classic(true);return a?.kind==='freeRoad'&&roads.includes(a.edgeId)?a:{kind:'freeRoad',playerId:id,edgeId:roads[0]};}
  return ships.length?{kind:'freeShip',playerId:id,edgeId:ships[0]}:null;
 }
 if(s.phase!=='roll'&&s.phase!=='action')return null;
 const card=s.development.hands[id].find(c=>c.kind==='roads'&&canPlay(s,c));
 if(card){
  const probe={...s,phase:'freeRoad' as const,development:{...s.development,freeRoads:2}};
  if(maritimeFreeRouteSites(board,probe,'ship').length||maritimeFreeRouteSites(board,probe,'road').length)return {kind:'playCard',playerId:id,cardId:card.id};
 }
 if(s.phase==='roll')return classic(true);
 const maritime=chooseMaritimeBotAction(board,maritimeBotView(s),options);
 if(maritime)return maritime;
 const action=classic(true);
 if(action?.kind==='build'&&action.build==='road'&&!maritimeRoadSites(board,s).includes(action.id))return bankPlan(board,s)??{kind:'end',playerId:id};
 if(action?.kind==='build'&&action.build==='settlement'&&!legalIslandSettlements(board,s).includes(action.id))return bankPlan(board,s)??{kind:'end',playerId:id};
 if(action?.kind==='build'&&action.build==='city'&&!legalIslandCities(board,s).includes(action.id))return bankPlan(board,s)??{kind:'end',playerId:id};
 if(action?.kind==='end'||action?.kind==='bankTrade')return bankPlan(board,s)??action;
 return action??{kind:'end',playerId:id};
}
