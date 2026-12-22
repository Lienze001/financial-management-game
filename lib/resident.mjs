import { MAX_ROUNDS, RETENDER_DELAY } from './retender.mjs';
import { publicCity } from './city-lobby.mjs';
import { cityPlan,zonedPlan, ringsFor } from './city-sites.mjs';
import { marketIndex, marketQuote } from './property-market.mjs';
import { developmentQuote, landPrice } from './development.mjs';

// Works from a firm's public view plus its own books. A resident spends its
// own cash and goes through the same property actions as a human manager.
export function residentDecision(s) {
    const city=publicCity(s.career?.world),t=s.me;
    if(!city||!t||t.bankrupt||s.phase!=='running')return null;
    const own=s.properties.filter(d=>d.company===t.id);
    const property=own.find(d=>!['sold','leased','halted'].includes(d.status));
    const available=t.cash-t.debt;
    if(property){
        const {site,status,revision,lastTender}=property;
        if(status==='listed'){
            if(property.visits>=5&&property.ask>property.market.sale)
                return {type:'estate_unlist',site,revision};
            return null;
        }
        if(status==='ready'){
            const rent=own.filter(d=>d.status==='leased').length<2&&available>=50;
            return {type:rent?'estate_lease':'estate_sell',site,revision};
        }
        if(status!=='parcel'||(lastTender&&s.time-lastTender.closedAt<RETENDER_DELAY))return null;
        const amount=lastTender?.suggested??city.budget;
        if((lastTender?.round||0)<MAX_ROUNDS&&available>=amount+40&&s.duration-s.time>=46)
            return {type:'estate_post',site,revision,plan:city.plan,amount};
        if((t.crewUsed||0)>=1+t.levels.crew||t.restUntil>s.time)return null;
        const lot=cityPlan(ringsFor([site])).find(l=>l.site===site);
        if(lot&&available>=developmentQuote(lot,city.plan,t,s).cost+30)
            return {type:'estate_build',site,revision,plan:city.plan};
        return null;
    }
    // Limit this side of the business to one new parcel per year. Leave the
    // other parcels and contracts available for players moving into town.
    if(own.length>=s.round||s.time>240||available<city.budget+50)return null;
    const index=marketIndex(s);
    const used=new Set([...(s.urban?.reserved||[]),...[...s.projects,...s.properties,...s.cityHistory].filter(p=>!p.archivedSite).map(p=>p.site)]);
    const lots=zonedPlan(Math.max(s.expansion||0,ringsFor(used)),s.urban).filter(l=>l.use==='vacant'&&!used.has(l.site)&&
        marketQuote(l,city.plan,index).score>=85&&available>=landPrice(l,s.urban)+city.budget+40);
    const value=l=>marketQuote(l,city.plan,index).score+(l.zone===city.zone?12:0)-landPrice(l,s.urban)*.2;
    lots.sort((a,b)=>value(b)-value(a));
    return lots.length?{type:'land_buy',site:lots[0].site}:null;
}
