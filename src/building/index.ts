// Every file in /data is a building. Add a file and it appears; nothing else needs to change.
import { buildBuilding, type Building } from './plan.ts';
import type { BuildingData } from './types.ts';

const files = import.meta.glob<BuildingData>('../../data/*.json', { eager: true, import: 'default' });

export const buildings: Building[] = Object.values(files).map(buildBuilding);
export const findBuilding = (id: string | null) => buildings.find((b) => b.data.id === id) ?? buildings[0]!;
