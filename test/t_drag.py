import asyncio,sys
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)));from h import *
async def center(pg,bid,sq):
    return await pg.evaluate("([b,s])=>{const r=document.querySelector(`#${b} [aria-label^='${s}']`).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}",[bid,sq])
async def drag(pg,bid,a,b):
    x1,y1=await center(pg,bid,a);x2,y2=await center(pg,bid,b)
    await pg.mouse.move(x1,y1);await pg.mouse.down();await pg.mouse.move((x1+x2)/2,(y1+y2)/2,steps=5);await pg.mouse.move(x2,y2,steps=5);await pg.mouse.up()
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch();errs=[]
        ctx=await b.new_context(viewport={'width':1366,'height':657});await setup(ctx)
        pg=await ctx.new_page();watch(pg,'P',errs)
        await pg.goto('http://localhost:8765/');await pg.evaluate('localStorage.clear()');await pg.reload();await pg.wait_for_timeout(1200)
        await drag(pg,'board','e2','e4');await pg.wait_for_timeout(2500);print('play moves:',await pg.text_content('#moves'))
        await pg.goto('http://localhost:8765/#puzzles');await pg.wait_for_timeout(800);await pg.click('#rushGo');await pg.wait_for_timeout(900)
        u=await pg.evaluate('PB.P.moves[PB.P.step]');await drag(pg,'pzBoard',u[:2],u[2:4]);await pg.wait_for_timeout(500)
        print('puzzle drag:',u,await pg.evaluate('({step:PB.P.step,score:Rush.score,lives:Rush.lives})'))
        # animation check: capture an animation is running right after opponent move
        await pg.wait_for_timeout(1000);await pg.evaluate("(()=>{window.__an=0;const o=Element.prototype.animate;Element.prototype.animate=function(...a){window.__an++;return o.apply(this,a)};return 1})()")
        u=await pg.evaluate('PB.P.moves[PB.P.step]');await pg.click(f"#pzBoard [aria-label^='{u[:2]}']");await pg.click(f"#pzBoard [aria-label^='{u[2:4]}']");await pg.wait_for_timeout(900)
        print('animations after click-move + reply:',await pg.evaluate('window.__an'))
        print('\n'.join(errs));await b.close()
asyncio.run(main())
