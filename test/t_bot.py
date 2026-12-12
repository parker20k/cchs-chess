import asyncio,sys,json
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)));from h import *
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch();errs=[]
        ctx=await b.new_context(viewport={'width':1366,'height':657});await setup(ctx)
        pg=await ctx.new_page();watch(pg,'P',errs)
        await pg.goto('http://localhost:8765/');await pg.evaluate('localStorage.clear()');await pg.reload();await pg.wait_for_timeout(1200)
        await pg.click('#bNew');await pg.click('#ngBots [data-b="0"]');await pg.click('#ngRated [data-v="1"]');await pg.click('#ngGo');await pg.wait_for_timeout(300)
        print('sub:',await pg.text_content('#sub'))
        await pg.click('#board [aria-label^="e2"]');await pg.click('#board [aria-label^="e4"]');await pg.wait_for_timeout(2500)
        print('moves:',await pg.text_content('#moves'))
        await pg.click('#bNew');print('armed label:',await pg.text_content('#bNew'));await pg.click('#bNew');await pg.wait_for_timeout(500)
        print('popup open:',await pg.is_visible('#ngOv'));await pg.click('#ngCancel')
        hist=await pg.evaluate('JSON.parse(localStorage.getItem("cc.games")||"[]").map(g=>g.result+" "+g.reason+" "+g.delta)');print('history:',hist)
        print('status after leave:',await pg.text_content('#status'))
        await pg.click('#bNew');await pg.click('#ngTabs [data-m=friend]');await pg.wait_for_timeout(200);print('friend tab signed out:',await pg.text_content('#ngFriends'))
        await pg.click('#ngTabs [data-m=pvp]');await pg.click('#ngGo');await pg.wait_for_timeout(200);print('pvp sub:',await pg.text_content('#sub'))
        await pg.goto('http://localhost:8765/#profile');await pg.wait_for_timeout(500)
        await pg.click('#profilePage .gm summary');await pg.click('#profilePage [data-rv]');await pg.wait_for_function('RV&&RV.done',timeout=60000)
        print('review ok:',await pg.text_content('#rvTitle'),await pg.evaluate('RV.res.map(r=>r.cls).join(",")'))
        print('\n'.join(errs));await b.close()
asyncio.run(main())
