/* CCHS Chess · pieces.js
   Board themes and piece sets. Standard, Merida and Chessnut come from piecesets.js (artists'
   files, used unchanged, credited in Settings). Classic is the original CCHS Chess set (100x100 box,
   coloured by the colour variables in site.css). */
const BOARDS=[
 {id:'eagles',name:'Eagles',lt:'#eef1f8',dk:'#3b57a8',f1:'#d0131c',f2:'#86070d'},
 {id:'walnut',name:'Walnut',lt:'#ecd3ae',dk:'#a8714a',f1:'#6e4126',f2:'#3f2213'},
 {id:'tourney',name:'Tournament',lt:'#eeeed2',dk:'#769656',f1:'#56663f',f2:'#2c3522'},
 {id:'marble',name:'Marble',lt:'#eeede9',dk:'#9aa4ae',f1:'#cfcac2',f2:'#7b776f'},
 {id:'ice',name:'Ice',lt:'#e3f1fb',dk:'#7ea8c9',f1:'#44698c',f2:'#1c3249'},
 {id:'midnight',name:'Midnight',lt:'#8f95b0',dk:'#3e4568',f1:'#2a2e46',f2:'#10121d'},
 {id:'candy',name:'Candy',lt:'#ffe4ef',dk:'#ee8db5',f1:'#cc5f90',f2:'#8a3260'}];
const SETS=[
 {id:'standard',name:'Standard',d:'The classic pieces from chess books and Wikipedia'},
 {id:'merida',name:'Merida',d:'Bold tournament pieces, easy to read'},
 {id:'chessnut',name:'Chessnut',d:'Smooth, modern and friendly'},
 {id:'classic',name:'Classic',d:'The original CCHS Chess set'}];
const CB='<path class="f" d="M24 82h52a4 4 0 0 1 4 4v4a3 3 0 0 1-3 3H23a3 3 0 0 1-3-3v-4a4 4 0 0 1 4-4z"/>';
const CLASSIC={p:'<path class="f" d="M41 56c0 10-6 18-10 26h38c-4-8-10-16-10-26z"/><path class="f" d="M38 50h24l-2 7H40z"/><circle class="f" cx="50" cy="37" r="13"/>'+CB,
    r:'<path class="f" d="M36 42h28l3 40H33z"/><path class="f" d="M29 17h9v7h7v-7h10v7h7v-7h9v18l-5 7H34l-5-7z"/>'+CB,
    b:'<path class="f" d="M41 58c0 10-6 18-9 24h36c-3-6-9-14-9-24z"/><path class="f" d="M37 52h26v7H37z"/><path class="f" d="M50 16c-12 11-15 24-11 36h22c4-12 1-25-11-36z"/><circle class="f" cx="50" cy="12" r="5"/><path class="x" d="M54 26l-8 13"/>'+CB,
    n:'<path class="f" d="M33 82c0-14 5-21 12-27-7 1-13 4-17 1-6-4-5-11 1-17l15-14c2-6 5-10 9-12l2 6c11 0 22 11 22 28 0 13-5 24-5 35z"/><circle class="x2" cx="46" cy="32" r="3"/><path class="x" d="M61 29c6 6 8 14 8 23"/>'+CB,
    q:'<path class="f" d="M40 64c0 7-5 13-8 18h36c-3-5-8-11-8-18z"/><path class="f" d="M36 58h28v7H36z"/><path class="f" d="M27 28l9 31h28l9-31-11 13-4-20-8 18-8-18-4 20z"/><circle class="f" cx="27" cy="25" r="4.5"/><circle class="f" cx="42" cy="18" r="4.5"/><circle class="f" cx="58" cy="18" r="4.5"/><circle class="f" cx="73" cy="25" r="4.5"/>'+CB,
    k:'<path class="f" d="M40 64c0 7-5 13-8 18h36c-3-5-8-11-8-18z"/><path class="f" d="M36 58h28v7H36z"/><path class="f" d="M50 28c-14 0-24 8-21 19l6 12h30l6-12c3-11-7-19-21-19z"/><path class="f" d="M46 5h8v7h7v8h-7v9h-8v-9h-7v-8h7z"/>'+CB};
const pieceSvg=(p,ps)=>{ps=ps||set.pieces;const c=isW(p)?'w':'b',art=PIECE_ART[ps];
  if(art)return`<svg class="pc ${c}" viewBox="${art.vb}" aria-hidden="true">${art.p[p]}</svg>`;
  return`<svg class="pc ${c}" viewBox="0 0 100 100" aria-hidden="true">${CLASSIC[p.toLowerCase()]}</svg>`};
const boardVars=b=>`--lt:${b.lt};--dk:${b.dk};--f1:${b.f1};--f2:${b.f2}`;
function applyLook(){const b=BOARDS.find(x=>x.id===set.board)||BOARDS[0];
  const d=$('pcDefs');if(d&&!d.dataset.done){d.insertAdjacentHTML('beforeend',PIECE_DEFS);d.dataset.done=1}
  document.documentElement.className='ps-'+set.pieces;document.documentElement.setAttribute('style',boardVars(b));
  document.querySelectorAll('.board').forEach(el=>el.classList.toggle('nocoords',!set.coords));}
