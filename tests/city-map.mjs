
import test from 'node:test';
import assert from 'node:assert/strict';
import { FULL_CATALOG } from '../lib/catalog-expanded.mjs';
import { view, newRoom, addTeam, release, action } from '../lib/game.mjs';
import { startSolo, stepSolo, playSolo, chooseStory, soloView } from '../lib/solo.mjs';
import { lots, lotAt, zoneFor, completion, stageOf, assignSites, projectSites, siteLabel } from '../lib/city-sites.mjs';
import { fitCamera, initialCamera, projection, createCity } from '../lib/city-renderer.mjs';
import { cityBase, cityBlocks } from '../lib/city-model.mjs';

test('300 tenders can occupy distinct sites, including all six bridge templates',()=>{
    const all=FULL_CATALOG.map((p,i)=>({...p,id:'p'+i}));
    const old=projectSites(all);
    assert.equal(old.size,300);
    assert.equal(new Set(old.values()).size,300);
    for(const p of all){
        const l=lotAt(old.get(p.id));
        assert.equal(l.zone,zoneFor(p));
        assert.equal(l.x===0,p.catalogId.startsWith('sector-7-1-'));
        for(const lang of ['zh','en','fr','es','hi']) assert.ok(siteLabel(l.site,lang).endsWith(l.site));
    }
    assignSites(all);
    assert.deepEqual(projectSites(all.reverse()),old);
    const repeat=Array.from({length:6},(_,i)=>({...all[20],site:undefined,id:'p'+i}));
    assignSites(repeat);
    assert.equal(new Set(repeat.map(p=>p.site)).size,6);
});

test('same public address for both bidders and the host, without leaking a sealed bid',()=>{
    const r=newRoom('CITY','control');
    addTeam(r,'a','owner','North');
    addTeam(r,'b','other','South');
    r.phase='running';r.auto=false;
    r.pool=[FULL_CATALOG.findIndex(p=>p.catalogId==='sector-7-1-v0')];
    release(r);
    action(r,'owner',{type:'bid',project:'p0',amount:93},0);
    const [a,b,h]=['owner','other','control'].map(k=>view(r,k).projects[0]);
    assert.match(a.site,/^R-/);
    assert.equal(a.site,b.site);
    assert.equal(h.site,a.site);
    assert.equal(a.myBid,93);
    assert.equal(b.myBid,null);
    assert.equal(b.bids,undefined);
    assert.equal(b.offers,undefined);
    assert.equal(h.estimate,null);
});

test('legacy saves retain the same parcel after award, story import, completion and reload',()=>{
    const r=startSolo('free');
    const job=startSolo('cash').projects[0];
    r.projects=[job];
    delete job.site;
    const prior=projectSites(soloView(r).projects).get(job.id);
    r.solo.paused=false;
    playSolo(r,'bid',{project:job.id,amount:42});
    stepSolo(r,48);
    assert.equal(job.owner,'you');
    const story=startSolo('story',{source:JSON.parse(JSON.stringify(r)),era:'2008'});
    chooseStory(story,false);
    const carried=story.projects.find(p=>p.carried);
    assert.equal(carried.site,prior);
    assert.notEqual(story.projects.at(-1).site,prior);
    assert.equal(stageOf(carried),1);
    stepSolo(story,120);
    assert.equal(carried.state,'done');
    assert.equal(completion(carried),100);
    assert.equal(stageOf(carried),5);
    assert.equal(soloView(story).projects.find(p=>p.id===job.id).site,prior);
    assert.equal(job.state,'building');
});

test('projected coordinates round trip under orbit and fit into narrow and wide views',()=>{
    for (const [w,h] of [[312,315],[910,462]]) {
        const p=projection(fitCamera(lots,w,h,true),w,h);
        for(const l of lots) {
            const [x,y]=p.at(l.x,0,l.z);
            assert.ok(x>=0 && x<=w && y>=0 && y<=h);
        }
        for(const yaw of [-.7,1.6,3,6]){
            const q=projection({...initialCamera,yaw,tilt:.66,x:-11,z:9,zoom:2.3},w,h);
            const [x,z]=q.ground(...q.at(17,.2,25),.2);
            assert.ok(Math.hypot(x-17,z-25)<1e-9);
        }
    }
});

test('map geometry is finite and the software fallback draws buildings and responds to rotation',()=>{
    const all=FULL_CATALOG.map((p,i)=>({...p,id:'p'+i,state:'done'}));
    assignSites(all);
    const geometry=cityBlocks(new Map(all.map(p=>[p.site,p])));
    for(const m of [cityBase(),geometry]){
        assert.ok(m.vertices.length>50000);
        assert.equal(m.vertices.length%18,0);
        assert.ok(m.vertices.every(Number.isFinite));
    }
    let pixels;
    const ctx={createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData:img=>{pixels=new Uint32Array(img.data.buffer);}};
    const el={getContext:key=>key==='2d'?ctx:null};
    const renderer=createCity(el);
    const original=globalThis.window;
    try {
        globalThis.window={devicePixelRatio:1};
        renderer.draw(projection(initialCamera,280,165),[]);
        assert.ok(new Set(pixels).size>50);
        const first=pixels;
        renderer.draw(projection({...initialCamera,yaw:2.3},280,165),[]);
        assert.ok(first.some((c,i)=>c!==pixels[i]));
        assert.equal(pixels.filter(c=>c===0).length,0);
    } finally {
        renderer.dispose();
        if(original===undefined)delete globalThis.window;
        else globalThis.window=original;
    }
});
