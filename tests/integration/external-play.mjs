import {strict as assert} from 'node:assert';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
const origin=process.env.GAME_TEST_ORIGIN||'http://127.0.0.1:5173';
assert.match(origin,/^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
let code;
async function call(type,token,data={},expect=200){
    const r=await fetch(origin+'/api/game',{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},
        body:JSON.stringify({type,code,marketVersion:1,requestId:crypto.randomUUID(),...data})});
    const result=await r.json();
    assert.equal(r.status,expect,type+' '+(result.error||''));return result;
}
const owner=await call('career_create',null,{name:'External test',memberName:'Owner',listed:true});code=owner.code;
const options={days:1,limit:45,reserve:90};
const ro=await call('link_create',owner.token,options);
assert.match(ro.issued,/^wmm_/);
await call('state',ro.issued,{},403);
await call('link_list',ro.issued,{},403);
await call('external_state',owner.token,{},400);
const read=key=>call('external_state',key);
const s=await read(ro.issued);
assert.deepEqual(s.allowed,[]);
assert(!/invite|token|secret|actor|ceiling|fundingLimit|governmentEstimate|messages|handoff|bank\.cash|hash/i.test(JSON.stringify(s)));
const lot=s.parcels[0];
const payload={operation:'land_buy',site:lot.site,teamRevision:s.teamRevision,round:s.round,time:s.time,requestId:crypto.randomUUID()};
await call('external_move',ro.issued,payload,400);
const limited=await call('link_create',owner.token,{...options,scopes:['property'],limit:1});
await call('external_move',limited.issued,payload,400);
const {issued,connections}=await call('link_create',owner.token,{...options,scopes:['property','operations']});
assert.equal((await read(issued)).company.cash,s.company.cash);
await call('external_move',issued,{...payload,operation:'bank_borrow',amount:10},400);
const moved=await Promise.all([1,2].map(()=>call('external_move',issued,payload)));
assert.equal(moved.filter(x=>x.duplicate).length,1);
const next=await read(issued);
assert.equal(next.company.cash,s.company.cash-lot.price);
assert.deepEqual(next.properties[0].plans.map(p=>p.plan),['homes','shops','office','depot','hq']);
assert.equal(next.recent[0].type,'land_buy');
assert.equal(next.teamRevision,s.teamRevision+1);
await call('external_move',issued,{...payload,requestId:crypto.randomUUID()},400);
const game=await call('state',owner.token);
assert(!JSON.stringify(game).includes(issued));assert.equal(game.me.teamActivity[0].external,true);
assert.equal(game.me.financials.balance.balanceDifference,0);
assert(!JSON.stringify(await call('link_list',owner.token)).includes(issued));
const modelKey=crypto.randomUUID();
let requests=0;
const mock=createServer(async(req,res)=>{
    let text='';for await(const chunk of req)text+=chunk;
    assert(!text.includes(issued)&&!text.includes(owner.token));assert.equal(req.headers.authorization,'Bearer '+modelKey);
    requests++;
    res.setHeader('content-type','application/json');res.end(JSON.stringify({choices:[{message:{content:JSON.stringify({operation:'mode',mode:'overtime'})}}]}));
});
mock.listen(0,'127.0.0.1');await once(mock,'listening');
try{
    async function client(args,stdin=''){
        const child=spawn(process.execPath,['public/external-player.mjs',...args],{env:{...process.env,WMM_URL:origin+'/api/game',WMM_KEY:issued,WMM_CITY:code,MODEL_NAME:'mock',MODEL_KEY:modelKey,MODEL_URL:'http://127.0.0.1:'+mock.address().port}});
        let out='',err='';child.stdout.on('data',buf=>out+=buf);child.stderr.on('data',buf=>err+=buf);
        child.stdin.end(stdin);
        assert.equal((await once(child,'exit'))[0],0,err);return out;
    }
    const frames=await client(['--mcp'],['initialize','tools/list','tools/call'].map((method,i)=>JSON.stringify({id:i+1,jsonrpc:'2.0',method,params:{name:'read_city'}})).join('\n')+'\n');
    const replies=frames.trim().split('\n').map(x=>JSON.parse(x).result);assert.equal(replies[1].tools.length,2);
    assert.equal(JSON.parse(replies[2].content[0].text).teamRevision,next.teamRevision);
    assert.match(await client(['--model']),/preview/);
    assert.equal((await read(issued)).company.mode,'normal');
    await new Promise(resolve=>setTimeout(resolve,2100));
    assert.match(await client(['--model','--live']),/applied mode/);
    assert.equal((await read(issued)).company.mode,'overtime');assert.equal(requests,2);
}finally{mock.close()}
await call('link_remove',owner.token,{id:connections.at(-1).id});
await call('external_state',issued,{},400);
await call('external_move',issued,payload,400);
const dir=await call('business_directory',owner.token);
const city=dir.cities.find(x=>x.code!==code&&!x.stopped).code;
const a=await call('state',owner.token);
const branch=await call('biz_branch',owner.token,{city,amount:20,teamRevision:a.me.actionRevision,round:a.round});
assert.equal(branch.me.financials.balance.balanceDifference,0);assert.equal(branch.me.cash,a.me.cash-20);
console.log('Passed: external read, scopes, caps, race/retry, ledger, MCP stdio, independent model preview/live, revocation, cross-city investment.');
