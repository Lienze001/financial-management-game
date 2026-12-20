import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FULL_CATALOG} from '../lib/catalog-expanded.mjs';
import {assignSites,cityPlan,lotAt,workKind} from '../lib/city-sites.mjs';
import {streetSite,roadHeight,roadRows,trafficBlocked} from '../lib/roadworks.mjs';
import {cityTraffic,parcelGeometry} from '../lib/city-model.mjs';
import {pickParcel,projection,initialCamera} from '../lib/city-renderer.mjs';

const job=(catalogId,remaining=0)=>({catalogId,remaining,total:100,state:remaining?'building':'done'});

test('pre-existing road contracts retain their IDs, but occupy distinct street spans in the grid and every expansion belt',()=>{
    const all=FULL_CATALOG.map((p,i)=>({...p,id:'project-'+i}));
    assignSites(all);
    const addresses=all.map(p=>p.site);
    const plan=cityPlan(4), positions=new Set();
    for(const lot of plan){
        if(lot.type!==7){assert.equal(streetSite(lot),lot);continue;}
        const s=streetSite(lot);
        assert.equal(s.site,lot.site);
        assert.equal((s.x-9)%8,0);
        assert.equal(s.z%8,0);
        assert.equal(Math.abs(s.x-lot.x),4);
        assert.equal(s.z,lot.z-4);
        assert.ok(s.halfWidth<.81);
        assert.ok(s.halfLength<4);
        const key=s.x+','+s.z;
        assert.ok(!positions.has(key));
        positions.add(key);
    }
    assert.equal(positions.size,16);
    const roads=all.filter(p=>workKind(p)==='road');
    assert.equal(roads.length,12);
    for(const p of roads)assert.ok(streetSite(lotAt(p.site),p).street);
    for(const p of all.filter(p=>workKind(p)==='bridge'))assert.equal(streetSite(lotAt(p.site),p),lotAt(p.site));
    const fromSave=JSON.parse(JSON.stringify(all));assignSites(fromSave);
    assert.deepEqual(fromSave.map(p=>p.site),addresses);
});

test('tenders leave the road open, works change each quarter and halted sites retain barriers without a compactor',()=>{
    const lot=lotAt('G-12');
    for(const id of ['sector-7-0-v0','sector-7-0-v1','sector-7-2-v0']){
        for(const state of ['open','unsold'])assert.deepEqual(parcelGeometry(lot,{catalogId:id,state}),parcelGeometry(lot));
        const phases=[100,75,50,25,0].map(t=>parcelGeometry(lot,job(id,t)));
        for(const [i,data] of phases.entries()){
            assert.ok(data.every(Number.isFinite));
            if(i)assert.notDeepEqual(data,phases[i-1]);
        }
        const stopped=parcelGeometry(lot,{...job(id,50),state:'terminated'});
        assert.ok(stopped.length<phases[2].length);
        assert.ok(stopped.length>parcelGeometry(lot).length);
    }
    const paved=parcelGeometry(lot,job('sector-7-0-v0'));
    const wide=parcelGeometry(lot,job('sector-7-0-v1'));
    assert.ok(wide.length>paved.length);
});

test('the pin on the road and the completed flyover pick the contract, the former tile centre does not',()=>{
    for(const site of ['G-11','G-13','G-30','G-42']){
        cityPlan(1);
        const old=lotAt(site);
        for(const project of [{...job('sector-7-0-v0'),state:'open'},job('sector-7-2-v1'),job('sector-7-0-v1',75)]){
            const lot=streetSite(old,project);
            const item={site,lot,project},cache=new Map([[site,{data:parcelGeometry(old,project)}]]);
            for(const yaw of [0,.46,1.59,3,4.8]){
                const p=projection({...initialCamera,x:lot.x,z:lot.z,yaw,zoom:3},800,510);
                const pick=(x,y,z)=>pickParcel(p,cache,[item],...p.at(x,y,z));
                assert.equal(pick(lot.x,lot.deck+.055,lot.z),item);
                assert.equal(pick(old.x,.16,old.z),undefined);
            }
        }
    }
});

test('traffic respects work closures and follows a graded flyover after handover',()=>{
    const plan=cityPlan(1);
    for(const remaining of [100,75,50,25,0]){
        const rows=roadRows(plan,new Map([['G-11',job('sector-7-2-v0',remaining)]]));
        const site=rows.get(8).find(s=>s.site==='G-11');
        assert.equal(trafficBlocked([site],site.x,site.z,.6),remaining>0);
        assert.equal(roadHeight(3.94,site),0);
        if(!remaining)assert.ok(roadHeight(0,site)>roadHeight(2,site)&&roadHeight(2,site)>0);
        let crossed=false;
        for(let t=0;t<30;t+=.5){
            const v=cityTraffic(t,1,rows).vertices;
            for(let i=0;i<v.length;i+=6){
                if(Math.abs(v[i]-site.x)>.24||Math.abs(v[i+2]-site.z)>.55)continue;
                assert.equal(remaining,0);
                if(v[i+1]>1.22)crossed=true;
            }
        }
        assert.equal(crossed,!remaining);
    }
});

test('public setup guide identifies UTF-8 when opened as plain text or from disk',()=>{
    const buf=readFileSync(new URL('../public/external-play.txt',import.meta.url));
    assert.deepEqual([...buf.subarray(0,3)],[239,187,191]);
    const guide=new TextDecoder('utf-8',{fatal:true}).decode(buf);
    assert.match(guide,/^Where's My Money\? · 外部 AI/);
    assert.ok(guide.includes('经营中心 → 接入 AI'));
    assert.ok(guide.includes('WMM_KEY=YOUR_GAME_KEY'));
});
