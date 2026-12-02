import * as THREE from 'three';

export type VesselPart={geometry:THREE.BufferGeometry;color:string;position:[number,number,number];scale:[number,number,number];rotation:[number,number,number]};
export type VesselKind='merchant'|'pirate';
/** Shared low-poly tabletop miniatures, longitudinal axis +X.
 * Parts use standard geometry parameters for the scene's geometry cache.
 * Callers own and must dispose (or cache) the generated geometries. */
export function vesselParts(kind:VesselKind,ownerColor:string):VesselPart[]{
 const pirate=kind==='pirate',parts:VesselPart[]=[];
 const add=(geometry:THREE.BufferGeometry,color:string,position:VesselPart['position'],scale:VesselPart['scale']=[1,1,1],rotation:VesselPart['rotation']=[0,0,0])=>parts.push({geometry,color,position,scale,rotation});
 const timber=pirate?'#382e29':'#765037',trim=pirate?'#aa5142':ownerColor,canvas=pirate?'#292b33':'#eadcbb';
 // Tapered clinker hull, raised deck, coloured gunwales and stern.
 add(new THREE.SphereGeometry(1,10,5),timber,[0,.10,0],[.39,.125,.145]);
 add(new THREE.SphereGeometry(1,10,5),trim,[0,.165,0],[.365,.07,.145]);
 add(new THREE.BoxGeometry(1,1,1),pirate?'#62503f':'#b38b5b',[-.025,.211,0],[.49,.035,.195]);
 add(new THREE.BoxGeometry(1,1,1),trim,[-.25,.25,0],[.15,.12,.19]);
 add(new THREE.BoxGeometry(1,1,1),'#d6b47b',[-.25,.32,0],[.15,.025,.19]);
 for(const z of [-.105,.105])add(new THREE.BoxGeometry(1,1,1),trim,[.025,.226,z],[.46,.035,.026]);
 // Main mast and a broad, subtly curved sail with coloured cross spar.
 add(new THREE.CylinderGeometry(1,1,1,6),'#72543b',[0,.43,0],[.022,.48,.022]);
 add(new THREE.BoxGeometry(1,1,1),'#93704b',[0,.58,0],[.027,.025,.37]);
 add(new THREE.SphereGeometry(1,8,5),canvas,[.047,.46,0],[.065,.165,.17]);
 add(new THREE.BoxGeometry(1,1,1),trim,[.103,.46,0],[.018,.041,.24]);
 // A forward triangular sail, with the owner-colour pennant above the mast.
 add(new THREE.CylinderGeometry(1,1,1,3),canvas,[.19,.38,0],[.14,.026,.16],[Math.PI/2,0,-Math.PI/2]);
 add(new THREE.CylinderGeometry(1,1,1,3),trim,[.062,.681,0],[.085,.022,.055],[Math.PI/2,0,-Math.PI/2]);
 if(pirate){
  // A second mast and crimson stern pennant make the neutral threat distinct.
  add(new THREE.CylinderGeometry(1,1,1,6),'#564239',[-.22,.42,0],[.018,.34,.018]);
  add(new THREE.SphereGeometry(1,8,5),'#303139',[-.19,.44,0],[.048,.12,.105]);
  add(new THREE.BoxGeometry(1,1,1),'#dbccad',[.11,.49,0],[.018,.065,.065]);
  add(new THREE.BoxGeometry(1,1,1),'#dbccad',[.11,.435,0],[.018,.025,.13],[Math.PI/4,0,0]);
  add(new THREE.BoxGeometry(1,1,1),'#dbccad',[.11,.435,0],[.018,.025,.13],[-Math.PI/4,0,0]);
 }
 return parts;
}
