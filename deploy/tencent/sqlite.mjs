import {DatabaseSync} from 'node:sqlite';
import {existsSync} from 'node:fs';
const file=process.env.GAME_DB;
if (!file || !existsSync(file)) throw Error('Initialize GAME_DB first with init.mjs');
const db=new DatabaseSync(file,{open:true,timeout:5000,allowExtension:false,readOnly:false});
db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; PRAGMA trusted_schema=OFF');
db.prepare('SELECT code, data, version, created FROM rooms LIMIT 1').get();
const cache=new Map();
export const env={DB:{prepare(sql){
  if (!cache.has(sql)) cache.set(sql,db.prepare(sql));
  const statement=cache.get(sql);
  return { bind(...args){return {
    first(){return statement.get(...args)??null},
    all(){return {results:statement.all(...args)}},
    run(){const {changes}=statement.run(...args);return {meta:{changes}}}
  }}}
}}};
process.on('SIGTERM',()=>{db.close();process.exit(0)});

export {db};
