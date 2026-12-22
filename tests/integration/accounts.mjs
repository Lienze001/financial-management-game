// Use a disposable Node + SQLite build. Never create fixtures on the live server.
import assert from 'node:assert/strict';
import {startSolo} from '../../lib/solo.mjs';
const origin=process.env.GAME_TEST_ORIGIN;
assert.match(origin,/^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
const name='测试_'+crypto.randomUUID().slice(0,10), password=crypto.randomUUID();
async function send(client,action,body={},status=200,headers={}) {
    const response=await fetch(origin+'/api/game',{method:'POST',headers:{
        origin,'Content-Type':'application/json',...(client.cookie?{cookie:client.cookie}:{}),
        ...(client.id?{'X-WMM-Player':client.id}:{}),...(action?{'X-WMM-Account':action}:{}),...headers
    },body:JSON.stringify(body)});
    const r=await response.json();
    assert.equal(response.status,status,action+' '+(body.type||'')+' '+(r.error||''));
    const cookie=response.headers.get('set-cookie');
    if (cookie) {
        assert.match(cookie,/HttpOnly; SameSite=Strict/);
        client.cookie=cookie.split(';')[0];
        client.id=r.id;
    }
    return r;
}
const a={}, b={}, c={};
assert.equal((await send({},'session')).player,null);
await send({},'register',{name,password},403,{origin:'https://wrong.example'});
await send({},'register',{name,password:'123'},400);
const first=await send(a,'register',{name,password});
assert.ok(first.recovery);
await send({},'register',{name,password},409);
await send({},'login',{name,password:crypto.randomUUID()},401);
await send(b,'login',{name:name.toUpperCase(),password});
assert.equal(a.id,b.id);
assert.notEqual(a.cookie,b.cookie);
await send(c,'register',{name:name+'2',password});
const {code,token,me}=await send({},null,{type:'career_create',name:'Guest Co',memberName:'Alex'});
await send(a,'claim',{code,token:'not-a-seat'},403);
await send(a,'claim',{code,token});
await send(c,'claim',{code,token},409);
await send({},null,{type:'state',code},403,{authorization:'Bearer '+token});
const state=await send(b,null,{type:'state',code});
assert.equal(state.me.id,me.id);
await send(c,null,{type:'state',code},401);
await send(b,null,{type:'external_state',code},403);
const shared=await send(a,null,{type:'career_create',name:'New Co',memberName:'Sky'});
assert.equal(shared.token,'@account');
assert.equal((await send(b,null,{type:'state',code:shared.code})).me.id,shared.me.id);
const room=await send(a,null,{type:'create',minutes:15});
assert.equal((await send(b,null,{type:'state',code:room.code})).host,true);
const joined=await send(c,null,{type:'join',code:room.code,name:'Rivals'});
assert.equal(joined.token,'@account');
await send(c,null,{type:'join',code:room.code,name:'Other'},409);
const data=startSolo('free',{name:'Offline'});
await send(c,'save',{slot:'free',data,revision:0},401,{'X-WMM-Player':a.id});
await send(a,'save',{slot:'other',data,revision:0},400);
for (const slot of ['free','cash','1973','2008','2020']) {
    const game=slot==='free'?data:slot==='cash'?startSolo('cash'):startSolo('story',{era:slot});
    assert.equal((await send(a,'save',{slot,data:game,revision:0})).revision,1);
}
const snapshot=(await send(b,'session')).player;
assert.equal(snapshot.saves.length,5);
assert.equal(snapshot.seats.length,3);
assert.ok(!JSON.stringify(snapshot).includes(token));
assert.equal((await send(c,'session')).player.saves.length,0);
const newGame=structuredClone(data);
newGame.time++;
assert.equal((await send(b,'save',{slot:'free',revision:1,data:newGame})).revision,2);
assert.equal((await send(a,'save',{slot:'free',revision:1,data},409)).revision,2);
assert.equal((await send(a,'session')).player.saves.find(s=>s.slot==='free').data.time,newGame.time);
const manager=await send(a,null,{type:'state',code});
const ticket=await send(a,null,{type:'career_replace',code,memberId:manager.me.memberId,
    requestId:crypto.randomUUID(),round:manager.round,teamRevision:manager.me.actionRevision});
await send(c,null,{type:'career_accept',code,invite:ticket.career.handoff.ticket,memberName:'New manager'});
assert.equal((await send(b,null,{type:'state',code},403)).seatRevoked,true);
assert.ok(!(await send(b,'session')).player.seats.some(s=>s.code===code));
const attempt={name,recovery:first.recovery,password:crypto.randomUUID()};
const reset=await send({},'reset',attempt);
assert.notEqual(reset.recovery,first.recovery);
assert.equal((await send(a,'session')).player,null);
await send(b,null,{type:'state',code},401);
await send({},'reset',attempt,401);
await send({},'login',{name,password},401);
await send(b,'login',{name,password:attempt.password});
assert.equal((await send(b,'session')).player.seats.length,2);
const old={...b};
await send(b,'logout');
assert.equal((await send(old,'session')).player,null);
console.log('Accounts verified: two devices, guest conversion, isolated slots, conflicts, rooms, reset and logout');
