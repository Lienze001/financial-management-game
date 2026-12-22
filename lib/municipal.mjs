import { frontier,lotAt,ringsFor,zonedPlan } from './city-sites.mjs';
import { landPrice,marketIndex,marketDraw,operatingTime,MONTH } from './property-market.mjs';
import { FULL_CATALOG } from './catalog-expanded.mjs';
import { projectContext } from './context.mjs';
import { raisedBudget,MAX_ROUNDS } from './retender.mjs';
const money=x=>Math.round(x*100)/100;
const month=r=>Math.floor(operatingTime(r)/MONTH);
export function citySize(r){
    return Math.max(r.expansion||0,ringsFor([...(r.projects||[]),...(r.properties||[]),...(r.cityHistory||[])].map(x=>x.site)));
}
export function landRelease(r){
    const rings=citySize(r);
    if(rings>=12)return null;
    const lots=frontier(rings),service=8+rings;
    const land=lots.reduce((n,l)=>n+landPrice(l),0);
    return {rings,sites:lots.map(l=>l.site),land,service,works:service*25,price:land+service*25};
}
export function openDistrict(r,q,owner){
    const u=r.urban??={};
    r.expansion=q.rings+1;
    (u.belts??={})[r.expansion]=q.sites;
    if(owner)for(const site of q.sites){
        const book=landPrice(lotAt(site))+q.service;
        (r.properties??=[]).push({site,company:owner.id,status:'parcel',land:book,book,revision:0});
    }
    u.version=(u.version||0)+1;
}
const labels={
    design:'片区规划设计 / District master plan',demo:'成片拆迁 / District clearance',
    clear:'单栋拆迁 / Demolition',retrofit:'旧楼更新改造 / Building retrofit'
};
const baseCost=(kind,n)=>({design:6+n*2,demo:n*7,clear:8,retrofit:18})[kind];
const reserve=(kind,n)=>raisedBudget(raisedBudget(Math.ceil(baseCost(kind,n)*1.45)));
export const clearanceBudget=()=>reserve('clear',1);
function issue(r,job,log){
    const {kind,sites,compensation}=job;
    const n=sites.length,base=baseCost(kind,n),cap=Math.ceil(base*1.45);
    const t=FULL_CATALOG.find(x=>x.catalogId==='sector-10-0-v0');
    const p={...projectContext(t),id:'p'+r.counter++,site:sites[0],sites,renewal:kind,compensation,
        name:labels[kind]+' · '+sites.join(' / '),catalogId:t.catalogId+'-city-'+kind,
        base,duration:(kind==='design'?36:kind==='retrofit'?60:30*n),state:'open',bids:{},closes:r.time+45,
        bidWindow:45,procurementVersion:3,governmentEstimate:cap,fundingLimit:cap,ceiling:cap,
        selection:'lowest',ownerType:'wa-public',publicWork:true,fundingSource:'state-local',paymentVersion:2,
        retainageRate:0,shock:.04,receiptSchedule:[{at:100,share:100,delay:0,label:['市政验收款','City payment']}]};
    r.projects.push(p);
    job.active=p.id;
    log(r,p.name+' · 市政招标 / City tender');
}
function schedule(r,kind,sites,compensation,log){
    const u=r.urban;
    const escrow=reserve(kind,sites.length)+(kind==='design'?reserve('demo',sites.length):0);
    if(u.renewal<money(escrow+compensation))return false;
    u.renewal=money(u.renewal-escrow-compensation);
    u.compensation=money((u.compensation||0)+compensation);
    const job={kind,sites,escrow,compensation};
    (u.jobs??=[]).push(job);
    (u.reserved??=[]).push(...sites);
    issue(r,job,log);
    return true;
}
export function surrender(r,d,amount,log){
    if(!r.urban||!(r.urban.renewal>=money(amount+clearanceBudget()))||
       !schedule(r,'clear',[d.site],amount,log))throw Error('市政更新资金不足 / Insufficient city funds');
    (r.urban.acquired??={})[d.site]={catalogId:d.catalogId,plan:d.plan};
    r.properties.splice(r.properties.indexOf(d),1);
}
export function settleCityJob(r,p,log){
    if(!p.renewal)return;
    const u=r.urban,job=u?.jobs?.find(j=>j.active===p.id);
    if(!job)return;
    p.archivedSite=true;
    job.escrow=money(job.escrow-p.price);
    if(job.kind==='design'){
        job.kind='demo';
        issue(r,job,log);
        return;
    }
    for(const site of job.sites){
        if(job.kind==='retrofit')(u.renewed??={})[site]=month(r);
        else {
            (u.cleared??={})[site]=true;
            if(u.acquired)delete u.acquired[site];
        }
    }
    u.reserved=u.reserved.filter(id=>!job.sites.includes(id));
    u.jobs=u.jobs.filter(j=>j!==job);
    u.renewal=money(u.renewal+job.escrow);
    u.version=(u.version||0)+1;
}
function nextRenewal(r,plan,log){
    const u=r.urban;
    if(u.jobs?.length>=3||u.renewal<reserve('retrofit',1))return;
    const used=new Set([...(u.reserved||[]),...(r.properties||[]).map(d=>d.site),
        ...(r.cityHistory||[]).map(p=>p.site),...r.projects.filter(p=>!p.archivedSite).map(p=>p.site)]);
    const stock=plan.filter(l=>l.use==='built'&&[10,11,14,15,16].includes(l.type)&&!used.has(l.site))
        .map(l=>({l,age:u.month-(u.renewed?.[l.site]??-marketDraw(r,l,'age',0,300))}))
        .filter(x=>x.age>=96).sort((a,b)=>b.age-a.age);
    const count=u.rounds||0;
    if(u.jobs?.some(job=>job.kind===['retrofit','clear','design'][count%3]))return;
    if(count%3===0){
        const row=stock.find(x=>x.age<240)||stock[0];
        if(row&&schedule(r,'retrofit',[row.l.site],0,log))u.rounds=count+1;
        return;
    }
    for(const {l,age} of stock){
        if(age<180)break;
        const other=count%3===2&&stock.find(x=>Math.hypot(x.l.x-l.x,x.l.z-l.z)===8);
        if(count%3===2&&!other)continue;
        const group=other?[{l,age},other]:[{l,age}];
        // Land plus depreciated replacement value and a 10% relocation allowance.
        const compensation=money(group.reduce((total,x)=>total+landPrice(x.l,u)+
            (x.l.type===15?65:34)*Math.max(.2,1-x.age/300),0)*1.1);
        if(schedule(r,other?'design':'clear',group.map(x=>x.l.site),compensation,log))u.rounds=count+1;
        return;
    }
}
// Pending tax can reveal a single competitor's transaction. Only settled
// city totals and public land/map data belong in the player snapshot.
export function publicWorks(u){
    if(!u)return;
    const {pendingTax,jobs,renewed,rounds,...summary}=u;
    return summary;
}
export function municipalTick(r,log){
    const u=r.urban??={};
    // A replacement bid takes over exactly one escrow. A failed last round
    // may return next quarter without paying a second relocation allowance.
    for(const job of u.jobs||[]){
        const p=r.projects.find(x=>x.id===job.active);
        if(!p||p.state==='terminated'||(p.state==='unsold'&&(p.cancelled||p.tenderRound>=MAX_ROUNDS))){
            if(p)p.archivedSite=true;
            job.retry??=month(r)+3;
            if(month(r)>=job.retry){delete job.retry;issue(r,job,log);}
        }
    }
    if(!r.time||r.time%MONTH||u.month===month(r))return;
    u.month=month(r);
    const {zones}=marketIndex(r),eco=r.economy||{};
    const residents=Object.values(zones).reduce((total,z)=>total+z.population,0);
    const activity=Math.max(.4,(100-(eco.unemployment??5)+(eco.demand||0))/95);
    u.otherTax=money(residents*.00022*activity*(eco.prices||1));
    u.lastTax=money(u.otherTax+(u.pendingTax||0));u.pendingTax=0;
    const land=money(u.lastTax*.43),roads=money(u.lastTax*.27);
    u.land=money((u.land||0)+land);
    u.street=money((u.street||0)+roads);
    u.renewal=money((u.renewal||0)+u.lastTax-land-roads);
    const q=landRelease(r);
    if(q&&u.land>=q.works){
        u.land=money(u.land-q.works);
        openDistrict(r,q);
        log(r,'税收配套 · 新增 25 块公共用地 / 25 public lots · '+q.sites[0]+' – '+q.sites.at(-1));
    }
    const plan=zonedPlan(citySize(r),u);
    if(u.street>=40){
        const roads=u.roads??={},owned=new Set((r.properties||[]).map(d=>d.site));
        const candidates=plan.filter(l=>l.zone!=='R'&&l.type!==7&&l.use!=='park'&&l.row>0&&(roads[l.site]||0)<3);
        const rank=l=>(owned.has(l.site)?300:0)-(roads[l.site]||0)*60+marketDraw(r,l,'road',u.month,60);
        const choice=candidates.sort((a,b)=>rank(b)-rank(a))[0];
        if(choice){
            u.street=money(u.street-40);
            u.lastRoad=choice.site;
            roads[choice.site]=(roads[choice.site]||0)+1;
            u.version=(u.version||0)+1;
            log(r,choice.site+' · 道路升级 / Road upgraded Lv.'+roads[choice.site]);
        }
    }
    if(u.month%6===0)nextRenewal(r,plan,log);
}
