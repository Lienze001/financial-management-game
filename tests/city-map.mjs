
import test from 'node:test';
import assert from 'node:assert/strict';
import { FULL_CATALOG } from '../lib/catalog-expanded.mjs';
import { view, newRoom, addTeam, release, action } from '../lib/game.mjs';
import { startSolo, stepSolo, playSolo, chooseStory, soloView } from '../lib/solo.mjs';
import { workKind, sectorOf, cityPlan, ringsFor, lots, lotAt, zoneFor, completion, stageOf, assignSites, projectSites, siteLabel } from '../lib/city-sites.mjs';
import { pickParcel, fitCamera, initialCamera, projection, createCity } from '../lib/city-renderer.mjs';
import { cityBase, cityBlocks, parcelGeometry } from '../lib/city-model.mjs';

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


test('land use precedes bidding for every catalog item; failed tenders do not flatten buildings',()=>{
    const all=FULL_CATALOG.map((p,i)=>({...p,id:'test'+i,state:'unsold'}));
    assignSites(all);
    assert.equal(cityPlan().filter(l=>l.use==='vacant').length,165);
    for(const p of all) {
        const l=lotAt(p.site),kind=workKind(p);
        assert.equal(l.use,kind==='new'?'vacant':kind==='bridge'?'crossing':'built');
        if(l.use==='built') assert.equal(l.type,sectorOf(p));
        assert.deepEqual(parcelGeometry(l,p),parcelGeometry(l),p.name);
    }
});
test('new construction changes after award in five distinct steps and can stop on site',()=>{
    const p=startSolo('cash').projects[0],l=lotAt(p.site);
    assert.equal(workKind(p),'new');
    assert.match(p.name,/新建工程/);
    assert.match(p.costSchedule[0].label[0],/新建工程/);
    assert.match(FULL_CATALOG.find(x=>x.catalogId===p.catalogId).name,/维护与适应性改造/);
    const heights=mesh=>Math.max(...mesh.filter((_,i)=>i%6===1));
    assert.ok(heights(parcelGeometry(l,p))<1.8);
    const stages=[100,75,50,25,0].map(remaining=>parcelGeometry(l,{...p,state:remaining?'building':'done',total:100,remaining}));
    for(let i=1;i<5;i++)assert.notDeepEqual(stages[i-1],stages[i]);
    assert.ok(heights(stages[4])>2);
    assert.ok(heights(parcelGeometry(l,{...p,state:'terminated',total:100,remaining:50}))<heights(stages[2]));
    const old=structuredClone(p);
    old.name=old.name.replace('新建工程','维护与适应性改造');
    const r=startSolo('cash');
    r.projects=[old];
    assert.match(soloView(r).projects[0].name,/新建工程/);
    assert.match(old.name,/维护与适应性改造/);
});
test('an exhausted district grows outwards without displacing an earlier site',()=>{
    const base=startSolo('cash').projects[0];
    const same=cityPlan().filter(l=>l.zone===zoneFor(base)&&l.use==='vacant');
    const remaining=Array.from({length:same.length+2},(_,i)=>({...base,site:undefined,id:'test'+i}));
    assignSites(remaining);
    assert.equal(ringsFor(remaining.map(p=>p.site)),1);
    const plan=cityPlan(1);
    assert.equal(plan.length,lots.length+64);
    assert.equal(new Set(remaining.map(p=>p.site)).size,remaining.length);
    for(const p of remaining) assert.equal(lotAt(p.site).use,'vacant');
    for(const [i,l] of lots.entries())assert.equal(l,plan[i]);
});
test('a settled building survives year-end separately from accounts and sealed bids',()=>{
    const r=startSolo('free'),job=startSolo('cash').projects[0];
    r.projects=[job];r.counter=1;r.auto=false;r.solo.paused=false;
    playSolo(r,'bid',{project:job.id,amount:42});
    stepSolo(r,r.duration);
    assert.equal(job.state,'done');
    const next=startSolo('free',{source:JSON.parse(JSON.stringify(r))});
    const asset=soloView(next).cityHistory.find(h=>h.site===job.site);
    assert.equal(asset.contractor,r.teams[0].name);
    assert.equal(asset.year,1);
    assert.equal(asset.bids,undefined);
    assert.equal(asset.receipts,undefined);
    assert.ok(!next.projects.some(p=>p.id===job.id));
    assert.ok(!next.projects.some(p=>p.site===job.site));
    assert.equal(next.teams[0].revenue,0);
    assert.deepEqual(parcelGeometry(lotAt(job.site),asset),parcelGeometry(lotAt(job.site),job));
});


test('a click on an elevated roof selects the site even outside its ground footprint',()=>{
    const lot=lots.find(l=>l.type===15);
    const data=parcelGeometry(lot),cache=new Map([[lot.site,{data}]]);
    const mark={site:lot.site,lot};
    for(const yaw of [0,.83,3,4.6]){
        const view=projection({...initialCamera,x:lot.x,z:lot.z,yaw,tilt:.51,zoom:2},900,600);
        const screen=view.at(lot.x,4.5,lot.z);
        const ground=view.ground(...screen);
        assert.ok(Math.hypot(ground[0]-lot.x,ground[1]-lot.z)>6);
        assert.equal(pickParcel(view,cache,[mark],...screen),mark);
        assert.equal(pickParcel(view,cache,[mark],10,10),undefined);
    }
});
