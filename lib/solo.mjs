import { carriesTender, carryTender } from './retender.mjs';
import { advanceCalendar, calendarProgress } from './calendar.mjs';
import { assignSites } from './city-sites.mjs';

import { newRoom, addTeam, action, tick, release, view } from './game.mjs';
import { cashPosition } from './cashflow.mjs';
import { cashEvent, initReview } from './debrief.mjs';
import { money, assets, supply } from './institutions.mjs';
import { financialReport, sampleFinancials } from './financial-reporting.mjs';
import { FULL_CATALOG } from './catalog-expanded.mjs';
import { totalDebt } from './guarantee.mjs';

// One independent local timeline per era. Dates and costs below are scenario rules.
export const eras = ['1973', '2008', '2020'];
const slates = {
    '1973': ['7-0', '6-0', '10-0', '7-0', '16-0', '6-0'],
    '2008': ['10-0', '16-0', '6-0', '10-0', '7-0', '16-0'],
    '2020': ['3-1', '0-0', '6-0', '3-1', '10-0', '0-0'],
    cash: ['10-0', '0-0', '6-0']
};
const dates = [0, 85, 165, 255, 350, 460];
export const choiceFees = { '1973': [7, 4], '2008': [5, 3], '2020': [6, 4] };
const call = (r, key, type, data = {}) => action(r, key, { ...data, type, round: r.round }, r.last);
const indexOf = slug => FULL_CATALOG.findIndex(p => p.catalogId === 'sector-' + slug + '-v0');

export function companySummary(r) {
    const t = r.teams[0], f = financialReport(r, t);
    return { name: t.name, year: r.solo?.year || 1, cash: t.cash, debt: money(totalDebt(t)),
        equity: f.balance.equity, assets: assets(r, t).length, active: r.projects.filter(p => p.owner === t.id && p.state === 'building').length+(r.properties||[]).filter(d=>d.status==='building'&&d.company===t.id).length,
        receivable: f.balance.receivables, skills: Object.values(t.levels).reduce((a, b) => a + b, 0),
        completed: t.completedProjects, bankrupt: !!t.bankrupt, defaults: t.bankDefaults || 0 };
}

// Copy the operating business only. Keep work in progress, unpaid invoices and loan
// maturities on their remaining clocks. Leave unawarded tenders in the old market.
function transfer(r, source, mode) {
    const old = structuredClone(source), t = old.teams[0], prior = old.institutions;
    assignSites(old.projects,old.cityHistory,old.properties,old);
    r.properties=old.properties||[];
    for(const key of ['urban','expansion','marketMonths','deals','economy'])r[key]=old[key];
    for(const d of r.properties){
        if(d.status==='tender'){
            t.cash=money(t.cash+d.escrow);
            Object.assign(d,{status:'parcel',escrow:0,revision:d.revision+1});
            delete d.project;delete d.catalogId;delete d.plan;
        }
        for(const k of ['nextRent','nextMaintenance','nextVisit','listedAt'])if(d[k]!=null)d[k]-=old.time;
        if(d.lastTender?.closedAt!=null)d.lastTender.closedAt-=old.time;
    }
    if (old.solo.mode !== 'free' || t.bankrupt) throw Error('公司已停业 / Company closed');
    const shift = (x, key) => { if (typeof x[key] === 'number') x[key] -= old.time; };
    r.counter = old.counter;
    if(mode==='free')for(const p of old.projects.filter(carriesTender))r.projects.push(carryTender(p,old.time));
    for (const p of old.projects.filter(p => (p.owner===t.id||p.developer===t.id&&p.state==='building') && (p.state === 'building' ||
        (p.state === 'done' && p.receipts.some(x => !x.received)) || t.guarantees?.[p.id]?.debt))) {
        p.carried = true;
        p.priorCompletion = p.state === 'done';
        if(p.priorCompletion)p.completedYear??=old.solo.year;
        for (const k of ['holdUntil','started','closes','finished']) shift(p, k);
        for (const row of p.receipts) for (const k of ['due','receivedAt']) shift(row, k);
        for (const row of p.costPayments) for (const k of ['orderedAt','paidAt']) shift(row, k);
        r.projects.push(p);
    }
    for (const k of ['staffGapUntil','restUntil']) if (t[k]) t[k] = Math.max(0, t[k] - old.time);
    for (const job of t.training) shift(job, 'end');
    const bank = r.institutions.bank;
    bank.next = prior.bank.next;
    bank.loans = prior.bank.loans.filter(l => l.company === t.id && (l.principal || l.interest));
    for (const l of bank.loans) {
        shift(l,'due'); shift(l,'issued');
        bank.cash = money(bank.cash - l.principal);
    }
    r.institutions.surety.bonds = prior.surety.bonds.filter(b => b.company === t.id && b.status === 'active');
    for (const b of r.institutions.surety.bonds) shift(b,'issued');
    r.institutions.nextAsset = prior.nextAsset;
    for (const e of r.institutions.equipment) e.id = 'eq' + r.institutions.nextAsset++;
    for (const e of assets(old, t)) {
        shift(e, 'listedAt');
        // A story copy has no property dispatch controls.
        if (mode === 'story' && e.project?.startsWith('owned-')) {
            e.project = null;
            e.revision++;
        }
        r.institutions.equipment.push(e);
    }
    const carryIds = new Set(r.projects.map(p => p.id));
    // Completed sites remain visible after their accounting records close.
    // Keep only public landmark data, never old bids, cash flows or credentials.
    const history=new Map((old.cityHistory||[]).map(h=>[h.site,h]));
    for(const p of old.projects) if(p.state==='done' && !p.developer && !p.archivedSite && p.site && !carryIds.has(p.id)){
        history.set(p.site,{site:p.site,name:p.name,catalogId:p.catalogId,sector:p.sector,
            state:'done',year:p.completedYear??old.solo.year,company:p.owner,contractor:old.teams.find(c=>c.id===p.owner)?.name});
    }
    r.cityHistory=[...history.values()];
    for (const k of ['guarantees','projectBudgets','bidBudgets']) {
        if (t[k]) t[k] = Object.fromEntries(Object.entries(t[k]).filter(([id]) => carryIds.has(id)));
    }
    for (const k of ['review','scoreSettlement','operatingBudget','financeHistory','cashSoundCounts','activity']) delete t[k];
    for (const k of ['profit','revenue','propertyCost','propertyMaintenance','rentalIncome','fatigueSum','samples','liquiditySum','liquiditySamples','shortageSeconds','managementPaid',
        'interestEarned','equipmentMaintenance','bankInterest','depreciation','disposalGain','suretyPremiums']) t[k] = 0;
    t.initialCash = t.cash;
    t.plan = [];
    r.teams[0] = t;
    const bot=r.teams[1];
    if(r.projects.some(p=>p.developer&&p.owner===bot.id)){
        const wip=financialReport(r,bot).balance.wip;
        bot.financeOpening={capital:money(bot.cash+wip),time:0};
    }
    const f = financialReport(r, t).balance;
    // Accrued expenses and deposit interest are booked in the new period on settlement.
    t.financeOpening = { capital: money(t.cash + f.wip + f.receivables + f.fixedAssets - f.debt - f.advances), time: 0 };
}

function issue(r) {
    const s = r.solo, code = s.era || s.mode;
    r.pool = [indexOf(slates[code][s.issued])];
    const n = r.projects.length;
    // release() normally announces pool exhaustion, but each scenario contract is scheduled separately.
    const previousLogs = r.logs;
    r.logs = [];
    release(r);
    r.logs = previousLogs;
    const p = r.projects[n];
    if (!p) throw Error('Missing contract ' + code);
    s.issued++;
    const [first, second] = s.choices;
    const late = s.choices.length === 2;
    let delay = 0;
    if (code === '1973') {
        p.base = money(p.base * (first ? 1.04 : 1.18));
        if (late && !second) p.duration += 30;
    } else if (code === '2008') {
        delay = late && second ? 10 : 55;
    } else if (code === '2020') {
        p.duration = Math.ceil(p.duration * (first ? 1.1 : 1.45));
        if (late && !second) delay = 45;
    } else delay = 30;
    p.receiptSchedule = p.receiptSchedule.map(x => ({ ...x, delay: x.delay + delay }));
    p.governmentEstimate = Math.round(p.base * 1.25);
    p.fundingLimit = Math.round(p.base * 1.48);
    p.shock = .04;
    p.bidWindow = 45;
    p.closes = r.time + p.bidWindow;
}

export function startSolo(mode, { name = '海湾建设', era = '', source = null, resident = null } = {}) {
    if (!['story','cash','free'].includes(mode) || (mode === 'story' && !eras.includes(era))) throw Error('Unknown scenario');
    if (source && (mode === 'cash' || (mode === 'free' && source.phase !== 'finished'))) throw Error('Invalid company');
    const r = newRoom('LOCAL', 'host', mode === 'cash' ? 6 : 12);
    addTeam(r, 'you', 'player', name.trim().slice(0,16) || '海湾建设');
    call(r, 'host', 'add_bot', { skill: resident?.skill ?? 5 });
    r.teams[1].id = resident?.id || 'bot-mason';
    r.teams[1].name = resident?.name || ((source?.teams[0].name || r.teams[0].name) === 'Mason Co.' ? 'Union Co.' : 'Mason Co.');
    for (let step = 1; step <= 10; step++) call(r, 'player', 'guide_step', { step });
    call(r, 'player', 'lobby_ready', { ready: true });
    call(r, 'host', 'start');
    for (const [group, choice] of Object.entries({ structure:'functional', philosophy:'lean', resources:'equipment', delivery:'controls' }))
        call(r, 'player', 'company_design', { group, choice });
    for (const kind of ['cost','cost','speed','speed','safety','quality','quality','insurance'])
        call(r, 'player', 'setup_upgrade', { kind });
    call(r, 'player', 'ready');
    tick(r, 5000);
    r.last = 5000;
    call(r, 'player', 'ready');
    if (mode === 'cash') r.teams[0].cash = r.teams[0].initialCash = 48;
    r.modules.joint = r.modules.manualCompliance = false;
    r.jointVersion = 0;
    if (mode !== 'free') {
        r.auto = r.modules.news = false;
        r.newsVersion = 0;
    }
    const pool = r.pool;
    r.pool = [];
    tick(r, 10000);
    if (source) transfer(r, source, mode);
    const t = r.teams[0];
    delete t.review;
    initReview(r,t);
    sampleFinancials(r,t,true);
    const year = (source?.solo.year || 0) + 1;
    r.solo = { mode, era: mode === 'story' ? era : '', year, fromCareer: !!source, opening: { ...companySummary(r), year: source?.solo.year || 1 },
        choices: [], issued: 0, paused: true, minCash: t.cash, pending: mode === 'story' };
    r.logs = [];
    if (mode === 'free') {
        r.solo.calendarAt = Date.now();
        r.auto = true;
        r.pool = pool;
        release(r, 2);
    } else if (mode === 'cash') issue(r);
    return r;
}

export function chooseStory(r, paid) {
    const s = r.solo, t = r.teams[0];
    if (!s.pending || r.phase !== 'running' || typeof paid !== 'boolean') throw Error('No decision pending');
    const fee = paid ? choiceFees[s.era][s.choices.length] : 0;
    if (t.cash < fee && paid) throw Error('可用现金不足 / Insufficient cash');
    if (fee) {
        t.cash = money(t.cash - fee);
        t.profit = money(t.profit - fee);
        cashEvent(r, t, -fee, 'story_contract');
    }
    s.minCash = Math.min(s.minCash, t.cash);
    s.choices.push(paid);
    s.pending = false;
    if (!s.issued) issue(r);
    s.paused = false;
}

export function playSolo(r, type, data = {}) {
    if (r.phase !== 'running' || r.solo.pending) throw Error('请先完成当前抉择 / Resolve the decision first');
    call(r, 'player', type, data);
    r.solo.minCash = Math.min(r.solo.minCash, r.teams[0].cash);
}

export function stepSolo(r, seconds = 1) {
    const s = r.solo;
    for (let i = 0; i < seconds && !s.paused && !s.pending && r.phase === 'running'; i++) {
        tick(r, r.last + 1000);
        const t = r.teams[0];
        s.minCash = Math.min(s.minCash, t.cash);
        if (t.bankrupt && r.phase === 'running') call(r, 'host', 'end');
        if (r.phase === 'finished') break;
        if (s.mode === 'story' && r.time === 220) s.pending = s.paused = true;
        if (r.time === nextIssue(r)) issue(r);
    }
}

function nextIssue(r) {
    const s = r.solo;
    if (s.mode === 'free') return null;
    return (s.mode === 'cash' ? [0,60,120] : dates)[s.issued] ?? null;
}

export function soloResult(r) {
    const s = r.solo, t = r.teams[0], closing = companySummary(r), { netCash } = cashPosition(r, t);
    const jobs = r.projects.filter(p => p.owner === t.id && !p.carried);
    const wins = jobs.filter(p => p.state === 'done').length;
    const receipts = money(jobs.reduce((n, p) => n + (p.received || 0), 0));
    const delta = money(closing.equity - s.opening.equity);
    const reason = t.bankrupt ? 'closed' : s.mode === 'free' ? 'year' :
        closing.defaults > s.opening.defaults ? 'default' : wins < 2 ? 'jobs' :
        s.mode === 'cash' ? (receipts < 75 ? 'receipts' : netCash < 48 ? 'net' : 'recovered') :
        closing.cash < 10 ? 'cash' : closing.equity <= 0 ? 'equity' : delta >= 0 ? 'growth' : 'survived';
    return { wins, receipts, netCash, delta, closing, reason, success: ['year','recovered','growth','survived'].includes(reason) };
}

export function syncSoloCalendar(r, now = Date.now()) {
    if (r.solo.mode !== 'free') return false;
    if(r.institutions&&r.institutions.supplyVersion!==2)supply(r);
    return advanceCalendar(r, now, hours => stepSolo(r, hours), () => {
        const next = startSolo('free', { source: r });
        next.code = r.code;
        next.round = next.solo.year;
        next.solo.paused = false;
        for (const k of Object.keys(r)) delete r[k];
        Object.assign(r, next);
    });
}

export function soloView(r, now = Date.now()) {
    const v = view(r, 'player');
    return { ...v, cityHistory:r.cityHistory || [], solo: { ...structuredClone(r.solo), minutes: calendarProgress(r.solo, now), result: soloResult(r), next: nextIssue(r) } };
}
