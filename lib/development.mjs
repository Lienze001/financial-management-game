import { raisedBudget } from './retender.mjs';
import { isCareer } from './calendar.mjs';
import { specialtyPricing } from './specialization.mjs';
import { buildId, equipJob, releaseMachines, bonus, onSite } from './fleet.mjs';
import { cityPlan, ringsFor, projectSites } from './city-sites.mjs';
import { FULL_CATALOG } from './catalog-expanded.mjs';
import { projectContext } from './context.mjs';
import { crewUse } from './management.mjs';
import { cashEvent } from './debrief.mjs';

// All prices are simulation values, in USD 10,000. The server derives every
// quote from the actual lot. The client only chooses a use and a tender cap.
export const PLANS = {
    homes:{title:['花园公寓','Garden apartments'],template:'sector-10-0-v0',cost:34,seconds:80,preferred:'ABD',rent:.024},
    shops:{title:['沿街商铺','High street shops'],template:'sector-16-0-v0',cost:24,seconds:65,preferred:'CDG',rent:.021},
    office:{title:['办公楼','Offices'],template:'sector-15-1-v0',cost:65,seconds:130,preferred:'BCF',rent:.026},
    depot:{title:['物流仓库','Warehouse'],template:'sector-8-0-v0',cost:40,seconds:95,preferred:'EGH',rent:.022}
};
const round=n=>Math.round(n*100)/100;
export function landPrice(l){
    return ({A:15,B:18,C:26,D:14,E:10,F:19,G:13,H:12})[l.zone]+Math.max(0,6-l.col)+(l.col===0?5:0);
}
export function developmentQuote(l,kind,t,r=null){
    const plan=PLANS[kind],land=landPrice(l),preferred=plan.preferred.includes(l.zone);
    const before=Math.ceil(plan.cost*(1-.035*(t.levels.cost||0)-.01*(t.levels.procurement||0))*(t.fatigue>=70?1.1:1));
    const template=FULL_CATALOG.find(p=>p.catalogId===plan.template);
    const savings=specialtyPricing(r,template,t,before,plan.cost);
    const cost=savings?.cost??before;
    const seconds=Math.ceil(plan.seconds*(1-.05*(t.levels.speed||0)-.01*(t.levels.technology||0)));
    const sale=Math.round(land+plan.cost*(preferred?1.59:1.36));
    return {cost,...(savings?{savings}:{}),seconds,land,sale,preferred,rent:round(sale*plan.rent),budget:Math.ceil(plan.cost*1.36)};
}
export const canDevelop=r=>!!r.financeVersion&&(!r.solo||r.solo.mode==='free');
export const ownBuilds=(r,t)=>(r.properties||[]).filter(d=>d.company===t.id&&d.status==='building');
export const heldBy=(r,t)=>(r.properties||[]).filter(d=>d.company===t.id&&d.status!=='sold');
export function propertyAssets(r,t) {
    const owned=heldBy(r,t);
    return {estate:round(owned.reduce((n,d)=>n+d.book,0)),escrow:round(owned.reduce((n,d)=>n+(d.escrow||0),0))};
}
function availableLot(r,site) {
    const occupied=new Set([...projectSites(r.projects,r.cityHistory,r.properties).values(),...(r.cityHistory||[]).map(p=>p.site),...(r.properties||[]).map(p=>p.site)]);
    const l=cityPlan(ringsFor(occupied)).find(l=>l.site===site);
    if(!l||l.use!=='vacant'||occupied.has(site))throw Error('地块已被占用或不可购买 / Parcel unavailable');
    return l;
}
function moveCash(r,t,d,amount,type){
    t.cash=round(t.cash+amount);
    cashEvent(r,t,amount,type,{project:d.site});
}
function charge(r,t,d,value,type){
    if(t.cash<value)throw Error('可用现金不足 / Insufficient cash');
    moveCash(r,t,d,-value,type);
}
function parcel(r,a){
    const d=r.properties?.find(d=>d.site===a.site);
    if(!d)throw Error('地块不存在 / Unknown parcel');
    return d;
}
function quote(r,t,a){
    if(typeof a.plan!=='string'||!Object.hasOwn(PLANS,a.plan))throw Error('请选择建筑类型 / Select a building type');
    parcel(r,a);
    const l=cityPlan(ringsFor([a.site])).find(l=>l.site===a.site);
    return developmentQuote(l,a.plan,t,r);
}
export function propertyAmount(r,t,a){
    if(a.type==='land_buy')return landPrice(availableLot(r,a.site));
    if(a.type==='estate_build')return quote(r,t,a).cost;
    if(a.type==='estate_post')return Number(a.amount);
    if(a.type==='estate_sell')return parcel(r,a).sale;
    return 0;
}
function publish(r,t,d,plan,cap){
    const template=FULL_CATALOG.find(p=>p.catalogId===plan.template);
    const id='p'+r.counter++;
    const p={...projectContext(template),id,site:d.site,developer:t.id,limit:cap,
        name:plan.title[0]+' · '+d.site,base:plan.cost,duration:plan.seconds,
        ...(isCareer(r)&&d.lastTender&&PLANS[d.lastTender.plan]===plan
            ?{tenderRound:(d.lastTender.round||1)+1,previousCap:d.lastTender.cap}:{}),
        state:'open',bids:{},bidWindow:45,closes:r.time+45,procurementVersion:3,
        governmentEstimate:cap,fundingLimit:cap,ceiling:cap,paymentVersion:2,
        selection:'lowest',publicWork:false,invited:false,ownerType:'private',fundingSource:'private',
        retainageRate:0,shock:.04,receiptSchedule:[{at:100,share:100,delay:0,label:['竣工托管款','Completion escrow']}]};
    r.projects.push(p);
    Object.assign(d,{project:id,status:'tender',escrow:cap});
}
function earn(r,t,d,n,type,cost=0){
    moveCash(r,t,d,n,type);
    t.revenue=round(t.revenue+n);
    t.profit=round(t.profit+n-cost);
    if(type==='estate_rent')t.rentalIncome=round((t.rentalIncome||0)+n);
    if(type==='estate_sale')t.propertyCost=round((t.propertyCost||0)+cost);
}
export function propertyAction(r,t,a,log){
    if(!canDevelop(r))throw Error('固定挑战不开放新开发 / Development is available in career and multiplayer');
    if(a.type==='land_buy'){
        const price=landPrice(availableLot(r,a.site));
        const d={site:a.site,company:t.id,status:'parcel',land:price,book:price,revision:0};
        charge(r,t,d,price,'land_buy');
        (r.properties??=[]).push(d);
        log(r,t.name+' · '+d.site+' · 购地 / Land purchased');
        return;
    }
    const d=parcel(r,a);
    if(d.company!==t.id||d.status==='sold')throw Error('仅产权方可操作 / Property owner only');
    if(a.revision!==d.revision)throw Error('地块状态已改变 / Parcel changed');
    if(a.type==='estate_build'||a.type==='estate_post'){
        if(d.status!=='parcel')throw Error('此地块已有项目 / Already developed');
        const q=quote(r,t,a),plan=PLANS[a.plan];
        if(a.type==='estate_build'){
            if(t.restUntil>r.time||crewUse(r,t)>=1+t.levels.crew)throw Error('需要一支空闲施工队 / One free crew required');
            if(!r.career&&!r.solo&&r.time+Math.ceil(q.seconds/.68)>r.duration)throw Error('本局剩余工期不足 / Too late to build');
            charge(r,t,d,q.cost,'estate_build');
            Object.assign(d,{status:'building',...(q.savings?{buildSavings:q.savings}:{}),builder:t.id,total:q.seconds,remaining:q.seconds,book:round(d.land+q.cost)});
        }else{
            const cap=Number(a.amount);
            if(!Number.isSafeInteger(cap)||cap<Math.ceil(plan.cost*.85)||cap>plan.cost*2)throw Error('发标预算超出范围 / Invalid tender cap');
            if(r.duration-r.time<46||(!r.career&&!r.solo&&r.time+45+Math.ceil(plan.seconds/.65)>r.duration))throw Error('本期剩余时间不足 / Not enough time to tender');
            charge(r,t,d,cap,'estate_escrow');
            publish(r,t,d,plan,cap);
        }
        delete d.lastTender;
        Object.assign(d,{plan:a.plan,sale:q.sale,rent:q.rent,catalogId:plan.template});
        if (d.status==='building') equipJob(r,t.id,{id:buildId(d.site),catalogId:d.catalogId});
        log(r,t.name+' · '+d.site+' · '+plan.title[0]+(d.status==='tender'?' · 公开招标 / Open tender':' · 自建开工 / Self-build'));
    }else if(a.type==='estate_lease'&&d.status==='ready'){
        d.status='leased';d.nextRent=r.time+60;
    }else if(a.type==='estate_vacate'&&d.status==='leased'){
        d.status='ready';delete d.nextRent;
    }else if(a.type==='estate_sell'&&d.status==='ready'){
        earn(r,t,d,d.sale,'estate_sale',d.book);
        d.status='sold';d.soldFor=d.sale;d.book=0;
        log(r,t.name+' · '+d.site+' · 已出售 / Sold');
    }else throw Error('当前地块状态不允许此操作 / Invalid property state');
    d.revision++;
}
// Escrow is a restricted asset until the building is delivered. On failure
// the developer keeps the land and the contractor bears its own sunk costs.
export function reconcileDevelopment(r,p) {
    if(!p.developer)return;
    const d=r.properties.find(d=>d.project===p.id),t=r.teams.find(t=>t.id===p.developer);
    if(!d||!['tender','contracting'].includes(d.status))return;
    if(['terminated','unsold'].includes(p.state)){
        if(d.escrow)moveCash(r,t,d,d.escrow,'estate_refund');
        if(isCareer(r)&&p.state==='unsold'&&!p.cancelled)d.lastTender={
            plan:d.plan,cap:p.limit,round:p.tenderRound||1,closedAt:r.time,
            suggested:raisedBudget(p.limit,PLANS[d.plan].cost*2)
        };
        p.archivedSite=true;
        Object.assign(d,{status:'parcel',escrow:0});
        for(const key of ['project','builder','plan','catalogId','rent','sale'])delete d[key];
    }else if(p.state==='building'&&d.status==='tender'){
        if(d.escrow>p.price)moveCash(r,t,d,d.escrow-p.price,'estate_refund');
        Object.assign(d,{escrow:p.price,status:'contracting',builder:p.owner});
    }else if(p.state==='done'&&d.status==='contracting'){
        d.book=round(d.land+d.escrow);
        d.escrow=0;d.status='ready';
    }else return;
    d.revision++;
}
export function tickProperties(r,log){
    for(const d of r.properties||[]){
        if(!['building','leased'].includes(d.status))continue;
        const t=r.teams.find(t=>t.id===d.company);
        if(!t||t.bankrupt)continue;
        if(d.status==='building'){
            const id=buildId(d.site);
            const speed=1+bonus(onSite(r,id),d);
            d.remaining=Math.max(0,d.remaining-speed*(t.fatigue>=70?.8:1)*((t.staffGapUntil||0)>r.time?.85:1));
            if(!d.remaining){
                releaseMachines(r,id);
                d.status='ready';d.revision++;
                log(r,t.name+' · '+d.site+' · 竣工，可出售或出租 / Ready to sell or lease');
            }
        }else if(r.time>=d.nextRent){
            earn(r,t,d,d.rent,'estate_rent');
            d.collected=round((d.collected||0)+d.rent);d.nextRent+=60;
        }
    }
}
export function propertyView(r,t){
    return (r.properties||[]).map(d=>t?.id===d.company?{...d,
        ...(d.lastTender&&!d.lastTender.suggested?{lastTender:{...d.lastTender,
            suggested:raisedBudget(d.lastTender.cap,PLANS[d.lastTender.plan].cost*2)}}:{})
    }:{
        site:d.site,company:d.company,plan:d.plan,catalogId:d.catalogId,status:d.status,
        project:d.project,builder:d.builder,total:d.total,remaining:d.remaining
    });
}
