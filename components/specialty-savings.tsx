'use client';
import { ALL_UPGRADES } from '../lib/upgrades.mjs';
import { translate } from '../lib/i18n.mjs';

export default function SpecialtySavings({savings,language,locked=false}:any) {
    if (!savings) return null;
    const zh=language==='zh';
    const amount=(n:number)=>n.toLocaleString('en-US',{maximumFractionDigits:2})+(zh?'万':' × $10k');
    const percent=Number((savings.rate*100).toFixed(2))+'%';
    return <div className="specialty-savings">
        <div className="desk-line"><strong>{locked?(zh?'开工时专业降本':'Savings at start'):(zh?'专业降本':'Specialty savings')}</strong>
            <b>{savings.saved>0?(zh?'省 ':'Save ')+amount(savings.saved)+' · '+percent:'0%'}</b></div>
        {savings.parts.map((part:any)=><div key={part.kind}>
            {translate((ALL_UPGRADES as any)[part.kind].name,language)} Lv.{part.level} · {zh?'要求':'Required'} Lv.{part.required}
            {part.excess>0?' · '+(zh?'超出 '+part.excess+' 级':'+'+part.excess):''}
        </div>)}
        {savings.saved>0&&<div>{zh?'专业折扣前后':'Before / after specialty savings'}　{amount(savings.before)} → {amount(savings.cost)}</div>}
        {savings.capped&&<div>{zh?'已达六折底价，继续培训不会再降低本项目成本。':'60% floor reached. Further training cannot reduce this cost.'}</div>}
    </div>;
}
