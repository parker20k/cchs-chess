/* CCHS Chess · badges.js
   Badges are worked out from things the site already saves (rating peak, rated games, game
   history, puzzle scores), so nothing new is stored and nobody had to start over.
   Badge.check() pops "Badge unlocked" for any badge earned since the last check on this device. */
const TIER={bronze:['#f3c08c','#a8612c'],silver:['#f4f6fb','#8f98ad'],gold:['#ffe680','#c99a06'],epic:['#ff7a80','#a50d14']};
const botWin=id=>c=>c.games&&c.games.some(g=>g.mode==='cpu'&&g.botId===id&&g.result==='win');
// tier, art: a piece letter (drawn from the Standard set) or a short label. needs: 'games' when the badge needs game history.
const BADGES=[
  {id:'bot-wally',name:'Wally Who?',desc:'Beat Wobbly Wally',tier:'bronze',art:'p',needs:'games',test:botWin('wally')},
  {id:'bot-grab',name:'Grab Back',desc:'Beat Sir Grabs-a-Lot',tier:'bronze',art:'n',needs:'games',test:botWin('grab')},
  {id:'bot-eddie',name:'Outflew the Eaglet',desc:'Beat Eddie the Eaglet',tier:'silver',art:'b',needs:'games',test:botWin('eddie')},
  {id:'bot-bob',name:'Bishop Bested',desc:'Beat Bishop Bob',tier:'silver',art:'r',needs:'games',test:botWin('bob')},
  {id:'bot-count',name:'Count Me In',desc:'Beat Countess Checkula',tier:'gold',art:'q',needs:'games',test:botWin('count')},
  {id:'bot-goose',name:'Goose Slayer',desc:'Beat Grandmaster Goose',tier:'epic',art:'k',needs:'games',test:botWin('goose')},
  {id:'live-win',name:'First Blood',desc:'Win a live game against a friend',tier:'silver',art:'⚔',needs:'games',test:c=>c.games&&c.games.some(g=>g.mode==='online'&&g.result==='win')},
  {id:'rate-250',name:'Rising',desc:'Reach a 250 rating',tier:'bronze',art:'250',test:c=>c.peak>=250},
  {id:'rate-400',name:'Climber',desc:'Reach a 400 rating',tier:'silver',art:'400',test:c=>c.peak>=400},
  {id:'rate-600',name:'Contender',desc:'Reach a 600 rating',tier:'gold',art:'600',test:c=>c.peak>=600},
  {id:'rate-900',name:'Eagle Elite',desc:'Reach a 900 rating',tier:'epic',art:'900',test:c=>c.peak>=900},
  {id:'rush-3',name:'Warmed Up',desc:'Score 3 in Puzzle Rush',tier:'bronze',art:'3',test:c=>c.rushBest>=3},
  {id:'rush-5',name:'Quick Thinker',desc:'Score 5 in Puzzle Rush',tier:'silver',art:'5',test:c=>c.rushBest>=5},
  {id:'rush-7',name:'Speed Demon',desc:'Score 7 in Puzzle Rush',tier:'gold',art:'7',test:c=>c.rushBest>=7},
  {id:'rush-10',name:'Rush Legend',desc:'Score 10 in Puzzle Rush',tier:'epic',art:'10',test:c=>c.rushBest>=10},
  {id:'daily-3',name:'Habit',desc:'Solve the daily puzzle 3 days in a row',tier:'bronze',art:'3d',test:c=>c.dailyBest>=3},
  {id:'daily-7',name:'Week Streak',desc:'Solve the daily puzzle 7 days in a row',tier:'gold',art:'7d',test:c=>c.dailyBest>=7},
  {id:'daily-30',name:'Unbreakable',desc:'Solve the daily puzzle 30 days in a row',tier:'epic',art:'30d',test:c=>c.dailyBest>=30},
  {id:'games-10',name:'Regular',desc:'Play 10 rated games',tier:'bronze',art:'10g',test:c=>c.rated>=10},
  {id:'games-50',name:'Grinder',desc:'Play 50 rated games',tier:'silver',art:'50g',test:c=>c.rated>=50},
  {id:'games-100',name:'Centurion',desc:'Play 100 rated games',tier:'gold',art:'100g',test:c=>c.rated>=100}];
const TIER_RANK={bronze:1,silver:2,gold:3,epic:4};

/* A medal drawing: ribbon, coloured disc, and a piece or a number in the middle. */
let medalSeq=0;
function medalSvg(b,locked,size=56){const [lt,dk]=TIER[b.tier],id='md'+(++medalSeq);
  const art=b.art.length===1&&'pnbrqk'.includes(b.art)?`<svg x="17" y="21" width="30" height="30" viewBox="${PIECE_ART.standard.vb}">${PIECE_ART.standard.p[b.art.toUpperCase()]}</svg>`
    :`<text x="32" y="${b.art.length>3?40:41}" text-anchor="middle" font-family="Archivo,Inter,sans-serif" font-weight="900" font-size="${b.art.length>=3?13:b.art.length===2?16:20}" fill="#101c55">${esc(b.art)}</text>`;
  return`<svg class="medal${locked?' locked':''}" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><defs><radialGradient id="${id}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".25" stop-color="${lt}"/><stop offset="1" stop-color="${dk}"/></radialGradient></defs>
    <path d="M18 2h11l6 16H24z" fill="#e3121b"/><path d="M46 2H35l-6 16h11z" fill="#1b2a7a"/>
    <circle cx="32" cy="36" r="22" fill="${dk}"/><circle cx="32" cy="36" r="19" fill="url(#${id})" stroke="#fff" stroke-opacity=".6" stroke-width="1.5"/>
    ${b.tier==='epic'?'<circle cx="32" cy="36" r="22" fill="none" stroke="#ffcd1e" stroke-width="2" stroke-dasharray="3 3"/>':''}${art}</svg>`}

const Badge={
  // ctx = {peak, rated, rushBest, dailyBest, games?}. Without games, badges that need game history are left out.
  earned(ctx){return BADGES.filter(b=>(b.needs!=='games'||ctx.games)&&b.test(ctx))},
  mine(){const st=api.puzzleStats();return{peak:profile.peak||START,rated:profile.rated||0,rushBest:st.rushBest,dailyBest:st.dailyBest,games:gamesCache}},
  of(u,games){return{peak:u.peak||u.rating||START,rated:u.rated||0,rushBest:u.rushBest||0,dailyBest:u.dailyBest||0,games}},
  // The best badge we can tell from a profile alone (used next to names on the leaderboard).
  top(u){const e=this.earned(this.of(u,null));return e.sort((a,b)=>TIER_RANK[b.tier]-TIER_RANK[a.tier])[0]||null},
  // Earned badges show their name; ones not earned yet are secret: a gray "?" medal with no name.
  shelf(ctx){const got=new Set(this.earned(ctx).map(b=>b.id)),list=BADGES.filter(b=>ctx.games||b.needs!=='games');
    const have=list.filter(b=>got.has(b.id)),left=list.length-have.length;
    return`${have.length?`<div class="badges">${have.map(b=>`<div class="bdg" title="${esc(b.name)}: ${esc(b.desc)}">${medalSvg(b,false,46)}<b>${esc(b.name)}</b></div>`).join('')}</div>`:'<p class="sub">No badges yet. Win games and play puzzles to find them.</p>'}
      ${left?`<div class="secret" title="Secret badges. Keep playing to find out what they are.">${Array.from({length:left},()=>medalSvg({tier:'silver',art:'?'},true,26)).join('')}<small>${left} secret badge${left===1?'':'s'} left to find</small></div>`:''}`},
  count(ctx){return this.earned(ctx).length},
  // Shows a toast for each badge earned since last time (per account, on this device). The first check only records.
  check(){const key='badges.'+(net.uid||'local'),seen=store.get(key,null),now=this.earned(this.mine()).map(b=>b.id);
    if(seen){const fresh=now.filter(id=>!seen.includes(id));fresh.forEach((id,k)=>{const b=BADGES.find(x=>x.id===id);
      setTimeout(()=>{toast(`<span class="tbadge">${medalSvg(b,false,40)}<span><small>Badge unlocked</small><b>${esc(b.name)}</b></span></span>`,4500,true);sound('ping',true)},600+k*1400)})}
    store.set(key,Array.from(new Set((seen||[]).concat(now))))}};
