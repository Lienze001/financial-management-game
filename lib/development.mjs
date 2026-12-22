import { surrender,clearanceBudget } from './municipal.mjs';
import { raisedBudget } from './retender.mjs';
import { isCareer } from './calendar.mjs';
import { specialtyPricing } from './specialization.mjs';
import { buildId, equipJob, releaseMachines, bonus, onSite } from './fleet.mjs';
import { zonedPlan,cityPlan, lotAt, ringsFor, projectSites } from './city-sites.mjs';
import { FULL_CATALOG } from './catalog-expanded.mjs';
import { projectContext } from './context.mjs';
import { crewUse } from './management.mjs';
import { recordDeal } from './economy.mjs';
import { cashEvent } from './debrief.mjs';

import { PLANS, MONTH, VISIT, landPrice, marketIndex, marketQuote, marketDraw, buyerChance, operatingTime, finishedProperty } from './property-market.mjs';
export { PLANS, landPrice } from './property-market.mjs';
const round=n=>Math.round(n*100)/100;
export function developmentQuote(l,kind,t,r=null,index=marketIndex(r||{})){
    const plan=PLANS[kind],land=landPrice(l,r?.urban);
    const before=Math.ceil(plan.cost*(r?.economy?.prices||1)*(1-.035*(t.levels.cost||0)-.01*(t.levels.procurement||0))*(t.fatigue>=70?1.1:1));
    const template=FULL_CATALOG.find(p=>p.catalogId===plan.template);
    const savings=specialtyPricing(r,template,t,before,plan.cost);
    const cost=savings?.cost??before;
    const seconds=Math.ceil(plan.seconds*(1-.05*(t.levels.speed||0)-.01*(t.levels.technology||0)));
    return {cost,...(savings?{savings}:{}),seconds,land,...marketQuote(l,kind,index),budget:Math.ceil(plan.cost*1.36)};
}
export const canDevelop=r=>!!r.financeVersion&&(!r.solo||r.solo.mode==='free');
export const ownBuilds=(r,t)=>(r.properties||[]).filter(d=>d.company===t.id&&d.status==='building');
export const heldBy=(r,t)=>(r.properties||[]).filter(d=>d.company===t.id&&d.status!=='sold');
export function propertyAssets(r,t) {
    const owned=heldBy(r,t);
    return {estate:round(owned.reduce((n,d)=>n+d.book,0)),escrow:round(owned.reduce((n,d)=>n+(d.escrow||0),0))};
}
function availableLot(r,site) {
    const occupied=new Set([...projectSites(r.projects,r.cityHistory,r.properties,r).values(),...(r.urban?.reserved||[]),...(r.cityHistory||[]).map(p=>p.site),...(r.properties||[]).map(p=>p.site)]);
    const l=zonedPlan(Math.max(r.expansion||0,ringsFor(occupied)),r.urban).find(l=>l.site===site);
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
function valuation(r,d,index=marketIndex(r)){
    const lot=lotAt(d.site);
    if(!lot||!Object.hasOwn(PLANS,d.plan))throw Error('无效物业 / Invalid property');
    return marketQuote(lot,d.plan,index);
}
function listingPrice(r,d,a){
    if(d.status!=='ready')throw Error('当前地块状态不允许挂牌 / Property not ready');
    const {sale}=valuation(r,d);
    const ask=a.amount??sale;
    if(!Number.isFinite(ask)||ask!==round(ask)||ask<Math.round(sale*70)/100||ask>Math.round(sale*130)/100)
        throw Error('挂牌价须为当前估值的70%至130%，请刷新行情 / Ask must be 70–130% of current value');
    return ask;
}
function deliver(r,t,d){
    d.status='ready';d.nextMaintenance=r.time+MONTH;
    if(isCareer(r))d.builtMonth=Math.floor(operatingTime(r)/MONTH);
    if(d.plan==='hq'){
        for(const other of r.properties)if(other.company===t.id&&other.hq){delete other.hq;other.revision++;}
        d.hq=t.brand||{logo:t.name.slice(0,2),color:0};
    }
}
const eligible=d=>!d.offer&&!d.lien&&['parcel','ready'].includes(d.status);
function adjacent(a,b){
    const x=lotAt(a.site),y=lotAt(b.site);
    return x&&y&&Math.hypot(x.x-y.x,x.z-y.z)===8;
}
function renewalQuote(r,d,q){
    const cost=PLANS[d.plan].cost;
    const others=r.properties.filter(x=>x.company===d.company&&eligible(x));
    const group=[d];
    for(const current of group)for(const other of others)
        if(group.length<25&&!group.includes(other)&&adjacent(current,other))group.push(other);
    const buildings=group.filter(x=>x.status==='ready');
    const demolition=x=>Math.ceil(PLANS[x.plan].cost*.12);
    const planFee=2+group.length;
    return {demolish:demolition(d),renovate:q.wear?Math.ceil(cost*(.06+q.wear*.004)):0,
        surrender:round(q.sale*1.1),planFee,area:planFee+buildings.reduce((n,x)=>n+demolition(x),0),
        sites:group.map(x=>x.site),stamp:group.map(x=>x.site+'.'+x.revision).join('/'),
        writeoff:round(buildings.reduce((n,x)=>n+x.book-x.land,0))};
}
const renewalActions=['estate_renovate','estate_demolish','estate_area','estate_surrender'];
function renewalTerms(r,t,a){
    const d=parcel(r,a);
    if(!isCareer(r)||d.company!==t.id||!eligible(d)||d.status!=='ready'||d.revision!==a.revision)
        throw Error('请核实产权、租约与抵押 / Review ownership, lease and liens');
    const terms=renewalQuote(r,d,valuation(r,d));
    const value=terms[a.type.slice(7)];
    if(!value||value!==a.amount||(a.type==='estate_area'&&(a.stamp!==terms.stamp||terms.sites.length<2)))
        throw Error('片区或报价有变，请刷新 / Refresh district quote');
    return terms;
}
function detach(r,d){
    const p=r.projects.find(x=>d.project&&x.id===d.project);
    if(p)p.archivedSite=true;
}
function renew(r,t,a,d,log){
    const terms=renewalTerms(r,t,a);
    if(a.type==='estate_surrender'){
        surrender(r,d,a.amount,log);
        detach(r,d);
        earn(r,t,d,a.amount,'estate_compensation',d.book);
        log(r,d.site+' · 征收补偿已到账 / Compensation paid · '+a.amount);
        return;
    }
    const area=a.type==='estate_area',refit=a.type==='estate_renovate';
    const sites=area?terms.sites:[d.site];
    charge(r,t,d,a.amount,refit?'estate_renovate':area?'estate_area':'estate_demolish');
    let loss=0;
    for(const site of sites){
        const x=r.properties.find(e=>e.site===site);
        if(refit)x.refitMonth=Math.floor(operatingTime(r)/MONTH);
        else{
            detach(r,x);
            loss+=x.book-x.land;
            const clean={site,company:t.id,status:'parcel',book:x.land,land:x.land,revision:x.revision};
            if(area)clean.district=d.site;
            for(const k of Object.keys(x))delete x[k];
            Object.assign(x,clean);
        }
        x.revision++;
    }
    t.profit=round(t.profit-a.amount-loss);
    t.propertyMaintenance=round((t.propertyMaintenance||0)+a.amount);
    t.propertyCost=round((t.propertyCost||0)+loss);
    log(r,sites.join('/')+(refit?' · 更新改造 / Renovated':area?' · 片区规划与拆迁 / District cleared':' · 拆迁 / Cleared'));
}
export function propertyAmount(r,t,a){
    if(renewalActions.includes(a.type)){
        const terms=renewalTerms(r,t,a),d=parcel(r,a);
        return round(a.amount+(a.type==='estate_area'?terms.writeoff:a.type==='estate_demolish'?d.book-d.land:0));
    }
    if(a.type==='land_buy')return landPrice(availableLot(r,a.site),r.urban);
    if(a.type==='estate_build')return quote(r,t,a).cost;
    if(a.type==='estate_post')return Number(a.amount);
    if(a.type==='estate_sell'){
        const d=parcel(r,a);
        if(d.company!==t.id||d.status==='sold')throw Error('仅产权方可操作 / Property owner only');
        return listingPrice(r,d,a);
    }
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
    if(type==='estate_sale')recordDeal(r,d,n);
    if(type==='estate_sale'||type==='estate_compensation')t.propertyCost=round((t.propertyCost||0)+cost);
}
export function propertyAction(r,t,a,log){
    if(!canDevelop(r))throw Error('固定挑战不开放新开发 / Development is available in career and multiplayer');
    if(a.type==='land_buy'){
        const price=landPrice(availableLot(r,a.site),r.urban);
        const d={site:a.site,company:t.id,status:'parcel',land:price,book:price,revision:0};
        charge(r,t,d,price,'land_buy');
        (r.properties??=[]).push(d);
        log(r,t.name+' · '+d.site+' · 购地 / Land purchased');
        return;
    }
    const d=parcel(r,a);
    if(d.company!==t.id||d.status==='sold')throw Error('仅产权方可操作 / Property owner only');
    if(d.offer||d.lien&&a.type==='estate_sell')throw Error('请先撤单或解除抵押 / Withdraw trade or clear lien first');
    if(a.revision!==d.revision)throw Error('地块状态已改变 / Parcel changed');
    if(renewalActions.includes(a.type))return renew(r,t,a,d,log);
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
        const q=valuation(r,d);
        delete d.hq;d.status='leased';d.nextRent=r.time+MONTH;
        const period=Math.floor(operatingTime(r)/MONTH);
        d.occupied=d.searchMonth===period?d.searchResult:marketDraw(r,d,'tenant',period)<q.occupancy;
        d.searchMonth=period;d.searchResult=d.occupied;
        d.rent=q.rent;
        log(r,t.name+' · '+d.site+(d.occupied?' · 租户入住 / Tenant moved in':' · 等待租户 / Seeking tenants'));
    }else if(a.type==='estate_vacate'&&d.status==='leased'){
        d.status='ready';delete d.nextRent;delete d.occupied;
    }else if(a.type==='estate_sell'&&d.status==='ready'){
        d.ask=listingPrice(r,d,a);
        delete d.hq;d.status='listed';d.listedAt=r.time;d.nextVisit=r.time+VISIT;d.visits=0;
        log(r,t.name+' · '+d.site+' · 已挂牌 / Listed for sale');
    }else if(a.type==='estate_unlist'&&d.status==='listed'){
        d.status='ready';delete d.nextVisit;delete d.ask;delete d.listedAt;delete d.visits;
        log(r,t.name+' · '+d.site+' · 撤回挂牌 / Listing withdrawn');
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
        d.escrow=0;deliver(r,t,d);
    }else return;
    d.revision++;
}
function maintain(r,t,d,fee){
    if(!fee)return;
    moveCash(r,t,d,-fee,'estate_maintenance');
    t.profit=round(t.profit-fee);
    t.propertyMaintenance=round((t.propertyMaintenance||0)+fee);
    d.maintenancePaid=round((d.maintenancePaid||0)+fee);
}
function settleLease(r,t,d,q,log){
    // Saves created before the market update have a guaranteed first payment.
    const wasOccupied=d.occupied!==false;
    if(wasOccupied){
        earn(r,t,d,d.rent,'estate_rent');
        d.collected=round((d.collected||0)+d.rent);
    }else d.vacantMonths=(d.vacantMonths||0)+1;
    // Retain half the prior state, resample the other half. At stable demand
    // the long-run occupied share matches the tier, without constant churn.
    const period=Math.floor(operatingTime(r)/MONTH);
    d.occupied=marketDraw(r,d,'renew',period,200)<q.occupancy+(wasOccupied?100:0);
    d.searchMonth=period;d.searchResult=d.occupied;
    if(wasOccupied!==d.occupied){
        if(!d.occupied)t.departures=(t.departures||0)+1;
        if(!d.occupied)d.departures=(d.departures||0)+1;
        log(r,t.name+' · '+d.site+(d.occupied?' · 新租户入住 / New tenant':' · 租户退租，继续招租 / Tenant left, seeking tenants'));
    }
    d.rent=q.rent;d.nextRent+=MONTH;d.revision++;
}
export function tickProperties(r,log){
    const holdings=r.properties||[];
    for(const d of holdings){
        if(d.status!=='building')continue;
        const t=r.teams.find(t=>t.id===d.company);
        if(!t||t.bankrupt)continue;
        const speed=1+bonus(onSite(r,buildId(d.site)),d);
        d.remaining=Math.max(0,d.remaining-speed*(t.fatigue>=70?.8:1)*((t.staffGapUntil||0)>r.time?.85:1));
        if(!d.remaining){
            releaseMachines(r,buildId(d.site));
            deliver(r,t,d);d.revision++;
            log(r,t.name+' · '+d.site+(d.hq?' · 总部落成 / Headquarters opened':' · 竣工，可挂牌或出租 / Ready to list or lease'));
        }
    }
    let index;
    for(const d of holdings){
        if(!finishedProperty(d))continue;
        if(isCareer(r))d.builtMonth??=Math.floor(operatingTime(r)/MONTH);
        const t=r.teams.find(t=>t.id===d.company);
        if(!t||t.bankrupt)continue;
        // Old saves start a fresh maintenance period, without retroactive charges.
        d.nextMaintenance??=r.time-1+MONTH;
        if(r.time>=d.nextMaintenance){
            maintain(r,t,d,valuation(r,d,index??=marketIndex(r)).maintenance);
            d.nextMaintenance+=MONTH;
        }
        if(d.status==='leased'&&r.time>=d.nextRent){
            settleLease(r,t,d,valuation(r,d,index??=marketIndex(r)),log);
        }else if(d.status==='listed'&&r.time>=d.nextVisit){
            const q=valuation(r,d,index??=marketIndex(r));
            d.nextVisit+=VISIT;d.visits++;
            if(marketDraw(r,d,'buyer',operatingTime(r))>=buyerChance(q,d.ask))continue;
            const elapsed=MONTH-(d.nextMaintenance-r.time);
            maintain(r,t,d,round(q.maintenance*elapsed/MONTH));
            earn(r,t,d,d.ask,'estate_sale',d.book);
            delete d.hq;d.status='sold';d.sale=d.soldFor=d.ask;d.book=0;d.revision++;
            delete d.nextVisit;delete d.nextMaintenance;
            log(r,t.name+' · '+d.site+' · 挂牌成交 / Property sold');
        }
    }
}
export function propertyView(r,t){
    let index;
    function live(d){
        if(!d.plan||d.status==='sold'||d.status==='halted')return {};
        const q=valuation(r,d,index??=marketIndex(r));
        const renewal=isCareer(r)&&eligible(d)&&d.status==='ready'?renewalQuote(r,d,q):null;
        if(renewal)renewal.funded=(r.urban?.renewal||0)>=round(renewal.surrender+clearanceBudget());
        return {renewal,sale:q.sale,rent:d.status==='leased'?d.rent:q.rent,market:q,
            ...(d.status==='listed'?{buyerChance:buyerChance(q,d.ask)}:{}),
            ...(d.status==='leased'?{occupied:d.occupied!==false}:{})};
    }
    return (r.properties||[]).map(d=>t?.id===d.company?{...d,...live(d),
        ...(d.lastTender&&!d.lastTender.suggested?{lastTender:{...d.lastTender,
            suggested:raisedBudget(d.lastTender.cap,PLANS[d.lastTender.plan].cost*2)}}:{})
    }:{
        site:d.site,company:d.company,hq:d.hq,plan:d.plan,catalogId:d.catalogId,status:d.status,
        project:d.project,builder:d.builder,total:d.total,remaining:d.remaining
    });
}
