import {describe,it,expect} from 'vitest';
import {generateArchipelago,seededRandom,createMaritimeSetup,chooseMaritimeSetupAction,applyMaritimeSetup,startMaritimeMatch,chooseMaritimeMatchAction,applyMaritimeMatch,decisionPlayer,maritimePlayerScore,MARITIME_VICTORY_TARGET,RESOURCES,type MaritimeMatchState,type PlayerCount} from './index';

function run(count:PlayerCount,seed:string,limit:number){
 const random=seededRandom(seed+':decisions'),board=generateArchipelago(seed,count<=4?'standard':'extended');
 let setup=createMaritimeSetup(board,count,0);
 while(setup.phase!=='complete'){
  const action=chooseMaritimeSetupAction(board,setup,{difficulty:'hard',random});
  if(!action)throw Error('Bot stalled in setup');
  setup=applyMaritimeSetup(board,setup,action);
 }
 let state=startMaritimeMatch(board,setup,random),offers=0,actions=0;
 const events:Record<string,number>={};
 for(;actions<limit&&state.phase!=='finished';actions++){
  const actor=decisionPlayer(state);
  const action=chooseMaritimeMatchAction(board,state,{difficulty:actor===0?'hard':'normal',random,offers});
  if(!action||action.playerId!==actor)throw Error('Bot stalled or selected wrong actor at '+state.phase);
  const prior=state.turn;
  state=applyMaritimeMatch(board,state,action);
  events[action.kind]=(events[action.kind]??0)+1;
  if(state.turn!==prior)offers=0;
  else if(action.kind==='offer'||action.kind==='counter')offers++;
  for(const k of RESOURCES){
   if(state.bank[k]<0||state.players.some(p=>p.resources[k]<0)||state.bank[k]+state.players.reduce((n,p)=>n+p.resources[k],0)!==(count<=4?19:24))throw Error('Resource conservation failed');
  }
  if(new Set([...state.roads,...state.ships].map(p=>p.edgeId)).size!==state.roads.length+state.ships.length)throw Error('Duplicate route occupancy');
  if(new Set(state.settlements.map(b=>b.vertexId)).size!==state.settlements.length)throw Error('Duplicate building');
  if(actions%25===0)state=JSON.parse(JSON.stringify(state)) as MaritimeMatchState;
 }
 return {state,board,events,actions};
}
describe('maritime full-cycle bot integration',()=>{
 for(const count of [3,6] as const)it('advances a deterministic '+count+'-seat match without illegal actions',()=>{
  const {state,events,board,actions}=run(count,'seas-autonomous-'+count,900);
  expect(events.roll).toBeGreaterThan(0);expect(events.end).toBeGreaterThan(0);
  expect((events.moveRobber??0)+(events.movePirate??0)).toBeGreaterThan(0);
  expect(state.turn).toBeGreaterThan(20);
  if(state.phase==='finished'){
   expect(state.winner).not.toBeNull();
   expect(maritimePlayerScore(board,state,state.winner!,true)).toBeGreaterThanOrEqual(MARITIME_VICTORY_TARGET);
  }else expect(actions).toBe(900);
  console.log('Maritime simulation',JSON.stringify({count,actions,turns:state.turn,winner:state.winner,events}));
 },120000);
 it('makes identical decisions after a seeded replay',()=>{
  const a=run(3,'seas-replay',80),b=run(3,'seas-replay',80);
  expect(a.state).toEqual(b.state);expect(a.events).toEqual(b.events);
 },30000);
});
