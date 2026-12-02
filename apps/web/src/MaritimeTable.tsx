import {useEffect,useLayoutEffect,useMemo,useState,useRef,type PointerEvent,type KeyboardEvent} from 'react';
import {generateArchipelago,tilePosition,vertexPosition,createMaritimeSetup,applyMaritimeSetup,maritimeSetupSites,startMaritimeMatch,applyMaritimeMatch,maritimeLandBoard,maritimeRoadSites,maritimeFreeRouteSites,maritimePlayerScore,MARITIME_VICTORY_TARGET,legalIslandSettlements,legalIslandCities,legalShipBuilds,legalShipMoveTargets,movableShips,legalPirateTiles,pirateVictims,robberVictims,activePlayer,decisionPlayer,chooseMaritimeSetupAction,chooseMaritimeMatchAction,rollDice,chooseFirstPlayer,remainingShips,type ArchipelagoBoard,type PlayerCount,type Difficulty,type MaritimeMatchAction,type MaritimeSetupAction} from '@orvane/engine';
import {readMaritimeLibrary,saveMaritimeMatch,removeMaritimeMatch,MARITIME_SCENARIO_ID,type MaritimeSavedMatch} from './maritimePersistence';
import {readPreferences,DEFAULT_PREFS} from './persistence';
import {TradePanel} from './TradePanel';
import {DevelopmentPanel} from './DevelopmentPanel';
import {ResourceHand} from './GameUI';
import {BuildingArt,RoadArt,RobberArt} from './PieceArt';
import {TerrainArt,TERRAIN_COLORS} from './TerrainArt';
import {needsHandoff} from './privateHandoff';
import './maritime-table.css';

type Piece='settlement'|'city'|'road'|'ship';
type Mode=Piece|'move'|'threat';
const R=32;
const point=(v:{x:number;y:number})=>vertexPosition(v,R);
const names:Record<Piece,string>={settlement:'Settlement',city:'City',road:'Road',ship:'Ship'};
function ShipPiece({x,y,angle,color,pirate=false}:{x:number;y:number;angle:number;color:string;pirate?:boolean}){
 return <g transform={`translate(${x} ${y}) rotate(${angle})`} pointerEvents="none"><path d="M-19 -5 L17 -5 L12 7 L-12 7Z" fill={pirate?'#28252b':color} stroke="#20272a" strokeWidth="2"/><path d="M-2 -14 V4" stroke="#392d24" strokeWidth="2"/><path d="M0 -13 L12 0 H0Z M-4 -11 L-13 0 H-4Z" fill={pirate?'#33323b':'#f2e2b9'} stroke="#b3a27e" strokeWidth=".6"/></g>;
}
function MaritimeBoard({board,match,sites,mode,onSite,source}:{board:ArchipelagoBoard;match:MaritimeSavedMatch;sites:Set<string>;mode:Mode;onSite:(id:string)=>void;source:string|null}){
 const state=match.game??match.setup;
 const coords=new Map(board.vertices.map(v=>[v.id,point(v)]));
 const ps=[...coords.values()],minX=Math.min(...ps.map(p=>p.x))-18,minY=Math.min(...ps.map(p=>p.y))-18,maxX=Math.max(...ps.map(p=>p.x))+18,maxY=Math.max(...ps.map(p=>p.y))+18;
 const colors=new Map(state.players.map(p=>[p.id,p.color]));
 const tileSites=mode==='threat',vertexSites=mode==='settlement'||mode==='city';
 const props=(id:string)=>({role:'button',tabIndex:0,'aria-label':'Place or select '+id,'data-sea-site':id,onClick:()=>onSite(id),onKeyDown:(e:KeyboardEvent)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSite(id);}}});
 return <svg className="seas-map" data-maritime-board viewBox={`${minX} ${minY} ${maxX-minX} ${maxY-minY}`} aria-label="Uncharted Seas board">
  {board.tiles.map(t=>{const p=tilePosition(t,R),hex=t.vertices.map(id=>{const v=coords.get(id)!;return v.x+','+v.y;}).join(' '),legal=tileSites&&sites.has(t.id);return <g key={t.id} {...(legal?props(t.id):{})} className={legal?'seas-target':''}><polygon points={hex} fill={t.terrain==='sea'?'#316a80':TERRAIN_COLORS[t.terrain]} stroke={legal?'#f7df89':t.terrain==='sea'?'#407f93':'#ccb483'} strokeWidth={legal?2.5:1.2}/>{t.terrain==='sea'?<path d={`M${p.x-10} ${p.y+3}q5 -4 10 0t10 0`} stroke="#74a9b7" opacity=".45" fill="none" pointerEvents="none"/>:<g pointerEvents="none"><TerrainArt terrain={t.terrain} p={{x:p.x,y:p.y-5}}/>{t.number!==null&&<g><circle cx={p.x} cy={p.y+13} r="9" fill="#f4dfb3"/><text x={p.x} y={p.y+16} textAnchor="middle" fontSize="10" fontWeight="bold" fill={t.number===6||t.number===8?'#ae352b':'#222'}>{t.number}</text></g>}</g>}{match.game?.pirateTile===t.id&&<ShipPiece x={p.x} y={p.y} angle={0} color="#222" pirate/>}{match.game?.development.robber===t.id&&<g pointerEvents="none"><RobberArt p={p} styleId="classic"/></g>}</g>;})}
  {state.roads.map(r=><g key={r.edgeId} pointerEvents="none">{(()=>{const e=board.edges.find(x=>x.id===r.edgeId)!;return <RoadArt a={coords.get(e.a)!} b={coords.get(e.b)!} color={colors.get(r.playerId)!} styleId="classic"/>;})()}</g>)}
  {state.ships.map(s=>{const e=board.edges.find(x=>x.id===s.edgeId)!,a=coords.get(e.a)!,b=coords.get(e.b)!;return <ShipPiece key={s.edgeId} x={(a.x+b.x)/2} y={(a.y+b.y)/2} angle={Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI} color={colors.get(s.playerId)!}/>;})}
  {state.settlements.map(b=><g key={b.vertexId} pointerEvents="none"><BuildingArt p={coords.get(b.vertexId)!} city={'kind'in b&&b.kind==='city'} color={colors.get(b.playerId)!} styleId="classic"/></g>)}
  {!tileSites&&!vertexSites&&board.edges.filter(e=>sites.has(e.id)||e.id===source).map(e=>{const a=coords.get(e.a)!,b=coords.get(e.b)!;return <g key={e.id} {...props(e.id)} className="seas-target"><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth="16"/><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={e.id===source?'#fff':'#f9dd87'} strokeWidth="3" strokeDasharray="4 3" pointerEvents="none"/></g>;})}
  {vertexSites&&board.vertices.filter(v=>sites.has(v.id)).map(v=>{const p=coords.get(v.id)!;return <circle key={v.id} {...props(v.id)} className="seas-target" cx={p.x} cy={p.y} r="7" fill="#f9dd87" stroke="#604d28" strokeWidth="1.5"/>;})}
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
 const drag=useRef<{x:number;y:number;kind:Piece}|null>(null);
 const board=useMemo(()=>match?generateArchipelago(match.seed,match.size):null,[match?.seed,match?.size]);
 const land=useMemo(()=>board?maritimeLandBoard(board):null,[board]);
 const game=match?.game??null,setup=match?.setup;
 const decision=game?decisionPlayer(game):setup?activePlayer(setup):null;
 const humans=match?.preferences.humans??prefs.humans;
 const human=decision!==null&&decision<humans,waiting=needsHandoff(humans,decision,ready);
 const canAct=human&&!waiting&&!paused;
 const players=game?.players??setup?.players??[];
 const current=players.find(p=>p.id===decision);
 const update=(next:MaritimeSavedMatch)=>{setMatch({...next,updatedAt:Date.now()});setError('');setThreat(null);setVictim(null);setSource(null);};
 const applySetupAction=(action:MaritimeSetupAction)=>{
  if(!match||!board)throw Error('No match');
  const next=applyMaritimeSetup(board,match.setup,action);
  update({...match,setup:next,game:next.phase==='complete'?startMaritimeMatch(board,next):null,activity:[`Player ${action.playerId+1} placed ${action.kind}`,...match.activity].slice(0,24)});
 };
 const applyAction=(action:MaritimeMatchAction)=>{
  if(!match||!board||!game)throw Error('No match');
  const next=applyMaritimeMatch(board,game,action);
  const attempts=next.turn!==game.turn?{turn:next.turn,count:0}:{turn:next.turn,count:match.attempts.count+(action.kind==='offer'||action.kind==='counter'?1:0)};
  update({...match,game:next,attempts,activity:[`Player ${action.playerId+1}: ${action.kind}`,...match.activity].slice(0,24)});
 };
 const safe=(fn:()=>void)=>{try{fn();}catch(e){setError(e instanceof Error?e.message:'Invalid action');}};
 useLayoutEffect(()=>{if(!match)return;try{setLibrary(saveMaritimeMatch(localStorage,match));setSaveError('');}catch(e){setSaveError(e instanceof Error?e.message:'Unable to save');}},[match]);
 useEffect(()=>{try{setLibrary(readMaritimeLibrary(localStorage));}catch(e){setSaveError(e instanceof Error?e.message:'Unable to read saves');}},[]);
 useEffect(()=>{setReady(null);setSource(null);setThreat(null);setPanel(null);},[decision]);
 useEffect(()=>{
  if(!match||!board||decision===null||human||paused||error)return;
  const timer=window.setTimeout(()=>safe(()=>{const options={difficulty:match.preferences.difficulty,offers:match.attempts.count};if(game){const action=chooseMaritimeMatchAction(board,game,options);if(!action)throw Error('Bot has no legal action');applyAction(action);}else{const action=chooseMaritimeSetupAction(board,match.setup,options);if(!action)throw Error('Bot has no legal setup');applySetupAction(action);}}),match.preferences.pace==='turbo'?30:match.preferences.pace==='normal'?250:650);
  return()=>window.clearTimeout(timer);
 },[match,board,decision,human,paused,error]);
 const start=()=>safe(()=>{const value=seed.trim();if(!value||value.length>80)throw Error('Enter a valid seed');const size=prefs.count<=4?'standard':'extended',b=generateArchipelago(value,size),now=Date.now();setReady(null);setPaused(false);setPanel(null);setMatch({schema:1,scenario:MARITIME_SCENARIO_ID,mapRevision:1,id:crypto.randomUUID(),seed:value,size,preferences:{...prefs},createdAt:now,updatedAt:now,setup:createMaritimeSetup(b,prefs.count,chooseFirstPlayer(prefs.count)),game:null,activity:[],attempts:{turn:0,count:0}});});
 const leave=()=>{if(saveError&&!window.confirm('Saving failed. Leave anyway?'))return;setMatch(null);setPanel(null);setReady(null);setError('');};
 if(!match||!board||!land||!setup)return <main className="seas-lobby"><header><div><p className="eyebrow">ORVANE / EXPANSION PREVIEW</p><h1>Uncharted Seas</h1></div><button onClick={onBack}>← Main menu</button></header><section className="panel"><h2>Chart your expedition</h2><div className="sizes"><label>Players <select value={prefs.count} onChange={e=>{const count=Number(e.target.value) as PlayerCount;setPrefs(p=>({...p,count,humans:Math.min(count,p.humans)}));}}>{[3,4,5,6].map(n=><option key={n}>{n}</option>)}</select></label><label>Humans <select value={prefs.humans} onChange={e=>setPrefs(p=>({...p,humans:Number(e.target.value)}))}>{Array.from({length:prefs.count},(_,i)=><option key={i+1}>{i+1}</option>)}</select></label><label>AI <select value={prefs.difficulty} onChange={e=>setPrefs(p=>({...p,difficulty:e.target.value as Difficulty}))}>{['easy','normal','hard','expert'].map(d=><option key={d}>{d}</option>)}</select></label><label>Seed <input maxLength={80} value={seed} onChange={e=>setSeed(e.target.value)}/></label><button onClick={start}>Start maritime game</button></div><p className="muted">Experimental 2D table · 13 victory points · local play</p></section>{(error||saveError)&&<p role="alert">{error||saveError}</p>}<section className="panel"><h2>Saved maritime games</h2>{library.matches.length===0&&<p>No saved expeditions.</p>}{library.matches.map(m=><div key={m.id} className="sizes"><span>{m.seed} · {m.preferences.count} players · {m.game?.phase??'setup'}</span><button onClick={()=>{setReady(null);setPaused(false);setError('');setMatch(m);}}>Resume</button><button onClick={()=>safe(()=>{if(window.confirm('Delete this expedition?'))setLibrary(removeMaritimeMatch(localStorage,m.id));})}>Delete</button></div>)}</section></main>;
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
 const drop=(e:PointerEvent<HTMLButtonElement>)=>{const d=drag.current;drag.current=null;if(!d||Math.hypot(e.clientX-d.x,e.clientY-d.y)<8)return;const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-sea-site]')?.getAttribute('data-sea-site');if(hit)place(d.kind,hit);};
 const target=game&&threat?board.tiles.find(t=>t.id===threat):undefined;
 const victims=game&&target?(target.terrain==='sea'?pirateVictims(board,game,target.id):robberVictims(land,game,target.id)):[];
 const chosen=victim!==null&&victims.includes(victim)?victim:victims[0]??null;
 const myHand=!waiting&&(humans===1?players[0]:human?current:undefined);
 const showTrade=!!game&&canAct&&(!!game.offer||panel==='trade'&&game.phase==='action');
 const showCards=!!game&&canAct&&!game.offer&&(game.phase==='discard'||panel==='cards'&&(game.phase==='action'||game.phase==='roll'));
 return <main className="seas-table">
  <div className="seas-heading"><strong>⛵ Uncharted Seas <small>Experimental</small></strong><span role="status">{saveError?'Not saved':'Saved locally'} · {game?`Turn ${game.turn} · ${game.phase}`:`Setup ${setup.step+1}/${setup.order.length}`}</span><button onClick={()=>setPaused(p=>!p)}>{paused?'Resume':'Pause'}</button><button onClick={leave}>Save & exit</button></div>
  <div className="seas-players">{players.map(p=><div key={p.id} className={p.id===decision?'seas-active':''} style={{borderColor:p.color}}><strong>{p.name}</strong><span>{game?maritimePlayerScore(board,game,p.id):setup.settlements.filter(b=>b.playerId===p.id).length}/{MARITIME_VICTORY_TARGET} VP · {Object.values(p.resources).reduce((a,b)=>a+b,0)} cards</span></div>)}</div>
  <div className="seas-world"><MaritimeBoard board={board} match={match} sites={new Set(legal[effective])} mode={effective} source={source} onSite={id=>place(effective,id)}/>
   {(error||saveError)&&<div className="seas-notice" role="alert">{error||saveError}<button onClick={()=>setError('')}>Dismiss / retry</button></div>}
   {game?.winner!==null&&game?.winner!==undefined&&<div className="seas-notice"><h2>{players.find(p=>p.id===game.winner)?.name} wins!</h2><button onClick={leave}>Return to expeditions</button></div>}
   {canAct&&game?.phase==='robber'&&<div className="seas-threat"><strong>Choose a sea or land hex</strong>{target&&<><span>{target.terrain==='sea'?'Pirate':'Robber'} · {target.id}</span>{victims.length>0&&<select aria-label="Victim" value={chosen??''} onChange={e=>setVictim(Number(e.target.value))}>{victims.map(id=><option key={id} value={id}>{players.find(p=>p.id===id)?.name}</option>)}</select>}<button onClick={()=>safe(()=>applyAction({kind:target.terrain==='sea'?'movePirate':'moveRobber',playerId:game.active,tileId:target.id,victim:chosen,random:Math.random()}))}>Move & steal</button></>}</div>}
   {showTrade&&game&&<div className="seas-panel"><button onClick={()=>setPanel(null)} disabled={!!game.offer}>Close</button><TradePanel board={land} game={game} onChange={()=>{}} onAction={applyAction} humanActive={game.active===decision}/></div>}
   {showCards&&game&&<div className="seas-panel"><button onClick={()=>setPanel(null)} disabled={game.phase==='discard'}>Close</button><DevelopmentPanel board={land} game={game} onChange={()=>{}} onAction={applyAction} onSelectTile={()=>{}} humanActive={game.active===decision&&game.phase!=='discard'}/></div>}
  </div>
  <div className="seas-dock"><div className="seas-hand">{myHand?<ResourceHand resources={myHand.resources} queue={[]} solo={humans===1}/>:<span>Private hand</span>}</div><div className="seas-actions">
   {canAct&&!showTrade&&!showCards&&(['settlement','road','ship','city'] as Piece[]).map(kind=><button key={kind} disabled={!legal[kind].length} aria-pressed={effective===kind} onClick={()=>{setMode(kind);setSource(null);}} onPointerDown={e=>{if(!legal[kind].length)return;setMode(kind);setSource(null);drag.current={x:e.clientX,y:e.clientY,kind};e.currentTarget.setPointerCapture(e.pointerId);}} onPointerUp={drop} onPointerCancel={()=>{drag.current=null;}}>{names[kind]}{kind==='ship'&&game?` (${remainingShips(game,game.active)})`:''}</button>)}
   {canAct&&game&&!game.offer&&game.phase==='action'&&<><button disabled={!legal.move.length&&!source} aria-pressed={effective==='move'} onClick={()=>{setMode('move');setSource(null);}}>Move ship</button><button onClick={()=>setPanel('trade')}>Trade</button><button onClick={()=>setPanel('cards')}>Cards</button><button onClick={()=>safe(()=>applyAction({kind:'end',playerId:game.active}))}>End turn</button></>}
   {canAct&&game?.phase==='roll'&&<><button onClick={()=>setPanel('cards')}>Cards</button><button onClick={()=>safe(()=>applyAction({kind:'roll',playerId:game.active,dice:rollDice()}))}>Roll dice</button></>}
   {game?.dice&&<span>🎲 {game.dice.join(' + ')}</span>}
   {!human&&decision!==null&&<span>{current?.name} is thinking…</span>}
  </div></div>
  {waiting&&<div className="handoff-curtain"><section className="handoff-window" role="dialog" aria-modal="true"><h2>Pass the device</h2><p>Hand the screen to {current?.name}.</p><button onClick={()=>setReady(decision)}>I'm ready</button></section></div>}
 </main>;
}
