import {maritimeLandBoard,type ArchipelagoBoard} from '@orvane/engine';
import type {SceneBoard} from './BoardScene3D';

/** Rendering projection only. Keep every ocean pick site and shared graph ID,
 * while harbors use their actual adjoining land tile for shore orientation. */
export function maritimeSceneBoard(board:ArchipelagoBoard):SceneBoard{
 const land=maritimeLandBoard(board);
 const landEdges=new Map(land.edges.map(e=>[e.id,e]));
 return {...land,tiles:board.tiles,vertices:board.vertices,edges:board.edges.map(e=>landEdges.get(e.id)??e)};
}
