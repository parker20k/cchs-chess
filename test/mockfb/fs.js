const KEY='mockdb',bc=new BroadcastChannel('mockdb'),subs=new Set();
const load=()=>JSON.parse(localStorage.getItem(KEY)||'{}'),save=d=>localStorage.setItem(KEY,JSON.stringify(d));
const clone=x=>x==null?x:JSON.parse(JSON.stringify(x));
const notify=()=>{bc.postMessage(1);setTimeout(()=>subs.forEach(f=>f()),5)};
bc.onmessage=()=>subs.forEach(f=>f());
export function getFirestore(){return {}}
export function serverTimestamp(){return {__ts:1}}
const fix=v=>{if(v&&typeof v==='object'){if(v.__ts)return Date.now()+(window.__skew||0);if(Array.isArray(v))return v.map(fix);const o={};for(const k in v)o[k]=fix(v[k]);return o}return v};
let n=0;const rid=()=>'id'+Date.now().toString(36)+(n++);
export function collection(db,...p){const base=db&&db.type==='col'?db.path:'';return {type:'col',path:[base,...p].filter(Boolean).join('/')}}
export function doc(db,...p){if(db&&db.type==='col'&&!p.length)p=[rid()];const base=db&&db.type==='col'?db.path:'';const path=[base,...p].filter(Boolean).join('/');return {type:'doc',path,id:path.split('/').pop()}}
export function where(f,op,v){return {k:'w',f,op,v}} export function orderBy(f,d){return {k:'o',f,d}} export function limit(n){return {k:'l',n}}
export function query(c,...cons){return {type:'q',path:c.path,cons}}
const snapDoc=(id,d)=>({id,exists:()=>d!==undefined,data:()=>clone(d)});
export async function getDoc(r){return snapDoc(r.id,load()[r.path])}
function runQ(q){const db=load(),pre=q.path+'/';let rows=Object.entries(db).filter(([k])=>k.startsWith(pre)&&!k.slice(pre.length).includes('/')).map(([k,v])=>({id:k.slice(pre.length),v}));
  for(const c of q.cons||[]){if(c.k==='w')rows=rows.filter(r=>{const x=r.v[c.f];return c.op==='=='?x===c.v:c.op==='>='?x>=c.v:c.op==='<='?x<=c.v:c.op==='array-contains'?Array.isArray(x)&&x.includes(c.v):true});
    if(c.k==='o')rows.sort((a,b)=>(a.v[c.f]>b.v[c.f]?1:-1)*(c.d==='desc'?-1:1));if(c.k==='l')rows=rows.slice(0,c.n)}
  return {docs:rows.map(r=>snapDoc(r.id,r.v))}}
export async function getDocs(q){return runQ(q)}
const applyUpd=(o,d)=>{d=fix(clone(d));for(const k in d){const ps=k.split('.');let t=o;for(let i=0;i<ps.length-1;i++){t[ps[i]]=t[ps[i]]||{};t=t[ps[i]]}t[ps[ps.length-1]]=d[k]}};
export async function setDoc(r,d){const db=load();db[r.path]=fix(clone(d));save(db);notify()}
export async function addDoc(c,d){const r=doc(c);await setDoc(r,d);return r}
export async function updateDoc(r,d){const db=load();if(!db[r.path])throw new Error('not found');applyUpd(db[r.path],d);save(db);notify()}
export async function deleteDoc(r){const db=load();delete db[r.path];save(db);notify()}
function ops(){const L=[];return{L,set(r,d){L.push(db=>{db[r.path]=fix(clone(d))})},update(r,d){L.push(db=>{if(!db[r.path])throw new Error('nf');applyUpd(db[r.path],d)})},delete(r){L.push(db=>{delete db[r.path]})}}}
export function writeBatch(){const o=ops();return {set:o.set,update:o.update,delete:o.delete,async commit(){const db=load();for(const f of o.L)f(db);save(db);notify()}}}
export async function runTransaction(_db,fn){const o=ops(),t={get:async r=>snapDoc(r.id,load()[r.path]),set:(r,d)=>o.set(r,d),update:(r,d)=>o.update(r,d),delete:r=>o.delete(r)};
  const out=await fn(t);const db=load();for(const f of o.L)f(db);save(db);notify();return out}
export function onSnapshot(t,cb,err){let last=null;const run=()=>{const out=t.type==='doc'?snapDoc(t.id,load()[t.path]):runQ(t);const sig=JSON.stringify(t.type==='doc'?load()[t.path]:out.docs.map(d=>[d.id,d.data()]));if(sig===last)return;last=sig;
    if(t.type==='doc'){const d=out.data();out.data=()=>clone(d)}else out.docs.forEach(x=>{const d=x.data();x.data=()=>clone(d)});cb(out)};
  subs.add(run);setTimeout(run,5);return ()=>subs.delete(run)}
