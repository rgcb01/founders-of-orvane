import type {CrownsMatchState} from './crowns';
import {CROWNS_CARDS,crownsHand,crownsActionWindow,exchangeCrownsBank,type CrownsBundle} from './crownsEconomy';
export interface CrownsOffer{from:number;to:number;give:CrownsBundle;want:CrownsBundle}
export type CrownsTradeAction=
 | {kind:'crownsOffer';playerId:number;to:number;give:CrownsBundle;want:CrownsBundle}
 | {kind:'crownsCounter';playerId:number;give:CrownsBundle;want:CrownsBundle}
 | {kind:'crownsAccept'|'crownsReject'|'crownsCancel';playerId:number};
function validBundle(b:CrownsBundle):boolean{
 return !!b&&Object.keys(b).length===CROWNS_CARDS.length&&CROWNS_CARDS.every(k=>Number.isSafeInteger(b[k])&&b[k]>=0&&b[k]<=24)&&CROWNS_CARDS.some(k=>b[k]>0);
}
function canPay(s:CrownsMatchState,id:number,b:CrownsBundle):boolean{
 const h=crownsHand(s,id);return CROWNS_CARDS.every(k=>h[k]>=b[k]);
}
function validOffer(s:CrownsMatchState,o:CrownsOffer):boolean{
 return !!s.seats[o.from]&&!!s.seats[o.to]&&o.from!==o.to&&(o.from===s.base.active||o.to===s.base.active)&&validBundle(o.give)&&validBundle(o.want)&&CROWNS_CARDS.every(k=>!(o.give[k]&&o.want[k]))&&canPay(s,o.from,o.give);
}
export function applyCrownsTrade(s:CrownsMatchState,a:CrownsTradeAction):CrownsMatchState{
 const id=a.playerId,p=s.offer;
 if(s.base.phase!=='action'||s.base.paired||s.base.offer||s.pendingInvasion||s.pendingKnightRetreat||s.pendingScience.length||s.progress.pendingDiscards.length||Object.values(s.seats).some(x=>x.defenderProgressRewards>0)||!s.seats[id])throw Error('Trade unavailable');
 if(a.kind==='crownsOffer'||a.kind==='crownsCounter'){
  if(a.kind==='crownsOffer'?!crownsActionWindow(s,id):!p||p.to!==id)throw Error('Cannot open offer');
  const offer={from:id,to:a.kind==='crownsOffer'?a.to:p!.from,give:{...a.give},want:{...a.want}};
  if(!validOffer(s,offer))throw Error('Invalid mixed trade offer');
  return {...s,offer};
 }
 if(!p)throw Error('No pending offer');
 if(a.kind==='crownsCancel'){
  if(p.from!==id&&s.base.active!==id)throw Error('Cannot cancel offer');
  return {...s,offer:null};
 }
 if(p.to!==id)throw Error('Only recipient may respond');
 if(a.kind==='crownsReject')return {...s,offer:null};
 if(!validOffer(s,p)||!canPay(s,p.to,p.want))throw Error('Unfunded offer');
 // Pay both hands into the respective supply before granting their receipts.
 const neg=(b:CrownsBundle)=>Object.fromEntries(CROWNS_CARDS.map(k=>[k,-b[k]])) as CrownsBundle;
 let next=exchangeCrownsBank(s,p.from,neg(p.give));
 next=exchangeCrownsBank(next,p.to,neg(p.want));
 next=exchangeCrownsBank(next,p.from,p.want);
 next=exchangeCrownsBank(next,p.to,p.give);
 return {...next,offer:null};
}
