import { teamMembers, playerId, companyNameKey } from './team-play.mjs';
import { assignments, addActivity, COMPANY_ROLES } from './company-access.mjs';

// Recheck compatible intent against the latest room inside the same D1 CAS.
// The action log has one sequential entry per company revision. Never bridge
// membership or policy changes, missing history, same-object edits or approvals.
function resource(a){
    const type=a.type;
    if(['mode','information_support','plan_reserve','finance_budget','career_clock'].includes(type))return type;
    if(['bank_borrow','bank_repay'].includes(type))return 'bank';
    if(['bid','withdraw'].includes(type))return 'bid:'+a.project;
    if(['estate_area','estate_renovate','estate_demolish','estate_surrender','land_buy','estate_post','estate_build','estate_lease','estate_sell','estate_unlist','estate_vacate'].includes(type))return 'parcel:'+a.site;
    if(['equipment_dispatch','equipment_buy','equipment_sell','equipment_list','equipment_unlist'].includes(type))return 'asset:'+a.asset;
    return null;
}
export function concurrentAction(t,a){
    const delta=t.actionRevision-a.teamRevision;
    if(!Number.isInteger(a.teamRevision)||a.teamRevision<0||delta<1||delta>12)return a;
    const target=resource(a);
    if(!target)return a;
    for(let i=0;i<delta;i++){
        const item=t.teamActivity?.[i];
        if(!item||item.round!==a.round||item.companyRevision!==t.actionRevision-i)return a;
        const other=resource(item);
        if(!other||item.approved||other===target)return a;
        // Crew commitments and quotes are coupled to the current work mode.
        if((target==='mode'&&['bid','estate_build'].includes(item.type))||
           (other==='mode'&&['bid','estate_build'].includes(a.type)))return a;
    }
    return {...a,teamRevision:t.actionRevision};
}

export function resetLinks(r,t){
    if(r.handoffs)delete r.handoffs[t.id];
    r.invites[t.id]=crypto.randomUUID();
}
function closeSeat(r,t,id){
    // Keep unrelated requests by active members. The departing player's
    // approval requests must never be executable by a successor.
    if(r.connections)r.connections=r.connections.filter(c=>c.company!==t.id||c.player!==id);
    t.approvals=(t.approvals||[]).filter(p=>p.memberId!==id);
    t.actionRevision++;
    resetLinks(r,t);
}
function installPrimary(t,m){
    t.primaryId=m.id;
    t.key=m.key;
    t.memberName=m.name;
    t.guideStep=10;
    t.memberReady=true;
}
export function manageSeat(r,t,key,a,now){
    const target=teamMembers(t).find(m=>m.id===a.memberId);
    if(!target)throw Error('成员已变动 / Member unavailable');
    const map={...assignments(t)};
    const roles=COMPANY_ROLES.filter(role=>map[role]===target.id);
    const record={target:target.id,targetName:target.name,seatRoles:roles};
    if(a.type==='career_replace'){
        r.handoffs??={};
        r.handoffs[t.id]={memberId:target.id,ticket:crypto.randomUUID(),expires:now+30*60000};
        t.actionRevision++;
    }else if(a.type==='career_revoke'){
        if(r.handoffs?.[t.id]?.memberId!==target.id)throw Error('交接已结束 / Handover closed');
        delete r.handoffs[t.id];
        t.actionRevision++;
    }else if(a.type==='career_remove'){
        if(target.id===map.general)throw Error('请先交接总经理岗位 / Transfer the general manager position first');
        const index=t.collaborators.findIndex(m=>m.id===target.id);
        if(target.id===playerId(t,t)){
            // The founder can be removed after delegating general management.
            const substitute=t.collaborators.findIndex(m=>m.id===map.general);
            if(substitute===-1)throw Error('请先交接总经理岗位 / Transfer general management first');
            installPrimary(t,t.collaborators.splice(substitute,1)[0]);
        }else{
            if(index<0)throw Error('成员已变动 / Member unavailable');
            t.collaborators.splice(index,1);
        }
        const rest=teamMembers(t);
        const count=id=>Object.values(map).filter(v=>v===id).length;
        for(const role of roles){
            const available=rest.filter(m=>role!=='finance'||rest.length===1||m.id!==map.general);
            map[role]=available.sort((a,b)=>count(a.id)-count(b.id))[0].id;
        }
        t.roleAssignments=map;
        closeSeat(r,t,target.id);
        // A departing teammate must not leave an approval behind that no
        // remaining member can review.
        if(rest.length===1)t.approvals=[];
    }else throw Error('无效操作 / Invalid action');
    addActivity(r,t,key,{type:a.type},record);
}

export function acceptSeat(r,key,b,name,now){
    const t=r.teams.find(t=>!t.bot&&!!b.invite&&r.handoffs?.[t.id]?.ticket===b.invite);
    const ticket=t&&r.handoffs[t.id];
    if(!ticket||ticket.expires<=now||t.bankrupt)throw Error('交接链接已失效，请联系总经理 / Handover unavailable');
    const members=teamMembers(t),old=members.find(m=>m.id===ticket.memberId);
    if(!old)throw Error('成员已变动 / Member unavailable');
    if(members.some(m=>companyNameKey(m.name)===companyNameKey(name)))throw Error('请使用不同的昵称 / Choose a distinct nickname');
    const map={...assignments(t)};
    const replacement={id:crypto.randomUUID(),name,key,guideStep:10,memberReady:true};
    if(old.id===playerId(t,t))installPrimary(t,replacement);
    else t.collaborators[t.collaborators.findIndex(m=>m.id===old.id)]=replacement;
    for(const role of COMPANY_ROLES)if(map[role]===old.id)map[role]=replacement.id;
    t.roleAssignments=map;
    closeSeat(r,t,old.id);
    addActivity(r,t,key,{type:'career_accept'},{target:old.id,targetName:old.name});
}
