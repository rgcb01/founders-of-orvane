import {EMPTY_METRICS} from './matchMetrics';
import {describe,it,expect} from 'vitest';
import {BASE_SCENARIO_ID,generateBoard,createSetup,applySetup,activePlayer,legalSettlements,legalRoads,startGame,applyGame,emptyResources,type GameState,type PlayerCount} from '@orvane/engine';
import {saveMatch,readLibrary,removeMatch,validateSave,latestUnfinished,soloStats,DEFAULT_PREFS,SAVE_KEY,type SavedMatch,type Store} from './persistence';
const storage=():Store=>{const values=new Map<string,string>();return {getItem:k=>values.get(k)??null,setItem:(k,v)=>{values.set(k,v);}};};
function fixture(count:PlayerCount=4){const seed='save-test',size=count<=4?'standard':'extended',board=generateBoard(seed,size);let setup=createSetup(board,count);while(setup.phase!=='complete'){const playerId=activePlayer(setup)!;setup=applySetup(board,setup,{kind:'settlement',playerId,id:legalSettlements(board,setup)[0]});setup=applySetup(board,setup,{kind:'road',playerId,id:legalRoads(board,setup)[0]});}const game=startGame(board,setup,()=>.5);const match:SavedMatch={schema:1,id:'one',createdAt:1,updatedAt:2,seed,size,preferences:{...DEFAULT_PREFS,count},setup,game,activity:[],attempts:{turn:1,count:0}};return {board,match,game};}
describe('local persistence',()=>{
 it('round trips explicit classic scenario and rejects unavailable or unknown scenarios',()=>{
  const {match}=fixture(),store=storage();
  expect(validateSave(match)).toBe(true);
  const explicit={...match,scenario:BASE_SCENARIO_ID};
  saveMatch(store,explicit);expect(readLibrary(store).matches[0]).toEqual(explicit);
  for(const scenario of ['uncharted-seas-v1','base-v2',null]){
   expect(validateSave({...match,scenario})).toBe(false);
  }
 });
 it('round trips a complete match and resumes a legal action without changing deck or resources',()=>{const {board,match,game}=fixture(),store=storage();saveMatch(store,match);const restored=readLibrary(store).matches[0];expect(restored).toEqual(match);expect(applyGame(board,restored.game!,{kind:'roll',playerId:game.active,dice:[3,4]})).toEqual(applyGame(board,game,{kind:'roll',playerId:game.active,dice:[3,4]}));});
 it('saves partially completed initial placement',()=>{const {board,match}=fixture();const s=createSetup(board,4);const next=applySetup(board,s,{kind:'settlement',playerId:0,id:legalSettlements(board,s)[0]});const store=storage();const partial={...match,setup:next,game:null};expect(validateSave(partial)).toBe(true);saveMatch(store,partial);expect(readLibrary(store).matches[0]).toEqual(partial);});
 it('persists optional guided progress without breaking legacy saves',()=>{
  const {match}=fixture(),store=storage(),tutorial={version:1 as const,enabled:true,done:['settlement','road'] as ('settlement'|'road')[]};
  saveMatch(store,{...match,tutorial});expect(readLibrary(store).matches[0].tutorial).toEqual(tutorial);
  saveMatch(store,{...match,tutorial:undefined});expect(readLibrary(store).matches[0].tutorial).toBeUndefined();
  expect(validateSave({...match,tutorial:{...tutorial,done:['road','road']}})).toBe(false);
  expect(validateSave({...match,tutorial:{version:2,enabled:true,done:[]}})).toBe(false);
 });
 it('keeps independent matches and removes only selected match',()=>{const {match}=fixture(),store=storage();saveMatch(store,match);saveMatch(store,{...match,id:'two',updatedAt:3});expect(latestUnfinished(readLibrary(store))?.id).toBe('two');expect(removeMatch(store,'one').matches.map(m=>m.id)).toEqual(['two']);});
 it('records finished matches once, retaining history after deletion',()=>{const {match,game}=fixture(),store=storage();const won:SavedMatch={...match,game:{...game,phase:'finished',winner:0}};saveMatch(store,won);saveMatch(store,{...won,updatedAt:4});expect(soloStats(readLibrary(store))).toEqual({played:1,wins:1,losses:0});expect(latestUnfinished(readLibrary(store))).toBeUndefined();expect(removeMatch(store,'one').results.length).toBe(1);});
 it('preserves incompatible data and rejects invalid state',()=>{const {match,game}=fixture(),store=storage();const raw='{"schema":99,"matches":[]}';store.setItem(SAVE_KEY,raw);expect(()=>saveMatch(store,match)).toThrow();expect(store.getItem(SAVE_KEY)).toBe(raw);expect(validateSave({...match,game:{...game,bank:{...game.bank,forest:99}}})).toBe(false);});
 it('keeps discard and robber phases and pending trade intact',()=>{
  const {board,match,game}=fixture(),store=storage();
  const rich:GameState={...game,bank:{...game.bank,forest:game.bank.forest-8,field:game.bank.field-1},players:game.players.map(p=>p.id===0?{...p,resources:{...p.resources,forest:p.resources.forest+8}}:p.id===1?{...p,resources:{...p.resources,field:p.resources.field+1}}:p)};
  const seven=applyGame(board,rich,{kind:'roll',playerId:0,dice:[3,4]});expect(seven.phase).toBe('discard');saveMatch(store,{...match,game:seven});expect(readLibrary(store).matches[0].game).toEqual(seven);
  const rolled=applyGame(board,rich,{kind:'roll',playerId:0,dice:[1,1]});const offer=applyGame(board,rolled,{kind:'offer',playerId:0,to:1,give:{...emptyResources(),forest:1},want:{...emptyResources(),field:1}});
  saveMatch(store,{...match,game:offer});const restored=readLibrary(store).matches[0].game!;expect(restored.offer).toEqual(offer.offer);expect(applyGame(board,restored,{kind:'accept',playerId:1})).toEqual(applyGame(board,offer,{kind:'accept',playerId:1}));
 });
 it('counts actual production and accepted trades once across save/reload, then freezes the result',()=>{
  const {board,match,game}=fixture(),store=storage();
  const rich:GameState={...game,bank:{...game.bank,forest:game.bank.forest-8,field:game.bank.field-1},players:game.players.map(p=>p.id===0?{...p,resources:{...p.resources,forest:p.resources.forest+8}}:p.id===1?{...p,resources:{...p.resources,field:p.resources.field+1}}:p)};
  const tracked={...match,metrics:EMPTY_METRICS};
  saveMatch(store,{...tracked,game:rich});const rolled=applyGame(board,rich,{kind:'roll',playerId:0,dice:[1,1]});
  saveMatch(store,{...tracked,game:rolled});const produced=Object.values(rolled.lastProduction[0]).reduce((a,b)=>a+b,0);
  expect(readLibrary(store).matches[0].metrics?.produced).toBe(produced);
  saveMatch(store,{...tracked,game:rolled});expect(readLibrary(store).matches[0].metrics?.produced).toBe(produced);
  const offer=applyGame(board,rolled,{kind:'offer',playerId:0,to:1,give:{...emptyResources(),forest:1},want:{...emptyResources(),field:1}});
  saveMatch(store,{...tracked,game:offer});const rejected=applyGame(board,offer,{kind:'reject',playerId:1});saveMatch(store,{...tracked,game:rejected});expect(readLibrary(store).matches[0].metrics?.trades).toBe(0);
  const offer2=applyGame(board,rejected,{kind:'offer',playerId:0,to:1,give:{...emptyResources(),forest:1},want:{...emptyResources(),field:1}});saveMatch(store,{...tracked,game:offer2});
  const accepted=applyGame(board,offer2,{kind:'accept',playerId:1});saveMatch(store,{...tracked,game:accepted});saveMatch(store,{...tracked,game:accepted});expect(readLibrary(store).matches[0].metrics?.trades).toBe(1);
  const finished:GameState={...accepted,phase:'finished',winner:0};saveMatch(store,{...tracked,game:finished});saveMatch(store,{...tracked,game:finished});expect(readLibrary(store).results).toHaveLength(1);expect(readLibrary(store).results[0].metrics?.trades).toBe(1);
 });
 it('resumes a paired action without rolling again',()=>{
  const {board,match,game}=fixture(6),store=storage();const rolled=applyGame(board,game,{kind:'roll',playerId:0,dice:[1,1]});const paired=applyGame(board,rolled,{kind:'end',playerId:0});expect(paired.paired).toBe(true);saveMatch(store,{...match,game:paired});const restored=readLibrary(store).matches[0].game!;expect(restored.active).toBe(3);expect(applyGame(board,restored,{kind:'end',playerId:3})).toEqual(applyGame(board,paired,{kind:'end',playerId:3}));
 });
});
