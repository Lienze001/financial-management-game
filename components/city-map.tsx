'use client';
import { buildId } from '../lib/fleet.mjs';
import { isCareer, timeLeft } from '../lib/calendar.mjs';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Building2, ChevronDown, Crosshair, Expand, MapPin, Minus, Plus, RotateCcw, RotateCw, Scan, Shrink } from 'lucide-react';
import { cityLang, zonedPlan,zonedLot, ringsFor, completion, districtName, lotAt, projectSites, siteLabel } from '../lib/city-sites.mjs';
import { streetSite } from '../lib/roadworks.mjs';
import { clamp, createCity, fitCamera, initialCamera, projection } from '../lib/city-renderer.mjs';
import { members, participates } from '../lib/ownership.mjs';
import { PLANS } from '../lib/development.mjs';
import { translate } from '../lib/i18n.mjs';

const dictionary:Record<string,string[]> = {
    city:['云湾市 · 3D 地图','Cloud Bay · 3D map','Bahía Nube · Mapa 3D','Baie Nuage · Carte 3D','क्लाउड बे · 3D मानचित्र'],
    map:['地图定位','Locate','Ubicar','Localiser','स्थान देखें'],
    parcel:['待开发','Owned land','Terreno','Terrain','भूखंड'],
    land:['空地','Vacant','Solar','Terrain','खाली'],
    open:['竞标中','Open','Licitación','Ouvert','खुला'],
    building:['施工中','Building','En obra','En chantier','निर्माणाधीन'],
    done:['已完工','Completed','Completado','Achevé','पूर्ण'],
    terminated:['已终止','Terminated','Finalizado','Arrêté','समाप्त'],
    unsold:['未授标','Unawarded','Sin adjudicar','Non attribué','अनावंटित'],
    closed:['其余项目','Other','Otros','Autres','अन्य'],
    all:['所有项目','All projects','Todos','Tous','सभी परियोजनाएँ'],
    own:['我的项目','My projects','Mis proyectos','Mes projets','मेरी परियोजनाएँ'],
    heading:['选取项目','Select project','Elegir proyecto','Choisir le projet','परियोजना चुनें'],
    hint:['拖动平移 · 点地标选项目','Drag to pan · Select a pin','Arrastra y elige un sitio','Glissez et choisissez un site','खींचें और स्थान चुनें'],
    fit:['查看全部地块','Fit projects','Ver todos','Tout afficher','सभी देखें'],
    center:['定位所选工地','Center site','Centrar','Centrer','केंद्रित करें'],
    zoom:['放大','Zoom in','Acercar','Agrandir','बड़ा करें'],
    out:['缩小','Zoom out','Alejar','Réduire','छोटा करें'],
    left:['向左旋转','Rotate left','Girar a la izquierda','Tourner à gauche','बाएँ घुमाएँ'],
    right:['向右旋转','Rotate right','Girar a la derecha','Tourner à droite','दाएँ घुमाएँ'],
    hide:['收起地图','Hide map','Ocultar mapa','Masquer la carte','छिपाएँ'],
    show:['展开地图','Show map','Ver mapa','Afficher la carte','मानचित्र दिखाएँ'],
    wide:['放大地图视窗','Expand map','Ampliar mapa','Étendre la carte','मानचित्र बढ़ाएँ'],
    narrow:['恢复地图视窗','Exit large map','Reducir mapa','Réduire la carte','आकार घटाएँ'],
    tender:['查看标书','View tender','Ver oferta','Voir le marché','निविदा देखें'],
    details:['查看项目详情','Project details','Ver detalles','Détails','विवरण'],
    owner:['承建方','Contractor','Contratista','Entreprise','ठेकेदार'],
    progress:['施工进度','Progress','Progreso','Avancement','प्रगति'],
    closes:['距开标','Closes in','Cierra en','Clôture dans','शेष समय'],
    bid:['我的报价','My bid','Mi oferta','Mon offre','मेरी बोली'],
    cost:['成本估算','Est. cost','Coste estimado','Coût estimé','अनुमानित लागत'],
    empty:['没有符合条件的项目','No matching projects','Sin proyectos','Aucun projet','कोई परियोजना नहीं'],
    hold:['暂停施工','On hold','En pausa','En pause','रुका हुआ'],
    fiction:['模拟城市','Fictional city','Ciudad ficticia','Ville fictive','काल्पनिक शहर'],
    orbit:['点地图后滚轮缩放 · Shift 拖动旋转和俯仰 · 双指捏合缩放','Click then scroll to zoom · Shift + drag to orbit · Pinch to zoom','Clic y rueda para acercar · Mayús y arrastrar para girar','Clic puis molette pour zoomer · Maj et glisser pour pivoter','ज़ूम के लिए क्लिक और स्क्रॉल · घुमाने के लिए Shift और ड्रैग'],
    view:['3D 地图','3D map','Mapa 3D','Carte 3D','3D मानचित्र'],
};
const langIndex=(lang:string)=>['zh','en','es','fr','hi'].includes(lang)?cityLang(lang):1;
type Camera=typeof initialCamera;
type Mark={site:string; lot:any; project:any};
type Focus={id:string, serial:number};
const status=(p:any)=>['open','building','done','land','parcel'].includes(p.state)?p.state:'closed';
const scroll=(node:HTMLElement|null)=>node?.scrollIntoView({block:'start',behavior:'instant'});

export function useCityMap(state:any,setTab:(tab:string)=>void,language:string){
    const [focus,setFocus]=useState<Focus>({id:'',serial:0});
    const [hidden,setHidden]=useState(false);
    const sites=projectSites(state?.projects||[],state?.cityHistory,state?.properties,state);
    const l=langIndex(language);
    useEffect(()=>{setFocus({id:'',serial:0}); setHidden(false);},[state?.round,state?.code]);
    function locate(id:string){
        setTab('market');setHidden(false);
        setFocus(f=>({id,serial:f.serial+1}));
        requestAnimationFrame(()=>scroll(document.getElementById('city-map')));
    }
    function link(p:any){
        const code=sites.get(p.id);
        return code ? <button type="button" className="site-jump" onClick={()=>locate(p.id)}>
            <MapPin size={17} aria-hidden="true"/>{siteLabel(code,language)}<span>{dictionary.map[l]}</span>
        </button> : null;
    }
    const shortcut=<button type="button" className="map-shortcut" onClick={()=>locate('')}><Building2 size={18} aria-hidden="true"/>{dictionary.view[l]}</button>;
    return {focus,hidden,setHidden,link,shortcut,sites};
}
type Controller=ReturnType<typeof useCityMap>;

const landmark=(p:any)=>p?.state==='done'&&(p.property?.plan==='hq'||p.property?.hq);
function placement(items:Mark[],active:string,p:ReturnType<typeof projection>){
    const placed:{x:number,y:number,wide:number}[]=[];
    const result=new Map<string,{x:number,y:number,mini:boolean}>();
    for(const m of [...items].sort((a,b)=>Number(b.project.id===active)-Number(a.project.id===active)
        || Number(b.project.state==='open')-Number(a.project.state==='open'))) {
        const [x,y]=p.at(m.lot.x,m.lot.deck||0,m.lot.z);
        if(x<0||x>p.width||y<0||y>p.height) continue;
        const selected=m.project.id===active;
        if(m.project.state==='land'&&!selected){
            result.set(m.site,{x,y,mini:true});continue;
        }
        const tower=landmark(m.project);
        const limit=selected?67:31, left=clamp(x+(tower?Math.min(155,p.width*.29):0),limit,p.width-limit);
        const h=m.lot.street?1.3:m.project.state==='done'?6:m.project.state==='building'?2+completion(m.project)*.071:2;
        const base=Math.max(68,y-29-Math.min(p.height*.33,p.scale*h*.71));
        let mini=true;
        for(const offset of [0,-33,33,-66,66]){
            const top=base+offset;
            if(top<66 || top>p.height-24 || (top>p.height-72 && left+limit>p.width-265) || (top<75 && left-limit<68)) continue;
            if(!placed.some(r=>Math.abs(r.x-left)<r.wide+limit && Math.abs(r.y-top)<33)){
                placed.push({x:left,y:top,wide:limit});
                result.set(m.site,{x:left,y:top,mini:false});
                mini=false;break;
            }
        }
        if(mini)result.set(m.site,selected?{x:left,y:clamp(base,82,p.height-78),mini:false}:{x,y,mini:true});
    }
    return result;
}

// The inset shares world coordinates with the full canvas, including expansion belts.
function Overview({urban,view,items,rings,active,jump,select,lang,buyable}:any){
    const half=90+rings*16;
    const outline=[[0,0],[view.width,0],[view.width,view.height],[0,view.height]].map(([x,y])=>view.ground(x,y).join(',')).join(' ');
    const blocks=useMemo(()=>{
        const paths:Record<string,string>={};
        for(const l of zonedPlan(rings,urban)){
            if(l.zone==='R')continue;
            const use=l.type===7?'park':l.use;
            paths[use]=(paths[use]||'')+'M'+(l.x-3)+' '+(l.z-3)+'h6v6h-6z';
        }
        return paths;
    },[rings,urban]);
    const marks=items.filter((m:Mark)=>m.project.state!=='land'||m.site===active?.site);
    return <svg className="desk-overview" viewBox={[-half,-67,2*half,134].join(' ')}
            aria-label={lang==='zh'?'全城导航图':'City overview'} role="img" onClick={e=>{
                const svg=e.currentTarget,matrix=svg.getScreenCTM();
                if(!matrix)return;
                const {x,y}=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
                const dist=(m:Mark)=>Math.hypot(m.lot.x-x,m.lot.z-y);
                const hit=marks.filter((m:Mark)=>m.lot.street ? Math.abs(m.lot.x-x)<4 && Math.abs(m.lot.z-y)<1 : dist(m)<6).sort((a:Mark,b:Mark)=>dist(a)-dist(b))[0];
                const vacant=buyable.find((m:Mark)=>dist(m)<3.19);
                if(hit||vacant)select((hit||vacant).project.id);
                else jump(x,y);
            }}>
        <rect x={-half} y="-64" width={half*2} height="128" fill="#536d60"/>
        <rect x="-9" y="-67" width="18" height="134" fill="#37869b"/>
        <path d={blocks.built} fill="#97aea1"/><path d={blocks.vacant} fill="#69876c"/><path d={blocks.park} fill="#84af72"/>
        <polygon points={outline} stroke="white" strokeWidth="1.4" fill="#fff2"/>
        {marks.sort((a:Mark,b:Mark)=>Number(a.project.state==='open')-Number(b.project.state==='open')).map((m:Mark)=>
            <circle key={m.site} cx={m.lot.x} cy={m.lot.z} className={'pin-'+status(m.project)} fill="var(--site)" r={m.project.state==='open'?4.6:3.1} stroke="#17352a" strokeWidth="1.4"/>)}
        {active&&<circle cx={active.lot.x} cy={active.lot.z} r="6.4" fill="none" stroke="white" strokeWidth="1.5"/>}
    </svg>;
}

export function Viewport({items,world,active,focus,onSelect,lang,wide,overview=false,buyable=[],expansion=0,urban}:{urban?:any;expansion?:number;buyable?:Mark[];overview?:boolean;items:Mark[];world:Mark[];active?:Mark;focus:Focus;onSelect:(id:string)=>void;lang:string;wide:boolean}){
    const l=langIndex(lang),t=(key:string)=>dictionary[key][l];
    const box=useRef<HTMLDivElement>(null), canvas=useRef<HTMLCanvasElement>(null);
    const renderer=useRef<ReturnType<typeof createCity>|null>(null);
    const [size,setSize]=useState({width:0,height:0});
    const [camera,setCamera]=useState<Camera>(initialCamera);
    const zoomWheel=useRef<(e:WheelEvent)=>void>(()=>{});
    const [failed,setFailed]=useState(false);
    const pointers=useRef(new Map<number,number[]>());
    const moved=useRef(false);
    const [mode,setMode]=useState<'fit'|'center'|'manual'>('fit');
    const {width:w,height:h}=size;
    const fit=()=>fitCamera(items.map(m=>m.lot),w,h,true);
    const center=(lot:any)=>setCamera(prev=>{
        const tower=landmark(world.find(m=>m.site===lot.site)?.project);
        if(!tower)return {...prev,x:lot.x,z:lot.z,zoom:clamp(prev.zoom,2.12,4.8)};
        const back=5.9;
        return {...prev,x:lot.x-back*Math.sin(prev.yaw),z:lot.z-back*Math.cos(prev.yaw),
            tilt:.76,zoom:clamp(Math.min(w/86,h/49)>0?h/(Math.min(w/86,h/49)*24):2.12,2.12,3.5)};
    });
    const view=projection(camera,Math.max(w,1),Math.max(h,1));
    const positions=placement(items,active?.project.id,view);
    const fitted=items.map(m=>m.site).join(',');
    useEffect(()=>{
        const root=box.current!, el=canvas.current!;
        const observer=new ResizeObserver(([e])=>setSize({width:Math.round(e.contentRect.width),height:Math.round(e.contentRect.height)}));
        observer.observe(root);
        function init(){
            try{renderer.current=createCity(el);setFailed(false);setSize(s=>({...s}));}catch{setFailed(true);}
        }
        function lost(e:Event){e.preventDefault();renderer.current?.dispose();renderer.current=null;setFailed(true);}
        init();
        const wheel=(e:WheelEvent)=>{if(el.closest(".desk-map")||document.activeElement===el||e.ctrlKey||e.metaKey){e.preventDefault();zoomWheel.current(e);}};
        el.addEventListener('wheel',wheel,{passive:false});
        el.addEventListener('webglcontextlost',lost);
        el.addEventListener('webglcontextrestored',init);
        return ()=>{
            observer.disconnect();
            el.removeEventListener('wheel',wheel);
            el.removeEventListener('webglcontextlost',lost);
            el.removeEventListener('webglcontextrestored',init);
            renderer.current?.dispose();renderer.current=null;
        };
    },[]);
    useEffect(()=>{
        if(!w||!h)return;
        if(mode==='fit')setCamera(fit());
        else if(mode==='center'&&active)center(active.lot);
    },[w,h,mode,active?.site,fitted]);
    useEffect(()=>{
        if(!focus.serial)return;
        if(focus.id && active) {setMode('center');center(active.lot);}
        else {setMode('fit');setCamera(fit());}
    },[focus.serial]);
    useEffect(()=>{
        if(!w||!h||!renderer.current)return;
        try{renderer.current.draw(view,world,expansion,urban);}catch{setFailed(true);}
    },[camera,size,world,expansion,urban]);

    const rings=Math.max(expansion,ringsFor(world.map(m=>m.site))),bound=92+rings*16;
    function move(next:Camera) {
        setMode('manual');
        setCamera({...next,zoom:clamp(next.zoom,.22,4.8),x:clamp(next.x,-bound,bound),z:clamp(next.z,-65,65),tilt:clamp(next.tilt,.44,1.36)});
    }
    function pan(dx:number,dy:number) {
        const [x,z]=view.ground(w/2-dx,h/2-dy);
        move({...camera,x,z});
    }
    function magnify(factor:number,px=w/2,py=h/2) {
        const [x,z]=view.ground(px,py);
        const next={...camera,zoom:clamp(camera.zoom*factor,.22,4.8)};
        const [u,v]=projection(next,w,h).ground(px,py);
        move({...next,x:next.x+x-u,z:next.z+z-v});
    }
    function select(id:string) {
        onSelect(id);
        setMode('center');
        const chosen=items.find(m=>m.project.id===id);
        if(chosen)center(chosen.lot);
    }
    useEffect(()=>{
        zoomWheel.current=(e:WheelEvent)=>{
            const rect=canvas.current!.getBoundingClientRect();
            magnify(Math.exp(-clamp(e.deltaY,-150,150)*.0035),e.clientX-rect.left,e.clientY-rect.top);
        };
    });
    function down(e:React.PointerEvent<HTMLCanvasElement>){
        e.currentTarget.setPointerCapture(e.pointerId);
        pointers.current.set(e.pointerId,[e.clientX,e.clientY]);
        moved.current=pointers.current.size>1;
    }
    function drag(e:React.PointerEvent<HTMLCanvasElement>){
        const pair=pointers.current,prev=pair.get(e.pointerId);
        if(!prev)return;
        const dx=e.clientX-prev[0],dy=e.clientY-prev[1];
        if(!moved.current&&Math.hypot(dx,dy)<3)return;
        moved.current=true;
        pair.set(e.pointerId,[e.clientX,e.clientY]);
        if(pair.size===2){
            const [,other]=[...pair].find(([id])=>id!==e.pointerId)!;
            const rect=e.currentTarget.getBoundingClientRect();
            magnify(Math.hypot(e.clientX-other[0],e.clientY-other[1])/Math.max(1,Math.hypot(prev[0]-other[0],prev[1]-other[1])),
                (e.clientX+other[0])/2-rect.left,(e.clientY+other[1])/2-rect.top);
        }else if(e.buttons===2||e.shiftKey)move({...camera,yaw:camera.yaw+dx*.01,tilt:camera.tilt+dy*.009});
        else pan(dx,dy);
    }
    function up(e:React.PointerEvent<HTMLCanvasElement>){
        if(!pointers.current.delete(e.pointerId)||moved.current)return;
        const rect=e.currentTarget.getBoundingClientRect();
        const [x,z]=view.ground(e.clientX-rect.left,e.clientY-rect.top,.2);
        const hit=renderer.current?.pick(view,items,e.clientX-rect.left,e.clientY-rect.top)||items.find(({lot})=>{
            if(lot.street)return Math.abs(x-lot.x)<lot.halfLength && Math.abs(z-lot.z)<lot.halfWidth;
            return Math.abs(x-lot.x)<(lot.zone==='R'?9:3.65)&&Math.abs(z-lot.z)<(lot.zone==='R'?2:3.65);
        });
        if(hit)select(hit.project.id);
        else {
            const lot=buyable.find(m=>Math.abs(x-m.lot.x)<3.19&&Math.abs(z-m.lot.z)<3.19);
            if(lot)onSelect(lot.project.id);
        }
    }
    function keydown(e:React.KeyboardEvent<HTMLCanvasElement>) {
        const key=e.key.toLowerCase();
        const actions:Record<string,()=>void>={arrowleft:()=>pan(40,0),arrowright:()=>pan(-40,0),arrowup:()=>pan(0,40),arrowdown:()=>pan(0,-40),
            '+':()=>magnify(1.3),'=':()=>magnify(1.3),'-':()=>magnify(1/1.3),q:()=>rotate(-1),e:()=>rotate(1),home:()=>{setMode('fit');setCamera(fit());}};
        if(actions[key]){e.preventDefault();actions[key]();}
    }
    function rotate(sign:number){move({...camera,yaw:camera.yaw+sign*Math.PI/6});}
    const tools=[['left',RotateCcw,()=>rotate(-1)],['right',RotateCw,()=>rotate(1)],['out',Minus,()=>magnify(1/1.4)],
        ['zoom',Plus,()=>magnify(1.4)],['center',Crosshair,()=>{if(active){center(active.lot);setMode('center');}}],
        ['fit',Scan,()=>{setMode('fit');setCamera(fit());}]] as const;
    return <div className={'city-viewport'+(wide?' big':'')} ref={box}>
        <canvas ref={canvas} role="img" tabIndex={0} aria-label={t('city')+' · '+t('hint')}
            onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={e=>pointers.current.delete(e.pointerId)}
            onContextMenu={e=>e.preventDefault()} onKeyDown={keydown}/>
        {failed && <div className="city-unavailable">{lang==='zh'?'3D 视图不可用，可在项目菜单中选择地块。':'3D view unavailable. Choose a site in the project menu.'}</div>}
        {!failed && w>0 && <>
            <svg className="city-cursor" width={w} height={h} aria-hidden="true">
                {items.map(({site,lot,project:p})=>{
                    const pin=positions.get(site);
                    if(!pin)return null;
                    const current=site===active?.site;
                    const [x,y]=landmark(p)?view.at(lot.x+view.right[0]*2.08,6,lot.z+view.right[2]*2.08):view.at(lot.x,lot.street ? .09+lot.deck:.3,lot.z);
                    const a=lot.halfLength??(lot.zone==='R'?8.98:3.28), b=lot.halfWidth??(lot.zone==='R'?1.46:3.28);
                    const edge=lot.deck?[-a,-1.27,1.27,a]:[-a,a];
                    const corners=[-b,b].flatMap((j,k)=>(k?edge.slice().reverse():edge).map(i=>
                        view.at(lot.x+i,lot.street ? .09+(Math.abs(i)<a?lot.deck:0) : .32,lot.z+j).join(','))).join(' ');
                    return <g key={site} className={'pin-'+status(p)+(current?' current':'')}>
                        <polygon points={corners} stroke="var(--site)" fill="var(--site)" strokeDasharray={p.state==='land'&&!current?'5 3':undefined} strokeWidth={current?3:1.5} fillOpacity={current ? .22 : .09}/>
                        {!pin.mini && <><path d={'M'+x+' '+y+'L'+pin.x+' '+pin.y} stroke="#1a342d" strokeWidth="3.7"/>
                        <path d={'M'+x+' '+y+'L'+pin.x+' '+pin.y} stroke="var(--site)" strokeWidth="1.85"/>
                        <circle cx={x} cy={y} r={current?5:3} fill="var(--site)" stroke="#173630" strokeWidth="2"/></>}
                    </g>;
                })}
            </svg>
            {items.map(({site,project:p})=>{
                const pos=positions.get(site);
                if(!pos || (p.state==='land'&&pos.mini))return null;
                const current=site===active?.site;
                const title=siteLabel(site,lang)+' · '+translate(p.name,lang)+(p.property?.hq?' · '+p.property.hq.logo:'');
                return <button key={site} type="button" className={'city-pin pin-'+status(p)+(current?' current':'')+(pos.mini?' mini':'')}
                    style={{left:pos.x,top:pos.y}} aria-label={title} title={title} aria-pressed={current} onClick={()=>select(p.id)}>
                    {!pos.mini && <>{p.property?.hq?'HQ · ':''}{site}{current&&<span>{p.state==='open'?timeLeft(p,p.closes-(p.mapTime||0),lang):p.state==='building'?completion(p)+'%':p.rebidAt!=null?(lang==='zh'?'重招 ':'Retry ')+timeLeft(p,p.rebidAt-p.mapTime,lang):t(p.state)}</span>}</>}
                </button>;
            })}
            {overview&&<Overview urban={urban} {...{items,rings,active,view,select,lang,buyable}} jump={(x:number,z:number)=>move({...camera,x,z})}/>}
            <div className="city-compass"  aria-hidden="true"><b>N</b><span style={{transform:'rotate('+camera.yaw+'rad)'}}/></div>
            <div className="city-tools">{tools.map(([key,Icon,fn])=><button type="button" key={key} title={t(key)} aria-label={t(key)} onClick={fn}><Icon size={19}/></button>)}</div>
        </>}
    </div>;
}

export function mapProjects(state:any,city:Controller):Mark[]{
    const items=state.projects.map((p:any)=>{
        const site=city.sites.get(p.id);
        return {site,lot:streetSite(zonedLot(lotAt(site),state.urban),p),project:{...p,mapTime:state.time,career:isCareer(state)?{minutes:(state.career||state.solo).minutes}:undefined}};
    }).filter((m:Mark)=>!!m.lot);
    for(const d of state.properties||[]){
        const linked=items.find((m:Mark)=>m.project.id===d.project);
        if(linked){linked.project.property=d;continue;}
        const lot=zonedLot(lotAt(d.site),state.urban);
        if(!lot)continue;
        const phase=d.status==='parcel'?'parcel':d.status==='building'?'building':d.status==='halted'?'terminated':'done';
        items.push({site:d.site,lot,project:{id:buildId(d.site),property:d,archived:true,
            state:phase,total:d.total,remaining:d.remaining,catalogId:d.catalogId,contractor:state.teams.find((t:any)=>t.id===d.builder)?.name,
            name:(PLANS as any)[d.plan]?.title[0]||'待开发地块'}});
    }
    const used=new Set(items.map((m:Mark)=>m.site));
    for(const p of state.cityHistory||[])if(!used.has(p.site)&&lotAt(p.site)){
        items.push({site:p.site,lot:streetSite(lotAt(p.site),p),project:{...p,id:'past-'+p.site,archived:true}});
    }
    return items;
}

export default function CityMap({state,language,city}:{state:any;language:string;city:Controller}){
    const l=langIndex(language),t=(key:string)=>dictionary[key][l];
    const [filter,setFilter]=useState('all'), [wide,setWide]=useState(false);
    const [choice,setChoice]=useState(city.focus.id);
    const {focus,hidden,setHidden}=city;
    const items=mapProjects(state,city).reverse();
    const mine=({project:p}:Mark)=>participates(p,state.me?.id)||p.myBid!=null||!!p.myJointBid;
    const filters=['all','open','building','done',...(state.me?['own']:[])];
    const matches=(key:string,m:Mark)=>key==='all'||(key==='own'?mine(m):m.project.state===key);
    const shown=items.filter(m=>matches(filter,m));
    const active=shown.find(m=>m.project.id===choice)||shown.find(m=>m.project.state==='open')||shown.find(mine)||shown[0];
    const p=active?.project;
    const contractors=p?.contractor || (p?.owner?members(p).map((m:any)=>state.teams.find((team:any)=>team.id===m.id)?.name).filter(Boolean).join(' + '):'');
    const [request,setRequest]=useState<Focus>({id:'',serial:0});
    useEffect(()=>{
        if(!focus.serial)return;
        setChoice(focus.id);setFilter('all');setRequest(r=>({id:focus.id,serial:r.serial+1}));
    },[focus]);
    function details(){
        if(!p)return;
        setWide(false);
        const card=document.getElementById('contract-'+p.id);
        card?.focus({preventScroll:true});
        scroll(card);
    }
    const ViewIcon=wide?Shrink:Expand;
    if(!items.length)return null;
    return <section id="city-map" aria-label={t('city')} className={'city-shell'+(wide?' city-wide':'')}>
        <div className="city-header">
            <div><h2>{t('city')}</h2><span>{t('fiction')}</span></div>
            <div>
                {!hidden&&<button type="button" aria-label={t(wide?'narrow':'wide')} title={t(wide?'narrow':'wide')} onClick={()=>setWide(!wide)}><ViewIcon size={18}/></button>}
                <button type="button" onClick={()=>{setHidden(!hidden);setWide(false)}} aria-expanded={!hidden}>{t(hidden?'show':'hide')}<ChevronDown style={{transform:hidden?'none':'rotate(180deg)'}} size={16}/></button>
            </div>
        </div>
        {!hidden && <>
            <div className="city-filters">
                {filters.map(key=><button type="button" key={key} aria-pressed={filter===key} className={'pin-'+key} onClick={()=>{setFilter(key);setChoice('');setRequest(r=>({id:'',serial:r.serial+1}))}}>
                    <i/>{t(key)} <b>{items.filter(m=>matches(key,m)).length}</b>
                </button>)}
            </div>
            <div className="city-body">
                <Viewport urban={state.urban} expansion={state.expansion} world={items} items={shown} active={active} lang={language} focus={request} wide={wide} onSelect={setChoice}/>
                <div className="city-info">
                    {p ? <>
                        <label className="city-chooser"><select aria-label={t('heading')} value={p.id} onChange={e=>{
                            const id=e.target.value;setChoice(id);setRequest(r=>({id,serial:r.serial+1}));
                        }}>{shown.map(({project:q,site})=><option key={q.id} value={q.id}>{siteLabel(site,language)} · {translate(q.name,language)}</option>)}</select><ChevronDown size={17}/></label>
                        <div className="city-info-head">
                            <span className={'city-status pin-'+status(p)}><i/>{t(p.state)}{mine(active)&&state.me?' · '+t('own'):''}</span>
                            <h3>{translate(p.name,language)}</h3>
                            <div className="city-address"><MapPin size={16}/>{districtName(active.site,language)} · {active.site}</div>
                        </div>
                        <div className="city-facts">
                            {p.state==='open' && <span>{t('closes')} <strong>{timeLeft(state,p.closes-state.time,language)}</strong></span>}
                            {p.state==='open' && p.estimate && <span>{t('cost')} <strong>{p.estimate.base}{l===0?' 万':' × $10k'}</strong></span>}
                            {p.state==='open' && p.myBid!=null && <span>{t('bid')} <strong>{p.myBid}{l===0?' 万':' × $10k'}</strong></span>}
                            {contractors && <span>{t('owner')} <strong>{contractors}</strong></span>}
                            {['building','done'].includes(p.state) && <span>{t('progress')} <strong>{completion(p)}% {(p.blocked||p.holdUntil>state.time)&&p.state==='building'?t('hold'):''}</strong></span>}
                        </div>
                        {!p.archived&&<button type="button" className="primary" onClick={details}>{p.state==='open'?t('tender'):t('details')}</button>}
                    </> : <p>{t('empty')}</p>}
                </div>
            </div>
            <div className="city-note">{t('hint')}<span>{t('orbit')}</span></div>
        </>}
    </section>;
}
