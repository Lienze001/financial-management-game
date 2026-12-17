import assert from 'node:assert/strict';
import {cityPlan} from '../../lib/city-sites.mjs';
const origin=process.env.GAME_TEST_ORIGIN||'http://127.0.0.1:5173';
if(!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin))throw Error('Local test only');
let code;
async function request(type,payload={},token){
    const res=await fetch(origin+'/api/game',{method:'POST',headers:{'content-type':'application/json',
        ...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify({code,type,requestId:crypto.randomUUID(),...payload})});
    return {...await res.json(),status:res.status};
}
const check=s=>{assert.equal(s.status,200,s.error);return s;};
const read=async user=>check(await request('state',{},user.token));
async function act(user,type,data={}){
    const s=await read(user);
    return request(type,{round:s.round,teamRevision:s.me.actionRevision,...data},user.token);
}
const directory=async()=>check(await request('career_lobby')).cities.find(item=>item.code===code);
const open=check(await request('career_create',{name:'城北实业',memberName:'私密用户',listed:true}));
code=open.code;
assert.equal(open.career.stopped,false);
assert.equal(open.career.listed,true);
assert.deepEqual(await directory(),{code,firms:1,maxFirms:12,year:1,day:1,stopped:false});
assert.ok(!(await request('lobby')).rooms.some(x=>x.code===code));
const site=cityPlan().find(l=>l.use==='vacant'&&!open.projects.some(p=>p.site===l.site)).site;
check(await act(open,'land_buy',{site}));
const post=check(await act(open,'estate_post',{site,plan:'homes',revision:0,amount:48}));
const p=post.projects.find(p=>p.site===site);
const found=(name,fromLobby=true)=>request('career_rival',{name,memberName:'Manager',fromLobby});
const east=check(await found('East'));
const west=check(await found('West'));
assert.notEqual(east.me.id,west.me.id);
assert.equal(east.me.cash,160);
assert.equal(west.me.cash,160);
assert.deepEqual(east.projects.map(x=>x.site),post.projects.map(x=>x.site));
assert.equal(east.properties[0].book,undefined);
assert.equal((await directory()).firms,3);
assert.equal((await act(east,'career_visibility',{listed:false})).status,400);
assert.equal((await act(west,'career_clock',{stopped:true})).status,400);
const offers=await Promise.all([act(east,'bid',{project:p.id,amount:37}),act(west,'bid',{project:p.id,amount:41})]);
offers.forEach(check);
for(const [u,price] of [[open,null],[east,37],[west,41]]){
    const s=await read(u), job=s.projects.find(j=>j.site===site);
    assert.equal(job.myBid,price);
    assert.equal(job.bids,undefined);
    assert.equal(s.me.id,u.me.id);
    assert.equal(s.career.stopped,false);
    assert.ok(!JSON.stringify(s).includes(u===open?east.career.invite:open.career.invite));
}
const member=check(await request('career_team',{memberName:'Colleague',invite:east.career.invite}));
assert.equal(member.me.id,east.me.id);
assert.equal(member.me.members.length,2);
assert.equal((await read(open)).me.members.length,1);
assert.equal((await directory()).firms,3);
check(await act(open,'career_visibility',{listed:false}));
assert.equal(await directory(),undefined);
assert.equal((await found('Hidden')).status,400);
check(await found('CodeOnly',false));
check(await act(open,'career_visibility',{listed:true}));
check(await act(open,'career_clock',{stopped:true}));
assert.equal((await directory()).stopped,true);
for(let i=5;i<=11;i++)check(await found('Firm'+i));
const last=await Promise.all([found('One'),found('Two')]);
assert.deepEqual(last.map(r=>r.status).sort(),[200,400]);
assert.equal(await directory(),undefined);
assert.equal((await found('Full',false)).status,400);
const extra=check(await request('career_team',{memberName:'Partner',invite:west.career.invite}));
assert.equal(extra.me.id,west.me.id);
assert.equal(extra.teams.filter(t=>!t.bot).length,12);
assert.equal((await read(east)).projects.find(j=>j.site===site).myBid,37);
console.log('City lobby D1 passed: live discovery, separate firms, shared map, sealed bids, resume, privacy and last slot race.');
