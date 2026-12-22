'use client';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {Cloud,CloudCheck,CloudOff,UserRound,X,ArrowUpRight} from 'lucide-react';
import {account,available,bootstrap,importLocal,issues,localProgress,player,resolve,restart,retry} from './player-store';

let initializing:Promise<void>|undefined;
export function PlayerGate({children}:{children:ReactNode}) {
    const [ready,setReady]=useState(false);
    useEffect(()=>{
        initializing??=bootstrap();
        initializing.then(()=>setReady(true));
        const changed=(ev:StorageEvent)=>{if(ev.key==='wmm:auth-change') location.reload();};
        const visible=(ev:PageTransitionEvent)=>{if(ev.persisted) location.reload();};
        window.addEventListener('storage',changed);
        window.addEventListener('pageshow',visible);
        window.addEventListener('online',retry);
        const timer=setInterval(()=>{if(navigator.onLine) retry();},30000);
        return ()=>{
            clearInterval(timer);
            window.removeEventListener('online',retry);
            window.removeEventListener('pageshow',visible);
            window.removeEventListener('storage',changed);
        };
    },[]);
    return ready?<>{children}</>:<div className="account-wait" role="status">Where’s My Money?</div>;
}
export function SyncStatus({zh}:{zh:boolean}) {
    const [,set]=useState(0);
    useEffect(()=>{
        const update=()=>set(n=>n+1);
        window.addEventListener('wmm-sync',update);
        return ()=>window.removeEventListener('wmm-sync',update);
    },[]);
    if (!player) return null;
    const queue=issues(), problem=queue.some(([,e])=>e.conflict||e.error);
    return <span className={'save-status'+(problem?' needs-help':'')} role="status">
        {problem?<CloudOff size={16}/>:<CloudCheck size={16}/>}
        {problem?(zh?'未同步 · 返回首页处理':'Not synced · check Home'):queue.length?(zh?'同步中…':'Syncing…'):(zh?'已同步':'Synced')}
    </span>;
}
export function AccountBar({language}:{language:string}) {
    const zh=language==='zh', t=(a:string,b:string)=>zh?a:b;
    const dialog=useRef<HTMLDialogElement>(null);
    const [mode,setMode]=useState<'register'|'login'|'reset'>('login');
    const [busy,setBusy]=useState(false),[error,setError]=useState('');
    const [recovery,setRecovery]=useState('');
    const [,set]=useState(0);
    useEffect(()=>{
        const update=()=>set(n=>n+1);
        window.addEventListener('wmm-sync',update);
        try { if (sessionStorage.getItem('wmm:open-account')) {
            sessionStorage.removeItem('wmm:open-account');
            if (player && localProgress().count) dialog.current?.showModal();
        } } catch {}
        return ()=>window.removeEventListener('wmm-sync',update);
    },[]);
    const guest=localProgress(), queue=issues();
    const login=mode==='login', reset=mode==='reset';
    const title=login?t('登录','Sign in'):reset?t('重设密码','Reset password'):t('注册账号','Create account');
    const messages:Record<string,string>={
        taken:t('用户名已被使用，请换一个。','That username is taken.'),
        name:t('用户名需要 3–24 个字，可用中文、字母、数字、短横线或下划线。','Use 3–24 letters, digits, hyphens or underscores.'),
        password:t('密码需要 12–128 个字符。','Use 12–128 characters for the password.'),
        invalid:t('用户名、密码或找回码不正确。','Check the username and password or recovery code.'),
        slow:t('尝试次数过多，请稍后再试。','Too many attempts. Try again later.'),
        size:t('存档超过 2 MB，暂时无法上传。','This save exceeds the 2 MB upload limit.'),
        expired:t('登录已过期，请重新登录原账号。','Sign in again with the same account.')
    };
    async function run(fn:()=>Promise<void>) {
        setBusy(true); setError('');
        try { await fn(); }
        catch(e:any) { setError(messages[e.message]||t('未能连接账号服务，请重试。','Cannot reach account service. Try again.')); }
        finally { setBusy(false); }
    }
    function finish() {
        try { sessionStorage.setItem('wmm:open-account','1'); } catch {}
        restart();
    }
    function select(next:typeof mode) {setMode(next); setError('');}
    function open(next:typeof mode='login') { select(next); dialog.current?.showModal(); }
    const upload=()=>run(async()=>{
        if (!confirm(t('把本机联机席位转给当前账号？以后需登录此账号才能返回。单人进度仅复制到空档位。','Transfer guest seats to this account? They will require this login. Only empty solo slots will be filled.'))) return;
        const {done,count}=await importLocal();
        if (done<count) alert(t('成功导入 '+done+' / '+count+' 项。其余可能已失效、已绑定或上传失败，原记录仍在本机。','Imported '+done+' of '+count+'. Expired, linked or failed items remain here.'));
        restart();
    });
    return <>
        <div className="account-strip">
            {player?<><button className="profile-link" onClick={()=>open()}><UserRound size={17}/>{player.name}</button>
                <SyncStatus zh={zh}/>{guest.count>0&&<button className="text-link" onClick={()=>open()}>{t('导入本机进度','Import progress')}</button>}</>
                :available?<><span><Cloud size={17}/>{t('游客 · 登录后可跨设备继续','Guest · Sign in to play across devices')}</span>
                    <button className="outline" onClick={()=>open()}>{t('登录','Sign in')}</button>
                    <button className="primary" onClick={()=>open('register')}>{t('注册','Register')}</button></>
                :<><span><CloudOff size={17}/>{t('账号服务未连接 · 当前为游客','Accounts unavailable · Guest mode')}</span>
                    <button className="outline" onClick={()=>location.reload()}>{t('重试','Retry')}</button></>}
        </div>
        {queue.map(([slot,e])=>e.conflict?<div key={slot} className="sync-alert">
            <strong>{slot} · {t('另一台设备已更新这个存档','Another device updated this save')}</strong>
            <p>{t('云端保存于 ','Cloud save from ')}{new Date(e.conflict.saved).toLocaleString()}</p>
            <button onClick={()=>{if(confirm(t('放弃本机改动并载入云端存档？','Discard local changes and load the cloud save?')))void resolve(slot,false);}}>{t('载入云端','Use cloud')}</button>
            <button className="outline" onClick={()=>{if(confirm(t('用本机进度覆盖这个云端存档？','Replace this cloud save with local progress?')))void resolve(slot,true);}}>{t('保留本机进度','Keep this version')}</button>
        </div>:e.error?<div key={slot} className="sync-alert">{slot} · {messages[e.error]||t('进度尚未上传。','Upload pending.')}
            {e.error==='expired'?<button onClick={()=>location.reload()}>{t('重新登录','Sign in again')}</button>:<button onClick={retry}>{t('重试','Retry')}</button>}
        </div>:null)}
        <dialog className="player-dialog" ref={dialog} aria-labelledby="player-heading" onCancel={e=>{if(busy||recovery)e.preventDefault();}}>
            {!recovery&&<button disabled={busy} className="dialog-x" aria-label={t('关闭','Close')} onClick={()=>dialog.current?.close()}><X size={20}/></button>}
            <div className="mode-label">Where’s My Money?</div>
            <h2 id="player-heading">{recovery?t('保存你的找回码','Save your recovery code'):player?player.name:title}</h2>
            {recovery?<><p>{t('仅显示一次。请和用户名一起存到密码管理器，忘记密码时两者都需要。重置后所有设备将退出，旧码失效。','Shown once. Store this with your username. Resetting signs out all devices and replaces the code.')}</p>
                <code>{recovery}</code>
                <button className="outline" onClick={()=>run(()=>navigator.clipboard.writeText(recovery))}>{t('复制找回码','Copy code')}</button>
                <button className="primary" onClick={finish}>{t('我已保存，继续','I saved it · Continue')}</button></>
            :player?<><p>{t('在其他设备用同一账号登录，选择对应模式继续。','Sign in on another device and choose the same mode to continue.')}</p>
                <button className="outline" disabled={!!queue.length||busy} onClick={()=>location.reload()}>{t('刷新云存档','Refresh cloud saves')}</button>
                {player.seats.map(s=><a className="account-seat" key={s.code} href={(s.career?'/?career=':'/?room=')+s.code}>{s.name} · {s.code}<ArrowUpRight size={17}/></a>)}
                {!!guest.count&&<section><strong>{t('本机游客进度','Guest progress')}</strong>
                    <p>{guest.seats.length}{t(' 个联机席位，',' online seats, ')}{guest.saves.length}{t(' 个单人存档。已有云存档不会被覆盖。本机保留单人副本。',' solo saves. Existing cloud saves stay intact. Local solo copies remain.')}</p>
                    <button className="primary" disabled={busy||!!queue.length} onClick={upload}>{t('导入本机进度','Import progress')}</button></section>}
                <button disabled={busy||queue.some(([,e])=>e.busy)} className="outline" onClick={()=>run(async()=>{
                    if (queue.length&&!confirm(t('还有未同步进度，退出可能丢失改动。继续？','Unsynced changes could be lost. Continue?'))) return;
                    await account('logout'); restart('/');
                })}>{t('退出登录','Sign out')}</button></>
            :<form key={mode} onSubmit={e=>{
                e.preventDefault();
                const data=Object.fromEntries(new FormData(e.currentTarget));
                void run(async()=>{
                    const result=await account(mode,data);
                    if (result.recovery) setRecovery(result.recovery);
                    else finish();
                });
            }}>
                <p>{reset?t('输入注册时保存的找回码。','Use your saved recovery code.'):t('单人存档和联机公司随账号同步。游客进度可在登录后导入。','Sync saves and company access. Import guest progress after signing in.')}</p>
                <label>{t('用户名','Username')}<input name="name" autoComplete="username" autoCapitalize="none" spellCheck={false} required minLength={3} maxLength={24} placeholder={t('3–24 个字符，支持中文','3–24 characters')}/></label>
                {reset&&<label>{t('找回码','Recovery code')}<input name="recovery" autoComplete="off" required/></label>}
                <label>{reset?t('新密码','New password'):t('密码','Password')}<input name="password" autoComplete={login?'current-password':'new-password'} type="password" required minLength={12} maxLength={128} placeholder={t('至少 12 个字符','At least 12 characters')}/></label>
                <button className="primary" disabled={busy} type="submit">{busy?'…':title}</button>
                <div className="account-switch"><button type="button" disabled={busy} onClick={()=>select(login?'register':'login')}>{login?t('创建账号','Create account'):t('返回登录','Back to sign in')}</button>
                {login&&<button type="button" disabled={busy} onClick={()=>select('reset')}>{t('忘记密码','Forgot password?')}</button>}</div>
            </form>}
            {error&&<p role="alert" className="needs-help">{error}</p>}
        </dialog>
    </>;
}
