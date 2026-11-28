// Rigid miniatures drop and rebound without deforming their geometry.
export type PlacementKind='road'|'settlement'|'city';
export function placementDuration(kind:PlacementKind){return kind==='city'?460:kind==='road'?280:360;}
export function placementPose(progress:number,kind:PlacementKind='settlement'):{lift:number;scaleY:number}{
 const t=Math.max(0,Math.min(1,progress));
 const height=kind==='road'?.28:kind==='city'?.58:.48;
 const contact=.68;
 if(t<contact){const u=t/contact;return {lift:height*(1-u*u),scaleY:1};}
 const u=(t-contact)/(1-contact),bounce=kind==='road'?.025:kind==='city'?.035:.055;
 return {lift:4*bounce*u*(1-u),scaleY:1};
}
