
import assert from 'node:assert/strict';
import test from 'node:test';
import { startSolo, chooseStory, playSolo, stepSolo, soloView, soloResult, eras } from '../lib/solo.mjs';
import { financialReport } from '../lib/financial-reporting.mjs';
import { bankQuote } from '../lib/institutions.mjs';
import { FULL_CATALOG } from '../lib/catalog-expanded.mjs';

const balance = r => financialReport(r, r.teams[0]).balance;
const cloneSave = r => JSON.parse(JSON.stringify(r));
const bid = (r,p) => playSolo(r,'bid',{project:p.id,amount:Math.ceil(p.base*1.06)});
function run(r, submit, pay = false) {
    r.solo.paused = false;
    for (let i=0; i<r.duration && r.phase==='running'; i++) {
        if (r.solo.pending) chooseStory(r,pay);
        if (submit) for (const p of r.projects) {
            if (p.state==='open' && p.closes===r.time+45 && !(r.solo.mode==='cash' && p.id==='p1')) bid(r,p);
        }
        stepSolo(r);
    }
    assert.equal(r.phase,'finished');
    return soloResult(r);
}

test('cash scenario rewards collections and cannot be won by waiting',()=>{
    const r = startSolo('cash');
    assert.equal(r.time,0);
    assert.equal(r.teams[0].cash,48);
    assert.equal(run(cloneSave(r),false).reason,'jobs');
    const result = run(r,true);
    assert.equal(r.projects.length,3);
    assert.equal(result.success,true);
    assert.ok(result.receipts>=75 && result.netCash>=48);
    assert.equal(balance(r).balanceDifference,0);
});

test('a story has two blocking decisions, distinct effects and a winnable outcome',()=>{
    for (const era of eras) {
        const r=startSolo('story',{era});
        stepSolo(r,60);
        assert.equal(r.time,0);
        const pass=cloneSave(r),pay=cloneSave(r);
        chooseStory(pass,false);
        chooseStory(pay,true);
        assert.ok(pass.teams[0].cash>pay.teams[0].cash);
        const a=pass.projects[0], b=pay.projects[0];
        if(era==='1973') assert.ok(a.base>b.base);
        if(era==='2008') {
            const standard=bankQuote(pay,pay.teams[0]), frozen=bankQuote(pass,pass.teams[0]);
            assert.ok(standard.limit>frozen.limit && standard.rate<frozen.rate);
        }
        if(era==='2020') assert.ok(a.duration>b.duration);
        stepSolo(pass,600);
        stepSolo(pay,600);
        assert.equal(pass.time,220);
        assert.equal(pay.solo.pending,true);
        assert.throws(()=>playSolo(pass,'bank_borrow',{amount:20}));
        chooseStory(pass,false);
        chooseStory(pay,true);
        stepSolo(pass,36);
        stepSolo(pay,36);
        const late=pass.projects.at(-1), quick=pay.projects.at(-1);
        if(era==='1973') assert.equal(late.duration-quick.duration,30);
        else assert.equal(late.receiptSchedule[0].delay-quick.receiptSchedule[0].delay,45);
        assert.equal(run(cloneSave(r),false).success,false);
        const outcome=run(r,true,true);
        assert.equal(outcome.success,true);
        assert.equal(r.solo.choices.length,2);
        assert.equal(r.projects.length,6);
        assert.equal(balance(r).balanceDifference,0);
    }
});

test('career isolation, work, equipment, loan maturity, invoices and year rollover',()=>{
    const r=startSolo('free',{name:'Harbor Works'});
    // Use a small private job, independent of the shuffled annual slate.
    r.projects[0] = startSolo('cash').projects[0];
    const job=r.projects[0];
    assert.equal(job.catalogId,FULL_CATALOG.find(p=>p.catalogId==='sector-10-0-v0').catalogId);
    playSolo(r,'bank_borrow',{amount:24});
    const dealer=r.institutions.equipment.filter(e=>e.owner==='dealer').sort((a,b)=>a.price-b.price)[0];
    playSolo(r,'equipment_buy',{asset:dealer.id,assetRevision:dealer.revision});
    bid(r,job);
    r.solo.paused=false;
    stepSolo(r,job.closes+10);
    assert.equal(job.owner,'you');
    assert.equal(job.state,'building');
    const saved=JSON.stringify(r), b=startSolo('story',{source:r,era:'2008'});
    const t=b.teams[0];
    assert.deepEqual(t.levels,r.teams[0].levels);
    assert.equal(t.name,'Harbor Works');
    assert.equal(b.solo.opening.active,1);
    assert.equal(b.solo.opening.assets,1);
    assert.equal(b.institutions.bank.loans[0].due,360-r.time);
    assert.equal(balance(b).equity,balance(r).equity);
    assert.equal(balance(b).balanceDifference,0);
    assert.ok(b.projects.every(p=>p.state!=='open'));
    chooseStory(b,true);
    bid(b,b.projects.at(-1));
    const restored=cloneSave(b);
    assert.ok(soloView(restored).projects.at(-1).myBid);
    stepSolo(restored,220);
    assert.equal(restored.solo.pending,true);
    assert.equal(soloResult(restored).wins,1);
    assert.equal(JSON.stringify(r),saved);
    while(job.state==='building' && r.phase==='running') stepSolo(r);
    const unpaid=startSolo('story',{source:r,era:'2020'});
    assert.ok(balance(unpaid).receivables>0);
    assert.equal(financialReport(unpaid,unpaid.teams[0]).income.directCost,0);
    chooseStory(unpaid,false);
    stepSolo(unpaid,200);
    assert.equal(soloResult(unpaid).receipts,0);
    assert.equal(balance(unpaid).receivables,0);
    assert.equal(balance(unpaid).balanceDifference,0);
    stepSolo(r,720);
    assert.ok(r.projects.length>2);
    const y=startSolo('free',{source:cloneSave(r)});
    assert.equal(y.solo.year,2);
    assert.equal(y.time,0);
    assert.equal(y.teams[0].cash,r.teams[0].cash);
    assert.equal(balance(y).equity,balance(r).equity);
    assert.equal(balance(y).balanceDifference,0);
    assert.ok(y.teams[0].completedProjects>0);
    assert.equal(y.solo.opening.assets,1);
});
