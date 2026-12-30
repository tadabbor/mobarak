const {test,expect}=require('@playwright/test');

test('quick-search modes and scope share a row while advanced sits beside the field',async({page})=>{
 // Six viewport changes reflow all of Al-Baqarah. Budget for the whole
 // rotation sequence, keeping the per-interaction and assertion deadlines.
 test.setTimeout(180000);
 page.setDefaultTimeout(45000);
 await page.addInitScript(()=>{localStorage.setItem('mubarak.ui-language.v1','fa');localStorage.setItem('mushaf.safavi-default.v1','true')});
 const version=await (await page.request.get('/api/version')).json();
 await page.route('**/api/version',r=>r.fulfill({json:version}));
 await page.goto('/s/2');
 await page.getByRole('button',{name:'جست‌وجو در قرآن',exact:true}).click();
 const row=page.locator('.quick-search-actions');
 const mode=row.getByRole('group',{name:'روش جست‌وجوی سریع'});
 const form=page.locator('.quick-surah-search form');
 const advanced=form.getByRole('button',{name:'پیشرفته',exact:true});
 await expect(mode.getByRole('button')).toHaveCount(3);
 await expect(form.locator('.dictation-leading-icon svg')).toHaveCount(1);
 await expect(form.getByRole('searchbox')).toBeVisible();
 for(const width of [320,623,1024,1126,1280]){
  await page.setViewportSize({width,height:800});
  // Measure the entire toolbar in one layout snapshot per viewport. Repeated
  // Playwright queries also trace the thousands of words on the reading page.
  const layout=await row.evaluate(el=>{
   const form=document.querySelector('.quick-surah-search form');
   const rect=node=>node.getBoundingClientRect().toJSON();
   return {
    overflow:el.scrollWidth-el.clientWidth,
    bounds:Array.from(el.children,rect),
    field:rect(form.querySelector('input[type=search]')),
    action:rect(form.querySelector('.quick-search-advanced')),
    gear:rect(form.querySelector('.dictation-input-shell .quick-search-settings summary')),
    buttons:Array.from(el.querySelectorAll('.quick-search-mode button'),rect),
   };
  });
  const {bounds,field,action,gear,buttons}=layout;
  expect(layout.overflow).toBeLessThanOrEqual(1);
  expect(Math.max(...bounds.map(r=>r.top))-Math.min(...bounds.map(r=>r.top))).toBeLessThan(1);
  expect(Math.max(...bounds.map(r=>r.height))-Math.min(...bounds.map(r=>r.height))).toBeLessThan(1);
  expect(bounds[1].right).toBeLessThanOrEqual(bounds[0].x);
  expect(action.x+action.width).toBeLessThanOrEqual(field.x);
  expect(action.height).toBe(field.height);
  expect(gear.x).toBeGreaterThan(field.x);
  expect(gear.x+gear.width).toBeLessThan(field.x+field.width);
  expect(gear.y).toBeGreaterThan(field.y);
  expect(gear.y+gear.height).toBeLessThan(field.y+field.height);
  expect(Math.abs(buttons[0].x-buttons[1].right)).toBeLessThan(1);
 }
 await mode.getByRole('button',{name:'ریشه',exact:true}).click();
 await expect(mode.getByRole('button',{name:'ریشه',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.setViewportSize({width:390,height:800});
 await advanced.click();
 await expect(page.locator('[data-search-page], [data-search-and-go]')).toBeVisible();
});

test('longer translated controls remain on one line at narrow widths',async({page})=>{
 const en=require('../../src/messages/en.json');
 await page.addInitScript(()=>{localStorage.setItem('mubarak.ui-language.v1','en');localStorage.setItem('mushaf.safavi-default.v1','true')});
 await page.setViewportSize({width:320,height:800});
 await page.goto('/s/2');
 await page.getByRole('button',{name:en['ui.cd32ebbeba'],exact:true}).click();
 await expect.poll(()=>page.locator('.quick-search-actions').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
 await expect(page.getByRole('button',{name:en['ui.9617b95709'],exact:true})).toBeInViewport();
});

test('quick navigation shows the same destinations as advanced search and Enter opens the first', async ({ page }) => {
 await page.addInitScript(() => {
  localStorage.setItem('mubarak.ui-language.v1', 'fa');
  localStorage.setItem('mushaf.safavi-default.v1', 'true');
 });
 await page.route('**/api/version', r => r.fulfill({ json: { version: 'fixture', releases: [] } }));
 await page.goto('/s/7/a/5');
 const open = () => page.locator('.reader-quick-search-trigger').click();
 await open();
 const field = page.getByRole('searchbox');
 const choices = page.locator('.quick-jump-options');
 await page.getByRole('button', { name: 'ریشه', exact: true }).click();
 await field.fill('۱۰');
 await expect(choices.getByRole('option')).toHaveText([
  'سورهٔ ۱۰', 'آیهٔ ۱۰ سورهٔ اعراف', 'سیاق ۱۰ سورهٔ اعراف', 'صفحهٔ ۱۰', 'جزء ۱۰',
 ]);
 await expect(page).toHaveURL(/\/s\/7\/a\/5$/);
 await field.press('Enter');
 await expect(page).toHaveURL(/\/s\/10\/a\/1$/);
 await expect(page.locator('[data-quick-search-return]')).toHaveCount(0);await page.goBack();
 await expect(page).toHaveURL(/\/s\/7\/a\/5$/);

 await page.goto('/s/101/a/4');
 await open();
 await field.fill('قارعه');
 await expect(choices.getByRole('option', { name: 'سورهٔ قارعه' })).toBeVisible();
 await field.fill('صفحه ۱۰');
 await field.press('Enter');
 await expect(page.locator('[data-quick-search-return]')).toHaveCount(0);await page.goBack();
 await expect(page).toHaveURL(/\/s\/101\/a\/4$/);
});

test('Enter steps through text hits and only follows a full surah name when there are no hits', async ({ page }) => {
 await page.addInitScript(() => localStorage.setItem('mubarak.ui-language.v1', 'fa'));
 await page.route('**/api/version', r => r.fulfill({ json: { version: 'fixture', releases: [] } }));
 await page.goto('/s/10/a/7');
 await page.locator('.reader-quick-search-trigger').click();
 const field = page.getByRole('searchbox');
 const picker = page.locator('.quick-search-status .analysis-position-button');
 await field.fill('یو');
 await expect(picker).toContainText('۱ از ۲۱', { timeout: 20000 });
 await field.press('Enter');
 await expect(picker).toContainText('۲ از ۲۱');
 await expect(field).toHaveValue('یو');
 const clear=page.getByRole('button',{name:'پاک کردن عبارت',exact:true});
 await expect(page.locator('.quick-surah-search .lucide-x:visible')).toHaveCount(1);
 await expect(page.locator('[data-quick-search-dismiss]')).toBeHidden();
 await expect(page.locator('[data-quick-search-return]')).toBeVisible();

 await clear.click();
 const dismiss=page.locator('[data-quick-search-dismiss]');
 await expect(dismiss).toBeHidden();
 await page.getByRole('button',{name:'بستن جست‌وجوی سریع'}).click();
 await expect(dismiss).toBeHidden();
 await expect(page.locator('[data-quick-search-return]')).toHaveCount(0);
 await expect(page.locator('[data-quick-search-match]')).toHaveCount(0);
 await expect(page).toHaveURL(/\/s\/10\/a\/7$/);
 await page.goto('/s/18/a/1');
 await page.locator('.reader-quick-search-trigger').click();
 await field.fill('یو');
 await expect(page.locator('.quick-jump-options')).toBeVisible();
 await field.press('Enter');
 await expect(field).toHaveValue('یو');
 await expect(page).toHaveURL(/\/s\/18(?:\/|$)/);
 await field.fill('یونس');
 await field.press('Enter');
 await expect(page).toHaveURL(/\/s\/10\/a\/1$/);
});

test('quick search allows intervening words only when the setting is enabled', async ({page})=>{
 await page.addInitScript(()=>localStorage.setItem('mubarak.ui-language.v1','fa'));
 // Restore the original quick-search preferences before exercising each toggle.
 await page.addInitScript(()=>{if(!localStorage.getItem('mushaf.quick-search-matching.v1'))
   localStorage.setItem('mushaf.quick-search-matching.v1',JSON.stringify({orderedWords:true,allowWordGaps:false,includePartial:true,spellingSensitive:false}))});
 await page.goto('/s/12');
 await page.locator('.reader-quick-search-trigger').click();
 const field=page.locator('.quick-surah-search input[type=search]');
 const settings=page.locator('.quick-search-settings');
 const trigger=settings.locator('summary');
 await trigger.click();
 const [fieldBounds, triggerBounds]=await Promise.all([field.boundingBox(),trigger.boundingBox()]);
 expect(triggerBounds.x).toBeGreaterThan(fieldBounds.x);
 expect(triggerBounds.x+triggerBounds.width).toBeLessThan(fieldBounds.x+fieldBounds.width);
 expect(triggerBounds.y).toBeGreaterThan(fieldBounds.y);
 expect(triggerBounds.y+triggerBounds.height).toBeLessThan(fieldBounds.y+fieldBounds.height);
 const switches=settings.getByRole('switch');
 await expect(switches).toHaveCount(5);
 expect(await switches.evaluateAll(nodes=>nodes.map(node=>node.getAttribute('aria-checked')))).toEqual(['true','false','true','false','false']);
 await trigger.press('Escape');
 await field.fill('دين إلا');
 await expect(page.locator('.quick-search-status')).toContainText('نتیجه‌ای');
 await trigger.click();
 await settings.getByRole('switch',{name:'پذیرش واژهٔ میانی'}).click();
 await expect(page).toHaveURL(/\/s\/12\/a\/76(?:\/w\/\d+)?$/);
 await settings.getByRole('switch',{name:'شامل بخشی از واژه'}).click();
 await trigger.press('Escape');
 await field.fill('إلا دين');
 await expect(page.locator('.quick-search-status')).toContainText('نتیجه‌ای');
 await trigger.click();
 await settings.getByRole('switch',{name:'پذیرش ترتیب متفاوت'}).click();
 await expect(page.locator('.quick-search-status .analysis-position-button')).toBeVisible();
 await page.reload();
 await page.locator('.reader-quick-search-trigger').click();
 await trigger.click();
 expect(await switches.evaluateAll(nodes=>nodes.map(node=>node.getAttribute('aria-checked')))).toEqual(['false','false','true','true','true']);
});

for (const theme of ['paper','night']) test('quick search swaps only the microphone for clear in '+theme, async ({page})=>{
 const desktop=page.viewportSize().width>=1024;
 await page.setViewportSize(desktop?{width:1439,height:917}:{width:390,height:844});
 await page.addInitScript(theme=>{
  localStorage.setItem('mushaf.theme',JSON.stringify(theme));
  localStorage.setItem('mubarak.ui-language.v1','fa');
  localStorage.setItem('mushaf.safavi-default.v1','true');
  window.SpeechRecognition=class {abort(){}};
 },theme);
 await page.goto('/s/2/a/85');
 await page.locator('.reader-quick-search-trigger').click();
 await expect(page.locator('html')).toHaveAttribute('data-theme',theme);
 const quick=page.locator('.quick-surah-search');
 const back=quick.getByRole('button',{name:'بستن جست‌وجوی سریع'});
 const mic=quick.locator('.dictation-button:has(.lucide-mic)');
 const field=quick.getByRole('searchbox');
 const gear=quick.locator('.quick-search-settings summary');
 await expect(back.locator('.lucide-arrow-right')).toBeVisible();
 await expect(mic).toBeVisible();
 await expect(quick.locator('.lucide-x')).toHaveCount(0);
 const box=await field.boundingBox(), micBox=await mic.boundingBox(), gearBox=await gear.boundingBox();
 if(!desktop) expect((await back.boundingBox()).x).toBeGreaterThanOrEqual(box.x+box.width);
 await field.fill('هدی');
 await expect(page.locator('[data-quick-search-return]')).toBeVisible({timeout:20000});
 const clear=quick.getByRole('button',{name:'پاک کردن عبارت'});
 await expect(mic).toHaveCount(0);
 expect(await clear.boundingBox()).toEqual(micBox);
 expect(await gear.boundingBox()).toEqual(gearBox);
 expect(await field.boundingBox()).toEqual(box);
 await clear.click();
 await expect(field).toHaveValue('');
 await expect(mic).toBeVisible();
 await expect(page.locator('.quick-search-return .lucide-x:visible, .quick-surah-search .lucide-x:visible')).toHaveCount(0);
 await back.click();
 await expect(page.locator('.reader-quick-search-trigger')).toBeVisible();
});

test('Ctrl+F opens quick search and selects the current query on repeat',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('mubarak.ui-language.v1','fa'));
 await page.goto('/s/20/a/1');
 await expect(page.locator('.reader-quick-search-trigger')).toBeVisible();
 await page.keyboard.press('Control+f');
 const input=page.locator('.quick-surah-search input[type=search]');
 await expect(input).toBeFocused();
 await input.fill('مبارک');
 await page.keyboard.press('Control+f');
 expect(await input.evaluate(el=>el.value.slice(el.selectionStart,el.selectionEnd))).toBe('مبارک');
});

test('quick search treats the conjunction in Muhammad 5 as a separate intervening word', async ({page}) => {
  await page.addInitScript(() => localStorage.setItem('mubarak.ui-language.v1', 'fa'))
  await page.goto('/s/47')
  await page.locator('.reader-quick-search-trigger').click()
  await page.locator('.quick-surah-search input[type=search]').fill('هدی لِ')
  await expect(page.locator('.quick-search-status')).toContainText('نتیجه‌ای')
  const settings = page.locator('.quick-search-settings')
  await settings.locator('summary').click()
  await settings.getByRole('switch', {name:'پذیرش واژهٔ میانی'}).click()
  await expect(page).toHaveURL(/\/s\/47\/a\/5(?:\/w\/\d+)?$/)
})
