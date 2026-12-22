import { operatingTime } from './property-market.mjs';
import { MONTH, wearAt, maintenanceFor, finishedProperty } from './property-market.mjs';
import { isCareer } from './calendar.mjs';
import { bonus, onSite, recommended, upkeep, buildId } from './fleet.mjs';
import { guaranteeRemaining, drawNeeded, DRAW_FEE } from './guarantee.mjs';
import { informationRate } from './information-support.mjs';
import { newsEffect, newsCost } from './market-news.mjs';
import { participates, portion } from './ownership.mjs';
import { allocate } from './cashflow.mjs';
import { managementRate } from './management.mjs';
const money = n => Math.round(n * 100) / 100;
export const fundingReviewEnabled = r => r.modelVersion === 2 && r.fundingVersion === 1;
const checkFee = level => level >= 6 ? 0 : level >= 4 ? 1 : level >= 2 ? 1.5 : 2;
// A public simulation stress case, never the hidden sampled material shock.
// Combine all committed work with this prospective award in one cash timeline.
export function fundingReview(r, t, candidate, amount, estimate) {
    const events = [], now = r.time || 0, speed = (t.fatigue >= 70 ? .8 : 1) * ((t.staffGapUntil || 0) > now ? .85 : 1);
    const add = (at, cost, projectId = null, covered = false) => events.push({ at: Math.max(0, Math.ceil(at)), cost, projectId, covered });
    function project(p, fresh = false) {
        const base = fresh ? estimate.base : p.cost, total = fresh ? estimate.duration : p.total;
        const progress = fresh ? 0 : Math.max(0, 100 * (1 - p.remaining / total));
        const hold = fresh ? Math.max(0, (p.closes || now) - now) : Math.max(0, (p.holdUntil || 0) - now);
        const machine = isCareer(r) ? (fresh ? recommended(r,t.id,p) : onSite(r,p.id)) : null;
        const productivity = 1 + bonus(machine,p);
        const at = percent => Math.max(0, (percent - progress) * total / 100 / speed / productivity / Math.min(1, 1 + newsEffect(r, p, 'speed'))) + hold;
        if (machine) add(hold,money(upkeep(machine,Math.ceil(at(100)-hold),r.duration)));
        const quality = fresh ? (estimate.qualityLevel ?? t.levels.quality ?? 0) : (p.qualityLevel || 0);
        const procurement = fresh ? (estimate.procurementLevel ?? t.levels.procurement ?? 0) : (p.procurementLevel || 0);
        const contingency = money(base * .2 * (p.contextVersion ? .75 * (1 - procurement * .08) + .25 * (1 - quality * .08) : 1 - quality * .08));
        const split = value => p.joint ? portion(p, t.id, value) : value;
        const costs = fresh ? allocate(base, p.costSchedule) : p.costPayments;
        costs.forEach((x, i) => { if (!x.paid)
            add(at(x.at), split((x.lockedAmount ?? Math.max(x.amount, newsCost(r, p, x.amount, now + at(x.orderAt ?? x.at)))) + (i === costs.length - 1 ? contingency : 0)), p.id, true); });
        const receipts = fresh ? allocate(amount, p.receiptSchedule) : p.receipts;
        receipts.forEach(x => { if (!x.received)
            add(!fresh && x.due != null ? x.due - now : at(x.at) + (p.developer ? 0 : x.delay + (fresh ? 0 : p.receiptDelay || 0) + Math.max(0, newsEffect(r, p, 'receipt', now + at(x.at)))), -split(x.amount), p.id); });
        for (const [kind, key, percent] of [['safety', 'safetyLevel', 25], ...(p.contextVersion ? [['safety', 'safetyLevel', 65]] : []), ['documents', 'documentLevel', 55]]) {
            if (percent < progress)
                continue;
            if (!fresh && p.compliance?.[kind] && !(kind === 'safety' && percent === 65 && !p.compliance.safetyCycle))
                continue;
            const level = fresh ? (estimate[key] ?? t.levels[kind === 'safety' ? 'safety' : 'compliance'] ?? 0) : (p.compliance?.[key] || 0);
            add(Math.max(0, at(percent) - 1), split(checkFee(level)));
        }
    }
    for (const p of r.projects || []) {
        if (!participates(p, t.id) || p.paymentVersion !== 2)
            continue;
        if (p.state === 'building')
            project(p);
        else if (p.state === 'done')
            for (const x of p.receipts || [])
                if (!x.received && x.due != null)
                    add(x.due - now, -portion(p, t.id, x.amount), p.id);
    }
    if(isCareer(r)) for(const d of r.properties || []) {
        if(d.company!==t.id || d.status!=='building') continue;
        const e=onSite(r,buildId(d.site));
        if(e) add(0,money(upkeep(e,Math.ceil(d.remaining/speed/(1+bonus(e,d))),r.duration)));
    }
    if(candidate)project(candidate,true);
    const window=candidate?events.reduce((n,e)=>Math.max(n,e.at),0):720;
    const obligations=[];
    for(const l of r.institutions?.bank.loans||[]){
        if(l.company!==t.id||!l.principal)continue;
        const at=Math.max(0,l.due-now);
        if(at<=window)obligations.push({at,amount:money(l.principal+l.interest+l.principal*l.rate*at/r.duration)});
    }
    for(const l of r.notes||[])if(l.to===t.id&&l.active){
        const at=Math.max(0,l.due-operatingTime(r));
        if(at<=window)obligations.push({at,amount:money(l.balance+(l.charged?0:l.fee))});
    }
    for(const item of obligations)add(item.at,item.amount);
    // Reserve committed upkeep through the last settlement. Never count a
    // prospective sale or a tenant renewal as available cash.
    const horizon=window;
    for(const d of r.properties||[]){
        if(d.company!==t.id||!finishedProperty(d))continue;
        const first=Math.max(0,(d.nextMaintenance??now+MONTH)-now);
        if(!Number.isFinite(horizon))continue;
        for(let at=first;at<=horizon;at+=MONTH)add(at,maintenanceFor(d,wearAt(d,Math.floor((operatingTime(r)+at)/MONTH))));
    }
    // Reserve accrued overhead immediately; then accrue at today's completed levels.
    // No speculative new loans, unsigned awards, interest, or future upgrades count.
    events.sort((a, b) => a.at - b.at || b.cost - a.cost);
    let used = (t.managementAccrued || 0) + (t.informationAccrued || 0), peak = Math.max(0, used), last = 0;
    const rate = managementRate(t) / 60 + informationRate(r, t);
    for (const e of events) {
        used += (e.at - last) * rate;
        peak = Math.max(peak, used);
        used += e.cost;
        peak = Math.max(peak, used);
        last = e.at;
    }
    const unguaranteedRequired = Math.ceil((peak - 1e-8) * 100) / 100, available = money(t.cash);
    if(!candidate){
        const until=isCareer(r)?720:Math.min(720,r.duration-r.time);
        const balances=[], rents=[];
        for(const d of r.properties||[]){
            if(d.company!==t.id||d.status!=='leased'||d.occupied===false)continue;
            rents.push({at:Math.max(0,(d.nextRent??now+MONTH)-now),cost:-d.rent});
        }
        const timeline=[...events,...rents].sort((a,b)=>a.at-b.at||b.cost-a.cost);
        let balance=t.cash-(t.managementAccrued||0)-(t.informationAccrued||0), low=balance, index=0, prev=0, risk=null;
        for(let at=Math.min(until,24);;at=Math.min(until,at+24)){
            balance-=rate*(at-prev);
            while(timeline[index]?.at<=at){
                const event=timeline[index++];balance-=event.cost;
                low=Math.min(low,balance);
                if(balance<0)risk??=event.at;
            }
            low=Math.min(low,balance);if(balance<0)risk??=at;
            balances.push(money(balance));prev=at;
            if(at===until)break;
        }
        return {balances,low:money(low),risk,until,debt:money(obligations.reduce((v,l)=>v+l.amount,0)),due:obligations.sort((a,b)=>a.at-b.at)[0]};
    }
    const hasGuarantees = events.some(e => t.guarantees?.[e.projectId]);
    function survives(start) {
        let cash = start - (t.managementAccrued || 0) - (t.informationAccrued || 0), at = 0;
        const gs = Object.fromEntries(Object.entries(t.guarantees || {}).map(([id, g]) => [id, { left: guaranteeRemaining(t, { id }), debt: g.debt || 0 }]));
        if (cash < 0)
            return false;
        for (const e of events) {
            cash -= (e.at - at) * rate;
            at = e.at;
            if (cash < -1e-8)
                return false;
            const g = gs[e.projectId];
            if (e.cost > 0 && e.covered && g) {
                const draw = Math.min(drawNeeded(cash, e.cost), g.left);
                g.left = money(g.left - draw);
                g.debt = money(g.debt + draw);
                cash += draw - money(draw * DRAW_FEE);
            }
            cash -= e.cost;
            if (cash < -1e-8)
                return false;
            if (e.cost < 0 && g) {
                const paid = Math.min(g.debt, -e.cost, Math.max(0, cash));
                cash -= paid;
                g.debt -= paid;
            }
        }
        return true;
    }
    let required = unguaranteedRequired;
    if (hasGuarantees) {
        let lo = 0, hi = Math.ceil((unguaranteedRequired + (t.guaranteeDebt || 0) + 1) * 100);
        while (lo < hi) {
            const mid = Math.floor((lo + hi) / 2);
            if (survives(mid / 100))
                hi = mid;
            else
                lo = mid + 1;
        }
        required = lo / 100;
    }
    const shortfall = money(Math.max(0, required - available));
    return { required, unguaranteedRequired, guaranteeRelief: money(Math.max(0, unguaranteedRequired - required)), available, shortfall, passes: shortfall === 0, horizon: last };
}
