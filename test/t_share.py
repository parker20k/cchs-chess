import asyncio,sys,json,time
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)));from h import *
now=int(time.time()*1000)
SEED={'users/a':{'username':'Alice','uname':'alice','avatar':'q','rating':400,'rated':12,'peak':420,'created':now,'lastSeen':now},
 'users/b':{'username':'Bob_K','uname':'bob_k','avatar':'r','rating':380,'rated':7,'peak':390,'created':now,'lastSeen':now}}
INIT="""(()=>{const BC=window.BroadcastChannel;window.BroadcastChannel=function(n){return new BC(n==='cchs-tab'?n+'-'+(new URLSearchParams(location.search).get('dev')||''):n)};})();"""
O="{id:'g_T1',sans:'e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#'.split(' '),names:{w:'Alice',b:'Bob_K'},me:'w',result:'',back:'play'}"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch();errs=[]
        ctx=await b.new_context();await setup(ctx);await ctx.add_init_script(INIT)
        A=await ctx.new_page();watch(A,'A',errs)
        await A.goto('http://localhost:8765/');await A.evaluate('s=>{localStorage.clear();localStorage.setItem("mockdb",s)}',json.dumps(SEED))
        await A.goto('http://localhost:8765/?uid=a&dev=1');await A.wait_for_timeout(1200)
        await A.evaluate('o=>Review.open('+O+')',None);await A.wait_for_function('RV.done',timeout=60000);await A.wait_for_timeout(500)
        db=json.loads(await A.evaluate('localStorage.getItem("mockdb")'));print('saved review:','reviews/g_T1' in db,db.get('reviews/g_T1',{}).get('depth'))
        B=await ctx.new_page();watch(B,'B',errs);await B.goto('http://localhost:8765/?uid=b&dev=2');await B.wait_for_timeout(1200)
        await B.evaluate("localStorage.removeItem('cc.rv3.g_T1')")
        t=time.time();await B.evaluate('o=>Review.open('+O+')',None);await B.wait_for_function('RV.done',timeout=60000)
        print('B loaded in %.2fs shared=%s'%(time.time()-t,await B.evaluate('RV.shared')),await B.evaluate('RV.res.map(r=>r.cls).join(",")'))
        print('\n'.join(e for e in errs if 'clean-up' not in e));await b.close()
asyncio.run(main())
