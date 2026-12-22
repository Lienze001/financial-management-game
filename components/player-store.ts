export const slots=['free','cash','1973','2008','2020'];
type Seat={code:string;name:string;career:boolean};
type Save={slot:string;revision:number;data:any;saved:number};
type Player={id:string;name:string;seats:Seat[];saves:Save[]};
type Entry={revision:number;value:string;dirty?:boolean;busy?:boolean;error?:string;conflict?:{revision:number;saved:number}};
export let player:Player|null=null;
export let available=true;
const entries=new Map<string,Entry>();
const rooms=new Map<string,string>();
const sessionKey='fmg-session', sharedKey='wmm:shared';
const pending=(slot:string)=>'wmm:pending:'+player!.id+':'+slot;
export const playerHeaders=():Record<string,string>=>player?{'X-WMM-Player':player.id}:{};
const notify=()=>window.dispatchEvent(new Event('wmm-sync'));

export async function account(action:string, body:object={}) {
    const r=await fetch('/api/game',{method:'POST',credentials:'same-origin',
        headers:{'Content-Type':'application/json','X-WMM-Account':action,...playerHeaders()},
        body:JSON.stringify(body),signal:AbortSignal.timeout(action==='session'?8000:20000)});
    if (r.status===413) throw Error('size');
    const result=await r.json() as {player:Player|null;error?:string;recovery?:string;revision:number;saved:number;conflict?:boolean};
    if (result.conflict) return result;
    if (!r.ok) throw Error(r.status===429?'slow':r.status===401&&player?'expired':result.error);
    return result;
}
export function restart(path=location.href) {
    try { localStorage.setItem('wmm:auth-change',crypto.randomUUID()); } catch {}
    location.replace(path);
}
export function issues() {
    return [...entries].filter(([,e])=>e.dirty);
}
function backup(slot:string, e:Entry) {
    try { localStorage.setItem(pending(slot),JSON.stringify({revision:e.revision,value:e.value})); }
    catch { /* A cloud write can still succeed without local storage. */ }
}
function discard(slot:string,value:string) {
    try {
        const key=pending(slot);
        if (JSON.parse(localStorage.getItem(key)||'null')?.value===value) localStorage.removeItem(key);
    } catch {}
}
async function flush(slot:string) {
    const e=entries.get(slot)!;
    if (e.busy || !e.dirty || e.conflict) return;
    e.busy=true; e.error=undefined;
    notify();
    const value=e.value;
    try {
        const r=await account('save',{slot,revision:e.revision,data:JSON.parse(value)});
        if (r.conflict) e.conflict={revision:r.revision,saved:r.saved};
        else {
            e.revision=r.revision;
            e.dirty=value!==e.value;
            if (e.dirty) backup(slot,e);
            else discard(slot,value);
        }
    } catch(err:any) { e.error=err.message||'network'; }
    finally { e.busy=false; notify(); }
    if (!e.error && !e.conflict && e.dirty) void flush(slot);
}
export function retry() { for (const [slot] of issues()) void flush(slot); }
export async function resolve(slot:string, useLocal:boolean) {
    const e=entries.get(slot)!;
    if (!e.conflict) return;
    if (useLocal) {
        e.revision=e.conflict.revision;
        e.conflict=undefined;
        backup(slot,e);
        await flush(slot);
    } else {
        discard(slot,e.value);
        location.reload();
    }
}
export function roomLink(code?:string|null) {
    const seat=player?.seats.find(s=>!s.career && (!code || s.code===code.toUpperCase()));
    return seat?JSON.stringify({code:seat.code,token:'@account'}):null;
}
export async function bootstrap() {
    try {
        const result=await account('session');
        if (!('player' in result)) throw Error();
        player=result.player;
    } catch { available=false; return; }
    if (!player) return;
    const shared:Record<string,unknown>={};
    for (const s of player.seats) if (s.career) shared[s.code]={...s,token:'@account'};
    rooms.set(sharedKey,JSON.stringify(shared));
    const room=roomLink();
    if (room) rooms.set(sessionKey,room);
    for (const s of player.saves) entries.set(s.slot,{revision:s.revision,value:JSON.stringify(s.data)});
    for (const slot of slots) {
        try {
            const cached=JSON.parse(localStorage.getItem(pending(slot))||'null');
            if (!cached) continue;
            if (cached.value===entries.get(slot)?.value) { discard(slot,cached.value); continue; }
            entries.set(slot,{revision:cached.revision,value:cached.value,dirty:true});
            void flush(slot);
        } catch {}
    }
}
export function gameRead(key:string) {
    if (!player) return localStorage.getItem(key);
    return key.startsWith('wmm:v1:')?entries.get(key.slice(7))?.value||null:rooms.get(key)||null;
}
export function gameWrite(key:string,value:string) {
    if (!player) return localStorage.setItem(key,value);
    if (!key.startsWith('wmm:v1:')) {
        rooms.set(key,value);
        const data=JSON.parse(value);
        const seats:Seat[]=key===sharedKey?Object.values(data):[data];
        player.seats=[...seats.map(s=>({code:s.code,name:s.name||'',career:key===sharedKey})),
            ...player.seats.filter(s=>key===sharedKey?!s.career:s.code!==data.code)];
        return;
    }
    const slot=key.slice(7);
    const e=entries.get(slot)||{revision:0,value:''};
    if (value===e.value) return;
    e.value=value; e.dirty=true;
    entries.set(slot,e);
    backup(slot,e);
    void flush(slot);
}
export function leaveRoom() {
    if (player) rooms.delete(sessionKey);
    else localStorage.removeItem(sessionKey);
}

function guest(key:string) {
    try { return JSON.parse(localStorage.getItem(key)||'null'); } catch { return null; }
}
export function localProgress() {
    const shared=guest(sharedKey)||{}, room=guest(sessionKey);
    const seats=Object.values<any>(shared).filter(s=>s?.code && s?.token).map(s=>({...s,career:true}));
    if (room?.token) seats.push({...room,career:false});
    const saves=slots.filter(slot=>guest('wmm:v1:'+slot) && !entries.has(slot));
    return {seats,saves,count:seats.length+saves.length};
}
// A guest seat is transferred only after the server proves possession.
// The solo original stays available locally. Never overwrite a cloud slot.
export async function importLocal() {
    const {seats,saves,count}=localProgress();
    let done=0;
    for (const {code,token,career} of seats) {
        try {
            await account('claim',{code,token});
            if (career) {
                const shared=guest(sharedKey)||{};
                if (shared[code]?.token===token) {
                    delete shared[code];
                    localStorage.setItem(sharedKey,JSON.stringify(shared));
                }
            } else if (guest(sessionKey)?.token===token) localStorage.removeItem(sessionKey);
            done++;
        } catch { /* Expired or transferred seats must not block other imports. */ }
    }
    for (const slot of saves) {
        try {
            const r=await account('save',{slot,data:guest('wmm:v1:'+slot),revision:0});
            if (!r.conflict) done++;
        } catch {}
    }
    return {done,count};
}
