import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
const url='http://127.0.0.1:4178/';
const server=spawn('pnpm',['--filter','@orvane/web','exec','vite','--host','127.0.0.1','--port','4178','--strictPort'],{stdio:'inherit'});
let browser;
try{
 for(let i=0;i<150;i++){try{if((await fetch(url)).ok)break;}catch{}if(i===149)throw Error('Dev server did not start');await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 for(const mode of ['dice','robber']){
  const page=await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'no-preference'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url+'?benchmark3d=1');
  const fixture=await page.evaluate(async ({mode,engineUrl})=>{
   const e=await import(engineUrl),{saveMatch,DEFAULT_PREFS}=await import('/src/persistence.ts');
   const seed='physical-actions',size='standard',board=e.generateBoard(seed,size);
   let setup=e.createSetup(board,3,0);
   while(setup.phase!=='complete')setup=e.applySetup(board,setup,e.chooseSetupAction(board,setup,{difficulty:'hard',random:()=>.5}));
   let game=e.startGame(board,setup,()=>.5);
   if(mode==='robber')game=e.applyGame(board,game,{kind:'roll',playerId:0,dice:[3,4]});
   const targets=board.tiles.filter(t=>t.id!==game.development.robber&&e.robberVictims(board,game,t.id).length===0).map(t=>t.id);
   saveMatch(localStorage,{schema:1,id:mode,createdAt:1,updatedAt:2,seed,size,preferences:{...DEFAULT_PREFS,count:3,humans:1,pace:'normal'},setup,game,activity:[],tutorial:{version:1,enabled:false,done:[]},attempts:{turn:0,count:0}});
   return {targets,robber:game.development.robber};
  },{mode,engineUrl:'/@fs'+process.cwd()+'/packages/engine/src/index.ts'});
  await page.reload();await page.getByRole('button',{name:/Continue journey/}).click();
  const canvas=page.locator('canvas[data-benchmark3d]');await canvas.waitFor({timeout:30000});
  await page.getByLabel('Graphics quality').selectOption('low');
  const rect=await canvas.boundingBox();assert.ok(rect);
  if(mode==='dice'){
   const tray=page.getByRole('button',{name:'Drag to throw dice or click to roll'});
   const start=await tray.boundingBox();assert.ok(start);
   await page.mouse.move(start.x+start.width/2,start.y+start.height/2);await page.mouse.down();
   await page.mouse.move(rect.x+rect.width*.55,rect.y+rect.height*.45,{steps:8});await page.mouse.up();
   await page.waitForFunction(()=>JSON.parse(localStorage.getItem('orvane.library.v1')).matches[0].game.dice!==null);
   await page.waitForFunction(()=>['running','settled'].includes(document.querySelector('canvas')?.dataset.physicalDice),null,{timeout:15000});
   await page.getByLabel(/Dice total/).waitFor({timeout:20000});
  }else{
   const points=await canvas.evaluate(c=>JSON.parse(c.dataset.robberDragPoints));
   const target=await canvas.evaluate((c,ids)=>{
    const r=c.getBoundingClientRect(),p=JSON.parse(c.dataset.robberDragPoints);
    return p.targets.find(t=>ids.includes(t.id)&&document.elementFromPoint(r.left+t.x,r.top+t.y)===c);
   },fixture.targets);
   assert.ok(target,'unobstructed legal robber target');
   let moved=false;
   for(const source of [...points.source].reverse()){
    await page.mouse.move(rect.x+source.x,rect.y+source.y);await page.mouse.down();
    await page.mouse.move(rect.x+target.x,rect.y+target.y,{steps:8});await page.mouse.up();
    try{await page.waitForFunction(id=>JSON.parse(localStorage.getItem('orvane.library.v1')).matches[0].game.development.robber===id,target.id,{timeout:1500});moved=true;break;}catch{}
    await page.getByRole('button',{name:'Reset view'}).click();
   }
   assert.ok(moved,'drag moved robber to legal destination');
   const game=await page.evaluate(()=>JSON.parse(localStorage.getItem('orvane.library.v1')).matches[0].game);
   assert.equal(game.phase,'action');
  }
  assert.deepEqual(errors,[]);console.log('Physical 3D pointer action passed:',mode);await page.close();
 }
}finally{await browser?.close();server.kill();}
