'use client';
import { cityName } from '../lib/city-lobby.mjs';
import RetenderStatus from './retender-status';
import { isCareer, timeLeft, timeUnit } from '../lib/calendar.mjs';
import { useEffect, useRef, useState } from 'react';
import Institutions from './institutions';
import SpecialtySavings from './specialty-savings';
import { SiteEquipment } from './fleet';
import { CityNetwork } from './city-network';
import { Globe2, Truck, Activity, Building2, Check, ChevronRight, Clock3, Gavel, HardHat, Landmark, MapPin, Newspaper, Pause, Play, Settings2, Target, Trophy, Users, X, ScanLine, ListFilter, Sprout, Layers3 } from 'lucide-react';
import Business,{useReturn,colors} from './business';
import { DevelopmentPanel, Portfolio } from './development';
import { mapProjects, Viewport } from './city-map';
import { zonedPlan, completion, districtName, ringsFor, siteLabel, stageOf, workKind } from '../lib/city-sites.mjs';
import { members, participates } from '../lib/ownership.mjs';
import { translate } from '../lib/i18n.mjs';
import { ActionControl } from './company-access';
import BidFunding from './bid-funding';
import ProjectGuarantee from './project-guarantee';
import ProjectContext from './project-context';
import ProjectCompliance from './project-compliance';
import ProjectPayments from './project-payments';
import JointBid from './joint-bid';

const clock=(t:number)=>Math.floor(Math.max(0,t)/60)+':'+String(Math.max(0,Math.floor(t))%60).padStart(2,'0');
const num=(n:number, digits=1)=>Number(n||0).toLocaleString('en-US',{maximumFractionDigits:digits});
const wording=(language:string)=>(zh:string,en:string)=>translate(language==='zh'?zh:en,language);
const statuses:Record<string,[string,string]>={
    parcel:['待开发','Owned land'],all:['全部','All'],open:['竞标中','Open'],building:['施工中','Building'],done:['已完工','Completed'],
    terminated:['已终止','Terminated'],unsold:['未授标','Unawarded'],own:['我的项目','My projects'],land:['空地','Vacant']
};
const kinds:Record<string,[string,string]>={
    new:['新建','New build'],renew:['改造','Retrofit'],expand:['扩建','Expansion'],road:['道路工程','Roadworks'],bridge:['桥梁工程','Bridge works']
};
function SitePanel({mark,state,language,act,busy,bids,setBids,setTab,goOpen}:any) {
    const c=wording(language),tr=(s:string)=>translate(s,language);
    const {project:p,site}=mark,me=state.me;
    const {id,estimate:est}=p, open=p.state==='open', building=p.state==='building';
    const amount=bids[id]??p.myBid??'', unit=c('万',' × $10k');
    const change=(value:string)=>setBids((old:any)=>({...old,[id]:value}));
    const used=me?.crewUsed??state.projects.filter((q:any)=>q.state==='building'&&participates(q,me?.id)).length;
    const locked=busy||me?.bankrupt||state.phase!=='running';
    const reason=!me?c('主持人只可查看公开信息','Host view · Public data only'):
        me.bankrupt?c('公司已停业','Company closed'):state.phase==='paused'?c('主持人已暂停比赛','Paused by host'):
        !me.permissions?.includes('bid')?c('请由项目经理报价','Project manager access required'):
        p.creditBlocked?c('当前信用评级无法承接此公共项目','Credit rating below tender requirement'):
        p.eligible===false?c('未达到独立投标条件，请查看招标要求','Check tender requirements for eligibility'):
        me.restUntil>state.time?c('全员休息中','Crew resting'):
        used+(p.crewSlots||1)>1+me.levels.crew?c('可用施工队不足','No available crew'):'';
    const contractor=p.contractor||(p.owner?members(p).map((m:any)=>state.teams.find((t:any)=>t.id===m.id)?.name).filter(Boolean).join(' + '):'');
    const shared={state,language,busy,act,p};
    const next=<button className="desk-next" onClick={goOpen}>{c('查看在招项目','Browse open tenders')}<ChevronRight size={16}/></button>;
    if(p.state==='land'||p.property&&(p.property.company===me?.id||p.archived))
        return <DevelopmentPanel key={site+'-'+(p.property?.status==='parcel'||!p.property?'plan':p.property.status)+'-'+(p.property?.lastTender?p.property.revision:'')} {...{mark,state,language,act,busy,setTab,goOpen}}/>;
    const kind=workKind(p);
    const stage=kind==='new'?[null,c('基坑开挖','Excavation'),c('基础施工','Foundations'),c('主体结构','Structure'),c('外立面施工','Cladding')][stageOf(p)]:c(...kinds[kind]);
    return <div className="site-inspect">
        <div className="desk-line">
            <span className={'desk-tag pin-'+p.state}>{c(...statuses[p.state])}</span>
            {open?<strong className="site-clock"><Clock3 size={15}/>{timeLeft(state,p.closes-state.time,language)}</strong>:<b>{site}</b>}
        </div>
        <h2>{tr(p.name)}</h2>
        {p.renewal&&<div className="estate-forecast"><strong>{c('市政更新','Urban renewal')} · {p.sites.join(' / ')}</strong>
            {p.compensation>0&&<p>{c('征收补偿已付','Compensation paid')} · {p.compensation} {c('万美元','× $10k')}</p>}
        </div>}
        <div className="desk-address"><MapPin size={15}/>{siteLabel(site,language)}<span>{c(...kinds[kind])}</span></div>
        {p.developer&&<div className="estate-forecast">
            <strong>{c('业主发标','Developer tender')} · {state.teams.find((t:any)=>t.id===p.developer)?.name}</strong>
            <p>{c('预算上限','Budget cap')} {p.limit}{unit} · {c('最低合格价中标，竣工一次付款。','Lowest qualified bid. Payment at handover.')}</p>
        </div>}
        <RetenderStatus {...{state,p,language}}/>
        {open && <>
            <div className="desk-cost">
                <div>{c('本公司估算','Est. cost')}<b>{est?num(est.base,2)+unit:'—'}</b></div>
                <div>{isCareer(state)?c('基础工期','Base time'):c('预计工期','Duration')}<b>{est?.duration??p.duration}{timeUnit(state)}</b></div>
                <div>{c('施工队','Crew')}<b>{p.crewSlots||1}</b></div>
            </div>
            <div className="desk-line"><span>{c('公开金额区间','Published range')}</span><strong>{tr(p.magnitude)}</strong></div>
            {est&&<div className="desk-line"><span>{c('首笔支出','Up front')}</span><strong>{num(est.initial??est.base,2)}{unit}</strong></div>}
            <SpecialtySavings savings={est?.savings} language={language}/>
            {me&&est&&<SiteEquipment {...shared} job={{...p,duration:est.duration}} setTab={setTab} preview/>}
            {me&&est&&!p.myJointBid&&!p.myJointOffers?.length&&<form className="desk-quote" onSubmit={e=>{
                e.preventDefault();
                if(!reason&&!locked&&amount!=='')act('bid',{project:id,amount});
            }}>
                <label htmlFor={'price-'+id}>{c('密封报价（万美元）','Sealed bid (USD 10k)')}</label>
                <div className="desk-prices">{[1.2,1.38,1.55].map(k=>{
                    const price=String(Math.ceil(est.base*k));
                    return <button type="button" key={k} disabled={Number(price)>p.limit} aria-pressed={String(amount)===price} onClick={()=>change(price)}>
                        +{Math.round((k-1)*100)}% <b>{price}</b></button>;
                })}</div>
                <input id={'price-'+id} type="number" inputMode="numeric" required min={p.legacyMin||1} max={p.limit||p.legacyMax||1000000} step={1}
                    value={amount} placeholder={c('输入整数报价','Enter a whole number')} onChange={e=>change(e.target.value)}/>
                <div className="desk-submit">
                    <ActionControl type="submit" actionType="bid" className="primary" disabled={locked||!!reason||amount===''||Number(amount)>p.limit}><Gavel size={18}/>
                        {p.myBid!=null?c('修改报价','Update bid'):c('提交投标','Submit bid')}</ActionControl>
                    {p.myBid!=null&&<ActionControl type="button" actionType="withdraw" disabled={locked} onClick={()=>act('withdraw',{project:id})}>{c('撤回','Withdraw')}</ActionControl>}
                </div>
                {p.myBid!=null?<div className="desk-confirm"><Check size={16}/>{c('已提交','Submitted')} {p.myBid}{unit}</div>:
                    state.solo?.paused&&!state.time&&<small>{c('首次投标后自动开始计时','First bid starts the clock')}</small>}
            </form>}
            {Number(amount)>p.limit&&<p className="desk-reason">{c('报价超过业主预算','Above client budget')}</p>}
            {reason&&<p className="desk-reason">{reason}</p>}
            {me&&est&&<details><summary>{c('资金预检与毛利','Funding & margins')}</summary><BidFunding state={state} project={p} language={language} amount={amount}/></details>}
        </>}
        {!open&&<>
            {contractor&&<div className="desk-line"><span>{c('承建方','Contractor')}</span><b>{contractor}</b></div>}
            {p.archived&&<p>{c('竣工年份','Completed in year')} {p.year}</p>}
            {p.price!=null&&<div className="desk-line"><span>{c('合同额','Contract')}</span><b>{num(p.price)}{unit}</b></div>}
            {(building||p.state==='terminated')&&<>
                <div className="desk-line"><strong>{stage}</strong><strong>{completion(p)}%</strong></div>
                <div className="progress"><i style={{width:completion(p)+'%'}}/></div>
                {building&&<p>{p.blocked||p.holdUntil>state.time?c('暂停施工','On hold'):c('剩余工作量','Work remaining')+' '+Math.ceil(p.remaining)+timeUnit(state)}</p>}
            </>}
            <SpecialtySavings savings={p.awardSavings} language={language} locked/>
            {building&&participates(p,me?.id)&&<SiteEquipment {...shared} job={p} setTab={setTab}/>}
            {p.earned!=null&&p.state==='done'&&<div className="desk-line"><span>{c('项目利润','Project profit')}</span><b>{num(p.earned)}{unit}</b></div>}
            {p.reason&&<p>{tr(p.reason)}</p>}
            {me&&participates(p,me.id)&&<button className="wide" onClick={()=>setTab('company')}>{c('管理公司项目','Manage projects')}</button>}
            {next}
        </>}
        {!p.archived&&<>
            <ProjectCompliance {...shared}/>
            <ProjectGuarantee {...shared}/>
            {!p.developer&&state.jointVersion&&me&&open?<details open={!!(p.myJointBid||p.myJointOffers?.length)}><summary>{c('联合投标','Joint bid')}</summary><JointBid {...shared}/></details>:null}
            <details><summary>{c('招标要求与付款节点','Terms & payments')}</summary>
                <ProjectContext state={state} p={p} language={language}/><ProjectPayments state={state} project={p} language={language} time={state.time}/>
            </details>
            {!!p.offers?.length&&<details><summary>{c('开标记录','Bid results')}</summary>{p.offers.map((o:any,i:number)=><p key={i}>{o.name} · {o.amount}<br/>{tr(o.result)}</p>)}</details>}
        </>}
    </div>;
}

export default function CityDesk(props:any){
    const {state,solo,city,tab,setTab,controls,language,children,alert,connected}=props;
    const c=wording(language),s=state.solo, me=state.me;
    const world=mapProjects(state,city);
    const reserved=new Set<string>([...(state.urban?.reserved||[]),...world.map(m=>m.site)]);
    const land:typeof world=zonedPlan(Math.max(state.expansion||0,ringsFor(reserved)),state.urban).filter((l:any)=>l.use==='vacant'&&!reserved.has(l.site))
        .map((l:any)=>({site:l.site,lot:l,project:{state:'land',id:'land-'+l.site,name:c('待开发地块','Undeveloped parcel')}}));
    const open=world.filter(m=>m.project.state==='open');
    const lastSite=useRef('');
    const [filter,setFilter]=useState('all');
    const residentOffer=state.career?.world&&open.find(m=>state.teams.some((t:any)=>t.bot&&t.id===m.project.developer));
    const [choice,setChoice]=useState(()=>city.focus.id||residentOffer?.project.id||open[0]?.project.id||world[0]?.project.id||'');
    const [request,setRequest]=useState({id:choice,serial:choice?1:0});
    const [menu,setMenu]=useState(false);
    const [folded,setFolded]=useState(false);
    const settings=useRef<HTMLDivElement>(null);
    const close=()=>{setMenu(false);setTab('market');};
    const matches=(key:string)=>key==='land'?land:world.filter(({project:p})=>key==='all'||
        (key==='own'?(participates(p,me?.id)||(p.archived&&me&&p.company===me.id)||(me&&p.property?.company===me.id)||p.myBid!=null||!!p.myJointBid):p.state===key));
    const shown=matches(filter);
    const selected=shown.find(m=>m.project.id===choice);
    const list=shown.slice().sort((a,b)=>Number(b.project.state==='open')-Number(a.project.state==='open')||
        (a.project.closes??Infinity)-(b.project.closes??Infinity));
    const active=selected||list[0];
    const priorSite=useRef<string>('');
    useEffect(()=>{
        // A purchase, award or failed tender can change both the ID and layer.
        // Preserve the physical location, including changes made by teammates.
        const changed=world.find(m=>m.site===priorSite.current&&(m.project.property||m.project.rebidOf===choice));
        if(!selected&&changed&&choice){
            setFilter('all');setChoice(changed.project.id);
        }else priorSite.current=active?.site||'';
    },[choice,active?.site,selected?.project.id,state.properties]);
    const focus=(id:string)=>{setFolded(false);setChoice(id);setRequest(r=>({id,serial:r.serial+1}));};
    function apply(k:string){
        setFilter(k);
        const group=matches(k);
        // Look around the selected block, and return to it after inspecting the land layer.
        if(k==='land'&&filter!=='land'&&active){
            lastSite.current=active.project.id;
            const dist=(l:any)=>Math.hypot(l.x-active.lot.x,l.z-active.lot.z);
            group.sort((a,b)=>dist(a.lot)-dist(b.lot));
        }
        const target=filter==='land'&&k!=='land'?lastSite.current:choice;
        const m=group.find(m=>m.project.id===target)||group.find(m=>m.project.state==='open')||group[0];
        focus(m?.project.id||'');
    }
    useEffect(()=>{
        if(city.focus.serial){setFilter('all');focus(city.focus.id);}
    },[city.focus.serial]);
    useEffect(()=>{
        const escape=(e:KeyboardEvent)=>{if(e.key==='Escape')close();};
        function outside(e:PointerEvent){if(!settings.current?.contains(e.target as Node))setMenu(false);}
        document.addEventListener('keydown',escape);document.addEventListener('pointerdown',outside);
        return ()=>{document.removeEventListener('keydown',escape);document.removeEventListener('pointerdown',outside);};
    },[]);
    function visit(site:string){
        const m=world.find(m=>m.site===site);
        if(m){close();setFilter('all');focus(m.project.id);}
    }
    function selectMap(id:string){
        if(id.startsWith('land-')&&filter!=='land'){lastSite.current=choice;setFilter('land');focus(id);}
        else{setFolded(false);setChoice(id);}
    }
    const summary=useReturn(state);
    const [more,expand]=useState(false);
    const [start,setStart]=useState('cash');
    const actions:[string,string,typeof Activity][]=[];
    if(state.business)actions.push(['business',c('经营中心','Business'),Activity]);
    if(me&&isCareer(state))actions.push(['network',c('同城联机','City network'),Globe2]);
    if(s)actions.push(['goals',c('经营目标','Objectives'),Target]);
    if(state.host)actions.push(['host',c('房间控制','Room controls'),Settings2]);
    if(me)actions.push(['company',c('我的公司','Company'),Building2]);
    if(me&&(state.canDevelop||state.properties?.length))actions.push(['estate',c('土地开发','Property'),Sprout]);
    if(me&&isCareer(state))actions.push(['fleet',c('施工设备','Equipment'),Truck]);
    if(me||state.host)actions.push(['finance',c('银行与财务','Finances'),Landmark]);
    if(!s&&me)actions.push(['people',state.career?c('公司管理','Management'):c('成员与审批','Team & approvals'),Users]);
    actions.push(['tenders',c('标书档案','Contracts'),ListFilter]);
    if(state.newsVersion)actions.push(['news',c('市场新闻','News'),Newspaper]);
    actions.push(['rank',c('排行榜','Rankings'),Trophy],['log',c('市场动态','Activity'),Activity]);
    const sheet=actions.find(a=>a[0]===tab);
    const paused=s?s.paused:state.career?state.career.stopped:state.phase==='paused';
    const waiting=state.career&&paused&&(state.career.manager!==me?.id||!me.permissions.includes('career_clock'));
    const title=state.career?c('第 '+state.round+' 年','Year '+state.round):s?s.mode==='free'?c('第 '+s.year+' 年','Year '+s.year):s.era||c('回款挑战','Cash Crunch'):state.code;
    const unit=c('万',' × $10k');
    const pending=me?.approvals?.filter((a:any)=>a.status==='pending'&&a.expiresAt>state.time).length;
    const nothing=c('暂无匹配项目','No matching sites');
    return <div className={'desk-root'+(folded?' desk-folded':'')}>
        <div className="desk-bar">
            <div className="desk-brand"><img className="wmm-mark" src="/apple-touch-icon.png" alt="" width={30} height={30}/><b>Where's My Money?</b></div>
            <span className="desk-id">{title}<strong>{me?.brand&&<i className="biz-mark" style={{background:colors[me.brand.color]}}>{me.brand.logo}</i>}{me?.name||c('主持人','Host')}</strong></span>
            {me&&<div className="desk-metrics">
                <span>{c('可用现金','Cash')}<b>{num(me.cash)}{unit}</b></span>
                <span>{c('净利润','Net profit')}<b>{num(me.profit)}{unit}</b></span>
                <span>{c('施工队','Crew')}<b>{me.crewUsed??0} / {1+me.levels.crew}</b></span>
                <span>{c('疲劳','Fatigue')}<b>{num(me.fatigue)}%</b></span>
            </div>}
            <div className="desk-time">
                {me?.distressSeconds>0&&<button className="danger" onClick={()=>setTab('company')}>{c('资金预警','Distress')}</button>}
                {!s&&!connected&&<b className="negative">{c('连接中断','Offline')}</b>}
                <span><small>{waiting?c('等主办方开始','Awaiting host'):paused?c('已暂停','Paused'):isCareer(state)?c('本年剩余','Year left'):c('剩余时间','Remaining')}</small>{timeLeft(state,state.duration-state.time,language)}</span>
                {state.career&&state.career.manager===me?.id&&<ActionControl actionType="career_clock" className={paused?'primary':''}
                    disabled={props.busy} aria-label={paused?c('开始计时','Run clock'):c('暂停','Pause')} onClick={()=>props.act('career_clock',{stopped:!paused})}>
                    {paused?<Play size={17}/>:<Pause size={17}/>}</ActionControl>}
                {s&&<>
                    <button className={paused?'primary':''} aria-label={paused?c('开始计时','Run clock'):c('暂停','Pause')} onClick={()=>solo.act('pause')}>{paused?<Play size={17}/>:<Pause size={17}/>}</button>
                    {s.mode!=='free'&&<select aria-label={c('游戏速度','Speed')} value={solo.speed} onChange={e=>solo.setSpeed(Number(e.target.value))}>{[1,2,4,8].map(n=><option key={n} value={n}>{n}×</option>)}</select>}
                </>}
                <div className="desk-settings" ref={settings}>
                    <button aria-label={c('设置与退出','Settings & exit')} aria-expanded={menu} onClick={()=>setMenu(!menu)}><Settings2 size={19}/></button>
                    <div className="headerRight" hidden={!menu} onClick={e=>{if((e.target as HTMLElement).closest('button')&&!(e.target as HTMLElement).closest('details'))setMenu(false);}}>{controls}</div>
                </div>
            </div>
        </div>
        <aside className="desk-rail">
            <nav aria-label={c('经营工具','Management')}>
                {actions.filter(([id])=>more||id===tab||!['log','rank','news','tenders','goals'].includes(id)).map(([id,name,Icon])=><button key={id} aria-pressed={id===tab} title={name} onClick={()=>{setStart('cash');setTab(id===tab?'market':id)}}><Icon size={17}/><span>{name}</span>{id==='people'&&pending>0&&<b>{pending}</b>}</button>)}
                <button aria-expanded={more} onClick={()=>expand(!more)}><ListFilter size={17}/>{more?c('收起','Less'):c('更多','More')}</button>
            </nav>
            {state.business&&(state.business.forecast.low<0||summary)&&<button className="biz-ping" onClick={()=>{setStart('cash');setTab('business')}}>{state.business.forecast.low<0?c('查看现金缺口','Cash shortfall'):c('查看离线报告','While away')}</button>}
            {isCareer(state)&&<small className="desk-calendar">{c('现实第 '+(1+Math.floor(state.time/24))+' 天 / 30 天','Day '+(1+Math.floor(state.time/24))+' / 30')} · {paused?c('已暂停','Paused'):c('离线继续','Runs offline')}</small>}
            <div className="desk-index">
                <div className="desk-line"><b>{c('地块列表','Sites')}</b><strong>{shown.length}</strong></div>
                <div className="desk-sites">{list.map(({site,project:p})=><button key={site} className={'pin-'+p.state} aria-pressed={site===active?.site} onClick={()=>focus(p.id)}>
                    <span><i/>{site}<small>{p.state==='open'?timeLeft(state,p.closes-state.time,language):p.state==='building'?completion(p)+'%':p.rebidAt!=null?c('重招 ','Retry ')+timeLeft(state,p.rebidAt-state.time,language):c(...statuses[p.state])}</small></span>
                    <strong>{p.state==='land'?districtName(site,language):translate(p.name.split(' · ')[0],language)}</strong>
                </button>)}
                {!list.length&&<p>{nothing}</p>}</div>
            </div>
        </aside>
        <div className="desk-map" id="city-map">
            <Viewport urban={state.urban} expansion={state.expansion} overview items={shown} world={world} active={active} focus={request} lang={language} wide={false} buyable={filter==='all'&&state.canDevelop?land:[]} onSelect={selectMap}/>
            <div className="desk-filters">{['all','open','building','land','done',...(me?['own']:[])].map(k=>
                <button key={k} className={'pin-'+k} aria-pressed={filter===k} onClick={()=>apply(k)}>
                    {k==='all'?<Layers3 size={14}/>:k==='land'?<Sprout size={15}/>:<i/>}{c(...statuses[k])} <b>{matches(k).length}</b>
                </button>)}
            </div>
            <button type="button" className="desk-fold" aria-expanded={!folded} aria-controls="map-inspector"
                aria-label={folded?c('展开项目栏','Show inspector'):c('收起项目栏','Hide inspector')} onClick={()=>setFolded(!folded)}>
                <ChevronRight size={18}/>{folded&&<span>{active?.site||c('项目','Site')}</span>}
            </button>
            <div className="desk-city"><ScanLine size={17}/>{cityName(state,language)}{state.career&&' · '+state.code+' · '+state.teams.filter((t:any)=>!t.bot).length+c(' 家玩家公司',' firms')}<span>{c('拖动平移 · 滚轮缩放 · 右键旋转','Drag · Scroll · Right-drag to orbit')}</span></div>
        </div>
        <aside id="map-inspector" className="desk-side" key={(active?.project.id||'none')+':'+active?.project.state}>
            <div className="desk-select"><HardHat size={19}/><select aria-label={c('选取项目','Select site')} value={active?.project.id||''} onChange={e=>focus(e.target.value)}>
                {list.map(m=><option key={m.site} value={m.project.id}>{m.site} · {translate(m.project.name.split(' · ')[0],language)}</option>)}
                {!list.length&&<option>{nothing}</option>}
            </select></div>
            {active?<SitePanel mark={active} {...props} goOpen={()=>apply(open.length?'open':'all')}/>:<div className="site-inspect"><h2>{nothing}</h2><button onClick={()=>apply('all')}>{c('查看全部','Show all')}</button></div>}
            {s?.next!=null&&<div className="desk-future">{c('下一次发标','Next tender')} <strong>{clock(s.next-state.time)}</strong></div>}
        </aside>
        {sheet&&<div className="desk-shade" onClick={close}>
            <div key={tab} className="desk-sheet" role="dialog" aria-label={sheet[1]} onClick={e=>e.stopPropagation()}>
                <div className="desk-sheet-head"><b>{sheet[1]}</b><button onClick={close} aria-label={c('返回地图','Back to map')}><X size={19}/></button></div>
                {tab==='business'&&<Business {...props} {...{summary,c,start}}/>}
                {tab==='people'&&state.career&&<button className="biz-ping" onClick={()=>{setStart('ai');setTab('business')}}>{c('接入自己的 AI','Connect your AI')}</button>}
                {tab==='network'&&<CityNetwork {...{state,language,visit,setTab,solo,world}} act={props.act} busy={props.busy}/>}
                {tab==='fleet'&&<Institutions state={state} language={language} busy={props.busy} act={props.act} fleetOnly/>}
                {tab==='estate'&&<Portfolio state={state} language={language} visit={visit} showLand={()=>{close();apply('land');}}/>}
                {children}
            </div>
        </div>}
        <div className="desk-alert">{s&&solo.warning&&<div role="alert" className="error">{c('本机存档失败，请检查可用空间。','Cannot save. Check free space.')}</div>}{alert}</div>
    </div>;
}
