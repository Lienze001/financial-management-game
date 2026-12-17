import { HOUR } from './calendar.mjs';

// Player businesses have independent admission and staffing limits.
// The resident computer opponent takes no player slots.
export const CITY_COMPANIES = 12;
// These codes identify permanent public worlds, never a member credential.
export const PUBLIC_CITIES = [
    {code:'A17C0001',name:['南湾市','South Bay'],company:'南湾置业',zone:'D',plan:'homes',budget:48,skill:6},
    {code:'E28B0002',name:['北港市','Northport'],company:'北港建工',zone:'E',plan:'depot',budget:56,skill:8}
];
export const publicCity=code=>PUBLIC_CITIES.find(city=>city.code===code);
export const cityName=(state,lang)=>(publicCity(state?.career?.world)?.name||['云湾市','Cloud Bay'])[lang==='zh'?0:1];
export const humanFirms = teams => teams.filter(t=>!t.bot);

// Project only directory fields in D1. No full room snapshots, members,
// team invites, bids or bearer-token hashes leave the database for this read.
export const cityDirectoryQuery = `
    SELECT code,
        json_extract(data,'$.career.world') AS world,
        CASE WHEN json_extract(data,'$.career.world')=code THEN
            (SELECT json_extract(t.value,'$.name') FROM json_each(data,'$.teams') t
             WHERE json_extract(t.value,'$.bot')=1 AND coalesce(json_extract(t.value,'$.bankrupt'),0)=0 LIMIT 1)
        END AS resident,
        CASE WHEN json_extract(data,'$.career.world')=code THEN
            (SELECT json_extract(p.value,'$.limit') FROM json_each(data,'$.projects') p
             WHERE json_extract(p.value,'$.state')='open' AND json_extract(p.value,'$.developer') IN
               (SELECT json_extract(t.value,'$.id') FROM json_each(data,'$.teams') t WHERE json_extract(t.value,'$.bot')=1)
             LIMIT 1)
        END AS offerCap,
        json_extract(data,'$.round') AS year,
        json_extract(data,'$.time') AS hour,
        json_extract(data,'$.career.calendarAt') AS calendarAt,
        json_extract(data,'$.career.partialMs') AS partialMs,
        json_extract(data,'$.career.stopped') AS stopped,
        (SELECT count(*) FROM json_each(data,'$.teams') t
            WHERE coalesce(json_extract(t.value,'$.bot'),0)=0) AS firms
    FROM rooms
    WHERE json_extract(data,'$.career.listed')=1
        AND json_extract(data,'$.gameMode')='full'
        AND json_extract(data,'$.phase')='running'
        AND firms < ?
    ORDER BY world IS NULL, world ASC, stopped ASC, created DESC LIMIT 50`;

// Project the date even during a long offline replay. Show a contract only
// after the whole elapsed interval has been processed.
export function cityListing(row,now=Date.now()){
    const elapsed = (row.partialMs||0) + (row.stopped ? 0 : Math.max(0,now-(row.calendarAt??now)));
    const hours = row.hour + Math.floor(elapsed/HOUR);
    return {code:row.code,...(row.world===row.code&&publicCity(row.world)?{world:row.world,resident:row.resident,...(elapsed<HOUR&&row.offerCap?{offerCap:row.offerCap}:{})}:{}), firms:row.firms, maxFirms:CITY_COMPANIES, stopped:!!row.stopped,
        year:row.year+Math.floor(hours/720), day:1+Math.floor((hours%720)/24)};
}
