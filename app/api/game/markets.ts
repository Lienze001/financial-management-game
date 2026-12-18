import { board } from '../../../lib/business.mjs';
import { initial } from '../../../lib/economy.mjs';
import { publicCity } from '../../../lib/city-lobby.mjs';

// Public snapshots only. Branch book value and cash always live in the
// parent room so a retry can never credit the same investment in two rooms.
export async function markets(db:D1Database){
    const rows=await db.prepare("SELECT data FROM rooms WHERE json_extract(data,'$.career.listed')=1 AND json_extract(data,'$.gameMode')='full' AND json_extract(data,'$.phase')='running'").bind().all<{data:string}>();
    const incoming=new Map<string,number>();
    const cities=rows.results.map(({data})=>{
        const r=JSON.parse(data),e=r.economy||initial,market=Object.values(r.marketMonths?.[0]?.data||{}) as any[];
        const rented=market.filter(x=>x.vacancy!=null);
        const vacancy=rented.length?rented.reduce((a,x)=>a+x.vacancy,0)/rented.length:20;
        const pipeline=market.reduce((a,x)=>a+x.pipeline,0);
        const yieldRate=Math.round(100*Math.min(2,Math.max(-2,.8+e.demand/30+e.migration/5-(e.rate-4)/10-(vacancy-20)/50-pipeline*.05)))/100;
        for(const t of r.teams)if(!t.bankrupt)for(const b of t.branches||[])incoming.set(b.city,(incoming.get(b.city)||0)+1);
        return {code:r.code,name:publicCity(r.code)?.name||[r.code,r.code],yield:yieldRate,stopped:!!r.career.stopped,
            board:board(r).map(({name,equity,brand,bot}:any)=>({name,equity,brand,bot,city:r.code}))};
    });
    return {cities:cities.map(({board,...city})=>({...city,incoming:incoming.get(city.code)||0})),
        leaders:cities.flatMap(c=>c.board).sort((a,b)=>b.equity-a.equity).slice(0,50)};
}
export async function updateDestinations(db:D1Database,r:any){
    const {cities}=await markets(db);
    r.destinations=cities.filter(c=>c.code!==r.code&&!c.stopped).map(({code,yield:rate})=>({code,yield:rate}));
    r.visiting=cities.find(c=>c.code===r.code)?.incoming||0;
}
