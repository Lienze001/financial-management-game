'use client';
import { investment } from '../lib/investment.mjs';
import { timeLeft, timeUnit, intervalCopy } from '../lib/calendar.mjs';
import SpecialtySavings from './specialty-savings';
import { SiteEquipment } from './fleet';
import {useState} from 'react';
import {Building2, KeyRound, HardHat, Gavel, Check, MapPin, Sprout, ArrowRight} from 'lucide-react';
import {ActionControl} from './company-access';
import {PLANS,developmentQuote,landPrice} from '../lib/development.mjs';
import {marketIndex, marketQuote, TIERS, buyerChance, VISIT} from '../lib/property-market.mjs';
import {siteLabel,completion} from '../lib/city-sites.mjs';
import {translate} from '../lib/i18n.mjs';

const labels:Record<string,[string,string]>={
    listed:['挂牌中','Listed'],parcel:['待开发','Owned land'],tender:['招标中','Tender open'],contracting:['委托施工','Contracted'],
    building:['自建施工','Self-build'],ready:['可租售','Ready'],leased:['出租中','Leased'],sold:['已出售','Sold'],halted:['已停工','Halted']
};
const title=(plan:string,language:string)=>(PLANS as any)[plan]?.title[language==='zh'?0:1];
const words=(lang:string,state:any)=>(z:string,e:string)=>translate(intervalCopy(state,lang==='zh'?z:e),lang);
const value=(n:number)=>Number(n||0).toLocaleString('en-US',{maximumFractionDigits:2});
const tierTitle=(i:number,c:(zh:string,en:string)=>string)=>c(TIERS[i].title[0],TIERS[i].title[1]);
const signed=(n:number)=>(n>0?'+':'')+n;
function Demand({q,c}:any){
    const tier=TIERS[q.tier];
    const phase=q.cycle>=10?c('繁荣','Boom'):q.cycle<=-10?c('衰退','Recession'):c('平稳','Stable');
    return <div className="estate-demand" data-tier={q.tier}>
        <div className="desk-line"><b>{c(tier.title[0],tier.title[1])}</b><strong>{c('目标出租率','Target occupancy')} {q.occupancy}%</strong></div>
        <div className="market-bars" aria-hidden="true">{TIERS.map((_,i)=><i key={i} className={i>=q.tier?'active':''}/>)}</div>
        <div className="desk-line"><span>{c('估值系数','Price factor')} {Math.round(tier.factor*100)}%</span><span>{phase} · {c('需求指数','Demand')} {q.score}</span></div>
        <details><summary>{c('查看需求依据','Demand breakdown')}</summary>
            <div>{c('区位基础','Location')} {q.preferred?122:94} · {c('城市景气','City demand')} {signed(q.cycle)}</div>
            <div>{c('片区人口','Population')} {value(q.population)} ({signed(q.populationImpact)})</div>
            <div>{c('三街区内配套','Within 3 blocks')} ({signed(q.amenities)})</div>
            <div>{c('学校','Schools')} {q.near.school} · {c('医疗','Health')} {q.near.medical} · {c('交通','Transit')} {q.near.transit}</div>
            <div>{c('同类建筑','Same use')} ({signed(-q.supply)})</div>
            <div>{c('已建','Built')} {q.built} · {c('在建','Building')} {q.building}</div>
            <p>{c('初始建筑计入区域基准。在建按半栋计，已出售仍算供应。','Original stock sets the baseline. Construction counts half. Sold buildings still count.')}</p>
        </details>
    </div>;
}
export function DevelopmentPanel({mark,state,language,act,busy,setTab,goOpen}:any){
    const c=words(language,state),me=state.me,{site,lot,project:p}=mark,d=p.property;
    const [plan,setPlan]=useState<string>(d?.lastTender?.plan||'homes'),[budget,setBudget]=useState(String(d?.lastTender?.suggested??d?.lastTender?.cap??'')),[confirm,setConfirm]=useState(false);
    const [price,setPrice]=useState('');
    const mine=d&&d.company===me?.id,unit=c(' 万',' × $10k'),cash=(n:number)=>value(n)+unit;
    const company=(id:string)=>state.teams.find((t:any)=>t.id===id)?.name;
    const editable=!!me&&!me.bankrupt&&state.phase==='running'&&!busy;
    const prior=me?.approvals?.find((a:any)=>a.action.site===site&&a.status==='pending'&&a.expiresAt>state.time);
    const pending=(n:number)=>me?.members?.length>1&&n>=me.approvalThreshold;
    const blocked=(type:string)=>!editable||!me.permissions?.includes(type)||!!prior;
    const index=marketIndex(state);
    const quote:any=me?developmentQuote(lot,plan,me,state,index):null;
    const plans:any=me&&(!d||d.status==='parcel')?Object.fromEntries(Object.keys(PLANS).map(k=>[k,investment(state,lot,k,developmentQuote(lot,k,me,state,index),index,d?.book??landPrice(lot,state.urban))])):{};
    const result=plans[plan];
    const market=d?.market,terms=d?.renewal;
    const renewalButton=(type:string,label:string,amount:number,loss=0,unfunded=false)=>{
        const text=label+' · '+cash(amount);
        return <ActionControl className="estate-action" actionType={type} disabled={blocked(type)||unfunded||(type!=='estate_surrender'&&amount>me.cash)}
            onClick={()=>{
                const scope=type==='estate_area'?terms.sites.join(', '):site;
                const writeoff=loss?c('另核销楼宇账面成本 ','Building write-off ')+cash(loss):'';
                if(window.confirm([text,scope,writeoff,c('确认执行？','Proceed?')].filter(Boolean).join('\n')))
                    doIt(type,{amount,...(type==='estate_area'?{stamp:terms.stamp}:{})});
            }}>{submit(amount+loss,text)}</ActionControl>;
    };
    const ask=price===''?d?.sale:Number(price);
    const minAsk=Math.round(d?.sale*70)/100,maxAsk=Math.round(d?.sale*130)/100;
    const invalid=!Number.isFinite(ask)||ask<minAsk||ask>maxAsk||Math.round(ask*100)/100!==ask;
    const period=c('每 60 秒','Per 60s');
    const visit=timeLeft(state,VISIT,language);
    const statusLabel=(property:any)=>property.status==='leased'&&property.occupied===false?c('空置招租','Seeking tenant'):c(...labels[property.status]);
    const cap=budget===''?(quote?.budget??0):Number(budget);
    const spec=(PLANS as any)[plan];
    const canBuild=me&&me.crewUsed<1+me.levels.crew&&(me.restUntil||0)<=state.time;
    const stat=(label:string,v:any)=><div className="desk-line"><span>{label}</span><strong>{v}</strong></div>;
    const doIt=(type:string,extra:any={})=>act(type,{site,revision:d?.revision,...extra});
    const submit=(n:number,text:string)=>pending(n)?c('申请审批','Request approval')+' · '+text:text;
    const canStart=state.canDevelop&&(!d||mine&&d.status==='parcel');
    const funds=me?.cash-(!d?landPrice(lot,state.urban):0);
    const status=d?statusLabel(d):c('可购空地','Vacant site');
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
        {(market?.access||quote?.access)>0&&stat(c('道路地价加成','Road premium'),'+'+(market?.access||quote.access)+'%')}
        {d?.district&&stat(c('改造片区','Redevelopment area'),d.district)}
        {!d&&stat(c('土地价格','Land price'),cash(landPrice(lot,state.urban)))}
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
                <p>{funds<0?c('可用现金不足','Insufficient cash'):c('购地后可自建或发标。','Build or tender after purchase.')}</p>
            </>}
            {plan==='hq'&&<p className="estate-hint">{c('总部大楼竣工后自动迁入。原总部保留为物业，新总部出租或出售时腾退。','Headquarters move here at handover. Your previous building is retained. Leasing or listing vacates HQ.')}</p>}
            <h3>{c('竣工预估 · 毛利 / 月净租','At opening · margin / net rent')}</h3>
            <div className="plan-options">{Object.keys(PLANS).map(k=><button key={k} aria-pressed={k===plan}
                onClick={()=>{setPlan(k);setBudget('');}}>{title(k,language)}<small>{tierTitle(plans[k].future.tier,c)}</small><strong>{value(plans[k].margin)} / {value(plans[k].net)}</strong></button>)}</div>
            <div className="estate-forecast">
                {stat(c('竣工估值','At completion'),cash(result.future.sale))}
                {stat(c('出售回报率','Sale ROI'),value(result.roi)+'%')}
                {stat(c('出租年化 IRR','Rental IRR'),value(result.irr)+'%')}
                {stat(c('含工期回本','Rental payback'),result.payback?result.payback+c(' 个月',' months'):'—')}
                {stat(c('维护费盈亏平衡出租率','Upkeep break-even'),value(result.breakEven)+'%')}
                <details><summary>{c('当前行情与测算依据','Market & assumptions')}</summary>
                <p>{c('同区同期交付 · 自有 ','Due in district · own ')}{result.own} · {c('其他 ','others ')}{result.others}</p>
                <p>{c('按当前经济环境计入本项目和同期供应。IRR 假设竣工后收租 12 个月再按预测价出售，不含融资。','Current economy plus upcoming supply. IRR includes construction, 12 months of net rent and resale at projected value, before financing.')}</p>
                <Demand q={quote} c={c}/>
                {stat(c('当前市场估值','Market value'),cash(quote.sale))}
                {stat(c('自建预估毛利','Est. margin'),cash(quote.sale-quote.cost-quote.land))}
                {stat(c('满租租金','Occupied rent')+' · '+period,cash(quote.rent))}
                {stat(c('维护费','Upkeep')+' · '+period,cash(quote.maintenance))}
                {stat(c('预计每期净租金','Est. net per period'),cash(quote.rent*quote.occupancy/100-quote.maintenance))}
                </details>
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
            <p>{p.blocked?c('承包商资金不足，施工暂停','Contractor short of funds'):c('竣工后业主可挂牌出售或招租。','The owner can list or seek tenants at handover.')}</p>
        </>}
        {mine&&state.canDevelop&&market&&d.status!=='parcel'&&<div className="estate-forecast">
            <Demand q={market} c={c}/>
            {stat(c('当前市场估值','Market value'),cash(market.sale))}
            {stat(c('市场租金','Market rent')+' · '+period,cash(market.rent))}
            {stat(c('维护费','Upkeep')+' · '+period,cash(market.maintenance))}
            {['ready','listed','leased'].includes(d.status)&&<>
                {stat(c('累计收租','Rent earned'),cash(d.collected))}
                {stat(c('累计维护费','Upkeep paid'),cash(d.maintenancePaid))}
                {d.nextMaintenance!=null&&stat(c('下次维护','Upkeep due'),timeLeft(state,d.nextMaintenance-state.time,language))}
            </>}
        </div>}
        {mine&&state.canDevelop&&market&&d.status==='leased'&&<>
            {stat(c('本期应收','Current period rent'),cash(d.occupied?d.rent:0))}
            {stat(d.occupied?c('收租与续约','Rent and renewal'):c('下次招租','Next tenant search'),timeLeft(state,d.nextRent-state.time,language))}
            {stat(c('退租次数','Departures'),d.departures||0)}
            {stat(c('累计空置期数','Vacant periods'),d.vacantMonths||0)}
            <ActionControl className="estate-action" actionType="estate_vacate" disabled={blocked('estate_vacate')} onClick={()=>doIt('estate_vacate')}>{c('停止出租','End rental')}</ActionControl>
            <p>{c('退租后自动招租。空置仍付维护费，提前停租不收本期租金。','Vacancies are marketed automatically. Upkeep continues. Ending early forfeits this period’s rent.')}</p>
        </>}
        {mine&&state.canDevelop&&market&&d.status==='listed'&&<>
            {stat(c('挂牌价','Asking price'),cash(d.ask))}
            {stat(c('已看房批次','Buyer visits'),d.visits)}
            {stat(c('下次看房','Next viewing'),timeLeft(state,d.nextVisit-state.time,language))}
            {stat(c('本轮成交概率','Sale chance per visit'),d.buyerChance+'%')}
            <ActionControl className="estate-action" actionType="estate_unlist" disabled={blocked('estate_unlist')} onClick={()=>doIt('estate_unlist')}>{c('撤牌并重新定价','Withdraw listing')}</ActionControl>
            <p>{d.buyerChance===0?c('报价高于市场估值的 125%，暂时没有买家。','No buyers above 125% of market value.'):c('成交按挂牌价收款，挂牌期间仍需付维护费。','Paid at the asking price only on sale. Upkeep continues until sold.')}</p>
        </>}
        {mine&&market&&['ready','listed','leased'].includes(d.status)&&(state.career||state.solo?.mode==='free')&&<>
            {stat(c('房龄','Age'),market.age+c(' 个月',' months'))}
            {stat(c('楼体损耗','Building wear'),market.wear+'%')}
            {terms&&<details className="estate-forecast"><summary>{c('更新改造与拆迁','Renovation & clearance')}</summary>
                <p>{c('满 6 个月后逐月老化。翻新恢复楼体价值，拆除保留土地，可自建或发标。','Wear starts after six months. Refit restores the structure. Clearance keeps the land for a self-build or tender.')}</p>
                {terms.renovate>0&&renewalButton('estate_renovate',c('翻新改造','Refit'),terms.renovate)}
                {renewalButton('estate_demolish',c('自费拆除','Clear building'),terms.demolish,d.book-d.land)}
                {terms.sites.length>1&&<>
                    <p>{terms.sites.join(' · ')}</p>
                    <p>{c('拆除上述地块全部楼宇，含规划费 ','Clear all buildings above. Design fee included ')}{cash(terms.planFee)}</p>
                    {renewalButton('estate_area',c('成片规划与拆迁','Plan & clear district'),terms.area,terms.writeoff)}
                </>}
                <p>{c('自愿征收按估值的 110% 补偿，产权转给城市，由市政发拆迁标。','Voluntary buyout at 110% of valuation transfers title to the city for tendered demolition.')}</p>
                {renewalButton('estate_surrender',terms.funded?c('接受征收','Accept buyout'):c('市政资金不足','Awaiting city funds'),terms.surrender,0,!terms.funded)}
            </details>}
        </>}
        {mine&&(d.lien||d.offer||d.hq)&&<strong>{d.offer?c('交易中 · 经营中心可撤单','Listed in Business'):d.lien?c('抵押中 · 还清后可售','Mortgaged'):c('公司总部','Headquarters')}</strong>}
        {mine&&!d.offer&&state.canDevelop&&market&&d.status==='ready'&&<>
            <ActionControl className="estate-action primary" actionType="estate_lease" disabled={blocked('estate_lease')} onClick={()=>doIt('estate_lease')}><Building2 size={16}/>{c('开始招租','Find a tenant')}</ActionControl>
            <p>{c('空置也收维护费。每 60 秒结租并重新评估入住情况。','Upkeep applies even when vacant. Rent and occupancy reset every 60 seconds.')}</p>
            <label>{c('挂牌价（万美元）','Ask (USD 10k)')} · {value(minAsk)}–{value(maxAsk)}
                <input type="number" min={minAsk} max={maxAsk} step=".01" value={price} placeholder={String(d.sale)} onChange={e=>{setPrice(e.target.value);setConfirm(false);}}/>
            </label>
            {!invalid&&<>
                {stat(c('预估出售毛利','Est. gross margin'),cash(ask-d.book))}
                {stat(c('每次看房成交概率','Sale chance per visit'),buyerChance(market,ask)+'%')}
                {stat(c('预计等候','Mean wait'),buyerChance(market,ask)?timeLeft(state,Math.ceil(VISIT*100/buyerChance(market,ask)),language):c('暂无买家','No buyers'))}
            </>}
            <ActionControl className="estate-action" actionType="estate_sell" disabled={!!d.lien||!!d.offer||blocked('estate_sell')||invalid} onClick={()=>{if(confirm){doIt('estate_sell',{amount:ask});setConfirm(false);setPrice('');}else{setPrice(String(ask));setConfirm(true);}}}>
                {confirm?submit(ask,c('确认挂牌','Confirm listing')):c('挂牌出售','List for sale')} · {cash(ask)}
            </ActionControl>
            {confirm&&<button onClick={()=>setConfirm(false)}>{c('取消','Cancel')}</button>}
            <p>{c('看房间隔','Viewings every')} {visit} · {c('高于估值 125% 暂无买家。成交后才收款。','No buyers above 125% of value. Cash arrives only on sale.')}</p>
        </>}
        {mine&&d?.status==='sold'&&stat(c('成交价','Sold for'),cash(d.soldFor))}
        {d?.status==='sold'&&<p>{c('已转让给市场买家，建筑保留在原址。','Sold to the market. The building remains on site.')}</p>}
        {d&&stopped&&['tender','listed','leased','building','contracting'].includes(d.status)&&<p className="estate-hint">{stopHint}</p>}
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
            <span>{c('累计维护费','Upkeep paid')}<strong>{sum('maintenancePaid')}</strong></span>
            <span>{c('挂牌 / 空置招租','Listed / vacant')}<strong>{held.filter((d:any)=>d.status==='listed').length} / {held.filter((d:any)=>d.status==='leased'&&d.occupied===false).length}</strong></span>
        </div>
        <button className="primary estate-action" onClick={showLand}><Sprout size={17}/>{c('在地图上选地','Find vacant land')}</button>
        <p>{c('金额单位为万美元。每 12 秒有一批买家看房，每 60 秒结租。已竣工的物业每期按基础建造成本的 0.5% 收取维护费，出售时按持有时间结清。','Amounts in USD 10k. Viewings every 12 seconds, rent every 60 seconds. Upkeep is 0.5% of base construction cost per period after completion, prorated at sale.')}</p>
        {owned.map((d:any)=><button key={d.site} className="estate-entry" onClick={()=>visit(d.site)}>
            <span><b>{title(d.plan,language)||c('待开发地块','Land')}</b><small>{siteLabel(d.site,language)}</small></span>
            <span>{d.status==='leased'&&d.occupied===false?c('空置招租','Seeking tenant'):c(...labels[d.status])}{d.market&&<small>{tierTitle(d.market.tier,c)}</small>}</span><ArrowRight size={17}/>
        </button>)}
    </section>;
}
