import { sunlight, shadeCity, sunX, sunZ } from './city-shadows.mjs';

import { cityBase, cityBlocks, cityTraffic } from './city-model.mjs';
import { stageOf, ringsFor } from './city-sites.mjs';

export const initialCamera = { x:0, z:0, yaw:.46, tilt:.83, zoom:1 };
export const clamp = (v,min,max) => Math.max(min,Math.min(max,v));

// Orthographic projection shared by the 3D renderer, labels, drag offsets and picking.
export function projection(camera, width, height) {
    const {x,z,yaw,tilt,zoom}=camera;
    const a=Math.cos(yaw), b=Math.sin(yaw), c=Math.cos(tilt), d=Math.sin(tilt);
    const scale=zoom*Math.min(width/86,height/49);
    const right=[a,0,-b], down=[b*d,-c,a*d], depth=[b*c,d,a*c];
    const at = (u,y,v) => [width/2+scale*((u-x)*a-(v-z)*b),
        height/2+scale*(d*((u-x)*b+(v-z)*a)-y*c)];
    const ground = (sx,sy,y=0) => {
        const h=(sx-width/2)/scale, k=((sy-height/2)/scale+y*c)/d;
        return [x+h*a+k*b,z-h*b+k*a];
    };
    return { x,z,width,height,scale,right,down,depth,at,ground };
}
export function fitCamera(lots, width, height, all=false) {
    const x=lots.map(l=>l.x),z=lots.map(l=>l.z);
    if (!lots.length) return {...initialCamera};
    const cam={...initialCamera,x:(Math.min(...x)+Math.max(...x))/2,z:(Math.min(...z)+Math.max(...z))/2};
    const p=projection(cam,width,height);
    const edges=lots.map(l=>p.at(l.x,0,l.z));
    const spaceX=Math.max(1,...edges.map(e=>Math.abs(e[0]-width/2)));
    const spaceY=Math.max(1,...edges.map(e=>Math.abs(e[1]-height/2)));
    cam.zoom=clamp(Math.min((width-112)/(2*spaceX),(height-166)/(2*spaceY)),.22,all?1.15:1.62);
    return cam;
}
function hardware(canvas) {
    const gl=canvas.getContext('webgl',{alpha:false,antialias:true,preserveDrawingBuffer:false});
    if(!gl)return null;
    const program=gl.createProgram();
    for(const [type,code] of [[gl.VERTEX_SHADER,
        `attribute vec3 pos, ink;
        uniform vec3 horiz, vert, depth, origin;
        uniform vec2 sun, texelScale;
        varying mediump vec3 color;
        varying highp vec3 ray;
        void main(){
            vec3 pt=pos-origin;
            gl_Position=vec4(dot(pt,horiz),dot(pt,vert),dot(pt,depth),1.);
            color=ink/255.;
            ray=vec3((pos.xz-sun*pos.y)*texelScale+.5,pos.y);
        }`],
        [gl.FRAGMENT_SHADER,`precision highp float;
        uniform sampler2D shadows;
        varying mediump vec3 color;
        varying highp vec3 ray;
        void main(){
            vec4 sampleLight=texture2D(shadows,ray.xy);
            float gap=sampleLight.a*25.5-ray.z;
            float shade=ray.z<=.25 ? sampleLight.r : .7*clamp((gap-.24)/.35,0.,1.);
            gl_FragColor=vec4(color*(1.-shade*vec3(.32,.26,.16)),1.);
        }`]]) {
        const shader=gl.createShader(type);
        gl.shaderSource(shader,code); gl.compileShader(shader);
        if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program,shader);gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    for(const name of ['pos','ink'])gl.enableVertexAttribArray(gl.getAttribLocation(program,name));
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    const texture=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
    for (const param of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])
        gl.texParameteri(gl.TEXTURE_2D,param,gl.LINEAR);
    for (const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D,param,gl.CLAMP_TO_EDGE);
    gl.uniform2f(gl.getUniformLocation(program,'sun'),sunX,sunZ);
    const buffers=[];
    const uniform=(name,v)=>gl.uniform3fv(gl.getUniformLocation(program,name),v);
    return {
        size:Math.min(3072,gl.getParameter(gl.MAX_TEXTURE_SIZE)),
        light({width,height,scale,data}){
            gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE_ALPHA,width,height,0,gl.LUMINANCE_ALPHA,gl.UNSIGNED_BYTE,data);
            gl.uniform2f(gl.getUniformLocation(program,'texelScale'),scale/width,scale/height);
        },
        put(i,geometry) {
            const buffer=buffers[i]?.buffer||gl.createBuffer();
            buffers[i]={buffer,n:geometry.vertices.length/6};
            gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
            gl.bufferData(gl.ARRAY_BUFFER,geometry.vertices instanceof Float32Array?geometry.vertices:new Float32Array(geometry.vertices),i===2?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);
        },
        paint(p) {
            gl.viewport(0,0,canvas.width,canvas.height);
            gl.clearColor(.31,.67,.75,1);
            gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
            uniform('horiz',p.right.map(n=>n*2*p.scale/p.width));
            uniform('vert',p.down.map(n=>-n*2*p.scale/p.height));
            uniform('depth',p.depth.map(n=>-n/900));
            uniform('origin',[p.x,0,p.z]);
            for(const {buffer,n} of buffers) {
                gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
                gl.vertexAttribPointer(gl.getAttribLocation(program,'pos'),3,gl.FLOAT,false,24,0);
                gl.vertexAttribPointer(gl.getAttribLocation(program,'ink'),3,gl.FLOAT,false,24,12);
                gl.drawArrays(gl.TRIANGLES,0,n);
            }
        },
        dispose() { for(const {buffer} of buffers)gl.deleteBuffer(buffer);gl.deleteTexture(texture);gl.deleteProgram(program); }
    };
}

// An orthographic software rasterizer keeps the same buildings, occlusion,
// projection and controls on devices without a WebGL context.
function software(canvas) {
    const ctx=canvas.getContext('2d',{alpha:false});
    const layers=[];
    let shadows;
    return {
        size:2400,
        light(map){shadows=map;},
        put(i,geometry){layers[i]=new Float32Array(geometry.vertices);},
        paint(p) {
            const w=canvas.width,h=canvas.height,s=p.scale*w/p.width;
            const img=ctx.createImageData(w,h),pixels=new Uint32Array(img.data.buffer);
            const zbuf=new Float32Array(w*h).fill(-1e4);
            const [a,,b]=p.right,[c,d,e]=p.down,[f,g,k]=p.depth;
            for(const v of layers)for(let i=0;i<v.length;i+=18) {
                const x=v[i]-p.x,y=v[i+1],z=v[i+2]-p.z;
                const ax=w/2+s*(a*x+b*z),ay=h/2+s*(c*x+d*y+e*z),az=f*x+g*y+k*z;
                const ux=v[i+6]-v[i],uy=v[i+7]-y,uz=v[i+8]-v[i+2];
                const vx=v[i+12]-v[i],vy=v[i+13]-y,vz=v[i+14]-v[i+2];
                const bx=s*(a*ux+b*uz),by=s*(c*ux+d*uy+e*uz),bz=f*ux+g*uy+k*uz;
                const cx=s*(a*vx+b*vz),cy=s*(c*vx+d*vy+e*vz),cz=f*vx+g*vy+k*vz;
                const det=bx*cy-by*cx;
                if(det>-.002) continue;
                const left=Math.max(0,Math.floor(ax+Math.min(0,bx,cx))),right=Math.min(w-1,Math.ceil(ax+Math.max(0,bx,cx)));
                const top=Math.max(0,Math.floor(ay+Math.min(0,by,cy))),bottom=Math.min(h-1,Math.ceil(ay+Math.max(0,by,cy)));
                if(left>right||top>bottom)continue;
                const color=0xff000000 | v[i+5]<<16 | v[i+4]<<8 | v[i+3];
                for(let j=top;j<=bottom;j++)for(let l=left;l<=right;l++) {
                    const px=l+.5-ax,py=j+.5-ay;
                    const u=(px*cy-py*cx)/det,t=(py*bx-px*by)/det;
                    if(u<0||t<0||u+t>1)continue;
                    const depth=az+bz*u+cz*t,offset=j*w+l;
                    if(depth>=zbuf[offset]){zbuf[offset]=depth;pixels[offset]=color;}
                }
            }
            shadeCity(img.data,zbuf,p,w,s,shadows);
            ctx.putImageData(img,0,0);
        },
        dispose(){layers.length=0;}
    };
}

// Pick visible façades and roofs as well as the ground. The same barycentric
// depth test is used by the software renderer. Only run it on pointer release.
export function pickParcel(p,cache,items,sx,sy) {
    const [a,,b]=p.right,[c,d,e]=p.down,[f,g,k]=p.depth;
    const tx=(sx-p.width/2)/p.scale,ty=(sy-p.height/2)/p.scale;
    let front=-Infinity,hit;
    for(const item of items){
        const [mx,my]=p.at(item.lot.x,0,item.lot.z);
        if(Math.abs(mx-sx)>p.scale*11 || Math.abs(my-sy)>p.scale*23)continue;
        const v=cache.get(item.site)?.data;
        if(!v)continue;
        for(let i=0;i<v.length;i+=18){
            const x=v[i]-p.x,y=v[i+1],z=v[i+2]-p.z;
            const ux=v[i+6]-v[i],uy=v[i+7]-y,uz=v[i+8]-v[i+2];
            const vx=v[i+12]-v[i],vy=v[i+13]-y,vz=v[i+14]-v[i+2];
            const a1=a*ux+b*uz,a2=c*ux+d*uy+e*uz;
            const b1=a*vx+b*vz,b2=c*vx+d*vy+e*vz;
            const det=a1*b2-b1*a2;
            if(Math.abs(det)<1e-8)continue;
            const px=tx-a*x-b*z,py=ty-c*x-d*y-e*z;
            const u=(px*b2-py*b1)/det,w=(py*a1-px*a2)/det;
            if(u<0||w<0||u+w>1)continue;
            const depth=f*(x+u*ux+w*vx)+g*(y+u*uy+w*vy)+k*(z+u*uz+w*vz);
            if(depth>front){front=depth;hit=item;}
        }
    }
    return hit;
}

export function createCity(canvas) {
    const gpu=hardware(canvas),renderer=gpu||software(canvas);
    const cache=new Map();
    let rings=-1, camera, base, frame=0,last=0, rows=new Map();
    const motion=gpu && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    function animate(now){
        if(now-last>62 && !document.hidden && camera){
            renderer.put(2,cityTraffic(now/1000,rings,rows));
            renderer.paint(camera);
            last=now;
        }
        frame=requestAnimationFrame(animate);
    }
    if(motion)frame=requestAnimationFrame(animate);
    let previous='',geometryKey='';
    return {
        pick:(proj,items,x,y)=>pickParcel(proj,cache,items,x,y),
        draw(proj,items,expansion=0,urban){
            const ratio=Math.min(window.devicePixelRatio||1,gpu?2:1.25);
            const w=Math.round(proj.width*ratio),h=Math.round(proj.height*ratio);
            const key=(urban?.version||0)+'|'+expansion+"|"+items.map(({site,project})=>site+':'+project.id+':'+project.catalogId+':'+stageOf(project)+':'+project.state+':'+(project.property?.hq?.color??'')+':'+(project.property?.plan||'')).join('|');
            if(geometryKey!==key || !previous) {
                const bySite=new Map(items.map(({site,project})=>[site,project]));
                const next=Math.max(expansion,ringsFor(bySite.keys()));
                if(next!==rings){
                    rings=next;
                    base=cityBase(rings,urban);
                    renderer.put(0,base);
                }
                const blocks=cityBlocks(bySite,cache,next,urban);
                rows=blocks.rows;
                renderer.put(1,blocks);
                renderer.put(2,cityTraffic(last/1000,rings,rows));
                renderer.light(sunlight([base.vertices,blocks.vertices],rings,renderer.size));
                geometryKey=key;
            }
            const signature=[w,h,proj.x,proj.z,...proj.down,proj.scale,key].join('/');
            if(signature===previous)return;
            if(canvas.width!==w)canvas.width=w;
            if(canvas.height!==h)canvas.height=h;
            camera=proj;
            renderer.paint(proj);
            previous=signature;
        },
        dispose(){if(frame)cancelAnimationFrame(frame);cache.clear();renderer.dispose();}
    };
}
