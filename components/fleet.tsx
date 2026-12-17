'use client';
import { Truck } from 'lucide-react';
import { isCareer } from '../lib/calendar.mjs';
import { ratedBonus, bonus, onSite, bestMachine, buildId, equipmentLabels, recommended, upkeep } from '../lib/fleet.mjs';
import { participates } from '../lib/ownership.mjs';
import { ActionControl } from './company-access';

const pct=(n:number)=>Number((n*100).toFixed(1))+'%';
const labels=equipmentLabels as Record<string,string[]>;
const naming=(language:string)=>(kind:string)=>labels[kind]?.[language==='zh'?0:1]||kind;
export function MachineDetails({state,language,asset:e,busy,act}:any){
    if (!isCareer(state)) return null;
    const zh=language==='zh', c=(z:string,en:string)=>zh?z:en, me=state.me;
    const jobs=[...state.projects.filter((p:any)=>p.state==='building'&&participates(p,me.id)),
        ...state.properties.filter((d:any)=>d.status==='building'&&d.company===me.id)
            .map((d:any)=>({...d,id:buildId(d.site)}))];
    const current=jobs.find(j=>j.id===e.project);
    const available=jobs.filter(j=>!onSite(state,j.id));
    const move=(project:string|null)=>act('equipment_dispatch',{asset:e.id,assetRevision:e.revision,project});
    const worn=e.condition<=.2;
    return <>
        <p className="small">{labels[e.kind][zh?2:3]} · {c('效率','Speed')} +{pct(ratedBonus(e))}
            <br/>{c('每 60 小时维护费','Upkeep per 60h')} {upkeep(e,60,state.duration).toFixed(2)} {c('万','× $10k')}</p>
        {e.owner===me.id&&e.price==null&&<div className="fleet-actions">
            <strong>{current?current.site+' · +'+pct(bonus(e,current)):worn?c('达到使用年限','Worn out'):c('待命','Idle')}</strong>
            {e.project&&<ActionControl actionType="equipment_dispatch" disabled={busy} onClick={()=>move(null)}>{c('调回设备','Recall')}</ActionControl>}
            {!worn&&available.map(j=><ActionControl key={j.id} actionType="equipment_dispatch" disabled={busy}
                onClick={()=>move(j.id)}>{current?c('转派至','Move to'):c('派往','Send to')} {j.site} · +{pct(bonus(e,j))}</ActionControl>)}
            {!current&&!worn&&!available.length&&<small>{c('新工程开工时自动派机','Auto-assigned at the next start')}</small>}
        </div>}
    </>;
}

// Use the same assignment rules as the simulation for the pre-award quote.
// Estimates isolate equipment from possible future interruptions or new orders.
export function SiteEquipment({state,language,job,act,busy,setTab,preview=false}:any){
    const me=state.me;
    if (!isCareer(state)||!me||me.bankrupt) return null;
    const zh=language==='zh', c=(z:string,en:string)=>zh?z:en, name=naming(language);
    const current=preview?recommended(state,me.id,job):onSite(state,job.id);
    const fleet=(state.institutions?.equipment||[]).filter((e:any)=>e.owner===me.id&&e.price==null&&e.condition>.2);
    const hours=preview?job.duration:job.remaining;
    const boosted=Math.ceil(hours/(1+bonus(current,job)));
    const dispatch=(e:any)=>act('equipment_dispatch',{asset:e.id,assetRevision:e.revision,project:e.project===job.id?null:job.id});
    const idle=fleet.filter((e:any)=>!e.project).sort((a:any,b:any)=>bonus(b,job)-bonus(a,job));
    return <div className="site-equipment">
        <div className="desk-line"><strong><Truck size={15}/>{c('施工设备','Equipment')}</strong>
            <button type="button" onClick={()=>setTab('fleet')}>{c('设备市场','Market')} ›</button></div>
        <div>{c('推荐','Best fit')} · {name(bestMachine(job))}</div>
        {current?<><div className="desk-line"><b>{preview?c('预计派出 ','Likely '):''}{name(current.kind)} {current.id}</b>
            <b className="positive">+{pct(bonus(current,job))}</b></div>
            <div>{c('按当前效率','At current efficiency')} {Math.ceil(hours)}h → {boosted}h · {c('预计维护费 ','Upkeep ≈ ')}
                {upkeep(current,boosted,state.duration).toFixed(2)}{c('万',' × $10k')}</div>
            {!preview&&<ActionControl actionType="equipment_dispatch" disabled={busy} onClick={()=>dispatch(current)}>{c('调回设备','Recall')}</ActionControl>}
        </>:preview?<div>{c('暂无可用设备，按基础工期估算。','No available machine. Base time shown.')}</div>:
            idle.length?idle.map((e:any)=><ActionControl key={e.id} actionType="equipment_dispatch" disabled={busy} onClick={()=>dispatch(e)}>
                {c('派出','Assign')} {name(e.kind)} {e.id} · +{pct(bonus(e,job))}</ActionControl>):
            <div>{c('按基础效率施工。可在设备市场购买或调派。','Base speed. Buy or reassign a machine in the market.')}</div>}
    </div>;
}
