/* CCHS Chess · puzzles.js
   The Puzzles tab: Puzzle Rush (3 minutes, 3 lives, 3 undos) and the Daily Puzzle (streaks).
   Puzzles come from the Lichess puzzle database (CC0), sampled into data/puzzles.json as
   [id, fen, moves, rating], sorted by rating. In each puzzle the first move is the opponent's;
   after it, the player must find every one of their moves (the opponent's replies play themselves).
   Any move that gives checkmate is accepted on a puzzle's last move. */
const RUSH_MS=180000,RUSH_LIVES=3,RUSH_UNDOS=3,UNDO_WINDOW=2000;
let PZ=null;                     // the puzzle list, loaded the first time the tab opens
const pzLoad=()=>PZ?Promise.resolve(PZ):fetch('data/puzzles.json?v=1').then(r=>{if(!r.ok)throw new Error('puzzles '+r.status);return r.json()}).then(d=>PZ=d);

/* ---------- one puzzle position on a board ---------- */
function stateFromFen(fen){const [pos,turn,cas,ep,half]=fen.split(' ');
  return{b:fromFen(pos),turn,cr:{K:+cas.includes('K'),Q:+cas.includes('Q'),k:+cas.includes('k'),q:+cas.includes('q')},
    ep:ep==='-'?-1:(8-(+ep[1]))*8+FILES.indexOf(ep[0]),half:+half||0}}
const moveOf=(s,u)=>legal(s).find(m=>uciOf(m)===u)||null;
// A puzzle being played: P = {row, s (position), step (next index into moves), me (player's colour), last, done}
function newPuzzle(row){const s0=stateFromFen(row[1]),moves=row[2].split(' '),first=moveOf(s0,moves[0]);
  return{row,id:row[0],rating:row[3],moves,s:s0,me:opp(s0.turn),step:0,last:null,pending:first,done:false}}
// Returns 'ok' (correct, more to find), 'solved', or 'wrong'.
function tryMove(P,m){const want=P.moves[P.step],n=make(P.s,m),isLast=P.step===P.moves.length-1;
  const right=uciOf(m)===want||(isLast&&inCheck(n)&&!legal(n).length);
  P.s=n;P.last=m;P.step++;if(!right)return'wrong';
  if(P.step>=P.moves.length){P.done=true;return'solved'}
  P.pending=moveOf(P.s,P.moves[P.step]);return'ok'}
function playPending(P){const m=P.pending;if(!m)return;P.pending=null;P.s=make(P.s,m);P.last=m;P.step++;if(PB.P===P)PB.anim=m;sound(m.cap?'cap':'move')}

/* ---------- the shared board for this tab ---------- */
const PB={el:null,P:null,sel:-1,locked:true,onMove:null,mark:null,anim:null,noAnim:false,
  render(){const el=$('pzBoard'),P=this.P||{s:newState(),me:'w',last:null};const s=P.s,flip=P.me==='b',ls=this.locked||!this.P?[]:legal(s);
    const tg=new Map();if(this.sel>=0&&set.hints)for(const m of ls)if(m.from===this.sel)tg.set(m.to,!!s.b[m.to]);
    const chk=inCheck(s)?kingSq(s,s.turn):-1,last=P.last;let h='';
    for(let k=0;k<64;k++){const i=flip?63-k:k,r=i>>3,c=i&7,p=s.b[i];
      const cls=['sq',(r+c)&1?'d':'l',last&&(i===last.from||i===last.to)?'last':'',i===this.sel?'sel':'',i===chk?'chk':'',tg.has(i)?(tg.get(i)?'tc':'t'):'',
        this.mark&&i===this.mark.sq?this.mark.cls:''].join(' ');
      h+=`<div class="${cls}" data-i="${i}" role="button" tabindex="0" aria-label="${sqName(i)}${p?' '+(isW(p)?'white ':'black ')+PIECE_NAME[p.toLowerCase()]:''}">${p?pieceSvg(p):''}${(flip?r===0:r===7)?`<span class="co f">${FILES[c]}</span>`:''}${(flip?c===7:c===0)?`<span class="co r">${8-r}</span>`:''}</div>`}
    el.innerHTML=h;if(this.anim){slidePieces(el,this.anim,flip);this.anim=null}},
  tap(i){const P=this.P;if(!P||this.locked)return;const s=P.s,p=s.b[i];
    if(this.sel>=0){let ms=legal(s).filter(m=>m.from===this.sel&&m.to===i);
      if(ms.length){const want=P.moves[P.step]||'',promo=ms.length>1?(want.slice(0,4)===sqName(this.sel)+sqName(i)&&want[4]?want[4]:'q'):null;
        const m=promo?ms.find(x=>x.promo===promo)||ms[0]:ms[0];this.sel=-1;this.anim=this.noAnim?null:m;this.noAnim=false;this.onMove&&this.onMove(m);return}}
    this.noAnim=false;this.sel=p&&col(p)===s.turn&&s.turn===P.me&&this.sel!==i?i:-1;this.render()}};
boardInput($('pzBoard'),{flip:()=>!!PB.P&&PB.P.me==='b',pieceAt:i=>PB.P.s.b[i],selected:()=>PB.sel,
  canPick(i){const P=PB.P;if(!P||PB.locked)return false;const p=P.s.b[i];return!!p&&col(p)===P.s.turn&&P.s.turn===P.me},
  select(i){PB.sel=i;PB.render()},deselect(){PB.sel=-1;PB.render()},tap:i=>PB.tap(i),redraw:()=>PB.render(),
  drop(from,to){const P=PB.P;if(!P||PB.locked||!legal(P.s).some(m=>m.from===from&&m.to===to))return false;PB.sel=from;PB.noAnim=true;PB.tap(to);return true}});

/* ---------- picking puzzles ---------- */
function pickNear(target,used){const lo=PZ.findIndex(r=>r[3]>=target-40);let c=[];
  for(let i=Math.max(0,lo);i<PZ.length&&PZ[i][3]<=target+40;i++)if(!used.has(PZ[i][0]))c.push(PZ[i]);
  if(!c.length)c=PZ.filter(r=>!used.has(r[0])).sort((a,b)=>Math.abs(a[3]-target)-Math.abs(b[3]-target)).slice(0,20);
  return c[Math.floor(Math.random()*c.length)]}
const todayKey=()=>new Date().toLocaleDateString('en-CA',{timeZone:'America/Chicago'});   // school's day, YYYY-MM-DD
const dayBefore=k=>{const d=new Date(k+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-1);return d.toISOString().slice(0,10)};
function dailyRow(key){const pool=PZ.filter(r=>r[3]>=1000&&r[3]<=1600);let h=2166136261;for(const ch of 'cchs'+key){h^=ch.charCodeAt(0);h=Math.imul(h,16777619)>>>0}return pool[h%pool.length]}

/* ---------- Puzzle Rush ---------- */
const Rush={state:'idle',score:0,lives:0,undos:0,end:0,used:null,undo:null,timer:null,k:0,
  async start(){try{await pzLoad()}catch(e){console.error(e);return toast('Couldn’t load the puzzles. Check your connection.')}
    Object.assign(this,{state:'run',score:0,lives:RUSH_LIVES,undos:RUSH_UNDOS,end:Date.now()+RUSH_MS,used:new Set(),undo:null,k:0});
    clearInterval(this.timer);this.timer=setInterval(()=>this.tick(),100);sound('ping',true);this.next()},
  next(){if(this.state!=='run')return;const row=pickNear(500+this.k*55,this.used);this.k++;this.used.add(row[0]);
    const P=newPuzzle(row);PB.P=P;PB.mark=null;PB.sel=-1;PB.locked=true;PB.onMove=m=>this.move(m);PB.render();Puzzles.panel();
    setTimeout(()=>{if(PB.P!==P||this.state!=='run')return;playPending(P);PB.locked=false;PB.render();Puzzles.panel()},450)},
  move(m){const P=PB.P,before={s:P.s,last:P.last,step:P.step,pending:P.pending},r=tryMove(P,m);sound(m.cap?'cap':'move');
    if(r==='wrong'){this.lives--;PB.locked=true;PB.mark={sq:m.to,cls:'bad'};sound('check');
      this.undo={until:Date.now()+UNDO_WINDOW,before,t:setTimeout(()=>this.afterWrong(),UNDO_WINDOW)};PB.render();Puzzles.panel();return}
    PB.mark={sq:m.to,cls:'good'};
    if(r==='solved'){this.score++;PB.locked=true;PB.render();Puzzles.panel();setTimeout(()=>this.next(),350);return}
    PB.locked=true;PB.render();setTimeout(()=>{if(PB.P!==P||this.state!=='run')return;playPending(P);PB.mark=null;PB.locked=false;PB.render()},300)},
  afterWrong(){if(!this.undo)return;this.undo=null;if(this.lives<=0)return this.finish('Out of lives');this.next()},
  takeBack(){const u=this.undo;if(!u||this.undos<=0||Date.now()>u.until||this.state!=='run')return;clearTimeout(u.t);this.undo=null;
    this.undos--;this.lives++;Object.assign(PB.P,u.before);PB.mark=null;PB.locked=false;PB.render();Puzzles.panel()},
  tick(){if(this.state!=='run')return clearInterval(this.timer);if(Date.now()>=this.end)return this.finish('Time’s up');Puzzles.clock()},
  async finish(why){if(this.state!=='run')return;this.state='over';this.why=why;clearInterval(this.timer);if(this.undo){clearTimeout(this.undo.t);this.undo=null}
    PB.locked=true;sound('end',true);const st=api.puzzleStats();this.newBest=this.score>(st.rushBest||0);
    if(this.newBest)await api.savePuzzle({rushBest:this.score});Puzzles.panel();Badge.check()},
  quit(){if(this.state==='run'){clearInterval(this.timer);if(this.undo)clearTimeout(this.undo.t);this.undo=null}this.state='idle';PB.P=null;PB.render()}};

/* ---------- Daily Puzzle ---------- */
const Daily={key:null,solvedToday:false,
  async open(){try{await pzLoad()}catch(e){console.error(e);return toast('Couldn’t load the puzzles. Check your connection.')}
    this.key=todayKey();const st=api.puzzleStats();this.solvedToday=st.dailyDate===this.key;
    const P=newPuzzle(dailyRow(this.key));PB.P=P;PB.mark=null;PB.sel=-1;PB.locked=true;PB.onMove=m=>this.move(m);PB.render();Puzzles.panel();
    setTimeout(()=>{if(PB.P!==P)return;playPending(P);PB.locked=false;PB.render();Puzzles.panel()},450)},
  move(m){const P=PB.P,before={s:P.s,last:P.last,step:P.step,pending:P.pending},r=tryMove(P,m);sound(m.cap?'cap':'move');
    if(r==='wrong'){PB.locked=true;PB.mark={sq:m.to,cls:'bad'};this.msg='Not quite. Try again.';PB.render();Puzzles.panel();
      setTimeout(()=>{if(PB.P!==P)return;Object.assign(P,before);PB.mark=null;PB.locked=false;this.msg='';PB.render();Puzzles.panel()},900);return}
    PB.mark={sq:m.to,cls:'good'};PB.locked=true;PB.render();
    if(r==='solved')return this.solved();
    setTimeout(()=>{if(PB.P!==P)return;playPending(P);PB.mark=null;PB.locked=false;PB.render()},300)},
  async solved(){sound('end',true);const st=api.puzzleStats();
    if(st.dailyDate!==this.key){const streak=st.dailyDate===dayBefore(this.key)?(st.dailyStreak||0)+1:1;
      await api.savePuzzle({dailyDate:this.key,dailyStreak:streak,dailyBest:Math.max(st.dailyBest||0,streak)})}
    this.solvedToday=true;Puzzles.panel();Badge.check()}};

/* ---------- the tab ---------- */
let pzMode='rush';
const hearts=(n,max)=>Array.from({length:max},(_,i)=>`<span class="heart${i<n?'':' lost'}" aria-hidden="true">♥</span>`).join('');
const Puzzles={
  open(){if(pzMode==='daily'&&!PB.P)Daily.open();this.panel();PB.render()},
  setMode(m){if(m===pzMode)return;if(Rush.state==='run'&&m!=='rush')return toast('Finish or quit your Rush run first.');pzMode=m;
    if(m==='daily')Daily.open();else{Rush.quit();PB.render()}this.panel()},
  clock(){const el=$('rushClock');if(!el)return;const ms=Math.max(0,Rush.end-Date.now()),s=Math.ceil(ms/1000);el.textContent=`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;el.classList.toggle('low',ms<20000);
    const u=$('rushUndo');if(u){const open=Rush.undo&&Rush.undos>0&&Date.now()<Rush.undo.until;u.disabled=!open;u.classList.toggle('pulse',!!open)}},
  panel(){const st=api.puzzleStats(),box=$('pzPanel'),P=PB.P,side=P?(P.me==='w'?'White':'Black'):'';
    const tabs=`<div class="seg" id="pzTabs"><button data-m="rush" aria-pressed="${pzMode==='rush'}">Puzzle Rush</button><button data-m="daily" aria-pressed="${pzMode==='daily'}">Daily puzzle</button></div>`;
    let h='';
    if(pzMode==='rush'){
      if(Rush.state==='idle')h=`<h2>Puzzle Rush</h2><p class="sub">Solve as many puzzles as you can in 3 minutes. They start easy and get harder.</p>
        <ul class="rules"><li>A wrong move costs a life. You have 3.</li><li>Pressed <b>Undo</b> within 2 seconds of a mistake? You get the life back and another try. 3 undos per run.</li><li>The clock never stops.</li></ul>
        <p class="best">Your best: <b>${st.rushBest||0}</b></p><button class="btn pri big" id="rushGo">Start</button>${api.online?'':'<p class="note">Sign in to put your best score on the Puzzle Rush leaderboard.</p>'}`;
      else if(Rush.state==='run')h=`<div class="rushtop"><div><small>Time</small><b id="rushClock" class="rclock">3:00</b></div><div><small>Solved</small><b class="rscore">${Rush.score}</b></div></div>
        <div class="lives" aria-label="${Rush.lives} lives left">${hearts(Rush.lives,RUSH_LIVES)}</div>
        <p class="status">${Rush.undo?'Wrong move!':P&&P.s.turn===P.me&&!PB.locked?`Your move. You’re ${side}.`:'…'}</p>
        <p class="sub">Puzzle ${Rush.k} · rated ${P?P.rating:''}</p>
        <div class="acts2"><button class="btn${Rush.undo&&Rush.undos>0?' pri':''}" id="rushUndo" ${Rush.undo&&Rush.undos>0?'':'disabled'}>Undo (${Rush.undos})</button><button class="btn warn" id="rushQuit">End run</button></div>`;
      else h=`<h2>${esc(Rush.why)}</h2><div class="rushres"><b>${Rush.score}</b><small>puzzles solved</small></div>
        <p class="best">${Rush.newBest?'New personal best!':`Your best: <b>${st.rushBest||0}</b>`}</p>
        <div class="acts2"><button class="btn pri" id="rushGo">Play again</button><button class="btn" id="rushBoard">Leaderboard</button></div>`}
    else{const streakNow=st.dailyDate===todayKey()?(st.dailyStreak||0):st.dailyDate===dayBefore(todayKey())?(st.dailyStreak||0):0;
      h=`<h2>Daily puzzle</h2><p class="sub">${new Date(todayKey()+'T12:00:00').toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'})} · rated ${P?P.rating:''}</p>
        <div class="streak"><b>${streakNow}</b><small>day streak${st.dailyBest?` · best ${st.dailyBest}`:''}</small></div>
        <p class="status">${Daily.solvedToday&&P&&P.done?'Solved! Come back tomorrow for a new one.':Daily.msg?esc(Daily.msg):P&&!PB.locked?`Your move. Find the best move for ${side}.`:Daily.solvedToday?'You already solved today’s puzzle. Play it again if you like.':'…'}</p>
        <p class="note">Everyone at CCHS gets the same puzzle. Solve it every day to keep your streak going. A new one comes at midnight.</p>
        ${P&&P.done?'<button class="btn" id="dailyAgain">Play it again</button>':''}`}
    box.innerHTML=tabs+h;if(Rush.state==='run')this.clock()}};
$('pzPanel').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.m)return Puzzles.setMode(b.dataset.m);
  if(b.id==='rushGo')Rush.start();else if(b.id==='rushUndo')Rush.takeBack();else if(b.id==='rushQuit')armed(b,'End run?',()=>Rush.finish('Run ended'));
  else if(b.id==='rushBoard'){lbKind='rush';App.go('leaderboard')}else if(b.id==='dailyAgain')Daily.open()});
document.addEventListener('keydown',e=>{if(location.hash==='#puzzles'&&(e.key==='u'||e.key==='U')&&!e.target.closest('input,textarea'))Rush.takeBack()});
