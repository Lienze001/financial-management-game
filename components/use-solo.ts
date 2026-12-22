
'use client';
import {gameRead,gameWrite,player} from './player-store';
import { useEffect, useRef, useState } from 'react';
import { setClock, calendarProgress } from '../lib/calendar.mjs';
import { syncSoloCalendar, startSolo, chooseStory, stepSolo, playSolo, soloView, companySummary, eras } from '../lib/solo.mjs';

export type Screen = 'home' | 'multi' | 'free' | 'story' | 'cash';
const slot = (key: string) => 'wmm:v1:' + key;
const keyOf = (game: any) => game.solo.era || game.solo.mode;
function read(key: string) {
    const data = gameRead(slot(key));
    if (!data) return null;
    const game = JSON.parse(data);
    if (keyOf(game) !== key || !game.teams[0]?.id) throw Error('存档无法读取 / Cannot read save');
    if (key === 'free') {
        const legacy = game.solo.calendarAt == null;
        if (syncSoloCalendar(game) || legacy) gameWrite(slot(key), JSON.stringify(game));
    }
    return game;
}

export function useSolo(setState: (state:any)=>void, setError:(error:string)=>void, language:string) {
    const [screen, setScreen] = useState<Screen>('home');
    const [saves, setSaves] = useState<Record<string,any>>({});
    const [speed, setSpeed] = useState(1);
    const [warning, setWarning] = useState(false);
    const game = useRef<any>(null);
    const zh = language === 'zh';

    function refresh(event?: StorageEvent) {
        if (event && player) return;
        if (event && game.current?.solo.mode === 'free' && event.key === slot('free') && event.newValue) {
            game.current = read('free');
            render();
        }
        const next: Record<string,any> = {};
        for (const key of ['free','cash',...eras]) {
            try {
                const r = read(key);
                if (r) next[key] = { ...companySummary(r), finished:r.phase === 'finished', time:r.time, source:r.solo.fromCareer };
            } catch { setWarning(true); }
        }
        setSaves(next);
    }
    function save() {
        if (!game.current) return true;
        try {
            gameWrite(slot(keyOf(game.current)), JSON.stringify(game.current));
            setWarning(false);
            return true;
        } catch { setWarning(true); return false; }
    }
    function render() {
        if (game.current) setState(soloView(game.current));
    }
    useEffect(() => {
        refresh();
        const suspend = () => {
            if (game.current?.solo.mode === 'free') {
                if (!document.hidden) {
                    if (syncSoloCalendar(game.current)) save();
                    render();
                }
            } else if (game.current && document.hidden) {
                game.current.solo.paused = true;
                save(); render();
            }
        };
        // Career actions and completed hours save immediately. A stale
        // background tab must never overwrite them while closing.
        const hide = () => { if (game.current?.solo.mode !== 'free') save(); };
        window.addEventListener('storage', refresh);
        document.addEventListener('visibilitychange', suspend);
        window.addEventListener('pagehide', hide);
        return () => {
            window.removeEventListener('storage', refresh);
            document.removeEventListener('visibilitychange', suspend);
            window.removeEventListener('pagehide', hide);
        };
    }, []);
    useEffect(() => {
        let minute = -1;
        const timer = setInterval(() => {
            const r = game.current;
            if (!r || document.hidden || r.phase !== 'running' || r.solo.paused || r.solo.pending) return;
            try {
                if (r.solo.mode === 'free') {
                    const advanced = syncSoloCalendar(r);
                    const current = calendarProgress(r.solo);
                    if (advanced) save();
                    if (advanced || current !== minute) render();
                    minute = current;
                    return;
                }
                const before = r.time;
                stepSolo(r, speed);
                if (Math.floor(before/5) !== Math.floor(r.time/5) || r.solo.pending || r.phase === 'finished') save();
                render();
                if (r.solo.pending || r.phase === 'finished') window.scrollTo({ top:0, behavior:'smooth' });
            } catch (e:any) {
                r.solo.paused = true;
                setError(e.message);
            }
        }, 1000);
        return () => clearInterval(timer);
    }, [speed]);

    function go(page:Screen = 'home') {
        if (!save() && !confirm(zh ? '本机存储空间不足，离开会丢失未保存的进度。仍要离开吗？' : 'Cannot save here. Leave and lose unsaved progress?')) return;
        game.current = null;
        setState(null); setError(''); setScreen(page);
        refresh();
        if (page !== 'multi') history.replaceState(null, '', location.pathname);
        window.scrollTo(0,0);
    }
    function launch(key: string, how: 'resume'|'new'|'import'|'year', name = '') {
        try {
            const previous = read(key);
            if (previous && (how === 'new' || how === 'import')) {
                const msg = key === 'free' ? (zh ? '新公司会替换现有建筑王朝存档。继续吗？' : 'Replace your Construction Dynasty save?') :
                    (zh ? '将替换这次挑战的存档，建筑王朝不受影响。继续吗？' : 'Replace this challenge save? Your career stays intact.');
                if (!confirm(msg)) return;
            }
            const source = how === 'year' ? game.current || previous : how === 'import' ? read('free') : null;
            if ((how === 'year' || how === 'import') && !source) throw Error(zh ? '没有找到公司存档' : 'Company save missing');
            const mode = eras.includes(key) ? 'story' : key;
            const r:any = how === 'resume' ? previous : startSolo(mode, { era:mode === 'story' ? key : '', name, source });
            if (!r) throw Error(zh ? '没有找到存档' : 'Save missing');
            if (how !== 'resume') r.code = 'LOCAL-' + crypto.randomUUID();
            if (key !== 'free') r.solo.paused = true;
            const v = soloView(r);
            game.current = r;
            setSpeed(1); setState(v); setError(''); save();
            window.scrollTo(0,0);
        } catch(e:any) { setError(e.message); }
    }
    function act(type:string, extra:any = {}) {
        const r = game.current;
        if (!r) return false;
        try {
            const now = Date.now();
            const year = r.solo.year;
            if (syncSoloCalendar(r, now)) {
                save(); render();
                if (year !== r.solo.year && type !== 'pause') throw Error(zh ? '已进入新年度，请核对后重试。' : 'A new year has begun. Check the new market and try again.');
            }
            if (type === 'pause') {
                if (r.solo.mode === 'free') setClock(r.solo, !r.solo.paused, now);
                else r.solo.paused = !r.solo.paused;
            }
            else if (type === 'choice') chooseStory(r, extra.paid);
            else {
                const next = structuredClone(r);
                playSolo(next, type, extra);
                if (type === 'bid' && !next.time && next.solo.paused) {
                    if (next.solo.mode === 'free') setClock(next.solo, false, now);
                    else next.solo.paused = false;
                }
                game.current = next;
            }
            setError(''); save(); render();
            return true;
        } catch(e:any) { setError(e.message); return false; }
    }
    return { screen, setScreen, saves, launch, go, act, speed, setSpeed, warning, zh };
}
export type Solo = ReturnType<typeof useSolo>;
