
import { MARKET } from './market.mjs';

// Coordinates are city blocks in a fictional map shared by every player.
// Codes, rather than screen positions or list order, travel with awarded work.
export const districts = {
    A: ['松岭学区','Pine Campus','Campus Pinar','Campus des Pins','पाइन परिसर'],
    B: ['西岸医谷','West Medical','Distrito médico','Pôle médical','पश्चिम चिकित्सा'],
    C: ['中央商务区','Downtown','Centro','Centre-ville','नगर केंद्र'],
    D: ['南湾社区','South Bay','Bahía Sur','Baie Sud','दक्षिण खाड़ी'],
    E: ['北岸工业区','North Works','Zona industrial','Parc industriel','उत्तर उद्योग'],
    F: ['东岸科技园','East Tech','Parque tecnológico','Technopôle Est','पूर्व तकनीक'],
    G: ['东城枢纽','East Junction','Terminal Este','Gare de l’Est','पूर्व जंक्शन'],
    H: ['深水港','Deepwater Port','Puerto de Aguas Profundas','Port en eau profonde','गहरा बंदरगाह'],
    R: ['云湾河道','Cloud River','Río Nube','Rivière Nuage','क्लाउड नदी']
};
export const cityLang = lang => Math.max(0, ['zh','en','es','fr','hi'].indexOf(lang));
export const districtName = (site,lang) => districts[site[0]][cityLang(lang)];
export const siteLabel = (site,lang) => districtName(site,lang)+' · '+site;
export const blockSize = 8;
export const riverHalf = 9;
const codes = Object.keys(districts);
const pad = n => String(n).padStart(2,'0');
export const lots = codes.flatMap((zone, k) => Array.from({length:zone==='R'?16:40},(_,i)=>{
    const row = zone==='R'? i : k%4*4+Math.floor(i/10);
    const x = zone==='R' ? 0 : (k<4?-1:1)*(riverHalf+blockSize*(i%10+.5));
    return {site:zone+'-'+pad(i+1), zone, x, z:(row-7.5)*blockSize, row, col:i%10};
}));
const lookup = new Map(lots.map(l=>[l.site,l]));
export const lotAt = site => lookup.get(site);
export function sectorOf(p) {
    const parts = p.catalogId?.match(/^sector-(\d+)-(\d+)/);
    return parts ? Number(parts[1]) : MARKET.findIndex(m=>m.sector===p.sector);
}
export function zoneFor(p) {
    if (/^sector-7-1(?:-|$)/.test(p.catalogId) || (!p.catalogId && p.name?.includes('桥梁'))) return 'R';
    // The grid, civic and retail sectors span more than one district.
    if (/^sector-1-1/.test(p.catalogId)) return 'F';
    if (/^sector-9-2/.test(p.catalogId)) return 'F';
    if (/^sector-11-2/.test(p.catalogId)) return 'C';
    if (/^sector-16-0/.test(p.catalogId)) return 'G';
    if (/^sector-9-1-v[01]$/.test(p.catalogId)) return 'F';
    if (/^sector-9-1-v[23]$/.test(p.catalogId)) return 'E';
    // District preference follows the sector order in MARKET.
    const zones = ['F','E','B','B','H','E','G','G','H','C','D','D','A','A','C','C','D'];
    return zones[sectorOf(p)] || 'C';
}
function hash(key) {
    let n = 2166136261;
    for (const c of key) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
    return n>>>0;
}
const pools = Object.fromEntries(codes.map(zone=>[zone,lots.filter(l=>l.zone===zone).sort((a,b)=>
    zone==='R' ? (Math.abs(a.row-7.5)-Math.abs(b.row-7.5)) :
    a.col-b.col || Math.abs(a.row-7.5)-Math.abs(b.row-7.5))]));

// Reserve saved locations first. A deterministic second pass accommodates
// repeated templates in story mode, old saves and a fully released catalog.
export function projectSites(projects) {
    const used = new Set(), result = new Map();
    for (const p of projects) {
        if (lookup.has(p.site) && !used.has(p.site)) {
            result.set(p.id,p.site);
            used.add(p.site);
        }
    }
    for (const p of projects) {
        if (result.has(p.id)) continue;
        const zone = zoneFor(p);
        const seed = hash((p.catalogId || p.sector || '')+':'+p.id);
        const options = [zone,...codes.filter(c=>c!==zone && c!=='R')];
        for (const code of options) {
            const pool = pools[code];
            const start = seed % (code==='R'?12:16);
            let found;
            for (let k=0; k<pool.length; k++) {
                const site = pool[(start+k)%pool.length].site;
                if (!used.has(site)) { found=site; break; }
            }
            if (found) { result.set(p.id,found); used.add(found); break; }
        }
    }
    return result;
}
export function assignSites(projects) {
    const sites=projectSites(projects);
    for(const p of projects) p.site=sites.get(p.id);
}

export const completion = p => p.state==='done' ? 100 : p.state==='building' && p.total>0 ?
    Math.max(0,Math.min(99,Math.floor(100*(1-p.remaining/p.total)))) : 0;
export const stageOf = p => p.state==='done'?5:p.state==='building'?1+Math.floor(completion(p)/25):0;
