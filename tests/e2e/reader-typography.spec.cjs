const {test, expect} = require('@playwright/test')

test.beforeEach(async ({page}) => {
  await page.addInitScript(() => {
    localStorage.setItem('mubarak.ui-language.v1','fa')
    localStorage.setItem('mushaf.showTrans','false')
  })
})

for (const punctuation of [false,true]) test('Hafs mark positioning and optical left margin follow flow width, punctuation '+punctuation, async ({page}) => {
  await page.addInitScript(enabled => localStorage.setItem('mushaf.punctuation',JSON.stringify(enabled)), punctuation)
  await page.goto('/s/17/a/86')
  const surface = page.locator('.surah-pull-content .flow-quran')
  const word = surface.locator('[data-verse="51"] .quran-word').filter({hasText:'عَسَىٰ'}).first()
  await expect(word).toHaveText('عَسَىٰٓ')
  await expect(word).toHaveCSS('font-feature-settings', /"calt"/)
  for(const width of [360,807,320]){
    await page.setViewportSize({width,height:797})
    const result = await surface.evaluate(async el => {
      await document.fonts.ready
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
      const ctx = document.createElement('canvas').getContext('2d')
      ctx.direction='rtl'
      ctx.textAlign='left'
      ctx.textRendering='geometricPrecision'
      const size=parseFloat(getComputedStyle(el).fontSize)
      const rows=[]
      let isolated=0
      let previous=0
      for(const token of el.querySelectorAll('.quran-word,.ayah-marker')){
        const box=token.getBoundingClientRect()
        const y=box.top+box.height/2
        if(token.matches('.ayah-marker') && Math.abs(y-previous)>size) isolated++
        previous=y
        if(!rows.length || y-rows.at(-1).y>size)rows.push({y})
        rows.at(-1).token=token
      }
      const left = el.getBoundingClientRect().left
      let markedEdges=0
      const offsets=rows.slice(0,-1).map(({token})=>{
        // When an editorial mark closes the row its ink is the margin.
        const word=token.closest('[data-reader-after]')
        if(word && getComputedStyle(word,'::after').content!=='none'){
          markedEdges++
          const style=getComputedStyle(word,'::after')
          ctx.font=style.fontSize+' '+style.fontFamily
          const mark=ctx.measureText(word.dataset.readerAfter)
          return word.getBoundingClientRect().left-left-mark.actualBoundingBoxLeft
        }
        const box=token.getBoundingClientRect()
        ctx.font=getComputedStyle(token).fontSize+' Hafs'
        const m=ctx.measureText(token.textContent)
        return box.left-left+(box.width-m.width)/2-m.actualBoundingBoxLeft
      })
      return {count:rows.length, isolated, markedEdges, worst:Math.max(...offsets.map(x=>Math.abs(x-.04*size)))}
    })
    expect(result.markedEdges>0).toBe(punctuation)
    expect(result.isolated).toBe(0)
    expect(result.count).toBeGreaterThan(50)
    expect(result.worst).toBeLessThan(1.25)
  }
})

test('study emphasis retains Hafs positioning and keeps the selected verse on its lines',async({page})=>{
  await page.goto('/study/taha?s=1')
  const editor=page.locator('.study-paper .tiptap')
  const marker=editor.locator('.ayah-marker').nth(5)
  await marker.waitFor()
  await page.evaluate(()=>document.fonts.ready)
  const positions=()=>editor.locator('.quran-word').evaluateAll(words=>words.map(w=>w.offsetTop))
  const before=await positions()
  await marker.press('Enter')
  await page.locator('.study-repeat').getByTitle('پررنگ').click()
  const emphasized=editor.locator('strong .quran-word').first()
  await expect(emphasized).toHaveCSS('font-weight','400')
  await expect(emphasized).toHaveCSS('font-feature-settings', /"calt"/)
  expect(await positions()).toEqual(before)
})
