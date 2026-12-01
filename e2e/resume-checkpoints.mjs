import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
const url='http://127.0.0.1:4174/';
const server=spawn('pnpm',['--filter','@orvane/web','exec','vite','--host','127.0.0.1','--port','4174','--strictPort'],{stdio:'inherit'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let browser;
try{
 for(let i=0;i<150;i++){try{if((await fetch(url)).ok)break;}catch{}if(i===149)throw Error('Dev server did not start');await sleep(100);}
 browser=await chromium.launch();
 const page=await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url+'?renderer=2d');
 const checkpoints=await page.evaluate(async engineUrl=>{
  const e=await import(engineUrl);
  const seed='release-integrity-6',size='extended',board=e.generateBoard(seed,size),random=e.seededRandom(seed);
  let setup=e.createSetup(board,6,5);
  while(setup.phase!=='complete')setup=e.applySetup(board,setup,e.chooseSetupAction(board,setup,{difficulty:'hard',random}));
  let game=e.startGame(board,setup,random),turn=game.turn,offers=0;
  const states={};
  for(let i=0;i<18000&&game.phase!=='finished';i++){
   const phase=game.offer?'offer':game.paired?'paired':game.phase;
   if(!states[phase])states[phase]={game,attempts:{turn,count:offers}};
   if(game.turn!==turn){turn=game.turn;offers=0;}
   const action=e.chooseBotAction(board,game,{difficulty:e.decisionPlayer(game)%2?'hard':'normal',random,offers});
   if(!action)throw Error('Missing action');
   if(action.kind==='offer'||action.kind==='counter')offers++;
   game=e.applyGame(board,game,action);
  }
  return {seed,size,setup,states};
 },'/@fs'+process.cwd()+'/packages/engine/src/index.ts');
 for(const phase of ['roll','action','offer','discard','robber','freeRoad','paired']){
  const checkpoint=checkpoints.states[phase];assert.ok(checkpoint,'fixture must reach '+phase);
  await page.evaluate(async ({checkpoints,checkpoint,phase})=>{
   const {saveMatch,DEFAULT_PREFS}=await import('/src/persistence.ts');
   localStorage.removeItem('orvane.library.v1');
   saveMatch(localStorage,{schema:1,id:'resume-'+phase,createdAt:1,updatedAt:2,seed:checkpoints.seed,size:checkpoints.size,preferences:{...DEFAULT_PREFS,count:6,humans:6,pace:'turbo'},setup:checkpoints.setup,game:checkpoint.game,activity:['Checkpoint '+phase],tutorial:{version:1,enabled:false,done:[]},attempts:checkpoint.attempts});
  },{checkpoints,checkpoint,phase});
  await page.reload();
  await page.getByRole('button',{name:/Continue journey/}).click();
  const gate=page.getByRole('dialog',{name:'Pass the device'});
  await gate.waitFor();
  assert.equal(await page.getByLabel('Your resources').count(),0,'private hand hidden after reload');
  await gate.getByRole('button',{name:/I'm ready/}).click();
  await gate.waitFor({state:'hidden'});
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('orvane.library.v1')).matches[0].updatedAt>2);
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('orvane.library.v1')).matches[0]);
  assert.deepEqual(saved.game,checkpoint.game,phase+' exact game state');
  assert.deepEqual(saved.attempts,checkpoint.attempts);
  assert.deepEqual(saved.setup,checkpoints.setup);
  await page.getByRole('button',{name:'Pause menu',exact:true}).click();
  await page.getByRole('dialog',{name:'Pause menu'}).getByRole('button',{name:'💾 Save & exit to menu'}).click();
  await page.getByRole('button',{name:/Continue journey/}).click();
  await gate.waitFor();
  assert.equal(await page.getByLabel('Your resources').count(),0);
  await gate.getByRole('button',{name:/I'm ready/}).click();
  await gate.waitFor({state:'hidden'});
  const resumed=await page.evaluate(()=>JSON.parse(localStorage.getItem('orvane.library.v1')).matches[0]);
  assert.deepEqual(resumed.game,checkpoint.game,phase+' save and exit preserves game');
  console.log('Browser resume checkpoint passed:',phase);
  // Return to the main menu before replacing the fixture for the next phase.
  await page.getByRole('button',{name:'Pause menu',exact:true}).click();
  await page.getByRole('dialog',{name:'Pause menu'}).getByRole('button',{name:'💾 Save & exit to menu'}).click();
  await page.getByRole('button',{name:/Continue journey/}).waitFor();
 }
 assert.deepEqual(errors,[]);
}finally{await browser?.close();server.kill();}
