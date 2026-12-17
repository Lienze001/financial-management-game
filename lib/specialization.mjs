import { isCareer } from './calendar.mjs';
import { isSpecialty, SPECIALTY_KEYS } from './upgrades.mjs';

// A diminishing return up to +20. Apply the floor to original construction
// cost, not to the amount remaining after cost control and procurement.
export function specialtyRate(excess) {
    const n = Math.max(0, Math.min(20, excess));
    return 2.4 * n / (100 + n);
}

export function specialtyPricing(r, p, t, before, original = p.base ?? before) {
    if (!isCareer(r)) return null;
    const tracks = SPECIALTY_KEYS.filter(k => (p.requirements?.[k] || 0) > 0);
    if (!tracks.length && isSpecialty(p.specialty)) tracks.push(p.specialty);
    if (!tracks.length) return null;
    const parts = tracks.map(kind => {
        const required = p.requirements?.[kind] || 0;
        const level = t.levels[kind] || 0;
        const excess = Math.max(0, level - required);
        return { kind, level, required, excess, rate: specialtyRate(excess) };
    });
    // Split cross-discipline work evenly. Never compound multiple discounts.
    const nominal = parts.reduce((sum, x) => sum + x.rate, 0) / parts.length;
    // Integer ledger ticks ($100). Round the floor up so even a fractional
    // tick below 60% cannot be charged. Fatigue is a separate surcharge.
    const ticks = Math.round(before * 100);
    const floor = Math.ceil(Math.round(original * 100) * 3 / 5);
    const requested = Math.round(ticks * nominal);
    const saved = Math.max(0, Math.min(requested, ticks - floor));
    return {
        parts, rate: saved < requested ? saved / ticks : nominal,
        capped: ticks - saved <= floor, before, saved: saved / 100, cost: (ticks - saved) / 100
    };
}

// Simulated commercial capabilities, not legal license categories.
export function specialtyRequirements(p) {
    const [, s0, i0] = (p.catalogId || '').split('-'), s = Number(s0), i = Number(i0);
    if (!Number.isInteger(s) || !Number.isInteger(i))
        return {};
    const track = s === 0 ? 'digital' : [1, 5].includes(s) ? 'industrial' : [2, 3].includes(s) ? 'medical' : [4, 6, 7, 9].includes(s) ? 'infrastructure' : 'buildings';
    // Each sector retains an entry project. Smaller building sectors remain accessible longer.
    if (i === 0 || (['buildings'].includes(track) && i === 1))
        return {};
    const level = i === 1 ? 1 : 2, req = { [track]: level };
    // Different delivery risks, rather than the same safety/compliance/insurance ladder.
    const support = track === 'digital' ? 'insurance' : track === 'industrial' ? 'safety' : track === 'medical' ? 'compliance' : track === 'infrastructure' ? (s === 9 ? 'compliance' : 'safety') : (s === 14 ? 'insurance' : 'compliance');
    if (level === 2)
        req[support] = 1;
    return req;
}
