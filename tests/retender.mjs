import assert from 'node:assert/strict';
import test from 'node:test';
import {HOUR} from '../lib/calendar.mjs';
import {startSolo,playSolo,stepSolo,soloView,syncSoloCalendar} from '../lib/solo.mjs';
import {createCareer,joinCareer,tickCareer,playCareer} from '../lib/career.mjs';
import {FULL_CATALOG} from '../lib/catalog-expanded.mjs';
import {view,release} from '../lib/game.mjs';
import {cityPlan,projectSites} from '../lib/city-sites.mjs';

function solo(){
    const r=startSolo('free');
    r.projects=[startSolo('cash').projects[0]];
    r.auto=false;r.modules.news=false;r.teams[1].bot=false;r.solo.paused=false;
    return r;
}
test('failed review retenders the same site with clean bid state and no extra draw',()=>{
    const r=solo(),[p]=r.projects,pool=r.pool.slice();
    playSolo(r,'bid',{project:p.id,amount:80});
    stepSolo(r,45);
    assert.equal(p.state,'unsold');
    assert.equal(p.rebidAt,69);
    assert.equal(soloView(r).projects[0].myBid,80);
    stepSolo(r,23);
    assert.equal(r.projects.length,1);
    stepSolo(r);
    const q=r.projects.at(-1);
    assert.deepEqual([q.rebidOf,q.site,q.tenderRound,q.closes,q.fundingLimit,q.catalogId],[p.id,p.site,2,114,61,p.catalogId]);
    assert.deepEqual([...projectSites(r.projects)],[[q.id,p.site]]);
    assert.deepEqual(r.pool,pool);
    assert.deepEqual(q.bids,{});
    const template=FULL_CATALOG.findIndex(i=>i.catalogId===p.catalogId);
    r.pool=[template,...pool.filter(i=>i!==template)];
    const draw=structuredClone(r);
    release(draw,1);
    assert.notEqual(draw.projects.at(-1).catalogId,p.catalogId);
    assert.equal(draw.pool[0],template);
    for(const field of ['review','tieDraw','openedAt','reason','selectionScores','rebidAt'])assert.equal(q[field],undefined);
    assert.deepEqual(soloView(r).projects.map(x=>x.myBid),[80,null]);
    assert.throws(()=>playSolo(r,'bid',{project:p.id,amount:37}));
    playSolo(r,'bid',{project:q.id,amount:37});
    stepSolo(r,70);
    assert.equal(q.owner,r.teams[0].id);
    assert.equal(r.projects.length,2);
});

test('legacy unawarded projects retry twice, with no duplicate pin or retry in fixed contracts',()=>{
    const r=solo(),[p]=r.projects;
    stepSolo(r,45);
    delete p.rebidAt;
    stepSolo(r,200);
    assert.deepEqual(r.projects.map(j=>j.openedAt),[45,114,183]);
    assert.equal(r.projects.at(-1).rebidAt,undefined);
    assert.deepEqual(r.projects.map(p=>p.fundingLimit),[58,61,64]);
    assert.equal(projectSites(r.projects).size,1);
    const short=startSolo('cash');
    short.teams[1].bot=false;short.solo.paused=false;
    stepSolo(short,100);
    assert.equal(short.projects[0].state,'unsold');
    assert.ok(short.projects.every(p=>!p.rebidAt&&!p.rebidOf));
});

for(const closes of [680,696,700]){
    test('offline city keeps the original clock and sealed offers across year end, closing at '+closes,()=>{
        const zero=1000;
        let r=createCareer('AA123456','a','Owner','Boss',zero,true);
        r.teams=r.teams.filter(t=>!t.bot);r.auto=false;r.modules.news=false;
        joinCareer(r,'b',{type:'career_rival',name:'Builder',memberName:'Boss2'},zero);
        const p=startSolo('cash').projects[0];
        p.closes=closes;r.projects=[p];r.time=closes-1;
        const advance=h=>{
            tickCareer(r,zero+(h-closes+1)*HOUR);
            r=JSON.parse(JSON.stringify(r));
        };
        advance(closes+23);
        assert.equal(r.projects.find(j=>j.id===p.id).rebidAt-r.time,1);
        advance(closes+24);
        const q=r.projects.find(j=>j.rebidOf===p.id);
        assert.equal(q.closes-r.time,45);
        playCareer(r,'b',{type:'bid',round:r.round,teamRevision:view(r,'b').me.actionRevision,project:q.id,amount:37},r.career.calendarAt);
        advance(closes+68);
        const read=k=>view(r,k).projects.find(j=>j.id===q.id);
        assert.equal(r.round,2);
        assert.equal(read('b').myBid,37);
        assert.equal(read('a').myBid,null);
        assert.equal(read('a').site,p.site);
        assert.equal(read('a').state,'open');
        assert.equal(read('a').closes-r.time,1);
        advance(closes+69);
        assert.equal(read('a').owner,view(r,'b').me.id);
    });
}
test('offline solo preserves the pending tender but story imports do not inherit it',()=>{
    const r=solo(),[p]=r.projects,zero=r.solo.calendarAt;
    r.time=699;p.closes=700;
    syncSoloCalendar(r,zero+HOUR);
    syncSoloCalendar(r,zero+25*HOUR);
    const job=r.projects.find(j=>j.rebidOf===p.id);
    assert.equal(job.site,p.site);
    assert.equal(job.closes-r.time,45);
    assert.equal(r.solo.year,2);
    assert.ok(!startSolo('story',{source:r,era:'2008'}).projects.some(j=>j.id===job.id));
});

test('developer keeps full refund until the owner elects to retender, with a revised cap',()=>{
    const r=solo(),site=cityPlan().find(l=>l.use==='vacant'&&l.site!==r.projects[0].site).site;
    playSolo(r,'land_buy',{site});
    const d=r.properties[0];
    playSolo(r,'estate_post',{site,revision:d.revision,plan:'homes',amount:48});
    const id=d.project;
    stepSolo(r,69);
    assert.deepEqual(d.lastTender,{plan:'homes',cap:48,round:1,suggested:50,closedAt:45});
    assert.equal(d.escrow,0);
    assert.equal(d.status,'parcel');
    assert.equal(r.projects.filter(j=>j.developer).length,1);
    assert.equal(r.projects.find(j=>j.id===id).rebidAt,undefined);
    assert.equal(view(r,r.teams[1].key).properties[0].lastTender,undefined);
    playSolo(r,'estate_post',{site,revision:d.revision,plan:'homes',amount:50});
    assert.equal(d.escrow,50);
    assert.equal(d.lastTender,undefined);
    assert.notEqual(id,d.project);
});
