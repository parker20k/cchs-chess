import asyncio,sys,json,time
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)));from h import *
now=int(time.time()*1000)
SEED={'users/a':{'username':'Alice','uname':'alice','avatar':'q','rating':400,'rated':12,'peak':420,'created':now,'lastSeen':now},
 'users/b':{'username':'Bob_K','uname':'bob_k','avatar':'r','rating':380,'rated':7,'peak':390,'created':now,'lastSeen':now},
 'usernames/alice':{'uid':'a'},'usernames/bob_k':{'uid':'b'},
 'friendships/a_b':{'users':['a','b'],'from':'a','to':'b','status':'friends','names':{'a':'Alice','b':'Bob_K'},'created':now}}
INIT="""(()=>{const BC=window.BroadcastChannel;window.BroadcastChannel=function(n){return new BC(n==='cchs-tab'?n+'-'+(new URLSearchParams(location.search).get('dev')||''):n)};})();"""
async def mv(pg,f,t):
    await pg.click(f'#board [aria-label^="{f}"]');await pg.click(f'#board [aria-label^="{t}"]');await pg.wait_for_timeout(500)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch();errs=[]
        ctx=await b.new_context(viewport={'width':1366,'height':657});await setup(ctx);await ctx.add_init_script(INIT)
        A=await ctx.new_page();watch(A,'A',errs)
        await A.goto('http://localhost:8765/');await A.evaluate('s=>{localStorage.clear();localStorage.setItem("mockdb",s)}',json.dumps(SEED))
        await A.goto('http://localhost:8765/?uid=a&dev=1');await A.wait_for_timeout(1200)
        await A.click('#bNew');await A.click('#ngTabs [data-m=cpu]');await A.click('#ngBots [data-b="3"]');await A.click('#ngColor [data-v=w]');await A.click('#ngRated [data-v="1"]');await A.select_option('#ngTc','5');await A.click('#ngGo');await A.wait_for_timeout(300)
        await mv(A,'e2','e4');await A.wait_for_timeout(2500);await mv(A,'d2','d4');await A.wait_for_timeout(2500)
        before=await A.evaluate('G.sans.join(" ")');clk=await A.evaluate('[Game.left("w"),Game.left("b")].map(Math.round)')
        await A.wait_for_timeout(5500)
        B=await ctx.new_page();watch(B,'B',errs);await B.goto('http://localhost:8765/?uid=b&dev=2#friends');await B.wait_for_timeout(2500)
        print('B sees Alice as:',await B.eval_on_selector_all('#friendsPage .fr small','e=>e.map(x=>x.textContent)'))
        await B.evaluate("challengeFriend('a')");await B.wait_for_timeout(300);await B.select_option('#ngTc','5');await B.click('#ngGo');await B.wait_for_timeout(900)
        await A.click('#invYes');await A.wait_for_timeout(1500)
        print('A now:',await A.evaluate('G.mode'),'| toasts:',await A.evaluate("[...document.querySelectorAll('#toasts .toast')].map(t=>t.textContent).join(' / ')"))
        print('games recorded so far:',await A.evaluate("Object.keys(JSON.parse(localStorage.mockdb)).filter(k=>k.startsWith('users/a/games/')).length"))
        await A.click('#bResign');await A.wait_for_timeout(400)
        if not await A.evaluate('!!over'): await A.click('#bResign')
        await A.wait_for_timeout(1200)
        if await A.is_visible('#endView'): await A.click('#endView')
        await A.wait_for_timeout(300)
        print('resume box:',await A.is_visible('#bResume'),await A.text_content('#pausedBox'))
        await A.click('#bResume');await A.wait_for_timeout(800)
        after=await A.evaluate('G.sans.join(" ")');clk2=await A.evaluate('[Game.left("w"),Game.left("b")].map(Math.round)')
        print('resumed same game:',before==after,before,'| clocks before',clk,'after',clk2,'| mode',await A.evaluate('G.mode+" rated="+G.rated'))
        # pause again via a new challenge, then start a new bot game -> forfeit
        await B.wait_for_timeout(500)
        await A.evaluate("Paused.save()");await A.evaluate("Game.start({mode:'cpu',bot:0,color:'w',rated:false,tc:'none',inc:false})")
        await A.click('#bNew');await A.wait_for_timeout(300);print('note:',await A.text_content('#ngNote'))
        await A.click('#ngGo');await A.wait_for_timeout(1500)
        db=json.loads(await A.evaluate('localStorage.mockdb'));gs=[v for k,v in db.items() if k.startswith('users/a/games/')]
        print('recorded:',[(g['mode'],g['result'],g['reason']) for g in gs],'paused left:',await A.evaluate("localStorage.getItem('cc.paused')"))
        print('\n'.join(e for e in errs if 'clean-up' not in e));await b.close()
asyncio.run(main())
