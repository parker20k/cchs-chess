import asyncio,sys
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)));from h import *
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch();errs=[]
        ctx=await b.new_context(viewport={'width':1366,'height':657});await setup(ctx);await ctx.add_init_script("document.addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent='#gateOv{display:none!important}';document.head.appendChild(s)})")
        pg=await ctx.new_page();watch(pg,'A',errs)
        await pg.goto('http://localhost:8765/');await pg.wait_for_timeout(1500)
        await pg.screenshot(path='/tmp/s_play.png')
        print('scrollH',await pg.evaluate('document.documentElement.scrollHeight'),'play bottom',await pg.evaluate("document.querySelector('.play').getBoundingClientRect().bottom"))
        await pg.click('#bNew');await pg.wait_for_timeout(300);await pg.screenshot(path='/tmp/s_ng.png')
        for h in['leaderboard','profile','friends','settings']:
            await pg.goto('http://localhost:8765/#'+h);await pg.wait_for_timeout(400);await pg.screenshot(path=f'/tmp/s_{h}.png',full_page=True)
        print('\n'.join(errs))
        await b.close()
asyncio.run(main())
