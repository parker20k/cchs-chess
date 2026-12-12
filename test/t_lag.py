import asyncio,sys,json,time
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)));from h import *
now=int(time.time()*1000)
SEED={'users/a':{'username':'Alice','uname':'alice','avatar':'q','rating':400,'rated':12,'peak':420,'created':now,'lastSeen':now},
 'users/b':{'username':'Bob_K','uname':'bob_k','avatar':'r','rating':380,'rated':7,'peak':390,'created':now,'lastSeen':now},
 'usernames/alice':{'uid':'a'},'usernames/bob_k':{'uid':'b'},
 'friendships/a_b':{'users':['a','b'],'from':'a','to':'b','status':'friends','names':{'a':'Alice','b':'Bob_K'},'created':now}}
INIT="""(()=>{const BC=window.BroadcastChannel;window.BroadcastChannel=function(n){return new BC(n==='cchs-tab'?n+'-'+(new URLSearchParams(location.search).get('dev')||''):n)};})();"""
async def mv(pg,f,t):
    await pg.click(f'#board [aria-label^="{f}"]');await pg.click(f'#board [aria-label^="{t}"]');await pg.wait_for_timeout(600)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch();errs=[]
        ctx=await b.new_context(viewport={'width':1366,'height':657});await setup(ctx);await ctx.add_init_script(INIT)
        A=await ctx.new_page();watch(A,'A',errs)
        await A.goto('http://localhost:8765/');await A.evaluate('s=>{localStorage.clear();localStorage.setItem("mockdb",s)}',json.dumps(SEED))
        await A.goto('http://localhost:8765/?uid=a&dev=1');await A.wait_for_timeout(1200)
        B=await ctx.new_page();watch(B,'B',errs);await B.goto('http://localhost:8765/?uid=b&dev=2');await B.wait_for_timeout(1200)
        await A.evaluate("challengeFriend('b')");await A.wait_for_timeout(300);await A.select_option('#ngTc','1');await A.click('#ngColor [data-v=w]');await A.click('#ngGo');await A.wait_for_timeout(800)
        await B.click('#invYes');await A.wait_for_timeout(1500)
        await mv(A,'e2','e4');await mv(B,'e7','e5');await mv(A,'g1','f3');await A.wait_for_timeout(800)
        # Bob's turn. Bob really has 20s; Alice's laggy view thinks Bob has 1s.
        await B.evaluate('G.clock.b=20000;G.ts=Date.now()');await A.evaluate('G.clock.b=1000;G.ts=Date.now()')
        t0=time.time()
        while time.time()-t0<40:
            sa=await A.text_content('#status');sb=await B.text_content('#status')
            if 'win' in sa.lower() or 'win' in sb.lower(): break
            await A.wait_for_timeout(1000)
        el=time.time()-t0
        db=json.loads(await A.evaluate('localStorage.getItem("mockdb")'));g=[v for k,v in db.items() if k.startswith('games/')][0]
        print('ended after %.0fs (Bob really had 20s): A="%s" | B="%s"'%(el,await A.text_content('#endD'),await B.text_content('#endD')))
        print('result in db:',g['result'],'hb:',{k:v['n'] for k,v in (g.get('hb') or {}).items()})
        print('\n'.join(e for e in errs if 'clean-up' not in e));await b.close()
asyncio.run(main())
