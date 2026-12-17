import assert from 'node:assert/strict';
import { PUBLIC_CITIES } from '../../lib/city-lobby.mjs';
const origin=process.env.GAME_TEST_ORIGIN||'http://127.0.0.1:5173';
if(!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin))throw Error('Local test only');
async function request(type,data={},user){
    const response=await fetch(origin+'/api/game',{method:'POST',headers:{'content-type':'application/json',
        ...(user?{authorization:'Bearer '+user.token}:{})},
        body:JSON.stringify({type,code:user?.code,requestId:crypto.randomUUID(),...data})});
    return {...await response.json(),status:response.status};
}
const check=s=>{assert.equal(s.status,200,s.error);return s;};
async function worlds(){
    const worlds=check(await request('career_lobby')).cities.filter(c=>c.world);
    assert.deepEqual(worlds.map(c=>c.code),PUBLIC_CITIES.map(c=>c.code));
    return worlds;
}
const copies=await Promise.all([worlds(),worlds(),worlds()]);
assert.deepEqual(copies[0],copies[1]);
assert.deepEqual(copies[1],copies[2]);
const users=[];
for(const c of copies[0]){
    const spec=PUBLIC_CITIES.find(d=>d.code===c.code);
    assert.equal(c.resident,spec.company);
    assert.equal(c.offerCap,spec.budget);
    assert.equal(c.stopped,false);
    const u=check(await request('career_rival',{code:c.code,name:'Build'+crypto.randomUUID().slice(0,6),memberName:'Boss',fromLobby:true}));
    users.push(u);
    assert.equal(u.career.world,c.code);
    assert.equal(u.career.manager,null);
    assert.equal(u.teams.filter(t=>t.bot).length,1);
    assert.equal(u.teams.filter(t=>!t.bot).length,c.firms+1);
    const bot=u.teams.find(t=>t.bot),p=u.projects.find(p=>p.developer===bot.id);
    assert.equal(p.limit,c.offerCap);
    assert.equal(p.eligible,true);
    const guard={round:u.round,teamRevision:u.me.actionRevision};
    assert.equal((await request('career_clock',{...guard,stopped:true},u)).status,400);
    assert.equal((await request('career_visibility',{...guard,listed:false},u)).status,400);
    check(await request('bid',{...guard,project:p.id,amount:p.limit-3},u));
}
const actual=await worlds();
for(const [i,u] of users.entries()){
    const updated=check(await request('state',{},u));
    assert.equal(actual[i].firms,copies[0][i].firms+1);
    assert.equal(updated.projects.find(p=>p.developer).myBid,actual[i].offerCap-3);
    assert.equal(updated.me.cash,160);
    assert.equal((await request('state',{code:users[1-i].code},u)).status,403);
    assert(!JSON.stringify(actual).includes(u.career.invite));
}
console.log('Two persistent public cities, separate robot developers, independent admissions, clock ownership, escrow bids, reconnect and cross-city isolation passed.');
