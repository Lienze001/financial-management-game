import { isCareer } from './calendar.mjs';
import { requirements } from './compliance.mjs';
// Short rounds unlock tiers. Careers draw directly from the entire shuffled deck.
export function projectTier(project, specialized = false) { if (project.modelVersion === 2)
    return project.releaseTier; const values = Object.values(requirements(project, specialized)); if (specialized)
    return values.length ? Math.max(...values) : 0; return !values.length ? 0 : values.length === 1 && values[0] === 1 ? 1 : 2; }
export function releaseStage(r) { if (isCareer(r)) return null; if (r.modelVersion === 2)
    return r.time < Math.ceil(r.duration * .2) ? 0 : r.time < Math.ceil(r.duration * .4) ? 1 : r.time < Math.ceil(r.duration * .6) ? 2 : 3; return r.time < Math.ceil(r.duration * .25) ? 0 : r.time < Math.ceil(r.duration * .5) ? 1 : 2; }
export function nextUnlock(r) { if (isCareer(r)) return null; const stage = releaseStage(r); if (r.modelVersion === 2)
    return stage < 3 ? Math.ceil(r.duration * [.2, .4, .6][stage]) : null; return stage === 0 ? Math.ceil(r.duration * .25) : stage === 1 ? Math.ceil(r.duration * .5) : null; }
export function availableIndices(r, catalog) { if (isCareer(r)) return r.pool.slice(); return r.pool.filter(i => r.releaseVersion !== 1 || projectTier(catalog[i], r.specialtyVersion === 1) <= releaseStage(r)); }
