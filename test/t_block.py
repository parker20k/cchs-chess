import asyncio,json,time,sys
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from h import *
now=time.time()*1000
U=lambda n,**k:{'username':n,'uname':n.lower(),'avatar':'q','rating':400,'rated':3,'peak':400,'created':now,'lastSeen':now,**k}
SEED={'users/x':{'username':'Old','uname':'old','avatar':'q','rating':900,'rated':3,'peak':900,'created':now,'lastSeen':now,'banned':True},'users/p':U('Parker'),'users/k':U('Kid'),'usernames/kid':{'uid':'k'},'usernames/parker':{'uid':'p'},'admins/p':{}}
async def main():
  async with async_playwright() as pw:
    br=await pw.chromium.launch();ctx=await br.new_context(viewport={'width':1300,'height':850});await setup(ctx);errs=[]
    P=await ctx.new_page();watch(P,'P',errs)
    await P.goto('http://localhost:8765/');await P.evaluate('s=>{localStorage.clear();localStorage.setItem("mockdb",s)}',json.dumps(SEED))
    await P.goto('http://localhost:8765/');await P.wait_for_timeout(1500)
    print('guest gate:',await P.is_visible('#gateOv'),'|',await P.inner_text('#gateT'));await P.screenshot(path='/tmp/gate_guest.png')
    await P.goto('http://localhost:8765/?uid=k');await P.wait_for_timeout(1500)
    print('kid normal gate visible:',await P.is_visible('#gateOv'))
    await P.goto('http://localhost:8765/?uid=p&email=pknoettgen@gmail.com');await P.wait_for_timeout(1500);await P.click('#tabAdmin');await P.wait_for_timeout(400)
    await P.fill('#aq','kid');await P.click('#aform .pri');await P.wait_for_timeout(800)
    await P.click('[data-block=k]');await P.click('[data-block=k]');await P.wait_for_timeout(900)
    await P.wait_for_timeout(500);print('blocked list:',(await P.inner_text('#ablk')).replace(chr(10),' | '))
    print('db blocked:',await P.evaluate('JSON.parse(localStorage.mockdb)["users/k"].blocked'),'| row:',(await P.inner_text('#ares')).split('\n')[1:3])
    await P.goto('http://localhost:8765/?uid=k');await P.wait_for_timeout(1800)
    print('kid blocked gate:',await P.is_visible('#gateOv'),'|',await P.inner_text('#gateT'));await P.screenshot(path='/tmp/gate_block.png')
    # live detection: unblock, load kid, then block from db and wait for 60s check
    await P.evaluate('()=>{const d=JSON.parse(localStorage.mockdb);d["users/k"].blocked=false;localStorage.setItem("mockdb",JSON.stringify(d))}')
    await P.goto('http://localhost:8765/?uid=k');await P.wait_for_timeout(1500);print('kid after unblock gate:',await P.is_visible('#gateOv'))
    await P.evaluate('()=>{const d=JSON.parse(localStorage.mockdb);d["users/k"].blocked=true;localStorage.setItem("mockdb",JSON.stringify(d))}')
    await P.wait_for_timeout(66000);print('kid live-blocked gate:',await P.is_visible('#gateOv'),await P.inner_text('#gateT'))
    await P.click('[data-gate=out]');await P.wait_for_timeout(600);print('after sign out:',await P.inner_text('#gateT'))
    await P.goto('http://localhost:8765/?uid=p&email=pknoettgen@gmail.com&dev=z');await P.wait_for_timeout(1500);await P.click('#tabAdmin');await P.wait_for_timeout(900)
    print('blocked list 2:',(await P.inner_text('#ablk')).replace(chr(10),' | '))
    await P.click('#ablk [data-block=k]');await P.click('#ablk [data-block=k]');await P.wait_for_timeout(900);print('after unblock list:',(await P.inner_text('#ablk')).replace(chr(10),' | '))
    await P.click('#tabLeaderboard') if await P.query_selector('#tabLeaderboard') else await P.goto('http://localhost:8765/?uid=p&email=pknoettgen@gmail.com&dev=z#leaderboard');await P.wait_for_timeout(1200)
    print('lb has Old:','Old' in await P.inner_text('#leaderPage'))
    await P.evaluate('()=>{const d=JSON.parse(localStorage.mockdb);d["users/x"].blocked=true;localStorage.setItem("mockdb",JSON.stringify(d))}')
    await P.click('#lbRefresh');await P.wait_for_timeout(900);print('lb has Old after block:','Old' in await P.inner_text('#leaderPage'))
    print('\n'.join(e for e in errs if 'favicon' not in e) or 'no errors');await br.close()
asyncio.run(main())
