/* CCHS Chess · pages.js
   Every screen except Play and Review: Leaderboard, Profile (yours and other players'),
   Friends, Settings and Admin. Also the page router, the `App` hooks other files call,
   and start-up (including the one-tab check). */
const GICON='<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
const signInPanel=(title,text)=>`<div class="panel signin"><div><h2>${title}</h2><p class="sub">${text}</p></div><button class="btn gbtn" data-signin="1">${GICON}Sign in with Google</button></div>`;
const ava=(a,big)=>`<span class="${big?'bigava':'ava'}">${pieceSvg(a||'n')}</span>`;
const plural=(n,w)=>`${n} ${w}${n===1?'':'s'}`;
const ago=t=>{const m=Math.round((Date.now()-t)/60000);return m<2?'just now':m<60?m+' min ago':m<1440?plural(Math.round(m/60),'hour')+' ago':plural(Math.round(m/1440),'day')+' ago'};
const onlineNow=u=>!!u&&!!u.lastSeen&&Date.now()-u.lastSeen<ONLINE_MS;

/* ---------- shared pieces of pages ---------- */
function spark(games){const rg=games.filter(g=>g.ratingAfter!==undefined).slice(0,40).reverse();if(rg.length<2)return'';
  const pts=[rg[0].ratingAfter-(rg[0].delta||0)].concat(rg.map(g=>g.ratingAfter));
  const W=280,H=60,lo=Math.min(...pts),hi=Math.max(...pts),sp=Math.max(1,hi-lo),x=i=>(i/(pts.length-1)*W).toFixed(1),y=v=>(H-4-(v-lo)/sp*(H-8)).toFixed(1);
  return`<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="Rating over the last ${rg.length} rated games"><polyline fill="none" stroke="#fff" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" points="${pts.map((v,i)=>x(i)+','+y(v)).join(' ')}"/></svg>`}
function record3(games){const g=games.filter(x=>x.mode!=='pvp'),w=g.filter(x=>x.result==='win').length,l=g.filter(x=>x.result==='loss').length;return{n:g.length,w,l,d:g.length-w-l}}
// One finished game in a history list. `owner` is set when it's someone else's history.
function gameRow(g,owner){const res=g.mode!=='pvp'?g.result:'draw',lab=g.mode!=='pvp'?({win:'Win',loss:'Loss',draw:'Draw'})[g.result]:(g.winner==='d'?'Draw':(g.winner==='w'?'White':'Black')+' won');
  const side=g.me==='w'?'White':'Black';
  const opp=g.mode==='cpu'?`vs ${BOTS[botIdx(g.botId)].name} · ${side}`:g.mode==='online'?`Live vs ${g.oppUid&&g.oppUid!==net.uid?`<a href="#u-${esc(g.oppUid)}">${esc(g.opp||'player')}</a>`:esc(g.opp||'player')} · ${side}`:'Two players';
  const n=Math.ceil((g.n||0)/2);
  return`<details class="gm"><summary><span class="chip ${res}">${lab}</span><span><b>${opp}</b><div class="meta">${g.delta!==undefined?`<span class="${g.delta>=0?'up':'down'}">${g.delta>=0?'+':''}${g.delta}</span> · `:g.mode==='cpu'?'Casual · ':''}${esc(g.tc)} · ${plural(n,'move')} · ${esc(g.reason)}</div></span><span class="meta dt">${fmtDate(g.date)}</span></summary>
    <div class="mv">${esc(g.moves)}${g.moves?`<button class="btn pri rvbtn" data-rv="${esc(g.id)}"${owner?` data-owner="${esc(owner.uid)}"`:''}>Review this game</button>`:''}</div></details>`}
function miniBoard(b,pcs,ps,cols=4){let h='';for(let i=0;i<pcs.length;i++){const r=Math.floor(i/cols),c=i%cols;h+=`<i class="${(r+c)&1?'d':'l'}">${pcs[i]?pieceSvg(pcs[i],ps):''}</i>`}
  return`<div class="mini ps-${ps}" style="${boardVars(b)};grid-template-columns:repeat(${cols},1fr)">${h}</div>`}

/* ---------- Profile (yours) ---------- */
let profTab='recent';
function renderProfile(){const pg=$('profilePage'),p=profile,on=api.online,games=gamesCache;
  const all=record3(games),bg=games.filter(g=>g.mode==='cpu'),live=record3(games.filter(g=>g.mode==='online'));
  const rows=BOTS.map((b,i)=>{const g=bg.filter(x=>x.botId===b.id),w=g.filter(x=>x.result==='win').length,l=g.filter(x=>x.result==='loss').length;
    return`<tr><td><span class="bcell">${ava(AVA[i])}${b.name}${w?'<span class="beat">Beaten</span>':''}</span></td><td class="num">${b.elo}</td><td class="num">${w}</td><td class="num">${l}</td><td class="num">${g.length-w-l}</td></tr>`}).join('');
  const tot=Math.max(1,all.n),days=renameDaysLeft();
  pg.innerHTML=`<h1>Profile</h1><p class="lede">${on?'Your account. Your rating and games follow you to any computer you sign in on.':'Your record and recent games, saved on this device.'}</p>
  ${!on?`<div style="margin-bottom:20px">${signInPanel('Sign in to save your progress',`Use your Google account to keep your rating on every computer, add friends and get on the leaderboard. Your account rating starts at ${START}.`)}</div>`:''}
  <div class="cols3"><div class="panel me">
    <div class="bigava avw">${pieceSvg((p.avatar||'n').toUpperCase())}</div>
    ${on?`<span class="lbl">Username</span><div class="uname">${esc(p.name)}</div>
      <button class="btn" id="pRename" style="width:100%" ${canRename()?'':'disabled'}>Change username</button>${canRename()?'':net.me.nameLocked?'<p class="note">An admin set your username. Ask them if you want it changed.</p>':`<p class="note">You can change it again in ${plural(days,'day')}.</p>`}`
      :`<label class="lbl" for="pName">Display name</label><input type="text" id="pName" maxlength="20" value="${esc(p.name)}" autocomplete="off">`}
    <span class="lbl">Avatar</span>
    <div class="avas" id="pAvas">${'kqrbnp'.split('').map(a=>`<button data-a="${a}" aria-pressed="${a===p.avatar}" aria-label="${PIECE_NAME[a]}">${pieceSvg(a.toUpperCase())}</button>`).join('')}</div>
    <div class="rating"><small class="sub">Rating</small><b class="rnum">${p.rating}</b><span class="sub">${p.rated?`Peak ${p.peak} · ${plural(p.rated,'rated game')}`:`Everyone starts at ${START}. Play a rated game to move up.`}</span>${spark(games)}</div>
    ${on?'<button class="btn" id="pOut" style="width:100%;margin-top:14px">Sign out</button>':''}
  </div>
  <div class="stack">
    <div class="panel"><h2>Your record</h2>
      <div class="tiles"><div class="tile"><b>${all.n}</b><small>Games</small></div><div class="tile"><b>${all.w}</b><small>Wins</small></div><div class="tile"><b>${all.l}</b><small>Losses</small></div><div class="tile"><b>${all.d}</b><small>Draws</small></div></div>
      <div class="bar" aria-label="${all.w} wins, ${all.d} draws, ${all.l} losses"><i style="width:${all.w/tot*100}%;background:var(--win)"></i><i style="width:${all.d/tot*100}%;background:#c9d1ec"></i><i style="width:${all.l/tot*100}%;background:var(--loss)"></i></div>
      ${on?`<p class="note">Live games against friends: ${live.w} won, ${live.l} lost, ${live.d} drawn.</p>`:''}
      <p class="note">Puzzle Rush best: <b>${api.puzzleStats().rushBest}</b> · Longest daily puzzle streak: <b>${api.puzzleStats().dailyBest}</b></p></div>
    <div class="panel"><h2>Badges <small class="sub">${Badge.count(Badge.mine())} of ${BADGES.length}</small></h2>${Badge.shelf(Badge.mine())}</div>
  </div>
  <div class="panel gpanel"><div class="seg" id="pgTabs"><button data-g="recent" aria-pressed="${profTab==='recent'}">Recent games</button><button data-g="bots" aria-pressed="${profTab==='bots'}">Record by bot</button></div>
    ${profTab==='bots'?`<div class="scrollbox"><table><thead><tr><th>Bot</th><th class="num">Rating</th><th class="num">W</th><th class="num">L</th><th class="num">D</th></tr></thead><tbody>${rows}</tbody></table></div>`
      :`<div class="games scrollbox">${games.slice(0,30).map(g=>gameRow(g)).join('')||'<div class="emptyst"><b>No finished games yet</b>Finish a game and it shows up here. Tap a game to see its moves.</div>'}</div>`}</div>
  </div>`;
  $('pgTabs').onclick=e=>{const b=e.target.closest('button');if(b){profTab=b.dataset.g;renderProfile()}};
  if($('pOut'))$('pOut').onclick=signOutNow;
  if($('pRename'))$('pRename').onclick=()=>nameDialog('rename');
  if($('pName'))$('pName').onchange=async e=>{await api.saveLook(profile.avatar,e.target.value.trim().slice(0,20)||'Player');Game.render();renderProfile()};
  $('pAvas').onclick=async e=>{const b=e.target.closest('button');if(!b)return;await api.saveLook(b.dataset.a);Game.render();renderProfile()}}

/* ---------- Profile (someone else) ---------- */
let viewing=null;      // {uid,user,games} for the profile on screen
async function renderUser(uid){const pg=$('userPage');
  if(uid===net.uid)return App.go('profile');
  if(!net.me){pg.innerHTML=`<h1>Player</h1>${signInPanel('Sign in to see players','Profiles are only visible to signed-in classmates.')}`;return}
  if(!viewing||viewing.uid!==uid){pg.innerHTML='<h1>Player</h1><p class="lede">Loading…</p>';
    try{const[user,games]=await Promise.all([api.user(uid),api.games(uid)]);viewing={uid,user,games}}catch(e){console.error(e);viewing={uid,user:null,games:[]}}
    if(location.hash!=='#u-'+uid)return}
  const u=viewing.user;if(!u){pg.innerHTML='<h1>Player not found</h1><p class="lede">This account doesn’t exist anymore.</p>';return}
  const r=record3(viewing.games),h2h=record3(gamesCache.filter(g=>g.mode==='online'&&g.oppUid===uid));
  const fr=net.friends.find(f=>f.id===pairId(net.uid,uid)),friends=fr&&fr.status==='friends';
  const btns=friends?`<button class="btn pri" data-ch="${esc(uid)}">Challenge</button>`
    :!fr?`<button class="btn pri" data-add="1">Add friend</button>`:fr.to===net.uid?`<button class="btn pri" data-acc="${esc(fr.id)}">Accept friend request</button>`:'<span class="chip draw">Friend request sent</span>';
  if(net.admin)Admin.emails([uid]).then(m=>{const e=$('uEmail');if(e)e.textContent=m[uid]||'No email saved yet'});
  pg.innerHTML=`<p class="crumb"><a href="#leaderboard">← Leaderboard</a> · <a href="#friends">Friends</a></p>
  <div class="cols3"><div class="panel me">
    <div class="bigava avw">${pieceSvg((u.avatar||'n').toUpperCase())}</div>
    <div class="uname">${esc(u.username)}</div>
    <p class="sub">${onlineNow(u)?`<span class="dot ${u.busy?'busy':'on'}"></span>${presence(u).text}`:u.lastSeen?'<span class="dot"></span>Last seen '+ago(u.lastSeen):''}${net.admin&&u.blocked?' · <b>Blocked</b>':''}</p>${net.admin?'<p class="aemail" id="uEmail">Loading email…</p>':''}
    <div class="rating"><small class="sub">Rating</small><b class="rnum">${u.rating}</b><span class="sub">Peak ${u.peak||u.rating} · ${plural(u.rated||0,'rated game')}</span>${spark(viewing.games)}</div>
    <div class="ubtns">${btns}<button class="btn warn" data-report="1">Report name</button></div>
  </div>
  <div class="stack">
    <div class="panel"><h2>Record</h2><div class="tiles"><div class="tile"><b>${r.n}</b><small>Games</small></div><div class="tile"><b>${r.w}</b><small>Wins</small></div><div class="tile"><b>${r.l}</b><small>Losses</small></div><div class="tile"><b>${r.d}</b><small>Draws</small></div></div><p class="note">Puzzle Rush best: <b>${u.rushBest||0}</b></p></div>
    <div class="panel"><h2>Badges <small class="sub">${Badge.count(Badge.of(u,viewing.games))} of ${BADGES.length}</small></h2>${Badge.shelf(Badge.of(u,viewing.games))}</div>
    <div class="panel"><h2>You vs ${esc(u.username)}</h2>${h2h.n?`<div class="h2h"><span><b class="up">${h2h.w}</b><small>You won</small></span><span><b>${h2h.d}</b><small>Draws</small></span><span><b class="down">${h2h.l}</b><small>${esc(u.username)} won</small></span></div>`:'<p class="sub">You haven’t played each other yet.</p>'}</div>
  </div>
  <div class="panel gpanel"><h2>Recent games</h2><div class="games scrollbox">${viewing.games.slice(0,30).map(g=>gameRow(g,u)).join('')||'<div class="emptyst"><b>No games yet</b></div>'}</div></div>
  </div>`}
$('userPage').addEventListener('click',async e=>{const b=e.target.closest('button');if(!b||!viewing||!viewing.user)return;const u=viewing.user;
  try{if(b.dataset.ch)return challengeFriend(b.dataset.ch);
    if(b.dataset.add){b.disabled=true;await api.friendRequest(u);toast(`Friend request sent to ${u.username}.`)}
    else if(b.dataset.acc){b.disabled=true;await api.acceptFriend(b.dataset.acc)}
    else if(b.dataset.report)return Report.open(u)}
  catch(err){console.error(err);toast('That didn’t work. Try again.');b.disabled=false}});
function challengeFriend(uid){cfg.mode='friend';cfg.friend=uid;if(cfg.tc==='none')cfg.tc='5';NewGame.open()}

/* ---------- reporting a name ---------- */
const Report={target:null,
  open(u){this.target=u;$('repT').textContent=`Report ${u.username}`;$('repWhy').value='';$('repOv').hidden=false;setTimeout(()=>$('repWhy').focus(),50)},
  async send(){const why=$('repWhy').value.trim().slice(0,200);$('repGo').disabled=true;
    try{await api.report(this.target,why||'Inappropriate username');$('repOv').hidden=true;toast('Thanks. An admin will take a look.')}
    catch(e){console.error(e);toast('Couldn’t send the report. Try again.')}$('repGo').disabled=false}};
$('repGo').onclick=()=>Report.send();$('repCancel').onclick=()=>{$('repOv').hidden=true};

/* ---------- Friends ---------- */
let friendsTab='friends',fsearch=[];
function friendRow(f){const o=friendOf(f),u=net.people[o]||{},name=u.username||f.names[o]||'Player',on=onlineNow(u);
  const inc=f.status==='pending'&&f.to===net.uid,out=f.status==='pending'&&f.from===net.uid;
  const pr=presence(u),sub=f.status==='friends'?`<span class="dot${pr.on?(u.busy?' busy':' on'):''}"></span>${pr.text} · Rating ${u.rating??'–'}`:inc?'Wants to be your friend':'Request sent';
  const btns=inc?`<button class="btn pri" data-acc="${esc(f.id)}">Accept</button><button class="btn" data-del="${esc(f.id)}">Decline</button>`
    :out?`<button class="btn" data-del="${esc(f.id)}">Cancel</button>`
    :`<button class="btn pri" data-ch="${esc(o)}">Challenge</button><button class="btn warn" data-del="${esc(f.id)}" data-confirm="1">Remove</button>`;
  return`<div class="sw fr"><a class="bcell plink" href="#u-${esc(o)}">${ava(u.avatar)}<span><b>${esc(name)}</b><small>${sub}</small></span></a><span class="frb">${btns}</span></div>`}
function renderFriends(){const pg=$('friendsPage');
  if(!net.me){pg.innerHTML=`<h1>Friends</h1><p class="lede">Add friends, see who’s online and challenge them to a game.</p>${signInPanel('Sign in to add friends','Use your Google account. You’ll pick a username the first time, and that’s how friends find you.')}`;return}
  const fr=net.friends.filter(f=>f.status==='friends'),inc=net.friends.filter(f=>f.status==='pending'&&f.to===net.uid),out=net.friends.filter(f=>f.status==='pending'&&f.from===net.uid);
  fr.sort((a,b)=>((net.people[friendOf(b)]||{}).lastSeen||0)-((net.people[friendOf(a)]||{}).lastSeen||0));
  const list=friendsTab==='friends'?fr:inc.concat(out),q=$('fq')?$('fq').value:'',res=$('fres')?$('fres').innerHTML:'';
  pg.innerHTML=`<h1>Friends</h1><p class="lede">You’re <b>${esc(net.me.username)}</b>. Friends can find you by that name.</p>
  <div class="frcols"><div class="stack">
    <div class="panel"><h2>Find players</h2>
      <form class="search" id="fform"><input type="text" id="fq" placeholder="Search by username" autocomplete="off" maxlength="16"><button class="btn pri">Search</button></form>
      <div id="fres" class="fres"></div></div>
    <p class="note">Tap <b>Challenge</b> to send a friend a live game invite (always rated). Tap a name to see their profile.</p>
  </div>
  <div class="panel"><div class="seg" id="ftabs" style="margin-bottom:6px"><button data-t="friends" aria-pressed="${friendsTab==='friends'}">Friends (${fr.length})</button><button data-t="requests" aria-pressed="${friendsTab==='requests'}">Requests (${inc.length+out.length})${inc.length?' <i class="badge">'+inc.length+'</i>':''}</button></div>
    ${list.length?`<div class="frlist">${list.map(friendRow).join('')}</div>`:`<div class="emptyst"><b>${friendsTab==='friends'?'No friends yet':'No requests'}</b>Search for a classmate’s username to add them.</div>`}
  </div></div>`;
  $('fq').value=q;$('fres').innerHTML=res;
  $('fform').onsubmit=async e=>{e.preventDefault();const q=$('fq').value.trim(),box=$('fres');if(q.length<2){box.innerHTML='<p class="note">Type at least 2 letters.</p>';return}
    box.innerHTML='<p class="note">Searching…</p>';
    try{const r=await api.search(q);fsearch=r;box.innerHTML=r.length?r.map(u=>{const ex=net.friends.find(f=>f.id===pairId(net.uid,u.uid));
        const st=!ex?`<button class="btn pri" data-add="${esc(u.uid)}">Add</button>`:ex.status==='friends'?'<small class="sub">Friends</small>':ex.to===net.uid?`<button class="btn pri" data-acc="${esc(ex.id)}">Accept</button>`:'<small class="sub">Requested</small>';
        return`<div class="sw"><a class="bcell plink" href="#u-${esc(u.uid)}">${ava(u.avatar)}<span><b>${esc(u.username)}</b><small>Rating ${u.rating}</small></span></a>${st}</div>`}).join(''):'<p class="note">No players found with that name.</p>'}
    catch(e){console.error(e);box.innerHTML='<p class="note">Search didn’t work. Try again.</p>'}}}
$('friendsPage').addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.t){friendsTab=b.dataset.t;return renderFriends()}
  try{if(b.dataset.ch)return challengeFriend(b.dataset.ch);
    if(b.dataset.add){const u=fsearch.find(x=>x.uid===b.dataset.add);if(!u)return;b.disabled=true;await api.friendRequest(u);b.outerHTML='<small class="sub">Requested</small>';toast(`Friend request sent to ${u.username}.`)}
    else if(b.dataset.acc){b.disabled=true;await api.acceptFriend(b.dataset.acc)}
    else if(b.dataset.del){if(b.dataset.confirm)return armed(b,'Sure?',async()=>{b.disabled=true;await api.removeFriend(b.dataset.del)});b.disabled=true;await api.removeFriend(b.dataset.del)}}
  catch(err){console.error(err);toast('That didn’t work. Try again.');b.disabled=false}});

/* ---------- Leaderboard ---------- */
const LEADER_SHOW=100;
let lbScope='all',lbKind='rating',lbData={},lbTime={};
// Two boards: rating (every player except blocked ones) and Puzzle Rush best scores.
async function renderLeaderboard(){const pg=$('leaderPage'),rush=lbKind==='rush',key=rush?'rushBest':'rating';
  const head=`<h1>Leaderboard</h1><p class="lede">${rush?'Best Puzzle Rush scores at CCHS. Play a run on the Puzzles tab to get on it.':'Every CCHS Chess player, ranked by rating.'} Tap a name to see their profile.</p>`;
  if(!net.me){pg.innerHTML=head+signInPanel('Sign in to see the leaderboard','The leaderboard is only visible to signed-in classmates.');return}
  if(!lbData[lbKind]||Date.now()-lbTime[lbKind]>60000){pg.innerHTML=head+'<p class="sub">Loading…</p>';
    try{lbData[lbKind]=rush?await api.rushBoard():await api.leaderboard();lbTime[lbKind]=Date.now()}catch(e){console.error(e);pg.innerHTML=head+'<p class="sub">Couldn’t load the leaderboard. Try again in a minute.</p>';return}
    if(location.hash!=='#leaderboard')return}
  const data=lbData[lbKind],meRow={uid:net.uid,...net.me},meOn=!net.me.blocked&&(!rush||(net.me.rushBest||0)>0);
  let pool=lbScope==='all'?data.filter(u=>u.uid!==net.uid).concat(meOn?[meRow]:[]):(meOn?[meRow]:[]).concat(Object.values(net.people).filter(u=>isFriend(u.uid)&&!u.blocked&&(!rush||(u.rushBest||0)>0)));
  pool=pool.sort((a,b)=>(b[key]||0)-(a[key]||0)||(b.rated||0)-(a.rated||0));
  const top=pool.slice(0,LEADER_SHOW),myRank=pool.findIndex(u=>u.uid===net.uid)+1;
  const sub=u=>rush?`Rating ${u.rating}`:plural(u.rated||0,'rated game');
  const row=(u,rank)=>`<a class="lrow${u.uid===net.uid?' mine':''}${rank<=3?' t3':''}" href="#u-${esc(u.uid)}"><span class="rk">${rank}</span>${ava(u.avatar)}<span class="nm"><b>${esc(u.username)}${u.uid===net.uid?' (you)':''}${(t=>t?`<span class="lbadge" title="${esc(t.name)}: ${esc(t.desc)}">${medalSvg(t,false,22)}</span>`:'')(Badge.top(u))}</b><small>${sub(u)}${onlineNow(u)?' · <span class="dot on"></span>Online':''}</small></span><span class="rt">${u[key]||0}</span></a>`;
  const pin=myRank>LEADER_SHOW?`<div class="pinned">${row(meRow,myRank)}</div>`:'';
  const count=data.length+(data.some(u=>u.uid===net.uid)||!meOn?0:1);
  pg.innerHTML=head+`<div class="lbtop"><div class="seg" id="lbKind"><button data-k="rating" aria-pressed="${!rush}">Rating</button><button data-k="rush" aria-pressed="${rush}">Puzzle Rush</button></div>
    <div class="seg" id="lbScope"><button data-s="all" aria-pressed="${lbScope==='all'}">Everyone (${count})</button><button data-s="friends" aria-pressed="${lbScope==='friends'}">Friends</button></div><button class="btn" id="lbRefresh">Refresh</button></div>
    <div class="panel lboard">${top.length?top.map((u,k)=>row(u,k+1)).join(''):`<div class="emptyst"><b>Nobody here yet</b>${rush?'Finish a Puzzle Rush run to be first.':''}</div>`}${pin}</div>`;
  $('lbKind').onclick=e=>{const b=e.target.closest('button');if(b){lbKind=b.dataset.k;renderLeaderboard()}};
  $('lbScope').onclick=e=>{const b=e.target.closest('button');if(b){lbScope=b.dataset.s;renderLeaderboard()}};
  $('lbRefresh').onclick=()=>{lbData[lbKind]=null;renderLeaderboard()}}

/* ---------- Settings ---------- */
function toggle(k,title,desc,extra=''){return`<div class="sw"><span><b>${title}</b><small>${desc}</small></span><span style="display:flex;gap:10px;align-items:center">${extra}<button class="tog" role="switch" aria-checked="${!!set[k]}" data-k="${k}" aria-label="${title}"></button></span></div>`}
function renderSettings(){const b=BOARDS.find(x=>x.id===set.board)||BOARDS[0];
  $('settingsPage').innerHTML=`<h1>Settings</h1><p class="lede">Make the board yours. Changes save on this device and apply right away.</p>
  <div class="stack">
  <div class="panel"><h2>Pieces</h2><div class="sets">${SETS.map(x=>`<button class="th" data-set="${x.id}" aria-pressed="${x.id===set.pieces}">${miniBoard(b,['K','Q','B','N','r','p','k','q'],x.id)}<b>${x.name}</b><small class="sub">${x.d}</small></button>`).join('')}</div></div>
  <div class="panel"><h2>Board</h2><div class="themes">${BOARDS.map(x=>`<button class="th" data-board="${x.id}" aria-pressed="${x.id===set.board}">${miniBoard(x,['r','','','k','','P','','','','','N','','K','','','R'],set.pieces)}<b>${x.name}</b></button>`).join('')}</div></div>
  <div class="panel"><h2>Motion</h2><span class="lbl">Animation speed</span>
    <div class="seg" id="sSpeed">${['off','fast','normal','slow'].map(v=>`<button data-v="${v}" aria-pressed="${set.speed===v}">${v[0].toUpperCase()+v.slice(1)}</button>`).join('')}</div>
    <p class="note">Pieces glide to their square. Knights hop, since they jump in real chess.</p></div>
  <div class="panel"><h2>Gameplay</h2>
    ${toggle('hints','Show legal moves','Dots on the squares a selected piece can go to.')}
    ${toggle('lastmv','Highlight last move','Tints the squares of the most recent move.')}
    ${toggle('coords','Board coordinates','Letters and numbers along the edges.')}
    ${toggle('autoQ','Always promote to a queen','Skip the promotion picker.')}
    ${toggle('snd','Sound effects','Wooden knocks for moves, captures and check.','<button class="btn" id="sTest">Test</button>')}</div>
  <div class="panel"><h2>Credits</h2><ul class="crlist">
    <li><b>CCHS Chess · made by Parker, 2026</b><small>A student project at Clifton-Clyde High School. Go Eagles! <a href="https://github.com/parker20k/cchs-chess" target="_blank" rel="noopener">Source code on GitHub</a> (GPL v3).</small></li>
    <li><b>Testers</b><small>Cooper, Brady, Cohen, Jacob, Kyzler, Ryan and Kiernan</small></li>
    <li><b>Game review: <a href="https://stockfishchess.org" target="_blank" rel="noopener">Stockfish 19</a></b><small>By the Stockfish developers. Free software under the GNU GPL v3. Browser version by Nathan Rugg (stockfish.js).</small></li>
    <li><b>Standard pieces: Colin M.L. Burnett</b><small>“Cburnett” set, <a href="https://www.gnu.org/licenses/gpl-2.0.html" target="_blank" rel="noopener">GPL v2 or later</a></small></li>
    <li><b>Merida pieces: Armando Hernandez Marroquin</b><small><a href="https://www.gnu.org/licenses/gpl-2.0.html" target="_blank" rel="noopener">GPL v2 or later</a></small></li>
    <li><b>Chessnut pieces: Alexis Luengas</b><small><a href="https://github.com/LexLuengas/chessnut-pieces" target="_blank" rel="noopener">Apache License 2.0</a></small></li>
    <li><b>Puzzles: <a href="https://database.lichess.org/#puzzles" target="_blank" rel="noopener">Lichess puzzle database</a></b><small>Free for any use (CC0). 8,366 puzzles picked by difficulty.</small></li>
    <li><b>Piece files</b><small>From the <a href="https://github.com/lichess-org/lila" target="_blank" rel="noopener">Lichess</a> open-source project, used unchanged. Full license texts: <a href="licenses/README.txt" target="_blank" rel="noopener">licenses</a>.</small></li>
  </ul></div>
  ${api.online?'':`<div class="panel"><h2>Your data</h2><div class="sw"><span><b>Clear game history</b><small>Deletes the games and rating saved on this device (not your account).</small></span><button class="btn warn" id="sClear">Clear</button></div></div>`}
  </div>`}
$('settingsPage').addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;
  if(t.dataset.board)set.board=t.dataset.board;
  else if(t.dataset.set)set.pieces=t.dataset.set;
  else if(t.dataset.k){set[t.dataset.k]=!set[t.dataset.k];if(t.dataset.k==='snd'&&set.snd){audioCtx();sound('move')}}
  else if(t.closest('#sSpeed'))set.speed=t.dataset.v;
  else if(t.id==='sTest'){audioCtx();sound('cap',true);return}
  else if(t.id==='sClear')return armed(t,'Tap again to clear',()=>{store.del('games');store.del('profile');profile=localApi.profile();gamesCache=[];toast('Cleared.');renderSettings();Game.render()});
  else return;
  saveSet();applyLook();Game.render(true);renderSettings()});

/* ---------- Admin (only for accounts listed in `admins`) ---------- */
let adminFound=[];
function adminUserRow(u){return`<div class="sw fr arow"><a class="bcell plink" href="#u-${esc(u.uid)}">${ava(u.avatar)}<span><b>${esc(u.username)}</b><small>${u.email?`<span class="aemail">${esc(u.email)}</span><br>`:'<span class="aemail none">No email yet (they haven’t signed in since this update)</span><br>'}Rating ${u.rating} · ${plural(u.rated||0,'rated game')}${u.forceRename?' · must rename':''}${u.nameLocked?' · name locked':''}${u.blocked?' · <b class="down">Blocked from the site</b>':''}</small></span></a>
  <span class="frb"><button class="btn" data-setn="${esc(u.uid)}">Rename</button><button class="btn" data-lock="${esc(u.uid)}" data-v="${u.nameLocked?0:1}">${u.nameLocked?'Unlock name':'Lock name'}</button><button class="btn" data-rn="${esc(u.uid)}">Force rename</button><button class="btn warn" data-block="${esc(u.uid)}" data-v="${u.blocked?0:1}">${u.blocked?'Unblock':'Block'}</button></span>
  <form class="asetn" data-uid="${esc(u.uid)}" hidden><input type="text" maxlength="16" placeholder="New username" value="${esc(u.username)}" autocomplete="off"><label><input type="checkbox" ${u.nameLocked?'checked':''}> Lock it so they can’t change it</label><button class="btn pri">Save</button><button class="btn" type="button" data-cancel="1">Cancel</button></form></div>`}
async function renderAdmin(){const pg=$('adminPage');if(!net.admin){pg.innerHTML='<h1>Admin</h1><p class="lede">This page is only for admins.</p>';return}
  pg.innerHTML=`<h1>Admin</h1><p class="lede">Rename gives a player any name you choose, and Lock name stops them from changing it. Force rename swaps the name for a temporary one (like player_4821) and makes them pick a new one next visit. Emails are only visible to admins. Block shuts them out of the whole site, bots and puzzles included (use it for ineligible students); their rating and games are kept.</p>
  <div class="grid2"><div class="stack"><div class="panel"><h2>Find a player</h2><form class="search" id="aform"><input type="text" id="aq" placeholder="Username or email" autocomplete="off" maxlength="60"><button class="btn pri">Search</button></form><div id="ares" class="fres"></div></div>
    <div class="panel"><h2>Blocked players</h2><div id="ablk"><p class="sub">Loading…</p></div></div></div>
  <div class="panel"><h2>Reports</h2><div id="areps"><p class="sub">Loading…</p></div></div></div>`;
  $('aform').onsubmit=async e=>{e.preventDefault();const q=$('aq').value.trim();if(!q)return;$('ares').innerHTML='<p class="note">Searching…</p>';
    try{adminFound=await Admin.find(q);$('ares').innerHTML=adminFound.map(adminUserRow).join('')||'<p class="note">Nobody found.</p>'}catch(e){console.error(e);$('ares').innerHTML='<p class="note">Search failed.</p>'}};
  loadBlocked();
  try{const reps=await Admin.reports(),rem=await Admin.emails([...new Set(reps.map(r=>r.target))]);
    $('areps').innerHTML=reps.length?reps.map(r=>`<div class="rep"><div><b><a href="#u-${esc(r.target)}">${esc(r.targetName)}</a></b> <small class="sub">${rem[r.target]?esc(rem[r.target])+' · ':''}reported by ${esc(r.byName)}${r.created?' · '+fmtDate(tsMs(r.created)):''}</small><p>${esc(r.reason)}</p></div>
      <span class="frb"><button class="btn" data-rn="${esc(r.target)}">Force rename</button><button class="btn warn" data-block="${esc(r.target)}" data-v="1">Block</button><button class="btn" data-dis="${esc(r.id)}">Dismiss</button></span></div>`).join(''):'<div class="emptyst"><b>No reports</b>Nothing to look at right now.</div>'}
  catch(e){console.error(e);$('areps').innerHTML='<p class="note">Couldn’t load reports. Check that the new Firestore rules are published.</p>'}}
// Everyone who is blocked right now, with an Unblock button for each.
async function loadBlocked(){const el=$('ablk');if(!el)return;
  try{const l=await Admin.blockedList();
    el.innerHTML=l.length?`<p class="sub">${plural(l.length,'player')} blocked.</p>`+l.map(u=>`<div class="sw fr"><a class="bcell plink" href="#u-${esc(u.uid)}">${ava(u.avatar)}<span><b>${esc(u.username)}</b><small>${u.email?`<span class="aemail">${esc(u.email)}</span>`:'<span class="aemail none">No email saved yet</span>'}</small></span></a><span class="frb"><button class="btn" data-block="${esc(u.uid)}" data-v="0">Unblock</button></span></div>`).join(''):'<div class="emptyst"><b>Nobody is blocked</b>Use Block on a player to shut them out of the site.</div>'}
  catch(e){console.error(e);el.innerHTML='<p class="note">Couldn’t load the blocked list.</p>'}}
async function refreshAdminRow(uid){const i=adminFound.findIndex(u=>u.uid===uid);if(i<0)return renderAdmin();
  const u=await api.user(uid);if(u){adminFound[i]={...adminFound[i],...u,uid};$('ares').innerHTML=adminFound.map(adminUserRow).join('')}}
$('adminPage').addEventListener('submit',async e=>{const f=e.target.closest('.asetn');if(!f||!net.admin)return;e.preventDefault();
  const btn=f.querySelector('.pri'),name=f.querySelector('input[type=text]').value,lock=f.querySelector('input[type=checkbox]').checked;btn.disabled=true;
  try{const n=await Admin.rename(f.dataset.uid,name,lock);toast(`Renamed to ${n}${lock?' and locked':''}.`);await refreshAdminRow(f.dataset.uid)}
  catch(err){console.error(err);toast(err.message&&!err.code?err.message:'That didn’t work: '+(err.code||'error'));btn.disabled=false}});
$('adminPage').addEventListener('click',async e=>{const b=e.target.closest('button');if(!b||!net.admin)return;
  if(b.dataset.setn){const f=b.closest('.arow').querySelector('.asetn');f.hidden=!f.hidden;if(!f.hidden)f.querySelector('input[type=text]').select();return}
  if(b.dataset.cancel){b.closest('.asetn').hidden=true;return}
  try{if(b.dataset.lock){b.disabled=true;await Admin.setLock(b.dataset.lock,b.dataset.v==='1');toast(b.dataset.v==='1'?'Name locked.':'Name unlocked.');return refreshAdminRow(b.dataset.lock)}
    if(b.dataset.block)return armed(b,'Sure?',async()=>{b.disabled=true;await Admin.setBlock(b.dataset.block,b.dataset.v==='1');toast(b.dataset.v==='1'?'Blocked. They’ll see the paused screen within a minute.':'Unblocked.');loadBlocked();if(adminFound.some(u=>u.uid===b.dataset.block))refreshAdminRow(b.dataset.block)});
    if(b.dataset.rn)return armed(b,'Sure?',async()=>{b.disabled=true;const t=await Admin.forceRename(b.dataset.rn);toast(`Renamed to ${t}. They’ll pick a new name next visit.`);refreshAdminRow(b.dataset.rn)});
    if(b.dataset.dis){b.disabled=true;await Admin.dismiss(b.dataset.dis);b.closest('.rep').remove()}}
  catch(err){console.error(err);toast('That didn’t work: '+(err.code||err.message||'error'));b.disabled=false}});

/* ---------- review buttons in any history list ---------- */
document.addEventListener('click',e=>{const b=e.target.closest('[data-rv]');if(!b)return;
  if(b.dataset.owner){const g=viewing&&viewing.games.find(x=>String(x.id)===b.dataset.rv);if(g)Review.fromHistory(g,viewing.user?{uid:viewing.uid,username:viewing.user.username}:null);return}
  const g=gamesCache.find(x=>String(x.id)===b.dataset.rv);if(g)Review.fromHistory(g)});
document.addEventListener('click',e=>{if(e.target.closest('[data-signin]'))signIn()});

/* ---------- router ---------- */
const VIEWS=['play','puzzles','leaderboard','profile','friends','settings','review','admin','user'];
function route(){let v=location.hash.slice(1)||'play',uid=null;if(v.startsWith('u-')){uid=v.slice(2);v='user'}
  if(!VIEWS.includes(v)||(v==='review'&&!RV)||(v==='admin'&&!net.admin)){if(location.hash&&location.hash!=='#play')history.replaceState(null,'','#play');v='play'}
  for(const x of VIEWS)$('v-'+x).hidden=x!==v;
  for(const a of document.querySelectorAll('.tab')){if(a.dataset.v===v)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')}
  if(v!=='review')rvRun++;
  if(v!=='user')viewing=null;
  if(v==='profile')renderProfile();else if(v==='friends'){renderFriends();refreshPeople().then(ch=>{if(ch&&currentView()==='friends')renderFriends()})}else if(v==='settings')renderSettings();else if(v==='leaderboard')renderLeaderboard();
  else if(v==='admin')renderAdmin();else if(v==='puzzles')Puzzles.open();else if(v==='user')renderUser(uid);else if(v==='review')Review.render();else if(v==='play'&&G)Game.render(true);
  if(v!=='play')window.scrollTo(0,0)}
addEventListener('hashchange',route);
const currentView=()=>{const h=location.hash.slice(1);return h.startsWith('u-')?'user':h||'play'};

/* ---------- hooks the other files call ---------- */
const App={
  go(v){if(location.hash.slice(1)===v)route();else location.hash=v},
  // Data changed (a game was saved, a name changed): redraw whatever is showing.
  refresh(){Badge.check();const v=currentView();if(v==='profile')renderProfile();else if(v==='leaderboard'){lbData={};renderLeaderboard()}if(G)Game.render()},
  friendsChanged(){const v=currentView();if(v==='friends')renderFriends();else if(v==='user'&&viewing)renderUser(viewing.uid);if(!$('ngOv').hidden&&cfg.mode==='friend')NewGame.draw()},
  async accountChanged(first){profile=await api.profile();gamesCache=await api.games();if(first){await applyLeftGame();await Paused.expire()}
    lbData={};viewing=null;$('tabAdmin').hidden=!net.admin;if(G)Game.render();route();Badge.check();gate()}
};

/* ---------- start-up ---------- */
let booted=false;
function boot(){if(booted)return location.reload();booted=true;     // taking a tab back reloads it fresh
  profile=localApi.profile();gamesCache=localApi.games();Game.start(cfg);route();
  loadFirebase().catch(e=>{console.error(e);net.authKnown=true;net.down=true;App.accountChanged(true)})}
TAB.onActive=()=>{$('tabOv').hidden=true;boot()};
TAB.onInactive=()=>{stopThinking();if(net.fb)stopListeners();$('tabOv').hidden=false};
$('tabUse').onclick=()=>claimTab();
$('invYes').onclick=()=>Live.answer(true);$('invNo').onclick=()=>Live.answer(false);$('waitCancel').onclick=()=>Live.cancelWait();
applyLook();
tabCheck().then(free=>{if(free)claimTab();else $('tabOv').hidden=false});
