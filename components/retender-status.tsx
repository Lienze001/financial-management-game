import { timeLeft } from '../lib/calendar.mjs';
import { BUDGET_RAISE, MAX_ROUNDS } from '../lib/retender.mjs';

export default function RetenderStatus({state,p,language}:any) {
    const zh=language==='zh',round=p.tenderRound||1;
    if(p.rebidAt!=null){
        const remaining=timeLeft(state,p.rebidAt-state.time,language);
        return <div className="estate-forecast"><strong>{zh?'流标 · 距重新招标 ':'No award · Reopens in '}{remaining}</strong>
            <p>{zh?'重招预算将上调约 '+BUDGET_RAISE+'%，需重新报价。':'Budget will rise by about '+BUDGET_RAISE+'%. Submit a fresh bid.'}</p></div>;
    }
    if(p.replacedBy)return <p>{zh?'本轮流标，已在原地块重新招标。':'No award. This site has been retendered.'}</p>;
    if(p.developer)return p.previousCap!=null&&p.state==='open'?<p>{zh?'业主重新招标 · 上轮预算 '+p.previousCap+' 万':'Developer retender · Previous cap $'+(p.previousCap*10000).toLocaleString('en-US')}</p>:null;
    if(p.state==='unsold'&&round>=MAX_ROUNDS)return <p>{zh?'最后一轮流标，招标结束。':'Final round closed without an award.'}</p>;
    if(!p.rebidOf||p.state!=='open')return null;
    return <div className="estate-forecast"><strong>{zh?'重新招标 · 第 '+round+' 轮':'Retender · Round '+round}</strong>
        {p.budgetRaise&&<p>{zh?'预算比上轮提高约 '+p.budgetRaise+'%':'Budget up about '+p.budgetRaise+'% from the previous round'}</p>}
        {p.myBid==null&&!p.myJointBid&&<p>{zh?'上轮报价已失效，参与本轮请重新报价。':'Previous bids have expired. Submit a new bid to enter this round.'}</p>}</div>;
}
