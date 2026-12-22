// An external client is a delegated seat, never a new company member.
// Raw API keys are returned once. Nothing from r.connections goes into view().
import {teamForKey,memberForKey,playerId} from './team-play.mjs';
import {permissions,addActivity} from './company-access.mjs';
import {view,action} from './game.mjs';
import {eligible} from './compliance.mjs';
import {getUpgrades} from './upgrades.mjs';
import {ringsFor,zonedPlan,lotAt} from './city-sites.mjs';
import {landPrice,PLANS,marketIndex} from './property-market.mjs';
import {developmentQuote} from './development.mjs';

export const scopes={
    tenders:['bid','withdraw'],
    operations:['upgrade','welfare','rest','mode','compliance','equipment_dispatch','equipment_buy'],
    property:['land_buy','estate_build','estate_lease','estate_vacate','estate_unlist','estate_post'],
    finance:['bank_borrow','bank_repay','estate_sell']
};
const allowed=(t,key,entry)=>permissions(t,key).filter(op=>entry.scopes.some(s=>scopes[s].includes(op)));
const fail=()=>{throw Error('External connection invalid, expired or revoked / 外部连接已失效')};
function owner(r,key){
    const t=teamForKey(r,key);
    if(!r.career||!t)fail();
    return t;
}
export function connections(r,key,now){
    const t=owner(r,key);
    return (r.connections||[]).filter(c=>c.company===t.id&&c.expires>now&&
        (c.actor===key||permissions(t,key).includes('team_assign')))
        .map(({id,actor,scopes,expires,limit,reserve,last,member})=>({id,own:actor===key,member,scopes,expires,limit,reserve,last}));
}
export function configure(r,key,b,hash,now){
    const t=owner(r,key),m=memberForKey(t,key);
    r.connections=(r.connections||[]).filter(c=>c.expires>now&&teamForKey(r,c.actor)?.id===c.company);
    if(b.type==='link_remove'){
        if(!connections(r,key,now).some(c=>c.id===b.id))fail();
        r.connections=r.connections.filter(c=>c.id!==b.id);
    }else{
        const set=Object.keys(scopes).filter(s=>Array.isArray(b.scopes)&&b.scopes.includes(s));
        if(!hash||t.bankrupt||![1,7,30].includes(b.days)||![b.limit,b.reserve].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000))
            throw Error('Invalid access settings / 请检查授权设置');
        if(r.connections.filter(c=>c.actor===key).length>=3)throw Error('Revoke a key first / 请先撤销一个连接');
        const entry={id:crypto.randomUUID(),company:t.id,player:playerId(t,m),actor:key,hash,member:m===t?t.memberName:m.name,
            scopes:set,expires:now+b.days*86400000,limit:b.limit,reserve:b.reserve};
        entry.actions=allowed(t,key,entry);
        r.connections.push(entry);
    }
    addActivity(r,t,key,{type:b.type});
}
export function context(r,hash,now){
    const c=r.connections?.find(c=>c.hash===hash&&c.expires>now);
    if(!c)fail();
    const t=owner(r,c.actor);
    if(t.id!==c.company||playerId(t,memberForKey(t,c.actor))!==c.player||t.bankrupt)fail();
    return {t,c,ops:allowed(t,c.actor,c).filter(op=>c.actions.includes(op))};
}
export function externalView(r,hash,now){
    const {t,c,ops}=context(r,hash,now);
    const v=view(r,c.actor);
    const occupied=new Set([...(r.urban?.reserved||[]),...[...r.projects,...(r.properties||[]),...(r.cityHistory||[])].filter(d=>!d.archivedSite).map(d=>d.site)]);
    const sites=zonedPlan(Math.max(r.expansion||0,ringsFor(occupied)),r.urban).filter(l=>l.use==='vacant'&&!occupied.has(l.site));
    const index=marketIndex(r);
    const upgrades=Object.entries(getUpgrades(r)).filter(([k,u])=>t.levels[k]<u.max)
        .map(([kind,u])=>({kind,price:u.price*(t.levels[kind]+1),duration:u.time}));
    // Deliberately exclude free-form chat, invites, members, browser credentials,
    // sealed bids, simulated future shocks and internal approval data.
    return {code:r.code,round:r.round,time:r.time,phase:r.phase,paused:!!r.career.stopped,teamRevision:t.actionRevision||0,
        units:'USD 10k, game ticks = real hours',allowed:ops,limit:c.limit,reserve:c.reserve,expires:c.expires,
        company:{id:t.id,cash:t.cash,debt:t.debt,profit:t.profit,levels:t.levels,training:t.training,fatigue:t.fatigue,
            mode:t.mode,crewUsed:v.me.crewUsed,crewSlots:1+t.levels.crew,forecast:v.business?.forecast},
        upgrades,bank:{quote:v.institutions?.bank.quote,loans:v.institutions?.bank.loans},
        projects:v.projects.filter(p=>p.state==='open'||(p.state==='building'&&p.myShare!=null))
          .map(({id,state,closes,site,catalogId,requirements,crewSlots,estimate,myBid,remaining,limit})=>{
              const raw=r.projects.find(p=>p.id===id);
              return {id,state,closes,site,catalogId,requirements,crewSlots,estimate,myBid,remaining,limit,
                  qualified:raw.developer!==t.id&&eligible(raw,t,r)};
          }),
        parcels:sites.map(l=>({site:l.site,price:landPrice(l,r.urban)})),
        properties:v.properties.filter(d=>d.company===t.id&&d.status!=='sold').map(d=>({
            site:d.site,status:d.status,revision:d.revision,book:d.book,plan:d.plan,rent:d.rent,sale:d.sale,
            occupied:d.occupied,remaining:d.remaining,locked:!!(d.offer||d.lien),
            plans:d.status==='parcel'?Object.keys(PLANS).map(plan=>({plan,...developmentQuote(lotAt(d.site),plan,t,r,index)})):undefined
        })),
        equipment:(r.institutions?.equipment||[]).filter(e=>e.owner===t.id||e.owner==='dealer').map(({id,owner,kind,model,price,project,revision,condition})=>({id,owned:owner===t.id,kind,model,price,project,revision,condition})),
        recent:(t.teamActivity||[]).filter(a=>a.external).slice(0,10).map(({time,type,operation,amount,site,project})=>({time,type,operation,amount,site,project}))};
}
export function externalMove(r,hash,b,now){
    const {c,t,ops}=context(r,hash,now);
    if(!/^[a-zA-Z0-9_-]{8,80}$/.test(String(b.requestId||''))||typeof b.requestId!=='string')throw Error('requestId required');
    const a={type:b.operation,round:b.round,teamRevision:b.teamRevision};
    for(const field of ['project','site','revision','amount','plan','kind','asset','mode','loan','enabled']){
        if(b[field]===undefined||field==='project'&&b.project===null)continue;
        if(!['boolean','string','number'].includes(typeof b[field])||String(b[field]).length>100)throw Error('Invalid argument');
        a[field]=b[field];
    }
    if(a.type==='equipment_dispatch'||a.type==='equipment_buy'){
        a.assetRevision=a.revision;
        if(b.project===null)a.project=null;
    }
    const previous=c.recent?.find(e=>e.id===b.requestId);
    if(previous){
        if(previous.payload!==JSON.stringify(a))throw Error('requestId reused');
        return {...previous.result,duplicate:true};
    }
    if(a.type==='bid'&&!Number.isSafeInteger(a.amount))throw Error('Bid amount required');
    if(!ops.includes(a.type))throw Error('Operation outside granted scope');
    if(a.round!==r.round||a.teamRevision!==(t.actionRevision||0)||b.time!==r.time)throw Error('Stale state. Read again.');
    if(c.last!=null&&now-c.last<2000)throw Error('Wait 2 seconds between actions');
    // Dispatch through normal validation and two-person approval. A failed
    // postcondition discards the entire uncommitted room in the API transaction.
    const cash=t.cash, debt=t.debt;
    if(a.type==='estate_sell'&&!Number.isFinite(a.amount))throw Error('Listing price required');
    if(a.type==='equipment_buy'&&r.institutions.equipment.find(e=>e.id===a.asset)?.owner!=='dealer')throw Error('Dealer only');
    action(r,c.actor,a,now);
    const activity=t.teamActivity[0], cost=Math.max(0,cash-t.cash,t.debt-debt,a.amount==null?0:Number(a.amount),activity.amount||0);
    if(!Number.isFinite(cost)||cost>c.limit||t.cash<Math.min(cash,c.reserve))throw Error('Connection limit or cash reserve exceeded');
    if(a.type==='bid'){
        const e=view(r,c.actor).projects.find(p=>p.id===a.project)?.estimate;
        if(!e||cash-e.base<c.reserve)throw Error('Bid cost exceeds available reserve');
    }
    if(activity.type==='approval_request'){
        const req=t.approvals.find(q=>q.id===activity.requestId);
        req.external=c.id;req.reserve=c.reserve;req.limit=c.limit;
    }
    activity.external=true;c.last=now;
    const result={status:activity.type==='approval_request'?'pending_approval':'applied',operation:a.type,teamRevision:t.actionRevision};
    c.recent=[{id:b.requestId,payload:JSON.stringify(a),result},...(c.recent||[])].slice(0,32);
    return result;
}
export function checkExternal(r,request,t,now){
    if(!request.external)return;
    const c=r.connections?.find(c=>c.id===request.external&&c.actor===request.actor&&c.expires>now);
    if(!c||!allowed(t,c.actor,c).includes(request.action.type))fail();
    const copy=structuredClone(r);
    action(copy,c.actor,{...request.action,round:r.round,teamRevision:t.actionRevision},now,'approved');
    const after=teamForKey(copy,c.actor);
    if(t.cash-after.cash>c.limit||after.cash<Math.min(t.cash,c.reserve))throw Error('External cash limit exceeded');
}
