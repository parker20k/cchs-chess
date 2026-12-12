/* CCHS Chess · live.js
   Live games between friends. A game is one Firestore document that both players follow.
   Rules that keep it fair:
   - One device plays each side: `seats[uid]` holds the tab that plays. Other tabs/devices
     signed into the same account watch, and can press "Play here" to take over.
   - Only your own device can decide you ran out of time (it knows exactly how long you thought,
     and your clock only starts when the opponent's move reaches your screen, so slow WiFi
     never costs you time).
   - While your clock is under 30 seconds on your turn, your device checks in every 5 seconds
     (`hb[uid]` = server time + move number). The opponent's device can only claim a win on time
     if your clock is past zero on their screen AND your device has gone quiet for 15 seconds
     (closed tab, lost WiFi). The claim is checked again on the server copy of the game in a
     transaction, so a move that already reached Firebase always counts.
   - Move times are stamped with Firebase's server clock, so device clocks don't matter. */
const LTC={'10':600000,'5':300000,'3':180000,'1':60000};
const HB_LOW=30000,HB_EVERY=5000,HB_STALE=15000,CLAIM_GRACE=3000;
const Live={
  act:null,doc:null,hb:{},lastHb:0,claimTry:0,inviteQ:[],seen:new Set(),wait:null,waitUnsub:null,waitTimer:0,

  /* ---- watching my games and invites ---- */
  start(){this.stop();const {collection,query,where,onSnapshot,doc,updateDoc}=F();
    this.act=onSnapshot(query(collection(net.db,'games'),where('act','array-contains',net.uid)),snap=>{
      for(const d of snap.docs){const g=d.data({serverTimestamps:'estimate'});
        if(g.status==='invite'&&g.to===net.uid&&Date.now()-g.created<INVITE_MS&&!this.seen.has(d.id)){this.seen.add(d.id);this.inviteQ.push({id:d.id,...g});this.showInvite()}
        if(g.status==='active'&&(g.moves||[]).length<2&&Date.now()-(g.started||g.created)>INVITE_MS){
          updateDoc(doc(net.db,'games',d.id),{status:'over',result:{winner:null,reason:'Game aborted.',aborted:true},act:[]}).catch(()=>{});continue}
        if(g.status==='active'&&(!G||G.gid!==d.id))this.join(d.id,g)}
      this.inviteQ=this.inviteQ.filter(i=>snap.docs.some(d=>d.id===i.id&&d.data().status==='invite'));if(!this.inviteQ.length)$('invOv').hidden=true},e=>console.error(e))},
  stop(){if(this.act){this.act();this.act=null}if(this.doc){this.doc();this.doc=null}this.stopWait();$('invOv').hidden=true;this.inviteQ=[]},

  /* ---- challenges ---- */
  async challenge(uid,{tc,inc,color}){const u=net.people[uid];if(!u)return toast('Couldn’t find that player.');
    if(color==='r')color=Math.random()<.5?'w':'b';const players=color==='w'?{w:net.uid,b:uid}:{w:uid,b:net.uid};
    const {collection,doc,setDoc}=F(),ref=doc(collection(net.db,'games'));
    try{await setDoc(ref,{users:[net.uid,uid],act:[net.uid,uid],pair:pairId(net.uid,uid),from:net.uid,to:uid,players,
        names:{[net.uid]:net.me.username,[uid]:u.username},ratings:{[net.uid]:net.me.rating,[uid]:u.rating??START},avatars:{[net.uid]:net.me.avatar||'n',[uid]:u.avatar||'n'},
        base:LTC[tc],inc:inc?2000:0,tc,status:'invite',moves:[],clock:{w:LTC[tc],b:LTC[tc]},drawOffer:null,created:Date.now(),seats:{[net.uid]:TAB.id}});
      this.watchWait(ref.id,u.username);return true}
    catch(e){console.error(e);toast('Couldn’t send the challenge. Are you still friends?');return false}},
  watchWait(id,name){this.stopWait();this.wait=id;$('waitBar').hidden=false;$('waitTxt').textContent=`Waiting for ${name} to accept…`;const {doc,onSnapshot}=F();
    this.waitUnsub=onSnapshot(doc(net.db,'games',id),d=>{const g=d.data();if(!g)return;
      if(g.status==='declined'){this.stopWait();toast(`${name} declined your challenge.`)}else if(g.status!=='invite')this.stopWait()});
    this.waitTimer=setTimeout(()=>{if(this.wait===id){this.cancelWait();toast(`${name} didn’t answer, so the challenge was cancelled.`)}},INVITE_MS)},
  stopWait(){if(this.waitUnsub){this.waitUnsub();this.waitUnsub=null}clearTimeout(this.waitTimer);this.wait=null;$('waitBar').hidden=true},
  async cancelWait(){const id=this.wait;this.stopWait();if(!id)return;const {doc,updateDoc}=F();try{await updateDoc(doc(net.db,'games',id),{status:'cancelled',act:[]})}catch(e){}},
  showInvite(){const i=this.inviteQ[0];if(!i)return;const name=i.names[i.from],me=i.players.w===net.uid?'White':'Black';
    $('invOv').hidden=false;$('invT').textContent=`${name} challenges you!`;
    $('invD').textContent=`${i.tc} minute${i.tc==='1'?'':'s'}${i.inc?' +2 sec':''} · You play ${me} · Rated · ${name} is rated ${i.ratings[i.from]}`;sound('ping',true)},
  async answer(yes){const i=this.inviteQ.shift();$('invOv').hidden=true;if(!i)return;
    if(yes&&!Game.canLeave())return toast('Finish your current game first.');
    const {doc,updateDoc}=F();
    try{await updateDoc(doc(net.db,'games',i.id),yes?{status:'active',started:Date.now(),ratings:Object.assign({},i.ratings,{[net.uid]:net.me.rating}),['seats.'+net.uid]:TAB.id}:{status:'declined',act:[]})}
    catch(e){console.error(e);if(yes)toast('That challenge expired or was cancelled.')}
    if(this.inviteQ.length)this.showInvite()},

  /* ---- playing ---- */
  join(id,g){Game.leaveForLive();this.stopWait();Game.startOnline(id,g);
    if(!(g.seats||{})[net.uid])this.claimSeat();                    // older games had no seats: take it
    this.sync(g,true);const {doc,onSnapshot}=F(),tok=G;if(this.doc)this.doc();
    this.doc=onSnapshot(doc(net.db,'games',id),d=>{if(G!==tok||!d.exists())return;this.sync(d.data({serverTimestamps:'estimate'}),false)},e=>console.error(e));
    App.go('play');if(!g.moves.length&&!G.spectator)toast(`Game on! You’re ${G.me==='w'?'White, so you move first':'Black'}. Good luck!`)},
  sync(g,silent){const ms=g.moves||[],moved=ms.length>G.moves.length;this.hb=g.hb||{};
    G.spectator=(g.seats||{})[net.uid]!==undefined&&g.seats[net.uid]!==TAB.id;
    if(moved){G.syncing=true;
      for(let i=G.moves.length;i<ms.length;i++){const s=cur(),m=legal(s).find(x=>uciOf(x)===ms[i]);if(!m){console.error('bad move',ms[i]);break}
        if(silent)Game.pushMove(m);else Game.play(m,true)}
      G.syncing=false}
    if(g.clock&&(moved||silent||G.spectator)){G.clock={w:g.clock.w,b:g.clock.b};
      const lastLocal=tsMs(g.last)?tsMs(g.last)-net.skew:Date.now();
      // my own turn starts when the move reaches my screen, so network delay never costs me time
      G.ts=(!silent&&moved&&cur().turn===G.me&&!G.spectator)?Date.now():Math.min(Date.now(),lastLocal)}
    G.drawFrom=g.drawOffer||null;
    if(g.status==='over'&&!over){const r=g.result||{};if(g.clock)G.clock={w:g.clock.w,b:g.clock.b};G.frozen=true;
      Game.finish({winner:r.winner||null,d:r.reason||'Game over.',aborted:!!r.aborted});sound('end')}
    if(silent&&!over){const r=Game.result();if(r)Game.finish(r)}
    Game.render()},
  async sendMove(){if(G.spectator)return;const {doc,updateDoc,serverTimestamp}=F(),id=G.gid,tokG=G;
    const ch={moves:G.moves.map(uciOf),clock:{w:Math.round(G.clock.w),b:Math.round(G.clock.b)},last:serverTimestamp(),drawOffer:null};
    if(over)Object.assign(ch,{status:'over',result:{winner:over.winner||null,reason:over.d},act:[]});
    const n=G.moves.length;
    try{await updateDoc(doc(net.db,'games',id),ch);
      // The opponent's clock really starts when my move reaches them, so on my screen start it when Firebase confirms it.
      if(!over&&G===tokG&&G.moves.length===n&&cur().turn!==G.me)G.ts=Math.max(G.ts,Date.now())}
    catch(e){console.error(e);toast('Your move didn’t send. Check your connection.')}},
  // Ends the game from this device (resign, abort, draw, time) and tells the other player.
  async over(r){if(G.spectator||over)return;const id=G.gid,t=cur().turn;
    if(G.tc&&G.moves.length){if(r.loser)G.clock[r.loser]=0;else G.clock[t]=Math.max(0,Game.left(t))}G.frozen=true;
    Game.finish(r);Game.render();sound('end');const {doc,updateDoc}=F();
    try{await updateDoc(doc(net.db,'games',id),{status:'over',result:{winner:r.winner||null,reason:r.d,aborted:!!r.aborted},act:[],clock:{w:Math.round(G.clock.w),b:Math.round(G.clock.b)}})}catch(e){console.error(e)}},
  checkFlags(){if(G.spectator||over||!G.tc||!G.moves.length)return;const c=cur().turn,o=opp(c);
    const noMate=insuff(cur().b.map(p=>p&&col(p)===o?p:(p&&p.toLowerCase()==='k'?p:null)));
    if(c===G.me){if(Game.left(c)<=0)return this.over(noMate?{winner:null,d:'Time ran out, but the other side can’t checkmate.',loser:c}:{winner:o,d:'On time.',loser:c});
      if(Game.left(c)<HB_LOW&&Date.now()-this.lastHb>HB_EVERY)this.beat();return}
    if(Game.left(c)<=-CLAIM_GRACE&&!this.checkedIn(c)&&Date.now()-this.claimTry>3000)this.claim(c,noMate)},
  // "I'm still here": only sent on my own turn when my clock is low.
  async beat(){this.lastHb=Date.now();const {doc,updateDoc,serverTimestamp}=F();
    try{await updateDoc(doc(net.db,'games',G.gid),{['hb.'+net.uid]:{t:serverTimestamp(),n:G.moves.length}})}catch(e){console.error(e)}},
  // Has the player whose turn it is checked in recently for this move? false means their device went quiet.
  checkedIn(c,hb){const h=(hb||this.hb)[G.opp.uid];return!!h&&h.n===G.moves.length&&serverNow()-tsMs(h.t)<HB_STALE},
  // Claim a win on time, but only if the server copy agrees: same moves, and no recent check-in.
  async claim(c,noMate){this.claimTry=Date.now();const {doc,runTransaction}=F(),ref=doc(net.db,'games',G.gid),n=G.moves.length,tok=G;
    try{const ok=await runTransaction(net.db,async t=>{const d=await t.get(ref);if(!d.exists())return false;const g=d.data();
        if(g.status!=='active'||(g.moves||[]).length!==n||this.checkedIn(c,g.hb||{}))return false;
        const clock={w:Math.round(G.clock.w),b:Math.round(G.clock.b)};clock[c]=0;
        t.update(ref,{status:'over',result:{winner:noMate?null:G.me,reason:noMate?`${G.opp.name} ran out of time and stopped responding.`:`On time. ${G.opp.name} stopped responding.`,aborted:false},act:[],clock});return true});
      if(ok&&G===tok&&!over){G.clock[c]=0;G.frozen=true;Game.finish(noMate?{winner:null,d:`${G.opp.name} ran out of time and stopped responding.`}:{winner:G.me,d:`On time. ${G.opp.name} stopped responding.`});Game.render();sound('end')}}
    catch(e){console.error(e)}},
  async claimSeat(){const {doc,updateDoc}=F();try{await updateDoc(doc(net.db,'games',G.gid),{['seats.'+net.uid]:TAB.id});G.spectator=false;G.ts=Date.now();Game.render()}catch(e){console.error(e)}},
  async draw(){if(over||G.spectator)return;if(G.drawFrom===G.opp.uid)return this.over({winner:null,d:'Draw agreed.'});
    const {doc,updateDoc}=F();try{await updateDoc(doc(net.db,'games',G.gid),{drawOffer:net.uid});G.drawFrom=net.uid;Game.render();toast('Draw offered.')}catch(e){console.error(e)}},
  rematch(){const o=G.opp;net.people[o.uid]=net.people[o.uid]||{uid:o.uid,username:o.name,rating:o.rating,avatar:o.avatar};
    this.challenge(o.uid,{tc:String(G.tc.base/60000),inc:!!G.tc.inc,color:G.me==='w'?'b':'w'})}
};
function startGames(){Live.start()}
