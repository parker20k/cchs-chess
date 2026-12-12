import asyncio,sys,json,time
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)));from h import *
now=int(time.time()*1000)
SEED={'users/a':{'username':'Alice','uname':'alice','avatar':'q','rating':400,'rated':12,'peak':420,'created':now,'lastSeen':now},
 'users/b':{'username':'Bob_K','uname':'bob_k','avatar':'r','rating':380,'rated':7,'peak':390,'created':now,'lastSeen':now},
 'users/c':{'username':'Casey','uname':'casey','avatar':'n','rating':900,'rated':30,'peak':950,'created':now,'lastSeen':now-9e6},
 'users/d':{'username':'Newbie','uname':'newbie','avatar':'p','rating':160,'rated':2,'peak':160,'created':now,'lastSeen':now},
 'usernames/alice':{'uid':'a'},'usernames/bob_k':{'uid':'b'},'usernames/casey':{'uid':'c'},'usernames/newbie':{'uid':'d'},
 'friendships/a_b':{'users':['a','b'],'from':'a','to':'b','status':'friends','names':{'a':'Alice','b':'Bob_K'},'created':now},
 'admins/a':{'ok':True}}
INIT="""(()=>{const BC=window.BroadcastChannel;window.BroadcastChannel=function(n){return new BC(n==='cchs-tab'?n+'-'+(new URLSearchParams(location.search).get('dev')||''):n)};})();"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch();errs=[]
        ctx=await b.new_context(viewport={'width':1366,'height':657});await setup(ctx);await ctx.add_init_script(INIT)
        A=await ctx.new_page();watch(A,'A',errs)
        await A.goto('http://localhost:8765/');await A.evaluate('s=>{localStorage.clear();localStorage.setItem("mockdb",s)}',json.dumps(SEED))
        await A.goto('http://localhost:8765/?uid=a&dev=1');await A.wait_for_timeout(1200)
        B=await ctx.new_page();watch(B,'B',errs)
        await B.goto('http://localhost:8765/?uid=b&dev=2');await B.wait_for_timeout(1200)
        print('A admin tab visible:',await A.is_visible('#tabAdmin'),' B:',await B.is_visible('#tabAdmin'))
        # leaderboard
        await A.click('.tab[data-v=leaderboard]');await A.wait_for_timeout(500);await A.screenshot(path='/tmp/l_lb.png',full_page=True)
        print('LB rows:',await A.eval_on_selector_all('#leaderPage a.lrow .nm b','e=>e.map(x=>x.textContent)'))
        # user profile of bob
        await A.goto('http://localhost:8765/?uid=a&dev=1#u-b');await A.wait_for_timeout(1200);await A.screenshot(path='/tmp/l_user.png',full_page=True)
        await A.click('#userPage [data-report]');await A.fill('#repWhy','test reason');await A.click('#repGo');await A.wait_for_timeout(300)
        await A.click('.tab[data-v=admin]');await A.wait_for_timeout(700);await A.screenshot(path='/tmp/l_admin.png',full_page=True)
        # challenge bob from A
        await A.click('.tab[data-v=friends]');await A.wait_for_timeout(400)
        await A.click('#friendsPage [data-ch=b]');await A.wait_for_timeout(300)
        await A.select_option('#ngTc','1');await A.click('#ngColor [data-v=w]');await A.screenshot(path='/tmp/l_ngf.png')
        await A.click('#ngGo');await A.wait_for_timeout(800)
        print('B invite visible:',await B.is_visible('#invOv'),await B.text_content('#invD'))
        await B.click('#invYes');await A.wait_for_timeout(1500)
        print('A status:',await A.text_content('#status'),'| B status:',await B.text_content('#status'))
        async def mv(pg,f,t):
            await pg.click(f'#board [aria-label^="{f}"]');await pg.click(f'#board [aria-label^="{t}"]');await pg.wait_for_timeout(600)
        await mv(A,'e2','e4');await mv(B,'e7','e5');await mv(A,'g1','f3');await A.wait_for_timeout(2500)
        print('clocks A:',await A.eval_on_selector_all('#v-play .clk','e=>e.map(x=>x.textContent)'),'B:',await B.eval_on_selector_all('#v-play .clk','e=>e.map(x=>x.textContent)'))
        # second device for alice: should spectate
        A2=await ctx.new_page();watch(A2,'A2',errs);await A2.goto('http://localhost:8765/?uid=a&dev=3');await A2.wait_for_timeout(1500)
        print('A2 spectator banner:',await A2.is_visible('#bSeat'),await A2.text_content('#status'))
        await A2.close()
        await A.screenshot(path='/tmp/l_game.png')
        # B lets time run out; A only claims after 10s past zero
        await A.wait_for_timeout(1000)
        await B.close()   # bob disappears
        t0=time.time()
        while time.time()-t0<80:
            st=await A.text_content('#status')
            if 'win' in st.lower() or 'draw' in st.lower(): break
            await A.wait_for_timeout(1000)
        print('A ended after %.0fs:'%(time.time()-t0),await A.text_content('#status'),await A.text_content('#endD'),await A.eval_on_selector_all('#v-play .clk','e=>e.map(x=>x.textContent)'))
        await A.wait_for_timeout(1500)
        db=json.loads(await A.evaluate('localStorage.getItem("mockdb")'))
        ga=[k for k in db if k.startswith('users/a/games/')];print('A history docs:',len(ga),'A rating',db['users/a']['rating'],'rated',db['users/a']['rated'])
        print('reports:',[v['reason'] for k,v in db.items() if k.startswith('reports/')])
        await A.screenshot(path='/tmp/l_end.png')
        print('\n'.join(errs))
        await b.close()
asyncio.run(main())
