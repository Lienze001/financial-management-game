import { timeLeft } from '../lib/calendar.mjs';

'use client';
import { useState } from 'react';
import { eras, choiceFees } from '../lib/solo.mjs';
import { stories } from './era-stories';
import type { Solo } from './use-solo';

const money = (x:number) => Number(x).toLocaleString('en-US', {maximumFractionDigits:2});
const clock = (n:number) => Math.floor(n/60) + ':' + String(n%60).padStart(2,'0');
const names: Record<string,string[]> = {
    free:['建筑王朝','Construction Dynasty'], multi:['不中标就破产','Bid or Bust'],
    cash:['老板，回款呢？','Cash Crunch'], story:['蓝图之外','Beyond the Blueprint']
};
const descriptions: Record<string,string[]> = {
    free:['同一张地图上各开公司，买地、竞标、互相发包。也能合伙经营或单人创业。','Run separate companies on a shared map. Bid, develop and hire your friends, or play solo.'],
    multi:['与朋友组队，和其他公司同场竞标。每家公司由 1 到 4 名玩家经营。','Compete for sealed bids with friends. Run each company solo or with up to three partners.'],
    cash:['手握 48 万美元，面对三份合同。赶在资金耗尽前，收回第一笔工程款。','Three contracts and $480,000. Get paid before you run out of working capital.']
};

function Scene({kind}:{kind:string}) {
    const [sky,sun,mid,ink] = kind === 'free' ? ['#b2d4bb','#e9fb98','#668e75','#183d35'] :
        kind === 'multi' ? ['#ffb485','#ffecb4','#be6e55','#4e3231'] : ['#a4c8de','#f0eecf','#648ca7','#17354c'];
    const id = 'windows-' + kind;
    return <svg className="mode-scene" viewBox="0 0 400 174" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
        <defs><pattern id={id} width="10" height="10" patternUnits="userSpaceOnUse"><path fill={sky} d="M1 2h5v4H1z"/></pattern></defs>
        <rect width="400" height="174" fill={sky}/>
        <circle cx={kind==='free'?304:kind==='multi'?106:227} cy={kind==='multi'?74:64} r="42" fill={sun}/>
        {[0,1,2].map(i=><path key={i} d={'M0 '+(125+i*10)+'L70 85 96 119 186 78 243 115 300 90 420 134 V180 H0Z'} fill={mid} opacity={.16+i*.12} transform={'translate('+(-i*44)+' '+(i*9)+')'}/>)}
        {Array.from({length:22},(_,i)=><rect key={i} x={i*19} y={92+(i*23%43)} width={12+i%7} height="100" fill={mid} opacity=".65"/>)}
        {kind==='free' && <g fill={ink}>
            <path d="M0 147h26v-20h62v-22h42v69H0zM245 174V91h68v83zm76 0v-49h38v49" />
            <path fill={'url(#'+id+')'} d="M251 100h56v74h-56zM37 130h45v44H37z"/>
            <path d="M137 174V77h6v97m22 0V74h5v100m28 0V77h6v97m21 0V74h5v100" />
            {[84,104,124,144,164].map(y=><rect key={y} x="132" y={y} width="103" height="6"/>)}
            <path fill="none" stroke={ink} strokeWidth="3" d="M98 130V39h10v91M54 39h211l-16-6H54zM63 32l40-22 107 22M103 12v21M217 40v21m-4 0q5 12 10 0M98 49l10 12-10 12 10 12-10 12 10 12"/>
            <path d="M50 40h31v11H50zM96 43h27v12H96z"/>
        </g>}
        {kind==='multi' && <g fill={ink}>
            <path d="M0 164h400v10H0zM0 115h400v8H0zM67 50h11v112H67zM86 50h9v112h-9zM281 32h10v132h-10zM301 32h9v132h-9zM64 54h34v6H64zm214-18h35v6h-35z"/>
            <path fill="none" stroke={ink} strokeWidth="3" d="M-5 101Q40 101 72 53 Q173 168 286 36 Q345 111 405 101M0 110Q40 101 90 53 Q203 168 306 36 Q365 111 405 110"/>
            {Array.from({length:15},(_,i)=><path key={i} stroke={ink} strokeWidth="1.7" d={'M'+(100+i*12)+' 116v-'+(12+(i-6)*(i-6)*.8)}/>)}
            <path d="M130 104h25l7 11h-32zM202 102h32v12h-32zm35 3h9l6 9h-15z"/>
            <path d="M5 151h46m-18-10h27m51 18h94m-48-16h97m67 9h66" stroke={sky} strokeWidth="2"/>
        </g>}
        {kind==='cash' && <g fill={ink}>
            <path d="M0 84h42v90H0zm49 23h68v67H49zm75-61h58v128h-58zm10-9h36v10h-36zm57 87h53v50h-53zm148-54h66v104h-66z"/>
            <path fill={'url(#'+id+')'} d="M11 89h26v81H11zM55 110h57v60H55zM130 51h47v112h-47zM346 80h43v90h-43z"/>
            <path d="M265 174V73l34-29 31 26v104zM296 45V16h4v29zM245 174v-49h25v49z"/>
            <path fill={sky} d="M274 73h3v97h-3zm9-7h3v104h-3zm10-8h3v112h-3z"/>
            <path d="M0 165H400V174H0z"/>
        </g>}
    </svg>;
}

function Summary({company,zh}:{company:any;zh:boolean}) {
    return <div className="company-snapshot"><strong>{company.name}</strong>
        <span>{zh?'现金':'Cash'} {money(company.cash)}</span><span>{zh?'负债':'Debt'} {money(company.debt)}</span>
        <span>{zh?'设备':'Equipment'} {company.assets}</span><span>{zh?'在建':'Active jobs'} {company.active}</span>
        <span>{zh?'应收':'Receivables'} {money(company.receivable)}</span><span>{zh?'能力总级数':'Skill levels'} {company.skills}</span>
    </div>;
}

export function SaveWarning({solo}:{solo:Solo}) {
    return solo.warning ? <p role="alert" className="error">{solo.zh?'本机存档不可用。请检查浏览器存储空间和权限。':'Cannot access local saves. Check browser permissions and storage.'}</p> : null;
}

export function ModeHub({solo,network}:{solo:Solo;network?:React.ReactNode}) {
    const { screen, saves, go, launch, zh } = solo;
    const lang = zh ? 0 : 1;
    const [name, setName] = useState('');
    const [fresh,setFresh] = useState(false);
    const career = saves.free;
    const useCompany = career && !career.bankrupt && !fresh;
    const company = name.trim() || (zh?'海湾建设':'Harbor Construction');
    const input = <label className="company-name">{zh?'公司名称':'Company name'}<input maxLength={16} placeholder={zh?'海湾建设':'Harbor Construction'} value={name} onChange={e=>setName(e.target.value)}/></label>;
    return <section className="mode-hub">
        <SaveWarning solo={solo}/>
        {screen==='home' ? <>
            <div className="mode-intro"><h1>Where's My Money?</h1>
                <p>{zh?'标中了，楼盖好了。钱，什么时候到账？':'You won the bid. You built it. When do you get paid?'}</p></div>
            <div className="mode-grid">{['free','multi','cash'].map(key=>
                <article key={key} className="mode-card"><Scene kind={key}/>
                    <div className="mode-copy"><span className="mode-label">{zh?names[key][1]:({free:'Solo & shared career',multi:'Online multiplayer',cash:'Solo challenge'} as any)[key]}</span>
                        <h2>{names[key][lang]}</h2><p>{descriptions[key][lang]}</p>
                        <button className="primary" onClick={()=>go(key as 'free'|'multi'|'cash')}>{zh?({free:'长期经营 · 城市大厅',multi:'进入联机大厅',cash:'挑战回款'} as any)[key]:({free:'Career & city lobby',multi:'Enter lobby',cash:'Take the challenge'} as any)[key]}</button>
                    </div>
                </article>)}</div>
        </> : <>
            <div className="mode-back"><button onClick={()=>go()}>{zh?'返回模式选择':'All modes'}</button></div>
            <div className="mode-intro"><span className="mode-label">{zh?names[screen][1]:screen==='story'?'Story mode':screen==='free'?'Solo & shared career':'Solo'}</span><h1>{names[screen][lang]}</h1>
                {screen==='story' && <p>{zh?'带着自己的公司，回到危机发生的那一年。你能带它活下来吗？':'Take your company into a crisis year. Can you keep it alive?'}</p>}</div>
        </>}
        {screen==='free'&&network}
        {(screen==='free'||screen==='cash') && <section className="panel career-entry">
            {screen==='free'&&<h2>{zh?'单人经营':'Solo career'}</h2>}
            {saves[screen] && <>
                <h2>{screen==='free'?(zh?'第 '+career.year+' 年':'Year '+career.year):'Cash Crunch'} · {saves[screen].finished?(zh?'已结算':'Finished'):screen==='free'?(zh?'第 '+(1+Math.floor(career.time/24))+' 天 / 30 天':'Day '+(1+Math.floor(career.time/24))+' / 30'):clock(saves[screen].time)}</h2>
                <Summary company={saves[screen]} zh={zh}/>
                <button className="primary" onClick={()=>launch(screen,'resume')}>{saves[screen].finished?(zh?'查看结算':'View results'):(zh?'继续经营':'Continue')}</button>
            </>}
            <h2>{screen==='free' ? (zh?'创办新公司':'Start a company') : (zh?'6 分钟，3 份合同':'6 minutes, 3 contracts')}</h2>
            <p>{screen==='free' ? (zh?'初始现金 160 万美元。现实 30 天过一年，离线照常经营。从第一天起，所有难度的项目都有机会出现。现金、团队能力、设备、债务和未结清的工程逐年延续。':'Start with $1.6M. Each year lasts 30 real days, including time offline. All contracts can appear from day one. Keep your cash, skills, equipment, debt and unfinished jobs.') :
                (zh?'初始现金 48 万美元，每笔回款额外延迟 30 秒。完工至少 2 项，实际回款达到 75 万，期末净现金不低于 48 万，且不能违约。':'Start with $480k. Payments slip by 30s. Finish 2 jobs, collect $750k and keep $480k in net cash without default.')}</p>
            <div className="start-row">{input}<button className={saves[screen]?'outline':'primary'} onClick={()=>launch(screen,'new',company)}>{screen==='free'?(zh?'创办公司':'Found company'):(zh?'开始新挑战':'New challenge')}</button></div>
        </section>}
        {(screen==='home'||screen==='free') && <button className="story-entry" onClick={()=>go('story')}>
            <span className="story-heading"><span className="mode-label">{zh?'故事模式  /  Beyond the Blueprint':'Story mode'}</span>
                <strong>{names.story[lang]}</strong><span>{zh?'把你的公司带进历史，试试能否熬过那一场危机。':'Take your own company back in time and survive a crisis.'}</span></span>
            <span className="timeline-ink">1973　2008　2020</span>
            <span className="story-cta">{zh?'选择年代':'Choose an era'}</span>
        </button>}
        {screen==='story' && <>
            <section className="panel origin">
                <h2>{zh?'选择经营的公司':'Choose your company'}</h2>
                {career && !career.bankrupt ? <>
                    <div className="mode-actions"><button className={useCompany?'primary':''} aria-pressed={!!useCompany} onClick={()=>setFresh(false)}>{zh?'带入建筑王朝公司':'Use my career company'}</button>
                    <button aria-pressed={fresh} className={fresh?'primary':''} onClick={()=>setFresh(true)}>{zh?'用新公司体验':'Use a new company'}</button></div>
                    {useCompany && <Summary company={career} zh={zh}/>}
                </> : <div className="mode-actions"><button onClick={()=>go('free')}>{zh?'前往建筑王朝创办公司':'Start a career company'}</button></div>}
                {!useCompany && <div className="start-row">{input}<span>{zh?'新公司 · 现金 160 万美元':'New company · $1.6M cash'}</span></div>}
                <p>{zh?'每个年代独立存档。带入公司会复制现有资产、团队、债务、在建合同和待收款项，未开标的报价留在原市场。故事成败不影响原公司。':'Each era has its own save. Bring assets, staff, debt, active jobs and receivables. Open bids stay behind. Your original company is untouched.'}</p>
            </section>
            <div className="mode-grid">{eras.map((year:string)=><article className="mode-card era" key={year}>
                <div className="mode-copy"><strong className="year">{year}</strong>
                    <h2>{stories[year].title[lang]}</h2>
                    <p>{stories[year].summary[lang]}</p>
                    {saves[year] && <button className="outline" onClick={()=>launch(year,'resume')}>{saves[year].finished?(zh?'查看结局':'Results'):(zh?'继续':'Continue')} · {saves[year].name}</button>}
                    <button className="primary" onClick={()=>launch(year,useCompany?'import':'new',company)}>{zh?'进入 '+year:'Start '+year}</button>
                </div></article>)}</div>
            <p>{zh?'生存目标 · 12 分钟内完工两份新合同，期末现金至少 10 万美元，权益为正，全程无新增贷款违约。历史背景下的虚构经营情境，数值为游戏设定。':'Survive 12 minutes, deliver 2 new contracts and finish with $100k cash, positive equity and no new defaults. Fictional scenarios inspired by history.'}</p>
        </>}
        <p className="save-note">{zh?'登录后自动同步单人存档，游客进度仅保存在当前浏览器。建筑王朝开表后离线继续，手动暂停才会停表。故事和回款挑战切换标签页时暂停。':'Sign in for cloud saves. Guest progress stays in this browser. Careers run offline until paused. Switching tabs pauses stories and Cash Crunch.'}</p>
    </section>;
}

const endings:Record<string,string[]> = {
    closed:['公司停业','Company closed'], default:['贷款违约，挑战失败','A loan went into default'],
    jobs:['没能完成两份新合同','Fewer than two new contracts completed'],
    receipts:['回款未达 75 万','Collections fell short of $750k'], net:['净现金低于 48 万','Net cash fell below $480k'],
    recovered:['回款成功，资金周转过关','Cash recovered'], cash:['现金储备不足 10 万','Less than $100k cash left'],
    equity:['资不抵债','Equity depleted'], survived:['艰难过冬，公司保住了','Survived with an equity loss'],
    growth:['穿越危机，守住净资产','Survived with equity intact'], year:['年度结算','Year in review']
};

export function SoloBar({state,solo}:{state:any;solo:Solo}) {
    const {zh,go,act,speed,setSpeed,launch} = solo;
    const lang = zh?0:1, s = state.solo, o = s.result, t = o.closing;
    const story = stories[s.era], end = state.phase==='finished', decision = story?.events[s.choices.length];
    const fees = (choiceFees as Record<string,number[]>)[s.era];
    const goal = story ? (zh?'新合同完工 ≥ 2 · 现金 ≥ 10 万 · 权益为正 · 无新增违约':'2 new jobs completed · $100k cash · Positive equity · No new defaults')
        : s.mode==='cash' ? (zh?'完工 ≥ 2 · 回款 ≥ 75 万 · 净现金 ≥ 48 万 · 无违约':'2 jobs · $750k receipts · $480k net cash · No default')
        : (zh?'现实 30 天过一年 · 离线继续，自动跨年，项目难度随机':'30 real days per year · Runs offline with automatic rollover and random tenders');
    return <section className="solo-bar">
        <SaveWarning solo={solo}/>
        <div className="solo-title"><div>
            <span className="mode-label">{t.name}　/　{story?names.story[lang]:s.mode==='free'?(zh?'第 '+s.year+' 年':'Year '+s.year):'Cash Crunch'}</span>
            <h1>{story?s.era+' · '+story.title[lang]:names[s.mode][lang]}</h1>
        </div>
        {!end && <div className="mode-actions">
            <strong className="solo-clock">{timeLeft(state,state.duration-state.time,zh?'zh':'en')}</strong>
            {!s.pending && <>
                <button className={s.paused?'primary':''} onClick={()=>act('pause')}>{s.paused?(zh?'开始计时':'Run clock'):(zh?'暂停':'Pause')}</button>
                {s.mode!=='free'&&[1,2,4,8].map(v=><button key={v} aria-pressed={v===speed} className={v===speed?'outline':''} onClick={()=>setSpeed(v)}>{v}×</button>)}
            </>}
        </div>}</div>
        <p>{goal}</p>
        {s.mode==='cash' && <p>{zh?'每笔回款额外延迟 30 秒。净现金扣除负债和在建预收款。':'Payments slip by 30s. Net cash excludes debt and advances.'}</p>}
        {s.era==='2008' && s.choices.length===1 && <p>{zh?'当前新标每笔回款额外延迟 55 秒。':'New payments are delayed by 55s.'}</p>}
        {s.pending ? <div className="story-beat">
            <span className="mode-label">{s.choices.length?(zh?'年中来信':'Midyear dispatch'):(zh?'开局抉择':'Opening decision')} · {zh?'时间已暂停':'Clock paused'}</span>
            <h2>{decision.scene[lang]}</h2>
            {s.era==='2008' && !s.choices.length && <p>{zh?'新标每笔回款额外延迟 55 秒。续约只影响新贷款条件。':'New payments slip by 55s. Renewal affects new borrowing only.'}</p>}
            <Summary company={t} zh={zh}/>
            <div className="mode-actions">
                <button className="primary" disabled={t.cash<fees[s.choices.length]} onClick={()=>act('choice',{paid:true})}>
                    {decision.pay[lang]} · −{fees[s.choices.length]}{zh?' 万':' × $10k'}
                </button>
                <button onClick={()=>act('choice',{paid:false})}>{decision.pass[lang]} · {zh?'不预付':'No upfront fee'}</button>
            </div>
        </div> : <>
            {s.mode!=='free' && <div className="company-snapshot">
                <strong>{zh?'已完工新合同':'New jobs done'} {o.wins} / 2</strong>
                <span>{zh?'实际回款':'Collected'} {money(o.receipts)}</span>
                <span>{zh?'净现金':'Net cash'} {money(o.netCash)}</span>
                <span>{zh?'权益':'Equity'} {money(t.equity)}</span>
                {t.defaults>s.opening.defaults && <span className="negative">{zh?'已违约':'Defaulted'}</span>}
                {!end && <span>{s.next!=null?(zh?'下一份招标 '+clock(s.next-state.time):'Next bid in '+clock(s.next-state.time)):(zh?'最后一批合同已发出':'All contracts released')}</span>}
            </div>}
            {story && <div className="decision-log">{s.choices.map((paid:boolean,i:number)=><span key={i}>{story.events[i][paid?'pay':'pass'][lang]}{paid?' (−'+fees[i]+')':''}</span>)}</div>}
            {end && <div className="story-beat" role="status">
                <h2 className={o.success?'positive':'negative'}>{endings[o.reason][lang]}</h2>
                {story && <p>{o.success?story.after[lang]:(zh?'这条时间线到此结束。你可以回到原公司，或换个决定再试一次。':'This timeline ends here. Your original company is safe.')}</p>}
                <p>{zh?'现金':'Cash'} {money(s.opening.cash)} → {money(t.cash)}　·　{zh?'最低现金':'Cash low'} {money(s.minCash)}　·　{zh?'负债':'Debt'} {money(s.opening.debt)} → {money(t.debt)}　·　{zh?'权益变动':'Equity change'} {o.delta>0?'+':''}{money(o.delta)}</p>
                <div className="mode-actions">
                    {s.mode==='free' && !t.bankrupt && <button className="primary" onClick={()=>launch('free','year')}>{zh?'进入下一年':'Next year'}</button>}
                    <button onClick={()=>go(s.mode)}>{story?(zh?'选择年代':'Choose era'):s.mode==='cash'?(zh?'重试挑战':'Play again'):(zh?'管理公司':'Manage company')}</button>
                    <button onClick={()=>go()}>{zh?'返回首页':'All modes'}</button>
                </div>
            </div>}
            {!end && <p className="solo-tip">{s.paused?(state.time===0?(zh?'首份投标会启动计时。也可以先配置公司、查看资金，再开表。':'Your first bid starts the clock. You can review finances and prepare first.'):(zh?'计时已暂停，仍可管理公司。':'Clock paused. Company controls remain available.')):(zh?'报价后等待开标，施工和验收自动进行。可暂停计时，调整报价或融资。':'Submit a bid and wait for award. Work and inspections run automatically. Pause to manage bids and financing.')}</p>}
        </>}
        {s.mode==='free' && !t.bankrupt && <button className="outline" onClick={()=>go('story')}>{zh?'带这家公司进入「蓝图之外」':'Take this company into Beyond the Blueprint'}</button>}
    </section>;
}
