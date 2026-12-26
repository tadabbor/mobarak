const {test,expect}=require('@playwright/test');
// Characterization coverage for the bottom dock's recitation button cycle.
//
// One control, three interaction phases: closed (open the player with its
// controls), open with controls (collapse them), collapsed (bring them back
// and resume). The labels and aria state describe each phase. The same bottom control opens and folds the player.

async function setup(page){
 await page.addInitScript(()=>{
  localStorage.setItem('mubarak.ui-language.v1','fa');
  localStorage.setItem('mushaf.safavi-default.v1','true');
  // Stub media playback so opening the player needs no real audio.
  HTMLMediaElement.prototype.play=function(){this.dispatchEvent(new Event('canplay'));this.dispatchEvent(new Event('play'));return Promise.resolve()};
 });
 await page.route('**/api/version',r=>r.fulfill({json:{version:'fixture',releases:[]}}));
 await page.route('**/offline-manifest.json',r=>r.fulfill({json:{groups:{core:[]}}}));
 await page.route('**/api/recitation?**',r=>r.fulfill({contentType:'audio/mpeg',body:Buffer.from('ID3.....')}));
 await page.route('https://verses.quran.com/**',r=>r.fulfill({contentType:'audio/mpeg',body:Buffer.from('ID3.....')}));
}

test('the recitation button opens the player, collapses its controls and brings them back',async({page})=>{
 await setup(page);
 await page.goto('/s/1',{waitUntil:'domcontentloaded'});
 await expect(page.locator('.reader-toolbar')).toBeVisible({timeout:20000});

 // Closed: offered as "play from the current ayah". The label changes with
 // each phase, so follow the dock toggle throughout.
 await expect(page.locator('.reader-toolbar > button[aria-busy]')).toHaveCount(0);
 const button=page.locator('.recitation-dock .recitation-toggle');
 await expect(button).toBeVisible();
 await expect(button).toHaveAttribute('aria-label','پخش تلاوت از آیهٔ فعلی');
 await expect(button).toHaveAttribute('aria-expanded','false');
 await button.click();
 // Open with controls visible.
 await expect(button).toHaveAttribute('aria-expanded','true');
 await expect(button).toHaveAttribute('aria-label','جمع‌کردن کنترل‌های تلاوت');
 await expect(button.locator('.lucide-chevron-left')).toBeVisible();
 await expect(page.getByRole('button',{name:'جمع‌کردن کنترل‌های تلاوت',exact:true})).toBeVisible();

 // Collapse the controls: the toolbar button offers to bring them back.
 await button.click();
 await expect(button).toHaveAttribute('aria-expanded','false');
 await expect(button).toHaveAttribute('aria-label','بازکردن نوار و ادامهٔ تلاوت');
 await expect(button.locator('.lucide-chevron-right')).toBeVisible();

 // Bring them back.
 await button.click();
 await expect(button).toHaveAttribute('aria-expanded','true');
 await expect(button).toHaveAttribute('aria-label','جمع‌کردن کنترل‌های تلاوت');
});

test('moving the launcher never plays audio and the transport stays centered', async ({page}) => {
  await setup(page)
  await page.goto('/s/2/a/1')
  const launch = page.locator('.recitation-launch')
  const button = launch.getByRole('button')
  await expect(button).toBeVisible()
  const box = await button.boundingBox()
  const width = page.viewportSize().width
  await page.mouse.move(box.x + box.width/2, box.y + box.height/2)
  await page.mouse.down()
  await page.mouse.move(width - 48, box.y + box.height/2, {steps:6})
  await page.mouse.up()
  await expect(launch).toHaveAttribute('data-edge', 'right')
  await expect(page.locator('.recitation-bar')).toHaveCount(0)
  await page.reload()
  await expect(launch).toHaveAttribute('data-edge', 'right')
  await expect.poll(async () => (await launch.boundingBox()).x).toBeGreaterThan(width - 80)
  await page.emulateMedia({reducedMotion:'reduce'})
  await button.click()
  const play = page.locator('.recitation-bar .recitation-play')
  await expect(play).toBeVisible()
  await expect(page.locator('.recitation-toggle .lucide-chevron-right')).toBeVisible()
  const center = await play.boundingBox()
  expect(Math.abs(center.x + center.width/2 - width/2)).toBeLessThan(1)
  expect(await play.evaluate(el => el.getAnimations().length)).toBe(0)
  await page.getByLabel('بستن پخش تلاوت').click()
  await expect(launch).toHaveAttribute('data-edge', 'right')
  await button.press('ArrowLeft')
  await expect(launch).toHaveAttribute('data-edge', 'left')
})

test('a long press moves the launcher and play travels from that edge to center', async ({page}) => {
  await setup(page)
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.goto('/s/1')
  const launch = page.locator('.recitation-launch')
  const button = launch.getByRole('button')
  await button.click({delay:620})
  await expect(launch).toHaveAttribute('data-edge', 'right')
  await launch.evaluate(el => Promise.all(el.getAnimations().map(anim => anim.finished)))
  const box = await button.boundingBox()
  // Record the initial frame even if the CI browser misses a paint.
  await page.evaluate(() => {
    const animate = Element.prototype.animate
    Element.prototype.animate = function (frames, options) {
      const animation = animate.call(this, frames, options)
      if (this.matches('.recitation-play') && frames[0]?.transform) {
        window.launchX = this.getBoundingClientRect().x
      }
      return animation
    }
  })
  await button.click()
  await expect.poll(() => page.evaluate(() => window.launchX)).toBeCloseTo(box.x, 0)
  const play = page.locator('.recitation-bar .recitation-play')
  await play.evaluate(el => Promise.all(el.getAnimations().map(anim => anim.finished)))
  const end = await play.boundingBox()
  expect(end.x + end.width/2).toBeCloseTo(page.viewportSize().width/2, 0)
})
