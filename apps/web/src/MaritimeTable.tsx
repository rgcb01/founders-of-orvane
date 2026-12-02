import {useEffect,useLayoutEffect,useMemo,useState,useRef,type PointerEvent,type KeyboardEvent} from 'react';
import {generateMaritimeScenarioBoard,initialPirateTile,pirateBlockedEdges,tilePosition,vertexPosition,createMaritimeSetup,applyMaritimeSetup,maritimeSetupSites,startMaritimeMatch,applyMaritimeMatch,maritimeLandBoard,maritimeRoadSites,maritimeFreeRouteSites,maritimePlayerScore,MARITIME_VICTORY_TARGET,legalIslandSettlements,legalIslandCities,legalShipBuilds,legalShipMoveTargets,movableShips,legalPirateTiles,pirateVictims,robberVictims,activePlayer,decisionPlayer,rollDice,chooseFirstPlayer,remainingShips,type ArchipelagoBoard,type PlayerCount,type Difficulty,type MaritimeMatchAction,type MaritimeSetupAction} from '@orvane/engine';
import {readMaritimeLibrary,saveMaritimeMatch,removeMaritimeMatch,MARITIME_SCENARIO_ID,type MaritimeSavedMatch} from './maritimePersistence';
import {readPreferences,DEFAULT_PREFS} from './persistence';
import {TradePanel} from './TradePanel';
import {DevelopmentPanel} from './DevelopmentPanel';
import {ResourceHand} from './GameUI';
import {BuildingArt,RoadArt,RobberArt,HarborArt} from './PieceArt';
import {TerrainArt,TERRAIN_COLORS} from './TerrainArt';
import {needsHandoff} from './privateHandoff';
import {clampZoom,clampPan,worldAt,panAroundWorld,dragPan,nearestVertex,nearestEdge,type Point,type Bounds} from './touchCamera';
import {BoardScene3D,type BoardCameraControls} from './BoardScene3D';
import type {DiceImpulse} from './PhysicalDice';
import {maritimeSceneBoard} from './maritimeSceneBoard';
import {BotClient} from './botClient';
import './maritime-table.css';

type Piece='settlement'|'city'|'road'|'ship';
type Mode=Piece|'move'|'threat';
const R=32;
const point=(v:{x:number;y:number})=>vertexPosition(v,R);
const costs:Record<Piece,string>={settlement:'🌲 🐑 🌾 🧱',road:'🌲 🧱',ship:'🌲 🐑',city:'🌾🌾 ⛰️⛰️⛰️'};
const names:Record<Piece,string>={settlement:'Settlement',city:'City',road:'Road',ship:'Ship'};
function ShipPiece({x,y,angle,color,pirate=false}:{x:number;y:number;angle:number;color:string;pirate?:boolean}){
 return <g transform={`translate(${x} ${y}) rotate(${angle})`} pointerEvents="none"><path d="M-19 -5 L17 -5 L12 7 L-12 7Z" fill={pirate?'#28252b':color} stroke="#20272a" strokeWidth="2"/><path d="M-2 -14 V4" stroke="#392d24" strokeWidth="2"/><path d="M0 -13 L12 0 H0Z M-4 -11 L-13 0 H-4Z" fill={pirate?'#33323b':'#f2e2b9'} stroke="#b3a27e" strokeWidth=".6"/></g>;
}
function MaritimeBoard({board,match,sites,mode,onSite,source,preview,zoom,pan,onCamera}:{board:ArchipelagoBoard;match:MaritimeSavedMatch;sites:Set<string>;mode:Mode;onSite:(id:string)=>void;source:string|null;preview:string|null;zoom:number;pan:Point;onCamera:(z:number,p:Point)=>void}){
 const state=match.game??match.setup;
 const coords=new Map(board.vertices.map(v=>[v.id,point(v)]));
 const ps=[...coords.values()],minX=Math.min(...ps.map(p=>p.x))-18,minY=Math.min(...ps.map(p=>p.y))-18,maxX=Math.max(...ps.map(p=>p.x))+18,maxY=Math.max(...ps.map(p=>p.y))+18;
 const bounds:Bounds={x:minX,y:minY,w:maxX-minX,h:maxY-minY};
 const svg=useRef<SVGSVGElement>(null);
 const gesture=useRef<{id:number;start:Point;pan:Point;moving:boolean}|null>(null);
 const suppress=useRef(false);
 useEffect(()=>{
  const el=svg.current;if(!el)return;
  const wheel=(e:WheelEvent)=>{e.preventDefault();const rect=el.getBoundingClientRect(),at={x:e.clientX,y:e.clientY},z=clampZoom(zoom*Math.exp(-e.deltaY*.0015));onCamera(z,panAroundWorld(bounds,rect,worldAt(bounds,rect,zoom,pan,at),at,z));};
  el.addEventListener('wheel',wheel,{passive:false});return()=>el.removeEventListener('wheel',wheel);
 },[zoom,pan.x,pan.y,minX,minY,maxX,maxY,onCamera]);
 const colors=new Map(state.players.map(p=>[p.id,p.color]));
 const pirate=match.game?.pirateTile??initialPirateTile(board);
 const blocked=pirateBlockedEdges(board,pirate);
 const ports=useMemo(()=>maritimeLandBoard(board).harbors,[board]);
 const tileSites=mode==='threat',vertexSites=mode==='settlement'||mode==='city';
 const props=(id:string)=>({role:'button',tabIndex:0,'aria-label':'Place or select '+id,'data-sea-site':id,onClick:()=>{if(!suppress.current)onSite(id);},onKeyDown:(e:KeyboardEvent)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSite(id);}}});
 return <svg ref={svg} className="seas-map" data-maritime-board viewBox={`${bounds.x+bounds.w/2+pan.x-bounds.w/zoom/2} ${bounds.y+bounds.h/2+pan.y-bounds.h/zoom/2} ${bounds.w/zoom} ${bounds.h/zoom}`} aria-label="Uncharted Seas board"
 onPointerDown={e=>{if(e.button!==0&&e.button!==1)return;suppress.current=false;gesture.current={id:e.pointerId,start:{x:e.clientX,y:e.clientY},pan,moving:false};}}
 onPointerMove={e=>{const g=gesture.current;if(!g||g.id!==e.pointerId)return;if(!g.moving&&Math.hypot(e.clientX-g.start.x,e.clientY-g.start.y)>6){g.moving=true;suppress.current=true;e.currentTarget.setPointerCapture(e.pointerId);}if(g.moving)onCamera(zoom,dragPan(bounds,e.currentTarget.getBoundingClientRect(),zoom,g.pan,g.start,{x:e.clientX,y:e.clientY}));}}
 onPointerUp={()=>{gesture.current=null;}} onPointerCancel={()=>{gesture.current=null;suppress.current=true;}} onLostPointerCapture={()=>{gesture.current=null;}}>
  {board.tiles.map(t=>{const p=tilePosition(t,R),hex=t.vertices.map(id=>{const v=coords.get(id)!;return v.x+','+v.y;}).join(' '),legal=tileSites&&sites.has(t.id);return <g key={t.id} {...(legal?props(t.id):{})} className={legal?'seas-target':''}><polygon points={hex} fill={t.terrain==='sea'?'#316a80':TERRAIN_COLORS[t.terrain]} stroke={legal?'#f7df89':t.terrain==='sea'?'#407f93':'#ccb483'} strokeWidth={legal?2.5:1.2}/>{t.terrain==='sea'?<path d={`M${p.x-10} ${p.y+3}q5 -4 10 0t10 0`} stroke="#74a9b7" opacity=".45" fill="none" pointerEvents="none"/>:<g pointerEvents="none"><TerrainArt terrain={t.terrain} p={{x:p.x,y:p.y-5}}/>{t.number!==null&&<g><circle cx={p.x} cy={p.y+13} r="9" fill="#f4dfb3"/><text x={p.x} y={p.y+16} textAnchor="middle" fontSize="10" fontWeight="bold" fill={t.number===6||t.number===8?'#ae352b':'#222'}>{t.number}</text></g>}</g>}{pirate===t.id&&<ShipPiece x={p.x} y={p.y} angle={0} color="#222" pirate/>}{match.game?.development.robber===t.id&&<g pointerEvents="none"><RobberArt p={p} styleId="classic"/></g>}</g>;})}
  {ports.map(h=>{const e=board.edges.find(x=>x.id===h.edgeId)!,a=coords.get(e.a)!,b=coords.get(e.b)!,p={x:(a.x+b.x)/2,y:(a.y+b.y)/2};return <g key={h.edgeId} pointerEvents="none"><HarborArt a={a} b={b} p={p} angle={Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI} resource={h.resource} rate={h.rate}/></g>;})}
  {board.edges.filter(e=>blocked.has(e.id)).map(e=>{const a=coords.get(e.a)!,b=coords.get(e.b)!;return <line key={e.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#d96551" strokeWidth="2.5" strokeDasharray="3 3" pointerEvents="none"/>;})}
  {state.roads.map(r=><g key={r.edgeId} pointerEvents="none">{(()=>{const e=board.edges.find(x=>x.id===r.edgeId)!;return <RoadArt a={coords.get(e.a)!} b={coords.get(e.b)!} color={colors.get(r.playerId)!} styleId="classic"/>;})()}</g>)}
  {state.ships.map(s=>{const e=board.edges.find(x=>x.id===s.edgeId)!,a=coords.get(e.a)!,b=coords.get(e.b)!;return <ShipPiece key={s.edgeId} x={(a.x+b.x)/2} y={(a.y+b.y)/2} angle={Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI} color={colors.get(s.playerId)!}/>;})}
  {state.settlements.map(b=><g key={b.vertexId} pointerEvents="none"><BuildingArt p={coords.get(b.vertexId)!} city={'kind'in b&&b.kind==='city'} color={colors.get(b.playerId)!} styleId="classic"/></g>)}
  {!tileSites&&!vertexSites&&board.edges.filter(e=>sites.has(e.id)||e.id===source).map(e=>{const a=coords.get(e.a)!,b=coords.get(e.b)!;return <g key={e.id} {...props(e.id)} className="seas-target"><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth="16"/><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={e.id===preview?'#fff':e.id===source?'#fff':'#f9dd87'} strokeWidth={e.id===preview?6:3} strokeDasharray="4 3" pointerEvents="none"/></g>;})}
  {vertexSites&&board.vertices.filter(v=>sites.has(v.id)).map(v=>{const p=coords.get(v.id)!;return <circle key={v.id} {...props(v.id)} className="seas-target" cx={p.x} cy={p.y} r={v.id===preview?10:7} fill={v.id===preview?"#fff":"#f9dd87"} stroke="#604d28" strokeWidth="1.5"/>;})}
 </svg>;
}
export function MaritimeTable({onBack}:{onBack:()=>void}){
 const [prefs,setPrefs]=useState(()=>{try{return {...readPreferences(localStorage)};}catch{return {...DEFAULT_PREFS};}});
 const [seed,setSeed]=useState(()=>crypto.randomUUID().slice(0,12));
 const [match,setMatch]=useState<MaritimeSavedMatch|null>(null);
 const [library,setLibrary]=useState(()=>{try{return readMaritimeLibrary(localStorage);}catch{return {schema:1 as const,matches:[]};}});
 const [error,setError]=useState(''),[saveError,setSaveError]=useState('');
 const [mode,setMode]=useState<Mode>('settlement'),[source,setSource]=useState<string|null>(null),[threat,setThreat]=useState<string|null>(null),[victim,setVictim]=useState<number|null>(null);
 const [panel,setPanel]=useState<'trade'|'cards'|null>(null),[paused,setPaused]=useState(false),[ready,setReady]=useState<number|null>(null);
 const drag=useRef<{id:number;x:number;y:number;kind:Piece}|null>(null);
 const [ghost,setGhost]=useState<{x:number;y:number;kind:Piece;target:string|null}|null>(null);
 const [render3D,setRender3D]=useState(true),[webglFailed,setWebglFailed]=useState(false);
 const camera3D=useRef<BoardCameraControls|null>(null);
 const active3D=render3D&&!webglFailed;
 const botClient=useRef<BotClient|null>(null);
 useEffect(()=>()=>{botClient.current?.dispose();botClient.current=null;},[]);
 const [hidden,setHidden]=useState(()=>document.hidden);
 useEffect(()=>{const change=()=>setHidden(document.hidden);document.addEventListener('visibilitychange',change);return()=>document.removeEventListener('visibilitychange',change);},[]);
 const [rolling,setRolling]=useState<{id:number;values:[number,number];impulse?:DiceImpulse}|null>(null);
 const rollSequence=useRef(0);
 const rollGesture=useRef<{id:number;x:number;y:number}|null>(null);
 const finishRoll=(id:number)=>setRolling(v=>v?.id===id?null:v);
 useEffect(()=>{if(!rolling)return;if(!active3D){finishRoll(rolling.id);return;}const timer=window.setTimeout(()=>finishRoll(rolling.id),6500);return()=>window.clearTimeout(timer);},[rolling,active3D]);
 const [zoom,setZoom]=useState(1),[pan,setPan]=useState<Point>({x:0,y:0});
 const [journal,setJournal]=useState(false),[menu,setMenu]=useState(false);
 const onCamera=(z:number,p:Point)=>{setZoom(z);if(board){const ps=board.vertices.map(point),xs=ps.map(p=>p.x),ys=ps.map(p=>p.y);setPan(clampPan({x:Math.min(...xs)-18,y:Math.min(...ys)-18,w:Math.max(...xs)-Math.min(...xs)+36,h:Math.max(...ys)-Math.min(...ys)+36},z,p));}else setPan(p);};
 const fit=()=>{onCamera(1,{x:0,y:0});camera3D.current?.reset();};
 const suppressBuildClick=useRef(false);
 const board=useMemo(()=>match?generateMaritimeScenarioBoard(MARITIME_SCENARIO_ID,match.seed,match.size):null,[match?.seed,match?.size]);
 const land=useMemo(()=>board?maritimeLandBoard(board):null,[board]);
 const sceneBoard=useMemo(()=>board?maritimeSceneBoard(board):null,[board]);
 const game=match?.game??null,setup=match?.setup;
 const decision=game?decisionPlayer(game):setup?activePlayer(setup):null;
 const humans=match?.preferences.humans??prefs.humans;
 const human=decision!==null&&decision<humans,waiting=needsHandoff(humans,decision,ready);
 const canAct=human&&!waiting&&!paused&&!menu&&!rolling;
 const players=game?.players??setup?.players??[];
 const current=players.find(p=>p.id===decision);
 useEffect(()=>{
  const controls=camera3D.current;if(!active3D||!controls)return;
  controls.previewPiece(canAct&&current&&ghost?.target?{kind:ghost.kind,id:ghost.target,color:current.color}:null);
  return()=>controls.previewPiece(null);
 },[active3D,canAct,current?.color,ghost?.kind,ghost?.target,match]);
 const update=(next:MaritimeSavedMatch)=>{setMatch({...next,updatedAt:Date.now()});setError('');setThreat(null);setVictim(null);setSource(null);};
 const applySetupAction=(action:MaritimeSetupAction)=>{
  if(!match||!board)throw Error('No match');
  const next=applyMaritimeSetup(board,match.setup,action);
  update({...match,setup:next,game:next.phase==='complete'?startMaritimeMatch(board,next):null,activity:[`Player ${action.playerId+1} placed ${action.kind}`,...match.activity].slice(0,24)});
 };
 const applyAction=(action:MaritimeMatchAction,impulse?:DiceImpulse)=>{
  if(!match||!board||!game)throw Error('No match');
  const next=applyMaritimeMatch(board,game,action);
  if(action.kind==='roll'&&active3D&&match.preferences.pace!=='turbo'&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){setPanel(null);setRolling({id:++rollSequence.current,values:action.dice,impulse});}
  const attempts=next.turn!==game.turn?{turn:next.turn,count:0}:{turn:next.turn,count:match.attempts.count+(action.kind==='offer'||action.kind==='counter'?1:0)};
  update({...match,game:next,attempts,activity:[`Player ${action.playerId+1}: ${action.kind}`,...match.activity].slice(0,24)});
 };
 const safe=(fn:()=>void)=>{try{fn();}catch(e){setError(e instanceof Error?e.message:'Invalid action');}};
 useLayoutEffect(()=>{if(!match)return;try{setLibrary(saveMaritimeMatch(localStorage,match));setSaveError('');}catch(e){setSaveError(e instanceof Error?e.message:'Unable to save');}},[match]);
 useEffect(()=>{try{setLibrary(readMaritimeLibrary(localStorage));}catch(e){setSaveError(e instanceof Error?e.message:'Unable to read saves');}},[]);
 useEffect(()=>{setReady(null);setSource(null);setThreat(null);setPanel(null);drag.current=null;setGhost(null);},[decision]);
 useEffect(()=>{fit();setMenu(false);setJournal(false);},[match?.id]);
 useEffect(()=>{const key=(e:globalThis.KeyboardEvent)=>{if(e.key==='Escape'&&match){setPanel(null);setJournal(false);setMenu(v=>!v);}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[match?.id]);
 useEffect(()=>{
  if(!match||!board||decision===null||human||paused||menu||error||rolling||hidden)return;
  let cancelled=false,started=false;
  const client=botClient.current??(botClient.current=new BotClient());
  const timer=window.setTimeout(async()=>{
   started=true;
   try{
    if(game){
     const answer=await client.request({kind:'maritime-game',board,state:game,difficulty:match.preferences.difficulty,offers:match.attempts.turn===game.turn?match.attempts.count:0});
     if(cancelled)return;
     if(answer.kind!=='maritime-game'||!answer.action)throw Error('Bot has no legal action');
     applyAction(answer.action);
    }else{
     const answer=await client.request({kind:'maritime-setup',board,state:match.setup,difficulty:match.preferences.difficulty});
     if(cancelled)return;
     if(answer.kind!=='maritime-setup'||!answer.action)throw Error('Bot has no legal setup');
     applySetupAction(answer.action);
    }
   }catch(e){if(!cancelled)setError(e instanceof Error?e.message:'Bot action failed');}
  },match.preferences.pace==='turbo'?30:match.preferences.pace==='normal'?250:650);
  return()=>{cancelled=true;window.clearTimeout(timer);if(started)client.cancel();};
 },[match,board,decision,human,paused,menu,error,rolling,hidden]);
 const start=()=>safe(()=>{const value=seed.trim();if(!value||value.length>80)throw Error('Enter a valid seed');const size=prefs.count<=4?'standard':'extended',b=generateMaritimeScenarioBoard(MARITIME_SCENARIO_ID,value,size),now=Date.now();setReady(null);setPaused(false);setPanel(null);setMatch({schema:1,scenario:MARITIME_SCENARIO_ID,mapRevision:1,id:crypto.randomUUID(),seed:value,size,preferences:{...prefs},createdAt:now,updatedAt:now,setup:createMaritimeSetup(b,prefs.count,chooseFirstPlayer(prefs.count)),game:null,activity:[],attempts:{turn:0,count:0}});});
 const leave=()=>{if(saveError&&!window.confirm('Saving failed. Leave anyway?'))return;setMatch(null);setRolling(null);setPanel(null);setMenu(false);setReady(null);setError('');};
 if(!match||!board||!land||!setup)return <main className="seas-lobby"><header><div><p className="eyebrow">ORVANE / UNCHARTED SEAS</p><h1>Uncharted Seas</h1></div><button onClick={onBack}>← Main menu</button></header><section className="panel"><h2>Chart your expedition</h2><div className="sizes"><label>Players <select value={prefs.count} onChange={e=>{const count=Number(e.target.value) as PlayerCount;setPrefs(p=>({...p,count,humans:Math.min(count,p.humans)}));}}>{[3,4,5,6].map(n=><option key={n}>{n}</option>)}</select></label><label>Humans <select value={prefs.humans} onChange={e=>setPrefs(p=>({...p,humans:Number(e.target.value)}))}>{Array.from({length:prefs.count},(_,i)=><option key={i+1}>{i+1}</option>)}</select></label><label>AI <select value={prefs.difficulty} onChange={e=>setPrefs(p=>({...p,difficulty:e.target.value as Difficulty}))}>{['easy','normal','hard','expert'].map(d=><option key={d}>{d}</option>)}</select></label><label>Seed <input maxLength={80} value={seed} onChange={e=>setSeed(e.target.value)}/></label><button onClick={start}>Start maritime game</button></div><p className="muted">Beta · 3D / 2D table · 13 victory points · local play</p></section>{(error||saveError)&&<p role="alert">{error||saveError}</p>}<section className="panel"><h2>Saved maritime games</h2>{library.matches.length===0&&<p>No saved expeditions.</p>}{library.matches.map(m=><div key={m.id} className="sizes"><span>{m.seed} · {m.preferences.count} players · {m.game?.phase??'setup'}</span><button onClick={()=>{setReady(null);setPaused(false);setError('');setMatch(m);}}>Resume</button><button onClick={()=>safe(()=>{if(window.confirm('Delete this expedition?'))setLibrary(removeMaritimeMatch(localStorage,m.id));})}>Delete</button></div>)}</section></main>;
 const legal:Record<Mode,string[]>={settlement:[],city:[],road:[],ship:[],move:[],threat:[]};
 if(canAct&&!game){legal.settlement=maritimeSetupSites(board,setup,'settlement');legal.road=maritimeSetupSites(board,setup,'road');legal.ship=maritimeSetupSites(board,setup,'ship');}
 if(canAct&&game&&!game.offer){
  if(game.phase==='action'){legal.settlement=legalIslandSettlements(board,game);legal.city=legalIslandCities(board,game);legal.road=maritimeRoadSites(board,game);legal.ship=legalShipBuilds(board,game);legal.move=source?legalShipMoveTargets(board,game,source):movableShips(board,game);}
  if(game.phase==='freeRoad'){legal.road=maritimeFreeRouteSites(board,game,'road');legal.ship=maritimeFreeRouteSites(board,game,'ship');}
  if(game.phase==='robber')legal.threat=[...legalPirateTiles(board,game),...land.tiles.filter(t=>t.id!==game.development.robber).map(t=>t.id)];
 }
 const effective:Mode=legal.threat.length?'threat':legal[mode].length||mode==='move'&&source?mode:(Object.keys(legal) as Mode[]).find(k=>legal[k].length)??mode;
 const place=(kind:Mode,id:string)=>{
  if(!canAct||!legal[kind].includes(id))return;
  if(kind==='threat'){setThreat(id);setVictim(null);return;}
  if(kind==='move'&&game){if(!source){setSource(id);return;}safe(()=>applyAction({kind:'moveShip',playerId:game.active,fromEdgeId:source,toEdgeId:id}));return;}
  if(!game&&kind!=='city'&&kind!=='move'){safe(()=>applySetupAction({kind,playerId:decision!,id}));return;}
  if(!game)return;
  if(game.phase==='freeRoad'&&(kind==='ship'||kind==='road'))safe(()=>applyAction({kind:kind==='ship'?'freeShip':'freeRoad',playerId:game.active,edgeId:id}));
  else if(kind==='ship')safe(()=>applyAction({kind:'buildShip',playerId:game.active,edgeId:id}));
  else if(kind!=='move')safe(()=>applyAction({kind:'build',build:kind,playerId:game.active,id}));
 };
 const hitSite=(kind:Piece,x:number,y:number)=>{
  if(active3D){const canvas=document.querySelector<HTMLCanvasElement>('.seas-3d canvas');if(!canvas||document.elementFromPoint(x,y)!==canvas)return null;const type=kind==='city'||kind==='settlement'?'vertex':'edge';let nearest:string|null=null,distance=22;for(const id of legal[kind]){const p=camera3D.current?.project(type,id);if(!p)continue;const d=Math.hypot(p.x-x,p.y-y);if(d<distance){distance=d;nearest=id;}}return nearest;}
  const el=document.querySelector<SVGSVGElement>('[data-maritime-board]');if(!el)return null;
  const rect=el.getBoundingClientRect();if(x<rect.left||x>rect.right||y<rect.top||y>rect.bottom)return null;
  const hit=document.elementFromPoint(x,y);if(!hit||!el.contains(hit))return null;
  const matrix=el.getScreenCTM();if(!matrix)return null;
  const p=new DOMPoint(x,y).matrixTransform(matrix.inverse());
  const points=new Map(board.vertices.map(v=>[v.id,point(v)])),sites=new Set(legal[kind]);
  const tolerance=Math.min(13,12/Math.max(.1,Math.hypot(matrix.a,matrix.b)));
  return kind==='settlement'||kind==='city'?nearestVertex(points,sites,p,tolerance):nearestEdge(board.edges,points,sites,p,tolerance);
 };
 const moveDrag=(e:PointerEvent<HTMLButtonElement>)=>{const d=drag.current;if(!d||d.id!==e.pointerId||Math.hypot(e.clientX-d.x,e.clientY-d.y)<8&&!ghost)return;setGhost({x:e.clientX,y:e.clientY,kind:d.kind,target:hitSite(d.kind,e.clientX,e.clientY)});};
 const drop=(e:PointerEvent<HTMLButtonElement>)=>{const d=drag.current;drag.current=null;setGhost(null);if(!d||d.id!==e.pointerId||Math.hypot(e.clientX-d.x,e.clientY-d.y)<8)return;suppressBuildClick.current=true;const hit=hitSite(d.kind,e.clientX,e.clientY);if(hit)place(d.kind,hit);};
 const target=game&&threat?board.tiles.find(t=>t.id===threat):undefined;
 const victims=game&&target?(target.terrain==='sea'?pirateVictims(board,game,target.id):robberVictims(land,game,target.id)):[];
 const chosen=victim!==null&&victims.includes(victim)?victim:victims[0]??null;
 const myHand=!rolling&&!waiting&&!menu&&(humans===1?players[0]:human&&ready===decision?current:undefined);
 const showTrade=!!game&&canAct&&(!!game.offer||panel==='trade'&&game.phase==='action');
 const showCards=!!game&&canAct&&!game.offer&&(game.phase==='discard'||panel==='cards'&&(game.phase==='action'||game.phase==='roll'));
 return <main className="seas-table">
  <div className="seas-heading"><strong>⛵ Uncharted Seas <small>Beta</small></strong><span role="status">{saveError?'Not saved':'Saved locally'} · {game?`Turn ${game.turn} · ${game.phase}`:`Setup ${setup.step+1}/${setup.order.length}`}</span><button aria-label="Match menu" onClick={()=>setMenu(true)}>☰</button></div>
  <div className="seas-players">{players.map(p=><div key={p.id} className={p.id===decision?'seas-active':''} style={{borderColor:p.color}}><strong>{p.name}</strong><span>{game?maritimePlayerScore(board,game,p.id):setup.settlements.filter(b=>b.playerId===p.id).length}/{MARITIME_VICTORY_TARGET} VP · {Object.values(p.resources).reduce((a,b)=>a+b,0)} cards</span></div>)}</div>
  <div className="seas-world">{active3D&&sceneBoard?<div className="seas-3d"><BoardScene3D board={sceneBoard} cameraControls={camera3D} diceRoll={rolling?{values:rolling.values,duration:2000,impulse:rolling.impulse,onComplete:()=>finishRoll(rolling.id)}:undefined} onUnavailable={()=>{setWebglFailed(true);setRender3D(false);}} ambientPaused={paused||menu||waiting||match.preferences.pace==='turbo'} pieces={{roads:(game??setup).roads.map(r=>({edgeId:r.edgeId,color:players.find(p=>p.id===r.playerId)!.color})),ships:(game??setup).ships.map(s=>({edgeId:s.edgeId,color:players.find(p=>p.id===s.playerId)!.color})),buildings:(game??setup).settlements.map(b=>({vertexId:b.vertexId,color:players.find(p=>p.id===b.playerId)!.color,kind:'kind' in b&&b.kind==='city'?'city':'settlement'}))}} legalVertices={effective==='settlement'||effective==='city'?legal[effective]:[]} legalEdges={effective==='road'||effective==='ship'||effective==='move'?legal[effective]:[]} legalTiles={effective==='threat'?legal.threat:[]} blockedEdges={[...pirateBlockedEdges(board,game?.pirateTile??initialPirateTile(board))]} pirateTile={game?.pirateTile??initialPirateTile(board)} robberTile={game?.development.robber} onSelect={s=>{if(showTrade||showCards)return;const kind=effective==='threat'?'tile':effective==='city'||effective==='settlement'?'vertex':'edge';if(s.kind===kind)place(effective,s.id);}}/></div>:<MaritimeBoard board={board} match={match} sites={new Set(legal[effective])} mode={effective} source={source} preview={ghost?.target??null} zoom={zoom} pan={pan} onCamera={onCamera} onSite={id=>{if(!showTrade&&!showCards)place(effective,id);}}/>}
   <nav className="seas-camera" aria-label="Map controls"><button aria-label="Zoom out" onClick={()=>active3D?camera3D.current?.zoomBy(-.2):onCamera(clampZoom(zoom/1.25),pan)}>−</button><button aria-label="Zoom in" onClick={()=>active3D?camera3D.current?.zoomBy(.2):onCamera(clampZoom(zoom*1.25),pan)}>+</button><button onClick={fit}>Fit</button><button aria-label="Switch board renderer" disabled={!!rolling} onClick={()=>{setGhost(null);drag.current=null;setRender3D(v=>!v);setWebglFailed(false);}}>{active3D?'2D':'3D'}</button><button onClick={()=>setJournal(v=>!v)}>Journal</button></nav>
   {journal&&<section className="seas-journal"><strong>Expedition log</strong>{match.activity.slice(0,10).map((event,i)=><p key={i}>{event}</p>)}</section>}
   {(error||saveError)&&<div className="seas-notice" role="alert">{error||saveError}<button onClick={()=>setError('')}>Dismiss / retry</button></div>}
   {game?.winner!==null&&game?.winner!==undefined&&<div className="seas-notice"><h2>{players.find(p=>p.id===game.winner)?.name} wins!</h2><button onClick={leave}>Return to expeditions</button></div>}
   {canAct&&game?.phase==='robber'&&<div className="seas-threat"><strong>Choose a sea or land hex</strong>{target&&<><span>{target.terrain==='sea'?'Pirate':'Robber'} · {target.id}</span>{victims.length>0&&<select aria-label="Victim" value={chosen??''} onChange={e=>setVictim(Number(e.target.value))}>{victims.map(id=><option key={id} value={id}>{players.find(p=>p.id===id)?.name}</option>)}</select>}<button onClick={()=>safe(()=>applyAction({kind:target.terrain==='sea'?'movePirate':'moveRobber',playerId:game.active,tileId:target.id,victim:chosen,random:Math.random()}))}>Move & steal</button></>}</div>}
   {showTrade&&game&&<div key={'trade-'+decision} className="seas-panel"><button onClick={()=>setPanel(null)} disabled={!!game.offer}>Close</button><TradePanel board={land} game={game} onChange={()=>{}} onAction={applyAction} humanActive={game.active===decision}/></div>}
   {showCards&&game&&<div key={'cards-'+decision+'-'+game.phase} className="seas-panel"><button onClick={()=>setPanel(null)} disabled={game.phase==='discard'}>Close</button><DevelopmentPanel board={land} game={game} onChange={()=>{}} onAction={applyAction} onSelectTile={()=>{}} humanActive={game.active===decision&&game.phase!=='discard'}/></div>}
  </div>
  <div className="seas-dock"><div className="seas-hand">{myHand?<ResourceHand key={myHand.id} resources={myHand.resources} queue={[]} solo={humans===1} canDrag={canAct&&game?.phase==='action'&&!game.offer}/>:<span>Private hand</span>}</div><div className="seas-actions">
   {canAct&&!showTrade&&!showCards&&(['settlement','road','ship','city'] as Piece[]).map(kind=><button key={kind} disabled={!legal[kind].length} aria-pressed={effective===kind} title={game?.phase==='action'?costs[kind]:'Free placement'} onClick={()=>{if(suppressBuildClick.current){suppressBuildClick.current=false;return;}setMode(kind);setSource(null);}} onPointerDown={e=>{if(e.button!==0||!legal[kind].length)return;suppressBuildClick.current=false;setMode(kind);setSource(null);drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,kind};e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={moveDrag} onPointerUp={drop} onPointerCancel={()=>{drag.current=null;setGhost(null);}} onLostPointerCapture={()=>{drag.current=null;setGhost(null);}}><span className="seas-piece-icon" aria-hidden="true">{kind==='ship'?'⛵':kind==='road'?'━':kind==='city'?'♜':'⌂'}</span>{names[kind]}{kind==='ship'&&game?` (${remainingShips(game,game.active)})`:''}</button>)}
   {canAct&&game&&!game.offer&&game.phase==='action'&&<><button disabled={!legal.move.length&&!source} aria-pressed={effective==='move'} onClick={()=>{setMode('move');setSource(null);}}>Move ship</button><button onClick={()=>setPanel('trade')}>Trade</button><button onClick={()=>setPanel('cards')}>Cards</button><button onClick={()=>safe(()=>applyAction({kind:'end',playerId:game.active}))}>End turn</button></>}
   {canAct&&game?.phase==='roll'&&<><button onClick={()=>setPanel('cards')}>Cards</button><button className="seas-roll" aria-label="Roll dice or drag to throw" onPointerDown={e=>{if(e.button!==0)return;rollGesture.current={id:e.pointerId,x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId);}} onPointerUp={e=>{const g=rollGesture.current;rollGesture.current=null;if(!g||g.id!==e.pointerId||!canAct)return;const dx=e.clientX-g.x,dy=e.clientY-g.y;const impulse=active3D&&Math.hypot(dx,dy)>12?camera3D.current?.throwVector(dx*.025,dy*.025,e.clientX,e.clientY):undefined;safe(()=>applyAction({kind:'roll',playerId:game.active,dice:rollDice()},impulse));}} onPointerCancel={()=>{rollGesture.current=null;}} onClick={e=>{if(e.detail===0&&canAct)safe(()=>applyAction({kind:'roll',playerId:game.active,dice:rollDice()}));}}>🎲 Roll / throw dice</button></>}
   {rolling?<span role="status">🎲 Rolling…</span>:game?.dice&&<span>🎲 {game.dice.join(' + ')}</span>}
   {!human&&decision!==null&&<span>{current?.name} is thinking…</span>}
  </div></div>
  {ghost&&<span className="seas-drag-ghost" style={{left:ghost.x,top:ghost.y}} aria-hidden="true">{ghost.kind==='ship'?'⛵':ghost.kind==='road'?'━':ghost.kind==='city'?'♜':'⌂'}</span>}
  {menu&&<div className="pause-curtain"><section className="pause-window" role="dialog" aria-modal="true" aria-label="Maritime menu"><h2>Expedition menu</h2><button onClick={()=>setMenu(false)}>Resume game</button><button onClick={()=>{setPaused(v=>!v);setMenu(false);}}>{paused?'Resume bots and play':'Pause match'}</button><button onClick={leave}>Save & exit</button></section></div>}
  {waiting&&!menu&&!rolling&&<div className="handoff-curtain"><section className="handoff-window" role="dialog" aria-modal="true"><h2>Pass the device</h2><p>Hand the screen to {current?.name}.</p><button onClick={()=>setReady(decision)}>I'm ready</button></section></div>}
 </main>;
}
