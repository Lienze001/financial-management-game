import { isCareer } from './calendar.mjs';

export const RETENDER_DELAY = 24;
export const MAX_ROUNDS = 3;
export const BUDGET_RAISE = 5;

// Contract amounts are integers in USD 10k. Each increase uses the most
// recent round as its base and is at least one unit for small contracts.
export function raisedBudget(value,limit=Infinity){
    return Math.min(limit,Math.max(value+1,Math.round(value*(100+BUDGET_RAISE)/100)));
}

// Only a failed public market lot can return automatically. Private tenders
// have their own escrow and need the developer's approval to fund a new round.
function scheduleRetender(r,p) {
    if(!isCareer(r)||p.state!=='unsold'||p.cancelled||p.developer||p.owner||
        p.archivedSite||!p.site||!Number.isFinite(p.openedAt)||!(p.bidWindow>0)||
        (p.tenderRound||1)>=MAX_ROUNDS) return;
    p.rebidAt=p.openedAt+RETENDER_DELAY;
}

export function reopenTenders(r,log) {
    if(!isCareer(r))return;
    for(const p of r.projects){
        if(p.state!=='unsold'||p.archivedSite)continue;
        // Older saves have an opening time but no retry metadata.
        if(p.rebidAt==null)scheduleRetender(r,p);
        if(!Number.isFinite(p.rebidAt)||p.rebidAt>r.time)continue;
        const {bids,review,openedAt,tieDraw,selectionScores,jointOffers,reason,rebidAt,...terms}=p;
        const fresh={...terms,id:'p'+r.counter++,rebidOf:p.id,tenderRound:(p.tenderRound||1)+1,
            state:'open',closes:r.time+p.bidWindow,bids:{},jointOffers:[]};
        // The funding limit determines award eligibility. The published
        // magnitude follows the owner's estimate, never the actual limit.
        for(const field of p.procurementVersion===3?['fundingLimit','governmentEstimate']:['ceiling']){
            if(Number.isFinite(p[field]))fresh[field]=raisedBudget(p[field]);
        }
        if(p.renewal){
            const job=r.urban?.jobs?.find(j=>j.active===p.id);
            if(job)job.active=fresh.id;
        }
        if(fresh.fundingLimit>p.fundingLimit||fresh.ceiling>p.ceiling)fresh.budgetRaise=BUDGET_RAISE;
        // Retain the closed result and its bids. Only the new ID owns the pin
        // and accepts offers, so a stale submission can't enter a later round.
        delete p.rebidAt;
        p.archivedSite=true;
        p.replacedBy=fresh.id;
        r.projects.push(fresh);
        log(r,p.site+' · '+p.name+' · 重新招标 / Retender #'+fresh.tenderRound);
    }
}

// A retry is independent of the annual draw and may span two financial years.
export function carriesTender(p) {
    return !p.developer&&!p.cancelled&&!p.archivedSite&&(
        (p.state==='unsold'&&Number.isFinite(p.rebidAt))||
        (p.state==='open'&&(!!p.rebidOf||!!p.renewal)));
}

export function carryTender(p,elapsed) {
    for(const key of ['closes','openedAt','rebidAt']){
        if(typeof p[key]==='number')p[key]-=elapsed;
    }
    return p;
}
