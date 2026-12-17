import { timeLeft } from '../lib/calendar.mjs';
import { MAX_ROUNDS } from '../lib/retender.mjs';

export default function RetenderStatus({state,p,language}:any) {
    const zh=language==='zh',round=p.tenderRound||1;
    if(p.rebidAt!=null){
        const remaining=timeLeft(state,p.rebidAt-state.time,language);
        return <div className="estate-forecast"><strong>{zh?'流标 · 距重新招标 ':'No award · Reopens in '}{remaining}</strong>
            <p>{zh?'原地块重新发标，需重新报价。':'This site will reopen for fresh bids.'}</p></div>;
    }
    if(p.replacedBy)return <p>{zh?'本轮流标，已在原地块重新招标。':'No award. This site has been retendered.'}</p>;
    if(p.state==='unsold'&&round>=MAX_ROUNDS)return <p>{zh?'最后一轮流标，招标结束。':'Final round closed without an award.'}</p>;
    if(!p.rebidOf||p.state!=='open')return null;
    return <div className="estate-forecast"><strong>{zh?'重新招标 · 第 '+round+' 轮':'Retender · Round '+round}</strong>
        {p.myBid==null&&!p.myJointBid&&<p>{zh?'上轮报价已失效，参与本轮请重新报价。':'Previous bids have expired. Submit a new bid to enter this round.'}</p>}</div>;
}
