import asyncio,json,time,sys
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from h import *
now=time.time()*1000
U=lambda n,**k:{'username':n,'uname':n.lower(),'avatar':'q','rating':400,'rated':3,'peak':400,'created':now,'lastSeen':now,**k}
SEED={'users/p':U('Parker'),'users/b':U('BadName'),'usernames/badname':{'uid':'b'},'usernames/parker':{'uid':'p'},'admins/p':{}}
async def main():
  async with async_playwright() as pw:
    br=await pw.chromium.launch();ctx=await br.new_context(viewport={'width':1300,'height':850});await setup(ctx);errs=[]
    B=await ctx.new_page();watch(B,'B',errs)
    await B.goto('http://localhost:8765/');await B.evaluate('s=>{localStorage.clear();localStorage.setItem("mockdb",s)}',json.dumps(SEED))
    # b signs in -> email saved
    await B.goto(f'http://localhost:8765/?uid=b&email=jdoe27@usd224.com&dev=b#profile');await B.wait_for_timeout(1500)
    print('email doc',await B.evaluate('JSON.parse(localStorage.mockdb)["emails/b"]'))
    A=B
    await A.goto(f'http://localhost:8765/?uid=p&email=pknoettgen@gmail.com&dev=p');await A.wait_for_timeout(1500);await A.click('#tabAdmin');await A.wait_for_timeout(500)
    print('TXT',(await A.evaluate('document.body.innerText'))[:400].replace(chr(10),' / '), await A.evaluate('[net.uid,net.authKnown,TAB.active]'))
    await A.fill('#aq','jdoe');await A.click('#aform .pri');await A.wait_for_timeout(800)
    print('search by email:',(await A.inner_text('#ares'))[:200].replace('\n',' | '))
    await A.fill('#aq','bad');await A.click('#aform .pri');await A.wait_for_timeout(800)
    print('search by name has email:','jdoe27@usd224.com' in await A.inner_text('#ares'))
    await A.click('[data-setn=b]');await A.fill('.asetn input[type=text]','Mr_Clean');await A.check('.asetn input[type=checkbox]');await A.click('.asetn .pri');await A.wait_for_timeout(1000)
    db=await A.evaluate('JSON.parse(localStorage.mockdb)')
    print('user b',{k:db['users/b'].get(k) for k in('username','uname','nameLocked','forceRename')},'usernames:',[k for k in db if k.startswith('usernames/')])
    print('row:',(await A.inner_text('#ares'))[:160].replace('\n',' | '))
    await A.screenshot(path='/tmp/admin2.png')
    await A.goto('http://localhost:8765/?uid=p&email=pknoettgen@gmail.com&dev=p#u-b');await A.wait_for_timeout(1200)
    print('profile email:',await A.inner_text('#uEmail'))
    await B.goto(f'http://localhost:8765/?uid=b&email=jdoe27@usd224.com&dev=b2#profile');await B.wait_for_timeout(1500)
    print('b rename disabled:',await B.is_disabled('#pRename'),'|',await B.evaluate('document.querySelector("#pRename").nextElementSibling?.textContent'))
    await A.goto('http://localhost:8765/?uid=p&email=pknoettgen@gmail.com&dev=p3');await A.wait_for_timeout(1500);await A.click('#tabAdmin');await A.wait_for_timeout(500)
    await A.fill('#aq','mr');await A.click('#aform .pri');await A.wait_for_timeout(800);await A.click('[data-lock=b]');await A.wait_for_timeout(800)
    print('after unlock',await A.evaluate('JSON.parse(localStorage.mockdb)["users/b"].nameLocked'),'| button:',await A.inner_text('[data-lock=b]'))
    print('\n'.join(e for e in errs if 'favicon' not in e) or 'no errors');await br.close()
asyncio.run(main())
