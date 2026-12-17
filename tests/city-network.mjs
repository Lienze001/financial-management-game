import test from 'node:test';
import assert from 'node:assert/strict';
import {HOUR,calendarElapsed} from '../lib/calendar.mjs';
import {cityListing} from '../lib/city-lobby.mjs';
import {createCareer,joinCareer,tickCareer,playCareer} from '../lib/career.mjs';
import {view} from '../lib/game.mjs';
import {cityPlan,projectSites} from '../lib/city-sites.mjs';

test('directory day accounts for offline time, pause and year rollover without modifying the room',()=>{
    const row={code:'AAAA1234',year:4,hour:719,firms:3,stopped:0,calendarAt:1000,partialMs:HOUR/2};
    assert.equal(cityListing(row,1000).day,30);
    assert.deepEqual(cityListing(row,1000+HOUR/2),{code:row.code,year:5,day:1,firms:3,maxFirms:12,stopped:false});
    assert.equal(cityListing({...row,stopped:1},1000+24*HOUR).day,30);
    assert.equal(row.hour,719);
});

test('independent firms return after a year offline to the same plots, clocks, crew and paid contract',()=>{
    const zero=1000;
    let r=createCareer('AA123456','founder','Owner','Manager',zero,true);
    r.auto=false;r.modules.news=false;
    // Isolate the competing players from automated quotes.
    r.teams=r.teams.filter(t=>!t.bot);
    const act=(key,type,data={})=>playCareer(r,key,{type,round:r.round,teamRevision:view(r,key).me.actionRevision,...data},r.career.calendarAt);
    const advance=h=>{
        const now=zero+h*HOUR;
        do{
            tickCareer(r,now,48);
            r=JSON.parse(JSON.stringify(r));
        }while(calendarElapsed(r.career,now)>=HOUR);
    };
    const add=(key,name)=>joinCareer(r,key,{type:'career_rival',name,memberName:key,fromLobby:true},r.career.calendarAt);
    const [first,second]=cityPlan().filter(l=>l.use==='vacant'&&!r.projects.some(p=>p.site===l.site)).map(l=>l.site);
    act('founder','land_buy',{site:first});
    advance(645);
    add('builder','Builders');
    const builder=view(r,'builder').me.id;
    assert.equal(view(r,'builder').me.financeOpening.time,645);
    assert.equal(view(r,'builder').me.cash,160);
    joinCareer(r,'staff',{type:'career_team',memberName:'Operator',invite:r.invites[builder]});
    assert.throws(()=>act('builder','career_visibility',{listed:false}),/主办/);
    act('builder','land_buy',{site:second});
    act('founder','estate_post',{site:first,plan:'homes',amount:48,revision:0});
    const p=r.projects.find(p=>p.site===first);
    act('builder','bid',{project:p.id,amount:37});
    advance(692);
    assert.equal(r.properties[0].builder,builder);
    assert.equal(r.properties[0].status,'contracting');
    advance(722);
    assert.equal(r.career.listed,true);
    assert.equal(r.career.stopped,false);
    assert.equal(r.round,2);
    add('newcomer','Newco');
    const sites=s=>[...projectSites(s.projects,s.cityHistory,s.properties).entries()];
    const a=view(r,'founder');
    for(const key of ['builder','staff','newcomer']){
        const v=view(r,key);
        assert.equal(v.time,2);
        assert.deepEqual(sites(v),sites(a));
        assert.equal(v.properties[0].company,a.me.id);
        assert.equal(v.properties[1].company,builder);
        assert.equal(v.properties[0].status,'contracting');
        assert.equal(v.properties[0].book,undefined);
    }
    assert.equal(view(r,'newcomer').me.cash,160);
    assert.equal(view(r,'staff').me.id,builder);
    assert.deepEqual(view(r,'staff').me.memberRoles,['finance','operations']);
    advance(830);
    assert.equal(r.properties[0].status,'ready');
    assert.equal(r.properties[0].escrow,0);
    assert.equal(view(r,'builder').me.revenue,37);
    assert.equal(view(r,'staff').me.revenue,37);
    for(const key of ['builder','founder','newcomer']){
        assert.equal(view(r,key).me.financials.balance.balanceDifference,0);
    }
});
