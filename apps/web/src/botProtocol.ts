import {chooseBotAction,chooseSetupAction,botView,decisionPlayer,activePlayer,emptyResources,chooseMaritimeMatchAction,chooseMaritimeSetupAction,type Board,type GameState,type SetupState,type GameAction,type SetupAction,type Difficulty,type ArchipelagoBoard,type MaritimeMatchState,type MaritimeSetupState,type MaritimeMatchAction,type MaritimeSetupAction} from '@orvane/engine';
export type BotRequest={kind:'game';board:Board;state:GameState;difficulty:Difficulty;offers:number}|{kind:'setup';board:Board;state:SetupState;difficulty:Difficulty}|{kind:'maritime-game';board:ArchipelagoBoard;state:MaritimeMatchState;difficulty:Difficulty;offers:number}|{kind:'maritime-setup';board:ArchipelagoBoard;state:MaritimeSetupState;difficulty:Difficulty};
export type BotAnswer={kind:'game';action:GameAction|null}|{kind:'setup';action:SetupAction|null}|{kind:'maritime-game';action:MaritimeMatchAction|null}|{kind:'maritime-setup';action:MaritimeSetupAction|null};
export type WorkerRequest={id:number;request:BotRequest};
export type WorkerAnswer={id:number;answer:BotAnswer}|{id:number;error:string};
// Transfer only the acting seat's private information. Other hands are
// represented by public card counts and the deck by its public length.
export function publicRequest(r:BotRequest):BotRequest{
 if(r.kind==='setup')return r;
 if(r.kind==='maritime-setup'){
  const id=activePlayer(r.state);
  return {...r,state:{...r.state,players:r.state.players.map(p=>p.id===id?p:{...p,resources:emptyResources()})}};
 }
 const id=decisionPlayer(r.state);
 // A completed game has no decision; mask all hands even if requested.
 const actor=id??-1;
 if(r.kind==='maritime-game')return {...r,state:{...r.state,...botView(r.state,actor)}};
 return {...r,state:botView(r.state,actor)};
}
export function decide(r:BotRequest):BotAnswer{
 switch(r.kind){
  case 'game':return {kind:r.kind,action:chooseBotAction(r.board,r.state,{difficulty:r.difficulty,offers:r.offers})};
  case 'setup':return {kind:r.kind,action:chooseSetupAction(r.board,r.state,{difficulty:r.difficulty})};
  case 'maritime-game':return {kind:r.kind,action:chooseMaritimeMatchAction(r.board,r.state,{difficulty:r.difficulty,offers:r.offers})};
  case 'maritime-setup':return {kind:r.kind,action:chooseMaritimeSetupAction(r.board,r.state,{difficulty:r.difficulty})};
 }
}
