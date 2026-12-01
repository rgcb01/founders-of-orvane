import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
const url='http://127.0.0.1:4178/';
const server=spawn('pnpm',['--filter','@orvane/web','exec','vite','--host','127.0.0.1','--port','4178','--strictPort'],{stdio:'inherit'});
let browser;
try{
 for(let i=0;i<150;i++){try{if((await fetch(url)).ok)break;}catch{}if(i===149)throw Error('Dev server did not start');await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 for(const mode of ['dice','robber','road','settlement','city']){
  const building=['road','settlement','city'].includes(mode);
  const page=await browser.newPage({viewport:{width:1366,height:768},reducedMotion:building?'reduce':'no-preference'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url+'?benchmark3d=1');
  const fixture=await page.evaluate(async ({mode,engineUrl})=>{
   const e=await import(engineUrl),{saveMatch,DEFAULT_PREFS}=await import('/src/persistence.ts');
   const seed='physical-actions',size='standard',board=e.generateBoard(seed,size);
   let setup=e.createSetup(board,3,0);
   while(setup.phase!=='complete')setup=e.applySetup(board,setup,e.chooseSetupAction(board,setup,{difficulty:'hard',random:()=>.5}));
   let game=e.startGame(board,setup,()=>.5);
   if(mode==='robber')game=e.applyGame(board,game,{kind:'roll',playerId:0,dice:[3,4]});
   const building=['road','settlement','city'].includes(mode);
   if(building){
    game=e.applyGame(board,game,{kind:'roll',playerId:0,dice:[1,1]});
    // Fund the fixture from the finite bank, not by creating resources.
    for(const k of e.RESOURCES){game.bank[k]+=game.players[0].resources[k]-5;game.players[0].resources[k]=5;}
    // A paid settlement needs a connected, distance-legal empty vertex.
    // Extend the actual road network with legal engine actions if necessary.
    if(mode==='settlement'){
     function findSite(state,depth){
      if(e.legalBuilds(board,state,'settlement').length)return state;
      if(!depth)return null;
      for(const id of e.legalBuilds(board,state,'road')){
       const next=e.applyGame(board,state,{kind:'build',playerId:0,build:'road',id});
       const found=findSite(next,depth-1);if(found)return found;
      }
      return null;
     }
     game=findSite(game,3);
     if(!game)throw Error('No legal settlement fixture');
    }
    if(!e.legalBuilds(board,game,mode).length)throw Error('No legal '+mode+' fixture');
   }
   const targets=board.tiles.filter(t=>t.id!==game.development.robber&&e.robberVictims(board,game,t.id).length===0).map(t=>t.id);
   saveMatch(localStorage,{schema:1,id:mode,createdAt:1,updatedAt:2,seed,size,preferences:{...DEFAULT_PREFS,count:3,humans:1,pace:'normal'},setup,game,activity:[],tutorial:{version:1,enabled:false,done:[]},attempts:{turn:0,count:0}});
   return {targets,robber:game.development.robber,legal:building?e.legalBuilds(board,game,mode):[],cost:building?e.COSTS[mode]:null};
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
  }else if(building){
   const readGame=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('orvane.library.v1')).matches[0].game);
   const before=await readGame();
   const reserve=page.getByRole('region',{name:'Construction pieces'});
   const label=mode[0].toUpperCase()+mode.slice(1);
   const button=reserve.getByRole('button',{name:new RegExp('Place '+label)});
   assert.ok(await button.isEnabled(),mode+' is available');
   await button.click();
   const key=mode==='road'?'legalEdges':'legalVertices';
   await page.waitForFunction(({key,ids})=>{
    const c=document.querySelector('canvas[data-benchmark3d]');
    return JSON.parse(c?.dataset[key]??'[]').some(p=>ids.includes(p.id));
   },{key,ids:fixture.legal});
   const target=await canvas.evaluate((c,{key,ids})=>{
    const r=c.getBoundingClientRect();
    return JSON.parse(c.dataset[key]).find(p=>ids.includes(p.id)&&document.elementFromPoint(r.left+p.x,r.top+p.y)===c);
   },{key,ids:fixture.legal});
   assert.ok(target,'unobstructed legal '+mode+' target');
   const drag=async(x,y)=>{
    const origin=await button.boundingBox();assert.ok(origin);
    await page.mouse.move(origin.x+origin.width/2,origin.y+origin.height/2);await page.mouse.down();
    await page.mouse.move(x,y,{steps:12});await page.mouse.up();
   };
   // A drop outside the board must neither spend resources nor place a piece.
   await drag(5,5);
   assert.deepEqual(await readGame(),before,'invalid drop leaves game unchanged');
   const boardRect=await canvas.boundingBox();assert.ok(boardRect);
   await drag(boardRect.x+target.x,boardRect.y+target.y);
   await page.waitForFunction(({mode,id})=>{
    const g=JSON.parse(localStorage.getItem('orvane.library.v1')).matches[0].game;
    return mode==='road'?g.roads.some(p=>p.edgeId===id&&p.playerId===0):g.settlements.some(p=>p.vertexId===id&&p.playerId===0&&p.kind===mode);
   },{mode,id:target.id});
   const after=await readGame();
   assert.equal(after.phase,'action');
   assert.equal(after.roads.length,before.roads.length+(mode==='road'?1:0));
   assert.equal(after.settlements.length,before.settlements.length+(mode==='settlement'?1:0));
   for(const [k,cost] of Object.entries(fixture.cost)){
    assert.equal(after.players[0].resources[k],before.players[0].resources[k]-cost,mode+' pays '+k+' once');
    assert.equal(after.bank[k],before.bank[k]+cost,mode+' returns '+k+' to bank');
   }
   assert.deepEqual(after.players.slice(1),before.players.slice(1),'opponents unchanged');
   await page.reload();await page.getByRole('button',{name:/Continue journey/}).click();
   await canvas.waitFor({timeout:30000});
   assert.deepEqual(await readGame(),after,'construction survives reload');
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
