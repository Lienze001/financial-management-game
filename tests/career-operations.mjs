import test from 'node:test';
import assert from 'node:assert/strict';
import {startSolo,stepSolo,playSolo,soloView,syncSoloCalendar} from '../lib/solo.mjs';
import {createCareer,joinCareer,playCareer,tickCareer} from '../lib/career.mjs';
import {cityPlan} from '../lib/city-sites.mjs';
import {estimate,tick,view} from '../lib/game.mjs';
import {developmentQuote} from '../lib/development.mjs';
import {buildId} from '../lib/fleet.mjs';
import {HOUR} from '../lib/calendar.mjs';
import { specialtyPricing, specialtyRate } from '../lib/specialization.mjs';
import { SPECIALTY_KEYS, getUpgrades } from '../lib/upgrades.mjs';
import { eligible } from '../lib/compliance.mjs';
import { capabilityScore } from '../lib/cashflow.mjs';
import { bonus, recommended } from '../lib/fleet.mjs';

function quiet(r) {
    // Speed and maintenance examples assume a new standard plant and two
    // specific used machines, regardless of the randomized dealer draw.
    for(const [id,kind,condition,replacement] of [['eq2','excavator',.65,48],['eq4','crane',.65,64],['eq5','plant',1,40]]){
        Object.assign(r.institutions.equipment.find(e=>e.id===id),{kind,condition,replacement,price:condition*replacement,model:'standard'});
    }
    r.auto = false;
    r.modules.news = false;
    r.teams[1].bot = false;
    if (r.solo) r.solo.paused = false;
    return r;
}
const lot = r => cityPlan().find(l => l.use === 'vacant' && !r.projects.some(p => p.site === l.site));
const machine = (r, id='eq5') => r.institutions.equipment.find(e => e.id === id);
function company() {
    const r = quiet(createCareer('12345678', 'G', 'Harbor', 'GM', 1000));
    for (const key of ['P','F','O']) joinCareer(r,key,{type:'career_team',memberName:key,invite:r.invites.you});
    const act = (key,type,data={}) => playCareer(r,key,{type,round:r.round,teamRevision:r.teams[0].actionRevision,...data},r.last);
    return {r,t:r.teams[0],act,advance:n=>tick(r,r.last+n*1000)};
}

test('marginal savings taper off through +20, then stop at 40%', () => {
    assert.equal(specialtyRate(-1),0);
    assert.equal(specialtyRate(0),0);
    assert.equal(specialtyRate(5),12/105);
    assert.equal(specialtyRate(10),24/110);
    assert.equal(specialtyRate(20),.4);
    assert.equal(specialtyRate(Number.MAX_VALUE),.4);
    let last=1;
    for(let n=1;n<=20;n++){
        const gain=specialtyRate(n)-specialtyRate(n-1);
        assert.ok(gain>0 && gain<last);
        last=gain;
    }
});

test('eligibility, average of required specialties and hard 60% floor including cost control and procurement', () => {
    const r = quiet(startSolo('free')), t=r.teams[0];
    const p = {base:100,duration:80,specialty:'digital',requirements:{digital:3,industrial:4,insurance:1}};
    Object.assign(t.levels,{cost:0,procurement:0,industrial:4,buildings:100,digital:2});
    assert.equal(eligible(p,t),false);
    assert.equal(estimate(p,t,r).base,100);
    t.levels.digital=23;
    assert.equal(eligible(p,t),true);
    assert.equal(estimate(p,t,r).base,80);
    t.levels.industrial=24;
    assert.equal(estimate(p,t,r).base,60);
    for (const base of [32.01,39,199.99]) for (const cost of [0,3,6]) for (const procurement of [0,2,6]) {
        Object.assign(t.levels,{cost,procurement});
        const quote=estimate({...p,base},t,r);
        assert.equal(quote.base,Math.ceil(base*60-1e-9)/100);
        assert.ok(quote.savings.capped);
    }
    assert.equal(specialtyPricing({},p,t,100),null);
    assert.equal(specialtyPricing(r,{base:100},t,100),null);
});

test('all five career tracks can train in parallel, including a planned upgrade beyond 6', () => {
    const r=quiet(startSolo('free')), t=r.teams[0];
    for(const kind of SPECIALTY_KEYS) playSolo(r,'upgrade',{kind});
    assert.equal(t.training.length,5);
    assert.throws(()=>playSolo(r,'upgrade',{kind:'digital'}),/正在进行/);
    stepSolo(r,40);
    for(const kind of SPECIALTY_KEYS) assert.equal(t.levels[kind],1);
    t.levels.digital=6;
    playSolo(r,'plan_add',{kind:'digital',at:41});
    stepSolo(r,42);
    assert.equal(t.levels.digital,7);
    const full=capabilityScore(r,t);
    t.levels.digital=1000;
    assert.equal(capabilityScore(r,t),full);
    assert.equal(getUpgrades(r).cost.max,6);
    for(const mode of ['cash','story']) {
        const quick=startSolo(mode,{era:'2008'});
        assert.equal(getUpgrades(quick).digital.max,6);
        assert.equal(specialtyPricing(quick,{base:100,specialty:"digital"},t,100),null);
    }
    const short=startSolo('cash');
    for(const kind of ['digital','medical']) playSolo(short,'upgrade',{kind});
    assert.throws(()=>playSolo(short,'upgrade',{kind:'buildings'}),/两个专业/);
});

test('bid, cost plan and actual award agree and remain locked after later training', () => {
    const r=quiet(startSolo('free')),t=r.teams[0];
    const p=r.projects[0]=startSolo('cash').projects[0];
    t.levels.buildings=10;
    const e=estimate(p,t,r);
    assert.equal(e.base,23.48);
    const amount=Math.ceil(e.base*1.25);
    playSolo(r,'equipment_buy',{asset:'eq4',assetRevision:0});
    playSolo(r,'bid',{project:p.id,amount});
    assert.equal(t.bidBudgets[p.id].directCost,e.base);
    stepSolo(r,p.closes);
    assert.equal(p.state,'building');
    const crane=machine(r,'eq4');
    assert.equal(crane.project,p.id);
    assert.equal(t.projectBudgets[p.id].directCost,e.base);
    assert.equal(p.cost,e.base);
    assert.equal(p.costPayments[0].amount,e.initial);
    assert.equal(Math.round(p.costPayments.reduce((s,v)=>s+v.amount,0)*100),e.base*100);
    t.levels.buildings=50;
    assert.deepEqual(soloView(r).projects[0].awardSavings,e.savings);
    assert.equal(view(r,r.teams[1].key).projects[0].awardSavings,undefined);
    playSolo(r,'equipment_dispatch',{asset:crane.id,assetRevision:crane.revision,project:null});
    assert.equal(crane.project,null);
});

test('self-build savings apply only to the construction charge, with real wear, maintenance and release', () => {
    function run(equipped) {
        const r=quiet(startSolo('free')), t=r.teams[0], l=lot(r);
        const before=developmentQuote(l,'depot',t,r);
        t.levels.buildings=999;
        const after=developmentQuote(l,'depot',t,r);
        assert.equal(after.cost,24);
        for(const key of ['sale','rent','land','budget','seconds']) assert.equal(after[key],before[key]);
        playSolo(r,'land_buy',{site:l.site});
        if(equipped)playSolo(r,'equipment_buy',{asset:'eq5',assetRevision:0});
        const cash=t.cash;
        playSolo(r,'estate_build',{site:l.site,revision:0,plan:'depot'});
        const d=r.properties[0], e=machine(r);
        assert.equal(cash-t.cash,24);
        assert.equal(d.book,d.land+24);
        assert.equal(d.buildSavings.cost,24);
        assert.equal(view(r,r.teams[1].key).properties[0].buildSavings,undefined);
        if(equipped)assert.equal(e.project,buildId(d.site));
        while(d.status==='building'&&r.time<100)stepSolo(r,1);
        assert.equal(d.status,'ready');
        if(equipped){
            assert.equal(e.project,null);
            assert.equal(e.use,r.time);
            assert.equal(t.equipmentMaintenance,.21);
            assert.ok(e.condition<1);
        }
        return r.time;
    }
    assert.equal(run(false),76);
    assert.equal(run(true),62);
});

test('four-player role checks, mid-job dispatch, stale writes, conflicts and recall', () => {
    const {r,t,act,advance}=company(), site=lot(r).site;
    act('G','land_buy',{site});
    act('O','estate_build',{site,revision:0,plan:'depot'});
    const d=r.properties[0], project=buildId(site), e=machine(r);
    advance(1);
    assert.equal(d.remaining,d.total-1);
    for(const asset of ['eq5','eq2'])act('O','equipment_buy',{asset,assetRevision:0});
    assert.equal(recommended(r,t.id,d).id,e.id);
    assert.ok(bonus(e,d)>bonus(machine(r,'eq2'),d));
    const send={asset:e.id,assetRevision:e.revision,project};
    assert.throws(()=>act('F','equipment_dispatch',send),/权限/);
    assert.throws(()=>act('O','equipment_dispatch',{...send,project:'other'}),/在建工程/);
    act('O','equipment_dispatch',send);
    assert.throws(()=>act('O','equipment_dispatch',{...send,project:null}),/刷新/);
    assert.throws(()=>act('O','equipment_dispatch',{asset:'eq2',assetRevision:machine(r,'eq2').revision,project}),/调回/);
    advance(5);
    assert.ok(d.remaining<d.total-7);
    assert.ok(view(r,'F').me.teamActivity.some(x=>x.type==='equipment_dispatch'&&x.project===project&&x.asset===e.id));
    act('O','equipment_dispatch',{...send,assetRevision:e.revision,project:null});
    const left=d.remaining, paid=t.equipmentMaintenance;
    advance(5);
    assert.equal(d.remaining,left-5);
    assert.equal(t.equipmentMaintenance,paid);
});

test('solo and shared careers finish training across the real calendar year boundary', () => {
    const solo=quiet(startSolo('free'));
    const start=solo.solo.calendarAt;
    solo.teams[0].levels.digital=6;
    syncSoloCalendar(solo,start+700*HOUR);
    playSolo(solo,'upgrade',{kind:'digital'});
    syncSoloCalendar(solo,start+740*HOUR);
    assert.equal(solo.solo.year,2);
    assert.equal(solo.teams[0].levels.digital,7);
    const {r,act,t}=company();
    t.levels.digital=6;
    act('G','career_clock',{stopped:false});
    tickCareer(r,1000+700*HOUR);
    act('G','upgrade',{kind:'digital'});
    tickCareer(r,1000+740*HOUR);
    assert.equal(r.round,2);
    assert.equal(t.levels.digital,7);
});
