
import { lots, sectorOf, stageOf } from './city-sites.mjs';

// World geometry. X points east, Y is elevation, Z points south.
// All faces share a fixed sun direction, independent of the camera.
const palettes = {
    A:['#d4855e','#e6b282','#edc697'], B:['#dbebdf','#a3c5c0','#e8e3d1'],
    C:['#6396ad','#7092a1','#ede8d1'], D:['#f8cd90','#eadabc','#da9780'],
    E:['#b4c2ba','#cb9066','#96acb6'], F:['#b2cdce','#7f9eaa','#bbd7d1'],
    G:['#e1d2ad','#cf9a6e','#94acb3'], H:['#80a1ac','#d59364','#eacea5']
};
const types={
    A:[12,13,10,11,12,16], B:[2,15,10,11,3,14], C:[15,15,14,16,15,9], D:[10,12,10,16,14,10],
    E:[5,8,1,5,8,0], F:[0,1,15,0,8,0], G:[6,15,16,14,8,6], H:[8,4,5,1,8,8]
};
const bark='#795b45', roof='#f1ecda', dark='#405968', road='#727f82', yellow='#ffd050', glass='#467287';
const lawns=['#94bb75','#86b271','#a4c886','#91b978'];
const foliage=['#34785c','#509450','#559b71','#78ae50','#407e5d'];
const swatches = new Map();
function tint(color, shade) {
    const key=color+shade;
    if (!swatches.has(key)) {
        const hex=parseInt(color.slice(1),16);
        swatches.set(key,[16,8,0].map(i=>Math.min(255,Math.round(((hex>>i)&255)*shade))));
    }
    return swatches.get(key);
}
function dice(seed) {
    return () => ((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
function mesh() {
    const vertices=[];
    function face(points, color, shade=1) {
        const rgb=tint(color,shade);
        for(let i=2;i<points.length;i++)
            for (const v of [points[0],points[i-1],points[i]]) vertices.push(v[0],v[1],v[2],rgb[0],rgb[1],rgb[2]);
    }
    function flat(x,y,z,w,d,c) {
        const l=x-w/2,r=x+w/2,b=z-d/2,f=z+d/2;
        face([[l,y,b],[l,y,f],[r,y,f],[r,y,b]],c);
    }
    function box(x,y,z,w,h,d,c,cap=c) {
        const l=x-w/2,r=x+w/2,b=z-d/2,f=z+d/2,t=y+h;
        face([[l,y,f],[r,y,f],[r,t,f],[l,t,f]],c,.88);
        face([[r,y,b],[l,y,b],[l,t,b],[r,t,b]],c,.69);
        face([[r,y,f],[r,y,b],[r,t,b],[r,t,f]],c,.72);
        face([[l,y,b],[l,y,f],[l,t,f],[l,t,b]],c,.99);
        flat(x,t,z,w,d,cap);
    }
    function tube(x,y,z,r,h,c,top=r,n=8,cap=c) {
        const ring=[],lid=[];
        for(let i=0;i<n;i++) {
            const a=-i*Math.PI*2/n, dx=Math.cos(a),dz=Math.sin(a);
            ring.push([x+r*dx,y,z+r*dz]); lid.push([x+top*dx,y+h,z+top*dz]);
        }
        for(let i=0;i<n;i++) {
            const j=(i+1)%n, a=-(i+.5)*Math.PI*2/n;
            const corners = [ring[i],ring[j],lid[j]];
            if(top)corners.push(lid[i]);
            face(corners,c,Math.round((.85-.16*Math.cos(a)+.09*Math.sin(a))*12)/12);
        }
        if(top) face(lid,cap);
    }
    // A sloping rectangular beam in the XY plane.
    function beam(x,y,u,v,z,w,c) {
        const dz=w/2, a=Math.atan2(v-y,u-x),dx=-Math.sin(a)*dz,dy=Math.cos(a)*dz;
        const edge=[ [x-dx,y-dy],[u-dx,v-dy],[u+dx,v+dy],[x+dx,y+dy] ];
        const front=edge.map(([px,py])=>[px,py,z+dz]),back=edge.map(([px,py])=>[px,py,z-dz]);
        face(front,c,.91); face(back.slice().reverse(),c,.73);
        for(let i=0;i<4;i++) {
            const j=(i+1)%4;
            face([front[i],back[i],back[j],front[j]],c,i===2?1:.78);
        }
    }
    function tree(x,z,s=1,v=1) {
        const c=foliage[v%5];
        flat(x+.19*s,.17,z-.12*s,1.2*s,1.04*s,'#6a9964');
        box(x,.12,z,.15*s,.72*s,.15*s,bark);
        if(v%3===0) {
            tube(x,.45*s,z,.69*s,1.57*s,c,0,6);
            tube(x,1.06*s,z,.51*s,1.26*s,c,0,6);
        } else {
            tube(x,.54*s,z,.37*s,.62*s,c,.75*s,7);
            tube(x,1.16*s,z,.75*s,.79*s,c,.23*s,7);
        }
    }
    function crane(x,z,h,scale=1) {
        const c='#ffae22',s=scale;
        box(x,.2,z,.75*s,.33,.78*s,dark);
        box(x,.4,z,.32*s,h,.32*s,c);
        for(let i=.8;i<h;i+=.72)box(x,i,z,.4*s,.115,.4*s,'#ffe089');
        box(x+.95*s,h,z,5.8*s,.21*s,.3*s,c);
        box(x-1.55*s,h-.37*s,z,.84*s,.43*s,.6*s,dark);
        box(x+.35*s,h-.58*s,z,.59*s,.52*s,.5*s,roof);
        box(x+.4*s,h-.49*s,z+.26*s,.42*s,.28*s,.03*s,glass);
        beam(x-1.85*s,h+.18*s,x,h+1.17*s,z,.1*s,c);
        beam(x,h+1.17*s,x+3.78*s,h+.13*s,z,.1*s,c);
        box(x+3*s,h-1.7*s,z,.072*s,1.7*s,.07*s,dark);
        box(x+3*s,h-1.86*s,z,.24*s,.23*s,.15*s,c);
    }
    function ship(x,z,s,c) {
        box(x,-.43,z,1.62*s,.58*s,4.15*s,dark,c);
        box(x,.15*s,z-1.1*s,1.24*s,.6*s,1.03*s,roof);
        box(x,.75*s,z-1.15*s,.95*s,.24*s,.6*s,glass,roof);
        for(let i=0;i<3;i++)box(x,.17*s,z+(.05+i*.6)*s,1.3*s,.38*s,.5*s,[c,roof,yellow][i]);
        for(const a of [-1,1]) flat(x+a*.77*s,-.366,z-2.85*s,.11,2.35*s,'#b4ece4');
    }
    function roadSpan(z,stage,landmark) {
        const built=stage===5, y=.52;
        for(const x of [-5.7,5.7]){
            box(x,-.46,z,.88,1.01,2.7,'#b7c5b8');
            if(landmark || stage>=3) for(const dz of [-1.14,1.14]){
                box(x-.01,y,z+dz,.39,3.8,.32,'#c4563b');
                box(x,y+3.65,z+dz,.47,.23,.42,roof);
                for(const edge of [0,Math.sign(x)*9.3])beam(x,y+3.36,edge,y+.24,z+dz,.125,'#dd684b');
            }
        }
        const w=landmark||built?19.1:stage===0?18:5+stage*2.15;
        if(w<18)for(const sign of [-1,1]) box(sign*(9.5-w/4),.1,z,w/2,.46,2.38,'#afa696','#d7b078');
        else {
            box(0,.08,z,w,.46,2.36,'#d4d9c9',road);
            for(let i=-8;i<=8;i+=2)flat(i,.55,z,1.1,.085,roof);
            for(const a of [-1,1])box(0,.54,z+a*1.11,w,.17,.13,landmark?'#de6446':roof);
        }
    }
    function ground() {
        const rng=dice(4623);
        flat(0,-.42,0,1100,1100,'#4eacbe');
        flat(0,-.41,0,23,155,'#47a3b8');
        for(const s of [-1,1]) {
            box(s*49,-.61,0,80,.61,128,'#968d7c',road);
            flat(s*8.72,-.38,0,.52,128,'#99d6d4');
            flat(s*49,-.38,64.3,80,.53,'#8bd2d4');
            for(let k=0;k<10;k++) {
                const x=s*(9+8*k);
                for(let j=-63;j<64;j+=2.1)flat(x,.025,j,.067,1.1,'#f0daa0');
                for(let j=-64;j<=64;j+=8) {
                    for(let t=0;t<5;t++)flat(x-.57+t*.29,.032,j+1.18,.16,.49,roof);
                    if(rng()>.42) {
                        const a=x+s*.44,b=j+2.35+rng()*3.8;
                        box(a,.05,b,.49,.31,1.05,[roof,'#f6ba55','#507ea2','#d87252'][Math.floor(rng()*4)]);
                        box(a,.36,b,.43,.18,.54,glass);
                    }
                }
            }
            for(let j=-64;j<=64;j+=8)
                for(let k=10;k<88;k+=2.12)flat(k*s,.034,j,1.03,.065,'#e6e2c6');
            for(let i=0;i<9;i++) {
                const x=s*(15+i*8);
                box(x,-.47,66.5,3,.71,6,'#8f8777','#ceb688');
                for(let j=0;j<4;j++)box(x+(j%2-.5)*1.3,.24,65.5+Math.floor(j/2)*2.5,1.12,.97,2.24,['#b44f38',yellow,'#568399','#eb7843'][(i+j)%4]);
                if(i%3===0)crane(x,67.5,5,.9);
            }
        }
        for(let i=0;i<750;i++) {
            const x=i<310?rng()*17-8.5:rng()*250-125;
            const z=i<310?rng()*140-70:rng()*200-100;
            if(Math.abs(x)>9 && Math.abs(x)<89 && Math.abs(z)<64)continue;
            flat(x,-.374,z,.46+rng()*1.95,.05+rng()*.085,i%3?'#7fcad0':'#a1dfe0');
        }
        for(const z of [-48,-16,16,48])roadSpan(z,5,true);
        ship(-3.6,1,1.07,'#f77a45');ship(3.8,-33,.96,'#4180ae');ship(4.6,37,1.32,'#f48a39');
        ship(-28,75,2,'#fa7344');ship(23,78,1.74,'#86b7a4');
        for(let k=0;k<48;k++) {
            const x=rng()*218-109,z=-80-rng()*30;
            tube(x,-.55,z,10+rng()*14,6+rng()*17,'#6d9d84',3,7,'#95b68c');
        }
    }
    function structure(x,z,w,d,h,c,type,detail) {
        const base=.16;
        flat(x+.39,base+.015,z-.46,w+.8,d+.53,'#8b9b89');
        box(x,.19,z,w,h,d,c,roof);
        const y=.19+h;
        const industrial=[0,1,5,8].includes(type);
        if(industrial) {
            for(let i=-1;i<=1;i++){
                box(x+i*w*.29,.2,z+d/2+.035,w*.19,h*.57,.08,glass);
                box(x+i*w*.29,y,z,w*.22,.14,d*.82,type===0?'#417393':'#b6c6c3');
            }
            if(type===5) {
                for(let j=0;j<2;j++){
                    tube(x-w*.28+j*.92,y,z-d*.26,.28,1.97,'#ce6346',.225);
                    tube(x-w*.28+j*.92,y+1.45,z-d*.26,.24,.25,roof,.24);
                }
            }
        } else {
            const n=Math.max(1,Math.floor(h/1.06));
            for(let j=0;j<n;j++) {
                const level=.54+j*h/n;
                for(const s of [-1,1]){
                    box(x,level,z+s*d/2,w*.85,.36,.05,glass);
                    box(x+s*w/2,level,z,.05,.36,d*.77,glass);
                }
            }
            box(x,.22,z+d/2,w*.29,.88,.22,dark);
            if(detail)for(let i=1;i<5;i++)for(const s of [-1,1])
                box(x-w*.42+i*w*.17,.19,z+s*d/2,.13,h,.09,c);
        }
        if(type===2||type===3) {
            flat(x,y+.035,z,.62,d*.78,'#e45239');flat(x,y+.036,z,w*.68,.62,'#e45239');
            box(x,y-.63,z+d/2,w*.36,.6,.19,'#db5746');
        } else if(type===12||type===13||type===10) {
            box(x,y,z,w+.18,.22,d+.15,'#bb674a');
            box(x,y+.22,z,w*.88,.22,d*.62,'#d67b54');
        } else if(!industrial) {
            box(x+w*.14,y,z-d*.19,w*.46,.43,d*.41,'#829ba1','#bfd2cf');
            if(h>6)box(x+w*.14,y+.42,z-d*.19,.09,1.4,.09,roof);
        }
    }
    function lot(l,project) {
        const {x,z,zone}=l, rng=dice(Math.imul(347+Math.abs(x)*43+(z+70)*127+(x<0?79:0),0x9e3779b1));
        const stage=project?stageOf(project):5;
        const type=project?sectorOf(project):types[zone]?.[Math.floor(rng()*6)];
        const key=Math.floor(rng()*3);
        if(zone==='R') {
            if(project) {
                roadSpan(z,stage,false);
                if(stage>0 && stage<5)crane(-6,z-1.35,4.7);
            }
            return;
        }
        const park=!project && rng()<(zone==='C' ? .10 : zone==='D' ? .32 : .21);
        const surface=park||zone==='D'||zone==='A'?lawns[key]:'#c7c8b5';
        const active=project && stage<5;
        box(x,.04,z,6.38,.12,6.38,'#d2c8ae',active?'#c8a16a':surface);
        if(park){
            flat(x,.175,z,6.28,.63,'#eadab9');flat(x,.18,z,.64,6.28,'#eadab9');
            if(key===0)tube(x,.2,z,1.13,.14,roof,1.13,10,'#64bdd0');
            for(const a of [-1,1])for(const b of [-1,1])tree(x+a*(1.62+rng()*.65),z+b*1.88,.8+rng()*.56,Math.floor(rng()*10));
            return;
        }
        if(active){
            const inactive=project.state==='unsold'||project.state==='terminated';
            for(const s of [-1,1]){
                box(x,.2,z+3.03*s,6.12,.24,.1,inactive?dark:yellow);
                box(x+3.03*s,.2,z,.1,.24,6.12,inactive?dark:yellow);
                for(const a of [-1,1])box(x+s*3,.17,z+3*a,.21,.68,.21,roof,yellow);
            }
            if(!stage) {
                flat(x,.19,z,4.9,4.6,'#ddb77a');
                for(const a of [-1,1]) {
                    flat(x+a*2.3,.22,z,.085,4.42,roof);
                    flat(x,.22,z+a*2.18,4.64,.085,roof);
                }
                for(let i=0;i<3;i++)box(x-1.63,.24,z+1.32-i*.48,1.64,.25,.36,'#a5724e');
                box(x+1.53,.21,z-1.48,1.57,.8,1.04,'#6193a2',roof);
                return;
            }
            for(let i=0;i<stage;i++) {
                box(x,.22+i*1.13,z,4.46,.22,4.05,'#aaa799','#e6dcc3');
                for(const dx of [-1.9,0,1.9])for(const dz of [-1.73,1.73])
                    box(x+dx,.35+i*1.13,z+dz,.23,1.08,.23,'#ad8d65');
            }
            crane(x-2.47,z-2.36,3.5+stage*1.17,1.11);
            return;
        }
        tree(x-2.5,z+2.51,.71+rng()*.24,key+1);
        if(rng()>.23)tree(x+2.61,z+2.52,.66+rng()*.29,key+3);
        if(type===4){
            for(const i of [-1,1])for(const j of [-1,1]){
                tube(x+i*1.44,.19,z+j*1.34,1.19,.63,'#efeee0',1.19,12);
                tube(x+i*1.44,.82,z+j*1.34,.98,.06,'#458fa3',.98,12);
            }
        }else if(type===7) {
            flat(x,.18,z,6.35,3.6,road);
            for(let k=-2;k<3;k++)flat(x+1.25*k,.2,z,.68,.12,yellow);
            for(const i of [-1,1])box(x+i*2,.2,z-2,.15,1.54,.15,dark,roof);
        }else if(type===1) {
            for(const i of [-1,0,1])for(const j of [-1,1])
                box(x+j*1.29,.26,z+i*1.41,2.38,.53,1.1,'#a2b6ae','#2e698c');
            box(x-2.39,.2,z-2.42,.32,2.15,.32,dark);
        }else if(type===6) {
            for(const i of [-1,1]) {
                flat(x,.19,z+i*1.72,6.35,.94,road);
                box(x,.21,z+i*1.72,4.3,.61,.73,i===1?'#d16a42':'#4188a6',roof);
                box(x,.43,z+i*1.72,3.97,.24,.75,glass);
            }
            box(x,.21,z,4.7,1.08,1.67,dark,'#dee9dc');
        }else{
            const h=type===15?5+key*2.32+rng()*2:type===14?5.4:type===3?4.12:type===10?2.3+key*.8:
                type===0||type===8||type===16?1.66:1.74+key*.51;
            const w=type===15?3.1+key*.4:type===10?4.12:4.87,d=type===15?3.05:3.77;
            structure(x,z-.35,w,d,h,palettes[zone][key],type,!!project||zone==='C');
            if(type===12||type===13) flat(x,.18,z+2.23,3.35,1,'#bd7960');
        }
    }
    return {ground,lot,vertices};
}

export function cityBase() {
    const m=mesh();
    m.ground();
    return m;
}
export function cityBlocks(bySite) {
    const m=mesh();
    for(const l of lots) {
        const item=bySite.get(l.site);
        m.lot(l,item);
    }
    return m;
}
