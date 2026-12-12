import asyncio,sys,json,time
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)));from h import *
now=int(time.time()*1000)
SEED={'users/a':{'username':'Alice','uname':'alice','avatar':'q','rating':400,'rated':12,'peak':400,'created':now,'lastSeen':now,'rushBest':4},
 'users/b':{'username':'Bob','uname':'bob','avatar':'r','rating':380,'rated':7,'peak':390,'created':now,'lastSeen':now,'rushBest':11},
 'users/c':{'username':'Casey','uname':'casey','avatar':'n','rating':900,'rated':30,'peak':950,'created':now,'lastSeen':now}}
INIT="""(()=>{const BC=window.BroadcastChannel;window.BroadcastChannel=function(n){return new BC(n==='cchs-tab'?n+'-x':n)};})();"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch();errs=[]
        ctx=await b.new_context(viewport={'width':1366,'height':657});await setup(ctx);await ctx.add_init_script(INIT)
        A=await ctx.new_page();watch(A,'A',errs)
        await A.goto('http://localhost:8765/');await A.evaluate('s=>{localStorage.clear();localStorage.setItem("mockdb",s)}',json.dumps(SEED))
        await A.goto('http://localhost:8765/?uid=a#puzzles');await A.wait_for_timeout(1500)
        print('best shown:',await A.text_content('#pzPanel .best'))
        await A.evaluate('api.savePuzzle({rushBest:9})');await A.wait_for_timeout(300)
        await A.goto('http://localhost:8765/?uid=a#leaderboard');await A.wait_for_timeout(1200)
        await A.click('#lbKind [data-k=rush]');await A.wait_for_timeout(800)
        print(await A.eval_on_selector_all('#leaderPage .lrow','e=>e.map(x=>x.querySelector(".nm b").textContent+" "+x.querySelector(".rt").textContent)'))
        await A.screenshot(path='/tmp/pzlb.png')
        print('\n'.join(e for e in errs if 'clean-up' not in e));await b.close()
asyncio.run(main())
