/* CCHS Chess · game.js
   The Play screen: one game at a time (bot, two players on one device, or live via live.js),
   clocks, premoves, drag-and-drop, the board drawing, and the New game window.
   Game settings are only chosen in the New game window, never during a game. */

let G=null,sel=-1,flip=false,busy=false,over=null,showEnd=false,pend=null,anim=null,noAnim=false,pre=null,gidSeq=0,lastSig='';
const board=$('board');
const cur=()=>G.states[G.states.length-1];
const humanMoved=()=>G.sans.length>=(G.me==='w'?1:2);
const botName=()=>BOTS[G.bot].name;
// SPD (animation speeds) lives in boardkit.js.
function insuff(b){const ps=b.filter(p=>p&&p!=='k'&&p!=='K');return!ps.length||(ps.length===1&&'nbNB'.includes(ps[0]))}

const Game={
  /* ---------- starting games ---------- */
  start(o,from){stopThinking();const s=new Date(),s0=newState(),tc=TC_MS[o.tc]?{base:TC_MS[o.tc],inc:o.inc?2000:0}:null;
    const me=o.mode==='pvp'?'w':(o.color==='r'?(Math.random()<.5?'w':'b'):o.color);
    G={states:[s0],moves:[],sans:[],keys:[key(s0)],tc,clock:tc?{w:tc.base,b:tc.base}:null,clocks:[],ts:0,frozen:false,
       mode:o.mode,me,bot:o.bot,color:o.color,tcKey:o.tc,inc:!!o.inc,tcn:tcName(o.tc,o.inc&&o.tc!=='none'),rated:o.mode==='cpu'&&!!o.rated,
       id:++gidSeq,recId:'b'+s.getTime().toString(36)+Math.random().toString(36).slice(2,6),recorded:false};
    if(from){const r=replaySans(from.sans);Object.assign(G,{states:r.states,moves:r.moves,sans:r.sans,keys:r.states.map(key),recId:from.recId,ts:Date.now(),live:from.live?1:0});
      if(from.clock)G.clock=from.clock;if(G.live)markLive()}
    sel=-1;pre=null;over=null;showEnd=false;pend=null;anim=null;flip=G.mode==='cpu'&&G.me==='b';Game.render(true);maybeCpu()},
  startOnline(id,g){stopThinking();const me=g.players.w===net.uid?'w':'b',ou=g.users.find(u=>u!==net.uid),s0=newState();
    G={states:[s0],moves:[],sans:[],keys:[key(s0)],tc:{base:g.base,inc:g.inc},clock:{w:g.base,b:g.base},clocks:[],ts:Date.now(),frozen:false,
       mode:'online',me,bot:0,tcKey:g.tc,inc:!!g.inc,tcn:tcName(g.tc,g.inc),rated:true,id:++gidSeq,gid:id,recId:id,recorded:false,
       opp:{uid:ou,name:g.names[ou],rating:(g.ratings||{})[ou]??START,avatar:(g.avatars||{})[ou]||'n'},drawFrom:null,syncing:false,spectator:false};
    sel=-1;pre=null;over=null;showEnd=false;pend=null;anim=null;flip=me==='b'},
  inProgress:()=>!!G&&!over&&(G.mode==='online'?!G.spectator:G.sans.length>0),
  inRatedPlay:()=>!!G&&!over&&((G.mode==='online'&&!G.spectator)||(G.rated&&humanMoved())),
  canLeave:()=>!(G&&G.mode==='online'&&!over&&!G.spectator),
  // A live game is starting: a rated bot game in progress counts as left (a loss).
  // A friend's live game starts: a bot game in progress is paused, not lost (see Paused below).
  leaveForLive(){if(G&&G.mode==='cpu'&&!over&&G.sans.length){Paused.save();toast(`Your game vs ${botName()} is paused. You can finish it after this one.`)}
    stopThinking()},

  /* ---------- moves ---------- */
  pushMove(m){const s=cur(),n=make(s,m);G.sans.push(san(s,m,legal(s)));G.states.push(n);G.moves.push(m);G.keys.push(key(n))},
  play(m,remote){const s=cur(),sn=san(s,m,legal(s)),n=make(s,m);
    if(G.tc&&!remote){G.clocks.push(Object.assign({},G.clock));if(G.moves.length)G.clock[s.turn]-=Date.now()-G.ts;G.clock[s.turn]+=G.tc.inc;G.ts=Date.now()}
    G.states.push(n);G.moves.push(m);G.sans.push(sn);G.keys.push(key(n));
    if(G.mode==='cpu'&&G.rated&&!G.live&&humanMoved()){G.live=1;markLive()}else if(G.live)markLive();
    if(G.mode==='pvp'||s.turn===G.me)sel=-1;pend=null;const r=Game.result();if(r)Game.finish(r);
    anim=noAnim?null:m;noAnim=false;Game.render();
    if(over)sound('end');else if(/[+#]$/.test(sn))sound('check');else sound(m.castle?'castle':m.cap?'cap':'move');
    if(G.mode==='online'&&!remote)Live.sendMove();
    if(over)pre=null;else firePre();
    maybeCpu()},
  result(){const s=cur(),ls=legal(s);
    if(!ls.length)return inCheck(s)?{winner:opp(s.turn),d:'Checkmate.'}:{winner:null,d:'Stalemate: no legal moves, but no check.'};
    if(s.half>=100)return{winner:null,d:'Fifty moves without a capture or pawn move.'};
    const k=G.keys[G.keys.length-1];if(G.keys.filter(x=>x===k).length>=3)return{winner:null,d:'The same position came up three times.'};
    if(insuff(s.b))return{winner:null,d:'Not enough material left to checkmate.'};return null},
  left(c){if(!G.tc)return Infinity;let v=G.clock[c];if(G.moves.length&&!over&&!G.frozen&&cur().turn===c)v-=Date.now()-G.ts;return v},
  finish(r){if(G.tc&&G.moves.length&&!G.frozen){const t=cur().turn;G.clock[t]=Math.max(0,Game.left(t));G.frozen=true}   // clocks stop at the real final time
    over=r;over.t=!r.winner?(r.aborted?'Game aborted':'Draw'):G.mode==='cpu'?(r.winner===G.me?'You win!':botName()+' wins'):G.mode==='online'?(r.winner===G.me?'You win!':G.opp.name+' wins'):(r.winner==='w'?'White':'Black')+' wins';
    if(G.mode==='online'&&Live.doc){const u=Live.doc;Live.doc=null;setTimeout(u,2500)}
    showEnd=true;stopThinking();pend=null;sel=-1;pre=null;record()},

  /* ---------- drawing ---------- */
  render(force){if(!G)return;const s=cur(),ls=over?[]:legal(s),last=G.moves[G.moves.length-1],online=G.mode==='online';
    const sig=[G.id,G.states.length,sel,pre?pre.from+'-'+pre.to:'',flip,set.board,set.pieces,set.hints,set.lastmv,set.coords,!!over].join('|');const fresh=force||sig!==lastSig||!!anim;lastSig=sig;
    if(fresh){const tg=new Map();if(sel>=0&&set.hints)for(const m of(canPre()?preMoves():ls))if(m.from===sel)tg.set(m.to,!!s.b[m.to]);
      const chk=inCheck(s)?kingSq(s,s.turn):-1;let h='';
      for(let k=0;k<64;k++){const i=flip?63-k:k,r=i>>3,c=i&7,p=s.b[i];
        const cls=['sq',(r+c)&1?'d':'l',set.lastmv&&last&&(i===last.from||i===last.to)?'last':'',i===sel?'sel':'',pre&&(i===pre.from||i===pre.to)?'pre':'',i===chk?'chk':'',tg.has(i)?(tg.get(i)?'tc':'t'):''].join(' ');
        h+=`<div class="${cls}" data-i="${i}" role="button" tabindex="0" aria-label="${sqName(i)}${p?' '+(isW(p)?'white ':'black ')+PIECE_NAME[p.toLowerCase()]:''}">${p?pieceSvg(p):''}${(flip?r===0:r===7)?`<span class="co f">${FILES[c]}</span>`:''}${(flip?c===7:c===0)?`<span class="co r">${8-r}</span>`:''}</div>`}
      board.innerHTML=h}
    const top=plate(flip?'w':'b'),bot=plate(flip?'b':'w');
    $('pTop').innerHTML=top.html;$('pTop').classList.toggle('on',top.on);$('pBot').innerHTML=bot.html;$('pBot').classList.toggle('on',bot.on);
    const chkTxt=inCheck(s)?' Check!':'';
    $('status').innerHTML=over?esc(over.t):busy?`<span class="think"></span>${esc(botName())} is thinking…`:G.mode==='cpu'?(s.turn===G.me?'Your move.'+chkTxt:esc(botName())+' to move')
      :online?(G.spectator?'Watching':s.turn===G.me?'Your move.'+chkTxt:esc(G.opp.name)+' to move'):(s.turn==='w'?'White':'Black')+' to move.'+chkTxt;
    if(online&&!over&&G.drawFrom===G.opp.uid)$('status').innerHTML+=' <span class="chipy">Draw offered</span>';
    if(pre&&!over)$('status').innerHTML+=` <span class="chipy">Premove ${sqName(pre.from)}→${sqName(pre.to)}</span>`;
    $('sub').textContent=over?over.d:`Move ${Math.floor(G.moves.length/2)+1} · ${G.mode==='cpu'?'vs '+botName()+(G.rated?' · Rated':' · Casual'):online?'Live vs '+G.opp.name+' · Rated':'Two players, one device'} · ${G.tcn}`;
    // live game box: who you're playing and what's at stake, or the "Play here" banner
    const pz=Paused.get(),pb=$('pausedBox'),showP=!!pz&&!(online&&!over)&&!(G.mode==='cpu'&&!over&&G.sans.length);pb.hidden=!showP;
    if(showP)pb.innerHTML=`<div class="paused"><span><b>Paused game vs ${esc(BOTS[pz.bot].name)}</b><small>Move ${Math.floor(pz.sans.length/2)+1} · ${pz.rated?'Rated':'Casual'}${pz.rated&&pz.live?' · counts as a loss if not finished within 3 days':''}</small></span><button class="btn pri" id="bResume">Resume</button></div>`;
    if($('bResume'))$('bResume').onclick=()=>Paused.resume();
    const lb=$('liveBox');lb.hidden=!(online&&!over);
    if(online&&!over){const o=G.opp,r=profile.rating,n=profile.rated||0,st=x=>{const d=eloDelta(r,o.rating,x,n);return(d>=0?'+':'')+d};
      lb.innerHTML=G.spectator?`<div class="spect"><b>This game is being played in another tab or device.</b><button class="btn pri" id="bSeat">Play here</button></div>`
        :`<div class="stakes"><span><b class="up">${st(1)}</b><small>Win</small></span><span><b>${st(.5)}</b><small>Draw</small></span><span><b class="down">${st(0)}</b><small>Loss</small></span></div>`;
      if($('bSeat'))$('bSeat').onclick=()=>Live.claimSeat()}
    let mv='';for(let i=0;i<G.sans.length;i+=2)mv+=`<span class="n">${i/2+1}.</span><span class="${i===G.sans.length-1?'cur':''}">${G.sans[i]}</span><span class="${i+1===G.sans.length-1?'cur':''}">${G.sans[i+1]||''}</span>`;
    $('moves').innerHTML=mv||'<div class="empty">No moves yet. White starts.</div>';$('moves').scrollTop=1e6;
    // buttons
    const bu=$('bUndo'),br=$('bResign');
    if(online){const offered=G.drawFrom===G.opp.uid,mine=G.drawFrom===net.uid;bu.textContent=offered?'Accept draw':mine?'Draw offered':'Offer draw';
      bu.disabled=!!over||mine||G.moves.length<2||G.spectator;bu.classList.toggle('pri',offered);bu.title=''}
    else{bu.textContent='Undo';bu.classList.remove('pri');bu.disabled=busy||G.states.length<2||!!G.rated||!!over;bu.title=G.rated?'Undo is off in rated games':''}
    if(!br.dataset.armed){br.textContent=over?'Review':online&&G.moves.length<2?'Abort':'Resign';br.classList.toggle('pri',!!over)}
    br.disabled=over?!G.sans.length:(online&&G.spectator)||!G.sans.length&&!online;
    $('ovPromo').hidden=!pend;
    if(pend){const w=s.turn==='w';$('promoBtns').innerHTML='qrbn'.split('').map(q=>`<button data-q="${q}" aria-label="${PIECE_NAME[q]}">${pieceSvg(w?q.toUpperCase():q)}</button>`).join('')}
    $('ovEnd').hidden=!showEnd;
    if(over){$('endT').textContent=over.t;$('endD').textContent=over.d;const er=$('endR');er.hidden=over.delta===undefined;
      if(over.delta!==undefined)er.innerHTML=`<span class="${over.delta>=0?'up':'down'}">${over.delta>=0?'+':''}${over.delta}</span> · Rating ${profile.rating}`;
      $('endAgain').textContent=online?'Rematch':'Play again';$('endRev').disabled=!G.sans.length}
    tick();if(anim){slidePieces(board,anim,flip);anim=null}}
};

/* ---------- recording finished games (once) ---------- */
function record(){if(G.recorded||!G.sans.length||over.aborted)return;G.recorded=true;const g0=G;
  const g={id:G.recId,date:Date.now(),mode:G.mode,botId:G.mode==='cpu'?BOTS[G.bot].id:null,me:G.me,winner:over.winner||'d',reason:over.d,tc:G.tcn,n:G.sans.length,moves:G.sans.join(' '),rated:!!G.rated};
  if(G.mode!=='pvp')g.result=!over.winner?'draw':over.winner===G.me?'win':'loss';
  if(G.mode==='online'){g.opp=G.opp.name;g.oppUid=G.opp.uid;g.gid=G.gid}
  const oppElo=G.rated?(G.mode==='online'?G.opp.rating:BOTS[G.bot].elo):null;
  Promise.resolve(api.record(g,oppElo)).then(saved=>{if(G.mode==='cpu')store.del('live');if(!saved)return;
    gamesCache=[saved].concat(gamesCache.filter(x=>x.id!==saved.id));if(saved.delta!==undefined&&G===g0){over.delta=saved.delta;Game.render()}App.refresh()})}
// Rated bot games are marked "in progress" on this device, so closing the tab mid-game still counts.
function markLive(){store.set('live',{id:G.recId,bot:BOTS[G.bot].id,me:G.me,tcn:G.tcn,moves:G.sans.join(' '),uid:net.uid||null})}
// Counts an unfinished rated bot game as a loss (left by closing the tab, or a paused game that ran out of time).
async function recordBotLoss(x,reason,msg){
  const g={id:x.id||('b'+Date.now().toString(36)),date:Date.now(),mode:'cpu',botId:x.bot,me:x.me,winner:x.me==='w'?'b':'w',result:'loss',reason,tc:x.tcn,n:(x.moves||'').split(' ').filter(Boolean).length,moves:x.moves||'',rated:true};
  const saved=await api.record(g,BOTS[botIdx(x.bot)].elo);
  if(saved){gamesCache=[saved].concat(gamesCache.filter(y=>y.id!==saved.id));toast(msg(BOTS[botIdx(x.bot)].name,saved.delta))}}
async function applyLeftGame(){const live=store.get('live');if(!live||(live.uid||null)!==(net.uid||null))return;store.del('live');
  await recordBotLoss(live,'Left a rated game.',(n,d)=>`You left a rated game against ${n}, so it counted as a loss (${d}).`)}

/* ---------- pausing a bot game for a friend's challenge ----------
   Accepting a live game pauses the bot game in progress (saved on this device). Afterwards
   "Resume" puts it back exactly as it was, clocks included. It can't be used to dodge a loss:
   a paused rated game counts as a loss if you start another bot or two-player game instead,
   or if you don't come back within 3 days. Only one game can be paused at a time. */
const PAUSE_MS=3*864e5;
const Paused={
  get(){const p=store.get('paused',null);return p&&(p.uid||null)===(net.uid||null)?p:null},
  save(){const snap={uid:net.uid||null,at:Date.now(),bot:G.bot,me:G.me,color:G.color,rated:G.rated,tcKey:G.tcKey,inc:G.inc,tcn:G.tcn,sans:G.sans.slice(),
      clock:G.tc?{w:Math.max(0,Game.left('w')),b:Math.max(0,Game.left('b'))}:null,recId:G.recId,live:!!G.live};
    const old=this.get();if(old){store.del('paused');this.lose(old,'Paused game replaced by another.')}
    store.set('paused',snap);store.del('live')},        // paused, not abandoned
  resume(){const p=this.get();if(!p)return;if(!Game.canLeave())return toast('Finish your live game first.');store.del('paused');showEnd=false;
    Game.start({mode:'cpu',bot:p.bot,color:p.me,rated:p.rated,tc:p.tcKey,inc:p.inc},p);App.go('play');toast(`Back to your game vs ${BOTS[p.bot].name}.`)},
  // Drop the paused game; a rated one counts as a loss.
  async forfeit(why){const p=this.get();if(!p)return;store.del('paused');await this.lose(p,why)},
  async lose(p,why){if(!p.rated||!p.live)return;
    await recordBotLoss({id:p.recId,bot:BOTS[p.bot].id,me:p.me,tcn:p.tcn,moves:p.sans.join(' ')},why||'Paused game not finished.',
      (n,d)=>`Your paused game vs ${n} counted as a loss (${d}).`);App.refresh()},
  async expire(){const p=this.get();if(p&&Date.now()-p.at>PAUSE_MS)await this.forfeit('Paused game not finished within 3 days.')}};

/* ---------- bots ---------- */
let WK=null;
function botWorker(){if(WK)return WK;try{WK=new Worker('js/bot-worker.js')}catch(e){WK=null}return WK}
function stopThinking(){if(busy&&WK){WK.terminate();WK=null}busy=false}
const THINK=[[700,1600],[900,2000],[1100,2400],[1400,3200],[1500,3400],[1900,4600]];
function thinkTime(s){const ls=legal(s),tc=G.tc;if(ls.length===1)return tc?300:600;const[a,b]=THINK[G.bot];let t=a+Math.random()*(b-a);
  t*=Math.min(1.35,.55+ls.length/45);if(inCheck(s))t*=1.15;if(G.sans.length<2)t*=.6;
  if(tc)t=Math.max(200,Math.min(t,Game.left(s.turn)/32+tc.inc*.7));return Math.round(t)}
function maybeCpu(){if(over||G.mode!=='cpu'||cur().turn===G.me)return;busy=true;Game.render();const tok=G,s=cur(),t0=Date.now(),wait=thinkTime(s);
  const done=r=>{if(G!==tok||!busy)return;const m=r&&legal(s).find(x=>x.from===r.from&&x.to===r.to&&(x.promo||null)===r.promo);
    setTimeout(()=>{if(G!==tok||!busy)return;busy=false;if(m)Game.play(m);else Game.render()},Math.max(0,wait-(Date.now()-t0)))};
  const w=botWorker();
  if(w){w.onmessage=e=>done(e.data);w.onerror=()=>{WK=null;done(best(s,G.bot,G.sans))};w.postMessage({s,bot:G.bot,sans:G.sans.slice(),budget:Math.max(250,wait-150)})}
  else setTimeout(()=>done(best(s,G.bot,G.sans,Math.max(250,wait-150))),50)}

/* ---------- clocks ---------- */
function tick(){if(!G||!G.tc)return;for(const c of['w','b']){const el=document.querySelector(`#v-play .clk[data-c="${c}"]`);if(!el)continue;const v=Game.left(c);
    el.textContent=fmtClock(v);el.classList.toggle('low',v<Math.min(20000,G.tc.base*.17))}
  if(G.mode==='online'){Live.checkFlags();return}
  if(!over&&G.moves.length){const c=cur().turn;if(Game.left(c)<=0){const o=opp(c);G.clock[c]=0;G.frozen=true;
    Game.finish(insuff(cur().b.map(p=>p&&col(p)===o?p:(p&&p.toLowerCase()==='k'?p:null)))?{winner:null,d:'Time ran out, but the other side can’t checkmate.'}:{winner:o,d:'On time.'});Game.render();sound('end')}}}
setInterval(()=>{if(TAB.active)tick()},100);

/* ---------- player plates ---------- */
function plate(c){const s=cur(),start={p:8,n:2,b:2,r:2,q:1},have={p:0,n:0,b:0,r:0,q:0},o=opp(c);
  for(const p of s.b)if(p&&col(p)===o&&p.toLowerCase()!=='k')have[p.toLowerCase()]++;
  let caps='';for(const t of'qrbnp')for(let i=0;i<Math.max(0,start[t]-have[t]);i++)caps+=pieceSvg(o==='w'?t.toUpperCase():t);
  let me=0,them=0;for(const p of s.b)if(p){const v=V[p.toLowerCase()];col(p)===c?me+=v:them+=v}
  const adv=Math.round((me-them)/100),bot=G.mode==='cpu'&&c!==G.me,rival=G.mode==='online'&&c!==G.me;
  const name=rival?G.opp.name:bot?botName():G.mode==='pvp'?(c==='w'?'White':'Black'):profile.name;
  const small=rival?`Rating ${G.opp.rating} · ${c==='w'?'White':'Black'}`:bot?`${BOTS[G.bot].elo} · bot`:G.mode==='pvp'?'Local player':`${G.rated?'Rating '+profile.rating:'Casual'} · ${c==='w'?'White':'Black'}`;
  const av=rival?(G.opp.avatar||'n'):bot?AVA[G.bot]:G.mode==='pvp'?'k':profile.avatar;
  const who=rival?`<a class="who" href="#u-${esc(G.opp.uid)}"><b>${esc(name)}</b><small>${small}</small></a>`:`<span class="who"><b>${esc(name)}</b><small>${small}</small></span>`;
  return{on:!over&&s.turn===c,html:`<span class="ava${c==='w'&&!bot?' avw':''}">${pieceSvg(c==='w'?av.toUpperCase():av)}</span>${who}<span class="caps" aria-label="Captured">${caps}</span>${adv>0?`<span class="adv">+${adv}</span>`:''}${G.tc?`<span class="clk" data-c="${c}">${fmtClock(Game.left(c))}</span>`:''}`}}

/* ---------- input: tap, drag, premove ---------- */
const canAct=()=>TAB.active&&!over&&!busy&&!pend&&(G.mode==='pvp'||cur().turn===G.me)&&!(G.mode==='online'&&(G.syncing||G.spectator));
const canPre=()=>TAB.active&&(G.mode==='cpu'||(G.mode==='online'&&!G.spectator))&&!over&&!pend&&cur().turn!==G.me;
function preMoves(){const s=cur();return pseudo({b:s.b,turn:G.me,cr:s.cr,ep:-1,half:s.half})}
function firePre(){if(!pre||over||G.mode==='pvp'||cur().turn!==G.me)return;const p=pre;pre=null;
  const m=legal(cur()).find(x=>x.from===p.from&&x.to===p.to&&(!x.promo||x.promo==='q'));
  if(m){const tok=G;setTimeout(()=>{if(G===tok&&!over&&cur().turn===G.me&&!busy)Game.play(m)},Math.max(60,SPD[set.speed]*.6))}else Game.render(true)}
function tap(sq){
  if(canPre()){const p=cur().b[sq];
    if(sel>=0&&sel!==sq&&preMoves().some(m=>m.from===sel&&m.to===sq)){pre={from:sel,to:sq};sel=-1;Game.render();return}
    if(p&&col(p)===G.me){sel=sel===sq?-1:sq;Game.render();return}
    sel=-1;pre=null;Game.render();return}
  if(!canAct())return;const s=cur();
  if(sel>=0){const ms=legal(s).filter(m=>m.from===sel&&m.to===sq);
    if(ms.length){if(ms.length>1){if(set.autoQ){Game.play(ms.find(m=>m.promo==='q'));return}pend=ms;Game.render();return}Game.play(ms[0]);return}}
  const p=s.b[sq];sel=(p&&col(p)===s.turn&&sel!==sq)?sq:-1;Game.render()}
boardInput(board,{flip:()=>flip,pieceAt:i=>cur().b[i],selected:()=>sel,
  canPick(i){if(!G)return false;const s=cur(),p=s.b[i];return!!p&&((col(p)===s.turn&&canAct())||(canPre()&&col(p)===G.me))},
  select(i){sel=i;Game.render()},deselect(){sel=-1;Game.render()},tap(i){if(G)tap(i)},redraw(){Game.render(true)},
  drop(from,to){if(canPre()&&preMoves().some(m=>m.from===from&&m.to===to)){sel=from;tap(to);return true}
    if(canAct()&&legal(cur()).some(m=>m.from===from&&m.to===to)){noAnim=true;tap(to);if(!pend)noAnim=false;return true}
    return false}});
board.addEventListener('contextmenu',e=>{if(pre||sel>=0){e.preventDefault();pre=null;sel=-1;Game.render()}});
document.addEventListener('keydown',e=>{if(e.key!=='Escape'||!G)return;if(pend){pend=null;sel=-1;Game.render()}else if(pre||sel>=0){pre=null;sel=-1;Game.render()}});
$('promoBtns').addEventListener('click',e=>{const b=e.target.closest('button');if(b&&pend)Game.play(pend.find(m=>m.promo===b.dataset.q))});
$('promoCancel').onclick=()=>{pend=null;sel=-1;noAnim=false;Game.render()};

/* ---------- game buttons ---------- */
function undo(){if(G.mode==='online')return Live.draw();if(busy||G.states.length<2||G.rated||over)return;
  let n=G.mode==='cpu'?(cur().turn===G.me?2:1):1;
  while(n-->0&&G.states.length>1){G.states.pop();G.moves.pop();G.sans.pop();G.keys.pop();if(G.tc)G.clock=G.clocks.pop()}
  if(G.tc)G.ts=Date.now();sel=-1;pre=null;pend=null;anim=null;Game.render();maybeCpu()}
function resign(){if(over)return Review.fromGame();const b=$('bResign');
  if(G.mode==='online'&&G.moves.length<2)return Live.over({winner:null,d:'Game aborted.',aborted:true});
  armed(b,'Sure?',()=>{if(G.mode==='online')return Live.over({winner:opp(G.me),d:profile.name+' resigned.'});
    const r=G.mode==='cpu'?G.me:cur().turn;Game.finish({winner:opp(r),d:G.mode==='cpu'?'You resigned.':(r==='w'?'White':'Black')+' resigned.'});Game.render();sound('end')})}
// New game during a game: leaving a rated or live game counts as a loss, so it asks first.
function newGamePressed(){const b=$('bNew');if(!Game.inProgress())return NewGame.open();
  const costly=G.mode==='online'||Game.inRatedPlay();
  armed(b,costly?'Leave? It counts as a loss':'Leave this game?',()=>{
    if(G.mode==='online'){if(G.moves.length<2)Live.over({winner:null,d:'Game aborted.',aborted:true});else Live.over({winner:opp(G.me),d:profile.name+' resigned.'})}
    else if(G.rated&&humanMoved())Game.finish({winner:opp(G.me),d:'You left a rated game.'});
    NewGame.open()})}
$('bNew').onclick=newGamePressed;$('bUndo').onclick=undo;$('bFlip').onclick=()=>{flip=!flip;Game.render(true)};$('bResign').onclick=resign;
$('endAgain').onclick=async()=>{if(G.mode==='online')return Live.rematch();if(Paused.get())await Paused.forfeit();showEnd=false;Game.start({mode:G.mode,bot:G.bot,color:G.color||G.me,rated:G.rated,tc:G.tcKey,inc:G.inc})};
$('endRev').onclick=()=>{showEnd=false;Review.fromGame()};$('endView').onclick=()=>{showEnd=false;Game.render()};

/* ---------- New game window ----------
   The only place game settings are chosen. It opens with the last settings used. */
const NewGame={
  open(){const ov=$('ngOv');ov.hidden=false;if(cfg.mode==='friend'&&!net.me)cfg.mode='cpu';this.draw();refreshPeople().then(ch=>{if(ch)App.friendsChanged()})},
  close(){$('ngOv').hidden=true},
  draw(){const m=cfg.mode;for(const b of $('ngTabs').children)b.setAttribute('aria-pressed',String(b.dataset.m===m));
    $('ngBotSec').hidden=m!=='cpu';$('ngFriendSec').hidden=m!=='friend';$('ngColorSec').hidden=m==='pvp';$('ngRatedSec').hidden=m!=='cpu';
    const beaten=new Set(gamesCache.filter(g=>g.mode==='cpu'&&g.result==='win').map(g=>g.botId));
    $('ngBots').innerHTML=BOTS.map((b,i)=>`<button class="botc" data-b="${i}" aria-pressed="${i===cfg.bot}"><span class="ava">${pieceSvg(AVA[i])}</span><span class="bn"><b>${b.name}</b><small>${b.blurb}</small></span><span class="elo">${b.elo}${beaten.has(b.id)?'<i class="beat">Beaten</i>':''}</span></button>`).join('');
    if(m==='friend')this.drawFriends();
    for(const b of $('ngColor').children)b.setAttribute('aria-pressed',String(b.dataset.v===cfg.color));
    for(const b of $('ngRated').children)b.setAttribute('aria-pressed',String((b.dataset.v==='1')===!!cfg.rated));
    const sel=$('ngTc');sel.querySelector('option[value="none"]').disabled=m==='friend';if(m==='friend'&&cfg.tc==='none')cfg.tc='5';sel.value=cfg.tc;
    for(const b of $('ngInc').children){b.setAttribute('aria-pressed',String((b.dataset.v==='1')===!!cfg.inc));b.disabled=cfg.tc==='none'}
    $('ngNote').textContent=m==='cpu'?(cfg.rated?`Rated: counts toward your rating (${profile.rating}). No undo, and leaving early counts as a loss.`:'Casual: just for fun. Undo is allowed and your rating stays the same.')
      :m==='friend'?'Live games are always rated. Your friend has 10 minutes to accept.':'Pass the device back and forth. Not rated.';
    const pz=Paused.get();if(pz&&m!=='friend'&&pz.rated&&pz.live)$('ngNote').textContent+=` Starting this game counts your paused game vs ${BOTS[pz.bot].name} as a loss.`;
    const go=$('ngGo');go.textContent=m==='friend'?'Send challenge':'Start game';go.disabled=m==='friend'&&(!net.me||!cfg.friend||!isFriend(cfg.friend))},
  drawFriends(){const box=$('ngFriends');
    if(!net.me){box.innerHTML=`<div class="emptyst"><b>Sign in to play friends</b>Use your Google account, then add classmates by username.</div><button class="btn gbtn" data-signin="1">${GICON}Sign in with Google</button>`;return}
    const fr=net.friends.filter(f=>f.status==='friends').map(f=>net.people[friendOf(f)]||{uid:friendOf(f),username:f.names[friendOf(f)]});
    fr.sort((a,b)=>(b.lastSeen||0)-(a.lastSeen||0));
    if(!fr.length){box.innerHTML='<div class="emptyst"><b>No friends yet</b>Add classmates on the Friends tab, then challenge them here.</div>';return}
    if(!cfg.friend||!fr.some(u=>u.uid===cfg.friend))cfg.friend=fr[0].uid;
    const rank=u=>{const p=presence(u);return p.on?(u.busy?1:0):2};fr.sort((a,b)=>rank(a)-rank(b));
    box.innerHTML=fr.map(u=>{const p=presence(u);return`<button class="frc" data-f="${esc(u.uid)}" aria-pressed="${u.uid===cfg.friend}"><span class="ava">${pieceSvg((u.avatar||'n'))}</span><span class="bn"><b>${esc(u.username)}</b><small><span class="dot${p.on?(u.busy?' busy':' on'):''}"></span>${p.text} · ${u.rating??'–'}</small></span></button>`}).join('')},
  async go(){saveCfg();const m=cfg.mode;if(m!=='friend'&&Paused.get())await Paused.forfeit();
    if(m==='friend'){if(!Game.canLeave())return toast('Finish your current game first.');$('ngGo').disabled=true;const ok=await Live.challenge(cfg.friend,{tc:cfg.tc,inc:cfg.inc,color:cfg.color});$('ngGo').disabled=false;if(ok)this.close();return}
    this.close();App.go('play');Game.start(cfg)}
};
$('ngTabs').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;cfg.mode=b.dataset.m;NewGame.draw()});
$('ngBots').addEventListener('click',e=>{const b=e.target.closest('.botc');if(!b)return;cfg.bot=+b.dataset.b;NewGame.draw()});
$('ngFriends').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.signin)return signIn();if(b.dataset.f){cfg.friend=b.dataset.f;NewGame.draw()}});
$('ngColor').addEventListener('click',e=>{const b=e.target.closest('button');if(b){cfg.color=b.dataset.v;NewGame.draw()}});
$('ngRated').addEventListener('click',e=>{const b=e.target.closest('button');if(b){cfg.rated=b.dataset.v==='1';NewGame.draw()}});
$('ngInc').addEventListener('click',e=>{const b=e.target.closest('button');if(b&&!b.disabled){cfg.inc=b.dataset.v==='1';NewGame.draw()}});
$('ngTc').onchange=e=>{cfg.tc=e.target.value;NewGame.draw()};
$('ngGo').onclick=()=>NewGame.go();$('ngCancel').onclick=()=>NewGame.close();
$('ngOv').addEventListener('click',e=>{if(e.target===$('ngOv'))NewGame.close()});
