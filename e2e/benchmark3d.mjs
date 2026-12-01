import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {chromium,devices} from 'playwright';
const url='http://127.0.0.1:4175/';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const server=spawn('pnpm',['--filter','@orvane/web','exec','vite','preview','--host','127.0.0.1','--port','4175','--strictPort'],{stdio:'inherit'});
const quick=process.argv.includes('--quick');
const baselinePath=process.argv.find(a=>a.startsWith('--baseline='))?.slice(11);
const quantile=(values,p)=>{const sorted=[...values].sort((a,b)=>a-b);return sorted.length?sorted[Math.max(0,Math.ceil(sorted.length*p)-1)]:null;};
// Chromium process metrics cover the page's JS heap and renderer tasks, not GPU memory.
async function processMetrics(session){
 const {metrics}=await session.send('Performance.getMetrics');
 const values=Object.fromEntries(metrics.map(({name,value})=>[name,value]));
 return {heapUsedBytes:values.JSHeapUsedSize??null,heapTotalBytes:values.JSHeapTotalSize??null,taskSeconds:values.TaskDuration??null,scriptSeconds:values.ScriptDuration??null};
}
function processDelta(before,after,seconds){
 return {...after,heapDeltaBytes:before.heapUsedBytes===null||after.heapUsedBytes===null?null:after.heapUsedBytes-before.heapUsedBytes,rendererTaskFraction:before.taskSeconds===null||after.taskSeconds===null?null:Math.max(0,after.taskSeconds-before.taskSeconds)/seconds,scriptFraction:before.scriptSeconds===null||after.scriptSeconds===null?null:Math.max(0,after.scriptSeconds-before.scriptSeconds)/seconds};
}
async function displayWindow(page,ms){
 return page.evaluate(ms=>new Promise(resolve=>{
  const start=performance.now(),gaps=[];let last=start;
  const sample=now=>{
   gaps.push(Math.max(0,now-last));last=now;
   if(now-start>=ms){
    const sorted=[...gaps].sort((a,b)=>a-b),pick=p=>sorted[Math.max(0,Math.ceil(sorted.length*p)-1)];
    resolve({callbacks:gaps.length,fps:gaps.length*1000/(now-start),p50GapMs:pick(.5),p95GapMs:pick(.95),maxGapMs:sorted.at(-1),over33ms:gaps.filter(v=>v>33.34).length,over50ms:gaps.filter(v=>v>50).length});
   }else requestAnimationFrame(sample);
  };
  requestAnimationFrame(sample);
 }),ms);
}
let browser;
try{
 let ready=false;for(let i=0;i<100;i++){try{if((await fetch(url)).ok){ready=true;break;}}catch{}await sleep(100);}assert.ok(ready,'preview server ready');
 browser=await chromium.launch({args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const cases=[];
 const device=devices['iPhone 15 Pro Max']??devices['iPhone 13 Pro Max'];
 const profiles=quick?[['desktop',{viewport:{width:1366,height:768},deviceScaleFactor:1}]]:[['desktop',{viewport:{width:1366,height:768},deviceScaleFactor:1}],['phone-portrait',device],['phone-landscape',devices['iPhone 13 Pro Max landscape']]];
 for(const [profile,options] of profiles)for(const players of (quick?[3,6]:[3,4,5,6])){
  const ctx=await browser.newContext(options);
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const cdp=await ctx.newCDPSession(page);await cdp.send('Performance.enable');
  try{
   await page.goto(url+'?benchmark3d=1');
   await page.getByRole('button',{name:/New game/}).first().click();
   await page.getByRole('button',{name:players+' players',exact:true}).click();
   await page.getByLabel('Humans').selectOption(String(players));
   await page.getByLabel('Map seed').fill('orvane-benchmark-v1');
   await page.getByRole('button',{name:'Generate',exact:true}).click();
   await page.getByLabel('Bot pace').first().selectOption('normal');
   await page.getByRole('button',{name:'Start setup',exact:true}).click();
   const gate=page.getByRole('dialog',{name:'Pass the device'});
   if(await gate.isVisible())await gate.getByRole('button',{name:/I'm ready/}).click();
   const canvas=page.locator('canvas[data-benchmark3d]');await canvas.waitFor({timeout:30000});
   const coach=page.getByRole('complementary',{name:'Interactive tutorial'});
   if(await coach.isVisible())await coach.getByRole('button',{name:'Hide tutorial'}).click();
   const snap=()=>canvas.evaluate(c=>({stats:JSON.parse(c.dataset.benchmark3d),counts:JSON.parse(c.dataset.renderCounts),ambientState:c.dataset.ambientState,targetFps:Number(c.dataset.targetFps),shadows:c.dataset.shadows==='true',tokenCache:JSON.parse(c.dataset.staticCache),resolution:JSON.parse(c.dataset.resolution),terrain:c.dataset.terrainBatchMetrics?JSON.parse(c.dataset.terrainBatchMetrics):null}));
   for(const quality of (quick?(players===6?['low','high','auto']:['low','high']):['low','medium','high','auto'])){
    await page.getByLabel('Graphics quality').selectOption(quality);
    await sleep(500);
    const adaptation=[];
    if(quality==='auto'){
     // Slow software WebGL may need several seconds per 30-frame sample window.
     // Track actual transitions rather than assuming a four-second warm-up settles quality.
     const deadline=Date.now()+25000;
     do{const checkpoint=await snap();adaptation.push({elapsedMs:25000-(deadline-Date.now()),ratio:checkpoint.resolution.ratio,shadows:checkpoint.shadows,ambientFrames:checkpoint.counts.ambientFrames});if(!checkpoint.shadows)break;await sleep(1000);}while(Date.now()<deadline);
    }
    const before=await snap(),start=performance.now();
    const windowMs=quality==='auto'?4000:quick?1000:3000;
    // Measure actual compositor callback cadence independently of submitted scene frames.
    const processBefore=await processMetrics(cdp);
    const display=await displayWindow(page,windowMs);
    const processAfter=await processMetrics(cdp);
    const after=await snap(),duration=(performance.now()-start)/1000;
    const frameDelta=after.counts.frames-before.counts.frames;
    const ambientDelta=after.counts.ambientFrames-before.counts.ambientFrames;
    assert.ok(frameDelta>=0&&ambientDelta>=0);
    if(quality==='low'){assert.equal(ambientDelta,0,'low quality idle has no ambient frames');assert.equal(after.targetFps,0);}
    else {assert.ok(ambientDelta>0,'ambient animation active');assert.equal(after.targetFps,60,'active quality targets 60 FPS');}
    const sampleCount=Math.min(frameDelta,after.stats.samples.length);
    const ambientSamples=(sampleCount?after.stats.samples.slice(-sampleCount):[]).filter(s=>s.ambient);
    // Warm the camera path before recording, then measure each submission separately.
    const zoomButton=i=>page.getByRole('button',{name:i%2?'Zoom out':'Zoom in',exact:true});
    for(let i=0;i<4;i++)await zoomButton(i).click();
    const interactive=[],eventToRender=[];
    const n=quick?24:40;
    for(let i=0;i<n;i++){
     const result=await zoomButton(i).evaluate(el=>{
      const canvas=document.querySelector('canvas[data-benchmark3d]');
      const before=JSON.parse(canvas.dataset.renderCounts).frames,t=performance.now();
      el.click();
      const end=performance.now(),stats=JSON.parse(canvas.dataset.benchmark3d);
      if(stats.frames!==before+1)throw Error('Expected one synchronous toolbar frame');
      return {sample:stats.samples.at(-1),elapsed:end-t};
     });
     assert.ok(!result.sample.ambient);interactive.push(result.sample);eventToRender.push(result.elapsed);
     await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())));
    }
    const end=await snap();
    // Separately measure burst input: 20 events in one browser task, one queued frame.
    const burst=await canvas.evaluate(async c=>{
     const before=JSON.parse(c.dataset.renderCounts).frames,start=performance.now();
     for(let i=0;i<20;i++)c.dispatchEvent(new WheelEvent('wheel',{deltaY:i%2?10:-10,bubbles:true,cancelable:true}));
     const synchronousFrames=JSON.parse(c.dataset.renderCounts).frames-before;
     await new Promise(resolve=>requestAnimationFrame(()=>resolve()));
     return {events:20,synchronousFrames,frames:JSON.parse(c.dataset.renderCounts).frames-before,elapsedMs:performance.now()-start};
    });
    assert.equal(burst.synchronousFrames,0,'wheel burst should not render synchronously');
    assert.equal(burst.frames,1,'wheel burst should render once');
    const last=end.stats.samples.at(-1);
    const item={profile,players,quality,targetFps:end.targetFps,display,process:processDelta(processBefore,processAfter,duration),adaptation,shadowsBefore:before.shadows,shadowsAfter:after.shadows,tiles:end.stats.tiles,ambientFps:ambientDelta/duration,idleFrames:frameDelta,idleShadowUpdates:after.counts.shadowUpdates-before.counts.shadowUpdates,ambientCpuP50Ms:quantile(ambientSamples.map(s=>s.ms),.5),ambientCpuP95Ms:quantile(ambientSamples.map(s=>s.ms),.95),interactionCpuP50Ms:quantile(interactive.map(s=>s.ms),.5),interactionCpuP95Ms:quantile(interactive.map(s=>s.ms),.95),interactionCpuMaxMs:Math.max(...interactive.map(s=>s.ms)),interactionSamples:interactive.length,eventToRenderP95Ms:quantile(eventToRender,.95),interactionOver50Ms:interactive.filter(s=>s.ms>50).length,burst,interactionRawMs:interactive.map(s=>s.ms),drawCalls:last.drawCalls,triangles:last.triangles,geometries:end.stats.geometries,textures:end.stats.textures,pixelRatio:end.stats.pixelRatio,bufferWidth:end.stats.bufferWidth,bufferHeight:end.stats.bufferHeight,terrain:end.terrain,tokens:{count:end.tokenCache.numberTokens,batches:end.tokenCache.tokenBatches,avoidedDrawCalls:end.tokenCache.tokenDrawCallsAvoided}};
    cases.push(item);console.log(JSON.stringify(item));
   }
   assert.deepEqual(errors,[]);
  }finally{await ctx.close();}
 }
 // Additional fixed-workload renderer stress cases. No game state is mutated.
 const stressCases=[];
 for(const [level,requested] of Object.entries({early:[12,12,0],mid:[35,18,6],late:[60,20,18],max:[90,30,24]})){
  const ctx=await browser.newContext({viewport:{width:1366,height:768},deviceScaleFactor:1});
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const cdp=await ctx.newCDPSession(page);await cdp.send('Performance.enable');
  try{
   await page.goto(url+'?benchmark3d=1&stress3d='+level);
   await page.getByRole('button',{name:/New game/}).first().click();
   await page.getByRole('button',{name:'6 players',exact:true}).click();
   await page.getByLabel('Humans').selectOption('6');
   await page.getByLabel('Map seed').fill('orvane-benchmark-v1');
   await page.getByRole('button',{name:'Generate',exact:true}).click();
   await page.getByRole('button',{name:'Start setup',exact:true}).click();
   const gate=page.getByRole('dialog',{name:'Pass the device'});if(await gate.isVisible())await gate.getByRole('button',{name:/I'm ready/}).click();
   const canvas=page.locator('canvas[data-benchmark3d][data-stress3d]');await canvas.waitFor({timeout:30000});
   const coach=page.getByRole('complementary',{name:'Interactive tutorial'});if(await coach.isVisible())await coach.getByRole('button',{name:'Hide tutorial'}).click();
   await page.getByLabel('Graphics quality').selectOption('high');
   const snap=()=>canvas.evaluate(c=>({load:JSON.parse(c.dataset.stress3d),stats:JSON.parse(c.dataset.benchmark3d),counts:JSON.parse(c.dataset.renderCounts)}));
   await sleep(500);const before=await snap(),processBefore=await processMetrics(cdp),start=performance.now();const display=await displayWindow(page,quick?1500:3000);const processAfter=await processMetrics(cdp),after=await snap(),seconds=(performance.now()-start)/1000;
   const n=Math.min(after.counts.frames-before.counts.frames,after.stats.samples.length);
   const samples=(n?after.stats.samples.slice(-n):[]).filter(x=>x.ambient);
   assert.equal(after.load.level,level);assert.deepEqual([after.load.roads,after.load.settlements,after.load.cities],requested,'extended board supports requested synthetic load');
   assert.ok(samples.length>0,'stress ambient frames');
   const zoom=page.getByRole('button',{name:'Zoom in',exact:true});await zoom.click();const end=await snap();
   const last=end.stats.samples.at(-1);
   const row={level,...after.load,display,process:processDelta(processBefore,processAfter,seconds),drawCalls:last.drawCalls,triangles:last.triangles,geometries:end.stats.geometries,textures:end.stats.textures,ambientFps:(after.counts.ambientFrames-before.counts.ambientFrames)/seconds,ambientCpuP50Ms:quantile(samples.map(s=>s.ms),.5),ambientCpuP95Ms:quantile(samples.map(s=>s.ms),.95)};
   assert.ok(row.drawCalls<=120,'settled board draw call budget');
   assert.deepEqual(errors,[]);stressCases.push(row);console.log('STRESS3D '+JSON.stringify(row));
   // Restore the initial framing after the zoom interaction measurement.
   await page.getByRole('button',{name:'Zoom out',exact:true}).click();
   const pose=await canvas.evaluate(c=>JSON.parse(c.dataset.cameraPose));
   assert.ok(Math.abs(pose.zoom-1)<1e-6,'visual reference uses default camera zoom');
   await mkdir('artifacts/benchmark3d',{recursive:true});await page.screenshot({path:'artifacts/benchmark3d/stress-'+level+'.png'});
  }finally{await ctx.close();}
 }
 const report={stressCases,schema:2,commit:process.env.GITHUB_SHA??null,renderer:'Chromium SwiftShader software WebGL',browser:browser.version(),platform:process.platform,quick,seed:'orvane-benchmark-v1',notes:'CPU submission times, not GPU timings; geometry and texture counts, not GPU bytes. JS heap and renderer task/script fractions are Chromium CDP page metrics, not total process memory or system CPU utilization. Display gaps are requestAnimationFrame callback intervals, not GPU presentation timings. Phone profiles emulate viewport/DPR, not physical hardware. Initial setup plus synthetic settled construction workloads; not a long legal match. Schema 2 uses nearest-rank percentiles and isolated warmed toolbar submissions; not directly comparable to schema 1 latency.',cases};
 if(baselinePath){const baseline=JSON.parse(await readFile(baselinePath,'utf8'));assert.equal(baseline.schema,report.schema);assert.equal(baseline.renderer,report.renderer);assert.equal(baseline.seed,report.seed);const keys=['ambientFps','interactionCpuP95Ms','drawCalls','triangles','geometries','textures'];report.comparison=cases.map(row=>{const old=baseline.cases.find(c=>c.profile===row.profile&&c.players===row.players&&c.quality===row.quality);return {profile:row.profile,players:row.players,quality:row.quality,delta:old?Object.fromEntries(keys.map(k=>[k,Number.isFinite(row[k])&&Number.isFinite(old[k])?row[k]-old[k]:null])):null};});}
 await mkdir('artifacts/benchmark3d',{recursive:true});await writeFile('artifacts/benchmark3d/results.json',JSON.stringify(report,null,2));
}finally{await browser?.close();server.kill();}
