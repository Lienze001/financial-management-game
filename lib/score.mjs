// Seconds of music excluding the half-second of wrap on either end.
export const tracks = {
    free:  { file:'morning-ledger',  title:'Morning Ledger',  zh:'晨光账本', length:120 },
    multi: { file:'sealed-envelope', title:'Sealed Envelope', zh:'密封标书', length:96 },
    cash:  { file:'float',           title:'Float',           zh:'周转余量', length:76.8 },
    story: { file:'carbon-paper',    title:'Carbon Paper',    zh:'复写纸',  length:120 },
};

export function scoreFor(screen, state) {
    if (state?.career) return tracks.free;
    if (state?.solo) return tracks[state.solo.mode];
    if (state) return tracks.multi;
    return tracks[screen] ?? null;
}

// Match the two encodings of the same music before the seam. The overlap lives
// outside the written phrase, so the tempo stays exact even with MP3 padding.
export function loopRegion(buffer, seconds) {
    const start = Math.round(buffer.sampleRate * .5);
    const end = start + Math.round(buffer.sampleRate * seconds);
    if (buffer.length < end) throw new Error('Incomplete music file');
    const blend = Math.round(buffer.sampleRate * .09);
    for (let c = 0; c < buffer.numberOfChannels; ++c) {
        const data = buffer.getChannelData(c);
        for (let i = 1; i <= blend; ++i) {
            const w = .5 + .5 * Math.cos(Math.PI * (i-1) / (blend-1));
            data[end-i] += (data[start-i] - data[end-i]) * w;
        }
    }
    return { start: start / buffer.sampleRate, end: end / buffer.sampleRate };
}

export function createScore(ctx, onError) {
    const volume = ctx.createGain(), duck = ctx.createGain();
    volume.connect(duck).connect(ctx.destination);
    let desired = null, pending = null, current = null;

    function stop() {
        pending?.abort();
        pending = null;
        if (!current) return;
        const { source, fade } = current;
        current = null;
        const now = ctx.currentTime;
        fade.gain.cancelScheduledValues(now);
        fade.gain.setTargetAtTime(0, now, .08);
        source.stop(now + .5);
    }

    async function set(track, level) {
        volume.gain.setTargetAtTime(level * .005, ctx.currentTime, .028);
        const next = level > 0 ? track : null;
        if (desired === next) return;
        desired = next;
        stop();
        onError(false);
        if (!next) return;
        const request = pending = new AbortController();
        try {
            const r = await fetch('/sounds/' + next.file + '.mp3', {signal:request.signal});
            if (!r.ok) throw new Error('Music not found');
            const bytes = await r.arrayBuffer();
            if (request.signal.aborted) return;
            const buffer = await ctx.decodeAudioData(bytes);
            if (request.signal.aborted) return;
            const bounds = loopRegion(buffer, next.length);
            const source = ctx.createBufferSource(), fade = ctx.createGain();
            source.buffer = buffer;
            source.loop = true;
            source.loopStart = bounds.start;
            source.loopEnd = bounds.end;
            fade.gain.value = 0;
            source.connect(fade).connect(volume);
            source.onended = () => { source.disconnect(); fade.disconnect(); };
            source.start(0, bounds.start);
            fade.gain.setTargetAtTime(1, ctx.currentTime, .23);
            current = { source, fade };
            pending = null;
        } catch {
            if (!request.signal.aborted) {
                pending = null;
                onError(true);
            }
        }
    }

    function lowerUntil(end) {
        const now = ctx.currentTime;
        duck.gain.cancelScheduledValues(now);
        duck.gain.setTargetAtTime(.33, now, .018);
        duck.gain.setTargetAtTime(1, end, .21);
    }
    return { set, lowerUntil, stop };
}
