import {useState,useEffect} from 'react';
import {ExternalPlay} from './external-play';
import {PLANS} from '../lib/property-market.mjs';
import {isCareer} from '../lib/calendar.mjs';
const money=(v:number)=>v==null?'—':v.toLocaleString('en-US',{maximumFractionDigits:2});
export const colors=['#28bd99','#4494ed','#ee9a34','#bb7ce0','#ec6866'];
export function useReturn(state:any){
    const m=state.me,b=state.business;
    const id='wmm:return:'+state.code+':'+m?.id+':'+m?.memberId;
    const [last]=useState(()=>{try{return JSON.parse(localStorage.getItem(id)||'null')}catch{return null}});
    const summary={at:b?.at,in:m?.cashIn||0,out:m?.cashOut||0,left:m?.departures||0};
    useEffect(()=>{
        function save(){
            if(b&&isCareer(state)&&!document.hidden)try{localStorage.setItem(id,JSON.stringify(summary))}catch{}
        }
        save();document.addEventListener('visibilitychange',save);
        return ()=>document.removeEventListener('visibilitychange',save);
    },[id,b?.at,summary.in,summary.out,summary.left]);
    return last&&isCareer(state)&&b?.at>last.at?{...last,delta:b.at-last.at,received:summary.in-last.in,spent:summary.out-last.out,departures:summary.left-last.left}:null;
}
function Curve({values}:any){
    const min=Math.min(...values),max=Math.max(...values),y=(v:number)=>83-70*(v-min)/Math.max(max-min,.01);
    const points=values.map((v:number,i:number)=>[5+470*i/(values.length-1),y(v)].join(',')).join(' ');
    const color=min<0?'#ff9877':'#61debc';
    return <svg className="biz-curve" viewBox="0 0 480 94" role="img" aria-label={values.map(money).join(' → ')}>
        <defs><linearGradient id="cashshade" x1="0" y1="0" x2="0" y2="1"><stop stopColor={color} stopOpacity=".25"/><stop offset="1" stopColor={color} stopOpacity="0"/></linearGradient></defs>
        <path d={'M5,92 L'+points+' L475,92Z'} fill="url(#cashshade)"/>
        {min<0&&max>0&&<path d={'M0,'+y(0)+'h480'} stroke="#ffa98d" strokeDasharray="5 5"/>}
        <polyline points={points} stroke={color} strokeWidth="2.5" fill="none" strokeLinejoin="round"/>
    </svg>
}
export default function Business({state,act,api,busy,c,summary,start,setTab}:any){
    const m=state.me,b=state.business,f=b.forecast,e=b.economy,career=isCareer(state);
    const [page,go]=useState(start||'cash'),[directory,load]=useState<any>(null),[error,show]=useState('');
    const [plan,select]=useState('homes'),[value,edit]=useState(''),[chosen,choose]=useState(''),[target,sendTo]=useState('');
    const [amount,borrow]=useState('');
    const [internal,privateChat]=useState(true),[text,type]=useState('');
    const [logo,rename]=useState(m.brand?.logo||''),[color,tint]=useState(m.brand?.color||0);
    const online=!state.solo,clock=career?c('小时','h'):c('秒','s');
    const mine=state.properties.filter((d:any)=>d.company===m.id&&['ready','leased','parcel'].includes(d.status)&&!d.offer&&!d.lien);
    const d=mine.find((x:any)=>x.site===chosen)||mine[0];
    const others=b.board.filter((t:any)=>!t.bot&&t.id!==m.id);
    const dest=directory?.cities?.filter((x:any)=>x.code!==state.code&&!x.stopped)||[];
    const team=(id:string)=>state.teams.find((t:any)=>t.id===id)?.name;
    const name=(plan:string)=>plan?c(...(PLANS as any)[plan].title):c('土地','Land');
    const eta=(at:number)=>Math.max(0,at-b.at)+clock;
    const tabs=[['cash',c('现金','Cash')],...(career?[['city',c('行情','Market')]]:[]),...(online?[['trade',c('交易','Trade')]]:[]),
        ['credit',c('借贷','Credit')],['profile',c('企业','Firm')],...(online?[['chat',c('聊天','Chat')]]:[]),
        ...(state.career?[['world',c('跨城','Cities')],['ai',c('接入 AI','AI access')]]:[])];
    useEffect(()=>{
        if(page!=='world')return;
        let live=true;api({type:'business_directory'}).then((result:any)=>{if(live)load(result)}).catch((e:any)=>{if(live)show(e.message)});
        return ()=>{live=false};
    },[page,m.actionRevision]);
    const field=(fallback:number)=> <label>{c('金额（万美元）','Amount ($10k)')}<input type="number" min="0.01" step=".01" value={value} placeholder={String(fallback)} onChange={e=>edit(e.target.value)}/></label>;
    const button=(id:string,label:string,data:any={},off=false)=>{
        const allowed=m.permissions.includes(id);
        const approval=m.members.length>1&&data.amount>=m.approvalThreshold;
        return <button disabled={busy||!allowed||off||m.bankrupt} title={!allowed?c('职位无权限','Role required'):label}
            onClick={()=>{if(id!=='biz_expand'||window.confirm(c('支付地价及配套费，购入全部 25 块土地？','Buy all 25 lots including utilities?')+' · '+money(data.amount)))act(id,data)}}>{approval?c('申请审批 · ','Request · '):''}{label}</button>
    };
    const cards=(pairs:any[])=> <div className="biz-grid">{pairs.map(([k,v])=><div key={k}><small>{k}</small><strong>{v}</strong></div>)}</div>;
    const row=(xs:any[],key:any)=> <tr key={key}>{xs.map((x,i)=><td key={i}>{x}</td>)}</tr>;
    const table=(cols:any[],rows:any[][])=> <div className="biz-table"><table><thead>{row(cols,'h')}</thead><tbody>{rows.map((xs,i)=>row(xs,i))}</tbody></table></div>;
    const u=state.urban||{},release=b.release;
    const stats=b.months.map((x:any)=>[x.month,x.data[plan]]).filter(([,x]:any[])=>x);
    const log=internal?m.messages:b.messages;
    const equity=m.financials?.balance?.equity||0;
    const quotes=b.mortgages.find((x:any)=>x.site===chosen)||b.mortgages[0];
    const holding=mine.filter((x:any)=>x.status==='ready'&&x.plan==='hq');
    const hq=holding.find((x:any)=>x.site===chosen)||holding[0];
    return <div className="biz">
        <nav className="biz-tabs">{tabs.map(([id,title])=><button key={id} aria-pressed={id===page} onClick={()=>{go(id);edit('');choose('');sendTo('');show('')}}>{title}</button>)}</nav>
        {error&&<p role="alert">{error}</p>}
        {page==='cash'&&<>
            {summary&&<div className="biz-box"><b>{c('离开期间','While away')} · {summary.delta}{clock}</b>
            {cards([[c('流入','In'),money(summary.received)],[c('流出','Out'),money(summary.spent)],[c('退租','Departures'),summary.departures]])}
            {(m.notices||[]).filter((n:any)=>n.at>summary.at).map((n:any,i:number)=><p key={i}>{n.text}</p>)}
            {state.logs?.filter((n:any)=>n.time>state.time-summary.delta&&n.text.includes(m.name)).slice(0,4).map((n:any,i:number)=><p key={i}>{n.text}</p>)}</div>}
            <div className="biz-title"><h3>{career?c('未来 30 天现金','30-day cash outlook'):c('现金压力测试','Cash stress test')}</h3><small>{c('万美元','USD 10k')}</small></div>
            <div className="biz-box">
                {cards([[c('期末预计','End'),money(f.balances.at(-1))],[c('最低余额','Low'),money(f.low)],[c('应还本息','Debt due'),money(f.debt)]])}
                <Curve values={[m.cash,...f.balances]}/>
                <div className="biz-line"><small>{c('现在','Now')} · {money(m.cash)}</small><small>+{f.until}{clock}</small></div>
                {m.distressSeconds>0?<strong className="biz-danger">{c('持续缺款将破产，剩余','Until insolvency if short')} {60-m.distressSeconds}{clock}</strong>:f.risk!==null?<b className="biz-danger">{c('资金缺口可能出现在','Possible shortfall in')} {f.risk}{clock}</b>:<b>{c('预计可覆盖已知支出','Projected to cover commitments')}</b>}
                {f.due&&<p>{c('最近到期','Next due')} · {f.due.at}{clock} · {money(f.due.amount)}</p>}
                <details><summary>{c('逐日余额与口径','Daily balances & assumptions')}</summary>
                <p>{c('含已签工程、风险准备、管理、维护、到期债务和下一笔在租租金。不计未成交出售、未来续租与新投标。','Includes signed jobs, contingency, overhead, upkeep, due debt and next occupied rent. Excludes unsold assets, renewals and new bids.')}</p>
                {table([c('时间','Time'),c('预计现金','Projected cash')],f.balances.map((n:number,i:number)=>[Math.min(f.until,(i+1)*24)+clock,money(n)]))}</details>
            </div>
            <div className="biz-line"><button onClick={()=>setTab('finance')}>{c('财务报表','Financial statements')}</button><button onClick={()=>go('credit')}>{c('管理借款','Manage debt')}</button></div>
            {career&&<><h3>{c('历年年报','Annual reports')}</h3>{m.annual?.length?table([c('年度','Year'),c('营收','Revenue'),c('利润','Profit'),c('现金','Cash'),c('净资产','Equity'),c('负债','Debt'),c('评级','Rating')],m.annual.map((x:any)=>[x.year,...[x.revenue,x.profit,x.cash,x.equity,x.debt].map(money),x.grade])):<p>{c('年末自动归档','First report at year end')}</p>}</>}
        </>}
        {page==='city'&&<>
            <h3>{c('城市经济','Economy')}</h3>
            {cards([[c('基准利率','Policy rate'),e.rate+'%'],[c('年通胀','Inflation'),e.inflation+'%'],[c('失业率','Unemployment'),e.unemployment+'%'],[c('净迁入','Migration'),e.migration+'%'],[c('财政指数','Public budget'),e.fiscal],[c('楼价溢价','Price premium'),e.bubble+'%']])}
            {e.crash&&<strong className="biz-danger">{c('楼市泡沫破裂','Property correction')}</strong>}
            <div className="biz-title"><h3>{c('房地产月报','Property history')}</h3><select value={plan} onChange={e=>select(e.target.value)}>{Object.keys(PLANS).map(p=><option value={p} key={p}>{name(p)}</option>)}</select></div>
            {stats.length?table([c('月','Month'),c('成交','Sales'),c('均价','Price'),c('月租','Rent'),c('空置率','Vacancy'),c('在建','Pipeline')],stats.map(([month,x]:any)=>[month,x.sales,money(x.price),money(x.rent),x.vacancy==null?'—':x.vacancy+'%',x.pipeline])):<p>{c('月底生成首份报告','First report at month end')}</p>}
            <small>{c('价格和租金单位为万美元。无样本显示 —。','Prices and rents in USD 10k. No data shown as —.')}</small>
            <h3>{c('市政投资','City investment')}</h3>
            {cards([[c('上月税收','Monthly taxes'),money(u.lastTax||0)],[c('其他行业贡献','Other industries'),money(u.otherTax||0)],[c('城市扩地','Expansion'),money(u.land||0)+(release?' / '+money(release.works):'')],[c('道路升级','Roads'),money(u.street||0)+' / '+money(40)],[c('更新储备','Renewal reserve'),money(u.renewal||0)],[c('累计补偿','Compensation paid'),money(u.compensation||0)]])}
            {u.lastRoad&&<p>{c('最近升级路段','Last upgrade')} · {u.lastRoad} · Lv.{u.roads[u.lastRoad]}</p>}
            <details><summary>{c('税款与地价规则','Taxes and land prices')}</summary>
                <p>{c('其他行业自动经营。工程回款、租售与资产成交按 2% 由市场另缴，借款与报价不计税。每月按 43%、27%、30% 分配给扩地、道路和更新。','Other sectors run automatically. The market remits 2% on contracts paid, rents and sales. Monthly shares are 43% for land, 27% for roads and 30% for renewal.')}</p>
                <p>{c('城市用储备用地，每次开放 25 块。道路每升一级，临街地价提升 6%，邻近地块提升 3%，累计最多 24%。','Each public release opens 25 reserve lots. Road upgrades add 6% to frontage and 3% nearby per level, capped at 24%.')}</p>
            </details>
            {release?<><h3>{c('企业整片开发','Private development')} · {release.sites[0]} – {release.sites.at(-1)}</h3>
            <p>{c('土地','Land')} {money(release.land)} + {c('配套','Utilities')} {money(release.works)} · {c('25 块产权全部归公司','All 25 titles belong to your company')}</p>
            <div className="biz-line">{button('biz_expand',c('购入新区','Acquire district')+' · '+money(release.price),{amount:release.price,revision:b.rings},m.cash<release.price)}</div></>:<p>{c('已达城市边界','City boundary reached')}</p>}
        </>}
        {page==='trade'&&<>
            <h3>{c('同城交易与清算','Market & liquidation')}</h3>
            {b.exchange.map((o:any)=><div className="biz-box" key={o.id}>
                <div className="biz-title"><b>{o.site||o.kind} · {o.asset?Math.round(o.condition*100)+'%':name(o.plan)}</b><b>{money(o.price)} {c('万','× $10k')}</b></div>
                <p>{team(o.owner)} · {o.forced?c('破产清算','Liquidation'):o.auction?c('竞拍','Auction'):c('一口价','Buy now')} · {eta(o.until)}</p>
                {o.owner===m.id?!o.forced&&button('biz_withdraw',c('撤单','Withdraw'),{id:o.id},!!o.bidder):o.bidder===m.id?<b>{c('已冻结出价，当前领先','Highest bid held')}</b>:button('biz_buy',(o.auction?c('出价冻结 ','Bid & hold '):c('购买 ','Buy '))+money(o.price+(o.bidder?1:0)),{id:o.id,amount:o.price+(o.bidder?1:0),site:o.site,asset:o.asset})}
            </div>)}
            {!b.exchange.length&&<p>{c('暂无挂牌，可先发布土地或物业。','No listings yet. Offer your land or building.')}</p>}
            {d&&<div className="biz-box"><h3>{c('转让给其他玩家','Sell to another player')}</h3>
                <select value={d.site} onChange={e=>{choose(e.target.value);edit('')}}>{mine.map((x:any)=><option key={x.site}>{x.site}</option>)}</select>
                {field(d.sale||d.book)}
                <div className="biz-line">{[false,true].map(auction=><span key={String(auction)}>{button('biz_offer',auction?c('竞拍 48','Auction 48')+clock:c('一口价','Fixed price'),{site:d.site,revision:d.revision,auction,amount:Number(value||d.sale||d.book)})}</span>)}</div>
                <small>{c('有人出价后不可撤单。被超价即退款，成交后租约随物业转移。','Bids lock the sale. Outbid funds return immediately. Leases transfer with title.')}</small>
            </div>}
        </>}
        {page==='credit'&&<>
            <div className="biz-title"><h3>{c('信用评级','Credit rating')} · {b.grade}</h3><button onClick={()=>setTab('finance')}>{c('银行与还款','Bank & repayment')}</button></div>
            <p>{c('杠杆、履约和违约记录影响利率、授信和公共项目准入。','Leverage, delivery and defaults affect rates, limits and public tenders.')}</p>
            {quotes?<div className="biz-box"><b>{c('物业抵押','Mortgage')}</b>
            <select value={quotes.site} onChange={e=>{choose(e.target.value);edit('')}}>{b.mortgages.map((x:any)=><option key={x.site}>{x.site}</option>)}</select>
            <p>{c('上限','Limit')} {money(quotes.limit)} · {money(quotes.rate*100)}% · {quotes.term}{clock}</p>
            {field(quotes.limit)}
            {button('biz_mortgage',c('抵押借款','Mortgage property'),{site:quotes.site,revision:quotes.revision,rate:quotes.rate,amount:Number(value||quotes.limit)})}
            <small>{c('逾期 30 个计时单位将按评估价 65% 强制处置。','After 30 ticks overdue the bank forecloses at 65% of appraisal.')}</small></div>:<p>{c('可用未挂牌、未抵押的已建物业申请贷款。','Unlisted, unencumbered buildings can secure a loan.')}</p>}
            {online&&<><h3>{c('企业借贷','Intercompany loans')}</h3>
            {b.notes.map((x:any)=><div className="biz-box" key={x.id}><b>{team(x.from)} → {team(x.to)} · {money(x.balance??x.amount)}</b><small>{x.active?c('到期','Due'):c('要约截止','Expires')} {eta(x.due??x.until)}</small>
            {x.to===m.id&&(x.active?button('biz_repay',c('还清','Repay'),{id:x.id,amount:x.balance}):button('biz_accept',c('接受借款','Accept'),{id:x.id,amount:x.amount}))}
            {!x.active&&button('biz_cancel',c('取消','Cancel'),{id:x.id})}</div>)}
            {others.length?<div className="biz-box"><select value={target||others[0].id} onChange={e=>sendTo(e.target.value)}>{others.map((x:any)=><option key={x.id} value={x.id}>{x.name} · {x.grade}</option>)}</select>
            <p>{c('到期加收 3%，提前结清免息。对方接受后放款，破产可能损失本金。','3% at maturity, free early payoff. Funded on acceptance. Default can cost principal.')} · 180{clock}</p>
            <input type="number" placeholder="5–500" value={amount} onChange={e=>borrow(e.target.value)}/>
            {button('biz_lend',c('提出借出','Offer loan'),{target:target||others[0].id,amount:+amount},!amount)}</div>:<p>{c('暂无其他玩家公司','No other player companies')}</p>}</>}
        </>}
        {page==='profile'&&<>
            <div className="biz-title"><h3>{m.name}</h3><b className="biz-mark" style={{background:colors[color]}}>{logo||m.name.slice(0,2)}</b></div>
            <div className="biz-line"><input placeholder={c('标志 · 1–3 字','Logo · 1–3 chars')} maxLength={3} value={logo} onChange={e=>rename(e.target.value)}/>
            {colors.map((v,i)=><button aria-label={v} key={v} className="biz-color" aria-pressed={color===i} style={{background:v}} onClick={()=>tint(i)}/>)}
            {button('biz_identity',c('保存','Save'),{logo,color},!logo)}</div>
            {!hq&&<p>{c('在自有地块选择「总部大楼建设」，竣工后启用。','Choose Corporate headquarters on your land. It opens at completion.')}</p>}
            {hq&&<div className="biz-line"><select value={hq.site} onChange={e=>choose(e.target.value)}>{holding.map((x:any)=><option key={x.site}>{x.site}</option>)}</select>{button('biz_hq',hq.hq?c('现总部','Current HQ'):c('设为总部','Set as HQ'),{site:hq.site,revision:hq.revision},!!hq.hq)}</div>}
            <h3>{c('净资产目标','Equity milestones')}</h3>
            {[1000,10000].map((n,i)=><div key={n}><div className="biz-line"><b>{i?c('一亿美元','$100m'):c('一千万美元','$10m')}</b><span>{m.milestones?.includes(n)?'✓':money(Math.max(0,equity/n*100))+'%'}</span></div><progress max={n} value={Math.max(0,equity)}/></div>)}
            <h3>{c('同城排行','City ranking')}</h3>
            {table(['#',c('公司','Firm'),c('净资产','Equity'),c('评级','Credit')],b.board.map((x:any,i:number)=>[i+1,(x.brand?.logo||'')+' '+x.name+(x.bot?' · BOT':''),money(x.equity),x.grade]))}
        </>}
        {page==='chat'&&<>
            <div className="biz-line">{[true,false].map(v=><button key={String(v)} aria-pressed={v===internal} onClick={()=>{privateChat(v);type('')}}>{v?c('公司内部','Company'):c('城市公开','Public city')}</button>)}</div>
            <form className="biz-line" onSubmit={async e=>{e.preventDefault();if(text.trim()&&await act('biz_chat',{text,private:internal}))type('')}}>
                <input value={text} onChange={e=>type(e.target.value)} maxLength={180} placeholder={internal?c('发给同事','Message teammates'):c('全城可见','Visible to all companies')}/><button className="primary" disabled={busy||!text.trim()}>{c('发送','Send')}</button>
            </form>
            {(log||[]).map((x:any,i:number)=><div key={i} className="biz-box"><small>{x.firm} · {x.member} · {b.at-x.at}{clock}</small><div>{x.text}</div></div>)}
        </>}
        {page==='world'&&<>
            <h3>{c('跨城分公司','Branches')}</h3>
            {(m.branches||[]).map((x:any)=><div className="biz-line" key={x.city}><span>{x.city} · {money(x.capital)} · {c('累计净收益','Net')} {money(x.net)}</span>{button('biz_close',c('撤回本金','Close branch'),{city:x.city,amount:x.capital})}</div>)}
            {dest.length>0&&<div className="biz-box"><select value={chosen||dest[0].code} onChange={e=>choose(e.target.value)}>{dest.map((x:any)=><option value={x.code} key={x.code}>{c(...x.name)} · {x.yield}%</option>)}</select>
                <small>{c('当地月净收益率随供需、就业和利率变化，可亏损。每城投入 20–500 万。','Monthly net return varies with the local market and can be negative. Invest 20–500 per city.')}</small>
                {field(20)}{button('biz_branch',m.branches?.some((x:any)=>x.city===(chosen||dest[0].code))?c('追加投入','Invest more'):c('设立分公司','Open branch'),{city:chosen||dest[0].code,amount:Number(value||20)})}</div>}
            <h3>{c('公开城市全球榜','Global public ranking')}</h3>
            {directory&&table(['#',c('公司','Firm'),c('城市','City'),c('净资产','Equity')],directory.leaders.map((x:any,i:number)=>[i+1,x.name+(x.bot?' · BOT':''),x.city,money(x.equity)]))}
        </>}
        {page==='ai'&&<ExternalPlay {...{api,state,c}}/>}
    </div>
}
