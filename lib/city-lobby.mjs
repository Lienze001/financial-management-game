import { HOUR } from './calendar.mjs';

// Player businesses have independent admission and staffing limits.
// The resident computer opponent takes no player slots.
export const CITY_COMPANIES = 12;
export const humanFirms = teams => teams.filter(t=>!t.bot);

// Project only directory fields in D1. No full room snapshots, members,
// team invites, bids or bearer-token hashes leave the database for this read.
export const cityDirectoryQuery = `
    SELECT code,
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
    ORDER BY stopped ASC, created DESC LIMIT 50`;

// The authoritative clock catches up only on an actual visit. A lobby read
// must not mutate the shared simulation or run a whole year for every city.
export function cityListing(row,now=Date.now()){
    const elapsed = (row.partialMs||0) + (row.stopped ? 0 : Math.max(0,now-(row.calendarAt??now)));
    const hours = row.hour + Math.floor(elapsed/HOUR);
    return {code:row.code, firms:row.firms, maxFirms:CITY_COMPANIES, stopped:!!row.stopped,
        year:row.year+Math.floor(hours/720), day:1+Math.floor((hours%720)/24)};
}
