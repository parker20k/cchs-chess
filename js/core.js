/* CCHS Chess · core.js
   Shared basics used by every other file: DOM helpers, saved settings, rating math,
   sounds, and the "one tab at a time" lock. Nothing here knows about Firebase or the board. */

/* ---------- DOM + storage helpers ---------- */
const $=id=>document.getElementById(id);
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store={
  get(k,d){try{const v=localStorage.getItem('cc.'+k);return v?JSON.parse(v):d}catch(e){return d}},
  set(k,v){try{localStorage.setItem('cc.'+k,JSON.stringify(v))}catch(e){}},
  del(k){try{localStorage.removeItem('cc.'+k)}catch(e){}}};
// html=true only for markup this site builds itself (badge toasts), never for names or other typed text.
function toast(t,ms=5000,html=false){const box=$('toasts'),el=document.createElement('div');el.className='toast';if(html)el.innerHTML=t;else el.textContent=t;box.appendChild(el);setTimeout(()=>el.remove(),ms)}
const fmtDate=d=>new Date(d).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
// Two-tap confirm for risky buttons: first tap arms it (with a warning label), second tap within 3s does it.
function armed(btn,label,run){if(btn.dataset.armed&&Date.now()<+btn.dataset.armed){delete btn.dataset.armed;btn.classList.remove('armed');run();return}
  const old=btn.dataset.label||btn.textContent;btn.dataset.label=old;btn.dataset.armed=Date.now()+3000;btn.textContent=label;btn.classList.add('armed');
  setTimeout(()=>{if(btn.dataset.armed&&Date.now()>=+btn.dataset.armed){delete btn.dataset.armed;btn.classList.remove('armed');btn.textContent=btn.dataset.label}},3100)}

/* ---------- rating ----------
   Standard Elo. New players move faster (bigger K) so they reach their level quickly.
   Live games use the same formula for both players. */
const START=150,FLOOR=0;
function eloDelta(R,Ro,S,n){const E=1/(1+Math.pow(10,(Ro-R)/400)),K=n<10?48:n<30?32:24;return Math.round(K*(S-E))}
const AVA='pnrbqk';                       // avatar piece for each bot, by index
const OLDBOTS=['wally','grab','bob','count','goose'];
const botIdx=id=>Math.max(0,BOTS.findIndex(b=>b.id===id));

/* ---------- time controls ---------- */
const TC_MS={none:0,'10':600000,'5':300000,'3':180000,'1':60000};
const tcName=(tc,inc)=>tc==='none'?'Unlimited':`${tc} min${inc?' +2':''}`;
function fmtClock(ms){if(ms===Infinity)return'';ms=Math.max(0,ms);const m=Math.floor(ms/60000),s=Math.floor(ms/1000)%60;
  return ms<10000?`0:0${(ms/1000).toFixed(1)}`:`${m}:${String(s).padStart(2,'0')}`}

/* ---------- saved settings (appearance) and last game setup ---------- */
const RMQ=matchMedia('(prefers-reduced-motion: reduce)');
const set=Object.assign({board:'eagles',pieces:'standard',speed:RMQ.matches?'off':'normal',snd:true,hints:true,coords:true,lastmv:true,autoQ:false},store.get('settings',{}));
if(!['standard','merida','chessnut','classic'].includes(set.pieces))set.pieces='standard';   // retired sets (Chunky, Minimal, Wooden, Line Art, Tournament) fall back to Standard
if(!store.get('ps3',0)){set.pieces='standard';store.set('ps3',1);store.set('settings',set)}   // Dec 7: everyone moves to the Standard set once
const saveSet=()=>store.set('settings',set);
// cfg = the choices the New game window opens with (the last ones used)
const cfg=Object.assign({mode:'cpu',bot:2,color:'w',rated:true,tc:'none',inc:false},store.get('setup',{}));
(function migrate(){const old=store.get('play',null);if(!old||store.get('setup',null))return;
  if(old.mode==='pvp')cfg.mode='pvp';if(typeof old.bot==='number')cfg.bot=old.v===2?old.bot:botIdx(OLDBOTS[old.bot]||'eddie');
  if(old.me)cfg.color=old.me;cfg.rated=old.rated!=='0';if(TC_MS[old.tc]!==undefined)cfg.tc=old.tc;cfg.inc=old.inc==='1'})();
if(!(cfg.bot>=0&&cfg.bot<BOTS.length))cfg.bot=2;if(!['w','b','r'].includes(cfg.color))cfg.color='w';if(TC_MS[cfg.tc]===undefined)cfg.tc='none';
const saveCfg=()=>store.set('setup',cfg);

/* ---------- sound: small synthesized wooden knocks, no files ---------- */
let AC=null,OUT=null,audioUnlocked=false;
try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch(e){}
function silentWav(){const n=1600,buf=new ArrayBuffer(44+n*2),v=new DataView(buf),w=(o,t)=>{for(let i=0;i<t.length;i++)v.setUint8(o+i,t.charCodeAt(i))};
  w(0,'RIFF');v.setUint32(4,36+n*2,true);w(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
  v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,n*2,true);
  return URL.createObjectURL(new Blob([buf],{type:'audio/wav'}))}
function audioCtx(){try{
  if(!AC){AC=new(window.AudioContext||window.webkitAudioContext)();const c=AC.createDynamicsCompressor();c.threshold.value=-12;c.knee.value=6;c.ratio.value=4;c.attack.value=.002;c.release.value=.1;
    OUT=AC.createGain();OUT.gain.value=1.4;OUT.connect(c);c.connect(AC.destination)}
  if(AC.state!=='running')AC.resume().catch(()=>{});
  if(!audioUnlocked){audioUnlocked=true;try{const el=new Audio(silentWav());el.setAttribute('playsinline','');el.play().catch(()=>{})}catch(e){}
    const b=AC.createBuffer(1,1,22050),src=AC.createBufferSource();src.buffer=b;src.connect(AC.destination);src.start(0)}
  }catch(e){AC=null}return AC}
for(const ev of['pointerdown','touchend','keydown'])document.addEventListener(ev,()=>audioCtx(),{passive:true});
function knock(a,o,t0,f,g){
  const os=a.createOscillator(),og=a.createGain();os.type='triangle';os.frequency.setValueAtTime(f,t0);os.frequency.exponentialRampToValueAtTime(f*.55,t0+.08);
  og.gain.setValueAtTime(.0001,t0);og.gain.exponentialRampToValueAtTime(g,t0+.003);og.gain.exponentialRampToValueAtTime(.0001,t0+.11);os.connect(og).connect(o);os.start(t0);os.stop(t0+.13);
  const n=Math.floor(a.sampleRate*.025),buf=a.createBuffer(1,n,a.sampleRate),d=buf.getChannelData(0);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/n,3);
  const src=a.createBufferSource(),hp=a.createBiquadFilter(),ng=a.createGain();src.buffer=buf;hp.type='highpass';hp.frequency.value=1800;ng.gain.value=g*.7;src.connect(hp).connect(ng).connect(o);src.start(t0);
  const b=a.createOscillator(),bg=a.createGain();b.frequency.setValueAtTime(f/4,t0);b.frequency.exponentialRampToValueAtTime(f/7,t0+.07);
  bg.gain.setValueAtTime(g*.6,t0);bg.gain.exponentialRampToValueAtTime(.0001,t0+.08);b.connect(bg).connect(o);b.start(t0);b.stop(t0+.1)}
function tone(a,o,t0,f,len,g){const os=a.createOscillator(),gn=a.createGain();os.type='sine';os.frequency.value=f;
  gn.gain.setValueAtTime(.0001,t0);gn.gain.exponentialRampToValueAtTime(g,t0+.015);gn.gain.exponentialRampToValueAtTime(.0001,t0+len);os.connect(gn).connect(o);os.start(t0);os.stop(t0+len+.05)}
function sound(kind,force){if((!set.snd&&!force)||!AC)return;
  const go=()=>{try{const a=AC,o=OUT,t=a.currentTime+.01;
    if(kind==='move')knock(a,o,t,950,.8);else if(kind==='cap'){knock(a,o,t,1300,.65);knock(a,o,t+.06,800,.55)}
    else if(kind==='castle'){knock(a,o,t,900,.55);knock(a,o,t+.12,1050,.55)}else if(kind==='check'){knock(a,o,t,1000,.6);tone(a,o,t+.05,1320,.4,.22)}
    else if(kind==='end'){[523,659,784].forEach((f,i)=>tone(a,o,t+i*.13,f,.9,.22))}else if(kind==='ping'){tone(a,o,t,880,.25,.2);tone(a,o,t+.12,1175,.35,.2)}}catch(e){}};
  if(AC.state==='running')go();else AC.resume().then(go).catch(()=>{})}

/* ---------- one tab at a time ----------
   Only one CCHS Chess tab per browser is "live" (plays, saves games, changes ratings).
   A newly opened tab asks first; "Use here" moves everything to it. */
const TAB={id:Math.random().toString(36).slice(2)+Date.now().toString(36),active:false,onActive:null,onInactive:null};
const tabCh='BroadcastChannel'in window?new BroadcastChannel('cchs-tab'):null;
if(tabCh)tabCh.onmessage=e=>{const d=e.data||{};
  if(d.t==='hello'&&TAB.active)tabCh.postMessage({t:'here',to:d.id});
  if(d.t==='claim'&&d.id!==TAB.id&&TAB.active){TAB.active=false;TAB.onInactive&&TAB.onInactive()}};
function tabCheck(){return new Promise(res=>{if(!tabCh)return res(true);let busy=false;
  const h=e=>{if(e.data&&e.data.t==='here'&&e.data.to===TAB.id)busy=true};tabCh.addEventListener('message',h);
  tabCh.postMessage({t:'hello',id:TAB.id});setTimeout(()=>{tabCh.removeEventListener('message',h);res(!busy)},350)})}
function claimTab(){TAB.active=true;if(tabCh)tabCh.postMessage({t:'claim',id:TAB.id});TAB.onActive&&TAB.onActive()}
