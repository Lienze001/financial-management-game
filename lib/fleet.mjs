import { isCareer } from './calendar.mjs';
import { participates } from './ownership.mjs';

// Keep self-build keys separate from contract ids and identical to the map pins.
export const buildId = site => 'owned-' + site;
export const equipmentLabels = {
    excavator: ['挖掘机','Excavator','管网、道路和场地工程','Utilities, roads and site work'],
    crane: ['起重机','Crane','桥梁、住宅和办公楼','Bridges, housing and offices'],
    plant: ['加工设备','Processing plant','机电、厂房和仓储','Systems, factories and warehouses']
};
export function bestMachine(job) {
    const catalog = job.catalogId || '';
    const sector = Number(catalog.split('-')[1]);
    if (sector === 7 && catalog.startsWith('sector-7-1-')) return 'crane';
    if ([4,6,7].includes(sector)) return 'excavator';
    if ([0,1,5,8,16].includes(sector)) return 'plant';
    return 'crane';
}

export function ratedBonus(machine, matched = true) {
    if (!machine || machine.condition <= .2) return 0;
    return (matched ? .24 : .08) * machine.condition * (machine.model==='heavy'?1.25:machine.model==='compact'?.8:1);
}
export const bonus = (machine, job) => ratedBonus(machine, machine?.kind === bestMachine(job));
export const upkeep = (machine, hours, duration) => machine.replacement * .06 * hours / duration;
export const onSite = (r, id) => r.institutions?.equipment.find(e => e.project === id);
export function recommended(r, owner, job) {
    let best;
    for (const e of r.institutions?.equipment || []) {
        if (e.owner !== owner || e.price != null || e.project || e.condition <= .2) continue;
        if (!best || bonus(e,job) > bonus(best,job)) best=e;
    }
    return best;
}
function deploy(e, id) {
    e.project=id;
    e.revision++;
}
export function equipJob(r, owner, job) {
    if (!isCareer(r) || onSite(r,job.id)) return;
    const e=recommended(r,owner,job);
    if (e) deploy(e,job.id);
}
export function releaseMachines(r,id) {
    for (const e of r.institutions?.equipment || []) if(e.project===id) deploy(e,null);
}

export function dispatch(r,t,e,id) {
    if (!isCareer(r) || e.owner!==t.id || e.price!=null)
        throw Error('只能调度本公司未挂牌的设备 / Use your own unlisted machines');
    if (id === null) {
        if (!e.project) throw Error('设备已闲置 / Already idle');
    } else {
        const contract=r.projects.find(p=>p.id===id && p.state==='building' && participates(p,t.id));
        const parcel=r.properties?.find(d=>buildId(d.site)===id && d.status==='building' && d.company===t.id);
        if (!contract && !parcel) throw Error('请选择本公司在建工程 / Select an active company site');
        if (e.condition<=.2) throw Error('设备已到使用年限 / Machine worn out');
        if (onSite(r,id)) throw Error('先调回该工地的设备 / Recall the current machine first');
    }
    deploy(e,id);
}
