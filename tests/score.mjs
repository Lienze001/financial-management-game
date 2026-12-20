import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createScore, loopRegion, scoreFor, tracks} from '../lib/score.mjs';

test('each game mode has one score, including both kinds of career',()=>{
    assert.equal(scoreFor('home',null),null);
    assert.equal(scoreFor('home',{career:true}),tracks.free);
    assert.equal(scoreFor('multi',{phase:'lobby'}),tracks.multi);
    assert.equal(new Set(Object.values(tracks).map(t=>t.file)).size,4);
    for (const [screen,t] of Object.entries(tracks)) {
        assert.equal(scoreFor(screen,null),t);
        if (screen!=='multi') assert.equal(scoreFor('home',{solo:{mode:screen}}),t);
        const audio = readFileSync(new URL('../public/sounds/'+t.file+'.mp3',import.meta.url));
        assert.ok(audio.length >= 13000*t.length);
    }
});

function buffer(seconds=5) {
    const data = new Float32Array(1000*(seconds+1));
    return {sampleRate:1000,length:data.length,numberOfChannels:1,getChannelData:()=>data};
}

test('the last sample of the loop is the sample directly preceding the first',()=>{
    const b=buffer(), samples=b.getChannelData();
    samples.fill(.25,0,500);samples.fill(-.25,500);
    assert.deepEqual(loopRegion(b,5),{start:.5,end:5.5});
    assert.equal(samples[5499],samples[499]);
    assert.equal(samples[5410],-.25);
    assert.throws(()=>loopRegion(b,10),/Incomplete/);
});

test('keep the same track across updates and ignore a late decode when switching or muting',async t=>{
    const starts=[],stops=[],decodes=[],errors=[];
    const gain=()=>({connect:n=>n,gain:{cancelScheduledValues(){},setTargetAtTime(){}}});
    const ctx={
        currentTime:3,createGain:gain,decodeAudioData:()=>new Promise(resolve=>decodes.push(resolve)),
        createBufferSource(){return {connect:n=>n,start(){starts.push(this.loopEnd)},stop(){stops.push(this.loopEnd)}}}
    };
    t.mock.method(globalThis,'fetch',async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)}));
    const score=createScore(ctx,bad=>{if(bad)errors.push(bad)});
    const next=()=>new Promise(r=>setImmediate(r));
    const first=score.set(tracks.story,35);await next();
    const second=score.set(tracks.cash,35);await next();
    decodes[1](buffer(77));await second;
    decodes[0](buffer(120));await first;
    await score.set(tracks.cash,60);
    score.lowerUntil(5);
    assert.deepEqual(starts,[77.3]);
    assert.equal(decodes.length,2);
    assert.equal(stops.length,0);
    const third=score.set(tracks.multi,50);await next();
    await score.set(tracks.multi,0);
    decodes[2](buffer(96));await third;
    assert.deepEqual(starts,[77.3]);
    assert.deepEqual(stops,[77.3]);
    assert.deepEqual(errors,[]);
});
