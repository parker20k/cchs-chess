import asyncio,sys,json,time
sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)));from h import *
now=int(time.time()*1000)
g=lambda i,gid:{'id':i,'date':now-i.__len__()*1000,'mode':'online','me':'w','winner':'w','result':'win','reason':'On time.','tc':'5 min','n':3,'moves':'e4 e5 Nf3','rated':True,'opp':'Bob_K','oppUid':'b','gid':gid,'delta':12,'ratingAfter':412}
SEED={'users/a':{'username':'Alice','uname':'alice','avatar':'q','rating':400,'rated':12,'peak':420,'created':now,'lastSeen':now,'renamedAt':now-40*864e5},
 'users/b':{'username':'Bob_K','uname':'bob_k','avatar':'r','rating':380,'rated':7,'peak':390,'created':now,'lastSeen':now,'forceRename':True},
 'usernames/alice':{'uid':'a'},'usernames/bob_k':{'uid':'b'},
 'users/a/games/x1':g('x1','G1'),'users/a/games/x2':g('x2','G1'),'users/a/games/x3':g('x3','G2'),'admins/a':{}}
INIT="""(()=>{const BC=window.BroadcastChannel;window.BroadcastChannel=function(n){return new BC(n==='cchs-tab'?n+'-'+(new URLSearchParams(location.search).get('dev')||''):n)};})();"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch();errs=[]
        ctx=await b.new_context(viewport={'width':1280,'height':600});await setup(ctx);await ctx.add_init_script("document.addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent='#gateOv{display:none!important}';document.head.appendChild(s)})");await ctx.add_init_script(INIT)
        A=await ctx.new_page();watch(A,'A',errs)
        await A.goto('http://localhost:8765/');await A.evaluate('s=>{localStorage.clear();localStorage.setItem("mockdb",s)}',json.dumps(SEED))
        await A.goto('http://localhost:8765/?uid=a&dev=1#profile');await A.wait_for_timeout(1800)
        db=json.loads(await A.evaluate('localStorage.getItem("mockdb")'))
        print('dedupe left:',sorted(k for k in db if k.startswith('users/a/games/')))
        print('history rows:',await A.eval_on_selector_all('#profilePage .gm','e=>e.length'))
        await A.screenshot(path='/tmp/m_profile.png',full_page=True)
        # rename
        await A.click('#pRename');await A.fill('#unameIn','Alice_New');await A.wait_for_timeout(600);print('rename msg:',await A.text_content('#unameMsg'))
        await A.fill('#unameIn','b1tch_x');await A.wait_for_timeout(300);print('filter msg:',await A.text_content('#unameMsg'))
        await A.fill('#unameIn','Alice_New');await A.wait_for_timeout(600);await A.click('#unameGo');await A.wait_for_timeout(500)
        db=json.loads(await A.evaluate('localStorage.getItem("mockdb")'))
        print('after rename:',db['users/a']['username'],'alice' in str([k for k in db if k.startswith('usernames/')]),[k for k in db if k.startswith('usernames/')])
        print('rename button now:',await A.is_disabled('#pRename'),await A.text_content('#profilePage .me .note'))
        # play page layout at 1280x600
        await A.click('.tab[data-v=play]');await A.wait_for_timeout(300);await A.screenshot(path='/tmp/m_1280.png')
        print('1280x600 play bottom:',await A.evaluate("Math.round(document.querySelector('.play').getBoundingClientRect().bottom)"))
        # tab lock: second tab, same device
        A2=await ctx.new_page();watch(A2,'A2',errs);await A2.goto('http://localhost:8765/?uid=a&dev=1');await A2.wait_for_timeout(900)
        print('second tab overlay:',await A2.is_visible('#tabOv'))
        await A2.click('#tabUse');await A2.wait_for_timeout(1200)
        print('after Use here: first overlay',await A.is_visible('#tabOv'),' second overlay',await A2.is_visible('#tabOv'))
        await A.close()
        # Bob must rename (forced)
        B=await ctx.new_page();watch(B,'B',errs);await B.goto('http://localhost:8765/?uid=b&dev=2');await B.wait_for_timeout(1500)
        print('bob forced dialog:',await B.is_visible('#nameOv'),await B.text_content('#unameT'))
        # admin: force rename + ban bob
        await A2.goto('http://localhost:8765/?uid=a&dev=1#admin');await A2.wait_for_timeout(1200)
        await A2.fill('#aq','bob');await A2.click('#aform button');await A2.wait_for_timeout(400)
        await A2.click('#ares [data-block]');await A2.click('#ares [data-block]');await A2.wait_for_timeout(500)
        db=json.loads(await A2.evaluate('localStorage.getItem("mockdb")'));print('bob blocked:',db['users/b'].get('blocked'))
        await A2.fill('#aq','bob');await A2.click('#aform button');await A2.wait_for_timeout(400)
        await A2.click('#ares [data-rn]');await A2.click('#ares [data-rn]');await A2.wait_for_timeout(600)
        db=json.loads(await A2.evaluate('localStorage.getItem("mockdb")'));print('bob now:',db['users/b']['username'],[k for k in db if k.startswith('usernames/')])
        # mobile
        M=await b.new_page(viewport={'width':390,'height':844});await setup(M.context);await M.add_init_script("document.addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent='#gateOv{display:none!important}';document.head.appendChild(s)})");watch(M,'M',errs)
        await M.goto('http://localhost:8765/');await M.wait_for_timeout(1200);await M.screenshot(path='/tmp/m_phone.png')
        await M.click('#bNew');await M.wait_for_timeout(300);await M.screenshot(path='/tmp/m_phone_ng.png')
        print('\n'.join(e for e in errs if 'history clean-up' not in e))
        await b.close()
asyncio.run(main())
