const {test,expect}=require('@playwright/test');
async function setup(page,context){
 await context.grantPermissions(['clipboard-read','clipboard-write']);
 await page.addInitScript(()=>{localStorage.setItem('mubarak.ui-language.v1','fa');localStorage.setItem('mushaf.safavi-default.v1','true')});
 await page.route('**/api/version',r=>r.fulfill({json:{version:'fixture',releases:[]}}));
 await page.route('**/offline-manifest.json',r=>r.fulfill({json:{groups:{core:[],tahqiq:[]}}}));
}
for(const mode of ['flow','mushaf'])test(`native copy: ${mode} keeps partial words and adds a heading and verse numbers`,async({page,context})=>{
 await setup(page,context);
 await page.goto(mode==='flow'?'/s/2':'/p/2',{waitUntil:'domcontentloaded'});
 const selector=mode==='flow'?'[data-reading-scroll] [data-quran-copy-surface]':'[data-mushaf-page="2"] [data-quran-copy-surface]';
 const surface=page.locator(selector).first();await expect(surface.locator('.quran-word').first()).toBeVisible();
 await page.evaluate(()=>document.fonts.ready);
 await surface.evaluate(surface=>{
 const first=surface.querySelector('[data-ayah="2"][data-pos="2"] .quran-word');
 const last=surface.querySelector('[data-ayah="4"][data-pos="3"] .quran-word');
 const range=document.createRange();range.setStart(first.firstChild,2);range.setEnd(last.firstChild,3);
 const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
 });
 await page.keyboard.press('Control+C');
 const copied=await page.evaluate(()=>navigator.clipboard.readText());
 expect(copied).not.toMatch(/^سوره/);expect(copied).toMatch(/\[بقره، ۲-۴\]$/);expect(copied).not.toContain('\n');
 expect(copied).not.toMatch(/^[\p{M}]/u);expect(copied).not.toMatch(/[\u06D6-\u06DC\u06DF\u06E2\u06E3\u06EB\u06ED]/u);
 if(await page.evaluate(()=>matchMedia('(hover:hover) and (pointer:fine)').matches)){
  await expect(surface.locator('.quran-native-selection > span').first()).toBeAttached();
  const bands=await surface.locator('.quran-native-selection > span').evaluateAll(items=>items.map(item=>item.getBoundingClientRect().toJSON()));
  expect(bands.length).toBeGreaterThan(1);for(const band of bands){expect(band.width).toBeGreaterThan(0);expect(band.height).toBeGreaterThan(0)}
 }
 await page.evaluate(()=>getSelection().removeAllRanges());await expect(surface.locator('.quran-native-selection')).toHaveCount(0);
});
test('share dialog copies consecutive and separate verses without hidden glyphs',async({page,context})=>{
 await setup(page,context);await page.goto('/s/22',{waitUntil:'domcontentloaded'});
 const words=page.locator('[data-reading-scroll] [data-surah="22"][data-ayah="1"] .quran-word');await expect(words.first()).toBeVisible();await words.first().click();
 await page.getByRole('button',{name:'کپی و اشتراک آیات',exact:true}).click();
 const dialog=page.locator('.verse-share-dialog');await expect(dialog).toBeVisible();
 await dialog.locator('.verse-share-verse .font-quran').nth(1).click();
 await dialog.getByRole('button',{name:'کپی',exact:true}).click();
 let copied=await page.evaluate(()=>navigator.clipboard.readText());
 expect(copied).not.toMatch(/^سوره/);expect(copied).toMatch(/\[حج، ۱-۲\]$/);expect(copied).not.toContain('\n');expect(copied).not.toMatch(/[\u06D6-\u06DC\u06DF\u06E2\u06E3\u06EB\u06ED]/u);
 await dialog.locator('.verse-share-verse .font-quran').nth(1).click();await dialog.locator('.verse-share-verse .font-quran').nth(2).click();
 await dialog.getByRole('button',{name:'کپی',exact:true}).click();
 copied=await page.evaluate(()=>navigator.clipboard.readText());expect(copied).toMatch(/\[حج، ۱، ۳\]$/);expect(copied).not.toContain('\n');
});

test('share preview uses the reader font compatibility rules and native share exports clean text',async({page,context})=>{
 await setup(page,context);
 await page.addInitScript(()=>{window.sharedText=null;Object.defineProperty(navigator,'share',{configurable:true,value:async value=>{window.sharedText=value.text}})});
 await page.goto('/s/20',{waitUntil:'domcontentloaded'});
 const word=page.locator('[data-reading-scroll] [data-surah="20"][data-ayah="2"] .quran-word').first();
 await expect(word).toBeVisible();await word.click();
 await page.getByRole('button',{name:'کپی و اشتراک آیات',exact:true}).click();
 const dialog=page.locator('.verse-share-dialog');await expect(dialog).toBeVisible();
 const preview=dialog.locator('.verse-share-verse .font-quran');
 await expect(preview.first()).toBeVisible();
 // The raw source has recitation marks mapped to placeholder glyphs by Hafs.
 // Preview must use the same audited compatibility rendering as the reader.
 expect(await preview.allTextContents()).not.toEqual([]);
 for(const text of await preview.allTextContents())expect(text).not.toMatch(/[\u06D6-\u06DC\u06DE\u06DF\u06E2\u06E3\u06E9\u06EB\u06ED\u25CC\uFFFD]/u);
 await dialog.getByRole('button',{name:'کپی',exact:true}).click();
 const copied=await page.evaluate(()=>navigator.clipboard.readText());
 expect(copied).toContain('لِتَشْقَى');expect(copied).not.toMatch(/[\u0653\u25CC\uFFFD]/u);
 await dialog.getByRole('button',{name:'اشتراک‌گذاری',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>window.sharedText)).toBe(copied);
});

test('hold selects and removes an inclusive range from the last touched verse',async({page,context})=>{
 await setup(page,context);
 await page.goto('/s/22/a/16');
 await page.locator('[data-reading-scroll] [data-ayah="16"] .quran-word').first().click();
 await page.getByRole('button',{name:'کپی و اشتراک آیات',exact:true}).click();
 const dialog=page.locator('.verse-share-dialog');
 const verse=n=>dialog.locator(`[data-verse-number="${n}"]`);
 const chosen=dialog.locator('.verse-share-verse[aria-pressed=true]');
 await expect(verse(16)).toBeInViewport();
 await expect(chosen).toHaveCount(1);
 await verse(3).locator('.font-quran').click({delay:620});
 await expect(chosen).toHaveCount(14);
 await verse(8).locator('.font-quran').click({delay:620});
 await expect(chosen).toHaveCount(8);
 await expect(chosen.first()).toHaveAttribute('data-verse-number','9');
 await expect(chosen.last()).toHaveAttribute('data-verse-number','16');
 await verse(12).locator('.font-quran').click();
 await expect(chosen).toHaveCount(7);
 await verse(12).locator('.font-quran').click();
 await expect(chosen).toHaveCount(8);
 const format=dialog.locator('.verse-share-format');
 await format.locator('summary').click();
 await format.getByRole('button',{name:'قالب سفارشی'}).click();
 const editor=format.locator('textarea');
 await editor.fill('{verses}\n{text}');
 await dialog.getByRole('button',{name:'کپی',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toMatch(/^۹-۱۶\n/);
 await format.getByRole('button',{name:'منبع ابتدا'}).click();
 await expect(editor).toHaveCount(0);
 await dialog.getByRole('button',{name:'کپی',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toMatch(/^سوره/);
});

test('share selection, range, sample and available actions stay in sync',async({page,context})=>{
 await setup(page,context);
 await page.addInitScript(()=>Object.defineProperty(navigator,'share',{value:undefined}));
 await page.goto('/s/22/a/71');
 await page.locator('[data-reading-scroll] [data-ayah="71"] .quran-word').first().click();
 await page.getByRole('button',{name:'کپی و اشتراک آیات',exact:true}).click();
 const dialog=page.locator('.verse-share-dialog');
 const [surah,verses]=await dialog.locator('.share-picker-trigger').all();
 const list=dialog.locator('.share-options');
 const item=n=>list.getByRole('button',{name:n,exact:true});
 const chosen=dialog.locator('.verse-share-verse[aria-pressed=true]');
 const preview=dialog.locator('.verse-share-preview');
 await expect(dialog.locator('.verse-share-actions button')).toHaveCount(1);
 await expect(dialog.locator('h2')).toHaveText('کپی آیات');
 await expect(preview.locator('p')).toBeVisible();
 await dialog.getByRole('button',{name:'پاک کردن همهٔ انتخاب‌ها'}).click();
 await expect(chosen).toHaveCount(0);
 await expect(dialog.locator('.verse-share-actions button')).toBeDisabled();
 await dialog.getByRole('button',{name:'انتخاب همهٔ آیات'}).click();
 await expect(chosen).toHaveCount(78);
 await dialog.locator('.share-bulk').click();
 await dialog.locator('[data-verse-number="71"] .font-quran').first().click();
 await surah.click();
 await expect(list).toBeVisible();
 await list.hover();
 const before=await list.evaluate(el=>el.scrollTop);
 await page.mouse.wheel(0,320);
 await expect.poll(()=>list.evaluate(el=>el.scrollTop)).toBeGreaterThan(before);
 await page.keyboard.press('Escape');
 await expect(dialog).toBeVisible();
 await expect(verses).toContainText('۷۱');
 await verses.click();
 await item('۶۷').click({delay:550});
 await expect(chosen).toHaveCount(5);
 await item('۶۹').click();
 await expect(verses).toContainText('۶۷-۶۸، ۷۰-۷۱');
 await expect(preview).toContainText('(۶۸) ... ');
 await item('۶۹').click();
 await verses.click();
 await chosen.first().locator('.font-quran').click();
 await expect(verses).toContainText('۶۸-۷۱');
 await verses.click();
 await item('۷۱').click();
 await verses.click();
 await expect(chosen).toHaveCount(3);
 await dialog.getByRole('button',{name:'کوچک‌نمایی'}).click();
 await expect(dialog.locator('.verse-share-scroll')).toHaveCSS('font-size','17px');
 await expect(chosen.last()).toBeInViewport();
 await dialog.locator('.comparison-info').click();
 await expect(page.getByRole('tooltip')).toContainText('نگه‌داشتن');
 await page.keyboard.press('Escape');
 await expect(preview).toContainText('[حج، ۶۸-۷۰]');
 await expect(preview).not.toContainText('…');
 await dialog.getByRole('button',{name:'کپی',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toContain('[حج، ۶۸-۷۰]');
 await surah.click();
 await list.getByRole('button').first().click();
 await expect(verses).toHaveText('۱');
 await verses.click();
 await expect(list.getByRole('button')).toHaveCount(7);
 await expect(chosen).toHaveCount(1);
 await item('۴').click({delay:550});
 await verses.click();
 await expect(chosen).toHaveCount(4);
 await expect(preview).not.toContainText('حج،');
});

test('custom template inserts at caret, previews, persists on reload and resets',async({page,context})=>{
 await setup(page,context);
 const open=async()=>{
  await page.goto('/s/22/a/69');
  await page.locator('[data-reading-scroll] [data-ayah="69"] .quran-word').first().click();
  await page.getByRole('button',{name:'کپی و اشتراک آیات',exact:true}).click();
 };
 await open();
 const dialog=page.locator('.verse-share-dialog');
 const format=dialog.locator('.verse-share-format');
 const preview=dialog.locator('.verse-share-preview');
 const editor=format.locator('textarea');
 const summary=format.locator('summary');
 await expect(summary).toHaveText('انتخاب قالب: منبع انتها');
 await expect(preview).toHaveAttribute('open','');
 await summary.click();
 await format.getByRole('checkbox',{name:'با ترجمه'}).check();
 await format.getByRole('button',{name:'قالب سفارشی'}).click();
 await expect(format.locator('.chip')).toHaveCount(6);
 await editor.fill('[]\n{verses}');
 await editor.evaluate(el=>el.setSelectionRange(1,1));
 await format.getByRole('button',{name:'نام سوره'}).click();
 await expect(editor).toHaveValue('[{نام سوره}]\n{شماره آیات}');
 await expect(preview.locator('p')).toHaveText('[حج]\n۶۹');
 await dialog.getByRole('button',{name:'کپی',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toBe('[حج]\n۶۹');
 await dialog.locator('.verse-share-heading').click();
 await preview.locator('summary').click();
 await open();
 await expect(summary).toHaveText('انتخاب قالب');
 await expect(dialog.locator('.verse-share-heading')).toHaveAttribute('aria-expanded','false');
 await expect(preview.locator('p')).toHaveCount(0);
 await expect(editor).toHaveAttribute('dir','rtl');
 await expect(editor).toHaveValue('[{نام سوره}]\n{شماره آیات}');
 await format.getByRole('button',{name:'بازنشانی الگو'}).click();
 await expect(editor).toHaveValue('{متن آیات}\n{نام سوره}، {شماره آیات}');
 await expect(preview.locator('p')).toHaveCount(0);
 await format.getByRole('button',{name:'منبع ابتدا'}).click();
 await expect(format.getByRole('checkbox',{name:'با ترجمه'})).toBeChecked();
});

test.describe('share touch gestures',()=>{
 test.use({hasTouch:true});
 test('touch hold selects a range and pinch only changes the font',async({page,context,browserName})=>{
  test.skip(browserName!=='chromium','CDP touch input requires Chromium');
  await setup(page,context);
  await page.goto('/s/22/a/70');
  await page.locator('[data-reading-scroll] [data-ayah="70"] .quran-word').first().click();
  await page.getByRole('button',{name:'کپی و اشتراک آیات',exact:true}).click();
  const dialog=page.locator('.verse-share-dialog');
  const pane=dialog.locator('.verse-share-scroll');
  expect(await dialog.evaluate(el=>el.scrollHeight-el.clientHeight)).toBeLessThanOrEqual(1);
  const session=await context.newCDPSession(page);
  const touch=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints});
  for (const trigger of await dialog.locator('.share-picker-trigger').all()) {
    await trigger.tap();
    const list=dialog.locator('.share-options');
    await expect(list.locator('[aria-pressed=true]').first()).toBeInViewport();
    const bounds=await list.boundingBox();
    const top=await list.evaluate(el=>el.scrollTop);
    const finger=y=>({x:bounds.x+50,y:bounds.y+y});
    await touch('touchStart',finger(40));
    for(let y=60;y<200;y+=20) await touch('touchMove',finger(y));
    await touch('touchEnd');
    await expect.poll(()=>list.evaluate(el=>el.scrollTop)).toBeLessThan(top);
    // A tap during inertial scrolling can stop the fling instead of closing the picker.
    await page.keyboard.press('Escape');
    await expect(list).toBeHidden();
    await expect(dialog.locator('[data-verse-number][aria-pressed=true]')).toHaveCount(1);
  }
  const target=dialog.locator('[data-verse-number="73"] .font-quran').first();
  await target.evaluate(el=>el.scrollIntoView({block:'center'}));
  const point=await target.evaluate(el=>{const r=el.getClientRects()[0];return {x:r.x+r.width/2,y:r.y+r.height/2}});
  await expect.poll(()=>page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-verse-number]')?.dataset.verseNumber,point)).toBe('73');
  await touch('touchStart',point);
  await page.waitForTimeout(650);
  await touch('touchEnd');
  const selection=dialog.locator('[data-verse-number][aria-pressed=true]');
  await expect(selection).toHaveCount(4);
  const box=await pane.boundingBox();
  const pair=d=>[-d,d].map(offset=>({x:box.x+box.width/2+offset,y:box.y+box.height/2}));
  await touch('touchStart',...pair(65));
  await touch('touchMove',...pair(35));
  await touch('touchEnd');
  await expect(pane).toHaveCSS('font-size','13px');
  await expect(selection).toHaveCount(4);
  await dialog.locator('.verse-share-heading').click();
  await expect(pane).toBeHidden();
  await expect(dialog.locator('.verse-share-heading')).toContainText('حج ۷۰-۷۳');
 });
});
