/// <reference lib="webworker" />
/** Builds the ground of a battlefield off the main thread (terrain.ts). */
import { buildGround, type GroundSpec } from './terrain';

declare const self: DedicatedWorkerGlobalScope;

self.onmessage = (e: MessageEvent<{ id: number; spec: GroundSpec }>) => {
  const g = buildGround(e.data.spec);
  self.postMessage({ id: e.data.id, ground: g }, [g.position.buffer, g.normal.buffer, g.cover.buffer, g.height.buffer, g.trees.buffer]);
};
