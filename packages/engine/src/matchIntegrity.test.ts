import {describe,it,expect} from 'vitest';
import {generateBoard,seededRandom,createSetup,applySetup,chooseSetupAction,startGame,chooseBotAction,applyGame,decisionPlayer,playerScore,RESOURCES,VICTORY_TARGET,type Board,type GameState,type PlayerCount,type Difficulty} from './index';

function assertIntegrity(board:Board,state:GameState){
 const cap=board.size==='standard'?19:24;
 for(const resource of RESOURCES){
  const amounts=[state.bank[resource],...state.players.map(p=>p.resources[resource])];
  if(amounts.some(n=>!Number.isInteger(n)||n<0)||amounts.reduce((a,b)=>a+b,0)!==cap)throw new Error('Invalid resource supply: '+resource);
 }
 const vertices=new Set(state.settlements.map(b=>b.vertexId));
 const edges=new Set(state.roads.map(r=>r.edgeId));
 if(vertices.size!==state.settlements.length||edges.size!==state.roads.length)throw new Error('Duplicate piece location');
 for(const edge of board.edges)if(vertices.has(edge.a)&&vertices.has(edge.b))throw new Error('Adjacent buildings violate distance rule');
 for(const p of state.players){
  const own=state.settlements.filter(b=>b.playerId===p.id);
  if(own.filter(b=>b.kind==='settlement').length>5||own.filter(b=>b.kind==='city').length>4||state.roads.filter(r=>r.playerId===p.id).length>15)throw new Error('Piece supply exceeded');
 }
 if(!board.tiles.some(t=>t.id===state.development.robber))throw new Error('Invalid robber location');
 if(state.phase!=='finished'&&decisionPlayer(state)===null)throw new Error('Unfinished match has no decision player');
 if(state.phase==='finished'&&(state.winner===null||playerScore(state,state.winner,true).total<VICTORY_TARGET))throw new Error('Invalid winner');
}
describe('full match integrity',()=>{
 for(const count of [3,4,5,6] as PlayerCount[]){
  it('completes '+count+' mixed-difficulty seats with valid state and restored checkpoints',()=>{
   const seed='release-integrity-'+count,random=seededRandom(seed);
   const board=generateBoard(seed,count<=4?'standard':'extended');
   const difficulties:Difficulty[]=['normal','hard'];
   let setup=createSetup(board,count,count-1);
   while(setup.phase!=='complete'){
    const action=chooseSetupAction(board,setup,{difficulty:'hard',random});
    if(!action)throw new Error('Setup stalled');
    setup=applySetup(board,setup,action);
   }
   let state=startGame(board,setup,random),actions=0,offers=0,turn=state.turn,restores=0;
   const kinds=new Set<string>();
   assertIntegrity(board,state);
   while(state.phase!=='finished'&&actions<18000&&state.round<=450){
    if(turn!==state.turn){turn=state.turn;offers=0;}
    const actor=decisionPlayer(state);
    if(actor===null)throw new Error('Missing decision');
    const action=chooseBotAction(board,state,{difficulty:difficulties[actor%2],random,offers});
    if(!action||action.playerId!==actor)throw new Error('Invalid bot decision');
    if(action.kind==='offer'||action.kind==='counter')offers++;
    kinds.add(action.kind);
    state=applyGame(board,state,action);actions++;
    assertIntegrity(board,state);
    if(actions%37===0){
     const restored=JSON.parse(JSON.stringify(state)) as GameState;
     expect(restored).toEqual(state);
     state=restored;restores++;
    }
   }
   console.log('Release integrity',JSON.stringify({count,winner:state.winner,round:state.round,actions,restores,kinds:[...kinds]}));
   expect(state.phase).toBe('finished');
   expect(state.winner).not.toBeNull();
   expect(restores).toBeGreaterThan(0);
   expect(kinds.has('roll')).toBe(true);
   expect(kinds.has('build')).toBe(true);
  },60000);
 }
});
