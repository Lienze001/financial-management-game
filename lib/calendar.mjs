// The simulation still uses 720 discrete steps per financial year. Only
// Construction Dynasty maps a step to one real hour, including time offline.
export const HOUR = 3600000;
export const isCareer = r => !!r?.career || r?.solo?.mode === 'free';

export function calendarElapsed(clock, now) {
    const running = !(clock.stopped ?? clock.paused);
    return (clock.partialMs || 0) + (running ? Math.max(0, now - (clock.calendarAt ?? now)) : 0);
}

export function setClock(clock, stopped, now) {
    clock.partialMs = calendarElapsed(clock, now);
    clock.calendarAt = Math.max(clock.calendarAt ?? now, now);
    if ('stopped' in clock) clock.stopped = stopped;
    else clock.paused = stopped;
}

// Persist the cursor and simulation together. Rollovers may replace the
// underlying save, so resolve its clock again before recording the remainder.
export function advanceCalendar(r, now, advance, rollover, limit = Infinity) {
    const clock = r.career || r.solo;
    if (clock.calendarAt == null) clock.calendarAt = now; // Legacy saves start at their saved progress.
    if (clock.stopped || clock.paused || r.phase !== 'running') return false;
    const elapsed = calendarElapsed(clock, now);
    let hours = Math.min(Math.floor(elapsed / HOUR), limit);
    if (!hours) return false;
    const remainder = elapsed - hours * HOUR;
    while (hours > 0) {
        const count = Math.min(hours, r.duration - r.time);
        advance(count);
        hours -= count;
        if (r.phase === 'finished') {
            if (r.time < r.duration || (!r.career?.world && !r.teams.some(t => !t.bot && !t.bankrupt))) break;
            rollover();
        }
    }
    const current = r.career || r.solo;
    current.calendarAt = now;
    current.partialMs = r.phase === 'finished' ? 0 : remainder;
    if (r.career) current.stopped = r.phase === 'finished';
    else current.paused = r.phase === 'finished';
    return true;
}

export function calendarProgress(clock, now = Date.now()) {
    return Math.min(59, Math.floor(calendarElapsed(clock, now) / 60000));
}

export function timeLeft(state, ticks, lang = 'zh') {
    if (!isCareer(state)) {
        const s = Math.max(0, Math.floor(ticks));
        return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    }
    const minutes = Math.max(0, Math.ceil(ticks * 60) - ((state.career || state.solo).minutes || 0));
    const d = Math.floor(minutes / 1440), h = Math.floor(minutes / 60) % 24, m = minutes % 60;
    if (d) return d + (lang === 'zh' ? '天' : 'd') + (h ? ' ' + h + 'h' : '') + (m ? ' ' + m + 'm' : '');
    return (h ? h + 'h' : '') + (m || !h ? m + (lang === 'zh' ? '分' : 'm') : '');
}
export const timeUnit = state => isCareer(state) ? 'h' : 's';

// UI copy for simulation intervals only. Real-life timers such as seat
// handovers and network status keep their own units.
export function intervalCopy(state, text) {
    if (!isCareer(state) || typeof text !== 'string') return text;
    return text.replace(/秒数/g,'小时数').replace(/秒/g,'小时')
        .replace(/(\d)\s?s\b/g,'$1h')
        .replace(/\bseconds\b/g,'hours').replace(/\bSecond\b/g,'Hour')
        .replace(/(each|every|trading|at) second\b/g,'$1 hour');
}
