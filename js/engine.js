/* CCHS Chess · engine.js
   Chess rules, move generation, SAN, the six bots and their opening book.
   Plain script with no DOM access: the page loads it, and so does js/bot-worker.js. */
const FILES='abcdefgh',INF=1e9,MATE=1e5;
const KN=[[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]],KG=[[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
const RD=[[-1,0],[1,0],[0,-1],[0,1]],BD=[[-1,-1],[-1,1],[1,-1],[1,1]];
const isW=p=>p===p.toUpperCase(),col=p=>p?(isW(p)?'w':'b'):null,opp=c=>c==='w'?'b':'w';
const sqName=i=>FILES[i&7]+(8-(i>>3));
function fromFen(f){const b=[];for(const ch of f){if(ch==='/')continue;if(/\d/.test(ch))for(let i=0;i<+ch;i++)b.push(null);else b.push(ch)}return b}
function newState(){return{b:fromFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR'),turn:'w',cr:{K:1,Q:1,k:1,q:1},ep:-1,half:0}}
function attacked(b,sq,by){
  const r=sq>>3,c=sq&7,w=by==='w',up=s=>w?s.toUpperCase():s;
  const pr=w?r+1:r-1;
  if(pr>=0&&pr<8)for(const dc of[-1,1]){const cc=c+dc;if(cc>=0&&cc<8&&b[pr*8+cc]===up('p'))return true}
  for(const[D,t]of[[KN,'n'],[KG,'k']])for(const[dr,dc]of D){const rr=r+dr,cc=c+dc;if(rr>=0&&rr<8&&cc>=0&&cc<8&&b[rr*8+cc]===up(t))return true}
  for(const[D,a]of[[RD,'r'],[BD,'b']])for(const[dr,dc]of D){let rr=r+dr,cc=c+dc;while(rr>=0&&rr<8&&cc>=0&&cc<8){const p=b[rr*8+cc];if(p){if(p===up(a)||p===up('q'))return true;break}rr+=dr;cc+=dc}}
  return false}
function pseudo(s){
  const{b,turn}=s,ms=[];
  for(let sq=0;sq<64;sq++){const p=b[sq];if(!p||col(p)!==turn)continue;
    const r=sq>>3,c=sq&7,t=p.toLowerCase(),add=(to,x)=>ms.push(Object.assign({from:sq,to,p,cap:b[to]},x));
    if(t==='p'){const d=turn==='w'?-1:1,st=turn==='w'?6:1,last=turn==='w'?0:7,r1=r+d;
      const push=(to,x)=>{if((to>>3)===last)for(const q of'qnrb')add(to,Object.assign({promo:q},x));else add(to,x)};
      if(!b[r1*8+c]){push(r1*8+c);if(r===st&&!b[(r+2*d)*8+c])add((r+2*d)*8+c,{dbl:1})}
      for(const dc of[-1,1]){const cc=c+dc;if(cc<0||cc>7)continue;const to=r1*8+cc;
        if(b[to]&&col(b[to])!==turn)push(to);else if(to===s.ep)add(to,{ep:1,cap:turn==='w'?'p':'P'})}
    }else if(t==='n'||t==='k'){
      for(const[dr,dc]of t==='n'?KN:KG){const rr=r+dr,cc=c+dc;if(rr<0||rr>7||cc<0||cc>7)continue;const to=rr*8+cc;if(!b[to]||col(b[to])!==turn)add(to)}
      if(t==='k'){const o=opp(turn),cr=s.cr;
        if(turn==='w'&&sq===60&&!attacked(b,60,o)){
          if(cr.K&&!b[61]&&!b[62]&&b[63]==='R'&&!attacked(b,61,o)&&!attacked(b,62,o))add(62,{castle:1});
          if(cr.Q&&!b[59]&&!b[58]&&!b[57]&&b[56]==='R'&&!attacked(b,59,o)&&!attacked(b,58,o))add(58,{castle:1})}
        if(turn==='b'&&sq===4&&!attacked(b,4,o)){
          if(cr.k&&!b[5]&&!b[6]&&b[7]==='r'&&!attacked(b,5,o)&&!attacked(b,6,o))add(6,{castle:1});
          if(cr.q&&!b[3]&&!b[2]&&!b[1]&&b[0]==='r'&&!attacked(b,3,o)&&!attacked(b,2,o))add(2,{castle:1})}}
    }else{for(const[dr,dc]of t==='r'?RD:t==='b'?BD:RD.concat(BD)){let rr=r+dr,cc=c+dc;
      while(rr>=0&&rr<8&&cc>=0&&cc<8){const to=rr*8+cc;if(b[to]){if(col(b[to])!==turn)add(to);break}add(to);rr+=dr;cc+=dc}}}
  }
  return ms}
function make(s,m){
  const b=s.b.slice(),cr=Object.assign({},s.cr),w=s.turn==='w';
  b[m.to]=m.promo?(w?m.promo.toUpperCase():m.promo):m.p;b[m.from]=null;
  if(m.ep)b[m.to+(w?8:-8)]=null;
  if(m.castle){const R={62:[63,61],58:[56,59],6:[7,5],2:[0,3]}[m.to];b[R[1]]=b[R[0]];b[R[0]]=null}
  if(m.p==='K')cr.K=cr.Q=0;if(m.p==='k')cr.k=cr.q=0;
  for(const q of[m.from,m.to]){if(q===63)cr.K=0;if(q===56)cr.Q=0;if(q===7)cr.k=0;if(q===0)cr.q=0}
  return{b,turn:opp(s.turn),cr,ep:m.dbl?(m.from+m.to)/2:-1,half:(m.p==='p'||m.p==='P'||m.cap)?0:s.half+1}}
const kingSq=(s,c)=>s.b.indexOf(c==='w'?'K':'k');
const inCheck=s=>attacked(s.b,kingSq(s,s.turn),opp(s.turn));
function legal(s){return pseudo(s).filter(m=>{const n=make(s,m);return!attacked(n.b,kingSq(n,s.turn),n.turn)})}
function san(s,m,ls){let str;
  if(m.castle)str=(m.to&7)===6?'O-O':'O-O-O';
  else{const t=m.p.toUpperCase(),to=sqName(m.to);
    if(t==='P')str=(m.cap?FILES[m.from&7]+'x':'')+to+(m.promo?'='+m.promo.toUpperCase():'');
    else{const amb=ls.filter(o=>o.p===m.p&&o.to===m.to&&o.from!==m.from);let d='';
      if(amb.length){const sf=amb.some(o=>(o.from&7)===(m.from&7)),sr=amb.some(o=>(o.from>>3)===(m.from>>3));d=!sf?FILES[m.from&7]:!sr?String(8-(m.from>>3)):sqName(m.from)}
      str=t+d+(m.cap?'x':'')+to}}
  const n=make(s,m);if(inCheck(n))str+=legal(n).length?'+':'#';return str}
const key=s=>s.b.map(p=>p||'.').join('')+s.turn+s.cr.K+s.cr.Q+s.cr.k+s.cr.q+s.ep;
// evaluation
const V={p:100,n:320,b:330,r:500,q:900,k:0};
const PP=[0,0,0,0,0,0,0,0,50,50,50,50,50,50,50,50,10,10,20,30,30,20,10,10,5,5,10,25,25,10,5,5,0,0,0,20,20,0,0,0,5,-5,-10,0,0,-10,-5,5,5,10,10,-20,-20,10,10,5,0,0,0,0,0,0,0,0];
const NP=[-50,-40,-30,-30,-30,-30,-40,-50,-40,-20,0,0,0,0,-20,-40,-30,0,10,15,15,10,0,-30,-30,5,15,20,20,15,5,-30,-30,0,15,20,20,15,0,-30,-30,5,10,15,15,10,5,-30,-40,-20,0,5,5,0,-20,-40,-50,-40,-30,-30,-30,-30,-40,-50];
const KR=[20,30,10,0,0,10,30,20];
function pst(t,i,end){const r=i>>3,c=i&7;
  if(t==='p')return PP[i]*(end?2:1);if(t==='n')return NP[i];if(t==='b'||t==='q')return NP[i]>>1;
  if(t==='r')return r===1?10:0;
  if(t==='k')return end?NP[i]:r===7?KR[c]:r===6?(c<2||c>5?20:0):-25;return 0}
let STY='';
function style(b,i,p,end){const t=p.toLowerCase(),w=isW(p),r=i>>3,c=i&7;let v=0;
  if(STY==='bob'){if(t==='b')v+=25;if((t==='n'||t==='b')&&r===(w?7:0))v-=15;if(t==='k'&&!end&&r===(w?7:0)&&(c>=6||c<=2))v+=30}
  else if(STY==='count'&&'nbrq'.includes(t)){const k=b.indexOf(w?'k':'K');if(k>=0)v+=(7-Math.max(Math.abs((k>>3)-r),Math.abs((k&7)-c)))*5}
  return v}
function evaluate(b){let s=0,mat=0;for(const p of b)if(p&&p!=='q'&&p!=='Q'&&p!=='k'&&p!=='K'&&p.toLowerCase()!=='p')mat+=V[p.toLowerCase()];
  const end=mat<=1300||!b.some(p=>p==='q'||p==='Q');
  for(let i=0;i<64;i++){const p=b[i];if(!p)continue;const t=p.toLowerCase(),w=isW(p),v=V[t]+pst(t,w?i:i^56,end)+(STY?style(b,i,p,end):0);s+=w?v:-v}
  return s}
const evalSide=s=>(s.turn==='w'?1:-1)*evaluate(s.b);
const score=m=>(m.cap?10*V[m.cap.toLowerCase()]-V[m.p.toLowerCase()]:0)+(m.promo==='q'?800:0);
const order=ms=>ms.sort((a,b)=>score(b)-score(a));
let DL=0,NODES=0;const TIMEUP={timeup:1};
const tick_=()=>{if(DL&&((++NODES)&511)===0&&Date.now()>DL)throw TIMEUP};
function quiesce(s,a,bt,qd){tick_();const st=evalSide(s);if(st>=bt)return st;if(st>a)a=st;if(qd>=4)return a;
  const ms=order(legal(s).filter(m=>m.cap||m.promo));
  for(const m of ms){const v=-quiesce(make(s,m),-bt,-a,qd+1);if(v>=bt)return v;if(v>a)a=v}return a}
function search(s,d,a,bt,ply){tick_();const ms=legal(s);
  if(!ms.length)return inCheck(s)?-MATE+ply:0;
  if(s.half>=100)return 0;
  if(d<=0)return quiesce(s,a,bt,0);
  order(ms);
  for(const m of ms){const v=-search(make(s,m),d-1,-bt,-a,ply+1);if(v>=bt)return v;if(v>a)a=v}return a}
// Opening book built from real opening lines. Moves that appear in more lines get picked more often.
// A leading "!" marks a sharp, attacking line (Countess Checkula likes these extra).
const LINES=[
'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5','e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6','e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O f6',
'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O','e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O','!e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5',
'!e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 exd4','e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7','e4 e5 Nf3 Nc6 Nc3 Nf6 d4 exd4 Nxd4 Bb4',
'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5','e4 e5 Nf3 d6 d4 Nf6 Nc3 Nbd7 Bc4 Be7','!e4 e5 f4 exf4 Nf3 g5 h4 g4 Ne5 Nf6',
'!e4 e5 d4 exd4 c3 dxc3 Bc4 cxb2 Bxb2 d5','e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Be7','e4 e5 Bc4 Nf6 d3 c6 Nf3 d5 Bb3 Bd6',
'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5','e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 Nc3 Bg7 Be3 Nf6','e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6 Bd3 Nf6',
'e4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 d3 d6','e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6','!e4 c5 d4 cxd4 c3 dxc3 Nxc3 Nc6 Nf3 d6',
'e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7','e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6','e4 e6 d4 d5 Nd2 c5 exd5 exd5 Ngf3 Nc6',
'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6','e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5','e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6',
'e4 Nf6 e5 Nd5 d4 d6 Nf3 Bg4 Be2 e6','e4 g6 d4 Bg7 Nc3 d6 Nf3 Nf6 Be2 O-O','e4 d6 d4 Nf6 Nc3 g6 f4 Bg7 Nf3 O-O',
'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6','d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5','d4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5',
'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6','d4 d5 Nf3 Nf6 e3 e6 Bd3 c5 b3 Nc6','!d4 d5 c4 e5 dxe5 d4 Nf3 Nc6 g3 Be6',
'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5','d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5','d4 Nf6 c4 e6 Nf3 b6 g3 Bb7 Bg2 Be7',
'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3','d4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2 d6','!d4 Nf6 c4 c5 d5 b5 cxb5 a6 bxa6 Bxa6',
'd4 f5 g3 Nf6 Bg2 e6 Nf3 d5 O-O Bd6','c4 e5 Nc3 Nf6 g3 d5 cxd5 Nxd5 Bg2 Nb6','c4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 Nf3 e6',
'c4 Nf6 Nc3 e5 Nf3 Nc6 g3 d5 cxd5 Nxd5','Nf3 d5 g3 Nf6 Bg2 c6 O-O Bg4 d3 Nbd7','Nf3 Nf6 c4 g6 Nc3 Bg7 e4 d6 d4 O-O',
'Nf3 d5 d4 Nf6 c4 e6 Nc3 Be7 Bf4 O-O','g3 d5 Bg2 Nf6 Nf3 c6 O-O Bg4 d3 Nbd7','b3 e5 Bb2 Nc6 e3 Nf6 Bb5 Bd6'];
const BOOK={},BOOKA={};
for(const raw of LINES){const agg=raw[0]==='!',mv=raw.replace('!','').split(' ');
  for(let i=0;i<mv.length;i++){const k=mv.slice(0,i).join(' ');(BOOK[k]=BOOK[k]||[]).push(mv[i]);if(agg)(BOOKA[k]=BOOKA[k]||[]).push(mv[i],mv[i])}}
const BOTS=[
 {id:'wally',name:'Wobbly Wally',elo:100,blurb:'Mostly random moves. Really loves pushing pawns.'},
 {id:'grab',name:'Sir Grabs-a-Lot',elo:350,blurb:'Takes anything it can, even when it’s a trap.'},
 {id:'eddie',name:'Eddie the Eaglet',elo:700,blurb:'Young and eager. Knows a few openings and castles fast, but misses tricks.'},
 {id:'bob',name:'Bishop Bob',elo:1000,blurb:'Develops, castles early, adores his bishops.'},
 {id:'count',name:'Countess Checkula',elo:1300,blurb:'All-out king hunter. Loves gambits and giving check.'},
 {id:'goose',name:'Grandmaster Goose',elo:1600,blurb:'Knows lots of openings, thinks deepest, rarely blunders.'}];
// Iterative deepening: search 1 move ahead, then 2, then 3… and keep the best finished answer when time runs out.
function rootPick(s,ms,depth,noise,bonus,budget){let found=null;DL=Date.now()+budget;NODES=0;
  try{for(let d=1;d<=depth;d++){let bm=null,bv=-INF;
      for(const m of ms){const n=make(s,m);const v=-search(n,d-1,-INF,noise?INF:-bv,1)+Math.random()*noise+(bonus?bonus(m,n):0);if(v>bv){bv=v;bm=m}}
      found=bm;ms=[bm].concat(ms.filter(x=>x!==bm))}}
  catch(e){if(e!==TIMEUP)throw e}finally{DL=0}
  return found||ms[0]}
function best(s,bi,sans,budget){const ms=order(legal(s));if(!ms.length)return null;budget=budget||2500;sans=sans||[];
  const id=BOTS[bi].id,rnd=a=>a[Math.floor(Math.random()*a.length)],ply=sans.length;STY='';
  try{
  if(id==='wally'){const caps=ms.filter(m=>m.cap),pw=ms.filter(m=>m.p==='p'||m.p==='P');
    if(caps.length&&Math.random()<.35)return rnd(caps);if(pw.length&&Math.random()<.5)return rnd(pw);return rnd(ms)}
  if(id==='grab'){const caps=ms.filter(m=>m.cap);if(caps.length&&Math.random()<.85)return caps.sort((a,b)=>V[b.cap.toLowerCase()]-V[a.cap.toLowerCase()])[0];
    return rootPick(s,ms,1,90,null,budget)}
  const depthBook={eddie:4,bob:8,count:10,goose:14}[id];
  if(ply<depthBook){const k=sans.map(x=>x.replace(/[+#]/g,'')).join(' ');const opts=BOOK[k]?(id==='count'&&BOOKA[k]?BOOK[k].concat(BOOKA[k]):BOOK[k]):null;
    if(opts){const ls=legal(s),pick=rnd(opts),m=ms.find(x=>san(s,x,ls).replace(/[+#]/g,'')===pick);if(m)return m}}
  const early=ply<16;
  if(id==='eddie')return rootPick(s,ms,1,45+(early?15:0),m=>m.castle?40:0,budget);
  if(id==='bob'){STY='bob';return rootPick(s,ms,2,25+(early?15:0),null,budget)}
  if(id==='count'){STY='count';return rootPick(s,ms,2,10+(early?12:0),(m,n)=>inCheck(n)?40:0,budget)}
  const few=s.b.filter(p=>p&&p!=='k'&&p!=='K').length<=7;
  return rootPick(s,ms,few?4:3,4+(early?8:0),null,budget)
  }finally{STY=''}}

/* ---- small helpers used everywhere ---- */
const uciOf=m=>sqName(m.from)+sqName(m.to)+(m.promo||'');
const PIECE_NAME={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'};
function toFen(s,ply){let f='';for(let r=0;r<8;r++){let e=0;for(let c=0;c<8;c++){const p=s.b[r*8+c];if(!p)e++;else{if(e){f+=e;e=0}f+=p}}if(e)f+=e;if(r<7)f+='/'}
  const cr=(s.cr.K?'K':'')+(s.cr.Q?'Q':'')+(s.cr.k?'k':'')+(s.cr.q?'q':'')||'-';
  return`${f} ${s.turn} ${cr} ${s.ep>=0?sqName(s.ep):'-'} ${s.half} ${Math.floor(ply/2)+1}`}
// Replays a list of SAN moves from the start. Stops at the first move that doesn't fit.
function replaySans(list){const states=[newState()],moves=[],sans=[];
  for(const tok of list){const s=states[states.length-1],ls=legal(s),clean=tok.replace(/[+#!?]/g,'');
    const m=ls.find(x=>san(s,x,ls).replace(/[+#]/g,'')===clean);if(!m)break;
    moves.push(m);sans.push(san(s,m,ls));states.push(make(s,m))}
  return{states,moves,sans}}
