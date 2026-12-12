import asyncio,sys,json
from playwright.async_api import async_playwright
import os
MOCK=os.path.join(os.path.dirname(os.path.abspath(__file__)),'mockfb')+os.sep
async def setup(ctx):
    async def fb(route):
        name={'firestore.js':'fs.js'}.get(route.request.url.split('/')[-1].replace('firebase-',''),route.request.url.split('/')[-1].replace('firebase-',''))
        await route.fulfill(path=MOCK+name,headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/javascript'})
    await ctx.route('https://www.gstatic.com/firebasejs/**',fb)
    await ctx.route('https://fonts.googleapis.com/**',lambda r:r.fulfill(body='',content_type='text/css'))
    await ctx.route('https://fonts.gstatic.com/**',lambda r:r.abort())
def watch(page,tag,errs):
    page.on('console',lambda m:errs.append(f'[{tag}] {m.type}: {m.text}') if m.type in('error','warning') else None)
    page.on('pageerror',lambda e:errs.append(f'[{tag}] PAGEERROR {e}'))
