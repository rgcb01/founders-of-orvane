import {describe,it,expect} from 'vitest';
import {chooseCrownsSetupAction,chooseCrownsMatchAction,crownsSetupKind,applyCrownsSetup,applyCrownsMatch,crownsDecision,seededRandom} from '@orvane/engine';
import {newCrownsMatch,replayCrownsMatch,validateCrownsSave,readCrownsLibrary,saveCrownsMatch,latestCrownsMatch,removeCrownsMatch,CROWNS_SAVE_KEY} from './crownsPersistence';
import {DEFAULT_PREFS} from './persistence';
import {exportBackup,restoreBackup,parseBackup} from './backup';
import {publicRequest,type BotRequest} from './botProtocol';
import {BotClient} from './botClient';
function storage(){const m=new Map<string,string>();return {getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>{m.set(k,v);},removeItem:(k:string)=>{m.delete(k);}};}
const fresh=()=>newCrownsMatch('crowns-save',{...DEFAULT_PREFS,count:3},{id:'crowns-test',now:100,firstPlayer:0,deckSeed:'private-deck'});
function completed(){
 const m=fresh(),{board}=replayCrownsMatch(m);let {setup}=replayCrownsMatch(m);
 while(crownsSetupKind(setup)!==null){
  const a=chooseCrownsSetupAction(board,setup,{difficulty:'normal',random:()=>.5})!;
  m.setupActions.push(a);setup=applyCrownsSetup(board,setup,a);
 }
 return m;
}
describe('Crowns journal and worker',()=>{
 it('round trips setup and a deterministic sequence of committed live actions',()=>{
  const m=completed(),{board,game}=replayCrownsMatch(m),random=seededRandom('save-actions');
  let s=game!;
  for(let i=0;i<150&&s.base.phase!=='finished';i++){
   const a=chooseCrownsMatchAction(board,s,{difficulty:'normal',random})!;
   m.actions.push(a);s=applyCrownsMatch(board,s,a);
  }
  const store=storage();saveCrownsMatch(store,m);
  const saved=readCrownsLibrary(store).matches[0];
  expect(replayCrownsMatch(saved).game).toEqual(s);
  expect(saved).toEqual(m);
 });
 it('rejects invalid payloads, invalid actions and divergent history without overwriting',()=>{
  const m=completed(),store=storage();saveCrownsMatch(store,m);
  const bad={...m,actions:[{kind:'build',playerId:0,build:'invalid',id:'x'}]};
  expect(validateCrownsSave(bad)).toBe(false);
  expect(validateCrownsSave({...m,actions:[{kind:'end',playerId:0}]})).toBe(false);
  const a=chooseCrownsMatchAction(replayCrownsMatch(m).board,replayCrownsMatch(m).game!,{difficulty:'normal',random:()=>.5})!;
  const next={...m,updatedAt:101,actions:[a]};saveCrownsMatch(store,next);
  expect(()=>saveCrownsMatch(store,{...m,updatedAt:102})).toThrow();
  expect(readCrownsLibrary(store).matches[0]).toEqual(next);
  expect(latestCrownsMatch(readCrownsLibrary(store))?.id).toBe(m.id);
  expect(removeCrownsMatch(store,m.id).matches).toEqual([]);
 });
 it('preserves invalid stored journals and rejects newer unsupported rules',()=>{
  const store=storage(),m=fresh();store.setItem(CROWNS_SAVE_KEY,'{"broken":true}');
  expect(()=>saveCrownsMatch(store,m)).toThrow();
  expect(store.getItem(CROWNS_SAVE_KEY)).toBe('{"broken":true}');
  expect(validateCrownsSave({...m,rulesRevision:2})).toBe(false);
 });
 it('includes Crowns in portable backup and preserves it when importing legacy data',()=>{
  const source=storage(),target=storage(),m=completed();saveCrownsMatch(source,m);
  const b=exportBackup(source,110);restoreBackup(target,JSON.stringify(b));
  expect(readCrownsLibrary(target).matches).toEqual([m]);
  const {crowns:_,...legacy}=b;
  restoreBackup(target,JSON.stringify(legacy));expect(readCrownsLibrary(target).matches).toEqual([m]);
  expect(()=>parseBackup(JSON.stringify({...b,crowns:{schema:1,matches:[{}]}}))).toThrow();
 });
 it('sends only the decision seat private hand, never the original deck or deck seed',async()=>{
  const m=completed(),{board,game}=replayCrownsMatch(m),s=game!,actor=crownsDecision(s)!.playerId;
  const request:BotRequest={kind:'crowns-game',board,state:s,difficulty:'normal'};
  const masked=publicRequest(request);
  if(masked.kind!=='crowns-game')throw Error('Wrong worker request');
  expect(masked.state.seats[actor]).toEqual(s.seats[actor]);
  expect(masked.state.progress.decks.science[0].id).not.toBe(s.progress.decks.science[0].id);
  expect(JSON.stringify(masked)).not.toContain(m.deckSeed);
  const client=new BotClient(()=>{throw Error('worker unavailable');});
  try{
   const answer=await client.request(request);
   if(answer.kind!=='crowns-game'||!answer.action)throw Error('No action');
   expect(answer.action.playerId).toBe(actor);
   expect(()=>applyCrownsMatch(board,s,answer.action!)).not.toThrow();
  }finally{client.dispose();}
 });
});
