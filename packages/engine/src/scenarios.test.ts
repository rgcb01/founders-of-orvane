import {describe,it,expect} from 'vitest';
import {generateBoard,generateArchipelago,MARITIME_SCENARIO_ID,generateMaritimeScenarioBoard,BASE_SCENARIO_ID,EXPANSIONS,SCENARIOS,playableScenario,generateScenarioBoard} from './index';

describe('scenario registry',()=>{
 it('preserves classic seeded boards and legacy scenario identity',()=>{
  expect(playableScenario()?.id).toBe(BASE_SCENARIO_ID);
  for(const size of ['standard','extended'] as const){
   for(const seed of ['orvane-001','legacy','expansion-boundary']){
    expect(generateScenarioBoard(undefined,seed,size)).toEqual(generateBoard(seed,size));
    expect(generateScenarioBoard(BASE_SCENARIO_ID,seed,size)).toEqual(generateBoard(seed,size));
   }
  }
 });
 it('keeps base player counts and board sizing unchanged',()=>{
  const base=playableScenario(BASE_SCENARIO_ID)!;
  expect(base.playerCounts).toEqual([3,4,5,6]);
  expect(base.playerCounts.map(base.boardSize)).toEqual(['standard','standard','extended','extended']);
 });
 it('does not activate planned or unknown content',()=>{
  for(const id of ['base-v2','__proto__',null,123]){
   expect(playableScenario(id)).toBeUndefined();
   expect(()=>generateScenarioBoard(id,'test','standard')).toThrow();
  }
 });
 it('activates maritime play without treating an archipelago as a classic board',()=>{
  const seas=playableScenario(MARITIME_SCENARIO_ID)!;
  expect(seas.boardKind).toBe('archipelago');
  expect(seas.playerCounts).toEqual([3,4,5,6]);
  for(const size of ['standard','extended'] as const){
   expect(generateMaritimeScenarioBoard(MARITIME_SCENARIO_ID,'seas-registry',size)).toEqual(generateArchipelago('seas-registry',size));
   expect(()=>generateScenarioBoard(MARITIME_SCENARIO_ID,'seas-registry',size)).toThrow();
   expect(()=>generateMaritimeScenarioBoard(BASE_SCENARIO_ID,'seas-registry',size)).toThrow();
  }
 });
 it('uses unique IDs and registered expansion owners',()=>{
  expect(new Set(EXPANSIONS.map(e=>e.id)).size).toBe(EXPANSIONS.length);
  expect(new Set(SCENARIOS.map(s=>s.id)).size).toBe(SCENARIOS.length);
  expect(SCENARIOS.every(s=>EXPANSIONS.some(e=>e.id===s.expansion))).toBe(true);
 });
});
