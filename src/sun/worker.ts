import { buildBuilding } from '../building/plan.ts';
import type { BuildingData } from '../building/types.ts';
import { sunTable } from './flats.ts';

self.onmessage = (event: MessageEvent<BuildingData>) => {
  const start = performance.now();
  const table = sunTable(buildBuilding(event.data));
  self.postMessage({ id: event.data.id, table, milliseconds: performance.now() - start });
};
