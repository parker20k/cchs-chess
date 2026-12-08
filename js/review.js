/* CCHS Chess · review.js
   Game review with Stockfish 19 (stockfish-19-lite-single.js + .wasm, next to index.html).
   Accuracy and fairness rules:
   - Fixed search depth (no time limit) and a cleared memory for every position, so every
     device gets exactly the same result.
   - One review per game: the first one is saved (Firestore `reviews`) and everyone loads it.
   - No weaker backup engine: if Stockfish can't load, nothing gets graded.
   - Grades come from how much the move gave away compared with Stockfish's best move,
     in centipawns (100 = one pawn), with separate rules for checkmates. */
const SF_FILE='stockfish-19-lite-single.js',SF_DEPTH=14,REVIEW_V=3,CLAMP=1500;
const CLS={brilliant:{t:'Brilliant',g:'!!',c:'#19c3c9'},great:{t:'Great',g:'!',c:'#5b8cff'},best:{t:'Best',g:'★',c:'#3fd08a'},good:{t:'Good',g:'✓',c:'#9ccc65'},
  book:{t:'Book',g:'B',c:'#c9a06c'},inaccuracy:{t:'Inaccuracy',g:'?!',c:'#f5c518'},miss:{t:'Miss',g:'✕',c:'#ee3e6b'},mistake:{t:'Mistake',g:'?',c:'#ff8a3d'},blunder:{t:'Blunder',g:'??',c:'#ff4b52'}};
const CLS_ORDER=['brilliant','great','best','good','book','inaccuracy','miss','mistake','blunder'];

/* ---------- Stockfish ---------- */
const SF={ready:null,w:null,handler:null,
  init(){if(this.ready)return this.ready;
    this.ready=new Promise((res,rej)=>{let w;try{w=new Worker(SF_FILE)}catch(e){return rej(e)}
      const t=setTimeout(()=>{try{w.terminate()}catch(e){}rej(new Error('Stockfish took too long to start'))},15000);
      w.onmessage=e=>{const l=String(e.data);if(l==='uciok'){w.postMessage('setoption name Hash value 16');w.postMessage('setoption name MultiPV value 2');w.postMessage('isready')}
        else if(l==='readyok'&&!this.w){clearTimeout(t);this.w=w;res(this)}else if(this.handler)this.handler(l)};
      w.onerror=e=>{clearTimeout(t);rej(e)};w.postMessage('uci')});
    return this.ready.catch(e=>{this.ready=null;throw e})},
  send(c){this.w.postMessage(c)},
  until(pred,onLine){return new Promise(r=>{this.handler=l=>{if(onLine)onLine(l);if(pred(l)){this.handler=null;r(l)}}})},
  // Best two moves for the side to move, at a fixed depth, from a clean start every time.
  async analyse(s,ply){this.send('ucinewgame');this.send('isready');await this.until(l=>l==='readyok');
    const L=[];this.send('position fen '+toFen(s,ply));this.send('go depth '+SF_DEPTH);
    await this.until(l=>l.startsWith('bestmove'),l=>{if(!l.startsWith('info')||!l.includes(' pv ')||l.includes('bound'))return;
      const mp=+((l.match(/ multipv (\d+)/)||[0,1])[1]),sc=l.match(/ score (cp|mate) (-?\d+)/);if(sc)L[mp-1]={s:[sc[1],+sc[2]],b:l.split(' pv ')[1].trim().split(' ')[0]}});
    return{s:L[0]?L[0].s:['cp',0],b:L[0]?L[0].b:null,s2:L[1]?L[1].s:null,b2:L[1]?L[1].b:null}}};

/* ---------- scoring helpers (all from the point of view of the player who moved) ---------- */
const cpOf=sc=>!sc?null:sc[0]==='mate'?(sc[1]>0?10000-sc[1]*10:-10000-sc[1]*10):sc[1];   // mate 0 = already checkmated
const clampCp=v=>Math.max(-CLAMP,Math.min(CLAMP,v));
const winPct=cp=>cp>=9000?100:cp<=-9000?0:50+50*(2/(1+Math.exp(-0.00368208*cp))-1);
const fmtEval=(sc,whiteToMove)=>{if(!sc)return'';const k=whiteToMove?1:-1;if(sc[0]==='mate'){const m=sc[1]*k;return m===0?'#':(m>0?'M':'-M')+Math.abs(m)}const v=sc[1]*k/100;return(v>0?'+':'')+v.toFixed(1)};
const pname=p=>PIECE_NAME[p.toLowerCase()];
// What a capture really wins: the piece taken, minus the capturer if it can be taken back.
function netGrab(s,m){if(!m||!m.cap)return 0;const n=make(s,m),back=legal(n).some(x=>x.to===m.to);return V[m.cap.toLowerCase()]-(back?V[m.p.toLowerCase()]:0)}
const mvBy=(s,u)=>u?legal(s).find(m=>uciOf(m)===u):null;
const sanOf=(s,m)=>m?san(s,m,legal(s)):'';
function hits(s,sq){const p=s.b[sq];if(!p)return[];return pseudo({b:s.b,turn:col(p),cr:{K:0,Q:0,k:0,q:0},ep:-1,half:0}).filter(m=>m.from===sq&&m.cap).map(m=>m.to)}

/* ---------- grading one move ---------- */
function grade(R,i){const s=R.states[i],n=R.states[i+1],m=R.moves[i],A=R.ev[i],B=R.ev[i+1],me=s.turn,mine=x=>x&&col(x)===me;
  const bm=mvBy(s,A.b),bmSan=sanOf(s,bm),played=uciOf(m);
  const termB=!legal(n).length,deliversMate=termB&&inCheck(n);
  const bestRaw=cpOf(A.s),afterRaw=deliversMate?10000:termB?0:-cpOf(B.s);
  const hadMate=A.s[0]==='mate'&&A.s[1]>0,beingMated=A.s[0]==='mate'&&A.s[1]<=0;
  const stillMating=deliversMate||(B.s[0]==='mate'&&B.s[1]<0),allowsMate=!termB&&B.s[0]==='mate'&&B.s[1]>0&&!beingMated;
  const mateIn=deliversMate?0:stillMating?-B.s[1]:null;
  const cpLoss=Math.max(0,clampCp(bestRaw)-clampCp(afterRaw));
  const isBest=played===A.b||(!hadMate&&!beingMated&&!allowsMate&&cpLoss<=10)||(hadMate&&stillMating&&mateIn<=A.s[1]-1);
  const prev=i>0?R.res[i-1]:null,recapture=i>0&&R.moves[i-1].cap&&m.to===R.moves[i-1].to;
  const reply=termB?null:mvBy(n,B.b),rSan=sanOf(n,reply);
  let cls,why;
  if(deliversMate){cls='best';why='Checkmate!'}
  else if(i<16&&!hadMate&&!allowsMate&&cpLoss<=60&&(BOOK[R.sans.slice(0,i).map(x=>x.replace(/[+#]/g,'')).join(' ')]||[]).includes(R.sans[i].replace(/[+#]/g,''))){cls='book';why='Book move: part of a well-known opening.'}
  else if(hadMate&&!stillMating){
    if(allowsMate){cls='blunder';why=`You had checkmate in ${A.s[1]} with ${bmSan}, and this lets them checkmate you instead.`}
    else if(afterRaw>=-100){cls='miss';why=A.s[1]===1?`Miss. You had checkmate in one: ${bmSan}.`:`Miss. You had a forced checkmate in ${A.s[1]}, starting with ${bmSan}.`}
    else{cls='blunder';why=`You had checkmate in ${A.s[1]===1?'one':A.s[1]} with ${bmSan}. This move also hands your opponent the advantage.`}}
  else if(hadMate){cls=isBest?'best':'good';why=isBest?`Best move. Checkmate in ${mateIn} is coming.`:`Still checkmates in ${mateIn}, but ${bmSan} was faster.`}
  else if(beingMated){cls=isBest?'best':'inaccuracy';why=isBest?'Best move. Every move loses here, and this one holds out longest.':`Speeds up the checkmate. ${bmSan} would have lasted longer.`}
  else if(allowsMate){cls='blunder';why=B.s[1]===1?`Allows checkmate in one: ${rSan}.`:`Allows a forced checkmate in ${B.s[1]}, starting with ${rSan}.`}
  else if(isBest){
    // a sacrifice = after this move, one of your pieces can be taken for a real gain, and it couldn't before
    const hungBefore=new Set(pseudo({b:s.b,turn:opp(me),cr:{K:0,Q:0,k:0,q:0},ep:-1,half:0}).filter(x=>x.cap&&mine(x.cap)&&x.to!==m.from).map(x=>x.to));
    let sac=null;for(const x of legal(n))if(x.cap&&mine(x.cap)&&!(hungBefore.has(x.to)&&x.to!==m.to)){const g=netGrab(n,x)-(m.cap?V[m.cap.toLowerCase()]:0);if(g>=200&&(!sac||g>sac.g))sac={g,x}}
    const gap=A.s2?clampCp(bestRaw)-clampCp(cpOf(A.s2)):0,won=recapture?0:netGrab(s,m);
    if(sac&&afterRaw>=0&&bestRaw<900&&!recapture&&gap>=60){cls='brilliant';why=`Brilliant! You leave your ${pname(sac.x.cap)} to be taken on ${sqName(sac.x.to)}, and it works.`}
    else if(won>=100){cls='best';why=`Best move. Wins a ${pname(m.cap)}.`}
    else if(A.s2&&gap>=200&&Math.abs(bestRaw)<1000&&!recapture){cls='great';why=`Great find! The only move that ${bestRaw>50?'keeps your advantage':'saves the position'}.`}
    else{cls='best';why=inCheck(n)?'Best move, with check.':'Best move.'}}
  else{cls=cpLoss<=60?'good':cpLoss<=150?'inaccuracy':cpLoss<=300?'mistake':'blunder';
    if(prev&&['mistake','blunder','miss'].includes(prev.cls)&&cpLoss>=150&&afterRaw>=-60)cls='miss';
    const pts=Math.round(cpLoss/100),worth=cpLoss>=100?` Costs about ${pts} point${pts===1?'':'s'} of material.`:'';   // 100 = one pawn = one point
    if(cls==='good')why=`Good move. Best was ${bmSan}.`;
    else if(cls==='miss'){const g=bm&&bm.cap?netGrab(s,bm):0;why=g>=150?`Miss. ${bmSan} would have won a ${pname(bm.cap)}.`:`Miss. ${bmSan} would have punished their last move.`}
    else if(m.cap&&reply&&reply.to===m.to&&V[m.p.toLowerCase()]>V[m.cap.toLowerCase()]+50)why=`Bad trade: your ${pname(m.p)} for their ${pname(m.cap)}.${worth}`;
    else if(reply&&reply.cap&&mine(reply.cap)&&netGrab(n,reply)>=150){const back=netGrab(n,reply)<V[reply.cap.toLowerCase()];
      why=back?`Loses your ${pname(reply.cap)} for a ${pname(reply.p)}: ${rSan}.`:`Hangs your ${pname(reply.cap)}. ${rSan} wins it.`}
    else if(reply&&(()=>{const n2=make(n,reply),tg=hits(n2,reply.to).filter(q=>mine(n2.b[q])&&(n2.b[q].toLowerCase()==='k'||V[n2.b[q].toLowerCase()]>=300));
        if(tg.length>=2){why=`Allows a fork. ${rSan} attacks your ${tg.map(q=>pname(n2.b[q])).join(' and ')}.`;return true}})()){}
    else if(bm&&bm.cap&&netGrab(s,bm)>=150&&netGrab(s,bm)-netGrab(s,m)>=150)why=`Missed a free ${pname(bm.cap)}. ${bmSan} wins it.`;
    else why=`Best was ${bmSan}.${worth}`}
  const loss=Math.max(0,winPct(clampCp(bestRaw))-winPct(clampCp(afterRaw)));
  const acc=Math.max(0,Math.min(100,103.1668*Math.exp(-0.04354*loss)-3.1669));
  return{cls,why,acc,bm,wpWhite:(me==='w'?winPct(afterRaw):100-winPct(afterRaw))/100}}

/* ---------- the review page ---------- */
let RV=null,rvRun=0;
const Review={
  fromGame(){if(!over)return toast('Reviews open once the game is over.');
    const nm=c=>G.mode==='cpu'?(c===G.me?profile.name:botName()):G.mode==='online'?(c===G.me?profile.name:G.opp.name):(c==='w'?'White':'Black');
    this.open({id:G.mode==='online'?'g_'+G.gid:(net.me?'u_'+net.uid+'_':'l_')+G.recId,sans:G.sans.slice(),names:{w:nm('w'),b:nm('b')},me:G.mode==='pvp'?'w':G.me,result:over.t+' · '+over.d,back:'play'})},
  fromHistory(g,owner){const who=owner?owner.username:profile.name,bn=g.mode==='cpu'?BOTS[botIdx(g.botId)].name:g.mode==='online'?g.opp:null;
    const names=g.mode==='pvp'?{w:'White',b:'Black'}:g.me==='w'?{w:who,b:bn}:{w:bn,b:who};
    const id=g.gid?'g_'+g.gid:net.me||owner?'u_'+(owner?owner.uid:net.uid)+'_'+g.id:'l_'+g.id;
    this.open({id,sans:(g.moves||'').split(' ').filter(Boolean),names,me:g.mode==='pvp'?'w':g.me,result:g.reason,back:location.hash.slice(1)||'profile'})},
  async open(d){if(!d.sans.length)return toast('No moves to review.');rvRun++;
    const r=replaySans(d.sans);RV={...d,...r,ev:new Array(r.states.length),res:[],k:r.moves.length-1,flip:d.me==='b',done:false,prog:0,err:null};
    App.go('review');this.render();const R=RV,my=rvRun;
    const ok=x=>x&&x.v===REVIEW_V&&x.n===R.states.length&&Array.isArray(x.ev);
    let saved=store.get('rv3.'+R.id,null);if(!ok(saved)&&R.id[0]!=='l')saved=await api.review(R.id);
    if(my!==rvRun)return;
    if(ok(saved)){R.ev=saved.ev;R.done=true;R.shared=R.id[0]!=='l';for(let i=0;i<R.moves.length;i++)R.res[i]=grade(R,i);this.render();return}
    this.run(my)},
  async run(my){const R=RV;R.err=null;
    try{await SF.init()}catch(e){console.error(e);R.err='Stockfish didn’t load, so this game can’t be reviewed right now. Check your connection and try again.';this.render();return}
    for(let i=0;i<R.states.length;i++){if(my!==rvRun)return;const s=R.states[i];
      R.ev[i]=!legal(s).length?{s:inCheck(s)?['mate',0]:['cp',0],b:null,s2:null,b2:null}:await SF.analyse(s,i);
      if(i>0)R.res[i-1]=grade(R,i-1);R.prog=i+1;if(i%2===0||i===R.states.length-1)this.render(true)}
    R.done=true;this.render();const data={v:REVIEW_V,n:R.states.length,ev:R.ev,sans:R.sans.join(' '),depth:SF_DEPTH};
    try{const keys=store.get('rv3keys',[]).filter(k=>k!==R.id);keys.push(R.id);while(keys.length>20)store.del('rv3.'+keys.shift());store.set('rv3keys',keys);store.set('rv3.'+R.id,data)}catch(e){}
    if(R.id[0]!=='l')api.saveReview(R.id,data)},
  go(k){if(!RV)return;RV.k=Math.max(-1,Math.min(RV.moves.length-1,k));this.render();const m=RV.moves[RV.k];if(m)sound(m.cap?'cap':'move')},
  render(light){const R=RV;if(!R)return;
    $('rvTitle').textContent=`${R.names.w} vs ${R.names.b}`;$('rvSub').textContent=R.result||'';
    const side=c=>{const rs=R.res.filter((r,i)=>r&&R.states[i].turn===c);return{rs,acc:rs.length?Math.round(rs.reduce((a,r)=>a+r.acc,0)/rs.length):null}};
    const W=side('w'),B=side('b');
    const rows=CLS_ORDER.map(k=>`<tr><td class="num">${W.rs.filter(r=>r.cls===k).length}</td><td><span class="cb" style="background:${CLS[k].c}">${CLS[k].g}</span>${CLS[k].t}</td><td class="num">${B.rs.filter(r=>r.cls===k).length}</td></tr>`).join('');
    const prog=R.err?`<div class="rverr"><b>Review unavailable</b><p>${esc(R.err)}</p><button class="btn pri" id="rvRetry">Try again</button></div>`
      :R.done?'':`<div class="rvprog"><span class="think"></span>Analyzing with Stockfish… ${R.prog}/${R.states.length}<div class="pbar"><i style="width:${(R.prog/R.states.length*100).toFixed(0)}%"></i></div><small>Each game is analyzed once and saved, so it’s instant for everyone after this.</small></div>`;
    $('rvSummary').innerHTML=`${prog}<div class="accrow"><div><small>${esc(R.names.w)}</small><b>${W.acc??'–'}${W.acc!=null?'%':''}</b><small>accuracy</small></div><div><small>${esc(R.names.b)}</small><b>${B.acc??'–'}${B.acc!=null?'%':''}</b><small>accuracy</small></div></div>
      <table class="clstab"><tbody>${rows}</tbody></table>${R.done?`<p class="note">Stockfish 19 · depth ${SF_DEPTH}${R.shared?' · saved review, the same for everyone':''}</p>`:''}`;
    if($('rvRetry'))$('rvRetry').onclick=()=>this.run(rvRun);
    const k=R.k,r=k>=0?R.res[k]:null,label=k>=0?`${Math.floor(k/2)+1}${k%2?'…':'.'} ${esc(R.sans[k])}`:'';
    $('rvExplain').innerHTML=k<0?`<b class="ex">Starting position</b><p class="sub">Step through the game with the arrows or your ← → keys.</p>`
      :r?`<div class="exhead"><span class="cb big" style="background:${CLS[r.cls].c}">${CLS[r.cls].g}</span><div><b class="ex">${label} <span style="color:${CLS[r.cls].c}">· ${CLS[r.cls].t}</span></b><p class="sub">${esc(r.why)}</p></div></div>`
      :`<b class="ex">${label}</b><p class="sub">${R.err?'Not graded.':'Still analyzing this move…'}</p>`;
    let h='';for(let i=0;i<R.sans.length;i+=2){h+=`<span class="n">${i/2+1}.</span>`;for(const j of[i,i+1]){if(j>=R.sans.length){h+='<span></span>';continue}const q=R.res[j];
      h+=`<button class="rvm${j===R.k?' cur':''}" data-k="${j}">${q?`<span class="cb" style="background:${CLS[q.cls].c}">${CLS[q.cls].g}</span>`:''}${esc(R.sans[j])}</button>`}}
    const box=$('rvMoves');box.innerHTML=h;const c=box.querySelector('.cur');if(c&&!light){const t=c.offsetTop;if(t<box.scrollTop||t>box.scrollTop+box.clientHeight-34)box.scrollTop=t-box.clientHeight/2}
    this.board();this.bar();this.graph()},
  board(){const R=RV,k=R.k,s=R.states[k+1],m=R.moves[k],r=k>=0?R.res[k]:null;let h='';
    for(let x=0;x<64;x++){const i=R.flip?63-x:x,rr=i>>3,c=i&7,p=s.b[i],hl=m&&(i===m.from||i===m.to);
      h+=`<div class="sq ${(rr+c)&1?'d':'l'}${hl&&!r?' last':''}"${hl&&r?` style="box-shadow:inset 0 0 0 999px ${CLS[r.cls].c}55"`:''}>${p?pieceSvg(p):''}${(R.flip?rr===0:rr===7)?`<span class="co f">${FILES[c]}</span>`:''}${(R.flip?c===7:c===0)?`<span class="co r">${8-rr}</span>`:''}${hl&&i===m.to&&r?`<span class="mk" style="background:${CLS[r.cls].c}">${CLS[r.cls].g}</span>`:''}</div>`}
    $('rvBoard').innerHTML=h;let a='';
    if(r&&r.bm&&!['best','brilliant','great','book'].includes(r.cls)){const xy=q=>{const rr=q>>3,c=q&7;return R.flip?[7-c+.5,7-rr+.5]:[c+.5,rr+.5]};const[x1,y1]=xy(r.bm.from),[x2,y2]=xy(r.bm.to);
      const dx=x2-x1,dy=y2-y1,L=Math.hypot(dx,dy),ux=dx/L,uy=dy/L,ex=x2-ux*.32,ey=y2-uy*.32;
      a=`<line x1="${x1}" y1="${y1}" x2="${ex}" y2="${ey}" stroke="#3fd08a" stroke-width=".17" stroke-linecap="round" opacity=".9"/><polygon points="${x2},${y2} ${ex-uy*.27},${ey+ux*.27} ${ex+uy*.27},${ey-ux*.27}" fill="#3fd08a" opacity=".9"/>`}
    $('rvArrows').innerHTML=a},
  bar(){const R=RV,k=R.k,e=R.ev[k+1],s=R.states[k+1];let wpW=.5,txt='';
    if(e&&e.s){const wp=winPct(cpOf(e.s))/100;wpW=s.turn==='w'?wp:1-wp;txt=fmtEval(e.s,s.turn==='w')}
    const bar=$('rvBar');bar.querySelector('i').style.height=(wpW*100).toFixed(1)+'%';bar.classList.toggle('flip',RV.flip);$('rvBarTxt').textContent=txt;$('rvBarTxt').className=wpW>=.5?'wtxt':'btxt'},
  graph(){const R=RV,N=R.moves.length;if(!N){$('rvGraph').innerHTML='';return}
    const W=600,H=110,pts=[[0,.5]];for(let i=0;i<N;i++){const r=R.res[i];if(!r)break;pts.push([i+1,r.wpWhite])}
    const x=i=>(i/N*W).toFixed(1),y=v=>(H-v*H).toFixed(1);
    const area=`M0,${H} `+pts.map(([i,v])=>`L${x(i)},${y(v)}`).join(' ')+` L${x(pts[pts.length-1][0])},${H} Z`;
    const dots=R.res.map((r,i)=>r&&['blunder','mistake','miss','brilliant','great'].includes(r.cls)?`<circle cx="${x(i+1)}" cy="${y(r.wpWhite)}" r="4.5" fill="${CLS[r.cls].c}" stroke="#101c55" stroke-width="1.5"/>`:'').join('');
    const cur=R.k>=0?`<line x1="${x(R.k+1)}" x2="${x(R.k+1)}" y1="0" y2="${H}" stroke="#e3121b" stroke-width="2"/>`:'';
    $('rvGraph').innerHTML=`<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="Who was winning over the game"><rect width="${W}" height="${H}" fill="#1b2350"/><path d="${area}" fill="#eef1f8"/><line x1="0" x2="${W}" y1="${H/2}" y2="${H/2}" stroke="#8a93b8" stroke-dasharray="4 4" stroke-width="1"/>${cur}${dots}</svg>`}
};
$('rvMoves').addEventListener('click',e=>{const b=e.target.closest('[data-k]');if(b)Review.go(+b.dataset.k)});
$('rvFirst').onclick=()=>Review.go(-1);$('rvPrev').onclick=()=>Review.go(RV.k-1);$('rvNext').onclick=()=>Review.go(RV.k+1);$('rvLast').onclick=()=>Review.go(RV.moves.length-1);
$('rvFlip').onclick=()=>{RV.flip=!RV.flip;Review.render()};$('rvBack').onclick=()=>{rvRun++;App.go(RV&&RV.back||'play')};
$('rvGraph').addEventListener('click',e=>{if(!RV||!RV.moves.length)return;const r=$('rvGraph').getBoundingClientRect();Review.go(Math.round((e.clientX-r.left)/r.width*RV.moves.length)-1)});
document.addEventListener('keydown',e=>{if(location.hash!=='#review'||!RV||e.target.closest('input,select,textarea'))return;
  if(e.key==='ArrowLeft'){e.preventDefault();Review.go(RV.k-1)}else if(e.key==='ArrowRight'){e.preventDefault();Review.go(RV.k+1)}else if(e.key==='Home')Review.go(-1);else if(e.key==='End')Review.go(RV.moves.length-1)});
