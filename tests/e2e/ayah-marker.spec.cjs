const {test, expect} = require('@playwright/test')

test.use({hasTouch:true})
test.beforeEach(async ({page}) => {
  await page.addInitScript(() => {
    localStorage.setItem('mubarak.ui-language.v1','fa')
    localStorage.setItem('mushaf.showTrans','false')
  })
})

async function checkMarker(marker, text) {
  await expect(marker).toHaveText(text)
  await marker.evaluate(() => document.fonts.ready)
  const metrics = await marker.evaluate(el => {
    const css = getComputedStyle(el)
    const rect = el.getBoundingClientRect()
    return {
      family: css.fontFamily, border: css.borderTopWidth, children: el.childElementCount,
      loaded: document.fonts.check(css.fontSize+' Hafs',el.textContent),
      width: rect.width, height: rect.height, size: parseFloat(css.fontSize),
    }
  })
  expect(metrics.family).toContain('Hafs')
  expect(metrics.loaded).toBe(true)
  expect(metrics.children).toBe(0)
  expect(metrics.border).toBe('0px')
  expect(metrics.width).toBeGreaterThanOrEqual(24)
  expect(metrics.height).toBeGreaterThanOrEqual(24)
  return metrics.size
}

test('Hafs ornaments scale with the text when flow text scales, tap opens the verse and the UI stays Persian', async ({page}) => {
  await page.goto('/s/2')
  const verse = n => page.locator('.surah-pull-content [data-verse="'+n+'"] button.ayah-marker')
  const size = await checkMarker(verse(1),'١')
  const textSize=()=>verse(1).evaluate(el=>parseFloat(getComputedStyle(el.parentElement).fontSize))
  expect(size).toBeCloseTo(await textSize(),1)
  await checkMarker(verse(13),'١٣')
  await checkMarker(verse(286),'٢٨٦')
  const eye = page.locator('.reader-toolbar').getByRole('button',{name:'تنظیمات نمایش',exact:true})
  await eye.click()
  const slider = page.locator('.reader-display-menu input[type=range]')
  await slider.press('Home')
  const small=await checkMarker(verse(1),'١')
  expect(small).toBeLessThan(size)
  expect(small).toBeCloseTo(await textSize(),1)
  await slider.fill('1')
  await page.locator('.reader-display-menu').getByRole('button',{name:'بزرگ‌نمایی',exact:true}).click()
  await page.keyboard.press('Escape')
  const enlarged=await checkMarker(verse(1),'١')
  expect(enlarged).toBeGreaterThan(size)
  expect(enlarged).toBeCloseTo(await textSize(),1)
  await expect(verse(13)).toHaveAccessibleName('آیه ۱۳')
  await verse(13).tap()
  await expect(page.locator('#analysis-tab-verse')).toHaveAttribute('aria-selected','true')
  await expect(page.locator('[data-verse="13"] .analysis-range')).toBeVisible()
})

test('mushaf markers support touch and keyboard while folios stay Persian', async ({page}) => {
  for (const [number,text] of [[2,'١'],[3,'١٣'],[49,'٢٨٦']]) {
    await page.goto('/p/'+number)
    const section = page.locator('[data-mushaf-page="'+number+'"]')
    const marker = section.locator('button.ayah-marker').filter({hasText:new RegExp('^'+text+'$')})
    await checkMarker(marker,text)
    await expect(section.locator('.mushaf-folio')).toHaveText(number.toLocaleString('fa'))
    if (number === 2) await marker.tap()
    else await marker.press('Enter')
    await expect(page.locator('#analysis-tab-verse')).toHaveAttribute('aria-selected','true')
    await expect(section.locator('[data-analysis-marker] .ayah-marker')).toHaveText(text)
  }
})

test('study editor uses the same Hafs marker without losing verse selection', async ({page}) => {
  await page.goto('/study/taha?s=1')
  const marker = page.locator('.study-paper .tiptap .ayah-marker').first()
  await checkMarker(marker,'١')
  await marker.press('Enter')
  await expect(page.locator('.study-repeat')).toBeVisible()
})
