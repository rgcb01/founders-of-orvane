import {describe,it,expect} from 'vitest';
import {newMaritimeMatch} from './newMaritimeMatch';
import {validateMaritimeSave} from './maritimePersistence';
import {DEFAULT_PREFS} from './persistence';
describe('shared scenario lobby',()=>{
 for(const count of [3,4,5,6] as const)it('creates a valid maritime setup for '+count+' seats',()=>{
  const preferences={...DEFAULT_PREFS,count,humans:2,difficulty:'normal' as const,pace:'turbo' as const};
  const m=newMaritimeMatch(' shared-seed ',preferences,{id:'shared-test',now:100,firstPlayer:1});
  expect(m.seed).toBe('shared-seed');
  expect(m.preferences).toEqual(preferences);
  expect(m.setup.players).toHaveLength(count);
  expect(m.setup.order[0]).toBe(1);
  expect(m.size).toBe(count<=4?'standard':'extended');
  expect(m.game).toBeNull();
  expect(validateMaritimeSave(m)).toBe(true);
 });
 it('rejects invalid seeds before launching the table',()=>{
  expect(()=>newMaritimeMatch('  ',DEFAULT_PREFS,{id:'invalid',now:100})).toThrow();
  expect(()=>newMaritimeMatch('x'.repeat(81),DEFAULT_PREFS,{id:'invalid',now:100})).toThrow();
 });
});
