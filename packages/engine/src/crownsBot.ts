import type {Board} from './index';
import {chooseSetupAction,type BotOptions} from './bot';
import {activePlayer,emptyResources} from './setup';
import {COSTS,RESOURCES,rollDice} from './economy';
import {CITY_TRACKS,COMMODITIES,crownsScore,emptyCommodities,crownsSetupKind,type CrownsSetupState,type CrownsSetupAction,type CrownsMatchState} from './crowns';
import {CROWNS_CARDS,crownsHand,crownsHandSize,crownsTradeRate,emptyCrownsBundle,legalWallSites,type CrownsBundle,type CrownsCard} from './crownsEconomy';
import {activeKnightStrength,legalKnightRecruitment,legalKnightActivations,legalKnightPromotions,legalKnightMoves,legalKnightRetreats,crownsLegalBuilds} from './crownsKnights';
import {cityImprovementOptions,scienceRewardOptions} from './crownsCities';
import {barbarianStrength,crownsRobberVictims,invasionCityChoices,rollCrownsEvent} from './crownsInvasions';
import {applyProgressCard,type PlayProgressAction} from './crownsProgress';
import {crownsDecision,type CrownsAction} from './crownsMatch';

export function chooseCrownsSetupAction(board:Board,s:CrownsSetupState,options:BotOptions):CrownsSetupAction|null{
 const kind=crownsSetupKind(s),playerId=activePlayer(s.placement);
 if(!kind||playerId===null)return null;
 const action=chooseSetupAction(board,s.placement,options);
 return action?{...action,kind}:null;
}
/** Public view keeps exact own hand; masks opponent composition and all deck
 * identities, preserving only counts. Never use this projection to commit. */
export function crownsBotView(s:CrownsMatchState,id:number):CrownsMatchState{
 const seats=Object.fromEntries(s.base.players.map(p=>[p.id,p.id===id?s.seats[p.id]:{...s.seats[p.id],commodities:emptyCommodities()}]));
 return {...s,seats,base:{...s.base,players:s.base.players.map(p=>p.id===id?p:{...p,resources:{...emptyResources(),forest:crownsHandSize(s,p.id)}})},
 progress:{...s.progress,decks:Object.fromEntries(CITY_TRACKS.map(t=>[t,s.progress.decks[t].map((_,i)=>({id:'masked:'+t+':'+i,track:t,kind:'harvest' as const}))])) as CrownsMatchState['progress']['decks'],
 hands:Object.fromEntries(s.base.players.map(p=>[p.id,p.id===id?s.progress.hands[p.id]:s.progress.hands[p.id].map((_,i)=>({id:'masked:'+p.id+':'+i,track:'science' as const,kind:'harvest' as const}))]))}};
}
function supply(s:CrownsMatchState,k:CrownsCard):number{return (s.base.bank as Partial<CrownsBundle>)[k]??(s.commodityBank as Partial<CrownsBundle>)[k]??0;}
function siteValue(board:Board,vertex:string):number{
 return board.tiles.filter(t=>t.vertices.includes(vertex)&&t.number!==null).reduce((n,t)=>n+6-Math.abs(7-t.number!),0);
}
function bestSite(board:Board,sites:string[]):string|undefined{return [...sites].sort((a,b)=>siteValue(board,b)-siteValue(board,a)||a.localeCompare(b))[0];}
function progressMove(board:Board,s:CrownsMatchState,id:number):PlayProgressAction|null{
 for(const card of s.progress.hands[id]){
  const base:PlayProgressAction={kind:'playProgress',playerId:id,cardId:card.id};
  let candidates:PlayProgressAction[]=[base];
  if(card.kind==='caravan'||card.kind==='guild')candidates=(card.kind==='caravan'?RESOURCES:COMMODITIES).map(resource=>({...base,resource}));
  if(card.kind==='broker')continue; // Avoid wasting a card on an arbitrary exchange.
  if(card.kind==='masonry'||card.kind==='muster'||card.kind==='drill')candidates=board.vertices.map(v=>({...base,vertexId:v.id}));
  for(const a of candidates){try{applyProgressCard(board,s,a);return a;}catch{/* illegal effect */}}
 }
 return null;
}
export function chooseCrownsMatchAction(board:Board,raw:CrownsMatchState,options:BotOptions):CrownsAction|null{
 const d=crownsDecision(raw);if(!d)return null;
 const id=d.playerId,s=crownsBotView(raw,id),random=options.random??Math.random,h=crownsHand(s,id);
 switch(d.kind){
  case 'roll':return {kind:'crownsRoll',playerId:id,dice:rollDice(random),event:rollCrownsEvent(random)};
  case 'cityLoss':return {kind:'loseCity',playerId:id,vertexId:[...invasionCityChoices(s,id)].sort((a,b)=>siteValue(board,a)-siteValue(board,b))[0]};
  case 'retreat':return {kind:'retreatKnight',playerId:id,toVertexId:bestSite(board,legalKnightRetreats(board,s))!};
  case 'science':return {kind:'scienceReward',playerId:id,resource:[...scienceRewardOptions(s,id)].sort((a,b)=>h[a]-h[b])[0]};
  case 'progressDiscard':return {kind:'discardProgress',playerId:id,cardId:(s.progress.hands[id].find(c=>c.kind==='broker')??s.progress.hands[id][0]).id};
  case 'defender':return {kind:'redeemDefender',playerId:id,track:[...CITY_TRACKS].filter(t=>s.progress.decks[t].length).sort((a,b)=>s.seats[id].improvements[a]-s.seats[id].improvements[b])[0]??null};
  case 'discard':{
   const cards=emptyCrownsBundle(),required=s.base.development.discards[id];
   for(let i=0;i<required;i++){const k=[...CROWNS_CARDS].sort((a,b)=>(h[b]-cards[b])-(h[a]-cards[a]))[0];cards[k]++;}
   return {kind:'crownsDiscard',playerId:id,cards};
  }
  case 'robber':{
   const tile=[...board.tiles].filter(t=>t.id!==s.base.development.robber).sort((a,b)=>{
    const value=(t:typeof a)=>s.base.settlements.filter(x=>t.vertices.includes(x.vertexId)).reduce((n,x)=>n+(x.playerId===id?-8:1+crownsScore(s,x.playerId)/5)*(x.kind==='city'?2:1),0)*(t.number?6-Math.abs(7-t.number):0);
    return value(b)-value(a);
   })[0];
   const victim=crownsRobberVictims(board,s,tile.id).sort((a,b)=>crownsScore(s,b)-crownsScore(s,a))[0]??null;
   return {kind:'crownsRobber',playerId:id,tileId:tile.id,victim,random:random()};
  }
  case 'offer':{
   const o=s.offer!,give=CROWNS_CARDS.reduce((n,k)=>n+o.want[k],0),receive=CROWNS_CARDS.reduce((n,k)=>n+o.give[k],0);
   const accept=CROWNS_CARDS.every(k=>h[k]>=o.want[k])&&receive>=give&&CROWNS_CARDS.some(k=>o.give[k]>0&&h[k]===0);
   return {kind:accept?'crownsAccept':'crownsReject',playerId:id};
  }
 }
 const progress=progressMove(board,s,id);if(progress)return progress;
 const cities=s.base.settlements.filter(b=>b.playerId===id&&b.kind==='city').length;
 const city=bestSite(board,crownsLegalBuilds(board,s,'city'));
 if(city&&(!cities||crownsScore(s,id)>=12))return {kind:'build',playerId:id,build:'city',id:city};
 const own=s.knights.filter(k=>k.playerId===id),ownStrength=activeKnightStrength(s,id),threat=barbarianStrength(s)-activeKnightStrength(s);
 if(cities>0&&threat>0&&ownStrength<Math.max(1,cities)){
  const activation=legalKnightActivations(s)[0];if(activation)return {kind:'activateKnight',playerId:id,vertexId:activation};
  const promotion=legalKnightPromotions(s).find(v=>own.some(k=>k.vertexId===v&&k.active));if(promotion)return {kind:'promoteKnight',playerId:id,vertexId:promotion};
  if(own.length<Math.min(2,cities)){const site=legalKnightRecruitment(board,s)[0];if(site)return {kind:'recruitKnight',playerId:id,vertexId:site};}
 }
 const improvements=cityImprovementOptions(s).sort((a,b)=>Number(b.requiresMetropolis)-Number(a.requiresMetropolis)||b.level-a.level);
 if(improvements.length){const o=improvements[0];return {kind:'improveCity',playerId:id,track:o.track,...(o.requiresMetropolis?{vertexId:bestSite(board,o.metropolisSites)}:{})};}
 const settlement=bestSite(board,crownsLegalBuilds(board,s,'settlement'));
 if(settlement)return {kind:'build',playerId:id,build:'settlement',id:settlement};
 if(city)return {kind:'build',playerId:id,build:'city',id:city};
 const road=crownsLegalBuilds(board,s,'road').sort((a,b)=>{
  const value=(e:string)=>{const edge=board.edges.find(x=>x.id===e)!;return Math.max(siteValue(board,edge.a),siteValue(board,edge.b));};return value(b)-value(a);
 })[0];
 if(road)return {kind:'build',playerId:id,build:'road',id:road};
 const wall=legalWallSites(s)[0];if(wall&&crownsHandSize(s,id)>=7)return {kind:'buildWall',playerId:id,vertexId:wall};
 if(options.difficulty!=='easy'&&s.barbarian.distance>2){
  for(const k of own){const target=legalKnightMoves(board,s,k.vertexId).find(v=>s.knights.some(r=>r.vertexId===v&&r.playerId!==id));if(target)return {kind:'moveKnight',playerId:id,fromVertexId:k.vertexId,toVertexId:target};}
 }
 // Targeted supply trades only: preserve cards needed for the selected goal.
 const goal:Partial<CrownsBundle>=!cities?COSTS.city:threat>0&&own.length<Math.min(2,cities)?{pasture:1,mountain:1,field:1}:COSTS.settlement;
 for(const want of CROWNS_CARDS.filter(k=>h[k]<(goal[k]??0)&&supply(s,k)>0)){
  const give=CROWNS_CARDS.find(k=>k!==want&&h[k]-(goal[k]??0)>=crownsTradeRate(board,s,id,k));
  if(give)return {kind:'crownsBankTrade',playerId:id,give,want};
 }
 return {kind:'end',playerId:id};
}
