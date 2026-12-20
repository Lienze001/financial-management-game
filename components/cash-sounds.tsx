'use client';
import {useEffect,useRef,useState} from 'react';
import type {Screen} from './use-solo';
import {createScore, scoreFor} from '../lib/score.mjs';

type Cue='receipt'|'loan';
const names=['receipt','loan'] as const;
const labels:Record<string,string[]>={zh:['音效','开启到账提示音','试听工程回款','试听贷款到账'],en:['Sound','Enable cash alerts','Preview project receipt','Preview loan deposit'],es:['Sonido','Activar avisos de caja','Escuchar cobro de obra','Escuchar préstamo'],fr:['Son','Activer les alertes de trésorerie','Écouter un règlement','Écouter un prêt'],hi:['ध्वनि','नकदी अलर्ट चालू करें','परियोजना भुगतान सुनें','ऋण प्राप्ति सुनें']};
const musicText: Record<string,string[]> = {
    zh:['声音','背景音乐','音乐音量','音乐暂时无法播放，重新开启可重试','选择模式后自动播放'],
    en:['Audio','Music','Music volume','Music unavailable. Toggle to retry.','Plays when you select a mode'],
    fr:['Audio','Musique','Volume de la musique','Réactivez la musique pour réessayer.','Démarre en choisissant un mode'],
    es:['Audio','Música','Volumen de música','Reactiva la música para reintentar.','Se inicia al elegir un modo'],
    hi:['ध्वनि','संगीत','संगीत की आवाज़','संगीत फिर से चालू करें।','मोड चुनने पर संगीत शुरू होगा'],
};

function save(key:string, value:string) {
    try { localStorage.setItem(key,value); } catch { /* Session-only settings */ }
}

// The page survives lobby, story decision and map transitions. The settings menu
// itself moves between headers, so own audio here rather than inside that menu.
export function useGameAudio(state:any, screen:Screen, language:string) {
    const alerts = labels[language] || labels.en, copy = musicText[language] || musicText.en;
    const track = scoreFor(screen,state);
    const [enabled,setEnabled] = useState(true), [music,setMusic] = useState(true);
    const [level,setLevel] = useState(35);
    const [unavailable,setUnavailable] = useState(false), [failed,setFailed] = useState(false);
    const ctx = useRef<AudioContext|null>(null);
    const score = useRef<ReturnType<typeof createScore>|null>(null);
    const cursor = useRef({scope:'',receipt:0,loan:0});
    const cache = useRef<Partial<Record<Cue,Promise<AudioBuffer>>>>({});
    const end = useRef(0), generation = useRef(0), mute = useRef(false);
    const settings = useRef({track,music,level});

    function unlock() {
        if (document.hidden) return null;
        try {
            if (!ctx.current) {
                const audio = new AudioContext();
                ctx.current = audio;
                score.current = createScore(audio,setFailed);
                const prefs = settings.current;
                void score.current.set(prefs.track,prefs.music ? prefs.level : 0);
            }
            if (ctx.current.state !== 'running') void ctx.current.resume().catch(()=>{});
            return ctx.current;
        } catch { return null; }
    }

    async function play(cues:readonly Cue[],preview=false) {
        const audio = ctx.current, gen = generation.current;
        if (!audio || (!preview && (mute.current || audio.state!=='running'))) return;
        try {
            const buffers = await Promise.all(cues.map(c=>cache.current[c]??=(async()=>{
                try {
                    const r = await fetch('/sounds/'+c+'.wav');
                    if (!r.ok) throw Error();
                    return await audio.decodeAudioData(await r.arrayBuffer());
                } catch(e) { delete cache.current[c]; throw e; }
            })()));
            if (gen!==generation.current || document.hidden || (!preview && mute.current)) return;
            for (const buffer of buffers) {
                const src = audio.createBufferSource();
                src.buffer = buffer;
                src.connect(audio.destination);
                const when = Math.max(audio.currentTime,end.current);
                src.start(when);
                end.current = when+buffer.duration+.045;
            }
            score.current?.lowerUntil(end.current);
            if (preview) setUnavailable(false);
        } catch { if (preview) setUnavailable(true); }
    }

    useEffect(()=>{
        try {
            mute.current = localStorage.getItem('fmg-cash-muted')==='1';
            setEnabled(!mute.current);
            const saved = localStorage.getItem('wmm-music');
            setMusic(saved===null ? !mute.current : saved==='1');
            const value = localStorage.getItem('wmm-volume');
            if (value!==null && Number(value)>=0 && Number(value)<=100) setLevel(Number(value));
        } catch { /* Browser storage may be disabled */ }
        function interact() {
            if (!mute.current || settings.current.music) {
                if (!unlock() && settings.current.music) setFailed(true);
            }
        }
        function hide() {
            generation.current++;
            void ctx.current?.suspend().catch(()=>{});
        }
        function visibility() {
            if (document.hidden) hide();
            else if (ctx.current) unlock();
        }
        const events = ['pointerdown','keydown','touchend','click'];
        for (const event of events) window.addEventListener(event,interact,true);
        window.addEventListener('pagehide',hide);
        window.addEventListener('pageshow',visibility);
        document.addEventListener('visibilitychange',visibility);
        return ()=>{
            generation.current++;
            for (const event of events) window.removeEventListener(event,interact,true);
            window.removeEventListener('pagehide',hide);
            window.removeEventListener('pageshow',visibility);
            document.removeEventListener('visibilitychange',visibility);
            score.current?.stop();
            score.current = null;
            void ctx.current?.close().catch(()=>{});
            ctx.current = null;
            cache.current = {};
            end.current = 0;
        };
    },[]);

    useEffect(()=>{
        settings.current = {track,music,level};
        void score.current?.set(track,music ? level : 0);
    },[track,music,level]);

    const scope = state?.me && !state.host ? [state.code,state.round,state.me.id].join(':') : '';
    const receipt = state?.me?.cashSoundCounts?.receipt||0, loan = state?.me?.cashSoundCounts?.loan||0;
    useEffect(()=>{
        const prev = cursor.current;
        if (prev.scope!==scope) {
            generation.current++;
            cursor.current = {scope,receipt,loan};
            return;
        }
        const next = {receipt,loan};
        const cues = names.filter(c=>next[c]>prev[c]);
        cursor.current = {scope,receipt:Math.max(prev.receipt,receipt),loan:Math.max(prev.loan,loan)};
        if (scope && cues.length && !document.hidden) void play(cues);
    },[scope,receipt,loan]);

    function changeMusic(on:boolean) {
        setMusic(on);
        if (on) {
            if (!unlock()) setFailed(true);
            if (!level) { setLevel(35); save('wmm-volume','35'); }
        }
        save('wmm-music',on?'1':'0');
    }

    return <details className="cash-sound-menu">
        <summary>{copy[0]} {music && level>0 ? '♫' : enabled ? '♪' : '×'}</summary>
        <div>
            <label><input type="checkbox" checked={music && level>0} onChange={e=>changeMusic(e.target.checked)}/>{copy[1]}</label>
            <small>{track ? (language==='zh' ? track.zh : track.title) : copy[4]}</small>
            <label className="music-volume">
                <input aria-label={copy[2]} type="range" min="0" max="100" step="1" value={music ? level : 0}
                    onChange={e=>{
                        const n = Number(e.target.value);
                        if (n && !music) changeMusic(true);
                        setLevel(n);
                        save('wmm-volume',String(n));
                    }}/>
                <output>{music ? level : 0}%</output>
            </label>
            {failed && music && !!level && <small role="status">{copy[3]}</small>}
            <label><input type="checkbox" checked={enabled} onChange={e=>{
                const on = e.target.checked;
                mute.current = !on;
                generation.current++;
                setEnabled(on);
                if (on) unlock();
                save('fmg-cash-muted',on?'0':'1');
            }}/>{alerts[1]}</label>
            {names.map((c,i)=><button key={c} type="button" onClick={()=>{
                if (unlock()) void play([c],true);
                else setUnavailable(true);
            }}>{alerts[i+2]} ▷</button>)}
            {unavailable && <small role="status">{language==='zh'?'此浏览器暂时无法播放':'Audio unavailable'}</small>}
        </div>
    </details>;
}
