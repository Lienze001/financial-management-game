import test from 'node:test';
import assert from 'node:assert/strict';
import { HOUR, calendarElapsed, setClock, timeLeft } from '../lib/calendar.mjs';
import { createCareer, tickCareer, playCareer, joinCareer } from '../lib/career.mjs';
import { startSolo, syncSoloCalendar, soloView, playSolo } from '../lib/solo.mjs';
import { release, view, newRoom, tick } from '../lib/game.mjs';
import { FULL_CATALOG } from '../lib/catalog-expanded.mjs';
import { cityPlan } from '../lib/city-sites.mjs';

const zero=Date.UTC(2026,10,1);
const year=720*HOUR;
function shared(){
    const r=createCareer('12345678','G','Harbor','Founder',zero);
    playCareer(r,'G',{type:'career_clock',round:1,teamRevision:0,stopped:false},zero);
    return r;
}

test('All career tiers draw directly from the shuffled pool at opening and later, even in an old save',()=>{
    for(const r of [startSolo('free'),shared()]){
        const read=()=>r.career?view(r,'G'):soloView(r);
        assert.equal(read().poolTotal,FULL_CATALOG.length);
        assert.equal(read().releaseAvailable,FULL_CATALOG.length-2);
        assert.equal(read().nextUnlockAt,null);
        assert.equal(read().marketStage,null);
        assert.equal(read().marketMixVersion,0);
        const tiers=[3,0,2,1,0,3];
        const chosen=[];
        for(const t of tiers)chosen.push(r.pool.find(i=>FULL_CATALOG[i].releaseTier===t&&!chosen.includes(i)));
        r.pool=[...chosen,...r.pool.filter(i=>!chosen.includes(i))];
        release(r,2);
        assert.deepEqual(r.projects.slice(-2).map(p=>p.releaseTier),[3,0]);
        r.time=350;
        release(r,4);
        assert.deepEqual(r.projects.slice(-6).map(p=>p.catalogId),chosen.map(i=>FULL_CATALOG[i].catalogId));
        assert.equal(new Set([...r.projects.map(p=>p.catalogId),...r.pool.map(i=>FULL_CATALOG[i].catalogId)]).size,FULL_CATALOG.length);
    }
    const short=newRoom('ABCDEF00','host',15);
    release(short,5);
    assert(short.projects.every(p=>p.releaseTier===0));
    assert.equal(view(short,'host').nextUnlockAt,180);
});

test('A shared hour advances once across four readers. Manual pause retains the partial hour',()=>{
    const r=shared();
    for (const key of ['P','F','O'])joinCareer(r,key,{type:'career_team',memberName:key,invite:r.invites.you},zero);
    tickCareer(r,zero+HOUR-1);
    assert.equal(r.time,0);
    for(const key of ['G','P','F','O']){
        tickCareer(r,zero+1.5*HOUR);
        assert.equal(view(r,key).time,1);
    }
    const stop=(stopped,now)=>playCareer(r,'G',{type:'career_clock',round:r.round,teamRevision:view(r,'G').me.actionRevision,stopped},now);
    stop(true,zero+1.5*HOUR);
    tickCareer(r,zero+year);
    assert.equal(r.time,1);
    assert.equal(timeLeft(view(r,'G'),1),'30分');
    stop(false,zero+year);
    tickCareer(r,zero+year+HOUR/2);
    assert.equal(r.time,2);
    tickCareer(r,zero+year);
    assert.equal(r.time,2);
});

test('D1-style batched replays persist elapsed hours through rollover and repeated polls',()=>{
    let r=shared();
    const now=zero+year+24.25*HOUR;
    let batches=0;
    do {
        tickCareer(r,now,48);
        r=JSON.parse(JSON.stringify(r));
        assert(++batches<18);
    }while(calendarElapsed(r.career,now)>=HOUR);
    assert.equal(batches,16);
    assert.deepEqual([r.round,r.phase,r.time,r.career.stopped,r.career.partialMs],[2,'running',24,false,HOUR/4]);
    assert.equal(view(r,'G').releaseAvailable,r.pool.length);
    assert.equal(view(r,'G').me.financials.balance.balanceDifference,0);
    tickCareer(r,now);
    assert.equal(r.time,24);
    tickCareer(r,now+HOUR*.75);
    assert.equal(r.time,25);
});

test('Offline solo construction and rent settle exactly once at 60h and carry through the 30-day boundary',()=>{
    const r=startSolo('free');
    r.code='LOCAL-fixture';
    r.solo.calendarAt=zero;
    const site=cityPlan().find(l=>l.use==='vacant'&&!r.projects.some(p=>p.site===l.site)).site;
    playSolo(r,'land_buy',{site});
    playSolo(r,'estate_build',{site,plan:'depot',revision:0});
    syncSoloCalendar(r,zero+year);
    assert.equal(r.time,0);
    setClock(r.solo,false,zero+year);
    syncSoloCalendar(r,zero+year+120*HOUR);
    const d=r.properties[0];
    assert.equal(d.status,'ready');
    playSolo(r,'estate_lease',{site,revision:d.revision});
    const due=d.occupied?d.rent:0;
    syncSoloCalendar(r,zero+year+180*HOUR-1);
    assert.equal(d.collected||0,0);
    syncSoloCalendar(r,zero+year+180*HOUR);
    syncSoloCalendar(r,zero+year+180*HOUR);
    assert.equal(d.collected||0,due);
    assert.equal(d.nextRent,240);
    syncSoloCalendar(r,zero+2*year-1);
    assert.equal(r.time,719);
    const lastAmount=d.occupied?d.rent:0;
    const previous=d.collected||0;
    const paid=d.maintenancePaid;
    syncSoloCalendar(r,zero+2*year);
    assert.deepEqual([r.solo.year,r.time,r.solo.paused,r.code],[2,0,false,'LOCAL-fixture']);
    assert.equal(r.properties[0].collected||0,Number((previous+lastAmount).toFixed(2)));
    assert.equal(r.properties[0].maintenancePaid,paid);
    assert.equal(r.properties[0].nextMaintenance,d.nextMaintenance-720);
    assert.equal(r.properties[0].nextRent,60);
    assert.equal(soloView(r).me.financials.balance.balanceDifference,0);
});

test('Migration preserves old progress. Story, cash and timed room speeds stay unchanged',()=>{
    const r=shared();
    delete r.career.calendarAt;
    r.career.seen=zero;
    r.time=42;
    tickCareer(r,zero+year);
    assert.equal(r.time,42);
    tickCareer(r,zero+year+HOUR);
    assert.equal(r.time,43);
    for(const mode of ['story','cash']){
        const x=startSolo(mode,{era:'2008'});
        assert.equal(syncSoloCalendar(x,zero+year),false);
        assert.equal(x.time,0);
        assert.equal(timeLeft(x,75),'1:15');
    }
    const short=newRoom('CD11AB00','host',15);
    short.phase='running';short.last=zero;short.auto=false;
    tick(short,zero+1000);
    assert.equal(short.time,1);
});
