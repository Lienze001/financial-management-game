import { zonedPlan,roadPremium, lotAt, ringsFor, sectorOf, blockSize } from './city-sites.mjs';

// Prices are in USD 10k. One operating month is 60 ticks in either clock.
export const MONTH = 60;
export const VISIT = 12;
export const PLANS = {
    homes:{title:['花园公寓','Garden apartments'],template:'sector-10-0-v0',cost:34,seconds:80,preferred:'ABD',rent:.024},
    shops:{title:['沿街商铺','High street shops'],template:'sector-16-0-v0',cost:24,seconds:65,preferred:'CDG',rent:.021},
    office:{title:['办公楼','Offices'],template:'sector-15-1-v0',cost:65,seconds:130,preferred:'BCF',rent:.026},
    depot:{title:['物流仓库','Warehouse'],template:'sector-8-0-v0',cost:40,seconds:95,preferred:'EGH',rent:.022},
    hq:{title:['总部大楼建设','Corporate headquarters'],template:'sector-15-1-v0',cost:125,seconds:180,preferred:'BCF',rent:.017}
};
export const TIERS = [
    {min:130,title:['供不应求','Shortage'],factor:1.30,occupancy:98,buyer:80},
    {min:110,title:['需求旺盛','Strong'],factor:1.15,occupancy:90,buyer:60},
    {min:90,title:['供需平衡','Balanced'],factor:1,occupancy:75,buyer:40},
    {min:70,title:['供过于求','Oversupply'],factor:.80,occupancy:50,buyer:22},
    {min:0,title:['市场饱和','Saturated'],factor:.60,occupancy:25,buyer:8}
];
const basePopulation={A:28000,B:23000,C:31000,D:40000,E:12000,F:20000,G:26000,H:10000};
const sectors={10:'homes',16:'shops',15:'office',8:'depot'};
const round=n=>Math.round(n*100)/100;
export function landPrice(l,u){
    return round((({A:15,B:18,C:26,D:14,E:10,F:19,G:13,H:12})[l.zone]+Math.max(0,6-l.col)+(l.col===0?5:0))*(1+roadPremium(l,u)/100));
}
export const wearAt=(d,month)=>Math.min(80,Math.floor(Math.max(0,month-(d?.refitMonth??d?.builtMonth??month)-6)*.65));
export const maintenanceFor=(d,wear=0)=>round(PLANS[d.plan].cost*.005*(1+wear/50));
export const finishedProperty=d=>['ready','listed','leased'].includes(d.status);
export const operatingTime=r=>((r.solo?.year||r.career?.year||(r.career&&r.round)||1)-1)*720+(r.time||0);

// Index observable buildings once per settlement batch. A completed contract
// can appear in both history and this year's invoices, or on an owner's parcel.
export function marketIndex(r={}){
    const stock=new Map(), facilities=[], zones={};
    const sites=[...(r.cityHistory||[]),...(r.projects||[]),...(r.properties||[])];
    const plan=zonedPlan(Math.max(r.expansion||0,ringsFor(sites.map(d=>d.site))),r.urban);
    const put=(site,sector,kind,weight,existing=false)=>{
        const l=lotAt(site);
        if(l&&l.zone!=='R')stock.set(site,{l,sector,kind,weight,existing});
    };
    for(const l of plan)if(l.use==='built')put(l.site,l.type,sectors[l.type],1,true);
    for(const p of [...(r.cityHistory||[]),...(r.projects||[])]){
        if(p.renewal||p.developer||p.archivedSite||!p.site||!['building','done'].includes(p.state))continue;
        if(p.state==='building'&&stock.has(p.site))continue;
        const sector=sectorOf(p);
        put(p.site,sector,sectors[sector],p.state==='done'?1:.5,lotAt(p.site)?.use==='built');
    }
    for(const d of r.properties||[]){
        if(!d.plan)continue;
        const complete=finishedProperty(d)||d.status==='sold';
        const weight=complete?1:(['building','contracting'].includes(d.status) ? .5 : 0);
        if(weight)put(d.site,null,d.plan,weight);
    }
    for(const [site,building] of Object.entries(r.urban?.acquired||{})){
        put(site,null,building.plan,1);
    }
    const month=Math.floor(operatingTime(r)/MONTH);
    const economy=r.economy;
    const cycle=economy?.demand??(month?marketDraw(r,{site:'city'},'trade',month,25)-12:0);
    for(const [zone,base] of Object.entries(basePopulation)){
        zones[zone]={base,population:base,stock:{},jobs:0,homes:0};
    }
    for(const {l,sector,kind,weight,existing} of stock.values()){
        const z=zones[l.zone];
        if(kind){
            const row=z.stock[kind]??={built:0,building:0,baseline:0};
            if(existing)row.baseline++;
            if(weight===1)row.built++;else row.building++;
        }
        if(weight<1)continue;
        const facility=[12,13].includes(sector)?'school':[2,3].includes(sector)?'medical':[6,7].includes(sector)?'transit':null;
        if(facility)facilities.push({l,facility});
        if(!existing){
            if(kind==='homes')z.homes++;
            else if(kind||facility||[0,5].includes(sector))z.jobs++;
        }
    }
    for(const [key,z] of Object.entries(zones)){
        const growth=(economy?economy.population/100:Math.min(.28,month*.002))+cycle/400;
        z.population=Math.round(z.base*(1+growth)+Math.min(z.base*.35,z.jobs*360+z.homes*230));
    }
    const assets=new Map((r.properties||[]).filter(finishedProperty).map(d=>[d.site,d]));
    return {zones,facilities,cycle,month,economy,urban:r.urban,assets};
}
export function marketQuote(l,kind,index){
    const plan=PLANS[kind],z=index.zones[l.zone],preferred=plan.preferred.includes(l.zone);
    const {built=0,building=0,baseline=0}=z.stock[kind]||{};
    const near={school:0,medical:0,transit:0};
    for(const {l:other,facility} of index.facilities)
        if(Math.hypot(l.x-other.x,l.z-other.z)<=3*blockSize)near[facility]++;
    const weights={homes:[5,4,3],shops:[3,3,6],hq:[1,3,6],office:[1,3,6],depot:[0,0,7]}[kind];
    const amenities=Math.min(15,Object.values(near).reduce((n,count,i)=>n+Math.min(2,count)*weights[i],0));
    const population=Math.round((z.population/z.base-1)*({homes:100,shops:115,hq:65,office:65,depot:40})[kind]);
    // Incumbent supply is part of each district's starting equilibrium.
    // Sold properties stay in stock. Projects under construction count halfway.
    const supply=Math.round(10*(built-baseline+.5*building));
    const eco=index.economy;
    const consumption=eco?Math.round((5-eco.unemployment)*(kind==='shops'?3:1)):0;
    const score=Math.max(0,consumption+(preferred?122:94)+population+amenities+index.cycle-supply);
    const tier=TIERS.find(x=>score>=x.min);
    const d=index.assets?.get(l.site);
    const age=Math.max(0,index.month-(d?.builtMonth??index.month));
    const wear=wearAt(d,index.month);
    const access=roadPremium(l,index.urban);
    const value=(landPrice(l,index.urban)+plan.cost*1.36*(1-wear/100))*tier.factor*(eco?.prices||1);
    const sale=round(value*(eco?1+(eco.bubble+(4-eco.rate)*2)/100:1));
    return {score,age,wear,access,preferred,near,amenities,population:z.population,populationImpact:population,cycle:index.cycle,
        built,building,supply,tier:TIERS.indexOf(tier),occupancy:tier.occupancy,sale,rent:round(value*plan.rent),maintenance:maintenanceFor({plan:kind},wear)};
}
export function buyerChance(q,ask){
    // Price above 125% of the current valuation attracts no buyers.
    const premium=ask/q.sale-1;
    if(premium>.25)return 0;
    return Math.min(98,Math.max(1,Math.round(TIERS[q.tier].buyer*Math.exp(-6*premium))));
}
// Stable city/site/time draws survive CAS retries, offline catch-up and reloads.
export function marketDraw(r,d,event,period,range=100){
    const text=[r.career?.world||r.code,d.site,event,period].join('|');
    let h=2166136261;
    for(const ch of text)h=Math.imul(h^ch.charCodeAt(0),16777619);
    h=Math.imul(h^(h>>>16),0x85ebca6b);
    h=Math.imul(h^(h>>>13),0xc2b2ae35);
    return ((h^(h>>>16))>>>0)%range;
}
