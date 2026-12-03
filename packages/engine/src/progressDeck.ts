import type {CityTrack} from './crowns';
export const PROGRESS_KINDS={
 science:['harvest','survey','masonry','scribe','scholarship'],
 trade:['caravan','market','broker','guild','treasury'],
 politics:['muster','drill','diplomacy','fortify','charter']
} as const;
export type ProgressKind=typeof PROGRESS_KINDS[CityTrack][number];
export interface ProgressCard{id:string;kind:ProgressKind;track:CityTrack}
export interface ProgressState{
 decks:Record<CityTrack,ProgressCard[]>;
 hands:Record<number,ProgressCard[]>;
 scored:Record<number,ProgressCard[]>;
 pendingDiscards:number[];
}
export const PROGRESS_HAND_LIMIT=4;
export const PROGRESS_COPIES=3;
export const PROGRESS_VICTORY_KINDS:readonly ProgressKind[]=['scholarship','treasury','charter'];
export function createProgress(ids:number[],random:()=>number):ProgressState{
 const decks=Object.fromEntries((Object.keys(PROGRESS_KINDS) as CityTrack[]).map(track=>{
  const cards=PROGRESS_KINDS[track].flatMap(kind=>Array.from({length:PROGRESS_VICTORY_KINDS.includes(kind)?1:PROGRESS_COPIES},(_,i)=>({id:track+':'+kind+':'+i,kind,track})));
  for(let i=cards.length-1;i>0;i--){const value=random();if(!Number.isFinite(value)||value<0||value>=1)throw Error('Invalid progress randomness');const j=Math.floor(value*(i+1));[cards[i],cards[j]]=[cards[j],cards[i]];}
  return [track,cards];
 })) as ProgressState['decks'];
 return {decks,hands:Object.fromEntries(ids.map(id=>[id,[]])),scored:Object.fromEntries(ids.map(id=>[id,[]])),pendingDiscards:[]};
}
