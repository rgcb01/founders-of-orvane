import {createMaritimeSetup,generateMaritimeScenarioBoard,chooseFirstPlayer} from '@orvane/engine';
import {MARITIME_SCENARIO_ID,type MaritimeSavedMatch} from './maritimePersistence';
import type {Preferences} from './persistence';

/** Both modes share the lobby preferences, but retain their own save format. */
export function newMaritimeMatch(seed:string,preferences:Preferences,identity:{id:string;now:number;firstPlayer?:number}):MaritimeSavedMatch{
 const value=seed.trim();
 if(!value||value.length>80)throw Error('Enter a valid seed');
 const size=preferences.count<=4?'standard':'extended',board=generateMaritimeScenarioBoard(MARITIME_SCENARIO_ID,value,size);
 const setup=createMaritimeSetup(board,preferences.count,identity.firstPlayer??chooseFirstPlayer(preferences.count));
 return {schema:1,scenario:MARITIME_SCENARIO_ID,mapRevision:1,id:identity.id,createdAt:identity.now,updatedAt:identity.now,seed:value,size,preferences:{...preferences},setup,game:null,activity:[],attempts:{turn:0,count:0}};
}
