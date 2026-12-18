import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCareer,joinCareer,playCareer,tickCareer} from '../lib/career.mjs';
import {cityPlan} from '../lib/city-sites.mjs';
import {view} from '../lib/game.mjs';
import {financialReport} from '../lib/financial-reporting.mjs';
import {supply} from '../lib/institutions.mjs';
import {bonus} from '../lib/fleet.mjs';
import {businessTick} from '../lib/business.mjs';
import {marketIndex} from '../lib/property-market.mjs';
import {developmentQuote} from '../lib/development.mjs';
import {investment} from '../lib/investment.mjs';
import {HOUR} from '../lib/calendar.mjs';
import {configure,externalMove,externalView} from '../lib/external-play.mjs';
const time=1_800_000_000_000;
function setup(){
    const r=createCareer('CADE2001','a','Alpha','Owner',time,true);
    r.projects=[];r.auto=false;r.modules.news=false;
    for(const name of ['b','c'])joinCareer(r,name,{type:'career_rival',name,memberName:name});
    const act=(key,type,args={})=>playCareer(r,key,{type,...args,round:r.round,teamRevision:view(r,key).me.actionRevision},time);
    const check=()=>{for(const t of r.teams)assert.equal(financialReport(r,t).balance.balanceDifference,0,t.name)};
    const lot=cityPlan().find(l=>l.use==='vacant'&&l.zone==='C');
    return {r,act,check,lot,site:lot.site,a:r.teams[0],b:r.teams[2],c:r.teams[3]};
}
test('Random stock, stable within a city and after save, new dealer supply preserves owned machines',()=>{
    const sizes=new Set(),draws=new Set();
    for(let i=0;i<24;i++){
        const {r,act,a}=setup(),s=r.institutions;
        sizes.add(s.equipment.length);
        draws.add(s.equipment.map(e=>e.price).join(','));
        assert(s.equipment.length>=10&&s.equipment.length<=16);
        assert.equal(new Set(s.equipment.map(e=>e.kind)).size,3);
        assert(s.equipment.some(e=>e.price<40));assert(s.equipment.some(e=>e.condition===1));
        const e=s.equipment[0];act('a','equipment_buy',{asset:e.id,assetRevision:0});
        assert.equal(e.owner,a.id);
        const before=structuredClone(s);supply(r);assert.deepEqual(s,before);
        const other=JSON.parse(JSON.stringify(r));r.time=other.time=60;
        supply(r);supply(other);assert.deepEqual(s.equipment,other.institutions.equipment);
        assert.deepEqual(s.equipment.find(x=>x.id===e.id),e);
        assert.equal(new Set(s.equipment.map(x=>x.id)).size,s.equipment.length);
    }
    assert(sizes.size>=2);assert(draws.size>=20);
    assert(bonus({kind:'crane',condition:1,model:'heavy'},{})>bonus({kind:'crane',condition:1,model:'compact'},{}));
});
test('Land auction locks one deposit, refunds previous bidder, transfers at deadline and balances both books',()=>{
    const {r,site,act,check,b,c}=setup();
    act('a','land_buy',{site});act('a','biz_offer',{site,amount:26,auction:true,revision:0});
    const id=r.exchange[0].id;
    act('b','biz_buy',{id,amount:26});check();assert.equal(b.cash,134);
    assert.throws(()=>act('a','biz_withdraw',{id}));assert.throws(()=>act('c','biz_buy',{id,amount:26}));
    act('c','biz_buy',{id,amount:27});check();assert.equal(b.cash,160);assert.equal(c.cash,133);
    r.time=48;businessTick(r,()=>{});check();
    assert.equal(r.properties[0].company,c.id);assert.equal(r.exchange.length,0);
    assert.equal(c.auctionDeposit,0);assert.throws(()=>act('b','biz_buy',{id,amount:27}));
    act('c','estate_build',{site,revision:r.properties[0].revision,plan:'shops'});check();
});
test('Mortgage locks sale, release on repayment, market transfer, history and IRR',()=>{
    const {r,a,act,site,lot,check,b}=setup();
    const q=developmentQuote(lot,'shops',a,r);
    const stats=investment(view(r,'a'),lot,'shops',q,marketIndex(r));
    assert(Number.isFinite(stats.irr)&&stats.payback>0);
    act('a','land_buy',{site});act('a','estate_build',{site,plan:'shops',revision:0});
    tickCareer(r,time+70*HOUR);
    const d=r.properties[0];assert.equal(d.status,'ready');
    const quote=view(r,'a').business.mortgages[0];act('a','biz_mortgage',{...quote,amount:10});check();
    assert.throws(()=>act('a','biz_offer',{site,amount:31,revision:d.revision}));
    assert.throws(()=>act('a','estate_sell',{site,revision:d.revision,amount:q.sale}));
    act('a','bank_repay',{loan:d.lien});assert(!d.lien);
    act('a','biz_offer',{site,amount:31,revision:d.revision});act('b','biz_buy',{id:r.exchange[0].id,amount:31});check();
    assert.equal(d.company,b.id);
    tickCareer(r,time+120*HOUR);assert.equal(r.marketMonths[0].data.shops.price,31);check();
});
test('Peer loans require acceptance, mature once, appear in forecast, private messages stay private',()=>{
    const {r,a,b,act,check}=setup();
    act('a','biz_chat',{private:true,text:'Alpha only'});assert(!JSON.stringify(view(r,'b')).includes('Alpha only'));
    act('b','biz_chat',{private:false,text:'Public'});assert.equal(view(r,'c').business.messages[0].text,'Public');
    act('a','biz_lend',{target:b.id,amount:30});const id=r.notes[0].id;
    assert.equal(a.cash,160);assert.throws(()=>act('c','biz_accept',{id,amount:30}));
    act('b','biz_accept',{id,amount:30});assert.equal(b.cash,190);check();
    assert.equal(view(r,'b').business.forecast.debt,30.9);
    r.time=180;businessTick(r,()=>{});businessTick(r,()=>{});check();
    assert.equal(a.cash,160.9);assert.equal(b.debt,0);assert.equal(r.notes.length,0);
});
test('Liquidation auctions owner assets, blocked double disposal, history across year rollover',()=>{
    const {r,a,b,site,act,check}=setup();
    act('a','land_buy',{site});act('a','equipment_buy',{asset:'eq1',assetRevision:0});
    act('a','bankrupt');assert(a.bankrupt);assert.equal(r.exchange.length,2);
    for(const o of r.exchange)act('b','biz_buy',{id:o.id,amount:o.price});
    r.time=48;businessTick(r,()=>{});check();assert.equal(r.properties[0].company,b.id);
    assert.equal(r.institutions.equipment.find(e=>e.id==='eq1').owner,b.id);
    tickCareer(r,time+680*HOUR);
    assert.equal(b.annual[0].year,1);assert.equal(r.round,2);
    assert.equal(r.marketMonths.length,12);
});
test('External seat has no authority after role changes, expiration, or removal',()=>{
    const {r,site}=setup();
    configure(r,'a',{type:'link_create',days:1,scopes:['operations','property'],limit:40,reserve:10},'secret',time);
    assert(externalView(r,'secret',time).allowed.includes('mode'));
    joinCareer(r,'d',{type:'career_team',invite:r.invites.you,memberName:'New'});
    joinCareer(r,'e',{type:'career_team',invite:r.invites.you,memberName:'New2'});
    joinCareer(r,'f',{type:'career_team',invite:r.invites.you,memberName:'New3'});
    assert(!externalView(r,'secret',time).allowed.includes('mode'));
    assert.throws(()=>externalMove(r,'secret',{operation:'mode',mode:'normal',requestId:'request-01'},time),/scope/);
    assert.throws(()=>externalView(r,'secret',time+24*HOUR),/expired/);
    r.teams[0].key='replacement';assert.throws(()=>externalView(r,'secret',time),/expired/);
});
