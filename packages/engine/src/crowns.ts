import type {Board,BoardSize} from './index';
import {createSetup,applySetup,legalSettlements,legalRoads,type SetupState,type PlayerCount,type SetupAction} from './setup';
import {startGame,type GameState} from './economy';
import type {CrownsOffer} from './crownsTrade';
import {createProgress,type ProgressState} from './progressDeck';
import {awardHolder,longestRoad} from './victory';

export const CROWNS_SCENARIO_ID='crowns-knights-v1' as const;
export const CROWNS_RULES_REVISION=1 as const;
export const CROWNS_VICTORY_TARGET=13;
export const COMMODITIES=['paper','cloth','coin'] as const;
export type Commodity=typeof COMMODITIES[number];
export type Commodities=Record<Commodity,number>;
export const CITY_TRACKS=['science','trade','politics'] as const;
export type CityTrack=typeof CITY_TRACKS[number];
export const CITY_MAX_LEVEL=5;
export const CITY_PERK_LEVEL=3;
export const METROPOLIS_LEVEL=4;
export type CityLevels=Record<CityTrack,number>;
export const TRACK_COMMODITY:Readonly<Record<CityTrack,Commodity>>=Object.freeze({science:'paper',trade:'cloth',politics:'coin'});
export type KnightRank=1|2|3;
export interface BoardKnight{vertexId:string;playerId:number;rank:KnightRank;active:boolean;activatedTurn:number|null;promotedTurn?:number}
export interface KnightRetreat{knight:BoardKnight;fromVertexId:string}
export interface Metropolis{track:CityTrack;vertexId:string;playerId:number}
export type CrownsEventFace='barbarian'|CityTrack;
export interface InvasionReport{attack:number;strength:number;defense:number;outcome:'defended'|'defeated';contributions:Record<number,number>;defenders:number[];losses:{playerId:number;vertexId:string;removed:boolean}[]}
export interface PendingInvasion{dice:[number,number];losers:number[]}
export interface CrownsSeat{
 commodities:Commodities;
 improvements:CityLevels;
 defenderPoints:number;
 defenderProgressRewards:number;
}
export interface CrownsSetupState{
 scenario:typeof CROWNS_SCENARIO_ID;
 revision:typeof CROWNS_RULES_REVISION;
 placement:SetupState;
}
export type CrownsSetupAction={kind:'settlement'|'city'|'road';id:string;playerId:number};
export interface CrownsMatchState{
 scenario:typeof CROWNS_SCENARIO_ID;
 revision:typeof CROWNS_RULES_REVISION;
 /** Base economy and topology are reused through an explicit scenario adapter,
  * never passed directly to the classic match reducer. */
 base:GameState;
 seats:Record<number,CrownsSeat>;
 commodityBank:Commodities;
 lastCommodityProduction:Record<number,Commodities>;
 commodityShortages:Commodity[];
 knights:BoardKnight[];
 pendingKnightRetreat:KnightRetreat|null;
 pendingScience:number[];
 walls:string[];
 metropolises:Metropolis[];
 barbarian:{distance:number;attacks:number};
 lastEvent:CrownsEventFace|null;
 lastInvasion:InvasionReport|null;
 pendingInvasion:PendingInvasion|null;
 progress:ProgressState;
 offer:CrownsOffer|null;
}
export const BARBARIAN_DISTANCE=7;
export function emptyCommodities():Commodities{return {paper:0,cloth:0,coin:0};}
export function commodityCapacity(size:BoardSize):number{return size==='standard'?12:18;}
export function createCrownsSetup(board:Board,count:PlayerCount,firstPlayer=0):CrownsSetupState{
 return {scenario:CROWNS_SCENARIO_ID,revision:CROWNS_RULES_REVISION,placement:createSetup(board,count,firstPlayer)};
}
export function crownsSetupKind(state:CrownsSetupState):CrownsSetupAction['kind']|null{
 const s=state.placement;
 return s.phase==='complete'?null:s.phase==='road'?'road':s.step<s.players.length?'settlement':'city';
}
export function crownsSetupSites(board:Board,state:CrownsSetupState,kind:CrownsSetupAction['kind']):string[]{
 if(kind!==crownsSetupKind(state))return [];
 return kind==='road'?legalRoads(board,state.placement):legalSettlements(board,state.placement);
}
export function applyCrownsSetup(board:Board,state:CrownsSetupState,action:CrownsSetupAction):CrownsSetupState{
 if(!crownsSetupSites(board,state,action.kind).includes(action.id))throw new Error('Illegal crowns setup');
 const placement:SetupAction={...action,kind:action.kind==='city'?'settlement':action.kind};
 return {...state,placement:applySetup(board,state.placement,placement)};
}
/** The second snake-order placement is a city. Starting income is one
 * basic resource per adjacent productive tile, as in the common setup. */
export function startCrownsMatch(board:Board,state:CrownsSetupState,random:()=>number=Math.random):CrownsMatchState{
 if(state.scenario!==CROWNS_SCENARIO_ID||state.revision!==CROWNS_RULES_REVISION)throw new Error('Unsupported crowns setup');
 const s=state.placement;
 const base=startGame(board,s,()=>0);
 const cityIds=new Set(s.settlements.slice(s.players.length).map(b=>b.vertexId));
 const capacity=commodityCapacity(board.size);
 const match:CrownsMatchState={
  scenario:CROWNS_SCENARIO_ID,revision:CROWNS_RULES_REVISION,
  base:{...base,settlements:base.settlements.map(b=>({...b,kind:cityIds.has(b.vertexId)?'city':'settlement'})),development:{...base.development,deck:[]}},
  seats:Object.fromEntries(s.players.map(p=>[p.id,{commodities:emptyCommodities(),improvements:{science:0,trade:0,politics:0},defenderPoints:0,defenderProgressRewards:0}])),
  commodityBank:{paper:capacity,cloth:capacity,coin:capacity},lastCommodityProduction:Object.fromEntries(s.players.map(p=>[p.id,emptyCommodities()])),commodityShortages:[],knights:[],pendingKnightRetreat:null,pendingScience:[],walls:[],metropolises:[],
  barbarian:{distance:BARBARIAN_DISTANCE,attacks:0},lastEvent:null,lastInvasion:null,pendingInvasion:null,progress:createProgress(s.players.map(p=>p.id),random),offer:null
 };
 return evaluateCrownsVictory(board,match);
}
export function crownsScore(state:CrownsMatchState,id:number):number{
 const buildings=state.base.settlements.filter(b=>b.playerId===id).reduce((n,b)=>n+(b.kind==='city'?2:1),0);
 return buildings+(state.base.awards.longestRoad===id?2:0)+state.metropolises.filter(m=>m.playerId===id).length*2+(state.seats[id]?.defenderPoints??0)+(state.progress.scored[id]?.length??0);
}
/** Mandatory effects must finish before victory is evaluated. Largest Army
 * and the classic development-card VP system are intentionally absent. */
export function crownsLongestRoad(board:Board,state:CrownsMatchState,id:number):number{
 // Opposing knights interrupt a trail just like opposing buildings. Own
 // knights do not create new edges or grant ownership of junctions.
 const blockers=state.knights.filter(k=>k.playerId!==id).map(k=>({vertexId:k.vertexId,playerId:k.playerId,kind:'settlement' as const}));
 return longestRoad(board,{roads:state.base.roads,settlements:[...state.base.settlements,...blockers]},id);
}
export function evaluateCrownsVictory(board:Board,state:CrownsMatchState):CrownsMatchState{
 const s=state.base;
 if(s.phase==='finished'||state.pendingKnightRetreat||state.pendingScience.length||state.pendingInvasion||state.progress.pendingDiscards.length||Object.values(state.seats).some(seat=>seat.defenderProgressRewards>0))return state;
 const roadLengths=Object.fromEntries(s.players.map(p=>[p.id,crownsLongestRoad(board,state,p.id)]));
 const base={...s,awards:{roadLengths,longestRoad:awardHolder(roadLengths,5,s.awards.longestRoad),largestArmy:null}};
 const next={...state,base};
 if((base.phase==='roll'||base.phase==='action')&&!base.offer&&!state.offer&&crownsScore(next,base.active)>=CROWNS_VICTORY_TARGET)return {...next,base:{...base,phase:'finished',winner:base.active}};
 return next;
}
