/* CCHS Chess · net.js
   Everything that talks to Firebase: sign-in, accounts, the data layer (`api`), friends,
   live games, leaderboard, profiles, name changes, reports and admin tools.
   Screens never call Firebase directly; they call `api` or the functions here. */

const FIREBASE_CONFIG={
  apiKey:"AIzaSyDr70nUnBu3hrW1ceSP1iARIAc8CmI1AKE",
  authDomain:"cchschess-4dd90.firebaseapp.com",
  projectId:"cchschess-4dd90",
  storageBucket:"cchschess-4dd90.firebasestorage.app",
  messagingSenderId:"1006175252544",
  appId:"1:1006175252544:web:51a7c1c2b81d4ca8436fa5"};
const FB_VERSION='13.2.0';
const ONLINE_MS=150000,INVITE_MS=600000,RENAME_DAYS=30;
const net={fb:null,db:null,auth:null,uid:null,me:null,admin:false,friends:[],people:{},skew:0,authKnown:false,unsubs:[]};
const F=()=>net.fb.fs;
const pairId=(a,b)=>a<b?a+'_'+b:b+'_'+a;
const tsMs=t=>!t?0:typeof t==='number'?t:t.toMillis?t.toMillis():0;
const serverNow=()=>Date.now()+net.skew;

/* ================= profile shape used by every screen =================
   {name, avatar, rating, rated, peak, uid?}  (signed out: stored on this device) */
let profile={name:'Player',avatar:'n',rating:START,rated:0,peak:START};
let gamesCache=[];

/* ================= DATA LAYER ================= */
const localApi={
  profile(){return Object.assign({name:'Player',avatar:'n',rating:START,rated:0,peak:START},store.get('profile',{}))},
  saveProfile(p){store.set('profile',{name:p.name,avatar:p.avatar,rating:p.rating,rated:p.rated,peak:p.peak})},
  games(){const seen=new Set();return store.get('games',[]).map(g=>{if(!g.botId&&g.mode==='cpu')g.botId=OLDBOTS[g.bot]||'wally';g.id=String(g.id);return g})
    .filter(g=>{const k=g.gid||g.id;if(seen.has(k))return false;seen.add(k);return true})},
  record(g,oppElo){const all=store.get('games',[]);if(all.some(x=>String(x.id)===g.id))return null;
    if(oppElo!=null){const S=g.result==='win'?1:g.result==='draw'?.5:0,d=eloDelta(profile.rating,oppElo,S,profile.rated||0);
      profile.rating=Math.max(FLOOR,profile.rating+d);profile.rated=(profile.rated||0)+1;profile.peak=Math.max(profile.peak||START,profile.rating);
      g.delta=d;g.ratingAfter=profile.rating;localApi.saveProfile(profile)}
    all.unshift(g);store.set('games',all.slice(0,300));return g}};

const api={
  get online(){return!!net.me},
  async profile(){if(!net.me)return localApi.profile();const m=net.me;return{name:m.username,avatar:m.avatar||'n',rating:m.rating,rated:m.rated||0,peak:m.peak||START,uid:net.uid}},
  async saveLook(avatar,name){profile.avatar=avatar;if(name!==undefined)profile.name=name;
    if(!net.me){localApi.saveProfile(profile);return}
    net.me.avatar=avatar;const {doc,updateDoc}=F();try{await updateDoc(doc(net.db,'users',net.uid),{avatar})}catch(e){console.error(e)}},
  async games(uid){if(!net.me&&!uid)return localApi.games();const id=uid||net.uid;
    const {collection,query,orderBy,limit,getDocs}=F();
    try{return(await getDocs(query(collection(net.db,'users',id,'games'),orderBy('date','desc'),limit(80)))).docs.map(d=>({...d.data(),id:d.id}))}
    catch(e){console.error(e);return[]}},
  /* Saves a finished game exactly once (same id = same game) and applies the rating change
     in the same step. Returns the saved game, or null if it was already saved. */
  async record(g,oppElo){if(!net.me)return localApi.record(g,oppElo);
    const {doc,runTransaction}=F(),uref=doc(net.db,'users',net.uid),gref=doc(net.db,'users',net.uid,'games',g.id);
    try{const out=await runTransaction(net.db,async t=>{const ex=await t.get(gref);if(ex.exists())return null;
        const u=(await t.get(uref)).data();
        if(oppElo!=null){const S=g.result==='win'?1:g.result==='draw'?.5:0,d=eloDelta(u.rating,oppElo,S,u.rated||0),rating=Math.max(FLOOR,u.rating+d);
          t.update(uref,{rating,rated:(u.rated||0)+1,peak:Math.max(u.peak||START,rating)});g.delta=d;g.ratingAfter=rating}
        t.set(gref,g);return g});
      if(out&&out.ratingAfter!==undefined){net.me.rating=out.ratingAfter;net.me.rated=(net.me.rated||0)+1;net.me.peak=Math.max(net.me.peak||START,out.ratingAfter);
        profile.rating=net.me.rating;profile.rated=net.me.rated;profile.peak=net.me.peak}
      return out}
    catch(e){console.error(e);toast('Couldn’t save that game to your account. Check your connection.');return null}},
  async user(uid){const {doc,getDoc}=F();const d=await getDoc(doc(net.db,'users',uid));return d.exists()?{uid,...d.data()}:null},
  async search(q){const {collection,query,where,orderBy,limit,getDocs}=F();q=q.toLowerCase().replace(/[^a-z0-9_]/g,'');if(!q)return[];
    const r=await getDocs(query(collection(net.db,'users'),where('uname','>=',q),where('uname','<=',q+'\uf8ff'),orderBy('uname'),limit(10)));
    return r.docs.map(d=>({uid:d.id,...d.data()})).filter(u=>u.uid!==net.uid)},
  async leaderboard(){const {collection,query,orderBy,limit,getDocs}=F();
    const r=await getDocs(query(collection(net.db,'users'),orderBy('rating','desc'),limit(500)));
    return r.docs.map(d=>({uid:d.id,...d.data()})).filter(u=>u.username&&!u.blocked)},
  async friendRequest(u){const {doc,setDoc,updateDoc}=F(),id=pairId(net.uid,u.uid),ex=net.friends.find(f=>f.id===id);
    if(ex&&ex.status==='pending'&&ex.to===net.uid)return updateDoc(doc(net.db,'friendships',id),{status:'friends',since:Date.now()});
    if(ex)return;
    return setDoc(doc(net.db,'friendships',id),{users:[net.uid,u.uid],from:net.uid,to:u.uid,status:'pending',names:{[net.uid]:net.me.username,[u.uid]:u.username},created:Date.now()})},
  async acceptFriend(id){const {doc,updateDoc}=F();return updateDoc(doc(net.db,'friendships',id),{status:'friends',since:Date.now()})},
  async removeFriend(id){const {doc,deleteDoc}=F();return deleteDoc(doc(net.db,'friendships',id))},
  async review(id){if(!net.me)return null;const {doc,getDoc}=F();try{const d=await getDoc(doc(net.db,'reviews',id));return d.exists()?d.data():null}catch(e){return null}},
  async saveReview(id,data){if(!net.me)return;const {doc,setDoc}=F();try{await setDoc(doc(net.db,'reviews',id),{...data,by:net.uid,created:Date.now()})}catch(e){/* someone saved it first: fine */}},
  /* Puzzle stats: {rushBest, dailyDate, dailyStreak, dailyBest}. Signed out they stay on this device. */
  puzzleStats(){const src=net.me||store.get('puzzle',{});return{rushBest:src.rushBest||0,dailyDate:src.dailyDate||'',dailyStreak:src.dailyStreak||0,dailyBest:src.dailyBest||0}},
  async savePuzzle(f){if(!net.me){store.set('puzzle',Object.assign(store.get('puzzle',{}),f));return}
    Object.assign(net.me,f);const {doc,updateDoc}=F();try{await updateDoc(doc(net.db,'users',net.uid),f)}catch(e){console.error(e);toast('Couldn’t save your puzzle score. Check your connection.')}},
  async rushBoard(){const {collection,query,orderBy,limit,getDocs}=F();
    const r=await getDocs(query(collection(net.db,'users'),orderBy('rushBest','desc'),limit(200)));
    return r.docs.map(d=>({uid:d.id,...d.data()})).filter(u=>u.username&&!u.blocked&&u.rushBest>0)},
  async report(target,reason){const {collection,addDoc,serverTimestamp}=F();
    return addDoc(collection(net.db,'reports'),{by:net.uid,byName:net.me.username,target:target.uid,targetName:target.username,reason,created:serverTimestamp()})}
};
const friendOf=f=>f.users.find(u=>u!==net.uid);
const isFriend=uid=>net.friends.some(f=>f.status==='friends'&&friendOf(f)===uid);
const nameOf=uid=>(net.people[uid]&&net.people[uid].username)||'Player';

/* ================= usernames ================= */
// Flagged inside any name (after undoing tricks like 3→e, 0→o, $→s and doubled letters)
const BAD_SUB=['fuck','fuk','fck','shit','bitch','dick','pussy','cunt','nigg','niga','whore','slut','nazi','hitler','porn','penis','vagina','sexy','kkk','retard','boob','titt','dildo','horny','nude','naked','jizz','piss','bastard','molest','suicid','stfu','wtf','killyour','rapist','pedophil'];
// Flagged only as a whole word (separated by _ or a capital letter), since they hide inside innocent words
const BAD_TOK=['ass','asses','cum','hoe','hoes','tit','tits','fag','sex','rape','anal','anus','cock','kys','thot','pedo','nig'];
const leet=s=>s.toLowerCase().replace(/0/g,'o').replace(/[1!|]/g,'i').replace(/3/g,'e').replace(/[4@]/g,'a').replace(/[5$]/g,'s').replace(/7/g,'t').replace(/8/g,'b').replace(/9/g,'g');
const squash=s=>s.replace(/(.)\1+/g,'$1');
function nameProblem(n){if(!/^[A-Za-z0-9_]{3,16}$/.test(n))return'Use 3–16 letters, numbers or underscores.';
  const bad='Pick a school-appropriate name.',flat=leet(n).replace(/[^a-z]/g,''),sq=squash(flat);
  if(BAD_SUB.some(w=>flat.includes(w)||(squash(w).length>=4&&sq.includes(squash(w)))))return bad;
  const toks=n.split(/_+|(?<=[a-z0-9])(?=[A-Z])/).map(t=>leet(t).replace(/[^a-z]/g,'')).filter(Boolean);
  if(toks.some(t=>BAD_TOK.includes(t)||BAD_TOK.includes(squash(t))))return bad;
  return''}
const canRename=()=>!!net.me&&!net.me.nameLocked&&(net.me.forceRename||!net.me.renamedAt||serverNow()-tsMs(net.me.renamedAt)>RENAME_DAYS*864e5);
const renameDaysLeft=()=>!net.me||!net.me.renamedAt?0:Math.max(0,Math.ceil((tsMs(net.me.renamedAt)+RENAME_DAYS*864e5-serverNow())/864e5));
/* mode: 'new' (first sign-in), 'rename' (once per 30 days), 'forced' (admin asked for a new name) */
function nameDialog(mode){const ov=$('nameOv'),inp=$('unameIn'),msg=$('unameMsg'),btn=$('unameGo');ov.hidden=false;
  $('unameT').textContent=mode==='new'?'Pick your username':mode==='forced'?'Please pick a new username':'Change your username';
  $('unameP').textContent=mode==='new'?'This is how classmates find and add you.':mode==='forced'?'Your old username was removed. Your rating, games and friends are all kept.':`You can change it once every ${RENAME_DAYS} days. Your rating, games and friends are kept.`;
  $('unameCancel').textContent=mode==='rename'?'Cancel':'Sign out';inp.value='';msg.textContent='';msg.className='note';btn.disabled=true;setTimeout(()=>inp.focus(),50);
  let t=0;inp.oninput=()=>{clearTimeout(t);const v=inp.value.trim(),pb=nameProblem(v);btn.disabled=true;
    if(pb){msg.textContent=v?pb:'';msg.className='note';return}msg.textContent='Checking…';msg.className='note';
    t=setTimeout(async()=>{const {doc,getDoc}=F();try{const d=await getDoc(doc(net.db,'usernames',v.toLowerCase()));if(inp.value.trim()!==v)return;
      if(d.exists()&&d.data().uid!==net.uid){msg.textContent='That username is taken.';msg.className='note bad'}else{msg.textContent='Available!';msg.className='note good';btn.disabled=false}}
      catch(e){msg.textContent='Couldn’t check. Try again.'}},350)};
  btn.onclick=async()=>{const v=inp.value.trim(),l=v.toLowerCase();if(nameProblem(v))return;btn.disabled=true;
    const {doc,writeBatch,serverTimestamp}=F(),b=writeBatch(net.db);
    try{if(mode==='new'){const me={username:v,uname:l,avatar:profile.avatar||'n',rating:START,rated:0,peak:START,created:Date.now(),lastSeen:Date.now()};
        b.set(doc(net.db,'users',net.uid),me);b.set(doc(net.db,'usernames',l),{uid:net.uid});await b.commit();net.me=me;ov.hidden=true;
        toast(`Welcome, ${v}! Your rating starts at ${START}.`);await signedIn()}
      else{const old=net.me.uname;if(old!==l){b.set(doc(net.db,'usernames',l),{uid:net.uid});b.delete(doc(net.db,'usernames',old))}
        b.update(doc(net.db,'users',net.uid),{username:v,uname:l,renamedAt:serverTimestamp(),forceRename:false});await b.commit();
        Object.assign(net.me,{username:v,uname:l,renamedAt:Date.now(),forceRename:false});profile.name=v;ov.hidden=true;toast(`You’re now ${v}.`);App.refresh()}}
    catch(e){console.error(e);msg.textContent=mode==='new'?'That username was just taken, or something went wrong. Try another.':'That didn’t work. The name may be taken, or it’s too soon to change again.';msg.className='note bad';btn.disabled=false}};
  $('unameCancel').onclick=()=>{ov.hidden=true;if(mode!=='rename')signOutNow()}}

/* ================= sign-in ================= */
async function loadFirebase(){const base=`https://www.gstatic.com/firebasejs/${FB_VERSION}/`;
  const [app,auth,fs]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')]);
  net.fb={app,auth,fs};net.app=app.initializeApp(FIREBASE_CONFIG);net.auth=auth.getAuth(net.app);net.db=fs.getFirestore(net.app);
  try{await auth.getRedirectResult(net.auth)}catch(e){console.warn(e)}
  auth.onAuthStateChanged(net.auth,onAuth)}
async function signIn(){if(!net.fb)return toast('Sign-in is still loading. Try again in a second.');
  const {GoogleAuthProvider,signInWithPopup,signInWithRedirect}=net.fb.auth,pr=new GoogleAuthProvider();pr.setCustomParameters({prompt:'select_account'});
  try{await signInWithPopup(net.auth,pr)}catch(e){
    if(e&&(e.code==='auth/popup-blocked'||e.code==='auth/operation-not-supported-in-this-environment'))return signInWithRedirect(net.auth,pr);
    if(e&&(e.code==='auth/popup-closed-by-user'||e.code==='auth/cancelled-popup-request'))return;
    console.error(e);toast(e&&e.code==='auth/unauthorized-domain'?'This web address isn’t approved for sign-in yet.':e&&e.code==='auth/admin-restricted-operation'?'Your Google account isn’t allowed to sign in here.':'Sign-in didn’t work. Try again.')}}
async function signOutNow(){if(Game.inRatedPlay())return toast('Finish or resign your game first.');stopListeners();await net.fb.auth.signOut(net.auth)}
const SCHOOL_DOMAIN='usd224.com';
function schoolAcct(u){const e=String(u&&u.email||'').toLowerCase();return !!u&&u.emailVerified!==false&&e.endsWith('@'+SCHOOL_DOMAIN)}
async function onAuth(user){const first=!net.authKnown;net.authKnown=true;stopListeners();net.admin=false;
  if(!user){net.uid=null;net.me=null;await App.accountChanged(first);return}
  const {doc,getDoc}=F();
  if(!schoolAcct(user)){let ok=false;try{ok=(await getDoc(doc(net.db,'admins',user.uid))).exists()}catch(e){}
    if(!ok){net.uid=null;net.me=null;await App.accountChanged(first);toast('Only usd224.com school accounts can sign in. Pick your school Google account.',8000);await net.fb.auth.signOut(net.auth);return}}
  net.uid=user.uid;
  try{const d=await getDoc(doc(net.db,'users',user.uid));
    if(!d.exists()){net.me=null;await App.accountChanged(first);nameDialog('new');return}
    net.me=d.data();await signedIn(first)}
  catch(e){console.error(e);net.down=true;net.uid=null;net.me=null;await App.accountChanged(first)}}
async function signedIn(first){const {doc,getDoc}=F();
  try{net.admin=(await getDoc(doc(net.db,'admins',net.uid))).exists()}catch(e){net.admin=false}
  await syncClock();await App.accountChanged(first);
  if(isBlocked())return;
  startFriends();startGames();ping();dedupeHistory();
  saveEmail();
  if(net.me.forceRename&&!net.me.nameLocked)nameDialog('forced')}
/* The whole site needs a signed-in school account. Blocked players (for example, academically
   ineligible) see only the blocked screen, so they can't play bots, puzzles or anyone else. */
const isBlocked=()=>!!(net.me&&net.me.blocked&&!net.admin);
function gate(){const ov=$('gateOv');let t='',p='',b='';
  if(!net.authKnown){ov.hidden=true;return}
  if(net.down){t='Can’t reach CCHS Chess';p='The sign-in server didn’t answer. Check your connection and try again.';b='<button class="btn pri" data-gate="retry">Try again</button>'}
  else if(!net.uid){t='Sign in to play';p='Use your usd224.com school Google account.';b=`<button class="btn gbtn" data-signin="1">${GICON}Sign in with Google</button>`}
  else if(isBlocked()){t='Your account is paused';p='An admin has paused your CCHS Chess account. Improve your grades to continue playing. Your rating and games are saved.';b='<button class="btn" data-gate="out">Sign out</button>'}
  else{ov.hidden=true;return}
  $('gateT').textContent=t;$('gateP').textContent=p;$('gateB').innerHTML=b;ov.hidden=false;if(typeof stopThinking==='function')stopThinking()}
$('gateOv').addEventListener('click',async e=>{const b=e.target.closest('[data-gate]');if(!b)return;
  if(b.dataset.gate==='retry')location.reload();
  if(b.dataset.gate==='out'){stopListeners();await net.fb.auth.signOut(net.auth)}});
// Keeps a private copy of the sign-in email in emails/{uid}. Only admins can read it (for moderation).
let emailSaved=null;
async function saveEmail(){const u=net.auth&&net.auth.currentUser,e=u&&u.email&&u.email.toLowerCase();if(!e||emailSaved===net.uid+e)return;
  const {doc,setDoc}=F();try{await setDoc(doc(net.db,'emails',net.uid),{email:e});emailSaved=net.uid+e}catch(err){console.warn('email save',err)}}
function stopListeners(){for(const u of net.unsubs)try{u()}catch(e){}net.unsubs=[];net.friends=[];friendBadge();Live.stop()}
/* Server clock: Firebase's time is the referee for live games, so a Chromebook whose clock
   is a few seconds off can't change anyone's time. */
async function syncClock(){const {doc,updateDoc,getDoc,serverTimestamp}=F(),ref=doc(net.db,'users',net.uid);
  try{const t0=Date.now();await updateDoc(ref,{sync:serverTimestamp()});const d=await getDoc(ref),t1=Date.now();
    const s=tsMs(d.data().sync);if(s)net.skew=s-(t0+t1)/2}catch(e){net.skew=0}}
// "Online", "In a bot game", "In a live game" or "Offline" for a player's profile.
const presence=u=>{const on=!!u&&!!u.lastSeen&&Date.now()-u.lastSeen<ONLINE_MS;return{on,text:!on?'Offline':u.busy==='bot'?'In a bot game':u.busy==='live'?'In a live game':'Online'}};
/* Online status: lastSeen every minute, plus `busy` ('bot' or 'live' while in a game, else null)
   written as soon as it changes, so friends see "In a bot game" before they challenge you. */
let pingT=0,pingAt=0,pingBusy;
const busyNow=()=>!G||over||!G.sans.length||G.spectator?null:G.mode==='online'?'live':G.mode==='cpu'?'bot':null;
function ping(){clearInterval(pingT);pingAt=0;pingBusy=undefined;
  const go=()=>{if(!net.me||document.hidden||!TAB.active)return;const b=busyNow();if(b===pingBusy&&Date.now()-pingAt<60000)return;
    pingAt=Date.now();pingBusy=b;const {doc,updateDoc,getDoc}=F();updateDoc(doc(net.db,'users',net.uid),{lastSeen:Date.now(),busy:b}).catch(()=>{});
    // once a minute, check whether an admin blocked this account; if so, reload into the blocked screen
    getDoc(doc(net.db,'users',net.uid)).then(d=>{if(d.exists()&&d.data().blocked&&!net.admin)location.reload()}).catch(()=>{})};
  go();pingT=setInterval(go,5000)}
// Friends' profiles (online status, rating) are re-read when you look at them, at most every 20 seconds.
let peopleAt=0,peopleBusy=null;
function refreshPeople(force){if(!net.me||!net.fb)return Promise.resolve(false);if(peopleBusy)return peopleBusy;if(!force&&Date.now()-peopleAt<20000)return Promise.resolve(false);
  const {doc,getDoc}=F();peopleAt=Date.now();
  peopleBusy=Promise.all(net.friends.map(async f=>{const id=friendOf(f);try{const d=await getDoc(doc(net.db,'users',id));if(d.exists())net.people[id]={uid:id,...d.data()}}catch(e){}}))
    .then(()=>{peopleBusy=null;return true});return peopleBusy}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&net.me&&net.fb&&TAB.active){const {doc,updateDoc}=F();updateDoc(doc(net.db,'users',net.uid),{lastSeen:Date.now()}).catch(()=>{})}});
/* One-time clean-up of the doubled live games from before the fix: keeps the first copy. */
async function dedupeHistory(){const key='dedup2.'+net.uid;if(store.get(key,0))return;
  try{const {collection,getDocs,deleteDoc,doc}=F(),all=(await getDocs(collection(net.db,'users',net.uid,'games'))).docs.map(d=>({id:d.id,...d.data()}));
    const seen=new Map();all.sort((a,b)=>a.date-b.date);
    for(const g of all){if(!g.gid)continue;if(seen.has(g.gid)){await deleteDoc(doc(net.db,'users',net.uid,'games',g.id))}else seen.set(g.gid,g.id)}
    store.set(key,1);gamesCache=await api.games();App.refresh()}catch(e){console.warn('history clean-up skipped',e)}}

/* ================= friends ================= */
function startFriends(){const {collection,query,where,onSnapshot,doc,getDoc}=F();
  net.unsubs.push(onSnapshot(query(collection(net.db,'friendships'),where('users','array-contains',net.uid)),async snap=>{
    net.friends=snap.docs.map(d=>({id:d.id,...d.data()}));
    await refreshPeople(true);friendBadge();App.friendsChanged()},e=>console.error(e)))
  // while Friends or the New game window is open, keep online status fresh
  net.unsubs.push((t=>()=>clearInterval(t))(setInterval(()=>{if((currentView()==='friends'||!$('ngOv').hidden)&&!document.hidden)refreshPeople().then(ch=>{if(ch)App.friendsChanged()})},20000)))}
function friendBadge(){const n=net.friends.filter(f=>f.status==='pending'&&f.to===net.uid).length,t=document.querySelector('.tab[data-v="friends"]');if(!t)return;
  let b=t.querySelector('.badge');if(!n){if(b)b.remove();return}if(!b){b=document.createElement('i');b.className='badge';t.appendChild(b)}b.textContent=n}

/* ================= admin =================
   Admins are listed in the `admins` collection, which can only be edited in the Firebase console. */
const Admin={
  async reports(){const {collection,query,orderBy,limit,getDocs}=F();return(await getDocs(query(collection(net.db,'reports'),orderBy('created','desc'),limit(100)))).docs.map(d=>({id:d.id,...d.data()}))},
  async dismiss(id){const {doc,deleteDoc}=F();return deleteDoc(doc(net.db,'reports',id))},
  // Swaps the player's name for a neutral one right away; they pick a new one on their next visit.
  // Gives a player a name the admin picks. lock=true stops them from changing it themselves.
  async rename(uid,name,lock){const u=await api.user(uid);if(!u)throw new Error('no user');name=name.trim();const l=name.toLowerCase();
    if(!/^[a-z0-9_]{3,16}$/.test(l))throw new Error('Use 3 to 16 letters, numbers or underscores.');
    const {doc,getDoc,writeBatch}=F();const t=await getDoc(doc(net.db,'usernames',l));if(t.exists()&&t.data().uid!==uid)throw new Error('That username is taken.');
    const b=writeBatch(net.db);if(u.uname!==l){b.set(doc(net.db,'usernames',l),{uid});if(u.uname)b.delete(doc(net.db,'usernames',u.uname))}
    b.update(doc(net.db,'users',uid),{username:name,uname:l,forceRename:false,nameLocked:!!lock});await b.commit();return name},
  async setLock(uid,lock){const {doc,updateDoc}=F();return updateDoc(doc(net.db,'users',uid),{nameLocked:!!lock})},
  async emails(uids){const {doc,getDoc}=F(),out={};await Promise.all(uids.map(async id=>{try{const d=await getDoc(doc(net.db,'emails',id));if(d.exists())out[id]=d.data().email}catch(e){}}));return out},
  async forceRename(uid){const u=await api.user(uid);if(!u)throw new Error('no user');const {doc,getDoc,writeBatch}=F();let temp;
    for(let i=0;i<10;i++){temp='player_'+Math.floor(1000+Math.random()*9000);if(!(await getDoc(doc(net.db,'usernames',temp))).exists())break}
    const b=writeBatch(net.db);b.set(doc(net.db,'usernames',temp),{uid});if(u.uname&&u.uname!==temp)b.delete(doc(net.db,'usernames',u.uname));
    b.update(doc(net.db,'users',uid),{username:temp,uname:temp,forceRename:true,nameLocked:false});await b.commit();return temp},
  async setBlock(uid,blocked){const {doc,updateDoc}=F();return updateDoc(doc(net.db,'users',uid),{blocked})},
  async blockedList(){const {collection,query,where,getDocs}=F();const r=await getDocs(query(collection(net.db,'users'),where('blocked','==',true)));
    return Admin.withEmails(r.docs.map(d=>({uid:d.id,...d.data()})).sort((a,b)=>(a.username||'').localeCompare(b.username||'')))},
  // Like api.search, but also finds yourself.
  // Searches usernames, and emails too (type part of an email, or the whole thing).
  async find(q){const {collection,query,where,orderBy,limit,getDocs}=F();q=q.trim().toLowerCase();if(!q)return[];
    const n=q.replace(/[^a-z0-9_]/g,''),seen=new Set(),out=[];
    if(n&&!q.includes('@')){const r=await getDocs(query(collection(net.db,'users'),where('uname','>=',n),where('uname','<=',n+'\uf8ff'),orderBy('uname'),limit(15)));
      r.docs.forEach(d=>{seen.add(d.id);out.push({uid:d.id,...d.data()})})}
    const er=await getDocs(query(collection(net.db,'emails'),where('email','>=',q),where('email','<=',q+'\uf8ff'),orderBy('email'),limit(15)));
    const ids=er.docs.map(d=>d.id).filter(id=>!seen.has(id));
    (await Promise.all(ids.map(id=>api.user(id)))).forEach((u,i)=>{if(u)out.push({...u,uid:ids[i]})});
    const em=await Admin.emails(out.map(u=>u.uid));out.forEach(u=>u.email=em[u.uid]||'');return out},
  async withEmails(list){const em=await Admin.emails(list.map(u=>u.uid));list.forEach(u=>u.email=em[u.uid]||'');return list}
};
