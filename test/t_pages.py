import asyncio,sys,json,time
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)));from h import *
now=int(time.time()*1000)
def g(i,bot,res):return {'id':i,'date':now-int(i[1:])*60000,'mode':'cpu','botId':bot,'me':'w','result':res,'reason':'Checkmate.','tc':'5 min','n':40,'moves':'e4 e5 Nf3 Nc6','rated':True,'delta':12,'ratingAfter':400+int(i[1:])}
SEED={'users/a':{'username':'Alice','uname':'alice','avatar':'q','rating':640,'rated':32,'peak':650,'created':now,'lastSeen':now,'rushBest':6,'dailyBest':3},'admins/a':{}}
for i in range(25): SEED['users/a/games/g%d'%i]=g('g%d'%i,['wally','grab','eddie'][i%3],['win','loss','draw'][i%3])
for i in range(12):
    u='f%d'%i;SEED['users/'+u]={'username':'Friend%d'%i,'uname':'friend%d'%i,'avatar':'n','rating':200+i*30,'rated':i,'peak':300,'created':now,'lastSeen':now-i*3e6}
    SEED['friendships/'+('a_'+u if 'a'<u else u+'_a')]={'users':['a',u],'from':'a','to':u,'status':'friends','names':{'a':'Alice',u:'Friend%d'%i},'created':now}
INIT="""(()=>{const BC=window.BroadcastChannel;window.BroadcastChannel=function(n){return new BC(n==='cchs-tab'?n+'-x':n)};})();"""
W=int(sys.argv[1]) if len(sys.argv)>1 else 1366;H=int(sys.argv[2]) if len(sys.argv)>2 else 657
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch();errs=[]
        ctx=await b.new_context(viewport={'width':W,'height':H});await setup(ctx);await ctx.add_init_script(INIT)
        A=await ctx.new_page();watch(A,'A',errs)
        await A.goto('http://localhost:8765/');await A.evaluate('s=>{localStorage.clear();localStorage.setItem("mockdb",s)}',json.dumps(SEED))
        for v in ['profile','friends','u-f3']:
            await A.goto(f'http://localhost:8765/?uid=a#{v}');await A.wait_for_timeout(1500)
            h=await A.evaluate('document.documentElement.scrollHeight');print(v,'page height',h)
            await A.screenshot(path=f'/tmp/pg_{v}_{W}.png',full_page=True)
        print('\n'.join(e for e in errs if 'clean-up' not in e));await b.close()
asyncio.run(main())
