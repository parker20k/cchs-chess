/* CCHS Chess · boardkit.js
   Piece animation and drag-and-drop, shared by every interactive board (Play and Puzzles),
   so both boards move and feel exactly the same. Each board passes in small hooks that say
   what its own rules allow; this file only handles the pointer, the ghost piece and the slide. */
const SPD={off:0,fast:120,normal:240,slow:400};

// Slide the piece that just moved (knights hop), fade out a captured piece, and move the rook when castling.
// Call right after the board has been redrawn in the new position.
function slidePieces(board,m,flip){const dur=SPD[set.speed];if(!dur||!m)return;const sz=board.clientWidth/8,pos=i=>{const r=i>>3,c=i&7;return flip?[7-c,7-r]:[c,r]},at=i=>board.querySelector(`[data-i="${i}"]`);
  if(m.cap){const ci=m.ep?m.to+(isW(m.p)?8:-8):m.to,host=at(ci);
    if(host&&host.animate){host.insertAdjacentHTML('beforeend',pieceSvg(m.cap));const g=host.lastElementChild;g.style.zIndex=0;
      g.animate([{opacity:1,transform:'scale(1)'},{opacity:1,transform:'scale(1)',offset:.6},{opacity:0,transform:'scale(.6)'}],{duration:dur*1.5,fill:'forwards'}).onfinish=()=>g.remove()}}
  const go=(f,t,hop)=>{const host=at(t),el=host&&host.querySelector('.pc');if(!el||!el.animate)return;
    const[a,b]=pos(f),[c,d]=pos(t),dx=(a-c)*sz,dy=(b-d)*sz;el.style.zIndex=5;let k,len=dur;
    if(hop){k=[];const N=12,lift=sz*.5;len=dur*1.4;
      for(let j=0;j<=N;j++){const u=j/N,e=u<.5?2*u*u:1-Math.pow(-2*u+2,2)/2,arc=4*u*(1-u);
        k.push({transform:`translate(${dx*(1-e)}px,${dy*(1-e)-lift*arc}px) scale(${1+.16*arc})`,filter:`drop-shadow(0 ${3+14*arc}px ${3+8*arc}px rgba(0,0,0,${.38-.18*arc}))`})}}
    else k=[{transform:`translate(${dx}px,${dy}px) scale(1.05)`},{transform:'translate(0,0) scale(1.05)',offset:.85},{transform:'none'}];
    el.animate(k,{duration:len,easing:hop?'linear':'cubic-bezier(.22,.8,.3,1)'}).onfinish=()=>{el.style.zIndex=''}};
  go(m.from,m.to,m.p==='n'||m.p==='N');if(m.castle){const R={62:[63,61],58:[56,59],6:[7,5],2:[0,3]}[m.to];go(R[0],R[1])}}

function squareAt(board,x,y,flip){const r=board.getBoundingClientRect();if(x<r.left||y<r.top||x>=r.right||y>=r.bottom)return null;
  const c=Math.floor((x-r.left)/r.width*8),rr=Math.floor((y-r.top)/r.height*8);return flip?63-(rr*8+c):rr*8+c}

/* Tap-to-move and drag-and-drop for one board element. Hooks:
   flip()          is the board turned around?
   pieceAt(i)      the piece on square i (for the dragged ghost)
   canPick(i)      may the player pick up the piece on square i right now?
   selected()      the selected square, or -1
   select(i)       select square i and redraw;  deselect() clear it and redraw
   tap(i)          a plain tap on square i (move to it, or change the selection)
   drop(from,to)   a piece was dragged from one square to another: play it and return true, or return false
   redraw()        redraw the board (used when a drag is dropped somewhere it can't go)                     */
function boardInput(board,h){let drag=null;
  board.addEventListener('pointerdown',e=>{if(e.button>0)return;const el=e.target.closest('.sq');if(!el)return;const i=+el.dataset.i;
    if(h.canPick(i)){e.preventDefault();const was=h.selected()===i;if(!was)h.select(i);
      drag={i,was,x:e.clientX,y:e.clientY,id:e.pointerId,ghost:null};try{board.setPointerCapture(e.pointerId)}catch(_){}}
    else h.tap(i)});
  board.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;
    if(!drag.ghost){if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return;const sz=board.clientWidth/8*1.12,src=board.querySelector(`[data-i="${drag.i}"] .pc`);if(src)src.style.opacity='.3';
      const g=document.createElement('div');g.className='dragp';g.style.width=g.style.height=sz+'px';g.innerHTML=pieceSvg(h.pieceAt(drag.i));document.body.appendChild(g);drag.ghost=g;drag.sz=sz}
    drag.ghost.style.transform=`translate(${e.clientX-drag.sz/2}px,${e.clientY-drag.sz*.62}px)`;
    const t=squareAt(board,e.clientX,e.clientY,h.flip());if(t!==drag.hov){board.querySelectorAll('.hov').forEach(x=>x.classList.remove('hov'));if(t!==null){const q=board.querySelector(`[data-i="${t}"]`);if(q)q.classList.add('hov')}drag.hov=t}});
  const end=(e,cancel)=>{if(!drag||e.pointerId!==drag.id)return;const d=drag;drag=null;
    if(d.ghost){d.ghost.remove();const t=cancel?null:squareAt(board,e.clientX,e.clientY,h.flip());
      if(t!==null&&t!==d.i&&h.drop(d.i,t))return;h.redraw();return}
    if(d.was)h.deselect()};
  board.addEventListener('pointerup',e=>end(e));board.addEventListener('pointercancel',e=>end(e,true));
  board.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.closest('.sq')){e.preventDefault();h.tap(+e.target.closest('.sq').dataset.i)}})}
