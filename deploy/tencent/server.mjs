import {dispatch} from './accounts.mjs';
import {createServer} from 'node:http';
import {POST} from '../../app/api/game/route.ts';
const port=Number(process.env.PORT||3218);
const origin=process.env.GAME_ORIGIN || 'http://127.0.0.1:'+port;
// Optional, exact origin for a previous front end. Disabled for new installations.
const prior=process.env.GAME_LEGACY_ORIGIN || null;
if(prior && (new URL(prior).origin!==prior || !prior.startsWith('https://'))) throw Error('Set an exact HTTPS origin without a path');
const server=createServer({requestTimeout:15000,headersTimeout:10000},async (req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Type','application/json; charset=utf-8');
  const error=(n,message)=>{res.statusCode=n;res.end(JSON.stringify({error:message}))};
  if(req.url==='/health'&&req.method==='GET')return res.end('{"ok":true}');
  if(req.url!=='/api/game')return error(404,'Not found');
  const from=req.headers.origin;
  if(from&&from!==origin&&from!==prior)return error(403,'请求来源无效');
  if(from===prior){
    res.setHeader('Access-Control-Allow-Origin',prior);res.setHeader('Vary','Origin');
    res.setHeader('Access-Control-Allow-Headers','Authorization,Content-Type');res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS'); res.setHeader('Access-Control-Max-Age','600');
  }
  if(req.method==='OPTIONS'){res.statusCode=204;return res.end()}
  if(req.method!=='POST')return error(405,'Use POST');
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return error(415,'Expected JSON');
  try {
    const action=req.headers['x-wmm-account'];
    if ((action||req.headers['x-wmm-player']) && (from!==origin || req.headers['sec-fetch-site']==='cross-site')) return error(403,'Invalid origin');
    const limit=action==='save'?2*1024*1024:16384;
    let bytes=0; const chunks=[];
    for await(const chunk of req){bytes+=chunk.length;if(bytes>limit)return error(413,'请求过长');chunks.push(chunk)}
    const body=Buffer.concat(chunks);
    const request=new Request(origin+'/api/game',{method:'POST',body,headers:{'content-type':'application/json',origin,authorization:req.headers.authorization||''}});
    const response=await dispatch(req,res,body,request,POST);
    res.statusCode=response.status;res.end(Buffer.from(await response.arrayBuffer()));
  } catch(e) {if(e.status>=400 && e.status<500)return error(e.status,e.message);error(500,'服务器暂时不可用')}
});
server.listen(port,'127.0.0.1',()=>console.log('Ready on loopback',port));
