const {test,expect}=require('@playwright/test');
async function setup(page){
 await page.addInitScript(()=>{
  localStorage.setItem('mubarak.ui-language.v1','fa');
  localStorage.setItem('mushaf.safavi-default.v1','true');
 });
 // Answer the update check with the running build, so the update banner (which
 // would intercept clicks) never appears.
 const real=await (await page.request.get('/api/version')).json().catch(()=>null);
 await page.route('**/api/version',r=>r.fulfill({json:{version:real?.version??'fixture',releases:[]}}));
 await page.route('**/offline-manifest.json',r=>r.fulfill({json:{groups:{core:[]}}}));
}

test('release history paginates and restarts from the top when reopened',async({page})=>{
 await setup(page);
 await page.goto('/s/19',{waitUntil:'domcontentloaded'});
 await expect(page.locator('.reader-toolbar')).toBeVisible({timeout:20000});
 await page.getByRole('button',{name:'منوی برنامه',exact:true}).click();
 const screen=page.locator('.drawer-version-footer');
 await expect(screen).toBeVisible({timeout:20000});
 await screen.getByRole('button',{name:'تاریخچهٔ نسخه‌ها'}).click();

 const dialog=page.locator('.release-notes-dialog');
 await expect(dialog).toBeVisible({timeout:20000});
 const entries=dialog.locator('.release-notes-list > section');
 await expect(entries.first()).toBeVisible();
 await expect(entries).toHaveCount(5);
 const list=dialog.locator('.release-notes-list');
 await expect(entries.first().locator('.release-change').first()).toBeVisible();
 expect(await list.evaluate(el=>el.scrollHeight>el.clientHeight)).toBe(true);
 await expect(dialog.locator('.release-notes-more button')).toHaveCount(0);
 const filter=dialog.locator('.release-picker');
 const current=dialog.locator('[data-slot=dialog-description]');
 const box=await filter.boundingBox(), label=await current.boundingBox();
 expect(box.width).toBeLessThan(90);
 expect(Math.abs((box.y+box.height/2)-(label.y+label.height/2))).toBeLessThan(2);
 // The next page arrives before reaching the bottom, including offline.
 await page.context().setOffline(true);
 for (const count of [10,15]) {
  const offset=await list.evaluate(el=>{
   el.scrollTop=el.scrollHeight-el.clientHeight-120;
   return el.scrollTop;
  });
  await expect(entries).toHaveCount(count);
  expect(await list.evaluate(el=>el.scrollTop)).toBe(offset);
 }

 // The picker reaches entries beyond the rendered page, including offline.
 const picker=dialog.getByRole('combobox',{name:'نسخه',exact:true});
 const oldest=await picker.locator('option').last().getAttribute('value');
 await picker.selectOption(oldest);
 await expect(entries).toHaveCount(1);
 await expect(entries.first()).toHaveAttribute('aria-label','نسخه '+oldest.replace(/\d/g,n=>'۰۱۲۳۴۵۶۷۸۹'[n]));
 await expect(dialog.getByRole('button',{name:'نسخه‌های قدیمی‌تر'})).toHaveCount(0);

 // Close the dialog (the version panel stays open underneath), then reopen:
 // the list is back at its fresh first-open count, not the grown one.
 await dialog.locator('.release-action-secondary').click();
 await expect(dialog).not.toBeVisible();
 await screen.getByRole('button',{name:'تاریخچهٔ نسخه‌ها'}).click();
 await expect(dialog).toBeVisible({timeout:20000});
 await expect(entries.first()).toBeVisible();

 await expect(picker).toHaveValue('');
 await expect(entries).toHaveCount(5);
 expect(await list.evaluate(el=>el.scrollTop)).toBe(0);
});
