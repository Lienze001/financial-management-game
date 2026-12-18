import { marketDraw, operatingTime, MONTH, PLANS, finishedProperty } from './property-market.mjs';
import { isCareer } from './calendar.mjs';
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const round=x=>Math.round(x*100)/100;
const sum=(rows,f)=>rows.reduce((a,b)=>a+f(b),0);
export const initial={rate:4,inflation:2,unemployment:5,migration:0,population:0,fiscal:100,bubble:0,prices:1,demand:0};
export function recordDeal(r,d,value){
    if(!d.plan||!finishedProperty(d)&&d.status!=='sold')return;
    const pool=(r.deals??={})[d.plan]??={count:0,total:0};
    pool.count++;pool.total=round(pool.total+value);
}
export function advanceEconomy(r){
    const month=Math.floor(operatingTime(r)/MONTH);
    if(!month||r.time%MONTH||r.economy?.month===month)return;
    const prev=r.economy||initial;
    const noise=kind=>marketDraw(r,{site:'city'},kind,month,201)/100-1;
    const all=r.properties||[], leases=all.filter(d=>d.status==='leased');
    const vacancies=leases.filter(d=>d.occupied===false).length;
    const vacancy=leases.length?vacancies/leases.length:.2;
    const projects=r.projects.filter(p=>p.state==='building'&&!p.developer).length;
    const supply=all.filter(d=>['building','contracting'].includes(d.status)).length;
    const sales=sum(Object.values(r.deals||{}),d=>d.count);
    const firms=Math.max(1,r.teams.filter(t=>!t.bankrupt).length);
    const activity=clamp((projects+supply+sales+(r.visiting||0)*.5)/firms,0,4);
    const unemployment=round(clamp(.8*prev.unemployment+1.25-.34*activity+.75*noise('jobs'),2,18));
    const inflation=round(clamp(.75*prev.inflation+.25+.45*activity+noise('input')*1.6,-3,12));
    const rate=round(clamp(.8*prev.rate+.2*(3+.7*inflation-.18*(unemployment-5))+.4*noise('bank'),1,13));
    const migration=round(clamp(.5*prev.migration+.2*(5-unemployment)+.2*activity+.7*noise('people'),-2,2));
    const population=round(clamp(prev.population+migration,-18,35));
    const fiscal=round(clamp(.7*prev.fiscal+30+activity*3+(5-unemployment)*2+noise('tax')*13,60,145));
    let bubble=round(clamp(prev.bubble*.94+Math.min(sales/firms,3)*7+(0.2-vacancy)*9+(4-rate)+noise('price')*5,-20,55));
    const crash=bubble>25&&(vacancy>.35||rate>6||noise('shock')>.6);
    if(crash)bubble=-12;
    const prices=clamp(prev.prices*(1+inflation/1200),.8,1.8);
    const demand=Math.round(clamp(.55*prev.demand+noise('trade')*9+activity-1+5-unemployment-10*(vacancy-.2),-25,25));
    r.economy={month,rate,inflation,unemployment,migration,population,fiscal,bubble,crash,prices,demand};
    for(const t of r.teams)t.wageIndex=prices;
    const data={};
    for(const plan of Object.keys(PLANS)){
        const cohort=leases.filter(d=>d.plan===plan), occupied=cohort.filter(d=>d.occupied!==false);
        const deal=r.deals?.[plan];
        data[plan]={sales:deal?.count||0,price:deal?round(deal.total/deal.count):null,
            rent:occupied.length?round(sum(occupied,d=>d.rent)/occupied.length):null,
            vacancy:cohort.length?round(100*(1-occupied.length/cohort.length)):null,
            pipeline:all.filter(d=>d.plan===plan&&['building','contracting'].includes(d.status)).length};
    }
    r.marketMonths=[{month,data},...(r.marketMonths||[])].slice(0,36);r.deals={};
}
export function credit(t){
    if(t.bankrupt||t.bankDefaults||t.peerDefaults)return 'D';
    const burden=((t.debt||0)+(t.guaranteeDebt||0))/Math.max(1,t.cash+(t.notesReceivable||0));
    const score=70+Math.min(28,(t.completedProjects||0)*4+Math.max(0,t.profit||0)/5)-burden*35-(t.distressSeconds||0);
    return score>=94?'AAA':score>=84?'AA':score>=68?'A':score>=58?'BBB':score>=48?'BB':score>=38?'B':score>=20?'CCC':'C';
}
export function creditTerms(r,t){
    const grade=credit(t), delta=({AAA:-3,AA:-2,A:0,BBB:1,BB:2,B:4,CCC:6,C:8,D:10})[grade];
    return {grade,adjust:isCareer(r)?(delta+(r.economy?.rate??4)-4)/100:0,scale:isCareer(r)?1-delta*.09:1};
}
export const restricted=(p,t,r)=>isCareer(r)&&p.ownerType&&p.ownerType!=='private'&&!p.developer&&
    (credit(t)==='D'||(p.base>=60&&['C','CCC'].includes(credit(t))));
