import asyncio,json,time,sys
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from h import *
now=time.time()*1000
U=lambda n:{'username':n,'uname':n.lower(),'avatar':'q','rating':400,'rated':0,'peak':400,'created':now,'lastSeen':now}
SEED={'users/a':U('Alice'),'users/b':U('Bob'),'users/p':U('Parker'),'admins/p':{}}
async def main():
  async with async_playwright() as p:
    br=await p.chromium.launch();ctx=await br.new_context();await setup(ctx);errs=[]
    pg=await ctx.new_page();watch(pg,'x',errs)
    await pg.goto('http://localhost:8765/');await pg.evaluate('s=>{localStorage.clear();localStorage.setItem("mockdb",s)}',json.dumps(SEED))
    for uid,email,want in [('a','alice@usd224.com',True),('b','bob@gmail.com',False),('p','pknoettgen@gmail.com',True),('a','ALICE@USD224.COM',True),('b','bob@usd224.com.evil.net',False)]:
      await pg.goto(f'http://localhost:8765/?uid={uid}&email={email}&dev={uid}{time.time()}#profile');await pg.wait_for_timeout(1500)
      st=await pg.evaluate('({uid:net.uid,out:!!window.__signedOut,toast:(document.querySelector(".toast")||{}).textContent||""})')
      ok=(st['uid']==uid)==want and st['out']==(not want)
      print('PASS' if ok else 'FAIL',email,st)
    print('\n'.join(e for e in errs if 'favicon' not in e) or 'no errors');await br.close()
asyncio.run(main())
