import { markets, updateDestinations } from './markets';
import { configure, connections, externalMove, externalView, context } from '../../../lib/external-play.mjs';
import { maintainWorlds, seedCity } from './worlds';
import { calendarElapsed, HOUR } from '../../../lib/calendar.mjs';
import { CITY_COMPANIES, cityListing, cityDirectoryQuery, publicCity } from '../../../lib/city-lobby.mjs';
import { lobbySummary, LOBBY_ACTIVE_MS } from '../../../lib/lobby.mjs';
import { env } from 'cloudflare:workers';
import { createCareer, joinCareer, tickCareer, playCareer } from '../../../lib/career.mjs';
import { newRoom, joinCompany, view } from '../../../lib/game.mjs';
import { teamForKey, normalizeCompanyName } from '../../../lib/team-play.mjs';
export const dynamic = 'force-dynamic';
const json = (v: unknown, status = 200) => Response.json(v, { status, headers: { 'Cache-Control': 'no-store' } });
async function digest(token: string) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)); return Array.from(new Uint8Array(b), b => b.toString(16).padStart(2, '0')).join(''); }
export async function POST(req: Request, access?: {seat?:string}) {
    try {
        if (req.headers.get('origin') && req.headers.get('origin') !== new URL(req.url).origin)
            return json({ error: '请求来源无效' }, 403);
        if (!env.DB)
            return json({ error: '游戏数据库尚未就绪' }, 503);
        const text = await req.text();
        if (text.length > 4096)
            return json({ error: '请求过长' }, 413);
        const b = JSON.parse(text);
        // Older tabs index a fixed set of labels and crash on 'listed'.
        // Project the completed building only for those clients. Never change
        // the persisted status or accept an old one-click sale as a listing.
        const snapshot=(room:any,key:string)=>{
            const data=view(room,key);
            if(b.marketVersion!==1)for(const d of data.properties){
                if(d.status==='listed')d.status='ready';
            }
            return data;
        };
        if(b.type==='estate_sell'&&b.marketVersion!==1&&b.amount==null)
            return json({error:'请刷新官网后填写挂牌价 / Refresh whereismymoney.games to list at an asking price'},409);
        let token = req.headers.get('authorization')?.replace(/^Bearer /, '') || '';
        if (b.type === 'career_lobby') {
            await maintainWorlds(env.DB,Date.now());
            const rows=await env.DB.prepare(cityDirectoryQuery).bind(CITY_COMPANIES).all();
            const now=Date.now();
            return json({cities:rows.results.map(row=>cityListing(row,now))});
        }
        if (b.type === 'lobby') {
            const now=Date.now();
            const rows=await env.DB.prepare("SELECT data FROM rooms WHERE created > ? AND json_extract(data,'$.lobbyPublic') = 1 AND json_extract(data,'$.phase') = 'lobby' AND json_extract(data,'$.lobbySeenAt') > ? ORDER BY created DESC LIMIT 50").bind(now-7*86400000,now-LOBBY_ACTIVE_MS).all<{data:string}>();
            return json({rooms:rows.results.map(row=>{try{return lobbySummary(JSON.parse(row.data),now);}catch{return null;}}).filter(Boolean)});
        }
        if (b.type === 'create'||b.type==='career_create') {
            const career=b.type==='career_create';
            const mode = b.gameMode ?? 'full';
            if (mode !== 'full')
                throw Error('未知游戏版本 / Unknown game version');
            const minutes = Number(b.minutes);
            if (!career&&![15,18,20].includes(minutes)) throw Error('时长应为15、18或20分钟 / Choose 15, 18 or 20 minutes');
            const secret = crypto.randomUUID() + crypto.randomUUID(), host = await digest(secret);
            for (let n = 0; n < 4; n++) {
                const code = crypto.randomUUID().slice(0, 8).toUpperCase();
                if(publicCity(code))continue;
                const r = career?createCareer(code,host,b.name,b.memberName,Date.now(),b.listed===true):newRoom(code, host, minutes, mode);
                r.lobbyPublic = !career&&b.lobbyPublic !== false;
                r.lobbySeenAt = Date.now();
                const result = await env.DB.prepare('INSERT OR IGNORE INTO rooms (code,data,version,created) VALUES (?,?,0,?)').bind(code, JSON.stringify(r), Date.now()).run();
                if (result.meta.changes)
                    return json({ token: secret, ...snapshot(r, host) });
            }
            throw Error('请重试创建房间');
        }
        const code = String(b.code || '').trim().toUpperCase();
        if (!/^[A-F0-9]{8}$/.test(code))
            throw Error('请输入 8 位房间码');
        const careerJoin=['career_team','career_rival','career_accept'].includes(b.type);
        const join = b.type === 'join'||careerJoin;
        let secret = join ? crypto.randomUUID() + crypto.randomUUID() : token;
        if (!secret && !access?.seat)
            return json({ error: '请先加入房间' }, 401);
        let key = (!join && access?.seat) || await digest(secret);
        let name = normalizeCompanyName(b.name);
        if (join && !careerJoin && (!name || name.length > 16))
            throw Error('公司名称需要 1–16 个字符');
        for (let n = 0; n < 12; n++) {
            const row = await env.DB.prepare('SELECT data,version,created FROM rooms WHERE code=?').bind(code).first<{data:string,version:number,created:number}>();
            if(!row&&n===0&&b.type==='career_rival'&&publicCity(code)){
                await seedCity(env.DB,code,Date.now());
                continue;
            }
            if (!row)
                return json({ error: '房间不存在，请检查房间码' }, 404);
            let r = JSON.parse(row.data);
            if(join&&!!r.career!==careerJoin)throw Error('请检查游戏模式 / Check the game mode');
            if (!r.career && Date.now() - row.created > 7 * 86400000)
                return json({ error: '房间已超过 7 天有效期' }, 410);
            if(r.gameMode && r.gameMode !== 'full')return json({error:'This room is not available in the public game / 该房间不属于公开版本'},410);
            const external=['external_state','external_move'].includes(b.type);
            const linking=['link_list','link_create','link_remove'].includes(b.type);
            if(external)context(r,key,Date.now());
            if (!join && !external && r.host !== key && !teamForKey(r, key))
                return json({ error: '凭证无效，请使用原浏览器或重新加入', seatRevoked:!!r.career }, 403);
            if(r.contextVersion==null && r.classroomVersion){r.contextVersion=r.classroomVersion;for(const p of r.projects)if(p.classroomVersion)p.contextVersion=p.classroomVersion;}
            const now=Date.now();
            if(b.type==='business_directory'&&r.career&&teamForKey(r,key))return json(await markets(env.DB));
            if(r.career&&(b.type==='biz_branch'||b.type==='approval_decide'||calendarElapsed(r.career,now)>=HOUR))
                await updateDestinations(env.DB,r);
            // Reads within the same hour do not need a database write.
            if(b.type==='state' && r.institutions?.supplyVersion===2 && r.career && r.career.calendarAt!=null &&
                calendarElapsed(r.career,now)<HOUR && !r.teams.find((t:any)=>t.id===r.career.manager)?.bankrupt)
                return json(snapshot(r,key));
            // Replay long absences in bounded transactions. Never apply a
            // command or expose a partially caught-up market to a player.
            tickCareer(r,now,48);
            if(r.career && calendarElapsed(r.career,now)>=HOUR){
                const saved=await env.DB.prepare('UPDATE rooms SET data=?,version=version+1 WHERE code=? AND version=?').bind(JSON.stringify(r),code,row.version).run();
                if(saved.meta.changes) return json({catchingUp:true},202);
                continue;
            }
            if(external||linking){
                if(linking&&b.type==='link_list')return json({connections:connections(r,key,now)});
                let response;
                if(external){
                    response=b.type==='external_state'?externalView(r,key,now):externalMove(r,key,b,now);
                    if(b.type==='external_state'&&calendarElapsed(JSON.parse(row.data).career,now)<HOUR)return json(response);
                }else{
                    const issued=b.type==='link_create'?'wmm_'+crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-',''):undefined;
                    configure(r,key,b,issued?await digest(issued):'',now);
                    response={issued,connections:connections(r,key,now)};
                }
                const saved=await env.DB.prepare('UPDATE rooms SET data=?,version=version+1 WHERE code=? AND version=?').bind(JSON.stringify(r),code,row.version).run();
                if(saved.meta.changes)return json(response);
                continue;
            }
            if(r.phase==='lobby' && key===r.host) r.lobbySeenAt=Date.now();
            if(careerJoin)joinCareer(r,key,b);
            else if (join)
                joinCompany(r, crypto.randomUUID(), key, name, b.memberName);
            else if (b.type !== 'state') {
                if (!b.requestId || typeof b.requestId !== 'string')
                    throw Error('缺少操作编号');
                let op = key + ':' + b.requestId;
                if (!r.processed.includes(op)) {
                    if (!['guide_step', 'lobby_ready'].includes(b.type) && teamForKey(r, key)?.collaborators?.length && !Number.isInteger(b.teamRevision))
                        throw Error('队友已更新公司，请刷新页面后重试 / Refresh to load the shared company state');
                    playCareer(r, key, b);
                    r.processed.push(op);
                    r.processed = r.processed.slice(-300);
                }
            }
            const result = await env.DB.prepare('UPDATE rooms SET data=?,version=version+1 WHERE code=? AND version=?').bind(JSON.stringify(r), code, row.version).run();
            if (result.meta.changes)
                return json({ ...snapshot(r, key), ...(join ? { token: secret } : {}) });
        }
        return json({ error: '操作较多，请稍后重试' }, 409);
    }
    catch (e) {
        return json({ error: e instanceof Error ? e.message : '请求失败，请重试' }, 400);
    }
}
