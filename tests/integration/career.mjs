// Local HTTP and D1 only. Each identity gets its own bearer token.
import assert from 'node:assert/strict';
import {cityPlan} from '../../lib/city-sites.mjs';
const origin=process.env.GAME_TEST_ORIGIN||'http://127.0.0.1:5173';
if(!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin))throw Error('Local test only');
let code;
async function request(type,payload={},token){
    const response=await fetch(origin+'/api/game',{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},
        body:JSON.stringify({code,type,requestId:crypto.randomUUID(),...payload})});
    const out=await response.json();
    return {...out,status:response.status};
}
const state=who=>request('state',{},who.token);
const act=(who,s,type,body)=>request(type,{teamRevision:s.me.actionRevision,round:s.round,...body},who.token);
const a=await request('career_create',{name:'West',memberName:'Alice'});
assert.equal(a.status,200,a.error);
code=a.code;
assert.equal(a.host,false);
assert.equal((await request('state')).status,401);
assert.equal((await request('join',{name:'West'})).status,400);
assert.equal((await request('career_team',{memberName:'Spoof',invite:code})).status,400);
assert.ok(!(await request('lobby')).rooms.some(x=>x.code===code));
const b=await request('career_rival',{name:'East',memberName:'Bob'});
assert.equal(b.status,200,b.error);
assert.notEqual(b.me.id,a.me.id);
assert.ok(!JSON.stringify(b).includes(a.career.invite));
const site=cityPlan().find(l=>l.use==='vacant'&&!a.projects.some(p=>p.site===l.site)).site;
const companies=[a,b];
const race=await Promise.all(companies.map(who=>act(who,who,'land_buy',{site})));
assert.deepEqual(race.map(x=>x.status).sort(),[200,400]);
const owner=companies[race.findIndex(x=>x.status===200)],rival=companies.find(x=>x!==owner);
const current=await state(owner);
assert.equal(current.properties.length,1);
assert.equal(current.properties[0].company,owner.me.id);
assert.equal((await state(rival)).me.cash,160);
const crew=await Promise.all(['Jack','Mo','Pat','Max'].map(memberName=>request('career_team',{invite:owner.career.invite,memberName})));
assert.deepEqual(crew.map(x=>x.status).sort(),[200,200,200,400]);
const users=[owner,...crew.filter(c=>c.status===200)];
const members=await Promise.all(users.map(state));
const byRole=role=>users[members.findIndex(m=>m.me.memberRoles.includes(role))];
const ops=byRole('operations'),pm=byRole('project'),finance=byRole('finance');
for(const s of members){
    assert.equal(s.me.members.length,4);
    assert.equal(s.me.memberRoles.length,1);
    assert.equal(s.me.cash,current.me.cash);
    if(s.me.memberId!==owner.me.memberId)assert.ok(!JSON.stringify(s).includes(owner.career.invite));
}
const rev=members[0],job={site,revision:0,plan:'homes',amount:48};
assert.equal((await act(ops,rev,'estate_post',job)).status,400);
assert.equal((await act(finance,rev,'team_assign',{role:'general',memberId:finance.me.memberId})).status,400);
const req=crypto.randomUUID();
const posted=await act(pm,rev,'estate_post',{...job,requestId:req});
assert.equal(posted.status,200,posted.error);
assert.equal((await act(pm,rev,'estate_post',{...job,requestId:req})).me.cash,posted.me.cash);
assert.equal((await act(ops,rev,'estate_build',job)).status,400);
const p=posted.projects.find(p=>p.developer===owner.me.id);
assert.equal((await act(pm,posted,'bid',{project:p.id,amount:36})).status,400);
const rivalView=await state(rival);
assert.equal(rivalView.properties[0].book,undefined);
assert.equal((await act(rival,rivalView,'bid',{project:p.id,amount:37})).status,200);
const visible=await state(finance);
assert.ok(visible.me.teamActivity.some(e=>e.type==='estate_post'&&e.memberId===pm.me.memberId));
assert.equal(visible.properties[0].escrow,48);
assert.equal(visible.me.cash,current.me.cash-48);
assert.equal(visible.projects.find(x=>x.id===p.id).bids,undefined);
console.log('Shared career D1 passed: contested plot, private team, four seats, stale writes, duplicate requests, delegated tender and sealed rival bid.');

// Test a second site so the original delegated tender and escrow stay intact.
const second=cityPlan().find(l=>l.use==='vacant'&&l.zone==='E'&&l.col>=6&&!visible.projects.some(p=>p.site===l.site)&&l.site!==site).site;
const land=await act(owner,visible,'land_buy',{site:second});
assert.equal(land.status,200,land.error);
const build=await act(ops,land,'estate_build',{site:second,revision:0,plan:'depot'});
assert.equal(build.status,200,build.error);
const cheap=build.institutions.equipment.filter(e=>e.owner==='dealer').sort((a,b)=>a.price-b.price)[0];
const buy=await act(ops,build,'equipment_buy',{asset:cheap.id,assetRevision:cheap.revision});
assert.equal(buy.status,200,buy.error);
const asset=buy.institutions.equipment.find(e=>e.id===cheap.id);
const change={asset:asset.id,assetRevision:asset.revision,project:'owned-'+second};
assert.equal((await act(finance,buy,'equipment_dispatch',change)).status,400);
const dispatched=await act(ops,buy,'equipment_dispatch',change);
assert.equal(dispatched.status,200,dispatched.error);
const onSite=(await state(pm)).institutions.equipment.find(e=>e.id===asset.id);
assert.equal(onSite.project,change.project);
assert.equal((await act(ops,dispatched,'equipment_dispatch',{...change,project:null})).status,400);
const recalled=await act(ops,dispatched,'equipment_dispatch',{...change,project:null,assetRevision:onSite.revision});
assert.equal(recalled.status,200,recalled.error);
assert.equal(recalled.institutions.equipment.find(e=>e.id===asset.id).project,null);
assert.equal((await state(rival)).properties.find(d=>d.site===second).buildSavings,undefined);
console.log('Shared career D1 passed equipment dispatch, role controls, stale conflicts and recall.');
