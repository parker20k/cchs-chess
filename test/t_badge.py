import asyncio,sys,json,time
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)));from h import *
now=int(time.time()*1000)
def g(i,bot,res):return {'id':i,'date':now,'mode':'cpu','botId':bot,'me':'w','result':res,'reason':'Checkmate.','tc':'none','n':20,'moves':'e4 e5','rated':True}
SEED={'users/a':{'username':'Alice','uname':'alice','avatar':'q','rating':640,'rated':12,'peak':650,'created':now,'lastSeen':now,'rushBest':6,'dailyBest':3},
 'users/b':{'username':'Bob','uname':'bob','avatar':'r','rating':380,'rated':7,'peak':390,'created':now,'lastSeen':now,'rushBest':11},
 'users/a/games/g1':g('g1','wally','win'),'users/a/games/g2':g('g2','goose','win'),'users/a/games/g3':g('g3','bob','loss')}
INIT="""(()=>{const BC=window.BroadcastChannel;window.BroadcastChannel=function(n){return new BC(n==='cchs-tab'?n+'-x':n)};})();"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch();errs=[]
        ctx=await b.new_context(viewport={'width':1366,'height':657});await setup(ctx);await ctx.add_init_script(INIT)
        A=await ctx.new_page();watch(A,'A',errs)
        await A.goto('http://localhost:8765/');await A.evaluate('s=>{localStorage.clear();localStorage.setItem("mockdb",s)}',json.dumps(SEED))
        await A.goto('http://localhost:8765/?uid=a#profile');await A.wait_for_timeout(1800)
        print('earned:',await A.evaluate('Badge.earned(Badge.mine()).map(b=>b.id).join(",")'))
        print('toasts on first load:',await A.evaluate("document.querySelectorAll('#toasts .tbadge').length"))
        await A.evaluate("document.querySelector('#profilePage h2 + .badges, #profilePage .badges').scrollIntoView()")
        await A.screenshot(path='/tmp/bd_profile.png')
        await A.evaluate('api.savePuzzle({rushBest:7})');await A.evaluate('Badge.check()');await A.wait_for_timeout(900)
        print('toast after rush 7:',await A.evaluate("[...document.querySelectorAll('#toasts .tbadge b')].map(x=>x.textContent)"))
        await A.screenshot(path='/tmp/bd_toast.png')
        await A.goto('http://localhost:8765/?uid=a#leaderboard');await A.wait_for_timeout(1200);await A.screenshot(path='/tmp/bd_lb.png',clip={'x':150,'y':180,'width':1100,'height':300})
        await A.goto('http://localhost:8765/?uid=a#u-b');await A.wait_for_timeout(1200);print('bob shelf earned:',await A.evaluate("document.querySelectorAll('#userPage .bdg:not(.off)').length"))
        print('\n'.join(e for e in errs if 'clean-up' not in e));await b.close()
asyncio.run(main())
