import {describe,it,expect} from 'vitest';
import {generateArchipelago,createMaritimeSetup,maritimeSetupSites,applyMaritimeSetup,startMaritimeMatch,applyMaritimeMatch,activePlayer,decisionPlayer,emptyResources,type MaritimeMatchState} from '@orvane/engine';
import {decide,publicRequest,type BotRequest} from './botProtocol';
import {BotClient} from './botClient';
const board=generateArchipelago('seas-worker');
function match(){
 let setup=createMaritimeSetup(board,3);
 while(setup.phase!=='complete'){
  const answer=decide(publicRequest({kind:'maritime-setup',board,state:setup,difficulty:'hard'}));
  if(answer.kind!=='maritime-setup'||!answer.action)throw Error('Missing setup action');
  expect(answer.action.playerId).toBe(activePlayer(setup));
  expect(maritimeSetupSites(board,setup,answer.action.kind)).toContain(answer.action.id);
  setup=applyMaritimeSetup(board,setup,answer.action);
 }
 return startMaritimeMatch(board,setup,()=>.5);
}
describe('maritime worker protocol',()=>{
 it('masks other hands and deck identities while keeping public maritime topology',()=>{
  const state=match(),actor=decisionPlayer(state)!;
  const opponent=state.players.find(p=>p.id!==actor)!;
  const probe:MaritimeMatchState={...state,players:state.players.map(p=>p.id===opponent.id?{...p,resources:{...emptyResources(),field:2}}:p),development:{...state.development,hands:{...state.development.hands,[opponent.id]:[{id:999,kind:'victory',boughtTurn:0}]}}};
  const request=publicRequest({kind:'maritime-game',board,state:probe,difficulty:'hard',offers:0});
  if(request.kind!=='maritime-game')throw Error('Unexpected request');
  expect(request.state.players[opponent.id].resources).toEqual({...emptyResources(),forest:2});
  expect(request.state.development.hands[opponent.id]).toEqual([]);
  expect(request.state.development.deck.every(c=>c==='knight')).toBe(true);
  expect(request.state.ships).toEqual(probe.ships);
  expect(request.state.pirateTile).toBe(probe.pirateTile);
  expect(request.state.players[actor].resources).toEqual(probe.players[actor].resources);
 });
 it('uses the legal maritime policy through the shared client fallback',async()=>{
  const state=match(),client=new BotClient(()=>{throw Error('worker unsupported');});
  try{
   const request:BotRequest={kind:'maritime-game',board,state,difficulty:'normal',offers:0};
   const answer=await client.request(request);
   if(answer.kind!=='maritime-game'||!answer.action)throw Error('Missing match action');
   expect(answer.action.playerId).toBe(decisionPlayer(state));
   expect(()=>applyMaritimeMatch(board,state,answer.action!)).not.toThrow();
  }finally{client.dispose();}
 });
});
