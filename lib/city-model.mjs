
import { cityPlan, ringsFor, sectorOf, stageOf, workKind } from './city-sites.mjs';

// World geometry. X points east, Y is elevation, Z points south.
// All faces share a fixed sun direction, independent of the camera.
const palettes = {
    A:['#d4855e','#e6b282','#edc697'], B:['#dbebdf','#a3c5c0','#e8e3d1'],
    C:['#6396ad','#7092a1','#ede8d1'], D:['#f8cd90','#eadabc','#da9780'],
    E:['#b4c2ba','#cb9066','#96acb6'], F:['#b2cdce','#7f9eaa','#bbd7d1'],
    G:['#e1d2ad','#cf9a6e','#94acb3'], H:['#80a1ac','#d59364','#eacea5']
};
const bark='#795b45', roof='#f1ecda', dark='#405968', road='#626f78', yellow='#ffd050', glass='#467287';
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
        const y=.52;
        for(const x of [-5.7,5.7]){
            box(x,-.46,z,.88,1.01,2.7,'#b7c5b8');
            if(landmark || stage>=3) for(const dz of [-1.14,1.14]){
                box(x-.01,y,z+dz,.39,3.8,.32,'#c4563b');
                box(x,y+3.65,z+dz,.47,.23,.42,roof);
                for(const edge of [0,Math.sign(x)*9.3])beam(x,y+3.36,edge,y+.24,z+dz,.125,'#dd684b');
            }
        }
        const w=19.1;
        {
            box(0,.08,z,w,.46,2.36,'#d4d9c9',road);
            for(let i=-8;i<=8;i+=2)flat(i,.55,z,1.1,.085,roof);
            for(const a of [-1,1])box(0,.54,z+a*1.11,w,.17,.13,landmark?'#de6446':roof);
        }
    }
    function ground(rings) {
        const cols=10+rings*2;
        const rng=dice(4623);
        flat(0,-.42,0,3000,3000,'#368cad');
        flat(0,-.41,0,(cols*8+10)*2+20,178,'#3fa3b6');
        flat(0,-.402,0,(cols*8+10)*2+9,151,'#51b2bd');
        flat(0,-.397,0,11,137,'#419fb1');
        for(const s of [-1,1]) {
            box(s*(9+cols*4),-.61,0,cols*8,.61,128,'#968d7c',road);
            flat(s*8.72,-.38,0,.52,128,'#99d6d4');
            flat(s*(9+cols*4),-.38,64.3,cols*8,.53,'#8bd2d4');
            for(let k=0;k<cols;k++) {
                const x=s*(9+8*k);
                for(let j=-63;j<64;j+=2.1)flat(x,.025,j,.067,1.1,'#f0daa0');
                for(let j=-64;j<=64;j+=8) {
                    for(let t=0;t<5;t++)flat(x-.57+t*.29,.032,j+1.18,.16,.49,roof);
                    if(k%3!==1 && rng()>.58 && j<64) {
                        const a=x+s*.44,b=j+2.35+rng()*3.8;
                        box(a,.05,b,.49,.31,1.05,[roof,'#f6ba55','#507ea2','#d87252'][Math.floor(rng()*4)]);
                        box(a,.36,b,.43,.18,.54,glass);
                    }
                }
            }
            for(let j=-64;j<=64;j+=8)
                for(let k=10;k<9+cols*8;k+=2.12)flat(k*s,.034,j,1.03,.065,'#e6e2c6');
            for(let j=-63;j<64;j+=4){
                box(s*8.35,-.42,j,.88,.53,3.95,'#938673','#ede2c6');
                box(s*8.21,.09,j,.16,.42,.16,dark,roof);
                flat(s*7.7,-.35,j,.31,3.18,'#a1d8cc');
                if(j%8===1||j%8===-7)tree(s*8.39,j+.9,.57,1);
            }
            box(s*(9+4*cols),-.48,64.13,8*cols,.56,.75,'#9d8569','#ded0b0');
            for(let i=0;i<9;i++) {
                const x=s*(15+i*8);
                box(x,-.47,66.5,3,.71,6,'#8f8777','#ceb688');
                for(let j=0;j<4;j++)box(x+(j%2-.5)*1.3,.24,65.5+Math.floor(j/2)*2.5,1.12,.97,2.24,['#b44f38',yellow,'#568399','#eb7843'][(i+j)%4]);
                if(i%3===0)crane(x,67.5,5,.9);
                for(const side of [-1,1]){
                    box(x+side*1.45,-.42,69.35,.25,1.07,.28,dark,roof);
                    flat(x+side*1.68,-.36,66.9,.13,5.17,'#abe5d8');
                }
                if(i%3===1){
                    for(let j=0;j<2;j++)ship(x+3.28+j*1.67,66.81+j*.77,.69,j?yellow:'#d76a49');
                }
            }
        }
        for(let i=0;i<750;i++) {
            const x=i<310?rng()*17-8.5:rng()*250-125;
            const z=i<310?rng()*140-70:rng()*200-100;
            if(Math.abs(x)>9 && Math.abs(x)<89 && Math.abs(z)<64)continue;
            flat(x,-.374,z,.46+rng()*1.95,.05+rng()*.085,i%3?'#7fcad0':'#a1dfe0');
        }
        roadSpan(0,5,true);
        ship(-3.6,8,1.07,'#f77a45');ship(3.8,-32,.96,'#4180ae');ship(4.6,32,1.32,'#f48a39');
        ship(-28,75,2,'#fa7344');ship(23,78,1.74,'#86b7a4');
        for(let i=0;i<13;i++){
            const u=-58+i*10;
            tube(u,-.38,72,.19,.66,i%2?yellow:'#d85a46',.1,7);
            flat(u+.4,-.34,72.02,.54,.085,'#d1f9ea');
        }
        for(let k=0;k<48;k++) {
            const x=rng()*218-109,z=-93-rng()*27;
            tube(x,-.55,z,10+rng()*14,6+rng()*17,'#6d9d84',3,7,'#95b68c');
        }
    }
    function structure(x,z,w,d,h,c,type,detail,style) {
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
                    box(x,level,z+s*d/2,w*.91,.43,.055,detail?'#32728a':glass);
                    if(type===10 || type===14)box(x+.21,level-.1,z+s*(d/2+.13),w*.67,.12,.39,roof);
                    if(type===15)box(x,level+.44,z+s*d/2,w+.1,.085,.16,'#accbcb');
                    box(x+s*w/2,level,z,.05,.36,d*.77,glass);
                }
            }
            box(x,.22,z+d/2,w*.29,.88,.22,dark);
            if(detail)for(let i=1;i<5;i++)for(const s of [-1,1])
                box(x-w*.42+i*w*.17,.19,z+s*d/2,.13,h,.09,c);
        }
        if(type===2||type===3) {
            if(style===0) {
                // Outpatient wing with a covered ambulance drop-off.
                box(x-w*.29,.19,z+d/2+.34,w*.35,h*.72,.93,'#c8ded6',roof);
                box(x-w*.29,.54,z+d/2+.81,w*.28,.43,.04,glass);
                box(x+.42,1.22,z+d/2+.47,1.82,.14,1.13,'#db5746');
                for(const a of [-.37,1.21])box(x+a,.2,z+d/2+.93,.08,1.03,.08,roof);
                flat(x,y+.035,z,.62,d*.72,'#e45239');flat(x,y+.036,z,w*.61,.62,'#e45239');
            } else if(style===1) {
                // Inpatient tower rising from a low podium.
                box(x,.19,z+d*.41,5.04,1.41,1.69,'#e8dfcf',roof);
                box(x,.63,z+d*.41+.86,4.71,.54,.05,glass);
                box(x-.75,y,z-.12,1.27,.68,d*.65,'#91acae',roof);
                for(const i of [-1,1])tube(x+.79,y,z+i*.57,.48,.38,'#9db3b1',.46,8,'#677c83');
                box(x+.79,.21,z+d*.41+.94,1.18,.99,.18,dark);
            } else {
                // Laboratory block with a glazed stairwell and rooftop plant.
                box(x-w*.27,.22,z+d/2,.76,h+.44,.79,'#4192a1',roof);
                for(const a of [-1,0,1])box(x+.62,y+.02,z+a*.72,1.92,.2,.59,'#557e8c');
                box(x+.87,1.11,z+d/2+.36,1.78,.14,.94,'#648fa6');
                box(x+.87,.2,z+d/2,1.03,.91,.1,glass);
            }
            box(x+w*.27,y-.84,z+d/2+.08,.81,.8,.14,'#da563f');
            box(x+w*.27,y-.73,z+d/2+.17,.16,.59,.06,roof);
            box(x+w*.27,y-.52,z+d/2+.17,.59,.16,.06,roof);
        } else if(type===10&&detail) {
            box(x,y,z,w+.17,.13,d+.13,roof);
            flat(x,y+.15,z,w-.32,d-.3,'#abb5a6');
            for(const sign of [-1,1]){
                box(x+sign*1.6,.2,z+1.7,.17,h,.8,c);
                box(x+sign*1.6,y+.16,z+.74,.45,.28,1.41,'#e4dac6');
            }
            box(x-.42,y+.14,z-.38,1.83,.91,1.98,c,roof);
            for(let n=0;n<3;n++)box(x+.76,y+.2,z-.94+n*.55,.75,.12,.46,'#2c577b');
            box(x+1.02,.23,z+2.51,.89,.43,.28,'#409158');
        } else if(type===12||type===13||type===10) {
            const left=x-w/2-.15,right=x+w/2+.15,peak=y+.93,near=z+d/2+.15,far=z-d/2-.15;
            face([[left,y,near],[right,y,near],[right,peak,z],[left,peak,z]],'#d27850');
            face([[right,y,far],[left,y,far],[left,peak,z],[right,peak,z]],'#a24c39');
            face([[left,y,far],[left,y,near],[left,peak,z]],c);
            face([[right,y,near],[right,y,far],[right,peak,z]],c,.8);
            box(x,peak,z,w+.34,.095,.12,'#f6b076');
            box(x-w*.27,y,z-.52,.32,1.07,.33,'#9f5643',roof);
        } else if(!industrial) {
            box(x+w*.14,y,z-d*.19,w*.46,.43,d*.41,'#829ba1','#bfd2cf');
            for(const i of [-1,1]){
                box(x-w*.27,y,z+i*.52,.65,.28,.66,'#96a4a5',roof);
                flat(x-w*.27,y+.3,z+i*.52,.47,.5,dark);
            }
            if(type===14||type===15){
                for(const side of [-1,1])box(x+side*.45*w,.23,z,.155,h+.15,d+.24,roof);
                box(x+.23,y+.16,z-.31,w*.45,h*.085,d*.36,glass,roof);
            }
            if(h>6)box(x+w*.14,y+.42,z-d*.19,.09,1.4,.09,roof);
        }
    }
    // Vacant land is part of the base city. Tender notices only add survey marks.
    function meadow(x,z,key,rng) {
        const earth=['#c7bc81','#b2bf76','#d3ba85'][key];
        flat(x,.17,z,5.93,5.93,earth);
        for(let i=0;i<6;i++){
            const dx=x+rng()*4.6-2.3,dz=z+rng()*4.6-2.3;
            flat(dx,.175+i*.001,dz,.38+rng()*.9,.14+rng()*.5,i%2?'#bbad72':'#c7c78b');
        }
        for(const sign of [-1,1]){
            for(const a of [-1,1])box(x+sign*2.78,.17,z+a*2.78,.092,.32,.092,'#fff2c1');
            const u=z+sign*2.36;
            tube(x-2.4,.17,u,.36,.49,foliage[key],.23,6);
            tube(x-1.95,.17,u,.31,.32,foliage[key+1],.16,5);
        }
        if(key===1)tree(x+2.41,z-2.34,.67,3);
        for(const i of [-1,1])flat(x+1.1+i*.41,.19,z+2.09,.22,1.78,'#e2c991');
    }
    function boundary(x,z,stage,c) {
        for(const sign of [-1,1]) {
            if(stage){
                box(x,.18,z+3*sign,6,.42,.095,c,roof);
                box(x+3*sign,.18,z,.095,.42,6,c,roof);
            }else for(let i=-3;i<=3;i++){
                flat(x+i*.83,.21,z+sign*2.84,.57,.12,c);
                flat(x+sign*2.84,.21,z+i*.83,.12,.57,c);
            }
            for(const a of [-1,1])box(x+sign*3,.17,z+3*a,.14,.8,.14,roof,c);
        }
        box(x+.24,.18,z+2.95,.11,1.2,.12,bark);
        box(x+.24,.85,z+2.96,1.43,.75,.14,c);
        box(x+.24,1.11,z+3.04,1.04,.15,.02,dark);
    }
    function build(x,z,stage,finishedHeight,idle) {
        flat(x,.19,z,5.01,4.73,'#a0714b');
        flat(x,.21,z,4.52,4.21,stage===1?'#815338':'#98998b');
        for(const sign of [-1,1]) {
            box(x+.02,.22,z+sign*1.88,4.3,.22,.26,'#dad0b2');
            box(x+sign*2,.22,z,.26,.22,3.7,'#d3c7aa');
        }
        for(let i=0;i<3;i++)box(x-1.1,.22,z+2.16+i*.24,1.88,.24,.18,'#9e5631','#ecae6a');
        if(stage===1){
            tube(x+1,.19,z-1,.85,.66,'#b5824b',.34,7);
            box(x-.74,.26,z+.65,1.22,.29,.92,dark);
            box(x-.84,.55,z+.65,.91,.71,.76,yellow);
            box(x-.77,.88,z+.65,.71,.41,.79,glass,yellow);
            beam(x-.38,.83,x+.54,1.94,z+.7,.2,yellow);
            beam(x+.54,1.94,x+1.15,.58,z+.7,.18,'#ffa632');
            box(x+1.12,.31,z+.7,.46,.38,.52,dark);
            return;
        }
        const height=finishedHeight*[0,0,.19,.53,.89][stage], floors=Math.max(1,Math.ceil(height/1.22)),dy=height/floors;
        for(let i=0;i<floors;i++){
            const y=.29+i*dy;
            box(x,y,z,4.26,.16,3.88,'#b5a182','#e0d8bc');
            for(const dx of [-1.95,0,1.95])for(const dz of [-1.74,1.74])
                box(x+dx,y,z+dz,.18,dy+.13,.18,'#bbb8ab');
            if(stage===4 && i<=floors*.62) box(x,y+.16,z,3.97,Math.max(.12,dy-.2),3.51,glass);
        }
        if(!idle)crane(x-2.39,z-2.4,Math.max(4.2,height+2.46),1.12);
    }
    function lot(l,project) {
        const {x,z,zone}=l, rng=dice(Math.imul(347+Math.abs(x)*43+(z+70)*127+(x<0?79:0),0x9e3779b1));
        const stage=project?stageOf(project):0,kind=project&&workKind(project);
        const type=project?sectorOf(project):l.type,key=Math.floor(rng()*3);
        const work=stage>0 && stage<5, idle=project?.state==='terminated';
        if(zone==='R') {
            if(l.use==='crossing'||project)roadSpan(z,stage,false);
            if(work&&!idle)crane(-6,z-1.35,4.7);
            return;
        }
        const green=l.use==='park'||zone==='D'||zone==='A', fresh=project?kind==='new':l.use==='vacant';
        const surface=work&&fresh?'#c69e68':(fresh&&!stage||green)?lawns[key]:'#c7cabb';
        box(x,.04,z,6.38,.12,6.38,'#e5dbc6',surface);
        if(l.use!=='vacant'&&!fresh&&key!==1){
            const nx=x+2.93,nz=z-2.84;
            box(nx,.19,nz,.084,1.37,.084,dark);
            box(nx+.15,1.55,nz,.46,.11,.17,'#ffecae');
        }
        if(l.use==='park' && !project){
            flat(x,.175,z,6.28,.63,'#eadab9');flat(x,.18,z,.64,6.28,'#eadab9');
            if(key===0){
                tube(x,.2,z,1.18,.24,roof,1.18,12,'#64bdd0');
                tube(x,.44,z,.18,1.04,'#a8f4f6',.04);
                tube(x,.86,z,.54,.22,'#85dce2',.16);
            }else if(key===1){
                flat(x,.21,z,3.61,2.2,'#d39564');
                flat(x,.23,z,3.39,1.94,roof);
                flat(x,.24,z,3.27,1.81,'#458798');
                box(x,.25,z,.09,.4,2.11,roof);
            }else{
                for(const side of [-1,1]){
                    box(x+side*.93,.18,z,.31,.39,1.29,bark,'#d08e4f');
                    tube(x+side*1.24,.18,z+2.55,.54,.59,foliage[0],.43,6);
                }
            }
            for(const a of [-1,1])for(const b of [-1,1])tree(x+a*(1.62+rng()*.65),z+b*1.88,.8+rng()*.56,Math.floor(rng()*10));
            return;
        }
        if(project?.state==='open'||project?.state==='parcel'||work)boundary(x,z,stage,project?.state==='parcel'?'#60d6cc':idle?dark:stage?'#318783':yellow);
        if(fresh&&!stage){ meadow(x,z,key,rng);return; }
        const hq=project?.property?.hq;
        if(hq&&project.state==='done'){
            const trim=['#28bd99','#4494ed','#ee9a34','#bb7ce0','#ec6866'][hq.color];
            flat(x,.16,z,6.4,6.4,'#c4cfbe');
            box(x,.18,z,5,1.25,4,'#26546b',roof);
            for(let i=0;i<9;i++){
                const w=i<6?3.5:2.66;
                box(x,1.43+i*.76,z,w,.69,3.1,'#387990','#8bc7ca');
                box(x,2.12+i*.76,z,w+.16,.07,3.22,i===5||i===8?trim:roof);
            }
            box(x,8.28,z,1.8,.38,1.9,trim);
            for(const s of [-1,1]){
                box(x+s*1.12,.18,z+1.6,.15,8.1,.18,trim);
                tree(x+s*2.67,z+2.58,1.1,3);
            }
            return;
        }
        const style=(l.col*7+l.row*11)%3;
        const h=type===15?4.5+key*2.32+rng()*3.5:type===14?4.2+style*1.73:type===3?[2.94,5.91,3.77][style]:type===10?2.3+key*.8:
            type===0||type===8||type===16?1.66:1.74+key*.51;
        if(fresh&&work){build(x,z,stage,h,idle);return;}
        if(work && type!==7) {
            for(let i=0;i<5;i++) box(x-2.51+i*1.24,.18,z+1.98,.086,h+.57,.086,yellow);
            for(let i=.51;i<h+.55;i+=.72) box(x,i,z+1.98,5.07,.11,.41,'#f1b253');
            box(x-.12,.28,z+1.93,4.91,stage*h*.22,.14,'#359e8f');
            if(!idle && stage>1)crane(x-2.73,z-2.59,h+2.4,.88);
        }
        tree(x-2.5,z+2.51,.71+rng()*.24,key+1);
        if(rng()>.23)tree(x+2.61,z+2.52,.66+rng()*.29,key+3);
        if(type===4){
            for(const i of [-1,1])for(const j of [-1,1]){
                tube(x+i*1.44,.19,z+j*1.34,1.19,.63,'#efeee0',1.19,12);
                tube(x+i*1.44,.82,z+j*1.34,.98,.06,'#458fa3',.98,12);
            }
        }else if(type===7) {
            flat(x,.18,z,6.35,3.6,stage===5?'#40505b':road);
            if(work)for(let i=-2;i<=2;i++)tube(x+i,.19,z+.67,.18,.51,'#ff7136',.05,6,roof);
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
            if(type===10||type===11||type===16){
                flat(x,.18,z+2.62,1.52,1.12,'#ebe1cb');
                box(x,.22,z+1.78,1.48,.17,.66,'#d7cebb');
                if(key!==1)for(const dir of [-1,1])box(x+dir*1.69,.2,z+2.56,1.28,.53,.55,'#3f8355','#609759');
            }
            const w=type===15?2.95+key*.4:type===10?4.12:type===3?[4.75,3.52,4.24][style]:4.87;
            const d=type===15?3.05:type===3&&style===1?3.03:3.77;
            structure(x,z-.35,w,d,h+(kind==='expand'&&stage===5?1.4:0),palettes[zone][stage===5?(key+1)%3:key],type,stage===5||zone==='C'||key===1,style);
            if(type===15 && key>0)box(x,.22,z+1.66,4.48,1.16,.89,glass,roof);
            if(type===15 && style===0){
                box(x+1.73,.2,z+.57,1.66,h*.52,2.63,glass,roof);
                for(let y=1;y<h*.52;y+=.88)box(x+1.73,y,z+.57,1.76,.12,2.75,'#c4d6d1');
            }
            if(type===12||type===13){
                if(key===1){
                    box(x-1.54,.19,z+1.36,1.27,h+.76,1.13,'#bb704e',roof);
                    box(x-1.54,h+.32,z+1.94,.43,.43,.05,roof);
                    tube(x-1.54,h+.96,z+1.36,.92,.88,'#536574',.06,4);
                }
                flat(x,.18,z+2.34,3.35,1.28,'#bd7960');
                flat(x,.2,z+2.34,2.69,.97,roof);
                flat(x,.21,z+2.34,2.5,.81,'#6c9e6f');
                flat(x,.22,z+2.34,.06,.88,roof);
            }
        }
    }
    function traffic(time,rings) {
        for(let i=1;i<10+2*rings;i+=3)for(const sign of [-1,1])for(let j=0;j<5;j++){
            const dir=j%2?1:-1, x=sign*(9+i*8)-dir*.4;
            const z=dir*((time*(2.7+(i%4)*.4)+i*12.53+j*25.4+sign*5)%126-63);
            const bus=j===0;
            box(x,.04,z,.5,bus?.54:.28,bus?1.91:1.09,[yellow,roof,'#b84d37','#88c7e2',dark][j]);
            box(x,bus?.31:.32,z,.46,.18,bus?1.76:.58,glass,roof);
            box(x,.18,z+dir*(bus?.96:.55),.37,.08,.04,'#fff0ac');
        }
    }
    return {ground,lot,vertices,traffic};
}

export function cityBase(rings=0) {
    const m=mesh();
    m.ground(rings);
    return m;
}
export function cityTraffic(time,rings) {
    const m=mesh();
    m.traffic(time,rings);
    return m;
}
export function parcelGeometry(l,project) {
    const m=mesh();
    m.lot(l,project);
    return new Float32Array(m.vertices);
}
// Keep only the last mesh per parcel, so a changing site need not rebuild its neighbours.
export function cityBlocks(bySite,cache=new Map(),rings=0) {
    const parts=[];
    for(const l of cityPlan(Math.max(rings,ringsFor(bySite.keys())))) {
        const p=bySite.get(l.site);
        const key=p?[p.id,p.catalogId,p.state,stageOf(p),p.property?.hq?.color].join(':'):'';
        if(cache.get(l.site)?.key!==key)cache.set(l.site,{key,data:parcelGeometry(l,p)});
        parts.push(cache.get(l.site).data);
    }
    const vertices=new Float32Array(parts.reduce((n,v)=>n+v.length,0));
    let offset=0;
    for(const part of parts){vertices.set(part,offset);offset+=part.length;}
    return {vertices};
}
