import type {Board} from './index';
import {RESOURCES} from './economy';
import type {Resource} from './setup';
import {CITY_TRACKS,CITY_MAX_LEVEL,METROPOLIS_LEVEL,TRACK_COMMODITY,evaluateCrownsVictory,type CityTrack,type CrownsMatchState} from './crowns';
import {crownsActionWindow,exchangeCrownsBank} from './crownsEconomy';

export interface CityImprovementOption{
 track:CityTrack;
 level:number;
 cost:number;
 metropolisSites:string[];
 requiresMetropolis:boolean;
}
export interface ImproveCityAction{kind:'improveCity';playerId:number;track:CityTrack;vertexId?:string}
export interface ScienceRewardAction{kind:'scienceReward';playerId:number;resource:Resource}

/** Development is per seat, not per building. Each metropolis needs its own city. */
export function cityImprovementOptions(state:CrownsMatchState):CityImprovementOption[]{
 const id=state.base.active;
 if(!crownsActionWindow(state,id))return [];
 const cities=state.base.settlements.filter(b=>b.playerId===id&&b.kind==='city');
 if(!cities.length)return [];
 const seat=state.seats[id],options:CityImprovementOption[]=[];
 for(const track of CITY_TRACKS){
  const level=seat.improvements[track]+1;
  if(level>CITY_MAX_LEVEL||seat.commodities[TRACK_COMMODITY[track]]<level)continue;
  const holder=state.metropolises.find(m=>m.track===track);
  const requiresMetropolis=level>=METROPOLIS_LEVEL&&(!holder||(holder.playerId!==id&&level>state.seats[holder.playerId].improvements[track]));
  const metropolisSites=requiresMetropolis?cities.filter(c=>!state.metropolises.some(m=>m.vertexId===c.vertexId)).map(c=>c.vertexId):[];
  if(requiresMetropolis&&!metropolisSites.length)continue;
  options.push({track,level,cost:level,metropolisSites,requiresMetropolis});
 }
 return options;
}
export function applyCityImprovement(board:Board,state:CrownsMatchState,action:ImproveCityAction):CrownsMatchState{
 if(action.playerId!==state.base.active)throw Error('Wrong improvement player');
 const option=cityImprovementOptions(state).find(o=>o.track===action.track);
 if(!option||(option.requiresMetropolis?!action.vertexId||!option.metropolisSites.includes(action.vertexId):action.vertexId!==undefined))throw Error('Illegal city improvement');
 const id=action.playerId,track=option.track;
 let next=exchangeCrownsBank(state,id,{[TRACK_COMMODITY[track]]:-option.cost});
 next={...next,seats:{...next.seats,[id]:{...next.seats[id],improvements:{...next.seats[id].improvements,[track]:option.level}}}};
 if(option.requiresMetropolis)next={...next,metropolises:[...next.metropolises.filter(m=>m.track!==track),{track,vertexId:action.vertexId!,playerId:id}]};
 return evaluateCrownsVictory(board,next);
}
export function scienceRewardOptions(state:CrownsMatchState,id:number):Resource[]{
 if(state.base.phase!=='action'||state.base.offer||state.pendingInvasion||state.pendingKnightRetreat||state.pendingScience[0]!==id)return [];
 return RESOURCES.filter(k=>state.base.bank[k]>0);
}
export function applyScienceReward(board:Board,state:CrownsMatchState,action:ScienceRewardAction):CrownsMatchState{
 if(!scienceRewardOptions(state,action.playerId).includes(action.resource))throw Error('Illegal science reward');
 const next=exchangeCrownsBank(state,action.playerId,{[action.resource]:1});
 return evaluateCrownsVictory(board,{...next,pendingScience:RESOURCES.some(k=>next.base.bank[k]>0)?next.pendingScience.slice(1):[]});
}
