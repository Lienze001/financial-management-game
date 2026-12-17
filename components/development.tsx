'use client';
import { timeLeft, timeUnit, intervalCopy } from '../lib/calendar.mjs';
import SpecialtySavings from './specialty-savings';
import { SiteEquipment } from './fleet';
import {useState} from 'react';
import {Building2, KeyRound, HardHat, Gavel, Check, MapPin, Sprout, ArrowRight} from 'lucide-react';
import {ActionControl} from './company-access';
import {PLANS,developmentQuote,landPrice} from '../lib/development.mjs';
import {siteLabel,completion} from '../lib/city-sites.mjs';
import {translate} from '../lib/i18n.mjs';

const labels:Record<string,[string,string]>={
    parcel:['待开发','Owned land'],tender:['招标中','Tender open'],contracting:['委托施工','Contracted'],
    building:['自建施工','Self-build'],ready:['可租售','Ready'],leased:['出租中','Leased'],sold:['已出售','Sold'],halted:['已停工','Halted']
};
const title=(plan:string,language:string)=>(PLANS as any)[plan]?.title[language==='zh'?0:1];
const words=(lang:string,state:any)=>(z:string,e:string)=>translate(intervalCopy(state,lang==='zh'?z:e),lang);
const value=(n:number)=>Number(n||0).toLocaleString('en-US',{maximumFractionDigits:2});
export function DevelopmentPanel({mark,state,language,act,busy,setTab,goOpen}:any){
    const c=words(language,state),me=state.me,{site,lot,project:p}=mark,d=p.property;
    const [plan,setPlan]=useState<string>(d?.lastTender?.plan||'homes'),[budget,setBudget]=useState(String(d?.lastTender?.suggested??d?.lastTender?.cap??'')),[confirm,setConfirm]=useState(false);
    const mine=d&&d.company===me?.id,unit=c(' 万',' × $10k'),cash=(n:number)=>value(n)+unit;
    const company=(id:string)=>state.teams.find((t:any)=>t.id===id)?.name;
    const editable=!!me&&!me.bankrupt&&state.phase==='running'&&!busy;
    const prior=me?.approvals?.find((a:any)=>a.action.site===site&&a.status==='pending'&&a.expiresAt>state.time);
    const pending=(n:number)=>me?.members?.length>1&&n>=me.approvalThreshold;
    const blocked=(type:string)=>!editable||!me.permissions?.includes(type)||!!prior;
    const quote=me?developmentQuote(lot,plan,me,state):null;
    const cap=budget===''?(quote?.budget??0):Number(budget);
    const spec=(PLANS as any)[plan];
    const canBuild=me&&me.crewUsed<1+me.levels.crew&&(me.restUntil||0)<=state.time;
    const stat=(label:string,v:any)=><div className="desk-line"><span>{label}</span><strong>{v}</strong></div>;
    const doIt=(type:string,extra:any={})=>act(type,{site,revision:d?.revision,...extra});
    const submit=(n:number,text:string)=>pending(n)?c('申请审批','Request approval')+' · '+text:text;
    const canStart=state.canDevelop&&(!d||mine&&d.status==='parcel');
    const funds=me?.cash-(!d?landPrice(lot):0);
    const status=d?c(...labels[d.status]):c('可购空地','Vacant site');
    const stopped=state.solo?.paused||state.career?.stopped;
    const stopHint=state.career&&(state.career.manager!==me?.id||!me.permissions.includes('career_clock'))?
        c('已暂停，等待主办公司总经理开始计时。','Waiting for the host general manager to start the clock.'):
        c('时间已暂停，点击顶部播放键继续。','Clock paused. Press Play to continue.');
    return <div className="site-inspect estate-pane">
        <div className="desk-line"><span className="desk-tag pin-parcel"><Sprout size={15}/>{status}</span><strong>{site}</strong></div>
        <h2>{title(d?.plan,language)||siteLabel(site,language)}</h2>
        {d?.plan&&<div className="desk-address"><MapPin size={14}/>{siteLabel(site,language)}</div>}
        {d&&stat(d.status==='sold'?c('原业主','Former owner'):c('产权公司','Owner'),company(d.company))}
        {mine&&d.lastTender&&<p className="estate-hint">
            {c('上轮流标，已全额退回 ','Previous escrow refunded in full · ')}{cash(d.lastTender.cap)}
            {d.lastTender.plan===plan&&d.lastTender.suggested!=null&&<><br/>{c('建议新预算 ','Suggested cap ')}{cash(d.lastTender.suggested)}</>}
            <br/>{c('预算可调整，确认发标后才会重新托管。','You can edit this amount. Escrow starts when you publish.')}</p>}
        {d?.builder&&stat(c('承建公司','Builder'),company(d.builder))}
        {!d&&stat(c('土地价格','Land price'),cash(landPrice(lot)))}
        {mine&&d.status!=='sold'&&stat(c('已投入成本','Carrying cost'),cash(d.book))}
        {mine&&<SpecialtySavings savings={d.buildSavings} language={language} locked/>}
        {mine&&d.escrow>0&&stat(c('已托管','Held in escrow'),cash(d.escrow))}
        {prior&&<button className="estate-action" onClick={()=>setTab('people')}><Check size={16}/>{c('待审批 · 查看申请','Pending approval · Review')}</button>}
        {!state.canDevelop&&<p>{c('固定合同挑战保留原有目标。进入建筑王朝或联机房间即可购地。','Land development is available in Construction Dynasty and multiplayer.')}</p>}
        {canStart&&me&&quote&&<>
            {!d&&<>
                {stat(c('购地后现金','After purchase'),cash(funds))}
                <ActionControl actionType="land_buy" className="estate-action primary" disabled={blocked('land_buy')||funds<0} onClick={()=>doIt('land_buy')}>
                    <KeyRound size={16}/>{submit(quote.land,c('购买地块','Buy land'))} · {value(quote.land)}
                </ActionControl>
                <p>{funds<0?c('可用现金不足','Insufficient cash'):c('总经理购地。以下为开发测算，买地后再决定建什么。','General manager buys the lot. Choose what to build after purchase.')}</p>
            </>}
            <h3>{c('开发方案','Development plan')}</h3>
            <div className="plan-options">{Object.keys(PLANS).map(k=><button key={k} aria-pressed={k===plan}
                onClick={()=>{setPlan(k);setBudget('');}}>{title(k,language)}</button>)}</div>
            <div className="estate-forecast">
                <strong>{quote.preferred?c('区位需求旺盛','Strong local demand'):c('区位需求一般','Regular local demand')}</strong>
                {stat(c('竣工售价','Market sale'),cash(quote.sale))}
                {stat(c('每 60 秒租金','Rent per 60s'),cash(quote.rent))}
                {stat(c('自建出售毛利','Self-build margin'),cash(quote.sale-quote.cost-quote.land))}
            </div>
            {stat(c('自建成本','Build cost'),cash(quote.cost))}
            {stat(quote.savings?c('基础工期','Base time'):c('预计工期','Build time'),quote.seconds+timeUnit(state))}
            <SpecialtySavings savings={quote.savings} language={language}/>
            <SiteEquipment {...{state,language,act,busy,setTab}} preview job={{duration:quote.seconds,catalogId:spec.template}}/>
            {d&&<>
                <ActionControl actionType="estate_build" className="estate-action primary" disabled={blocked('estate_build')||!canBuild||me.cash<quote.cost}
                    onClick={()=>doIt('estate_build',{plan})}><HardHat size={16}/>{submit(quote.cost,c('自行建造','Build in-house'))}</ActionControl>
                <p>{!canBuild?c('需要一支空闲施工队','One free crew required'):me.cash<quote.cost?c('自建资金不足','Insufficient cash'):c('运营经理开工，预付建造费，占用一支施工队。','Operations starts work with one crew and pays up front.')}</p>
                <h3>{c('委托其他公司','Hire a contractor')}</h3>
                <label>{c('最高合同额（万美元）','Budget cap (USD 10k)')}
                    <input type="number" min={Math.ceil(spec.cost*.85)} max={spec.cost*2} step="1" value={budget} placeholder={String(quote.budget)} onChange={e=>setBudget(e.target.value)}/>
                </label>
                <p>{c('范围','Range')} {Math.ceil(spec.cost*.85)}–{spec.cost*2} · {c('托管后可用','After escrow')} {cash(me.cash-cap)}</p>
                <ActionControl actionType="estate_post" className="estate-action" disabled={blocked('estate_post')||cap>me.cash||cap<Math.ceil(spec.cost*.85)||cap>spec.cost*2||!Number.isInteger(cap)}
                    onClick={()=>doIt('estate_post',{plan,amount:cap})}><Gavel size={16}/>{submit(cap,d.lastTender?c('重新招标','Retender'):c('发布招标','Publish tender'))} · {value(cap)}</ActionControl>
                <p>{c('项目经理发标，预算先托管。45 秒后最低合格价中标，差额退回，流标全退。竣工后工程款付给承包商，产权归你。','Project manager posts a funded tender. Lowest qualified bid after 45s wins. Excess or unawarded funds return. Contractor is paid at handover. You keep the property.')}</p>
                {stopped&&<p className="estate-hint">{stopHint}</p>}
            </>}
        </>}
        {d?.status==='tender'&&<>
            {stat(c('招标上限','Budget cap'),cash(p.limit))}
            {stat(c('距开标','Closes in'),timeLeft(state,p.closes-state.time,language))}
            <p>{c('等待其他公司投标。业主不得参与本标。','Waiting for other companies. Owners cannot bid.')}</p>
        </>}
        {['building','contracting','halted'].includes(d?.status)&&<>
            {stat(c('施工进度','Progress'),completion(p)+'%')}
            <div className="progress"><i style={{width:completion(p)+'%'}}/></div>
            {stat(c('剩余工作量','Work remaining'),Math.ceil(p.remaining)+timeUnit(state))}
            {mine&&d.status==='building'&&<SiteEquipment {...{state,language,act,busy,setTab}} job={p}/>}
            <p>{p.blocked?c('承包商资金不足，施工暂停','Contractor short of funds'):c('竣工后业主可决定出售或出租。','The owner can sell or lease at handover.')}</p>
        </>}
        {mine&&state.canDevelop&&['ready','leased'].includes(d.status)&&<>
            <div className="estate-forecast">
                {stat(c('市场收购价','Sale price'),cash(d.sale))}
                {stat(c('出售毛利','Sale margin'),cash(d.sale-d.book))}
                {stat(c('每 60 秒租金','Rent per 60s'),cash(d.rent))}
                {stat(c('已收租金','Rent collected'),cash(d.collected))}
            </div>
            {d.status==='leased'?<>
                {stat(c('下次收租','Next rent'),timeLeft(state,d.nextRent-state.time,language))}
                <ActionControl className="estate-action" actionType="estate_vacate" disabled={blocked('estate_vacate')} onClick={()=>doIt('estate_vacate')}>{c('停止出租','End lease')}</ActionControl>
                <p>{c('停止出租后可出售。未满一期的租金不结算。','End the lease to sell. Partial periods are unpaid.')}</p>
            </>:<>
                <ActionControl className="estate-action primary" actionType="estate_lease" disabled={blocked('estate_lease')} onClick={()=>doIt('estate_lease')}><Building2 size={16}/>{c('开始出租','Lease property')}</ActionControl>
                <ActionControl className="estate-action" actionType="estate_sell" disabled={blocked('estate_sell')} onClick={()=>confirm?doIt('estate_sell'):setConfirm(true)}>
                    {confirm?submit(d.sale,c('确认出售','Confirm sale')):c('出售物业','Sell property')} · {cash(d.sale)}
                </ActionControl>
                {confirm&&<button onClick={()=>setConfirm(false)}>{c('取消','Cancel')}</button>}
                <p>{c('财务经理管理租售。市场立即收购，出售后不再收租。','Finance manages leases and sales. A sale transfers ownership to the market immediately.')}</p>
            </>}
        </>}
        {d?.status==='sold'&&<p>{c('已转让给市场买家，建筑保留在原址。','Sold to the market. The building remains on site.')}</p>}
        {d&&stopped&&['tender','leased','building','contracting'].includes(d.status)&&<p className="estate-hint">{stopHint}</p>}
        <button className="desk-next" onClick={goOpen}>{c('查看在招项目','Browse tenders')}<ArrowRight size={15}/></button>
    </div>;
}

export function Portfolio({state,language,visit,showLand}:any){
    const c=words(language,state),owned=state.properties.filter((d:any)=>d.company===state.me.id);
    const held=owned.filter((d:any)=>d.status!=='sold');
    const sum=(key:string)=>value(owned.reduce((n:number,d:any)=>n+(d[key]||0),0));
    return <section className="estate-book">
        <div className="estate-totals">
            <span>{c('持有地块','Held sites')}<strong>{held.length}</strong></span>
            <span>{c('物业成本','Book value')}<strong>{sum('book')}</strong></span>
            <span>{c('托管款','Escrow')}<strong>{sum('escrow')}</strong></span>
            <span>{c('累计收租','Rent earned')}<strong>{sum('collected')}</strong></span>
        </div>
        <button className="primary estate-action" onClick={showLand}><Sprout size={17}/>{c('在地图上选地','Find vacant land')}</button>
        <p>{c('金额单位为万美元。买地后可以自建或发标。物业竣工后可直接出售，也可以按经营时间每 60 秒收一次租金。','Amounts in USD 10k. Buy land, build or tender, then sell on delivery or collect rent every 60 seconds.')}</p>
        {owned.map((d:any)=><button key={d.site} className="estate-entry" onClick={()=>visit(d.site)}>
            <span><b>{title(d.plan,language)||c('待开发地块','Land')}</b><small>{siteLabel(d.site,language)}</small></span>
            <span>{c(...labels[d.status])}</span><ArrowRight size={17}/>
        </button>)}
    </section>;
}
