import {generateBoard,seededRandom,chooseFirstPlayer,createCrownsSetup,applyCrownsSetup,crownsSetupKind,startCrownsMatch,applyCrownsMatch,CROWNS_SCENARIO_ID,CROWNS_RULES_REVISION,CROWNS_CARDS,CITY_TRACKS,type Board,type BoardSize,type CrownsSetupState,type CrownsSetupAction,type CrownsMatchState,type CrownsAction} from '@orvane/engine';
import {isPreferences,type Preferences,type Store} from './persistence';

export const CROWNS_SAVE_KEY='orvane.crowns.library.v1';
export const MAX_CROWNS_ACTIONS=20000;
/** Persist the scenario's deterministic action journal, not a second mutable
 * snapshot. The private deck seed is independent of the public map seed. */
export interface CrownsSavedMatch{
 schema:1;scenario:typeof CROWNS_SCENARIO_ID;rulesRevision:typeof CROWNS_RULES_REVISION;
 id:string;createdAt:number;updatedAt:number;seed:string;size:BoardSize;preferences:Preferences;
 firstPlayer:number;deckSeed:string;setupActions:CrownsSetupAction[];actions:CrownsAction[];
}
export interface CrownsLibrary{schema:1;matches:CrownsSavedMatch[]}
export interface CrownsReplay{board:Board;setup:CrownsSetupState;game:CrownsMatchState|null}
const obj=(x:unknown):x is Record<string,any>=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const integer=(x:unknown,min=0,max=Number.MAX_SAFE_INTEGER):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=min&&x<=max;
const shortString=(x:unknown,max=80):x is string=>typeof x==='string'&&x.trim().length>0&&x.length<=max;
function metadata(v:unknown):v is CrownsSavedMatch{
 return obj(v)&&v.schema===1&&v.scenario===CROWNS_SCENARIO_ID&&v.rulesRevision===CROWNS_RULES_REVISION&&shortString(v.id,160)&&integer(v.createdAt,0,8640000000000000)&&integer(v.updatedAt,v.createdAt,8640000000000000)&&shortString(v.seed)&&shortString(v.deckSeed,160)&&isPreferences(v.preferences)&&v.size===(v.preferences.count<=4?'standard':'extended')&&integer(v.firstPlayer,0,v.preferences.count-1)&&Array.isArray(v.setupActions)&&v.setupActions.length<=v.preferences.count*4&&Array.isArray(v.actions)&&v.actions.length<=MAX_CROWNS_ACTIONS;
}
export function newCrownsMatch(seed:string,preferences:Preferences,identity:{id:string;now:number;firstPlayer?:number;deckSeed?:string}):CrownsSavedMatch{
 const value=seed.trim();
 if(!shortString(value)||!isPreferences(preferences))throw Error('Invalid Crowns match settings');
 const match:CrownsSavedMatch={schema:1,scenario:CROWNS_SCENARIO_ID,rulesRevision:CROWNS_RULES_REVISION,id:identity.id,createdAt:identity.now,updatedAt:identity.now,seed:value,size:preferences.count<=4?'standard':'extended',preferences:{...preferences},firstPlayer:identity.firstPlayer??chooseFirstPlayer(preferences.count),deckSeed:identity.deckSeed??crypto.randomUUID(),setupActions:[],actions:[]};
 if(!metadata(match))throw Error('Invalid Crowns match identity');
 return match;
}
/** All transitions are verified by the authoritative engine, including pending
 * decisions and the supplied random outcomes. No save may invent resources,
 * manipulate deck order or directly assign victory points. */
function validAction(a:unknown,count:number):a is CrownsAction{
 if(!obj(a)||!integer(a.playerId,0,count-1))return false;
 const vertex=(k:string)=>shortString(a[k],160),card=(k:string)=>CROWNS_CARDS.includes(a[k]);
 const bundle=(b:unknown)=>obj(b)&&Object.keys(b).length===CROWNS_CARDS.length&&CROWNS_CARDS.every(k=>integer(b[k],0,24));
 const random=()=>typeof a.random==='number'&&Number.isFinite(a.random)&&a.random>=0&&a.random<1;
 const victim=()=>a.victim===null||integer(a.victim,0,count-1);
 switch(a.kind){
  case 'crownsRoll':return Array.isArray(a.dice)&&a.dice.length===2&&a.dice.every((n:unknown)=>integer(n,1,6))&&['barbarian',...CITY_TRACKS].includes(a.event);
  case 'loseCity':case 'buildWall':case 'recruitKnight':case 'activateKnight':case 'promoteKnight':return vertex('vertexId');
  case 'moveKnight':return vertex('fromVertexId')&&vertex('toVertexId');
  case 'retreatKnight':return vertex('toVertexId');
  case 'crownsRobber':return vertex('tileId')&&victim()&&random();
  case 'chaseRobber':return vertex('vertexId')&&vertex('tileId')&&victim()&&random();
  case 'crownsDiscard':return bundle(a.cards);
  case 'crownsBankTrade':return card('give')&&card('want');
  case 'improveCity':return CITY_TRACKS.includes(a.track)&&(a.vertexId===undefined||vertex('vertexId'));
  case 'scienceReward':return ['forest','pasture','field','hill','mountain'].includes(a.resource);
  case 'redeemDefender':return a.track===null||CITY_TRACKS.includes(a.track);
  case 'discardProgress':return vertex('cardId');
  case 'playProgress':return vertex('cardId')&&(a.resource===undefined||card('resource'))&&(a.give===undefined||card('give'))&&(a.vertexId===undefined||vertex('vertexId'));
  case 'crownsOffer':return integer(a.to,0,count-1)&&bundle(a.give)&&bundle(a.want);
  case 'crownsCounter':return bundle(a.give)&&bundle(a.want);
  case 'build':return ['road','city','settlement'].includes(a.build)&&vertex('id');
  case 'end':case 'crownsAccept':case 'crownsReject':case 'crownsCancel':return true;
  default:return false;
 }
}
export function replayCrownsMatch(v:CrownsSavedMatch):CrownsReplay{
 if(!metadata(v))throw Error('Invalid Crowns save metadata');
 const board=generateBoard(v.seed,v.size);
 let setup=createCrownsSetup(board,v.preferences.count,v.firstPlayer);
 for(const a of v.setupActions){
  if(!obj(a)||!['settlement','city','road'].includes(a.kind)||!shortString(a.id,160)||!integer(a.playerId,0,v.preferences.count-1))throw Error('Invalid setup journal action');
  setup=applyCrownsSetup(board,setup,a);
 }
 if(crownsSetupKind(setup)!==null){
  if(v.actions.length)throw Error('Game actions before setup complete');
  return {board,setup,game:null};
 }
 let game=startCrownsMatch(board,setup,seededRandom(v.deckSeed));
 for(const a of v.actions){
  if(!validAction(a,v.preferences.count))throw Error('Invalid game journal action');
  game=applyCrownsMatch(board,game,a);
 }
 return {board,setup,game};
}
export function validateCrownsSave(v:unknown):v is CrownsSavedMatch{
 try{if(!metadata(v))return false;replayCrownsMatch(v);return true;}catch{return false;}
}
export function validateCrownsLibrary(v:unknown):v is CrownsLibrary{
 return obj(v)&&v.schema===1&&Array.isArray(v.matches)&&v.matches.every(validateCrownsSave)&&new Set(v.matches.map((m:CrownsSavedMatch)=>m.id)).size===v.matches.length;
}
export function readCrownsLibrary(store:Store):CrownsLibrary{
 const raw=store.getItem(CROWNS_SAVE_KEY);
 if(raw===null)return {schema:1,matches:[]};
 let value:unknown;try{value=JSON.parse(raw);}catch{throw Error('Crowns saves are damaged. Nothing was overwritten.');}
 if(!validateCrownsLibrary(value))throw Error('Crowns saves are incompatible or damaged. Nothing was overwritten.');
 return value;
}
function prefix<T>(a:T[],b:T[]):boolean{
 return a.length<=b.length&&a.every((action,i)=>JSON.stringify(action)===JSON.stringify(b[i]));
}
export function saveCrownsMatch(store:Store,match:CrownsSavedMatch):CrownsLibrary{
 if(!validateCrownsSave(match))throw Error('Invalid Crowns match');
 const library=readCrownsLibrary(store),old=library.matches.find(m=>m.id===match.id);
 if(old&&(old.seed!==match.seed||old.size!==match.size||old.deckSeed!==match.deckSeed||old.firstPlayer!==match.firstPlayer||old.createdAt!==match.createdAt||old.preferences.count!==match.preferences.count||old.preferences.humans!==match.preferences.humans||old.updatedAt>match.updatedAt||!prefix(old.setupActions,match.setupActions)||!prefix(old.actions,match.actions)))throw Error('Crowns match identity or journal mismatch');
 const next:CrownsLibrary={schema:1,matches:[match,...library.matches.filter(m=>m.id!==match.id)].sort((a,b)=>b.updatedAt-a.updatedAt)};
 store.setItem(CROWNS_SAVE_KEY,JSON.stringify(next));return next;
}
export function removeCrownsMatch(store:Store,id:string):CrownsLibrary{
 const library=readCrownsLibrary(store),next={...library,matches:library.matches.filter(m=>m.id!==id)};
 store.setItem(CROWNS_SAVE_KEY,JSON.stringify(next));return next;
}
export function latestCrownsMatch(library:CrownsLibrary):CrownsSavedMatch|undefined{
 return [...library.matches].sort((a,b)=>b.updatedAt-a.updatedAt).find(m=>replayCrownsMatch(m).game?.base.phase!=='finished');
}
