import {clean} from '../src/mind.js'
export const platforms={
  bili:['search.bilibili.com','/all?keyword=',/^(?:www\.)?bilibili\.com$/,/^\/video\/(?:BV\w+|av\d+)/,'a[href*="/video/"] h3'],
  tieba:['tieba.baidu.com','/f?kw=',/^tieba\.baidu\.com$/,/^\/p\/\d+/,'a.j_th_tit'],
  douyin:['www.douyin.com','/search/',/^www\.douyin\.com$/,/^\/video\/\d+/,'a[href*="/video/"] [data-e2e="video-desc"]']
}
export async function extract(page,key,current=0){
  const [,,host,path,primary]=platforms[key]
  const rows=await page.evaluate(sel=>[sel,'a[href]'].map(q=>Array.from(document.querySelectorAll(q)).slice(0,400).map(n=>{
    const a=n.closest('a')
    return [a?.href,(n.title||n.innerText||a?.title||'').trim().slice(0,140)]
  })),primary)
  function parse(group){
    const found=new Map()
    for(const [url,title] of group){
      let u
      try{u=new URL(url)}catch{continue}
      const m=u.pathname.match(path)
      if(u.protocol!=='https:'||!host.test(u.hostname)||!m||!clean(title)||title.length<5)continue
      found.set(u.origin+m[0],title.replace(/\s+/g,' '))
    }
    return [...found].slice(0,12).map(([url,title])=>({url,title}))
  }
  const sets=rows.map(parse),alt=1-current
  // A fallback must recover two distinct, validated items before activation.
  const rule=!sets[current].length&&sets[alt].length>=2?alt:current
  return {items:sets[rule],rule}
}
export async function browse(key,topic,current){
  const {chromium}=await import('playwright-core')
  const [host,path]=platforms[key]
  const browser=await chromium.launch({...process.env.SOUL_BROWSER?{executablePath:process.env.SOUL_BROWSER}:{channel:process.platform==='win32'?'msedge':'chrome'},headless:true,chromiumSandbox:true})
  try{
    const ctx=await browser.newContext({serviceWorkers:'block',acceptDownloads:false})
    const page=await ctx.newPage()
    await ctx.route('**/*',r=>{
      const req=r.request(),u=new URL(req.url())
      if(u.protocol!=='https:'||u.port||!['GET','HEAD'].includes(req.method())||['image','media','font'].includes(req.resourceType()))return r.abort()
      if(req.isNavigationRequest()&&u.hostname!==host)return r.abort()
      return /(^|\.)(bilibili\.com|hdslb\.com|biliapi\.net|baidu\.com|bdstatic\.com|douyin\.com|douyinstatic\.com|byteimg\.com|bytedance\.com|douyincdn\.com)$/.test(u.hostname)?r.continue():r.abort()
    })
    const response=await page.goto('https://'+host+path+encodeURIComponent(topic),{timeout:20000,waitUntil:'domcontentloaded'})
    if(!response?.ok())throw Error('页面不可用')
    await page.waitForTimeout(4000)
    if(await page.locator('body').innerText({timeout:3000}).then(t=>/安全验证|请完成验证|登录后查看|请先登录|访问过于频繁/.test(t)))throw Error('需要人工验证')
    await page.mouse.wheel(0,680)
    await page.waitForTimeout(1300)
    return await extract(page,key,current)
  }finally{await browser.close()}
}
