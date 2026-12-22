
import { FULL_CATALOG } from './catalog-expanded.mjs';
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
// Land use exists before a procurement notice. The plan contains no room
// state, hidden estimates, or release order. Existing buildings are indexed by trade.
export function workKind(p) {
    if(p.renewal)return 'renew';
    if(p.property||p.developer)return 'new';
    const base=p.name?.split(' · ')[0] || '';
    if (zoneFor(p)==='R') return 'bridge';
    if (sectorOf(p)===7) return 'road';
    if (/-v1$/.test(p.catalogId) || /扩建/.test(base)) return 'expand';
    return /改造|加固|升级|修复|翻新|节能|互通/.test(base) ? 'renew' : 'new';
}
const needsLand=p=>workKind(p)==='new';
const byZone = new Map(codes.map(zone=>[zone,lots.filter(l=>l.zone===zone)]));
const seeded = (l)=>hash('cloud-bay:'+l.site)%1000;
for (const [zone,group] of byZone) {
    const existing=FULL_CATALOG.filter(p=>zoneFor(p)===zone && !needsLand(p));
    const future=FULL_CATALOG.filter(p=>zoneFor(p)===zone && needsLand(p));
    // A denser core and undeveloped edges, interspersed with small infill sites.
    const score=l=>seeded(l)*.73 + l.col*61 + (l.row%4===3?78:0);
    const order=group.slice().sort((a,b)=>score(a)-score(b));
    if(zone==='R') {
        const rows=[1,3,6,9,12,14];
        for(const l of group) l.use=rows.includes(l.row)?'crossing':'water';
        continue;
    }
    existing.sort((a,b)=>hash('fabric'+a.catalogId)-hash('fabric'+b.catalogId));
    order.forEach((l,i)=>{
        const original=existing[i];
        l.use=original?'built':i<existing.length+future.length?'vacant':'park';
        if(original) l.type=sectorOf(original);
    });
}

// Each outer belt adds eight parcels per district. Inner parcels never move.
const belts=new Map();
const trades=Object.fromEntries(codes.map(z=>[z,[...new Set(byZone.get(z).filter(l=>l.use==='built').map(l=>l.type))]]));
export function cityPlan(rings=0) {
    if(!rings)return lots;
    if(belts.has(rings))return belts.get(rings);
    const plan=cityPlan(rings-1).slice();
    for (const [k,zone] of codes.slice(0,8).entries())for(let i=0;i<8;i++) {
        const row=k%4*4+Math.floor(i/2),col=10+(rings-1)*2+i%2;
        const site=zone+'-'+pad(41+(rings-1)*8+i);
        const l={site,zone,row,col,x:(k<4?-1:1)*(riverHalf+blockSize*(col+.5)),z:(row-7.5)*blockSize,use:'vacant'};
        // Each belt also has established infrastructure for future renovation contracts.
        const types=trades[zone];
        if(i<types.length){ l.use='built';l.type=types[i]; }
        plan.push(l);
        lookup.set(site,l);
    }
    belts.set(rings,plan);
    return plan;
}
export function ringsFor(sites) {
    let max=0;
    for(const site of sites){
        if(!/^[A-H]-\d{2,5}$/.test(site||'')) continue;
        max=Math.max(max,Math.ceil((Number(site.slice(2))-40)/8));
    }
    return Math.min(max,64);
}
export function projectSites(projects,history=[],properties=[],city=null) {
    projects=projects.filter(p=>!p.archivedSite);
    const used=new Set(), result=new Map(), current=new Set(projects);
    let rings=ringsFor([...history,...projects,...properties].map(p=>p.site));
    rings=Math.max(rings,city?.expansion||0);
    const plan=zonedPlan(rings,city?.urban);
    for (const p of [...projects,...history]) {
        if (lookup.has(p.site) && !used.has(p.site)) {
            if (current.has(p)) result.set(p.id,p.site);
            used.add(p.site);
        }
    }
    for (const d of properties)used.add(d.site);
    for(const site of city?.urban?.reserved||[])used.add(site);
    for (const p of projects) {
        if (result.has(p.id)) continue;
        const zone=zoneFor(p),type=sectorOf(p),fresh=needsLand(p);
        const seed=hash((p.catalogId || p.sector || '')+':'+p.id);
        const available=l=>l.zone===zone && !used.has(l.site);
        const compatible=l=>zone==='R'?l.use==='crossing':fresh?l.use==='vacant':l.use==='built'&&l.type===type;
        let options=(city?plan:cityPlan(rings)).filter(l=>available(l)&&compatible(l));
        if(!options.length && !fresh) {
            // Only a renovation can return to an earlier, fully settled asset.
            const current=new Set(result.values());
            options=history.filter(h=>!properties.some(d=>d.site===h.site)&&sectorOf(h)===type && h.site[0]===zone && !current.has(h.site)).map(h=>lotAt(h.site)).filter(Boolean);
        }
        if(!options.length && zone==='R')options=lots.filter(l=>available(l)&&l.use==='water');
        if(!options.length && zone!=='R'){
            // Repeated scenarios can use an additional vacant development belt.
            if(city&&fresh)options=plan.filter(l=>l.use==='vacant'&&!used.has(l.site));
            if(!city&&rings<64)options=cityPlan(++rings).filter(l=>available(l)&&compatible(l));
        }
        options.sort((a,b)=>a.col-b.col||Math.abs(a.row-7.5)-Math.abs(b.row-7.5));
        if(!options.length)continue;
        const site=options[seed%Math.min(options.length,6)].site;
        result.set(p.id,site);used.add(site);
    }
    return result;
}
export function assignSites(projects,history=[],properties=[],city=null) {
    const sites=projectSites(projects,history,properties,city);
    for(const p of projects) {
        if(!p.archivedSite)p.site=sites.get(p.id);
        labelWork(p);
    }
}
// A legacy save may have been created when all introductory tenders used
// one generic maintenance label. Change display labels without touching costs.
export function labelWork(p) {
    if(!p.name?.includes('维护与适应性改造')||!needsLand(p))return;
    p.name=p.name.replace('维护与适应性改造','新建工程');
    for(const key of ['costSchedule','receiptSchedule'])if(p[key]){
        p[key]=p[key].map(row=>({...row,label:row.label.map(text=>text.replace('维护与适应性改造','新建工程').replace('Maintenance & adaptation','New construction'))}));
    }
}

export const completion = p => p.state==='done' ? 100 : ['building','terminated'].includes(p.state) && p.total>0 ?
    Math.max(0,Math.min(99,Math.floor(100*(1-p.remaining/p.total)))) : 0;
export const stageOf = p => p.state==='done'?5:p.state==='building'||p.state==='terminated'?1+Math.floor(completion(p)/25):0;

// Funded land releases overlay the shared immutable grid. A block not
// included in the concession stays green, with no title to trade.
export function zonedLot(l,u) {
    if(!l||!u)return l;
    const belt=l.col>=10&&u.belts?.[Math.floor((l.col-10)/2)+1];
    const use=u.cleared?.[l.site]?'vacant':belt?belt.includes(l.site)?'vacant':'park':l.use;
    const level=u.roads?.[l.site]||0;
    return use===l.use&&!level?l:{...l,use,type:use==='built'?l.type:undefined,level};
}
export const zonedPlan=(rings,u)=>cityPlan(rings).map(l=>zonedLot(l,u));
export function frontier(rings) {
    const side=rings%2?-1:1;
    return cityPlan(rings+1).slice(-64).filter(l=>l.x*side>0).slice(3,28);
}
export function roadPremium(l,u) {
    let points=0;
    for(const [id,level] of Object.entries(u?.roads||{})){
        const s=lotAt(id);
        if(!s)continue;
        const distance=Math.hypot(s.x-l.x,s.z-blockSize/2-l.z)/blockSize;
        if(distance<1.6)points+=level*(distance<=.55?6:3);
    }
    return Math.min(24,points);
}
