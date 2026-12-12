import asyncio,sys,json,time
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)));from h import *
now=int(time.time()*1000)
SEED={'admins/a':{}}
names=['Alice','Bob_K','Casey','Newbie','Dana','Eli','Finn','Gus','Hank','Ivy','Jo','Kai']
for i,n in enumerate(names):
    uid='a' if i==0 else 'u%d'%i
    SEED['users/'+uid]={'username':n,'uname':n.lower(),'avatar':'n','rating':[400,380,900,150,150,210,150,300,150,170,150,520][i],'rated':[12,7,30,0,2,3,0,6,1,4,0,9][i],'peak':0,'created':now,'lastSeen':now-9e6}
SEED['users/u3']['banned']=True
INIT="""(()=>{const BC=window.BroadcastChannel;window.BroadcastChannel=function(n){return new BC(n==='cchs-tab'?n+'-x':n)};})();"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch();errs=[]
        ctx=await b.new_context(viewport={'width':1366,'height':657});await setup(ctx);await ctx.add_init_script(INIT)
        A=await ctx.new_page();watch(A,'A',errs)
        await A.goto('http://localhost:8765/');await A.evaluate('s=>{localStorage.clear();localStorage.setItem("mockdb",s)}',json.dumps(SEED))
        await A.goto('http://localhost:8765/?uid=a#leaderboard');await A.wait_for_timeout(1500)
        print(await A.eval_on_selector_all('#leaderPage .lrow','e=>e.map(x=>x.querySelector(".rk").textContent+" "+x.querySelector(".nm b").textContent+" "+x.querySelector(".rt").textContent)'))
        print('tab label:',await A.text_content('#lbScope [data-s=all]'),'| bot rows:',await A.evaluate("document.querySelectorAll('.lrow.bot').length"))
        await A.screenshot(path='/tmp/lb2.png',full_page=True)
        print('\n'.join(e for e in errs if 'clean-up' not in e));await b.close()
asyncio.run(main())
