export interface VesselLocation {id:string;owner:string;x:number;z:number;angle:number}
export interface VesselPose {x:number;y:number;z:number;angle:number;pitch:number;roll:number}
export interface VesselTransition{from:VesselLocation;to:VesselLocation;kind:'sail'|'place';duration:number}
const shortestAngle=(a:number,b:number)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
export function vesselTransitions(previous:readonly VesselLocation[],next:readonly VesselLocation[]):Map<string,VesselTransition>{
 const before=new Map(previous.map(v=>[v.id,v]));
 const removed=previous.filter(v=>!next.some(n=>n.id===v.id));
 const added=next.filter(v=>!before.has(v.id));
 const result=new Map<string,VesselTransition>();
 for(const to of next){
  const old=before.get(to.id);
  if(old){
   if(old.x!==to.x||old.z!==to.z)result.set(to.id,{from:old,to,kind:'sail',duration:700});
   continue;
  }
  const candidates=removed.filter(v=>v.owner===to.owner);
  const unique=added.filter(v=>v.owner===to.owner).length===1&&candidates.length===1;
  if(unique)result.set(to.id,{from:candidates[0],to,kind:'sail',duration:650});
  else result.set(to.id,{from:to,to,kind:'place',duration:380});
 }
 return result;
}
export function vesselPose(v:VesselLocation,time:number,transition?:VesselTransition,progress=1,waves=true):VesselPose{
 const t=Math.min(1,Math.max(0,progress)),u=t*t*(3-2*t);
 const from=transition?.from??v;
 const sailing=transition?.kind==='sail',placing=transition?.kind==='place';
 const x=sailing?from.x+(v.x-from.x)*u:v.x,z=sailing?from.z+(v.z-from.z)*u:v.z;
 const angle=sailing?from.angle+shortestAngle(from.angle,v.angle)*u:v.angle;
 const wave=waves?Math.sin(time*1.7+x*.8+z*.65):0;
 const lift=placing?.34*(1-u):0;
 return {x,z,angle,y:lift+.025*wave,pitch:waves?.035*Math.cos(time*1.3+z):0,roll:waves?.045*wave:0};
}
