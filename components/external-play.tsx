import {useState,useEffect} from 'react';

export function ExternalPlay({state,api,c}:any){
    const [links,setLinks]=useState<any[]>([]),[issued,setIssued]=useState('');
    const [message,setMessage]=useState(''),[saving,setSaving]=useState(false);
    const [days,period]=useState(7),[limit,max]=useState(40),[reserve,floor]=useState(50);
    const [scopes,grant]=useState<string[]>([]);
    const roles=state.me.permissions||[];
    const choices=[
        ['tenders',c('投标、撤标','Bid and withdraw'),['bid']],
        ['operations',c('升级、施工、购置及调度设备','Upgrade, build, buy and dispatch equipment'),['upgrade','compliance','equipment_dispatch']],
        ['property',c('购地、建设、发标、出租','Buy land, build, tender, lease'),['land_buy','estate_build','estate_post','estate_lease']],
        ['finance',c('借还款、挂牌出售','Borrow, repay and list for sale'),['bank_borrow','bank_repay','estate_sell']]
    ] as [string,string,string[]][];
    async function send(type:string,id?:string){
        setSaving(true);setMessage('');
        try{
            const result=await api({type,id,scopes,limit,reserve,days});
            setLinks(result.connections);setIssued(result.issued||'');
        }catch(e:any){setMessage(e.message)}finally{setSaving(false)}
    }
    useEffect(()=>{void send('link_list')},[state.code,state.me.memberId]);
    async function copy(value:string){
        try{await navigator.clipboard.writeText(value);setMessage(c('已复制','Copied'))}catch{setMessage(c('请手动复制','Copy manually'))}
    }
    return <section className="biz external">
        <div className="biz-title"><h3>{c('连接自己的 AI','Connect your AI')}</h3><code>{state.code}</code></div>
        <p>{c('在你的电脑或服务器上运行。关闭游戏网页后仍可操作，模型费用由你承担。','Run on your computer or server, even with this tab closed. Your model usage is billed to you.')}</p>
        {issued?<div className="biz-box hot">
            <b>{c('游戏密钥仅显示一次','Game key shown once')}</b>
            <p>{c('只保存在你信任的客户端。不要发到聊天里。','Store in a trusted client. Never paste into chat.')}</p>
            <input readOnly aria-label="Game API key" type="password" value={issued} onFocus={e=>e.target.select()}/>
            <div className="biz-line"><button className="primary" onClick={()=>copy(issued)}>{c('复制游戏密钥','Copy game key')}</button>
            <button onClick={()=>setIssued('')}>{c('已保存，隐藏','Saved, hide')}</button></div>
        </div>:<div className="biz-box">
            <b>{scopes.length?c('允许以下操作','Allowed actions'):c('只读 · 查看公司和项目','Read only · Company & projects')}</b>
            {choices.filter(([, ,types])=>types.some(t=>roles.includes(t))).map(([id,label])=>
            <label key={id} className="biz-check"><input type="checkbox" checked={scopes.includes(id)} onChange={e=>grant(e.target.checked?[...scopes,id]:scopes.filter(x=>x!==id))}/>{label}</label>)}
            <div className="biz-grid">
                <label>{c('有效期','Expires in')}<select value={days} onChange={e=>period(+e.target.value)}>{[1,7,30].map(n=><option key={n} value={n}>{n}{c(' 天',' days')}</option>)}</select></label>
                {!!scopes.length&&<>
                    <label>{c('单笔上限（万）','Max ($10k)')}<input type="number" min="0" value={limit} onChange={e=>max(+e.target.value)}/></label>
                    <label>{c('保留现金（万）','Reserve ($10k)')}<input type="number" min="0" value={reserve} onChange={e=>floor(+e.target.value)}/></label>
                </>}
            </div>
            <small>{c('沿用本人岗位和公司审批。保留额约束当次操作，后续工程款仍会扣除。','Your role and approvals still apply. The reserve covers this move, not future costs.')}</small>
            <button className="primary" disabled={saving} onClick={()=>send('link_create')}>{scopes.length?c('授权并创建密钥','Grant access & create key'):c('创建只读密钥','Create read-only key')}</button>
        </div>}
        {message&&<p role="status">{message}</p>}
        <div className="biz-line"><a download href="/external-player.mjs">{c('下载运行脚本','Download client')}</a><a href="/external-play.txt?v=utf8" target="_blank" rel="noreferrer">{c('接入说明与 API','Setup & API')}</a></div>
        <p>{c('城市代码','City code')} <code>{state.code}</code> · POST <code>/api/game</code></p>
        {links.map(x=><div className="biz-line" key={x.id}><div><b>{x.member} · {x.id.slice(0,6)}</b><p>{x.scopes.map((s:string)=>choices.find(([id])=>id===s)?.[1]).join(' / ')||c('只读','Read only')} · {new Date(x.expires).toLocaleDateString()}</p></div>
            <button disabled={saving} onClick={()=>send('link_remove',x.id)}>{c('撤销','Revoke')}</button></div>)}
    </section>
}
