// Every file in /data is a building. Add a file and it appears; nothing else needs to change.
import { buildBuilding, type Building } from './plan.ts';
import type { BuildingData } from './types.ts';

const files = import.meta.glob<BuildingData>('../../data/*.json', { eager: true, import: 'default' });

/** The building on the home page. The others follow in the order of their file names. */
const HOME = 'varanda-house';
export const buildings: Building[] = Object.values(files)
  .map(buildBuilding)
  .sort((a, b) => Number(b.data.id === HOME) - Number(a.data.id === HOME));
export const findBuilding = (id: string | null) => buildings.find((b) => b.data.id === id) ?? buildings[0]!;
