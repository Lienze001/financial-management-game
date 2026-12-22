import { residentDecision } from './resident.mjs';
import { carriesTender, carryTender } from './retender.mjs';
import { CITY_COMPANIES, humanFirms, publicCity } from './city-lobby.mjs';
import { advanceCalendar, setClock } from './calendar.mjs';
import { manageSeat, acceptSeat, resetLinks, concurrentAction } from './career-team.mjs';
import { startSolo } from './solo.mjs';
import { action, joinCompany, release, tick, log, view } from './game.mjs';
import { teamForKey, normalizeCompanyName, companyNameKey } from './team-play.mjs';
import { assertPermission, addActivity } from './company-access.mjs';
import { financialReport, openFinancialBooks, sampleFinancials } from './financial-reporting.mjs';
import { initReview } from './debrief.mjs';
import { shuffledPool } from './catalog.mjs';
import { money, supply } from './institutions.mjs';

function nickname(name){
    const n=normalizeCompanyName(name);
    if(!n||n.length>16)throw Error('请输入 1–16 字的名称 / Enter a name of 1–16 characters');
    return n;
}
function foundingTeam(t,key,member){
    t.key=key;t.memberName=nickname(member);
    t.teamActivity=[];t.actionRevision=0;
    delete t.lastTeamAction;
    return t;
}
export function createCareer(code,key,name,member,now=Date.now(),listed=false){
    const r=startSolo('free',{name:nickname(name)});
    delete r.solo;
    r.code=code;r.host=crypto.randomUUID();r.last=now;
    const t=foundingTeam(r.teams[0],key,member);
    r.career={manager:t.id,listed:listed===true,stopped:listed!==true,calendarAt:now};
    r.invites={[t.id]:crypto.randomUUID()};
    r.teams[1].key=crypto.randomUUID();
    if(companyNameKey(t.name)===companyNameKey(r.teams[1].name))r.teams[1].name='Union Co.';
    log(r,t.name+' · 第 1 年 / Year 1');
    return r;
}
// Public worlds have no human host. Only the existing bot from the
// prepared simulation enters, with a separate identity and no invite.
function residentTemplate(city,generation=1){
    const resident={id:'resident-'+city.code+'-'+generation,skill:city.skill,
        name:city.company+(generation>1?' '+generation:'')};
    const r=startSolo('free',{resident});
    delete r.solo;
    r.teams=r.teams.filter(t=>t.bot);
    r.teams[0].key=crypto.randomUUID();
    return r;
}
export function createPublicCity(code,now=Date.now()){
    const city=publicCity(code);
    if(!city)throw Error('Unknown public city');
    const r=residentTemplate(city);
    r.code=code;r.host=crypto.randomUUID();r.last=now;r.invites={};
    r.career={world:code,manager:null,generation:1,listed:true,stopped:false,calendarAt:now};
    const t=r.teams[0];
    // Publish the opening contract from an actual purchased plot and funded
    // escrow. Players may join and bid without waiting for the first tick.
    for(let i=0;i<2;i++){
        const decision=residentDecision(view(r,t.key));
        if(!decision)break;
        action(r,t.key,{...decision,round:r.round},now,'bot');
    }
    log(r,city.name.join(' / ')+' · '+t.name+' · 第 1 年 / Year 1');
    return r;
}
function maintainResident(r){
    if(r.teams.some(t=>t.bot&&!t.bankrupt))return;
    // A failed company keeps its liabilities and history. A successor is
    // separately capitalized and cannot acquire any of the former assets.
    const city=publicCity(r.career.world);
    let generation=r.career.generation+1;
    while(r.teams.some(x=>companyNameKey(x.name)===companyNameKey(city.company+' '+generation)))generation++;
    r.career.generation=generation;
    const t=residentTemplate(city,generation).teams[0];
    delete t.review;delete t.financeHistory;delete t.financeOpening;delete t.peaks;
    r.teams.push(t);
    openFinancialBooks(r,t);initReview(r,t);sampleFinancials(r,t,true);
    log(r,t.name+' · 新机器人公司入驻 / New computer company');
}
// City codes allow a rival company. A separate, revocable invitation is
// required to join an existing business. Never authenticate by company name.
export function joinCareer(r,key,b,now=Date.now()){
    if(!r.career)throw Error('请检查游戏模式 / Check the game mode');
    if(b.type==='career_accept')return acceptSeat(r,key,b,nickname(b.memberName),now);
    if(r.phase==='finished'&&b.type!=='career_team')throw Error('请在经营期内加入 / Join during the operating year');
    const member=nickname(b.memberName);
    if(b.type==='career_team'){
        const t=r.teams.find(t=>!t.bot&&!!b.invite&&r.invites[t.id]===b.invite);
        if(!t||t.bankrupt)throw Error('公司邀请已失效 / Invalid company invitation');
        if([t.memberName,...(t.collaborators||[]).map(m=>m.name)].some(n=>companyNameKey(n)===companyNameKey(member)))
            throw Error('同公司已有该昵称 / Nickname already in use');
        const joined=joinCompany(r,crypto.randomUUID(),key,t.name,member);
        if(r.handoffs)delete r.handoffs[t.id];
        Object.assign(joined.collaborators.at(-1),{guideStep:10,memberReady:true});
        return;
    }
    if(b.type!=='career_rival')throw Error('请使用长期模式入口 / Use the career entrance');
    if(b.fromLobby && r.career.listed!==true)throw Error('城市已退出大厅，请向朋友索取同城链接 / City no longer listed');
    if(humanFirms(r.teams).length>=CITY_COMPANIES)throw Error('本城公司已满 / City full');
    const name=nickname(b.name);
    if(r.teams.some(t=>companyNameKey(t.name)===companyNameKey(name)))throw Error('公司名已使用 / Name already in use');
    const t=foundingTeam(startSolo('free',{name}).teams[0],key,member);
    t.id=crypto.randomUUID();t.wageIndex=r.economy?.prices||1;
    // The founding template is from a different city at hour zero. Start
    // this firm's books here, without inheriting the template's rankings.
    delete t.review;delete t.financeHistory;delete t.financeOpening;delete t.peaks;
    r.teams.push(t);r.invites[t.id]=crypto.randomUUID();
    openFinancialBooks(r,t);initReview(r,t);sampleFinancials(r,t,true);
    log(r,name+' · 新公司入驻 / Joined the city');
}

export function tickCareer(r,now=Date.now(),limit=Infinity){
    const c=r.career;
    if(!c)return tick(r,now);
    if(r.institutions&&r.institutions.supplyVersion!==2)supply(r);
    advanceCalendar(r, now, hours => tick(r, r.last + hours * 1000), () => nextYear(r,now), limit);
    if(c.world){
        maintainResident(r);
    }else if(r.teams.find(t=>t.id===c.manager)?.bankrupt){
        const next=r.teams.find(t=>!t.bot&&!t.bankrupt);
        if(next)c.manager=next.id;
    }
}
function nextYear(r,now){
    const shift=(row,...fields)=>{for(const k of fields)if(typeof row[k]==='number')row[k]-=r.time;};
    const history=new Map((r.cityHistory||[]).map(d=>[d.site,d]));
    const keep=[];
    for(const p of r.projects){
        if(carriesTender(p)){
            keep.push(carryTender(p,r.time));
        }else if(p.state==='building'||(p.state==='done'&&p.receipts?.some(x=>!x.received))){
            if(p.state==='done'){p.priorCompletion=true;p.completedYear??=r.round;}
            shift(p,'closes','started','finished','holdUntil','openedAt');
            for(const x of p.receipts||[])shift(x,'due','receivedAt');
            for(const x of p.costPayments||[])shift(x,'orderedAt','paidAt');
            keep.push(p);
        }else if(p.state==='done'&&!p.developer&&!p.archivedSite){
            history.set(p.site,{site:p.site,name:p.name,catalogId:p.catalogId,sector:p.sector,state:'done',
                company:p.owner,year:p.completedYear??r.round,contractor:r.teams.find(t=>t.id===p.owner)?.name});
        }
    }
    for(const d of r.properties){
        shift(d,'nextRent','nextMaintenance','nextVisit','listedAt');
        if(d.lastTender)shift(d.lastTender,'closedAt');
    }
    for(const e of r.institutions.equipment)shift(e,'listedAt','acquiredAt');
    const bank=r.institutions.bank;
    bank.loans=bank.loans.filter(l=>l.principal||l.interest);
    for(const l of bank.loans)shift(l,'issued','due');
    r.institutions.surety.bonds=r.institutions.surety.bonds.filter(b=>b.status==='active');
    for(const b of r.institutions.surety.bonds)shift(b,'issued');
    r.institutions.lastSupply=-1;
    for(const t of r.teams){
        if(t.bankrupt)continue;
        shift(t,'restUntil','staffGapUntil');
        for(const u of t.training)shift(u,'end');
        t.plan=[];t.approvals=[];
        t.bidBudgets=Object.fromEntries(Object.entries(t.bidBudgets||{}).filter(([id])=>keep.some(p=>p.state==='open'&&p.id===id)));
        t.projectBudgets=Object.fromEntries(Object.entries(t.projectBudgets||{}).filter(([id])=>keep.some(p=>p.id===id)));
        for(const k of ['scoreSettlement','review','financeHistory','operatingBudget','peaks','cashSoundCounts'])delete t[k];
        for(const k of ['profit','revenue','rentalIncome','propertyMaintenance','propertyCost','fatigueSum','samples','liquiditySum','liquiditySamples','shortageSeconds','managementPaid','interestEarned','equipmentMaintenance','bankInterest','depreciation','disposalGain','suretyPremiums'])t[k]=0;
        t.initialCash=t.cash;
    }
    Object.assign(r,{projects:keep,cityHistory:[...history.values()],time:0,last:now,round:r.round+1,phase:'running',pool:shuffledPool(300),news:[],nextNews:40,nextWave:90,waveDue:[],logs:[]});
    r.career.stopped=true;
    for(const t of r.teams)if(!t.bankrupt){
        const f=financialReport(r,t).balance;
        t.financeOpening={capital:money(f.totalAssets-f.totalLiabilities),time:0};
        initReview(r,t);sampleFinancials(r,t,true);
    }
    supply(r);release(r,2);
}
export function playCareer(r,key,a,now=Date.now()){
    if(!r.career)return action(r,key,a,now);
    const t=teamForKey(r,key);
    if(t)a=concurrentAction(t,a);
    if(!a.type.startsWith('career_'))return action(r,key,a,now);
    if(!t||t.bankrupt||a.round!==r.round||a.teamRevision!==t.actionRevision)throw Error('队友已更新公司 / Refresh company');
    assertPermission(t,key,a.type);
    if(['career_replace','career_revoke','career_remove'].includes(a.type))return manageSeat(r,t,key,a,now);
    if(a.type==='career_invite'){
        resetLinks(r,t);
    }else{
        if(r.career.world||t.id!==r.career.manager)throw Error('仅主办公司总经理可调整城市设置 / Host general manager only');
        if(a.type==='career_visibility'&&r.phase==='running'&&typeof a.listed==='boolean'){
            r.career.listed=a.listed;
        }else if(a.type==='career_clock'&&r.phase==='running'&&typeof a.stopped==='boolean'){
            setClock(r.career,a.stopped,now);
        }else if(a.type==='career_year'&&r.phase==='finished')nextYear(r,now);
        else throw Error('当前阶段无法操作 / Invalid phase');
    }
    t.actionRevision++;addActivity(r,t,key,{type:a.type},a.type==='career_clock'?{stopped:a.stopped}:a.type==='career_visibility'?{listed:a.listed}:{});
}
