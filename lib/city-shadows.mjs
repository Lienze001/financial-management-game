// Parallel sunlight. Each texel is a ray through the city, indexed by its
// intersection with y=0. Cache the map while the camera and traffic move.
export const sunX = -.42, sunZ = .29;
export function sunlight(layers, rings, maxSize = 3072) {
    const half = 100 + rings * 16;
    const width = Math.min(half * 30, maxSize), scale = width / (half * 2);
    const height = Math.ceil(156 * scale);
    // Interleaved soft visibility mask and nearest caster height (in tenths).
    const data = new Uint8Array(width * height * 2);
    for (const v of layers) for (let i=0; i<v.length; i+=18) {
        const y=v[i+1], y1=v[i+7], y2=v[i+13];
        if (Math.max(y,y1,y2) <= .25) continue;
        const ax=(v[i]-sunX*y)*scale+width/2-.5, az=(v[i+2]-sunZ*y)*scale+height/2-.5;
        const bx=(v[i+6]-v[i]-sunX*(y1-y))*scale, bz=(v[i+8]-v[i+2]-sunZ*(y1-y))*scale;
        const cx=(v[i+12]-v[i]-sunX*(y2-y))*scale, cz=(v[i+14]-v[i+2]-sunZ*(y2-y))*scale;
        const det=bx*cz-bz*cx;
        if (det>=-.0001) continue;
        const l=Math.max(0,Math.ceil(ax+Math.min(0,bx,cx))), r=Math.min(width-1,Math.floor(ax+Math.max(0,bx,cx)));
        const t=Math.max(0,Math.ceil(az+Math.min(0,bz,cz))), b=Math.min(height-1,Math.floor(az+Math.max(0,bz,cz)));
        for(let z=t;z<=b;z++) for(let x=l;x<=r;x++) {
            const u=((x-ax)*cz-(z-az)*cx)/det, w=((z-az)*bx-(x-ax)*bz)/det;
            if (u<0 || w<0 || u+w>1) continue;
            const h=Math.round(10*(y+u*(y1-y)+w*(y2-y)));
            const index=2*(z*width+x)+1;
            if(h>data[index]) data[index]=Math.min(255,h);
        }
    }
    // Filter coverage, not depth. A low hedge gets a tight contact shadow,
    // while the penumbra of an office tower spreads over the street.
    const n=width*height, temp=new Uint8Array(n);
    for(let i=3;i<n-3;i++) {
        const j=i*2+1;
        if (!(data[j-6]|data[j-4]|data[j-2]|data[j]|data[j+2]|data[j+4]|data[j+6])) continue;
        let sum=0;
        for(let k=-3;k<=3;k++) {
            const h=data[j+k*2];
            if(!h) continue;
            const spread=Math.min(1,h/80);
            sum+=spread*(4-Math.abs(k))*16 + (1-spread)*Math.max(0,2-Math.abs(k))*64;
        }
        temp[i]=Math.min(255,sum);
    }
    for(let i=3*width;i<n-3*width;i++) {
        const j=i*2;
        const soft=(temp[i-3*width]+temp[i+3*width]+2*(temp[i-2*width]+temp[i+2*width])+
            3*(temp[i-width]+temp[i+width])+4*temp[i])/16;
        data[j]=soft;
    }
    return {width,height,scale,data};
}

// The software renderer reconstructs the visible world position from its
// depth buffer, so a road stripe and the pavement receive the same light.
export function shadeCity(image, zbuf, p, width, scale, map) {
    const [a,,b]=p.right,[c,d,e]=p.down,[f,g,k]=p.depth;
    const {width:w,height:h,scale:s,data}=map;
    const height=zbuf.length/width;
    for(let row=0;row<height;row++) {
        const dy=(row+.5-height/2)/scale;
        for(let col=0;col<width;col++) {
            const i=row*width+col, z=zbuf[i];
            if(z < -900)continue;
            const dx=(col+.5-width/2)/scale;
            const y=d*dy+g*z;
            const u=(p.x+a*dx+c*dy+f*z-sunX*y)*s+w/2-.5;
            const v=(p.z+b*dx+e*dy+k*z-sunZ*y)*s+h/2-.5;
            if(u<0 || u>=w-1 || v<0 || v>=h-1)continue;
            const x=u|0,t=v|0,du=u-x,dv=v-t;
            const j=2*(t*w+x)+(y>.25?1:0), j2=j+2*w;
            const value=(1-dv)*((1-du)*data[j]+du*data[j+2])+dv*((1-du)*data[j2]+du*data[j2+2]);
            const amount=y<=.25?value/255:Math.max(0,Math.min(1,(value*.1-y-.24)/.35))*.7;
            if (!amount)continue;
            image[4*i]*=1-.32*amount;
            image[4*i+1]*=1-.26*amount;
            image[4*i+2]*=1-.16*amount;
        }
    }
}
