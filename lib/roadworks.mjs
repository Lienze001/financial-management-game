// Contracts keep their historic G codes. Only the display point moves, so
// ownership, market distances and land availability survive loading old cities.
import { blockSize, sectorOf, stageOf } from './city-sites.mjs';

export function streetSite(lot, project=null) {
    if (!lot || lot.zone==='R' || (lot.type!==7 && (!project || sectorOf(project)!==7))) return lot;
    const half=blockSize/2;
    // Use an interior junction even at the eastern end of an expansion belt.
    const side=lot.col>=9 ? -1 : 1;
    const interchange=/^sector-7-2(?:-|$)/.test(project?.catalogId) || /互通/.test(project?.name);
    const widening=!interchange && (/-v1$/.test(project?.catalogId) || /扩建/.test(project?.name));
    const stage=project ? stageOf(project) : 0;
    const deck=interchange && stage>=3 ? 1.22 : 0;
    return {...lot, x:lot.x+side*half, z:lot.z-half, street:true, side, interchange, widening,
        stage, deck, halfLength:half-.06, halfWidth:.79};
}

export function roadHeight(distance,site) {
    // Flat span over both through lanes, graded approaches on either side.
    return site.deck*Math.min(1,Math.max(0,(3.94-Math.abs(distance))/2.67));
}

export function roadRows(plan,bySite) {
    const rows=new Map();
    for (const l of plan) {
        if (l.type!==7) continue;
        const s=streetSite(l,bySite.get(l.site));
        if(!rows.has(s.z))rows.set(s.z,[]);
        rows.get(s.z).push(s);
    }
    return rows;
}

// The active work lane closes before the junction. Keep the cross street
// clear of the work crew until the finished junction reopens.
export function trafficBlocked(junctions,x,z,clearance) {
    return junctions.some(s=>s.stage>0 && s.stage<5 && Math.abs(s.x-x)<.1 &&
        Math.abs(s.z-z)<clearance+.86);
}
