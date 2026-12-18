import {marketQuote} from './property-market.mjs';
import {lotAt} from './city-sites.mjs';
// Unlevered, beginning-of-construction outlay, 12 operating months and
// terminal sale. Solve NPV in annual terms, including the construction lag.
export function investment(state,lot,plan,q,index,land=q.land){
    const supply=index.zones[lot.zone].stock[plan]||{built:0,building:0,baseline:0};
    const due=(state.properties||[]).filter(d=>['building','contracting'].includes(d.status)&&
        d.plan===plan&&lotAt(d.site)?.zone===lot.zone&&(d.remaining??state.projects?.find(p=>p.id===d.project)?.remaining??Infinity)<=q.seconds);
    const own=due.filter(d=>d.company===state.me.id).length;
    const district=index.zones[lot.zone];
    const stock={...district.stock,[plan]:{...supply,built:supply.built+1+due.length,building:Math.max(0,supply.building-due.length)}};
    const future=marketQuote(lot,plan,{...index,zones:{...index.zones,[lot.zone]:{...district,stock}}});
    const cost=q.cost+land,net=future.rent*future.occupancy/100-future.maintenance,lag=q.seconds/60;
    function npv(rate){
        let n=-cost+future.sale/(1+rate)**((lag+12)/12);
        for(let i=1;i<=12;i++)n+=net/(1+rate)**((lag+i)/12);
        return n;
    }
    let lo=-.999,hi=10;
    for(let step=0;step<50;step++){const mid=(lo+hi)/2;if(npv(mid)>0)lo=mid;else hi=mid;}
    return {own,others:due.length-own,cost,net,future,margin:future.sale-cost,roi:(future.sale-cost)*100/cost,
        irr:lo*100,payback:net>0?Math.ceil(lag+cost/net):null,breakEven:100*future.maintenance/future.rent};
}
