import {useMemo} from 'react';
import {tilePosition,vertexPosition,type ArchipelagoBoard,type Terrain} from '@orvane/engine';
import {TERRAIN_COLORS} from './TerrainArt';
export function MaritimeLobbyPreview({board}:{board:ArchipelagoBoard}){
 const {points,viewBox}=useMemo(()=>{
  const points=new Map(board.vertices.map(v=>[v.id,vertexPosition(v,32)]));
  const values=[...points.values()],xs=values.map(v=>v.x),ys=values.map(v=>v.y);
  return {points,viewBox:[Math.min(...xs)-16,Math.min(...ys)-16,Math.max(...xs)-Math.min(...xs)+32,Math.max(...ys)-Math.min(...ys)+32].join(' ')};
 },[board]);
 return <div className="layout immersive-layout"><section className="board-panel scenario-preview" aria-label="Uncharted Seas map preview">
 <div className="map-top"><span className="map-brand">UNCHARTED SEAS</span><span>{board.islands.length} islands · 13 VP</span></div>
 <svg data-board-root="true" viewBox={viewBox} aria-label="Archipelago preview">
 {board.tiles.map(t=>{const p=tilePosition(t,32);return <g key={t.id}><polygon points={t.vertices.map(id=>{const v=points.get(id)!;return v.x+','+v.y;}).join(' ')} fill={t.terrain==='sea'?'#316a80':TERRAIN_COLORS[t.terrain as Terrain]} stroke={t.terrain==='sea'?'#407f93':'#c9b88d'} strokeWidth="1.2"/>{t.number!==null&&<><circle cx={p.x} cy={p.y} r="10" fill="#f3e6c5"/><text x={p.x} y={p.y+4} textAnchor="middle" fontSize="11" fill={t.number===6||t.number===8?'#a83432':'#293d3a'}>{t.number}</text></>}</g>;})}
 </svg><p className="scenario-note">Build ships, discover islands, and compete for the longest trade route.</p>
 </section></div>;
}
