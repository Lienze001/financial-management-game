import test from 'node:test';
import assert from 'node:assert/strict';
import {HOUR} from '../lib/calendar.mjs';
import {PUBLIC_CITIES,humanFirms} from '../lib/city-lobby.mjs';
import {createPublicCity,tickCareer,joinCareer,playCareer} from '../lib/career.mjs';
import {action,view} from '../lib/game.mjs';
import {startSolo,stepSolo,playSolo,soloView} from '../lib/solo.mjs';
import {raisedBudget} from '../lib/retender.mjs';

const zero=123456;
test('an unchanged bid that exceeded original funding can win after a budget increase',()=>{
    const r=startSolo('free'),p=startSolo('cash').projects[0];
    r.projects=[p];r.auto=false;r.teams[1].bot=false;r.modules.news=false;r.solo.paused=false;
    playSolo(r,'bid',{project:p.id,amount:60});
    stepSolo(r,69);
    const next=r.projects.at(-1),published=soloView(r).projects.at(-1);
    assert.equal(p.state,'unsold');
    assert.equal(p.fundingLimit,58);
    assert.equal(next.fundingLimit,61);
    assert.equal(next.governmentEstimate,raisedBudget(p.governmentEstimate));
    assert.equal(next.base,p.base);
    assert.equal(published.budgetRaise,5);
    assert.equal(published.fundingLimit,undefined);
    assert.equal(published.governmentEstimate,undefined);
    playSolo(r,'bid',{project:next.id,amount:60});
    stepSolo(r,45);
    assert.equal(next.owner,r.teams[0].id);
    assert.equal(next.price,60);
    assert.equal(raisedBudget(68,68),68);
    assert.equal(raisedBudget(3),4);
});

for(const c of PUBLIC_CITIES){
    const setup=()=>{
        const r=createPublicCity(c.code,zero);
        // Isolate the resident development from random tender draws.
        r.modules.news=false;r.auto=false;r.projects=r.projects.filter(p=>p.developer);
        return r;
    };
    test(c.name[1]+' funds an opening contract, pays a new player and continues to lease it',()=>{
        const r=setup(),[bot]=r.teams,[d]=r.properties,[p]=r.projects;
        assert.equal(r.teams.length,1);
        assert.equal(bot.bot,true);
        assert.equal(bot.cash+d.land+d.escrow,160);
        assert.equal(p.limit,c.budget);
        assert.equal(d.escrow,c.budget);
        assert.equal(d.plan,c.plan);
        assert.equal(p.site,d.site);
        assert.equal(p.developer,bot.id);
        joinCareer(r,'a',{type:'career_rival',memberName:'Manager',name:'Contractor',fromLobby:true},zero);
        const read=()=>view(r,'a');
        const act=(type,x)=>playCareer(r,'a',{type,...x,round:r.round,teamRevision:read().me.actionRevision},zero);
        assert.equal(humanFirms(r.teams).length,1);
        assert.equal(read().me.cash,160);
        assert.equal(read().career.manager,null);
        assert.equal(read().career.world,c.code);
        assert.throws(()=>act('career_clock',{stopped:true}));
        assert.throws(()=>act('career_visibility',{listed:false}));
        assert.throws(()=>act('estate_sell',{site:d.site,revision:d.revision}));
        act('bid',{project:p.id,amount:c.budget-3});
        assert.equal(view(r,bot.key).projects[0].myBid,null);
        tickCareer(r,zero+200*HOUR);
        assert.equal(p.owner,read().me.id);
        assert.equal(p.state,'done');
        assert.equal(p.received,c.budget-3);
        assert.equal(d.status,'leased');
        assert.equal(d.company,bot.id);
        assert.equal(d.escrow,0);
        assert.equal(read().me.financials.balance.balanceDifference,0);
    });
    test(c.name[1]+' without humans retries with funded higher caps then develops in-house and rolls forward',()=>{
        let r=setup();
        const advance=h=>{tickCareer(r,zero+h*HOUR);r=JSON.parse(JSON.stringify(r));};
        const site=r.properties[0].site;
        for(const h of [45,114]){
            advance(h);
            const last=r.projects.at(-1);
            assert.deepEqual(last.bids,{});
            assert.equal(r.properties[0].escrow,0);
            advance(h+23);
            assert.equal(r.properties[0].status,'parcel');
            advance(h+24);
            assert.equal(r.properties[0].escrow,raisedBudget(last.limit));
            assert.equal(r.projects.at(-1).site,site);
            assert.equal(r.projects.at(-1).previousCap,last.limit);
            assert.equal(r.projects.at(-1).limit,raisedBudget(last.limit));
        }
        advance(340);
        assert.equal(r.properties[0].status,'leased');
        assert.equal(r.projects.length,3);
        advance(745);
        assert.equal(humanFirms(r.teams).length,0);
        assert.equal(r.round,2);
        assert.equal(r.time,25);
        assert.equal(r.phase,'running');
        assert.equal(r.career.stopped,false);
        assert(r.properties[0].collected>0);
        assert.equal(r.properties[0].site,site);
    });
}
test('failed bot is not revived, a new independent firm keeps the city running',()=>{
    const r=createPublicCity(PUBLIC_CITIES[0].code,zero),old=r.teams[0];
    action(r,old.key,{type:'bankrupt',round:1},zero,'bot');
    tickCareer(r,zero+HOUR);
    assert(old.bankrupt);
    const replacement=r.teams.filter(t=>t.bot&&!t.bankrupt);
    assert.equal(replacement.length,1);
    assert.notEqual(replacement[0].id,old.id);
    assert.equal(replacement[0].cash,160);
    assert.equal(r.career.manager,null);
    assert.equal(r.properties[0].company,old.id);
});
