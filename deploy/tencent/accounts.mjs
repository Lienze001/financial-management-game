import {createHash, randomBytes, randomUUID, scrypt, timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {teamForKey} from '../../lib/team-play.mjs';
import {db} from './sqlite.mjs';

db.exec("PRAGMA foreign_keys=ON");
db.exec('CREATE TABLE IF NOT EXISTS players(id TEXT PRIMARY KEY, name TEXT NOT NULL, handle TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, verifier BLOB NOT NULL, recovery TEXT NOT NULL, created INTEGER NOT NULL)');
db.exec('CREATE TABLE IF NOT EXISTS player_sessions(hash TEXT PRIMARY KEY, player TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE, expires INTEGER NOT NULL)');
db.exec('CREATE INDEX IF NOT EXISTS session_expiry ON player_sessions(expires)');
db.exec('CREATE TABLE IF NOT EXISTS player_saves(player TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE, slot TEXT NOT NULL, revision INTEGER NOT NULL, data TEXT NOT NULL, saved INTEGER NOT NULL, PRIMARY KEY(player, slot))');
db.exec('CREATE TABLE IF NOT EXISTS player_seats(player TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE, code TEXT NOT NULL, seat TEXT NOT NULL, PRIMARY KEY(player,code), UNIQUE(code,seat))');

const hash = value=>createHash('sha256').update(value).digest('hex');
const random = (length=32)=>randomBytes(length).toString('base64url');
const secure = (process.env.GAME_ORIGIN||'').startsWith('https:');
const cookie = secure ? '__Host-wmm' : 'wmm-local';
const lifetime = 30 * 86400;
const derive = promisify(scrypt);
const attempts = new Map();
const pending = new Set();
let working = 0;
function fail(status, error) { throw Object.assign(new Error(error), {status}); }
function limit(key, max) {
    const now=Date.now();
    if (attempts.size>2048) for (const [k,v] of attempts) if (v.until<=now) attempts.delete(k);
    let counter=attempts.get(key);
    if (!counter || counter.until<=now) {
        counter={count:0,until:now+600000};
        attempts.set(key,counter);
    }
    if (++counter.count>max) fail(429,'slow');
}
function current(req) {
    const pair=(req.headers.cookie||'').split(/;\s*/).find(v=>v.startsWith(cookie+'='));
    if (!pair) return null;
    return db.prepare('SELECT p.id,p.name,s.hash FROM player_sessions s JOIN players p ON p.id=s.player WHERE s.hash=? AND s.expires>?')
        .get(hash(pair.slice(cookie.length+1)),Date.now()) || null;
}
function requirePlayer(req) {
    const user=current(req);
    if (!user || user.id!==req.headers['x-wmm-player']) fail(401,'登录已失效，请刷新后重新登录 / Sign in again');
    return user;
}
function setCookie(res, token) {
    res.setHeader('Set-Cookie',cookie+'='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+(token?lifetime:0)+(secure?'; Secure':''));
}
async function authenticate(req,res,action,b) {
    const name=typeof b.name==='string'?b.name.normalize('NFKC').trim():'';
    if (!/^[\p{L}\p{N}_-]{3,24}$/u.test(name)) fail(400,'name');
    if (typeof b.password!=='string'||b.password.length<12||b.password.length>128) fail(400,'password');
    const handle=name.toLowerCase();
    const ip=req.headers['x-real-ip']||req.socket.remoteAddress;
    limit('ip:'+ip,60);
    if (action==='register') limit('new:'+ip,12);
    else limit(action+':'+handle,12);
    if (working>=2) fail(429,'slow');
    const row=db.prepare('SELECT * FROM players WHERE handle=?').get(handle);
    const salt=action==='login' && row ? row.salt : random(16);
    let verifier;
    working++;
    try {
        verifier=await derive(b.password,salt,32,{N:32768,r:8,p:3,maxmem:64*1024*1024});
    } finally { working--; }
    const id=row?.id||randomUUID(), recovery=action==='login'?undefined:random(20);
    const token=random(), now=Date.now();
    db.exec('BEGIN IMMEDIATE');
    try {
        if (action==='register') {
            if (!db.prepare('INSERT OR IGNORE INTO players VALUES(?,?,?,?,?,?,?)').run(id,name,handle,salt,verifier,hash(recovery),now).changes) fail(409,'taken');
        } else if (action==='reset') {
            const digest=hash(String(b.recovery||'').trim());
            if (!db.prepare('UPDATE players SET salt=?,verifier=?,recovery=? WHERE id=? AND recovery=?').run(salt,verifier,hash(recovery),id,digest).changes) fail(401,'invalid');
            db.prepare('DELETE FROM player_sessions WHERE player=?').run(id);
        } else {
            if (!row || !timingSafeEqual(verifier,row.verifier) ||
                !db.prepare('SELECT 1 FROM players WHERE id=? AND salt=?').get(id,salt)) fail(401,'invalid');
            attempts.delete('login:'+handle);
        }
        const prior=current(req);
        if (prior) db.prepare('DELETE FROM player_sessions WHERE hash=?').run(prior.hash);
        db.prepare('DELETE FROM player_sessions WHERE expires<=?').run(now);
        db.prepare('INSERT INTO player_sessions VALUES(?,?,?)').run(hash(token),id,now+lifetime*1000);
        db.exec('COMMIT');
    } catch(e) { db.exec('ROLLBACK'); throw e; }
    setCookie(res,token);
    return {id,name:row?.name||name,recovery};
}

// Resolve access against the current roster. A handover removes the old
// manager's access even when another device still has a valid login.
function describe(code,seat) {
    const row=db.prepare('SELECT data,created FROM rooms WHERE code=?').get(code);
    if (!row) return;
    const room=JSON.parse(row.data);
    if (!room.career && Date.now()-row.created>7*86400000) return;
    const team=teamForKey(room,seat);
    if (team || room.host===seat) return {code,career:!!room.career,name:team?.name||'Host'};
}
function linked(id,code) {
    const entry=db.prepare('SELECT seat FROM player_seats WHERE player=? AND code=?').get(id,code);
    if (!entry) return;
    const info=describe(code,entry.seat);
    if (info) return info;
    db.prepare('DELETE FROM player_seats WHERE player=? AND code=?').run(id,code);
}
function claim(id,code,token) {
    if (!/^[A-F0-9]{8}$/.test(code)||typeof token!=='string'||!token) fail(400,'seat');
    const seat=hash(token), info=describe(code,seat);
    if (!info) fail(403,'seat');
    linked(id,code);
    db.prepare('INSERT OR IGNORE INTO player_seats VALUES(?,?,?)').run(id,code,seat);
    if (!db.prepare('SELECT 1 FROM player_seats WHERE player=? AND code=? AND seat=?').get(id,code,seat)) fail(409,'seat');
    return info;
}
function snapshot(user) {
    if (!user) return {player:null};
    const {id,name}=user;
    const seats=db.prepare('SELECT code FROM player_seats WHERE player=? ORDER BY rowid DESC').all(id)
        .map(r=>linked(id,r.code)).filter(Boolean);
    const saves=db.prepare('SELECT slot,data,revision,saved FROM player_saves WHERE player=?').all(id)
        .map(s=>({...s,data:JSON.parse(s.data)}));
    return {player:{id,name,seats,saves}};
}
function save(id,{slot,revision,data}) {
    const mode=['1973','2008','2020'].includes(slot)?'story':slot;
    if (!['free','cash','story'].includes(mode)||slot==='story'||!Number.isSafeInteger(revision)||revision<0 ||
        data?.solo?.mode!==mode || (data.solo.era||mode)!==slot || !data.teams?.[0]?.id ||
        !/^LOCAL(-|$)/.test(data.code) || data.career) fail(400,'save');
    const json=JSON.stringify(data);
    const result=revision===0
        ? db.prepare('INSERT OR IGNORE INTO player_saves VALUES(?,?,1,?,?)').run(id,slot,json,Date.now())
        : db.prepare('UPDATE player_saves SET data=?,revision=revision+1,saved=? WHERE player=? AND slot=? AND revision=?')
            .run(json,Date.now(),id,slot,revision);
    if (!result.changes) {
        const latest=db.prepare('SELECT revision,saved,data FROM player_saves WHERE player=? AND slot=?').get(id,slot);
        if (latest?.data===json) return {revision:latest.revision};
        return {conflict:true,revision:latest?.revision||0,saved:latest?.saved};
    }
    return {revision:revision+1};
}
async function account(req,res,action,b) {
    if (action==='session') return snapshot(current(req));
    if (['register','login','reset'].includes(action)) return authenticate(req,res,action,b);
    const {id,hash:session}=requirePlayer(req);
    if (action==='logout') {
        db.prepare('DELETE FROM player_sessions WHERE hash=?').run(session);
        setCookie(res,'');
        return {ok:true};
    }
    if (action==='save') return save(id,b);
    if (action==='claim') {
        if (pending.has(id+b.code)) fail(409,'seat');
        return claim(id,b.code,b.token);
    }
    fail(400,'unknown');
}

// Only the trusted server can pass the seat hash to the game handler.
// Game clients and external API keys never receive it.
export async function dispatch(req,res,body,request,post) {
    const action=req.headers['x-wmm-account'];
    const signed=req.headers['x-wmm-player'];
    if (!action && !signed && !req.headers.authorization) return post(request);
    let b;
    try { b=JSON.parse(body); } catch { fail(400,'Invalid JSON'); }
    if (!b || typeof b!=='object') fail(400,'Invalid JSON');
    if (action) {
        const data=await account(req,res,action,b);
        return Response.json(data,{status:data.conflict?409:200});
    }
    const code=String(b.code||'').trim().toUpperCase();
    if (!signed) {
        const seat=hash(req.headers.authorization.replace(/^Bearer /,''));
        if (db.prepare('SELECT 1 FROM player_seats WHERE code=? AND seat=?').get(code,seat))
            fail(403,'此席位已绑定账号，请登录 / Sign in to resume');
        return post(request);
    }
    const {id}=requirePlayer(req);
    if (req.headers.authorization || ['external_state','external_move'].includes(b.type)) fail(403,'Invalid credentials');
    const joining=['join','career_team','career_rival','career_accept'].includes(b.type);
    if (!joining && !['create','career_create'].includes(b.type)) {
        const seat=db.prepare('SELECT seat FROM player_seats WHERE player=? AND code=?').get(id,code)?.seat;
        return post(request,{seat});
    }
    const key=id+code;
    if (joining && (pending.has(key)||linked(id,code))) fail(409,'请从账号里返回原房间 / Resume from your account');
    if (joining) pending.add(key);
    try {
        const response=await post(request);
        if (response.status!==200) return response;
        const result=await response.json();
        claim(id,result.code,result.token);
        return Response.json({...result,token:'@account'});
    } finally { if (joining) pending.delete(key); }
}
