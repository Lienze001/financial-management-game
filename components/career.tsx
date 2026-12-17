'use client';
import {useState} from 'react';
import {Users, Building2, Copy, Plus, RotateCw} from 'lucide-react';
import {ROLE_NAMES} from '../lib/company-access.mjs';

export function CareerEntry({zh,join,busy,invite,saves}:any){
    const c=(z:string,e:string)=>zh?z:e;
    const [mode,setMode]=useState(invite?.handover?'accept':invite?.invite?'team':invite?.code?'rival':'create');
    const [city,setCity]=useState(invite?.code||'');
    const [ticket,setTicket]=useState(invite?.handover||invite?.invite||'');
    const [name,setName]=useState(''),[member,setMember]=useState('');
    const existing=saves.find((s:any)=>s.code===city.trim().toUpperCase());
    if(mode==='accept')return <section className="panel career-network">
        <div className="network-heading"><Users size={22}/><h2>{c('接手公司岗位','Take over a seat')}</h2><span>{c('城市码','City')} · {city}</span></div>
        <p>{c('确认后原成员将失去访问权限。你将接手对方的全部岗位和现有经营进度。请使用与现有成员不同的昵称。','Confirming revokes the previous player’s access and transfers all their roles. Choose a unique nickname.')}</p>
        {existing?<p>{c('你已在这座城市任职，请从原浏览器返回公司。','You already have a seat here. Resume your company instead.')}</p>:
        <form className="network-form" onSubmit={e=>{e.preventDefault();if(!busy)join('career_accept',{code:city,memberName:member.trim(),invite:ticket});}}>
            <label>{c('你的昵称','Your nickname')}<input required value={member} onChange={e=>setMember(e.target.value)} maxLength={16}/></label>
            <button className="primary" disabled={busy||!member.trim()}>{c('确认接手','Accept handover')}</button>
        </form>}
        <button onClick={()=>{setMode('create');setTicket('');setCity('');history.replaceState(null,'','/');}}>{c('返回长期经营','Back to careers')}</button>
    </section>;
    const team=mode==='team',create=mode==='create';
    return <section className="panel career-network">
        <div className="network-heading"><Users size={22}/><h2>{c('多人长期经营','Shared career')}</h2><span>{c('每家公司 1–4 人','1–4 per company')}</span></div>
        {saves.map((s:any)=><a key={s.code} className="network-resume" href={'/?career='+s.code}>
            <Building2 size={18}/><b>{s.name}</b> · {s.code}<span>{c('继续经营','Resume')}</span>
        </a>)}
        <p>{c('和朋友分工经营同一家公司，或在同一座城市分别开公司、互相发包。现实 30 天过一年，离线继续。项目从全库随机抽取，开局就可能遇到大型工程。联网进度独立保存，不会覆盖本机单人存档。','Run a company together or start separate firms in the same city and tender to each other. A year lasts 30 real days, including time offline. Any project can appear from day one. Online and solo careers are saved separately.')}</p>
        <div className="career-options">
            {(['create','team','rival'] as const).map((k,i)=><button type="button" key={k} aria-pressed={mode===k} onClick={()=>setMode(k)}>
                {[c('创建城市','Create city'),c('加入同一公司','Join company'),c('同城另开公司','Start rival firm')][i]}</button>)}
        </div>
        <form className="network-form" onSubmit={e=>{e.preventDefault();if(!busy)join('career_'+mode,{code:city.trim().toUpperCase(),name:name.trim(),memberName:member.trim(),invite:ticket.trim()});}}>
            {!create&&<label>{c('城市码','City code')}<input required value={city} onChange={e=>setCity(e.target.value.toUpperCase())} maxLength={8} minLength={8} placeholder={c('8 位城市码','8 characters')}/></label>}
            {team?<label>{c('公司邀请码','Company invite')}<input required value={ticket} onChange={e=>setTicket(e.target.value)} maxLength={64} placeholder={c('由总经理发给你','From the general manager')}/></label>:
                <label>{c('新公司名称','New company')}<input required value={name} onChange={e=>setName(e.target.value)} maxLength={16} placeholder={c('公司名称','Company name')}/></label>}
            <label>{c('你的昵称','Your nickname')}<input required value={member} onChange={e=>setMember(e.target.value)} maxLength={16} placeholder={c('供同事辨识','Visible to teammates')}/></label>
            <button className="primary" disabled={busy||!member.trim()||(!team&&!name.trim())||(!create&&!!existing)}>{create?<Plus size={17}/>:<Building2 size={17}/>}{create?c('创办联机公司','Found online company'):team?c('加入公司','Join company'):c('入驻城市','Join city')}</button>
        </form>
        <p className="small">{!create&&existing?c('此浏览器已有该城市的身份，请从上方继续经营。','This browser already has a seat. Resume above.'):create?c('初始现金 160 万美元。进入后在「公司管理」中邀请成员、分配岗位。使用原浏览器回来继续经营。','Start with $1.6M. Invite teammates in Management. Resume in the same browser.'):team?c('共用公司资金和物业，加入后自动分配岗位。','Share funds and property. Roles are assigned on joining.'):c('用独立资金和施工队承接其他公司的项目。','Bid for other firms’ projects using separate funds and crews.')}</p>
    </section>;
}

function SeatManagement({state,language,busy,act}:any){
    const {me,career,code}=state;
    const c=(zh:string,en:string)=>language==='zh'?zh:en;
    const [confirm,setConfirm]=useState<{id:string,kind:string}|null>(null);
    const [copied,setCopied]=useState(''),[fallback,setFallback]=useState('');
    if(!career.invite||me.bankrupt)return null;
    const handoff=career.handoff;
    const names=(m:any)=>m.roles.map((r:string)=>(ROLE_NAMES as any)[r][language==='zh'?0:1]).join(' / ');
    const target=me.members.find((m:any)=>m.id===handoff?.memberId);
    const link=handoff?location.origin+'/?career='+code+'#handover='+handoff.ticket:'';
    async function copy(){
        try{await navigator.clipboard.writeText(link);setCopied(link);}
        catch{setFallback(link);}
    }
    const choose=(id:string,kind:string)=>setConfirm({id,kind});
    const submit=async(id:string,kind:string)=>{
        if(await act('career_'+kind,{memberId:id}))setConfirm(null);
    };
    return <section className="seat-manager">
        <h3>{c('成员交接','Change players')} · {me.members.length}/4</h3>
        <p>{c('满员也能换人。新人接手后继承原岗位，旧成员立即失去访问权限。资产、合同和历史记录保留。','Even with four seats, a successor can take over the same roles. The previous player loses access. Assets, contracts and history stay with the company.')}</p>
        {me.members.map((m:any)=>{
            const self=m.id===me.memberId;
            const asking=confirm?.id===m.id;
            const remove=confirm?.kind==='remove';
            return <div className="seat-row" key={m.id}>
                <div className="seat-summary">
                    <div><b>{m.name}{self?c('（我）',' (you)'):''}</b><small>{names(m)}</small></div>
                    <div className="seat-buttons">
                        <button disabled={busy} onClick={()=>choose(m.id,'replace')}>{target?.id===m.id?c('重新生成','Reissue'):self?c('交接我的岗位','Transfer my seat'):c('换人','Replace')}</button>
                        {!self&&<button className="danger" disabled={busy} onClick={()=>choose(m.id,'remove')}>{c('移出','Remove')}</button>}
                    </div>
                </div>
                {asking&&<div className="seat-confirm">
                    <strong>{remove?c('立即移出','Remove now')+' · '+m.name:c('为此岗位生成一次性交接链接','Create a one-use handover link')}</strong>
                    <p>{remove?c('该成员会立即退出，其他人暂时兼岗。旧邀请、交接链接和该成员的待审批申请失效。','Access ends immediately. Teammates cover these roles. Existing links and the departing member’s requests are cancelled.'):
                    c('30 分钟内，持链接者可以接手此人的全部岗位。每家公司同时只保留一条交接链接。','Anyone with the link can claim all these roles for 30 minutes. Only one handover link can be open per company.')}</p>
                    {!remove&&self&&<p className="danger">{c('你将交出总经理权限，并在新人接手后退出公司。','Once claimed, you lose general manager access and leave the company.')}</p>}
                    <div className="seat-buttons"><button disabled={busy} className={remove?'danger':'primary'} onClick={()=>submit(m.id,confirm!.kind)}>{remove?c('确认移出','Confirm removal'):c('生成交接链接','Create handover')}</button>
                    <button onClick={()=>setConfirm(null)}>{c('取消','Cancel')}</button></div>
                </div>}
                {target?.id===m.id&&!asking&&<div className="seat-confirm">
                    <strong>{c('等待接手','Awaiting successor')} · {new Date(handoff.expires).toLocaleTimeString()} {c('前有效','expiry')}</strong>
                    <p>{c('只发给指定接任者。接手前原成员仍可操作。交接成功后，旧邀请和离任者的待审批申请失效。','Share only with your chosen successor. The current player stays until acceptance. This cancels prior invitations and the departing player’s requests.')}</p>
                    <div className="seat-buttons"><button className="primary" onClick={copy}>{copied===link?c('已复制','Copied'):c('复制交接链接','Copy handover link')}</button>
                    <button disabled={busy} onClick={()=>submit(m.id,'revoke')}>{c('撤销交接','Cancel handover')}</button></div>
                    {fallback===link&&<input aria-label={c('交接链接','Handover link')} readOnly value={link} onFocus={e=>e.target.select()}/>}
                </div>}
            </div>;
        })}
    </section>;
}

export function CareerManagement({state,language,busy,act}:any){
    const c=(z:string,e:string)=>language==='zh'?z:e;
    const [copied,setCopied]=useState(''),[fallback,setFallback]=useState('');
    const {career,me,code}=state;
    if(!career)return null;
    const organizer=state.teams.find((t:any)=>t.id===career.manager);
    async function copy(team:boolean){
        const url=location.origin+'/?career='+code+(team?'#team='+career.invite:'');
        setFallback('');setCopied('');
        try{await navigator.clipboard.writeText(url);setCopied(team?career.invite:'rival');}catch{setFallback(url);}
    }
    return <section className="panel career-network">
        <div className="network-heading"><Building2 size={22}/><h2>{me.name}</h2><span>{c('第 '+state.round+' 年','Year '+state.round)}</span></div>
        <p>{me.memberName} · {me.memberRoles.map((r:string)=>(ROLE_NAMES as any)[r][language==='zh'?0:1]).join(' / ')} · {c('城市码','City')} <b>{code}</b></p>
        <SeatManagement {...{state,language,busy,act}}/>
        <div className="network-invites">
            <div><Users size={20}/><h3>{c('同一公司','Same company')} · {me.members.length}/4</h3>
                <p>{c('持链接者可加入公司并获得岗位。只发给信任的成员。','Anyone with this invitation can take a role. Share only with trusted teammates.')}</p>
                {career.invite?<><button className="primary" disabled={me.members.length>=4} onClick={()=>copy(true)}><Copy size={15}/>{copied===career.invite?c('已复制','Copied'):c('复制成员邀请链接','Copy team invitation')}</button>
                    <details><summary>{c('查看或更新邀请码','View or renew invitation')}</summary><p>{career.invite}</p>
                        <button disabled={busy} onClick={()=>{setCopied('');setFallback('');act('career_invite');}}><RotateCw size={14}/>{c('撤销旧邀请与交接链接','Revoke invitation and handover')}</button>
                    </details></>:<p>{c('仅总经理可以邀请新成员。','Only the general manager can invite members.')}</p>}
            </div>
            <div><Building2 size={20}/><h3>{c('同城独立公司','Independent firm')}</h3>
                <p>{c('让朋友另开公司，使用自己的账户和施工队，参与这座城市的招标。','Invite a friend to run a separate company and compete for contracts here.')}</p>
                <button onClick={()=>copy(false)}><Copy size={15}/>{copied==='rival'?c('已复制','Copied'):c('复制同城链接','Copy city link')}</button>
            </div>
        </div>
        {fallback&&(!fallback.includes('#team=')||fallback.endsWith('#team='+career.invite))&&<input aria-label={c('邀请链接','Invitation link')} readOnly value={fallback} onFocus={e=>e.target.select()}/>}
        <p>{c('主办公司','Host')} · {organizer?.name}　{c('主办公司的总经理可开始或暂停计时。每年 30 天，离线照常推进，到期自动跨年。','The host general manager starts or pauses the clock. Each year lasts 30 real days and rolls over automatically, even offline.')}</p>
    </section>;
}

export function CareerClose({state,language,act,busy}:any){
    const c=(z:string,e:string)=>language==='zh'?z:e;
    const {me,career}=state;
    return <section className="panel career-network">
        <div className="network-heading"><Building2 size={20}/><h2>{me.name} · {c('第 '+state.round+' 年结算','Year '+state.round+' results')}</h2></div>
        <p>{c('现金、土地、物业、租约、在建工程、成员和职位延续到下一年。','Keep cash, land, buildings, leases, construction, teammates and roles next year.')}</p>
        {me.bankrupt?<p>{c('公司已停业','Company closed')}</p>:me.id===career.manager&&me.permissions.includes('career_year')?
            <button className="primary" disabled={busy} onClick={()=>act('career_year')}>{c('进入下一年','Start next year')}</button>:
            <p>{c('等待主办公司总经理开启下一年。','Waiting for the host general manager to start next year.')}</p>}
    </section>;
}
