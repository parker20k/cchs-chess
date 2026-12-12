import asyncio,sys,json,time
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)));from h import *
SOLVE="""(async()=>{const P=PB.P;const u=P.moves[P.step];const m=legal(P.s).find(x=>uciOf(x)===u);PB.sel=m.from;PB.tap(m.to);return u})()"""
WRONG="""(()=>{const P=PB.P;const u=P.moves[P.step];const m=legal(P.s).find(x=>uciOf(x)!==u&&!(inCheck(make(P.s,x))&&!legal(make(P.s,x)).length));PB.sel=m.from;PB.tap(m.to);return uciOf(m)})()"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch();errs=[]
        ctx=await b.new_context(viewport={'width':1366,'height':657});await setup(ctx);await ctx.add_init_script("document.addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent='#gateOv{display:none!important}';document.head.appendChild(s)})")
        pg=await ctx.new_page();watch(pg,'P',errs)
        await pg.goto('http://localhost:8765/');await pg.evaluate('localStorage.clear()');await pg.goto('http://localhost:8765/#puzzles');await pg.wait_for_timeout(1200)
        await pg.screenshot(path='/tmp/pz_idle.png')
        await pg.click('#rushGo');await pg.wait_for_timeout(900)
        await pg.screenshot(path='/tmp/pz_run.png')
        for i in range(3):
            while True:
                await pg.evaluate(SOLVE);await pg.wait_for_timeout(450)
                if await pg.evaluate('PB.P.step===0||!PB.P.done&&PB.locked===false&&PB.P.step%2===1')==False: pass
                st=await pg.evaluate('({k:Rush.k,score:Rush.score,step:PB.P.step,done:PB.P.done,locked:PB.locked})')
                if st['score']>i: break
            await pg.wait_for_timeout(600)
        print('after 3 solves:',await pg.evaluate('({score:Rush.score,lives:Rush.lives,undos:Rush.undos,k:Rush.k})'))
        await pg.evaluate(WRONG);await pg.wait_for_timeout(300);print('after wrong:',await pg.evaluate('({lives:Rush.lives,undo:!!Rush.undo})'),await pg.is_enabled('#rushUndo'))
        await pg.screenshot(path='/tmp/pz_wrong.png')
        await pg.click('#rushUndo',force=True);await pg.wait_for_timeout(300);print('after undo:',await pg.evaluate('({lives:Rush.lives,undos:Rush.undos,locked:PB.locked})'))
        for j in range(3):
            await pg.evaluate(WRONG);await pg.wait_for_timeout(2700)
        print('after 3 wrong w/o undo:',await pg.evaluate('({state:Rush.state,score:Rush.score,why:Rush.why})'),'best saved:',await pg.evaluate("localStorage.getItem('cc.puzzle')"))
        await pg.screenshot(path='/tmp/pz_over.png')
        await pg.click('#pzTabs [data-m=daily]');await pg.wait_for_timeout(900)
        await pg.evaluate(WRONG);await pg.wait_for_timeout(1200)
        for k in range(6):
            if await pg.evaluate('PB.P.done'):break
            await pg.evaluate(SOLVE);await pg.wait_for_timeout(500)
        print('daily:',await pg.evaluate("localStorage.getItem('cc.puzzle')"),await pg.text_content('#pzPanel .status'))
        await pg.screenshot(path='/tmp/pz_daily.png')
        print('\n'.join(errs));await b.close()
asyncio.run(main())
