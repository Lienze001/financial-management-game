import { updateDestinations } from './markets';
import { calendarElapsed, HOUR } from '../../../lib/calendar.mjs';
import { PUBLIC_CITIES } from '../../../lib/city-lobby.mjs';
import { createPublicCity, tickCareer } from '../../../lib/career.mjs';

// The two server-defined worlds use stable primary keys. Concurrent lobby
// visits and deploys must never overwrite a city that already exists.
export async function seedCity(db:D1Database,code:string,now:number){
    const r=createPublicCity(code,now);
    await db.prepare('INSERT OR IGNORE INTO rooms (code,data,version,created) VALUES (?,?,0,?)')
        .bind(code,JSON.stringify(r),now).run();
}
export async function maintainWorlds(db:D1Database,now:number){
    const codes=PUBLIC_CITIES.map(city=>city.code);
    const status=await db.prepare(
        "SELECT code,json_extract(data,'$.career.world') AS world,json_extract(data,'$.career.calendarAt') AS stamp,json_extract(data,'$.career.partialMs') AS partial FROM rooms WHERE code IN ("+
        codes.map(()=>'?').join(',')+")").bind(...codes).all<{code:string,world:string,stamp:number,partial:number}>();
    for(const code of codes){
        const clock=status.results.find(c=>c.code===code);
        if(!clock)await seedCity(db,code,now);
        else if(clock.world===code&&now-clock.stamp+(clock.partial||0)>=HOUR){
            // No writes between ticks. If a player beats this snapshot, their
            // transaction performs the same catch-up and takes priority.
            const row=await db.prepare('SELECT data,version FROM rooms WHERE code=?').bind(code).first<{data:string,version:number}>();
            if(!row)continue;
            const r=JSON.parse(row.data);
            if(r.career?.world!==code||calendarElapsed(r.career,now)<HOUR)continue;
            await updateDestinations(db,r);
            tickCareer(r,now,24);
            await db.prepare('UPDATE rooms SET data=?,version=version+1 WHERE code=? AND version=?')
                .bind(JSON.stringify(r),code,row.version).run();
        }
    }
}
