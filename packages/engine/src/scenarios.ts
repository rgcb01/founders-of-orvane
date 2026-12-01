import {generateBoard,type Board,type BoardSize} from './index';
import type {PlayerCount} from './setup';

export const BASE_SCENARIO_ID='base-v1' as const;
export type ExpansionId='base'|'seas'|'knights'|'trade'|'exploration'|'campaign';
export interface ExpansionDefinition {
 readonly id:ExpansionId;
 readonly title:string;
 readonly icon:string;
 readonly milestone:string;
 readonly status:'playable'|'in-development'|'planned';
}
export const EXPANSIONS:readonly ExpansionDefinition[]=Object.freeze([
 {id:'base',title:'Founders of Orvane',icon:'🏝️',milestone:'1.0',status:'playable'},
 {id:'seas',title:'Uncharted Seas',icon:'⛵',milestone:'2.0',status:'in-development'},
 {id:'knights',title:'Crowns & Knights',icon:'🏰',milestone:'3.0',status:'planned'},
 {id:'trade',title:'Trade & Tribes',icon:'🐪',milestone:'4.0',status:'planned'},
 {id:'exploration',title:'Beyond the Horizon',icon:'🏴‍☠️',milestone:'5.0',status:'planned'},
 {id:'campaign',title:'Grand Campaign',icon:'🌍',milestone:'6.0',status:'planned'}
] as const);
export interface ScenarioDefinition {
 readonly id:string;
 readonly expansion:ExpansionId;
 readonly title:string;
 readonly revision:number;
 readonly playerCounts:readonly PlayerCount[];
}
export interface PlayableScenario extends ScenarioDefinition {
 readonly status:'playable';
 readonly boardSize:(count:PlayerCount)=>BoardSize;
 readonly generate:(seed:string,size:BoardSize)=>Board;
}
export interface PlannedScenario extends ScenarioDefinition {readonly status:'in-development'|'planned'}
export const BASE_SCENARIO:PlayableScenario=Object.freeze({
 id:BASE_SCENARIO_ID,expansion:'base',title:'Classic Island',revision:1,
 playerCounts:[3,4,5,6] as const,status:'playable',
 boardSize:(count:PlayerCount)=>count<=4?'standard':'extended',
 generate:generateBoard
});
export const SCENARIOS:readonly (PlayableScenario|PlannedScenario)[]=Object.freeze([
 BASE_SCENARIO,
 {id:'uncharted-seas-v1',expansion:'seas',title:'Uncharted Seas',revision:1,
  playerCounts:[3,4,5,6],status:'in-development'}
]);
/** Missing scenario metadata is the original v1 base game. Never silently
 * reinterpret unknown or unavailable scenarios as the classic island. */
export function playableScenario(id:unknown=BASE_SCENARIO_ID):PlayableScenario|undefined{
 return SCENARIOS.find((s):s is PlayableScenario=>s.id===id&&s.status==='playable');
}
export function generateScenarioBoard(id:unknown,seed:string,size:BoardSize):Board{
 const scenario=playableScenario(id);
 if(!scenario)throw new Error('Unsupported or unavailable scenario');
 return scenario.generate(seed,size);
}
