import type {Board} from './index';
import {applyBaseAction,type GameAction} from './economy';
import {evaluateCrownsVictory,emptyCommodities,type CrownsMatchState} from './crowns';
import {applyCrownsBankTrade,applyCrownsDiscard,applyWallBuild,crownsActionWindow,type CrownsBankTradeAction,type CrownsDiscardAction,type BuildWallAction} from './crownsEconomy';
import {applyKnightAction,applyCrownsConstruction,type KnightAction} from './crownsKnights';
import {applyCityImprovement,applyScienceReward,type ImproveCityAction,type ScienceRewardAction} from './crownsCities';
import {applyCrownsRoll,applyInvasionCityLoss,applyCrownsRobber,applyChaseRobber,type CrownsRollAction,type LoseCityAction,type CrownsRobberAction,type ChaseRobberAction} from './crownsInvasions';
import {progressDecisionPlayer,applyDefenderReward,applyProgressDiscard,applyProgressCard,type RedeemDefenderAction,type DiscardProgressAction,type PlayProgressAction} from './crownsProgress';
import {applyCrownsTrade,type CrownsTradeAction} from './crownsTrade';

export type CrownsAction=Extract<GameAction,{kind:'build'|'end'}>|CrownsRollAction|LoseCityAction|CrownsRobberAction|ChaseRobberAction|CrownsBankTradeAction|CrownsDiscardAction|BuildWallAction|KnightAction|ImproveCityAction|ScienceRewardAction|RedeemDefenderAction|DiscardProgressAction|PlayProgressAction|CrownsTradeAction;
export type CrownsDecisionKind='roll'|'action'|'cityLoss'|'retreat'|'discard'|'robber'|'science'|'progressDiscard'|'defender'|'offer';
export interface CrownsDecision{kind:CrownsDecisionKind;playerId:number}
export function crownsDecision(s:CrownsMatchState):CrownsDecision|null{
 const b=s.base;
 if(b.phase==='finished')return null;
 if(s.pendingInvasion)return {kind:'cityLoss',playerId:s.pendingInvasion.losers[0]};
 if(s.pendingKnightRetreat)return {kind:'retreat',playerId:s.pendingKnightRetreat.knight.playerId};
 if(b.phase==='discard'){
  const ids=b.players.map(p=>p.id),i=ids.indexOf(b.active);
  const id=[...ids.slice(i),...ids.slice(0,i)].find(id=>b.development.discards[id]>0);
  if(id===undefined)throw Error('Missing discard decision');
  return {kind:'discard',playerId:id};
 }
 if(b.phase==='robber')return {kind:'robber',playerId:b.active};
 if(s.pendingScience.length)return {kind:'science',playerId:s.pendingScience[0]};
 const progress=progressDecisionPlayer(s);
 if(progress!==null)return {kind:s.progress.pendingDiscards.length?'progressDiscard':'defender',playerId:progress};
 if(s.offer)return {kind:'offer',playerId:s.offer.to};
 if(b.phase==='roll'||b.phase==='action')return {kind:b.phase,playerId:b.active};
 throw Error('Unsupported crowns phase');
}
const mandatory:Partial<Record<CrownsDecisionKind,CrownsAction['kind'][]>>={
 roll:['crownsRoll'],cityLoss:['loseCity'],retreat:['retreatKnight'],discard:['crownsDiscard'],robber:['crownsRobber'],science:['scienceReward'],progressDiscard:['discardProgress'],defender:['redeemDefender'],offer:['crownsAccept','crownsReject','crownsCounter','crownsCancel']
};
export function applyCrownsMatch(board:Board,s:CrownsMatchState,a:CrownsAction):CrownsMatchState{
 const d=crownsDecision(s);
 const cancel=a.kind==='crownsCancel'&&d?.kind==='offer'&&(a.playerId===s.offer?.from||a.playerId===s.base.active);
 if(!d||(d.playerId!==a.playerId&&!cancel)||(d.kind!=='action'&&!mandatory[d.kind]?.includes(a.kind)))throw Error('Action does not match crowns decision');
 let next:CrownsMatchState;
 switch(a.kind){
  case 'crownsRoll':next=applyCrownsRoll(board,s,a);break;
  case 'loseCity':next=applyInvasionCityLoss(board,s,a);break;
  case 'crownsRobber':next=applyCrownsRobber(board,s,a);break;
  case 'chaseRobber':next=applyChaseRobber(board,s,a);break;
  case 'crownsDiscard':next=applyCrownsDiscard(s,a);break;
  case 'crownsBankTrade':next=applyCrownsBankTrade(board,s,a);break;
  case 'buildWall':next=applyWallBuild(s,a);break;
  case 'recruitKnight':case 'activateKnight':case 'promoteKnight':case 'moveKnight':case 'retreatKnight':next=applyKnightAction(board,s,a);break;
  case 'improveCity':next=applyCityImprovement(board,s,a);break;
  case 'scienceReward':next=applyScienceReward(board,s,a);break;
  case 'redeemDefender':next=applyDefenderReward(board,s,a);break;
  case 'discardProgress':next=applyProgressDiscard(board,s,a);break;
  case 'playProgress':next=applyProgressCard(board,s,a);break;
  case 'crownsOffer':case 'crownsCounter':case 'crownsAccept':case 'crownsReject':case 'crownsCancel':next=applyCrownsTrade(s,a);break;
  case 'build':next=applyCrownsConstruction(board,s,a);break;
  case 'end':{
   if(!crownsActionWindow(s,a.playerId))throw Error('Cannot end crowns turn');
   const base=applyBaseAction(board,s.base,a);
   next={...s,base,...(base.phase==='roll'?{lastCommodityProduction:Object.fromEntries(base.players.map(p=>[p.id,emptyCommodities()])),commodityShortages:[],lastEvent:null}:{})};
   break;
  }
  default:throw Error('Unknown crowns action');
 }
 return evaluateCrownsVictory(board,next);
}
