import test from 'node:test';
import assert from 'node:assert/strict';
import { sunlight, shadeCity } from '../lib/city-shadows.mjs';
import { initialCamera, projection } from '../lib/city-renderer.mjs';

// A triangular roof casts a triangular shadow. The far corner of its bounding
// box stays bright. Test light coverage separately from the original colors.
test('Caster silhouettes have soft edges and preserve the markings beneath',()=>{
    const roof=[0,8,0,255,255,255, 0,8,4,255,255,255, 4,8,0,255,255,255];
    const map=sunlight([roof],0,1000);
    const x=.42*8,z=-.29*8;
    const coverage=(dx,dz)=>map.data[2*(Math.floor(map.height/2+(z+dz)*map.scale)*map.width+Math.floor(map.width/2+(x+dx)*map.scale))];
    assert.equal(coverage(1,1),255);
    assert.equal(coverage(3,3),0);
    assert(coverage(0,2)>0 && coverage(0,2)<255);
    const cam=projection({...initialCamera,x:x+1,z:z+1},1,1);
    function shade(c){
        const rgba=new Uint8ClampedArray([...c,255]);
        shadeCity(rgba,[0],cam,1,1,map);
        return [...rgba];
    }
    const road=shade([98,111,120]), stripe=shade([240,218,160]);
    assert.equal(road[3],255);
    assert.equal(stripe[3],255);
    assert(stripe[0]>road[0]*2 && road[0]<98 && stripe[0]<240);
    const flat=sunlight([roof.map((v,i)=>i%6===1?.03:v)],0,1000);
    assert.equal(flat.data.some(Boolean),false);
});
