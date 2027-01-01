const {test,expect}=require('@playwright/test');
// A valid one-second PCM WAV keeps the browser's decoder from emitting errors
// while transport events are driven explicitly by the test.
const audio=Buffer.alloc(16044);audio.write('RIFF');audio.writeUInt32LE(16036,4);audio.write('WAVEfmt ',8);audio.writeUInt32LE(16,16);audio.writeUInt16LE(1,20);audio.writeUInt16LE(1,22);audio.writeUInt32LE(8000,24);audio.writeUInt32LE(16000,28);audio.writeUInt16LE(2,32);audio.writeUInt16LE(16,34);audio.write('data',36);audio.writeUInt32LE(16000,40);
async function setup(page){
 await page.addInitScript(()=>{
  localStorage.setItem('mubarak.ui-language.v1','fa');
  HTMLMediaElement.prototype.play=function(){this.dispatchEvent(new Event('canplay'));this.dispatchEvent(new Event('play'));return Promise.resolve()};
 });
 await page.route('**/api/version',r=>r.fulfill({json:{version:'fixture',releases:[]}}));
 await page.route('**/offline-manifest.json',r=>r.fulfill({json:{groups:{core:[]}}}));
}
test('loading can be paused without closing controls or starting after the response arrives',async({page})=>{
 await setup(page);let release;const held=new Promise(r=>release=r);
 await page.route('https://verses.quran.com/**',async r=>{await held;await r.fulfill({contentType:'audio/wav',body:audio}).catch(()=>{})});
 await page.goto('/s/20/a/1');await page.locator('.recitation-launch .recitation-toggle').click();
 const button=page.locator('.recitation-play');await expect(button).toHaveAttribute('aria-busy','true');await expect(button.locator('svg.lucide-pause')).toBeVisible();
 await button.click();await expect(button).toHaveAttribute('aria-busy','false');await expect(page.locator('.recitation-bar')).toBeVisible();
 release();await expect(button.locator('svg.lucide-play')).toBeVisible();
 await expect(page.locator('audio')).toHaveJSProperty('paused',true);
 await button.click();await expect(page.locator('.recitation-bar')).toBeVisible();
});
for(const s of [1,2,9,20,67])test(`opening audio order for surah ${s}`,async({page})=>{
 await setup(page);const requests=[];
 await page.route('https://verses.quran.com/**',r=>{requests.push(new URL(r.request().url()).pathname.split('/').pop());return r.fulfill({contentType:'audio/wav',body:audio})});
 await page.goto(`/s/${s}`);await page.locator('.recitation-dock .recitation-toggle').click();
 const prefix=String(s).padStart(3,'0');
 const first=prefix+([1,9].includes(s)?'001.mp3':'000.mp3');
 await expect.poll(()=>requests.includes(first)).toBe(true);
 await expect(page.locator('.recitation-dock .recitation-activity')).toBeVisible();
 if(s!==1&&s!==9){
   expect(requests).toEqual([first]);
   await page.locator('audio').evaluate(a=>a.dispatchEvent(new Event('ended')));
   await expect.poll(()=>requests).toEqual([first,prefix+'001.mp3']);
 }
 else expect(requests.filter(x=>x==='001001.mp3').length).toBe(s===1?1:0);
});

for(const reciter of ['parhizgar','tanzil-ajamy','everyayah-tunaiji']){
 test('opening and translation stay with the selected recording: '+reciter,async({page})=>{
  await setup(page)
  await page.addInitScript(id=>localStorage.setItem('quran-recitation-settings',JSON.stringify({reciter:id,translationAudio:'translation-fa-fooladvand'})),reciter)
  const requests=[]
  await page.route('**/api/recitation?**',route=>{
   const params=new URL(route.request().url()).searchParams
   requests.push([params.get('r'),params.get('s'),params.get('a')])
   return route.fulfill({contentType:'audio/wav',body:audio})
  })
  await page.goto('/s/20')
  await page.locator('.recitation-toggle').click()
  const expected=reciter==='everyayah-tunaiji'?[[reciter,'20','0']]:[]
  const next=()=>page.locator('audio').evaluate(audio=>audio.dispatchEvent(new Event('ended')))
  if(expected.length){
   await expect.poll(()=>requests).toEqual(expected)
   await expect(page.locator('.recitation-activity')).toBeVisible()
   await next()
  }
  expected.push([reciter,'20','1'])
  await expect.poll(()=>requests).toEqual(expected)
  await expect(page.locator('.recitation-activity')).toBeVisible()
  await next()
  await expect.poll(()=>requests).toEqual([...expected,['translation-fa-fooladvand','20','1']])
 })
}

test('a pinned chapter includes its opening and plays it offline without adding a verse', async ({page})=>{
 await setup(page)
 const files=[]
 await page.route('https://verses.quran.com/**',r=>{
  files.push(r.request().url().split('/').pop())
  return r.fulfill({contentType:'audio/wav',body:audio})
 })
 await page.goto('/s/112/a/2')
 await page.locator('.recitation-toggle').click()
 await expect(page.locator('.recitation-activity')).toBeVisible()
 await page.locator('.recitation-bar [aria-haspopup]').click()
 await page.locator('.recitation-tabs button').last().click()
 const download=page.locator('.recitation-download').first()
 await download.locator('.audio-library-row[data-current=true] .lucide-download').click()
 await expect(download.locator('.lucide-check')).toBeVisible()
 expect(files.slice().sort()).toEqual(['112000.mp3','112001.mp3','112002.mp3','112003.mp3','112004.mp3'])
 await page.goto('/s/112')
 await expect(page.locator('.recitation-toggle')).toBeVisible()
 await page.context().setOffline(true)
 await page.locator('.recitation-toggle').click()
 await expect(page.locator('.recitation-activity')).toBeVisible()
 await expect(page.locator('.recitation-location')).toContainText('محمد صدیق منشاوی')
 await page.locator('audio').evaluate(el=>el.dispatchEvent(new Event('ended')))
 await expect(page.locator('.recitation-location')).toContainText('منشاوی')
 expect(files.length).toBe(5)
})

test('explicit verse one skips the opening and previous returns to it', async ({page})=>{
 await setup(page)
 const files=[]
 await page.route('https://verses.quran.com/**',r=>{
   files.push(r.request().url().split('/').pop())
   return r.fulfill({contentType:'audio/wav',body:audio})
 })
 await page.goto('/s/20/a/1')
 await page.locator('.recitation-toggle').click()
 const bar=page.locator('.recitation-bar')
 await expect(bar.locator('.recitation-activity')).toBeVisible()
 expect(files).toEqual(['020001.mp3'])
 await bar.locator('.lucide-skip-back').click()
 await expect(page.locator('[data-opening-surah="20"] [aria-current]')).toBeVisible()
 await expect(bar).toContainText('بسم اللّه')
 await expect(page.locator('[data-verse="1"] .analysis-range')).toHaveCount(0)
 await bar.locator('.lucide-skip-forward').click()
 await expect(page.locator('[data-verse="1"] .analysis-range')).toBeVisible()
 await expect(page.locator('[data-opening-surah="20"] [aria-current]')).toHaveCount(0)
 expect(files).toEqual(['020001.mp3','020000.mp3'])
 expect(page.url()).not.toContain('/a/0')
})

for(const path of ['/s/2','/p/2'])test('tap the basmalah, repeat and advance to verse one in '+path,async({page})=>{
 await setup(page)
 await page.addInitScript(()=>localStorage.setItem('quran-recitation-settings',JSON.stringify({verseRepeats:2})))
 const files=[]
 await page.route('https://verses.quran.com/**',r=>{
   files.push(r.request().url().split('/').pop())
   return r.fulfill({contentType:'audio/wav',body:audio})
 })
 await page.goto(path)
 const opening=page.locator('[data-opening-surah="2"] button').first()
 await expect(opening).toBeVisible()
 await opening.evaluate(()=>document.fonts.ready)
 await expect(page.locator('.startup-splash')).toBeHidden()
 await opening.click()
 await expect(opening).toHaveAttribute('aria-current','true')
 await expect(page.locator('.recitation-location')).toContainText('بسم اللّه')
 const end=()=>page.locator('audio').dispatchEvent('ended')
 await end()
 await expect(opening).toHaveAttribute('aria-current','true')
 expect(files).toEqual(['002000.mp3'])
 await end()
 await expect.poll(()=>files).toEqual(['002000.mp3','002001.mp3'])
 await expect(opening).not.toHaveAttribute('aria-current','true')
 await expect(page.locator('.recitation-location')).toContainText('بقره ۱')
})

test('tapping an opening on the next visible page plays that surah even when page one is current',async({page})=>{
  await setup(page)
  const files=[]
  await page.route('https://verses.quran.com/**',r=>{
    files.push(new URL(r.request().url()).pathname.split('/').pop())
    return r.fulfill({contentType:'audio/wav',body:audio})
  })
  await page.goto('/p/1')
  const opening=page.locator('[data-opening-surah="2"] button').first()
  await expect(opening).toBeAttached()
  await page.locator('[data-continuous-mushaf]').evaluate(el=>{
    el.scrollTop=el.querySelector('[data-mushaf-page="2"]').offsetTop-el.clientHeight*.45
  })
  await expect(opening).toBeInViewport()
  await expect(page).toHaveURL(/\/p\/1(?:[?#]|$)/)
  await opening.click()
  await expect(opening).toHaveAttribute('aria-current','true')
  await expect.poll(()=>files).toEqual(['002000.mp3'])
})
