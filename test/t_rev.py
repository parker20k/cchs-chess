import asyncio,sys,json
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)));from h import *
GAMES={'scholar':'e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#',
 'missmate':'e4 e5 Qh5 Nc6 Bc4 Nf6 Qf3 Bc5',
 'rookbish':'a4 e5 Ra3 Bxa3 bxa3 Nf6',
 'freepiece':'e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2 Nf3#',
 'longer':'d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7 Rc1 c6 Bd3 dxc4 Bxc4 Nd5 Bxe7 Qxe7 O-O Nxc3 Rxc3 e5 Qc2 exd4 exd4 Nf6 Re1 Qd6 Ne5 Be6 Bxe6 fxe6 Qb3 Qxd4 Qxb7 Qxe5'}
async def run(pg,name,sans):
    await pg.evaluate("s=>Review.open({id:'l_'+Math.random(),sans:s.split(' '),names:{w:'W',b:'B'},me:'w',result:'',back:'play'})",sans)
    await pg.wait_for_function('RV&&(RV.done||RV.err)',timeout=180000)
    return await pg.evaluate("({err:RV.err,ev:JSON.stringify(RV.ev),res:RV.res.map((r,i)=>RV.sans[i]+' '+r.cls+' | '+r.why),acc:['w','b'].map(c=>{const rs=RV.res.filter((r,i)=>RV.states[i].turn===c);return Math.round(rs.reduce((a,r)=>a+r.acc,0)/rs.length)})})")
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch();errs=[]
        ctx=await b.new_context(viewport={'width':1366,'height':657});await setup(ctx)
        pg=await ctx.new_page();watch(pg,'R',errs)
        await pg.goto('http://localhost:8765/');await pg.wait_for_timeout(1500)
        for k,v in [(k,GAMES[k]) for k in ['freepiece','rookbish']]:
            r=await run(pg,k,v);print('==',k,'acc',r['acc'],r['err'] or '');print('\n'.join(r['res']))
            if k=='longer':
                r2=await run(pg,k,v);print('deterministic:',r2['ev']==r['ev'])
                await pg.screenshot(path='/tmp/r_long.png')
        print('\n'.join(errs));await b.close()
asyncio.run(main())
