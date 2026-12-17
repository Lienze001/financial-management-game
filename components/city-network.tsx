'use client';
import {useEffect, useState} from 'react';
import {Bot, ArrowRight, Building2, Check, Copy, Globe2, Link2, MapPin, RotateCw, Users} from 'lucide-react';
import {CITY_COMPANIES, humanFirms, cityName, publicCity} from '../lib/city-lobby.mjs';
import {participates} from '../lib/ownership.mjs';

type Listing={code:string,world?:string,resident?:string,offerCap?:number,firms:number,maxFirms:number,year:number,day:number,stopped:boolean};
export function CityLobby({zh,saves,select,create,enterCode}:any) {
    const c=(z:string,e:string)=>zh?z:e;
    const [cities,setCities]=useState<Listing[]>([]);
    const [status,setStatus]=useState<'loading'|'loaded'|'failed'>('loading');
    const [refresh,setRefresh]=useState(0);
    useEffect(()=>{
        const controller=new AbortController();
        let timer:ReturnType<typeof setTimeout>;
        async function poll(){
            try{
                const res=await fetch('/api/game',{method:'POST',headers:{'Content-Type':'application/json'},
                    body:JSON.stringify({type:'career_lobby'}),signal:controller.signal});
                if(!res.ok)throw Error();
                const data=await res.json() as {cities:Listing[]};
                if(!Array.isArray(data.cities))throw Error();
                if(controller.signal.aborted)return;
                setCities(data.cities);setStatus('loaded');
            }catch{
                if(!controller.signal.aborted)setStatus('failed');
            }finally{
                if(!controller.signal.aborted)timer=setTimeout(poll,30000);
            }
        }
        poll();
        return ()=>{controller.abort();clearTimeout(timer);};
    },[refresh]);
    return <section className="city-list">
        <div className="city-row">
            <h3>{c('开放入驻的城市','Open cities')}</h3>
            <button type="button" disabled={status==='loading'} onClick={()=>{setStatus('loading');setRefresh(n=>n+1);}}>
                <RotateCw size={15}/>{c('刷新','Refresh')}</button>
        </div>
        {status==='failed'?<p role="alert">{c('暂时无法加载城市，仍可凭城市码加入。','Directory unavailable. You can still use a city code.')}</p>:
        cities.length?cities.map(city=>{
            const hosted=publicCity(city.world);
            const saved=saves.find((s:any)=>s.code===city.code);
            return <article className="city-row city-item" key={city.code}>
                <div className="city-identity">
                    <div className="city-label"><Building2 size={20}/><strong>{hosted?hosted.name[zh?0:1]:city.code}</strong>
                        <small>{hosted?c('常驻','Persistent'):city.stopped?c('已暂停','Paused'):c('经营中','Running')}</small>
                        {hosted&&<span>{city.code}</span>}
                    </div>
                    {hosted&&<div className="city-resident"><Bot size={17}/>{city.resident} · {c('机器人','Bot')}
                        {city.offerCap&&<strong>{zh?'招标中 · '+city.offerCap+' 万美元':'Open tender · $'+(city.offerCap*10000).toLocaleString('en-US')}</strong>}
                    </div>}
                </div>
                <div>{c('第 '+city.year+' 年 · 第 '+city.day+' 天','Year '+city.year+' · Day '+city.day)}</div>
                <div>{city.firms}/{city.maxFirms} {c('家玩家公司','player firms')}</div>
                {saved?<a href={'/?career='+city.code}>{c('返回','Resume')} {saved.name} <ArrowRight size={16}/></a>:
                    <button className="primary" onClick={()=>select(city.code)}>{c('在这里开公司','Start a company here')}<ArrowRight size={16}/></button>}
            </article>;
        }):status==='loading'?<p role="status">{c('正在查找城市…','Finding cities…')}</p>:
            <div className="city-empty">
                <Globe2 size={30}/><div><strong>{c('暂无公开城市','No open cities yet')}</strong>
                <p>{c('创建城市并在大厅公开，或输入朋友发来的城市码。','List a new city here or enter a friend’s city code.')}</p></div>
                <button className="primary" onClick={create}>{c('创建联机城市','Create online city')}</button>
            </div>}
        <div className="city-row city-invite-line">
            <button onClick={enterCode}><Link2 size={16}/>{c('用城市码开公司','Start with a city code')}</button>
            <span>{c('无需等齐玩家，开局后也能加入。','Join at any point, even after the city starts.')}</span>
        </div>
    </section>;
}

export function CityNetwork({state,language,act,busy,visit,setTab,solo,world}:any) {
    const c=(z:string,e:string)=>language==='zh'?z:e;
    const {career,me,code}=state;
    const [copied,setCopied]=useState(false),[fallback,setFallback]=useState('');
    if(!career)return <section className="panel career-network">
        <h2>{c('当前是本机单人存档','Local solo career')}</h2>
        <p>{c('联机城市由多家公司共同经营。进入大厅后，可以创建城市或加入朋友的地图。本机公司单独保存，资产不会转入联机城市。','Create or join a shared map in the city lobby. Your solo company stays saved separately and its assets stay here.')}</p>
        <button className="primary" onClick={()=>solo.go('free')}>{c('保存并前往城市大厅','Save and open city lobby')}</button>
    </section>;
    const firms=humanFirms(state.teams);
    const companies=state.teams.filter((t:any)=>!t.bot||!t.bankrupt);
    const organizer=firms.find((t:any)=>t.id===career.manager);
    const host=career.manager===me.id&&me.permissions.includes('career_visibility')&&!me.bankrupt;
    const full=firms.length>=CITY_COMPANIES;
    async function copy(){
        const url=location.origin+'/?career='+code;
        try{await navigator.clipboard.writeText(url);setCopied(true);setFallback('');}
        catch{setFallback(url);}
    }
    return <section className="panel career-network city-network">
        <div className="network-heading"><Globe2 size={24}/><h2>{cityName(state,language)} · {code}</h2>
            <span>{c('第 '+state.round+' 年','Year '+state.round)} · {career.stopped?c('已暂停','Paused'):c('离线继续','Runs offline')}</span>
        </div>
        <p>{c('全城共用一张地图和同一个时钟。各公司独立管理资金、设备和人员，可以争购土地、竞标同一工程，也可以互相发包。','One map, one clock. Each firm manages its own money, fleet and staff. Compete for land and bids or hire each other.')}</p>
        <div className="network-invites">
            <div><Building2 size={21}/><h3>{c('邀请朋友独立开公司','Invite another company')}</h3>
                <p>{c('朋友打开同城链接，填写新公司名和昵称即可入驻。每家新公司有 160 万美元。','Friends enter a new company name and nickname to start here with $1.6M.')}</p>
                <button className="primary" onClick={copy} disabled={full}>{copied?<Check size={16}/>:<Copy size={16}/>}{full?c('公司已满','City full'):copied?c('已复制同城链接','City link copied'):c('复制同城链接','Copy city link')}</button>
                {fallback&&<input aria-label={c('同城链接','City link')} readOnly value={fallback} onFocus={e=>e.target.select()}/>}
            </div>
            <div><Users size={21}/><h3>{c('加入我的公司','Join my company')} · {me.members.length}/4</h3>
                <p>{c('想共管同一家公司，请由总经理在公司管理中发送成员邀请。','To manage this business together, the general manager sends a team invitation from Management.')}</p>
                <button onClick={()=>setTab('people')}>{c('前往公司管理','Open management')}<ArrowRight size={16}/></button>
            </div>
        </div>
        <div className="city-row city-visibility">
            <div><strong>{career.listed?c('已在城市大厅公开','Listed in city lobby'):c('仅凭同城链接或城市码入驻','Unlisted · city link or code')}</strong>
                {career.world?<p>{c('常驻城市持续计时，机器人公司不占玩家名额。','Always running. The computer company does not use a player slot.')}</p>:<p>{c('主办公司','Host')} · {organizer?.name}　{full?c('满员后自动从大厅隐藏。','Full cities are hidden.'):
                    c('公开后，所有玩家都能在此开公司。隐藏后已有的城市码仍然有效。','Listing lets anyone start a firm here. Existing codes still work after unlisting.')}</p>}
            </div>
            {host&&<button disabled={busy||(!career.listed&&full)} onClick={()=>act('career_visibility',{listed:!career.listed})}>
                {career.listed?c('从大厅隐藏','Unlist city'):c('在大厅公开','List city')}</button>}
        </div>
        {career.stopped&&<div className="city-row city-clock">
            <span>{c('城市时钟已暂停，需主办公司总经理开始计时。','Only the host general manager can start the paused city clock.')}</span>
            {host&&<button disabled={busy} className="primary" onClick={()=>act('career_clock',{stopped:false})}>{c('开始全城计时','Start city clock')}</button>}
        </div>}
        <h3>{c('同城公司','Companies in this city')} · {firms.length}/{CITY_COMPANIES} {c('家玩家公司','player firms')}</h3>
        <p>{c('选择地块编号，在地图上查看该公司的土地、工程和招标。','Select a site to see the company’s land, projects and tenders on the map.')}</p>
        {companies.map((t:any)=>{
            const sites=world.filter(({project:p}:any)=>p.property?.company===t.id||p.developer===t.id||
                p.company===t.id||p.property?.builder===t.id||participates(p,t.id));
            return <div className="city-row city-item" key={t.id}>
                <div className="city-label"><Building2 size={17}/><strong>{t.name}</strong>
                    {t.id===me.id&&<small>{c('我的公司','My company')}</small>}
                    {t.bankrupt&&<small>{c('已停业','Closed')}</small>}
                </div>
                {t.bot?<span className="city-resident"><Bot size={17}/>{c('机器人公司','Computer company')}</span>:
                    <span>{t.memberCount}/4 {c('人','players')}</span>}
                <div className="city-sites">{sites.length?sites.map(({site,project:p}:any)=>
                    <button key={site} onClick={()=>visit(site)}><MapPin size={14}/>{site}
                        {p.state==='open'?c(' · 招标中',' · Bidding'):p.state==='building'?c(' · 在建',' · Building'):''}</button>):
                    <span>{c('暂无地块或承建项目','No sites yet')}</span>}</div>
            </div>;
        })}
    </section>;
}
