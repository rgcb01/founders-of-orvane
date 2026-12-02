import {describe,it,expect} from 'vitest';
import {generateArchipelago,createMaritimeSetup,maritimeSetupSites,applyMaritimeSetup,startMaritimeMatch,applyMaritimeMatch,legalPirateTiles,pirateVictims,legalShipBuilds,RESOURCES,emptyResources,type MaritimeMatchState,type PlayerCount} from '@orvane/engine';
import {DEFAULT_PREFS,SAVE_KEY,readLibrary} from './persistence';
import {exportBackup,parseBackup,restoreBackup} from './backup';
import {MARITIME_SAVE_KEY,MARITIME_SCENARIO_ID,validateMaritimeSave,saveMaritimeMatch,readMaritimeLibrary,removeMaritimeMatch,latestMaritimeMatch,type MaritimeSavedMatch} from './maritimePersistence';
function storage(){const m=new Map<string,string>();return {getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>{m.set(k,v);},removeItem:(k:string)=>{m.delete(k);}};}
function fixture(count:PlayerCount=3){
 const seed='seas-save-'+count,size=count<=4?'standard':'extended',board=generateArchipelago(seed,size);
 let setup=createMaritimeSetup(board,count);
 const initial:MaritimeSavedMatch={schema:1,scenario:MARITIME_SCENARIO_ID,mapRevision:1,id:'sea',createdAt:1,updatedAt:2,seed,size,preferences:{...DEFAULT_PREFS,count},setup,game:null,activity:[],attempts:{turn:0,count:0}};
 while(setup.phase!=='complete'){
  const playerId=setup.order[setup.step];
  if(setup.phase==='settlement'){
   const sites=maritimeSetupSites(board,setup,'settlement'),id=sites.find(v=>board.vertices.find(x=>x.id===v)?.kind==='coast')??sites[0];
   setup=applyMaritimeSetup(board,setup,{kind:'settlement',id,playerId});
  }else{
   const ship=maritimeSetupSites(board,setup,'ship')[0],road=maritimeSetupSites(board,setup,'road')[0];
   setup=applyMaritimeSetup(board,setup,ship?{kind:'ship',id:ship,playerId}:{kind:'road',id:road,playerId});
  }
  expect(validateMaritimeSave({...initial,setup})).toBe(true);
 }
 const game=startMaritimeMatch(board,setup,()=>.5);
 return {board,initial,match:{...initial,setup,game},game};
}
describe('maritime persistence',()=>{
 for(const count of [3,6] as const)it('round trips setup and live matches for '+count+' seats',()=>{
  const {board,initial,match,game}=fixture(count),store=storage();
  saveMaritimeMatch(store,initial);expect(readMaritimeLibrary(store).matches[0]).toEqual(initial);
  saveMaritimeMatch(store,match);const restored=readMaritimeLibrary(store).matches[0];
  expect(restored).toEqual(match);
  const action={kind:'roll' as const,playerId:game.active,dice:[1,1] as [number,number]};
  expect(applyMaritimeMatch(board,restored.game!,action)).toEqual(applyMaritimeMatch(board,game,action));
  expect(latestMaritimeMatch(readMaritimeLibrary(store))?.id).toBe('sea');
  expect(store.getItem(SAVE_KEY)).toBeNull();
 });
 it('persists discard, threat, ship construction and resume markers',()=>{
  const {board,match,game}=fixture(),store=storage();
  const rich:MaritimeMatchState={...game,players:game.players.map(p=>p.id===0?{...p,resources:{...emptyResources(),forest:8}}:p),bank:{...game.bank}};
  for(const k of RESOURCES)rich.bank[k]+=game.players[0].resources[k]-rich.players[0].resources[k];
  let next=applyMaritimeMatch(board,rich,{kind:'roll',playerId:0,dice:[3,4]});
  expect(next.phase).toBe('discard');saveMaritimeMatch(store,{...match,game:next});
  next=applyMaritimeMatch(board,readMaritimeLibrary(store).matches[0].game!,{kind:'discard',playerId:0,resources:{...emptyResources(),forest:4}});
  expect(next.phase).toBe('robber');saveMaritimeMatch(store,{...match,game:next});
  const tileId=legalPirateTiles(board,next)[0],victim=pirateVictims(board,next,tileId)[0]??null;
  next=applyMaritimeMatch(board,readMaritimeLibrary(store).matches[0].game!,{kind:'movePirate',playerId:0,tileId,victim,random:0});
  expect(next.phase).toBe('action');saveMaritimeMatch(store,{...match,game:next});expect(readMaritimeLibrary(store).matches[0].game).toEqual(next);
  const funded:MaritimeMatchState={...next,players:next.players.map(p=>p.id===0?{...p,resources:{...emptyResources(),forest:2,pasture:2}}:p),bank:{...next.bank}};
  for(const k of RESOURCES)funded.bank[k]+=next.players[0].resources[k]-funded.players[0].resources[k];
  const edgeId=legalShipBuilds(board,funded)[0];expect(edgeId).toBeTruthy();
  const built=applyMaritimeMatch(board,funded,{kind:'buildShip',playerId:0,edgeId});
  saveMaritimeMatch(store,{...match,game:built});expect(readMaritimeLibrary(store).matches[0].game).toEqual(built);
 });
 it('rejects corrupted state, wrong scenario revision, duplicate routes and forged rewards',()=>{
  const {board,match,game}=fixture();
  const land=board.tiles.find(t=>t.terrain!=='sea')!,outer=board.islands.find(i=>i.kind==='outer')!;
  for(const patch of [
   {pirateTile:land.id},{lastShipMoveTurn:game.turn+1},{discoveredIslands:{0:[outer.id]}},
   {ships:[...game.ships,game.ships[0]]},{bank:{...game.bank,forest:99}},
   {awards:{...game.awards,roadLengths:{...game.awards.roadLengths,0:30}}}
  ])expect(validateMaritimeSave({...match,game:{...game,...patch}})).toBe(false);
  expect(validateMaritimeSave({...match,mapRevision:2})).toBe(false);
  expect(validateMaritimeSave({...match,scenario:'base-v1'})).toBe(false);
  const store=storage(),raw='{"schema":99,"matches":[]}';store.setItem(MARITIME_SAVE_KEY,raw);
  expect(()=>saveMaritimeMatch(store,match)).toThrow();expect(store.getItem(MARITIME_SAVE_KEY)).toBe(raw);
  expect(readLibrary(store).matches).toEqual([]);
 });
 it('backs up and restores maritime saves separately and preserves them on legacy import',()=>{
  const {match}=fixture(),source=storage(),target=storage();
  saveMaritimeMatch(source,match);
  const backup=exportBackup(source,3),raw=JSON.stringify(backup);
  restoreBackup(target,raw);expect(readMaritimeLibrary(target).matches).toEqual([match]);
  const {maritime,...legacy}=backup;restoreBackup(target,JSON.stringify(legacy));
  expect(readMaritimeLibrary(target).matches).toEqual([match]);
  expect(()=>parseBackup(JSON.stringify({...backup,maritime:{schema:1,matches:[match,match]}}))).toThrow();
  expect(removeMaritimeMatch(target,'sea').matches).toEqual([]);
  expect(readMaritimeLibrary(source).matches).toEqual([match]);
 });
});
