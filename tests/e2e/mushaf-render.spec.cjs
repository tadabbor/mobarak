const {test,expect}=require('@playwright/test');
const fs=require('node:fs');
const meta=JSON.parse(fs.readFileSync('public/data/meta.json','utf8'));
const surahs=Array.from({length:114},(_,i)=>JSON.parse(fs.readFileSync(`public/data/surah/${i+1}.json`,'utf8')));
// Exercise the actual virtualized reader: a data-only test cannot catch a
// missing SurahBand, unloaded page, dropped word, or clipped reading line.
for(let start=1;start<=604;start+=30){
 const end=Math.min(604,start+29);
 test(`mushaf renders every word and surah heading on pages ${start}-${end}`,async({page})=>{
  test.setTimeout(180000);
  await page.addInitScript(()=>{localStorage.setItem('mubarak.ui-language.v1','fa');localStorage.setItem('mushaf.showTrans','false')});
  await page.goto(`/p/${start}`,{waitUntil:'domcontentloaded'});
  for(let number=start;number<=end;number++){
   const section=page.locator(`[data-mushaf-page="${number}"]`);
   await section.evaluate(el=>{const scroll=el.closest('[data-reading-scroll]');scroll.scrollTop=el.offsetTop;scroll.dispatchEvent(new Event('scroll'))});
   const words=section.locator('[data-surah][data-ayah][data-pos]');
   const expected=meta.pages[number-1].flatMap(seg=>surahs[seg.s-1].v.filter(v=>v.n>=seg.f&&v.n<=seg.t).flatMap(v=>v.w.map((_,i)=>`${seg.s}:${v.n}:${i+1}`)));
   await expect(words).toHaveCount(expected.length);
   expect(await words.evaluateAll(nodes=>nodes.map(el=>`${el.dataset.surah}:${el.dataset.ayah}:${el.dataset.pos}`)),`page ${number}: ordered word coverage`).toEqual(expected);
   const starts=meta.pages[number-1].filter(seg=>seg.f===1);
   await expect(section.locator('.surah-band')).toHaveCount(starts.length);
   for(const seg of starts)await expect(section.locator('.band-title').filter({hasText:meta.surahs[seg.s-1].ar})).toBeVisible();
   await expect(section.locator('.bismillah-line')).toHaveCount(starts.filter(seg=>meta.surahs[seg.s-1].b).length);
   await page.evaluate(()=>document.fonts.ready);
   await assertFit(section,number);
  }
 });
}

async function assertFit(section,number){
 const result=await section.evaluate(el=>{
  const scroll=el.closest('[data-reading-scroll]'), view=scroll.getBoundingClientRect();
  const left=Math.max(0,view.left+scroll.clientLeft),right=Math.min(innerWidth,view.left+scroll.clientLeft+scroll.clientWidth);
  const clipped=[...el.querySelectorAll('.mushaf-page-pan,.mushaf-line,.mushaf-line > *, .mushaf-line .quran-word,.mushaf-line .ayah-marker,.surah-band,.bismillah-line')].filter(node=>{
   const rect=node.getBoundingClientRect(),line=node.closest('.mushaf-line')?.getBoundingClientRect();
   return rect.left<left-1||rect.right>right+1||node.scrollWidth>node.clientWidth+1&&node.clientWidth>0||
    (line&&(rect.left<line.left-1||rect.right>line.right+1));
  }).map(n=>n.outerHTML.slice(0,120));
  const lines=[...el.querySelectorAll('.mushaf-line')];
  const edges=lines.map(line=>{
    const a=line.firstElementChild.getBoundingClientRect(),b=line.lastElementChild.getBoundingClientRect();
    const box=line.getBoundingClientRect();
    const start=box.right-a.right,end=b.left-box.left;
    const lastWord=[...line.querySelectorAll('[data-pos]')].at(-1)
    if(+lastWord.dataset.surah>=106 && getComputedStyle(line).justifyContent==='center'){
      return Math.abs(start-end)
    }
    return Math.max(start,end);
  });
  const frame=el.querySelector('.mushaf-typeset').getBoundingClientRect();
  const bottomGap=frame.bottom-lines.at(-1).getBoundingClientRect().bottom;
  for(const marker of el.querySelectorAll(".ayah-marker")) if(getComputedStyle(marker).fontSize!=="30px") throw Error("Inconsistent marker size")
  const markers=[...el.querySelectorAll('.mushaf-line .ayah-marker')].map(m=>[+m.closest('.mushaf-line').dataset.line,m.textContent]);
  return {clipped,edges,bottomGap,markers,words:[...el.querySelectorAll('.mushaf-line [data-pos]')].map(w=>[+w.closest('.mushaf-line').dataset.line,+w.dataset.surah,+w.dataset.ayah,+w.dataset.pos])};
 });
 expect(result.clipped,'viewport on page '+number).toEqual([]);
 expect(Math.max(...result.edges),'page '+number+' aligns to both margins except short final surahs').toBeLessThan(2);
 if(number===48) expect(result.bottomGap,'no large blank area below the last line').toBeLessThan(50);
 expect(result.markers).toEqual(meta.pages[number-1].flatMap(seg=>surahs[seg.s-1].v.filter(v=>v.n>=seg.f&&v.n<=seg.t).map(v=>[v.w.at(-1).l,v.n.toLocaleString('ar-EG')])));
 expect(result.words).toEqual(meta.pages[number-1].flatMap(seg=>surahs[seg.s-1].v.filter(v=>v.n>=seg.f&&v.n<=seg.t).flatMap(v=>v.w.map((w,i)=>[w.l,seg.s,v.n,i+1]))));
}
test('source lines stay inside the reading viewport across rotation',async({page})=>{
 test.setTimeout(120000);
 await page.addInitScript(()=>{localStorage.setItem('mubarak.ui-language.v1','fa');localStorage.setItem('mushaf.showTrans','true')});
 for(const n of [1,2,48,106,331,332,357,358,370,596,604]){
  await page.goto('/p/'+n);
  const section=page.locator('[data-mushaf-page="'+n+'"]');
  await expect(section.locator('.mushaf-line').first()).toBeVisible();
  for(const [width,height] of [[320,740],[740,320],[360,800]]){
   await page.setViewportSize({width,height});
   await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
   await assertFit(section,n);
  }
 }
});

test('rotating a scrolled page keeps the current source line visible',async({page})=>{
 await page.addInitScript(()=>{localStorage.setItem('mubarak.ui-language.v1','fa');localStorage.setItem('mushaf.showTrans','false')})
 await page.setViewportSize({width:740,height:320})
 await page.goto('/p/48')
 const line=page.locator('[data-mushaf-page="48"] [data-line="9"]')
 await expect(line).toBeAttached()
 await page.evaluate(()=>document.fonts.ready)
 await line.evaluate(el=>el.scrollIntoView({block:'start'}))
 await expect(line).toBeInViewport()
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
 await page.setViewportSize({width:360,height:700})
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
 await expect(line).toBeInViewport()
 await page.setViewportSize({width:740,height:320})
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
 await expect(line).toBeInViewport()
})

for(const theme of ['paper','night']){
 test('page number sits on the bottom frame in '+theme,async({page})=>{
  await page.addInitScript(theme=>{
   localStorage.setItem('mubarak.ui-language.v1','fa')
   localStorage.setItem('mushaf.theme',JSON.stringify(theme))
   localStorage.setItem('mushaf.showTrans',JSON.stringify(theme==='night'))
  },theme)
  await page.goto('/p/320')
  const section=page.locator('[data-mushaf-page="320"]')
  await expect(section).toHaveAccessibleName('صفحهٔ ۳۲۰')
  await expect(section.locator('.mushaf-folio')).toHaveText('۳۲۰')
  await expect(section.locator('.mushaf-page-divider')).toHaveCount(0)
  if(theme==='night') await expect(section.locator('[data-translation-verse]').first()).toBeAttached()
  await page.evaluate(()=>document.fonts.ready)
  const geometry=await section.evaluate(el=>{
   const frame=el.querySelector('.mushaf-page-pan')
   const rule=getComputedStyle(frame,'::before')
   const rect=frame.getBoundingClientRect()
   const number=frame.querySelector('.mushaf-folio').getBoundingClientRect()
   const last=frame.querySelector('.mushaf-line:last-child').getBoundingClientRect()
   const translation=el.querySelector('[data-translation-verse]')
   return {
    x:Math.abs(number.left+number.width/2-rect.left-rect.width/2),
    y:Math.abs(number.top+number.height/2-(rect.bottom-parseFloat(rule.bottom))),
    clear:last.bottom<=number.top && (!translation || number.bottom<translation.getBoundingClientRect().top),
    outline:rule.outlineStyle,border:rule.borderBottomWidth,
   }
  })
  expect(geometry.x).toBeLessThan(1)
  expect(geometry.y).toBeLessThan(1)
  expect(geometry.clear).toBe(true)
  expect(geometry.outline).toBe('none')
  expect(geometry.border).toBe('1px')
 })
}

test('the base size and sparse rows stay stable across a page transition', async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('mubarak.ui-language.v1','fa'))
  await page.goto('/p/357')
  const last=page.locator('[data-mushaf-page="357"] .mushaf-line').last()
  await last.evaluate(el=>el.scrollIntoView({block:'center'}))
  const next=page.locator('[data-mushaf-page="358"] .mushaf-line').nth(3)
  await next.waitFor()
  await page.evaluate(()=>document.fonts.ready)
  let original
  for(const width of [360,770,360]){
    await page.setViewportSize({width,height:855})
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
    const measure=el=>({size:parseFloat(getComputedStyle(el).fontSize),base:parseFloat(getComputedStyle(el.parentElement).fontSize),text:el.textContent})
    const a=await last.evaluate(measure), b=await next.evaluate(measure)
    expect(a.base).toBe(b.base)
    expect(Math.abs(a.size-b.size)).toBeLessThan(a.base*.04)
    expect(b.text).not.toContain('ــ')
    if(width===360){
      if(original) expect(b.text).toEqual(original)
      original=b.text
    }
    await assertFit(page.locator('[data-mushaf-page="358"]'),358)
  }
})

for (const theme of ['paper', 'night']) {
  test('flow and mushaf verse ornaments follow the surah palette in ' + theme, async ({page}) => {
    await page.addInitScript(value => localStorage.setItem('mushaf.theme', JSON.stringify(value)), theme);
    await page.goto('/s/24');
    const marker = page.locator('.flow-quran button.ayah-marker').first();
    await expect(marker).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    const band = page.locator('.surah-band .band-name:visible').first();
    const palette = await band.evaluate(el => {
      const style = getComputedStyle(el);
      return {border:style.borderTopColor, fill:style.backgroundColor, text:style.color};
    });
    await expect(marker).toHaveCSS('color', palette.text);
    if (theme === 'paper') {
      const layers = await marker.evaluate(el => getComputedStyle(el).backgroundImage);
      expect(layers).toContain(palette.text);
      expect(layers).toContain(palette.border);
      await expect.poll(()=>marker.evaluate(el=>getComputedStyle(el,'::before').backgroundColor)).toBe(palette.fill);
      await expect(marker).toHaveCSS('background-clip', 'text');
    } else {
      await expect(marker).toHaveCSS('background-image', 'none');
    }
    const appearance = el => {
      const css = getComputedStyle(el)
      const fill = getComputedStyle(el,'::before')
      const gradient = css.backgroundImage.replace(/[0-9.]+px/g, px => (parseFloat(px)/parseFloat(css.fontSize)).toFixed(3)+'em')
      return [css.color, gradient, css.backgroundClip, css.webkitTextFillColor, fill.backgroundColor, fill.mixBlendMode]
    }
    const flow = await marker.evaluate(appearance)
    await page.goto('/p/109')
    const mushaf = page.locator('[data-mushaf-page="109"] button.ayah-marker').first()
    await expect(mushaf).toBeVisible()
    expect(await mushaf.evaluate(appearance)).toEqual(flow)
  });
}

test('page 108 fills both edges with joining strokes after resizing', async ({page})=>{
  await page.goto('/p/108')
  const section = page.locator('[data-mushaf-page="108"]')
  await section.locator('.mushaf-line').first().waitFor()
  for (const width of [807,320,807]) {
    await page.setViewportSize({width,height:797})
    await page.evaluate(async () => {await document.fonts.ready; await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
    await assertFit(section,108)
    for (const n of [11,12]) {
      const stems = section.locator('[data-line="'+n+'"] [data-word-part="stem"]')
      const strokes = await stems.evaluateAll(nodes => nodes.reduce((sum,node)=>sum+(node.textContent.match(/ـ/g)||[]).length,0))
      expect(strokes).toBeGreaterThan(3)
    }
  }
})

test('quarter and full hizb marks precede the correct word and folios span changes', async ({page})=>{
  await page.addInitScript(()=>localStorage.setItem('mubarak.ui-language.v1','fa'))
  for (const [p,a,h,q,juz,hizb] of [[109,12,11,3,'۶','۱۱'],[112,27,12,0,'۶','۱۱–۱۲'],[121,82,13,0,'۶–۷','۱۲–۱۳']]) {
    await page.goto('/p/'+p)
    const section = page.locator('[data-mushaf-page="'+p+'"]')
    await expect(section.locator('.folio-juz')).toHaveText('جزء '+juz)
    await expect(section.locator('.folio-hizb')).toHaveText('حزب '+hizb)
    await expect(section.locator('.hizb-mark[data-hizb="'+h+'"][data-quarter="'+q+'"] + [data-ayah="'+a+'"][data-pos="1"]')).toHaveCount(1)
  }
})
