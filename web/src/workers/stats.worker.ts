import { expose, transfer } from "comlink";
import type { H3CellRecord } from "@/types/spatial";
import { type ScopeQuery, StatsEngine } from "@/workers/statsEngine";

const engine = new StatsEngine();

const api = {
  load: (records: H3CellRecord[]) => engine.load(records),
  cellIds: (query: ScopeQuery) => engine.cellIds(query),
  query: (query: ScopeQuery) => {
    const view = engine.query(query);
    return transfer(view, [view.points.buffer, view.selectedPoints.buffer]);
  },
};

export type StatsWorker = typeof api;

expose(api);
