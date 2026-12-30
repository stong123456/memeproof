import {DatabaseSync} from 'node:sqlite'
import {mkdirSync} from 'node:fs'
mkdirSync('.local',{recursive:true})
export const db=new DatabaseSync('.local/watch.sqlite')
db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS targets(id TEXT PRIMARY KEY,creator TEXT,symbol TEXT,twitter TEXT,head TEXT,tail TEXT,done INTEGER DEFAULT 0,latest INTEGER DEFAULT 0,back INTEGER DEFAULT 0,issue TEXT,active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS jobs(id TEXT,sig TEXT,slot INTEGER,at INTEGER,body TEXT,retry INTEGER DEFAULT 0,tries INTEGER DEFAULT 0,PRIMARY KEY(id,sig));
CREATE INDEX IF NOT EXISTS work ON jobs(id,retry,slot);
CREATE TABLE IF NOT EXISTS state(k TEXT PRIMARY KEY,v TEXT);`)
export function register(p){
 if(p?.creator&&p.id)db.prepare('INSERT OR IGNORE INTO targets(id,creator,symbol,twitter) VALUES(?,?,?,?)').run(p.id,p.creator,p.symbol||p.id.slice(0,6),p.twitter||'')
}
export function enqueue(p,rows,back){
 db.exec('BEGIN IMMEDIATE')
 try{
 const ins=db.prepare('INSERT OR IGNORE INTO jobs(id,sig,slot,at) VALUES(?,?,?,?)')
 for(const row of rows)if(!row.err)ins.run(p.id,row.signature,row.slot,row.blockTime*1000||0)
 if(back)db.prepare('UPDATE targets SET tail=?,done=?,back=? WHERE id=?').run(rows.at(-1)?.signature||p.tail,Number(!rows.length),Date.now(),p.id)
 else db.prepare('UPDATE targets SET head=coalesce(?,head),tail=coalesce(tail,?),latest=?,issue=NULL WHERE id=?').run(rows[0]?.signature||null,rows.at(-1)?.signature||null,Date.now(),p.id)
 db.exec('COMMIT')
 }catch(e){db.exec('ROLLBACK');throw e}
}
export function stats(id){
 const pulse=Number(db.prepare("SELECT v FROM state WHERE k='pulse'").get()?.v||0)
 const rows=db.prepare('SELECT t.*,count(j.sig) total,count(j.body) parsed FROM targets t LEFT JOIN jobs j ON t.id=j.id WHERE (?=\'\' OR t.id=?) GROUP BY t.id ORDER BY t.latest DESC').all(id,id)
 return {pulse,rows}
}
export function activity(id,offset=0){
 return db.prepare('SELECT body FROM jobs WHERE id=? AND body IS NOT NULL ORDER BY slot DESC,sig LIMIT 50 OFFSET ?').all(id,offset).map(r=>JSON.parse(r.body))
}
