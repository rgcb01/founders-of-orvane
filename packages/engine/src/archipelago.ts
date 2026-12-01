import {generateBoard,seededRandom,tileId,adjacent,type Axial,type BoardSize,type Terrain,type Edge,type Vertex} from './index';

export const SEAS_MAP_REVISION=1 as const;
export type MaritimeTerrain=Terrain|'sea';
export type MaritimeEdgeKind='land'|'coast'|'sea';
export type MaritimeVertexKind='land'|'coast'|'sea';
export interface MaritimeTile extends Axial {
 id:string;terrain:MaritimeTerrain;number:number|null;islandId:string|null;
 vertices:string[];edges:string[];
}
export interface MaritimeEdge extends Edge {kind:MaritimeEdgeKind}
export interface MaritimeVertex extends Vertex {kind:MaritimeVertexKind}
export interface MaritimeIsland {id:string;kind:'home'|'outer';tileIds:string[]}
export interface ArchipelagoBoard {
 kind:'archipelago';revision:typeof SEAS_MAP_REVISION;seed:string;size:BoardSize;
 tiles:MaritimeTile[];vertices:MaritimeVertex[];edges:MaritimeEdge[];islands:MaritimeIsland[];
}

const DIRECTIONS:readonly Axial[]=[{q:1,r:0},{q:1,r:-1},{q:0,r:-1},{q:-1,r:0},{q:-1,r:1},{q:0,r:1}];
const CORNERS=[[0,-2],[1,-1],[1,1],[0,2],[-1,1],[-1,-1]] as const;
const add=(a:Axial,b:Axial):Axial=>({q:a.q+b.q,r:a.r+b.r});
export function hexDistance(a:Axial,b:Axial):number{
 const q=a.q-b.q,r=a.r-b.r;return Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r));
}
function disk(radius:number):Axial[]{
 const result:Axial[]=[];
 for(let q=-radius;q<=radius;q++)for(let r=-radius;r<=radius;r++)
  if(hexDistance({q,r},{q:0,r:0})<=radius)result.push({q,r});
 return result;
}
function shuffle<T>(items:readonly T[],random:()=>number):T[]{
 const a=[...items];for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;
}
function rotate(p:Axial,turns:number):Axial{
 let {q,r}=p;for(let i=0;i<turns;i++)[q,r]=[-r,q+r];return {q,r};
}
function redSites(tiles:MaritimeTile[],needed:number):MaritimeTile[]{
 const chosen:MaritimeTile[]=[];
 function visit(start:number):boolean{
  if(chosen.length===needed)return true;
  if(tiles.length-start<needed-chosen.length)return false;
  for(let i=start;i<tiles.length;i++){
   const tile=tiles[i];if(chosen.some(t=>adjacent(t,tile)))continue;
   chosen.push(tile);if(visit(i+1))return true;chosen.pop();
  }
  return false;
 }
 if(!visit(0))throw new Error('Unable to assign maritime red tokens');
 return chosen;
}

/** A separate map contract: never pass this to the classic rules or save validator.
 * Seed controls orientation, island silhouettes and terrain/number distribution.
 * All land has a two-hex water envelope, with shared coastline topology.
 */
export function generateArchipelago(seed:string,size:BoardSize='standard'):ArchipelagoBoard{
 const random=seededRandom('seas-map-v1:'+size+':'+seed),large=size==='extended';
 const turn=Math.floor(random()*6);
 const ring=disk(2).filter(p=>hexDistance(p,{q:0,r:0})===2);
 const main=large?disk(2):[...disk(1),...shuffle(ring,random).slice(0,6)];
 const centers:Axial[]=large?[{q:5,r:0},{q:-5,r:0},{q:0,r:5}]:[{q:5,r:0},{q:-5,r:0}];
 const groups:Axial[][]=[main,...centers.map((center,i)=>{
  const n=large&&i<2?4:3;
  return [center,...shuffle(DIRECTIONS,random).slice(0,n-1).map(d=>add(center,d))];
 })];
 const land=new Map<string,string>(),coords=new Map<string,Axial>();
 const islands:MaritimeIsland[]=groups.map((group,i)=>{
  const id=i===0?'home':'outer-'+i;
  const tileIds=group.map(p=>{
   const pos=rotate(p,turn),key=tileId(pos.q,pos.r);
   if(land.has(key))throw new Error('Overlapping islands');
   land.set(key,id);return key;
  });
  for(const p of group)for(const offset of disk(2)){
   const pos=add(rotate(p,turn),offset);coords.set(tileId(pos.q,pos.r),pos);
  }
  return {id,kind:i===0?'home':'outer',tileIds};
 });
 // Reuse only the classic inventory; no classic coastline or topology is reused.
 const inventory=generateBoard('seas-inventory:'+seed,size).tiles;
 const terrains=shuffle(inventory.map(t=>t.terrain),random);
 const tokens=inventory.flatMap(t=>t.number===null?[]:[t.number]);
 const vertices=new Map<string,MaritimeVertex>(),edges=new Map<string,MaritimeEdge>();
 let terrainIndex=0;
 const tiles=[...coords.values()].sort((a,b)=>a.q-b.q||a.r-b.r).map((p):MaritimeTile=>{
  const id=tileId(p.q,p.r),islandId=land.get(id)??null;
  const ids=CORNERS.map(([dx,dy])=>{
   const x=2*p.q+p.r+dx,y=3*p.r+dy,vid=tileId(x,y);
   if(!vertices.has(vid))vertices.set(vid,{id:vid,x,y,tiles:[],kind:'sea'});
   vertices.get(vid)!.tiles.push(id);return vid;
  });
  const eids=ids.map((a,i)=>{
   const pair=[a,ids[(i+1)%6]].sort(),eid=pair.join('|');
   if(!edges.has(eid))edges.set(eid,{id:eid,a:pair[0],b:pair[1],tiles:[],kind:'sea'});
   edges.get(eid)!.tiles.push(id);return eid;
  });
  return {...p,id,islandId,terrain:islandId===null?'sea':terrains[terrainIndex++],number:null,vertices:ids,edges:eids};
 });
 if(terrainIndex!==terrains.length)throw new Error('Maritime inventory mismatch');
 const productive=shuffle(tiles.filter(t=>t.terrain!=='sea'&&t.terrain!=='desert'),random);
 const reds=shuffle(tokens.filter(n=>n===6||n===8),random);
 redSites(productive,reds.length).forEach((t,i)=>t.number=reds[i]);
 const remaining=shuffle(tokens.filter(n=>n!==6&&n!==8),random);
 productive.filter(t=>t.number===null).forEach((t,i)=>t.number=remaining[i]);
 for(const item of [...vertices.values(),...edges.values()]){
  const landCount=item.tiles.filter(id=>land.has(id)).length;
  item.kind=landCount===0?'sea':landCount===item.tiles.length?'land':'coast';
 }
 return {kind:'archipelago',revision:SEAS_MAP_REVISION,seed,size,tiles,vertices:[...vertices.values()],edges:[...edges.values()],islands};
}
export const maritimeRoadEdges=(board:ArchipelagoBoard)=>board.edges.filter(e=>e.kind!=='sea');
export const maritimeShipEdges=(board:ArchipelagoBoard)=>board.edges.filter(e=>e.kind!=='land');
export const maritimeSettlementVertices=(board:ArchipelagoBoard)=>board.vertices.filter(v=>v.kind!=='sea');
export const maritimeCoastEdges=(board:ArchipelagoBoard)=>board.edges.filter(e=>e.kind==='coast');
