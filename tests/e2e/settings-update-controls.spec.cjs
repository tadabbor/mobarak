const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('mubarak.ui-language.v1', 'fa'));
});

function openMenu(page) {
  return page.getByRole('button', { name: 'منوی برنامه', exact: true }).click();
}

test('About and Bale support share a row, the version stays at its safe bottom, and About returns to the menu', async ({ page }) => {
  await page.goto('/s/1');
  await openMenu(page);
  const menu = page.locator('.drawer');
  const about = menu.locator('.drawer-footer-about');
  const footer = menu.locator('.drawer-version-footer');
  await expect(footer.locator('.drawer-settings')).toHaveText(['تنظیمات']);
  await expect(about).toHaveText('درباره مبارک');
  const help = footer.getByRole('link', {name:'پشتیبانی مبارک'});
  await expect(help).toHaveAttribute('href','https://ble.ir/mobarak_bot');
  expect(Math.abs((await help.boundingBox()).y - (await about.boundingBox()).y)).toBeLessThan(1);
  const report = footer.getByRole('button', {name:'گزارش مشکل'});
  const [supportBox, reportBox, settingsBox] = await Promise.all([help.boundingBox(), report.boundingBox(), footer.locator('.drawer-settings').boundingBox()]);
  expect(reportBox.y).toBeGreaterThan(supportBox.y + supportBox.height);
  expect(reportBox.x).toBeCloseTo(supportBox.x, 0);
  expect(reportBox.y).toBeCloseTo(settingsBox.y, 0);
  expect(reportBox.height).toBeGreaterThanOrEqual(44);
  await expect(footer).toContainText(/نسخه [۰-۹.]+/);
  const row = footer.locator('.drawer-version-meta');
  await expect(row.getByRole('button', { name: 'تاریخچهٔ نسخه‌ها' })).toBeVisible();
  await expect(row.getByRole('button')).toHaveCount(2);
  await expect(row.locator('.drawer-mode-button')).toBeVisible();
  await expect(row).not.toContainText(/دانلود|بررسی به‌روزرسانی/);
  expect(await row.evaluate(element => {
    const targets = Array.from(element.querySelectorAll('button'));
    const buttons = targets.map(button => button.getBoundingClientRect());
    const gap = Math.max(buttons[0].x, buttons[1].x) - Math.min(buttons[0].right, buttons[1].right);
    const rows = element.parentElement.querySelectorAll('.drawer-settings, .drawer-footer-about, .drawer-history-button');
    const edges = Array.from(rows, r => [...r.querySelectorAll('span')].find(el=>el.clientWidth).getBoundingClientRect().right);
    return Math.max(...edges) - Math.min(...edges) < 1 &&
      gap >= 6 && targets.every(el => parseFloat(getComputedStyle(el).borderWidth) >= 1) &&
      buttons.every(box => box.height >= 44 && box.width >= 44 && Math.abs(box.y - buttons[0].y) < 1) &&
      element.scrollWidth === element.clientWidth &&
      getComputedStyle(element).backgroundColor === 'rgba(0, 0, 0, 0)';
  })).toBe(true);
  await page.setViewportSize({ width: page.viewportSize().width, height: 360 });
  await page.evaluate(() => document.documentElement.style.setProperty('--native-safe-area-bottom', '24px'));
  await expect.poll(async () => {
    const [panel, bottom] = await Promise.all([menu.boundingBox(), footer.boundingBox()]);
    return Math.round(panel.y + panel.height - bottom.y - bottom.height);
  }).toBe(24);
  await about.click();
  const panel = page.getByRole('dialog', { name: 'درباره مبارک', exact: true });
  await expect(panel).toBeVisible();
  await expect(panel.locator('.about-mobarak img')).toHaveAttribute('src', '/icons/logo-5-192.png');
  await expect(panel.locator('.about-meaning strong')).toHaveCount(6);
  await expect(panel.locator('.about-perks li')).toHaveCount(3);
  expect(await panel.locator('.about-verse-ending').evaluate(end => {
    const word = document.createRange();
    word.selectNodeContents(end.firstChild);
    const reference = end.querySelector('.about-reference').getBoundingClientRect();
    const line = word.getBoundingClientRect();
    return reference.top < line.bottom && reference.bottom > line.top;
  })).toBe(true);
  await panel.getByRole('button', { name: 'معرفی به دیگران' }).click();
  const share = page.getByRole('dialog', { name: 'معرفی مبارک' });
  await expect(share.getByRole('textbox')).toHaveValue(/https:\/\/mobarak.app$/);
  await expect(share.getByRole('button', { name: 'کپی متن و لینک' })).toBeVisible();
  await share.getByRole('button', { name: 'بستن' }).click();
  await panel.getByRole('button', { name: 'مشارکت در توسعه' }).click();
  const develop = page.getByRole('dialog', { name: 'مشارکت در توسعه' });
  await expect(develop.getByRole('link')).toHaveAttribute('href', 'https://github.com/MohsenIT/mobarak');
  await develop.getByRole('button', { name: 'بستن' }).click();
  await panel.getByRole('button', { name: 'حمایت از مبارک' }).click();
  const support = page.getByRole('dialog', { name: 'حمایت از مبارک' });
  await expect(support).toContainText('مسیر حمایت مالی هنوز مشخص نشده است.');
  await support.getByRole('button', { name: 'بستن' }).click();
  await page.goBack();
  await expect(about).toBeFocused();
  await about.click();
  await panel.getByRole('button', { name: 'بازگشت به منوی اصلی' }).click();
  await expect(footer).toBeVisible();
  await menu.getByRole('button', { name: 'تنظیمات', exact: true }).click();
  await expect(page.locator('.settings-screen-tabs')).not.toContainText(/درباره|به‌روزرسانی/);
});

test('version history opens from the menu and update status distinguishes success from failure', async ({ page }) => {
  const version = await (await page.request.get('/api/version')).json().catch(() => null);
  test.skip(!version?.version, 'The static installer checks GitHub Releases instead of the web version endpoint.');
  let update = 'latest';
  await page.route('**/api/version', route => update === 'error' ? route.abort() :
    route.fulfill({ json: update === 'latest' ? version : { ...version, version: 'new-build' } }));
  await page.goto('/s/1');
  await openMenu(page);
  const footer = page.locator('.drawer-version-footer');
  await expect(footer).not.toContainText('به‌روزرسانی جدید');
  await footer.getByRole('button', { name: 'تاریخچهٔ نسخه‌ها' }).click();
  const notes = page.locator('.release-notes-dialog');
  await expect(notes.locator('.release-notes-list section').first()).toBeVisible();
  const check = notes.getByRole('button', { name: 'بررسی به‌روزرسانی' });
  await check.click();
  await expect(notes.getByRole('status')).toHaveText('برنامه به‌روز است.');
  update = 'error';
  await check.click();
  await expect(notes.getByRole('status')).toContainText('بررسی یا دریافت انجام نشد');
  update = 'new';
  await notes.getByRole('button', { name: 'تلاش دوباره' }).click();
  await expect(notes).toContainText('نسخهٔ جدید آماده است');
  await expect(notes.getByText('دیدن تغییرات')).toHaveCount(0);
  await expect(notes.getByRole('button', { name: 'به‌روزرسانی', exact: true })).toBeVisible();
  await page.context().setOffline(true);
  await expect(notes.getByRole('status')).toContainText('آفلاین هستید');
});

test('the native menu identifies the installer separately and checks GitHub Releases', async ({ page }) => {
  const response = await page.request.get('/api/version');
  test.skip(response.ok(), 'This check runs against the static installer frontend.');
  await page.route('https://api.github.com/repos/tadabbor/mobarak/releases/latest', route =>
    route.fulfill({ json: { tag_name: 'fixture', assets: [
      { name: 'app-arm64-release.apk' },
      { name: 'Quran.Mubarak_99.0.0_x64_en-US.msi' },
    ] } }));
  await page.addInitScript(() => {
    Object.defineProperty(navigator,'userAgent',{value:'Windows NT 10.0; Win64; x64'});
    window.open = url => { window.externalUpdate = url; };
  });
  await page.goto('/s/1');
  const notice = page.locator('.app-update-notice');
  await expect(notice).toContainText('نسخهٔ جدید آماده است');
  await notice.locator('.app-update-button').click();
  await expect.poll(() => page.evaluate(() => window.externalUpdate)).toMatch(/github.com.*msi$/);
  await notice.locator('.app-update-later').click();
  await openMenu(page);
  await page.locator('.drawer-mode-button').click();
  await page.locator('.installation-guide summary').click();
  await expect(page.getByRole('link', { name: 'دانلود از گیت‌هاب' })).toHaveAttribute('href', 'https://github.com/tadabbor/mobarak/releases/latest');
  await expect(page.getByRole('link', { name: 'دانلود برای ویندوز' })).toHaveAttribute('href',/99.0.0_x64_en-US.msi$/);
});

test('About invokes the system share sheet on touch devices with Web Share', async ({ page }) => {
  await page.addInitScript(() => {
    const matchMedia = window.matchMedia.bind(window);
    window.matchMedia = query => query === '(pointer: coarse)' ? { matches: true } : matchMedia(query);
    Object.defineProperty(navigator, 'userAgent', {value:'iPhone'});
    navigator.share = async payload => { window.sharedMobarak = payload; };
  });
  await page.goto('/s/1');
  await openMenu(page);
  await page.locator('.drawer-footer-about').click();
  await page.getByRole('button', { name: 'معرفی به دیگران' }).click();
  expect(await page.evaluate(() => window.sharedMobarak)).toMatchObject({
    url: 'https://mobarak.app', text: expect.stringContaining('مبارک رو امتحان کن'),
  });
});

test('installer downloads are separate from web updates, recover from errors and return to the menu', async ({page}) => {
  const request = await page.request.get('/api/version');
  test.skip(!request.ok(), 'Web menu only');
  // iPadOS desktop mode must never recommend an Intel Mac download.
  await page.addInitScript(() => {
    Object.defineProperty(navigator,'userAgent',{value:'Macintosh; Intel Mac OS X'});
    Object.defineProperty(navigator,'language',{value:'en-US'});
    Object.defineProperty(navigator,'maxTouchPoints',{value:5});
    Object.defineProperty(navigator,'userAgentData',{value:undefined});
  });
  let requests = 0;
  await page.route('https://api.github.com/repos/tadabbor/mobarak/releases/latest', route => {
    requests++;
    return requests === 1 ? route.abort() : route.fulfill({json: {
      tag_name: 'offline-2026-12-27-214',
      assets: [
        {name:'Quran.Mubarak_0.2.214_amd64.deb',size:16673604},
        {name:'Quran.Mubarak_0.2.214_x64_en-US.msi'},
        {name:'app-arm64-release.apk'}, {name:'SHA256SUMS.txt'}, {name:'Quran.Mubarak_0.2.214_x64.dmg'},
      ],
    }});
  });
  await page.goto('/s/1');
  await openMenu(page);
  const footer = page.locator('.drawer-version-footer');
  await footer.locator('.drawer-mode-button').click();
  const guide = page.locator('.installation-guide');
  await expect(guide.locator('ol li')).toHaveText([/اشتراک‌گذاری در سافاری/, /افزودن به صفحهٔ اصلی/, /افزودن/]);
  await expect(guide.locator('ol small')).toHaveText(['Share','Add to Home Screen','Add']);
  const installers = guide.locator('.installer-others summary');
  await expect(installers).toBeVisible();
  expect(requests).toBe(0);
  await installers.click();
  const dialog = page.locator('.installation-guide');
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await expect(dialog.getByRole('link',{name:'دانلود از گیت‌هاب'})).toHaveAttribute('href','https://github.com/tadabbor/mobarak/releases/latest');
  await dialog.getByRole('button',{name:'تلاش دوباره'}).click();
  await expect(dialog.getByRole('status')).toHaveText('نسخه ۰.۲.۲۱۴');
  await expect(dialog.getByRole('link',{name:/DEB amd64/})).toHaveAttribute('href','https://github.com/tadabbor/mobarak/releases/download/offline-2026-12-27-214/Quran.Mubarak_0.2.214_amd64.deb');
  await expect(dialog.locator('.installer-suggestion')).toHaveCount(0);
  await expect(dialog.locator('details h3')).toHaveText(['اندروید','ویندوز','مک','لینوکس']);
  await expect(dialog.getByRole('link',{name:/DEB amd64/})).toContainText('اوبونتو و دبیان');
  await expect(dialog.getByRole('link',{name:/APK arm64/})).toContainText('آرم ۶۴ بیتی');
  await expect(dialog.getByRole('link',{name:/MSI x64/})).toContainText('نصب سازمانی');
  await expect(dialog.locator('.installer-files a')).toHaveCount(4);
  await expect(dialog.getByRole('link',{name:'نسخه‌های قدیمی‌تر'})).toHaveAttribute('href','https://github.com/tadabbor/mobarak/releases');
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await dialog.getByRole('button',{name:'بستن'}).click();
  await expect(footer.locator('.drawer-mode-button')).toBeFocused();
  await footer.getByRole('button',{name:'تاریخچهٔ نسخه‌ها'}).click();
  await expect(page.locator('.release-notes-dialog')).toBeVisible();
});

test('preview upcoming notes independently of the installed history, then retry a failed update', async ({page}) => {
  const request = await page.request.get('/api/version');
  test.skip(!request.ok(), 'Web menu only');
  let payload = await request.json();
  await page.route('**/api/version', route => route.fulfill({json:payload}));
  await page.route('**/*_refresh=*',route => route.abort());
  await page.goto('/s/1');
  await openMenu(page);
  const footer = page.locator('.drawer-version-footer');
  await footer.locator('.drawer-history-button').click();
  const notes = page.locator('.release-notes-dialog');
  await expect(notes.getByRole('status')).toHaveText('برنامه به‌روز است.');
  const release = {version:'99.0.0', date:'2026-12-27', title:'عنوان آزمایشی', changes:['تغییر آزمایشی']};
  payload = {version:'test-release',releases:[release]};
  await notes.getByRole('button',{name:'بررسی به‌روزرسانی'}).click();
  await notes.getByRole('button',{name:'دیدن تغییرات'}).click();
  await expect(notes).toContainText('تغییر آزمایشی');
  await expect(notes.locator('.release-notes-list section')).toHaveCount(1);
  await notes.locator('.release-action-secondary').click();
  await expect(notes.locator('.release-notes-list section').first()).toBeVisible();
  await expect(notes).not.toContainText('تغییر آزمایشی');
  await notes.getByRole('button',{name:'به‌روزرسانی',exact:true}).click();
  await expect(notes.getByRole('status')).toContainText('دریافت نسخه انجام نشد');
  await expect(notes.getByRole('button',{name:'تلاش دوباره'})).toBeVisible();
});

test('standalone mode remains explicit on a narrow device with a pending release', async ({page}) => {
  test.skip(!(await page.request.get('/api/version')).ok(), 'Web only');
  await page.route('**/api/version', route => route.fulfill({ json:{version:'next-beta', channel:'beta', betaNote:'آزمایش'} }));
  await page.addInitScript(() => {
    Object.defineProperty(navigator,'standalone',{value:true});
    Object.defineProperty(navigator,'platform',{value:'Linux aarch64'});
    Object.defineProperty(navigator,'userAgent',{value:'Android'});
    Object.defineProperty(navigator,'userAgentData',{value:undefined});
  });
  await page.route('https://api.github.com/repos/tadabbor/mobarak/releases/latest', route =>
    route.fulfill({ json:{tag_name:'fixture',assets:[
      {name:'app-arm64-release.apk'}, {name:'app-arm-release.apk'}, {name:'app_x64-setup.exe'},
    ]} }));

  await page.setViewportSize({width:320,height:680});
  await page.goto('/s/1');
  await openMenu(page);
  const row = page.locator('.drawer-version-meta');
  await expect(row.locator('.drawer-update-dot')).toBeVisible();
  await expect(row.locator('.drawer-mode-button')).toHaveText('وب‌اپ نصب‌شده');
  expect(await row.evaluate(el => [...el.querySelectorAll('span')].every(item=>item.scrollWidth<=item.clientWidth))).toBe(true);
  await row.locator('.drawer-mode-button').click();
  await expect(page.locator('.installation-guide')).not.toContainText('نصب از مرورگر');
  const guide=page.locator('.installation-guide');
  await expect(guide).not.toContainText('ذخیرهٔ قرآن');
  await expect(guide.getByRole('link')).toHaveCount(1);
  await expect(guide.getByRole('link')).toHaveAttribute('href',/arm64-release.apk$/);
  await expect(guide.locator('.web-install, .install-or')).toHaveCount(0);
});

test('a deferred browser install can be used once and never relabels a browser tab as standalone',async({page})=>{
  test.skip(!(await page.request.get('/api/version')).ok(), 'Web only');
  await page.goto('/s/1');
  await expect(page.locator('.reader-toolbar')).toBeVisible();
  await page.evaluate(()=>{
    const event = new Event('beforeinstallprompt',{cancelable:true});
    event.prompt=async()=>{window.prompted=true;window.dispatchEvent(new Event('appinstalled'));};
    window.dispatchEvent(event);
  });
  await openMenu(page);
  await expect(page.locator('.drawer-mode-button')).toHaveText('نصب مبارک');
  await page.locator('.drawer-mode-button').click();
  const guide=page.locator('.installation-guide');
  await expect(guide.locator('button.web-choice')).toHaveText('نصب وب‌اپ');
  await expect(guide.locator('[data-slot=dialog-description]')).toContainText('با نصب مبارک می‌توانید قرآن را آفلاین بخوانید.');
  await expect(guide.locator('button.web-choice')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  await expect(guide).not.toContainText(/به‌روزرسانی آسان|نیاز به مرورگر سازگار/);
  await expect(guide.locator('.install-offline-note')).toHaveCount(0);
  await expect(guide).not.toContainText('ذخیرهٔ قرآن');
  await guide.getByRole('button',{name:'نصب وب‌اپ'}).click();
  await expect(guide).toContainText('مبارک نصب شد');
  await expect(guide).not.toContainText('با نصب مبارک');
  await expect(guide.getByRole('button',{name:'نصب وب‌اپ'})).toHaveCount(0);
  await expect(guide).toContainText('در مرورگر');
});

for (const granted of [true, false]) {
  test('direct web install without a deferred event, confirmed=' + granted,async({page})=>{
    test.skip(!(await page.request.get('/api/version')).ok(), 'Web only');
    await page.addInitScript(granted=>{
      window.addEventListener('beforeinstallprompt',event=>event.stopImmediatePropagation());
      Object.defineProperty(navigator,'install',{value:async function(){
        if (!navigator.userActivation.isActive || this !== navigator) throw new Error();
        window.requestedInstall=true;
        if (!granted) throw new DOMException('Dismissed','AbortError');
        return {manifestId:location.origin+'/'};
      }});
    },granted);
    await page.goto('/s/1');
    await openMenu(page);
    await page.locator('.drawer-mode-button').click();
    const guide=page.locator('.installation-guide');
    await expect(guide.locator('[data-slot=dialog-description]')).toContainText('در مرورگر');
    await guide.getByRole('button',{name:'نصب وب‌اپ'}).click();
    expect(await page.evaluate(()=>window.requestedInstall)).toBe(true);
    if (granted) await expect(guide).toContainText('مبارک نصب شد');
    else {
      await expect(guide).not.toContainText('مبارک نصب شد');
      await expect(guide.locator('.web-install ol')).toBeVisible();
    }
  });
}

test('the device suggestion is the first download and every other asset stays available once', async ({page}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', {value:'Mozilla/5.0 (Linux; Android 10; K)'});
    Object.defineProperty(navigator, 'userAgentData', {value:{
      platform:'Android', getHighEntropyValues:async () => ({architecture:'arm',bitness:'64'}),
    }});
  });
  const files = ['app-arm-release.apk','app-arm64-release.apk','app-x86-release.apk',
    'Quran.Mubarak_0.2.214_x64_en-US.msi','Quran.Mubarak_0.2.214_amd64.deb'];
  await page.route('https://api.github.com/repos/tadabbor/mobarak/releases/latest', route =>
    route.fulfill({ json:{ tag_name:'test', assets:files.map(name=>({name,size:20000000})) } }));
  await page.goto('/s/1');
  await openMenu(page);
  await page.locator('.drawer-mode-button').click();
  const web = (await page.request.get('/api/version')).ok();
  if (!web) await page.locator('.installation-guide summary').click();
  const dialog = page.locator('.installation-guide');
  await expect(page.getByRole('dialog')).toHaveCount(1);
  const links = dialog.locator('.installer-files a');
  await expect(dialog.getByRole('region',{name:'پیشنهاد برای این دستگاه'})).toContainText('اندروید');
  await expect(links.first()).toHaveAttribute('href',/\/app-arm64-release\.apk$/);
  await expect(links.first()).toContainText('آرم ۶۴ بیتی');
  if (web) {
    await expect(dialog.locator('.install-or')).toHaveText('یا');
    const steps=dialog.locator('.web-install ol');
    await expect(steps).toBeVisible();
    await expect(steps.locator('li')).toHaveCount(3);
    await expect(steps).toContainText('افزودن به صفحهٔ اصلی');
    await expect(dialog.locator('summary.web-choice')).not.toContainText('پیشنهادی');
    await expect(dialog.locator('[data-slot=dialog-description]')).toContainText('آفلاین');
    await expect(dialog.locator('.chrome-mobile')).toBeVisible();
    await steps.locator('button').nth(1).click();
    await expect(dialog.locator('.chrome-menu [data-target]')).toBeVisible();
    await steps.locator('button').last().click();
    await expect(dialog.locator('.chrome-sheet')).toBeVisible();
    await expect(dialog.locator('.chrome-submenu')).toHaveCount(0);
    await expect(dialog).not.toContainText(/به‌روزرسانی آسان|نیاز به مرورگر سازگار/);
    await expect(dialog.locator('.installer-suggestion')).not.toContainText('آفلاین');
    await expect(dialog.locator('.installer-suggestion')).not.toContainText('دانلود فایل برای هر به‌روزرسانی');
    await dialog.locator('.web-choice').click();
    await expect(steps).toBeHidden();
    await dialog.locator('.web-choice').click();
    await expect(steps).toBeVisible();
    await expect(dialog.getByRole('link')).toHaveCount(1);
    await dialog.locator('.installer-others summary').click();
    await expect(page.getByRole('dialog')).toHaveCount(1);
  }
  expect(await links.evaluateAll(items=>items.map(a=>a.href.split('/').pop()).sort())).toEqual([...files].sort());
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});

for(const [source,label] of [['play','گوگل‌پلی'],['bazaar','بازار'],['microsoft','فروشگاه مایکروسافت']]){
  test('automatic update stays with '+source+' and never polls GitHub',async({page})=>{
    test.skip((await page.request.get('/api/version')).ok(), 'Static client only');
    let github=0;
    await page.route('https://api.github.com/**',r=>{ github++; return r.abort() });
    await page.addInitScript(source=>{
      window.commands=[];
      const respond=cmd=>{window.commands.push(cmd.op);return {id:cmd.id,source,status:'available'}};
      if(source==='microsoft')window.__TAURI_INTERNALS__={invoke:async(name,cmd)=>respond(cmd)};
      else {
        Object.defineProperty(navigator,'userAgent',{value:'Android'});
        window.QuranNativeUpdates={postMessage(data){
          const result=respond(JSON.parse(data));
          queueMicrotask(()=>this.onmessage({data:JSON.stringify(result)}));
        }};
      }
    },source);
    await page.goto('/s/1');
    const notice=page.locator('.app-update-notice');
    await expect(notice).toContainText(label);
    await notice.locator('.app-update-button').click();
    expect(await page.evaluate(()=>window.commands)).toEqual(['check','open']);
    await notice.locator('.app-update-later').click();
    await openMenu(page);
    await page.locator('.drawer-mode-button').click();
    await expect(page.locator('.installation-guide')).toContainText(label);
    expect(github).toBe(0);
  });
}

test('direct APK updates use the native ABI and open the matching GitHub asset', async ({page})=>{
  test.skip((await page.request.get('/api/version')).ok(), 'Static client only');
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'userAgent',{value:'Android'});
    window.QuranNativeUpdates={postMessage(data){
      const {id,url}=JSON.parse(data);
      if (url) window.updateUrl=url;
      this.onmessage({data:JSON.stringify({id,source:'github',abi:'arm',status:'unknown'})});
    }};
  });
  await page.route('https://api.github.com/repos/tadabbor/mobarak/releases/latest', route =>
    route.fulfill({ json:{tag_name:'fixture',assets:[
      {name:'app-arm64-release.apk'},{name:'app-arm-release.apk'},{name:'Quran.Mubarak_99.0.0_x64_en-US.msi'},
    ]} }));
  await page.goto('/s/1');
  await page.locator('.app-update-button').click();
  expect(await page.evaluate(()=>window.updateUrl)).toBe('https://github.com/tadabbor/mobarak/releases/download/fixture/app-arm-release.apk');
});

test('web guide shows the Chrome menu path and a fallback for embedded browsers', async ({page})=>{
  test.skip(!(await page.request.get('/api/version')).ok(), 'Web only');
  await page.addInitScript(()=>{
    window.addEventListener('beforeinstallprompt',event=>event.stopImmediatePropagation());
    Object.defineProperty(navigator,'install',{value:undefined});
    Object.defineProperty(navigator,'language',{value:'en-US'});
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async url=>{window.copiedURL=url;}}});
  });
  await page.route('https://api.github.com/repos/tadabbor/mobarak/releases/latest',r=>r.abort());
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/s/20/a/1');
  await openMenu(page);
  await page.locator('.drawer-mode-button').click();
  const dialog=page.locator('.installation-guide');
  await expect(dialog.locator('ol li')).toHaveText([/سه‌نقطه در کروم/, /پخش محتوا، ذخیره، و هم‌رسانی/, /نصب صفحه به‌عنوان برنامه/]);
  await expect(dialog.locator('ol small')).toHaveText(['Cast, save, and share','Install page as app']);
  const scene=dialog.locator('.chrome-window');
  await expect(scene).toHaveAttribute('dir','ltr');
  await expect(scene.locator('.chrome-pointer')).toHaveCSS('animation-name','none');
  await expect(scene.locator('.chrome-menu')).toHaveCount(0);
  await dialog.locator('ol button').last().click();
  await expect(scene.locator('.chrome-submenu [data-target]')).toContainText('Install page as app');
  await expect(dialog.locator('.demo-caption')).toHaveText('نصب صفحه به‌عنوان برنامه');
  await expect(dialog.locator('.install-missing, .install-browser-link')).toHaveCount(0);
  const replay=dialog.getByRole('button',{name:'پخش دوبارهٔ راهنما'});
  await expect(replay).toBeHidden();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await replay.click();
  await expect(scene).toHaveAttribute('data-step','0');
  await expect(scene.locator('.chrome-dots .chrome-pointer')).toHaveCSS('animation-name','chrome-point');
  await expect(scene.locator('.chrome-menu [data-target]').first()).toContainText('Cast, save, and share');
  await expect(scene.locator('.chrome-submenu [data-target]')).toContainText('Install page as app');
  await expect(dialog.locator('ol li')).toHaveCount(3);
  await expect(dialog.getByText('مبارک نصب شد',{exact:false})).toHaveCount(0);
  await page.addInitScript(()=>Object.defineProperty(navigator,'userAgent',{value:'Linux; Android; wv) Chrome/133 Mobile Safari'}));
  await page.reload();
  await openMenu(page);
  await page.locator('.drawer-mode-button').click();
  await expect(dialog.getByRole('button',{name:'کپی لینک'})).toBeVisible();
  await dialog.getByRole('button',{name:'کپی لینک'}).click();
  await expect(dialog.getByText('لینک کپی شد')).toBeVisible();
  expect(await page.evaluate(()=>window.copiedURL)).toBe(new URL(page.url()).origin+new URL(page.url()).pathname);
  await expect(dialog.locator('.install-missing')).toHaveCount(0);
});

test('iPhone Safari shows Share, Add to Home Screen and confirmation without starting an install',async({page})=>{
  test.skip(!(await page.request.get('/api/version')).ok(), 'Web only');
  await page.addInitScript(()=>{
    window.addEventListener('beforeinstallprompt',event=>event.stopImmediatePropagation());
    Object.defineProperty(navigator,'install',{value:undefined});
    Object.defineProperty(navigator,'language',{value:'en-US'});
    Object.defineProperty(navigator,'userAgent',{value:'iPhone OS 18_6 AppleWebKit Version/26.0 Mobile Safari'});
    Object.defineProperty(navigator,'userAgentData',{value:undefined});
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/s/20/a/1');
  await openMenu(page);
  await page.locator('.drawer-mode-button').click();
  const dialog=page.locator('.installation-guide');
  const scene=dialog.locator('.safari-window');
  const steps=dialog.locator('ol button');
  await expect(steps).toHaveCount(4);
  await expect(scene.locator('.safari-compact [data-tap]')).toBeVisible();
  await expect(dialog.locator('.install-replay')).toBeHidden();
  await steps.nth(1).click();
  await expect(scene.locator('[data-tap]')).toHaveText('Share');
  await steps.nth(2).click();
  await expect(scene.locator('[data-tap]')).toHaveText('Add to Home Screen');
  await steps.last().click();
  await expect(scene.locator('.safari-toggle')).toHaveText('Open as Web App');
  await expect(scene.locator('[data-tap]')).toHaveText('Add');
  await expect(dialog.locator('.demo-caption')).toContainText('افزودن');
  await expect(dialog).not.toContainText('مبارک نصب شد');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await dialog.locator('.install-replay').click();
  await expect(scene.locator('.safari-compact [data-tap]')).toBeVisible();
  await expect(scene.locator('.safari-share')).toBeVisible();
  await expect(scene.locator('.safari-confirm')).toBeVisible();
});
