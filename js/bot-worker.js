/* CCHS Chess · bot-worker.js
   Runs the bots off the main thread so the page never freezes while a bot thinks. */
importScripts('engine.js');
onmessage=e=>{const d=e.data,m=best(d.s,d.bot,d.sans,d.budget);postMessage(m?{from:m.from,to:m.to,promo:m.promo||null}:null)};
