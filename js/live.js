/* CCHS Chess · live.js
   Live games between friends. A game is one Firestore document that both players follow.
   Rules that keep it fair:
   - One device plays each side: `seats[uid]` holds the tab that plays. Other tabs/devices
     signed into the same account watch, and can press "Play here" to take over.
   - Only your own device can decide you ran out of time (it knows exactly how long you thought).
     The opponent's device only claims a win if your clock has been at 0:00 for 10 more seconds,
     which means your device went quiet (closed tab, lost WiFi).
   - Move times are stamped with Firebase's server clock, so device clocks don't matter. */
const LTC={'10':600000,'5':300000,'3':180000,'1':60000};
const CLAIM_MS=10000;
const Live={
  act:null,doc:null,inviteQ:[],seen:new Set(),wait:null,waitUnsub:null,waitTimer:0,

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
  sync(g,silent){const ms=g.moves||[],moved=ms.length>G.moves.length;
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
  async sendMove(){if(G.spectator)return;const {doc,updateDoc,serverTimestamp}=F(),id=G.gid;
    const ch={moves:G.moves.map(uciOf),clock:{w:Math.round(G.clock.w),b:Math.round(G.clock.b)},last:serverTimestamp(),drawOffer:null};
    if(over)Object.assign(ch,{status:'over',result:{winner:over.winner||null,reason:over.d},act:[]});
    try{await updateDoc(doc(net.db,'games',id),ch)}catch(e){console.error(e);toast('Your move didn’t send. Check your connection.')}},
  // Ends the game from this device (resign, abort, draw, time) and tells the other player.
  async over(r){if(G.spectator||over)return;const id=G.gid,t=cur().turn;
    if(G.tc&&G.moves.length){if(r.loser)G.clock[r.loser]=0;else G.clock[t]=Math.max(0,Game.left(t))}G.frozen=true;
    Game.finish(r);Game.render();sound('end');const {doc,updateDoc}=F();
    try{await updateDoc(doc(net.db,'games',id),{status:'over',result:{winner:r.winner||null,reason:r.d,aborted:!!r.aborted},act:[],clock:{w:Math.round(G.clock.w),b:Math.round(G.clock.b)}})}catch(e){console.error(e)}},
  checkFlags(){if(G.spectator||over||!G.tc||!G.moves.length)return;const c=cur().turn,o=opp(c);
    const noMate=insuff(cur().b.map(p=>p&&col(p)===o?p:(p&&p.toLowerCase()==='k'?p:null)));
    if(c===G.me&&Game.left(c)<=0)this.over(noMate?{winner:null,d:'Time ran out, but the other side can’t checkmate.',loser:c}:{winner:o,d:'On time.',loser:c});
    else if(c!==G.me&&Game.left(c)<=-CLAIM_MS)this.over(noMate?{winner:null,d:`${G.opp.name} ran out of time and stopped responding.`,loser:c}:{winner:G.me,d:`On time. ${G.opp.name} stopped responding.`,loser:c})},
  async claimSeat(){const {doc,updateDoc}=F();try{await updateDoc(doc(net.db,'games',G.gid),{['seats.'+net.uid]:TAB.id});G.spectator=false;G.ts=Date.now();Game.render()}catch(e){console.error(e)}},
  async draw(){if(over||G.spectator)return;if(G.drawFrom===G.opp.uid)return this.over({winner:null,d:'Draw agreed.'});
    const {doc,updateDoc}=F();try{await updateDoc(doc(net.db,'games',G.gid),{drawOffer:net.uid});G.drawFrom=net.uid;Game.render();toast('Draw offered.')}catch(e){console.error(e)}},
  rematch(){const o=G.opp;net.people[o.uid]=net.people[o.uid]||{uid:o.uid,username:o.name,rating:o.rating,avatar:o.avatar};
    this.challenge(o.uid,{tc:String(G.tc.base/60000),inc:!!G.tc.inc,color:G.me==='w'?'b':'w'})}
};
function startGames(){Live.start()}
