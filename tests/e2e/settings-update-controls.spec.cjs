const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('mubarak.ui-language.v1', 'fa'));
});

function openMenu(page) {
  return page.getByRole('button', { name: 'منوی برنامه', exact: true }).click();
}

test('About is last in the menu, the version stays at its safe bottom, and About returns to the menu', async ({ page }) => {
  await page.goto('/s/1');
  await openMenu(page);
  const menu = page.locator('.drawer');
  const about = menu.locator('.drawer-footer-about');
  const footer = menu.locator('.drawer-version-footer');
  await expect(footer.locator('.drawer-footer-row')).toHaveText(['تنظیمات', 'درباره قرآن مبارک']);
  await expect(footer).toContainText(/نسخه [۰-۹.]+/);
  const row = footer.locator('.drawer-version-meta');
  await expect(row.getByRole('button', { name: 'تاریخچهٔ نسخه‌ها' })).toBeVisible();
  await expect(row.getByRole('button', { name: 'نسخه‌های نصبی' })).toBeVisible();
  expect(await row.evaluate(element => {
    const buttons = Array.from(element.querySelectorAll('button'), button => button.getBoundingClientRect());
    const rows = element.parentElement.querySelectorAll('.drawer-footer-row, .drawer-history-button');
    const edges = Array.from(rows, r => r.querySelector('span').getBoundingClientRect().right);
    return Math.max(...edges) - Math.min(...edges) < 1 &&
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
  const panel = page.getByRole('dialog', { name: 'درباره قرآن مبارک', exact: true });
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
  await expect(footer.getByRole('status')).toHaveText('برنامه به‌روز است.');
  await footer.getByRole('button', { name: 'تاریخچهٔ نسخه‌ها' }).click();
  const notes = page.locator('.release-notes-dialog');
  await expect(notes).toBeVisible();
  await expect(notes.locator('.release-notes-list section').first()).toBeVisible();
  await notes.locator('.release-action-secondary').click();
  const check = footer.getByRole('button', { name: 'بررسی به‌روزرسانی' });
  await expect(check).toHaveAttribute('title', 'بررسی به‌روزرسانی');
  await expect(check).toHaveText('');
  await expect(footer.locator('.drawer-check-result')).toHaveCount(0);
  await check.click();
  await expect(footer.locator('.drawer-check-result')).toHaveText('برنامه به‌روز است.');
  await expect(footer.locator('.drawer-check-result')).toHaveCount(0);
  update = 'error';
  await check.click();
  await expect(footer.getByRole('status')).toContainText('بررسی یا دریافت انجام نشد');
  update = 'new';
  await footer.getByRole('button', { name: 'تلاش دوباره' }).click();
  await expect(footer).toContainText('نسخهٔ جدید آماده است');
  await expect(footer.getByText('دیدن تغییرات')).toHaveCount(0);
  await expect(footer.getByRole('button', { name: 'به‌روزرسانی', exact: true })).toBeVisible();
  await page.context().setOffline(true);
  await expect(footer.locator('.drawer-install')).toHaveCount(0);
  await check.click();
  await expect(footer.getByRole('status')).toContainText('آفلاین هستید');
});

test('the native menu identifies the installer separately and checks GitHub Releases', async ({ page }) => {
  const response = await page.request.get('/api/version');
  test.skip(response.ok(), 'This check runs against the static installer frontend.');
  await page.route('https://api.github.com/repos/tadabbor/mobarak/releases/latest', route =>
    route.fulfill({ json: { tag_name: 'fixture', assets: [
      { name: 'app-arm64-release.apk' },
      { name: 'Quran.Mubarak_99.0.0_x64_en-US.msi' },
    ] } }));
  await page.goto('/s/1');
  await openMenu(page);
  const footer = page.locator('.drawer-version-footer');
  await expect(footer).toContainText('نسخهٔ جدید آماده است');
  await footer.getByRole('button', { name: 'نسخه‌های نصبی' }).click();
  await expect(page.getByRole('link', { name: 'دانلود از گیت‌هاب' })).toHaveAttribute('href', 'https://github.com/tadabbor/mobarak/releases/latest');
  await expect(page.getByRole('link', { name: /MSI x64/ })).toBeVisible();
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
  const installers = footer.getByRole('button',{name:'نسخه‌های نصبی'});
  await expect(installers).toBeVisible();
  expect(requests).toBe(0);
  await installers.click();
  const dialog = page.getByRole('dialog',{name:'نسخه‌های نصبی'});
  await expect(dialog.getByRole('link',{name:'دانلود از گیت‌هاب'})).toHaveAttribute('href','https://github.com/tadabbor/mobarak/releases/latest');
  await dialog.getByRole('button',{name:'تلاش دوباره'}).click();
  await expect(dialog.getByRole('status')).toHaveText('نسخه ۰.۲.۲۱۴');
  await expect(dialog.getByRole('link',{name:/DEB amd64/})).toHaveAttribute('href','https://github.com/tadabbor/mobarak/releases/download/offline-2026-12-27-214/Quran.Mubarak_0.2.214_amd64.deb');
  await expect(dialog.locator('.installer-suggestion')).toHaveCount(0);
  await expect(dialog.getByRole('heading', { level:3 })).toHaveText(['اندروید','ویندوز','مک','لینوکس']);
  await expect(dialog.getByRole('link',{name:/DEB amd64/})).toContainText('اوبونتو و دبیان');
  await expect(dialog.getByRole('link',{name:/APK arm64/})).toContainText('آرم ۶۴ بیتی');
  await expect(dialog.getByRole('link',{name:/MSI x64/})).toContainText('نصب سازمانی');
  await expect(dialog.locator('.installer-files a')).toHaveCount(4);
  await expect(dialog.getByRole('link',{name:'نسخه‌های قدیمی‌تر'})).toHaveAttribute('href','https://github.com/tadabbor/mobarak/releases');
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await dialog.getByRole('button',{name:'بستن'}).click();
  await expect(installers).toBeFocused();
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
  await expect(footer.getByRole('status')).toHaveText('برنامه به‌روز است.');
  const release = {version:'99.0.0', date:'2026-12-27', title:'عنوان آزمایشی', changes:['تغییر آزمایشی']};
  payload = {version:'test-release',releases:[release]};
  await footer.getByRole('button',{name:'بررسی به‌روزرسانی'}).click();
  const preview = footer.getByRole('button',{name:'دیدن تغییرات'});
  await preview.click();
  const notes = page.locator('.release-notes-dialog');
  await expect(notes).toContainText('تغییر آزمایشی');
  await expect(notes.locator('.release-notes-list section')).toHaveCount(1);
  await notes.locator('.release-action-secondary').click();
  await expect(preview).toBeFocused();
  await footer.getByRole('button',{name:'تاریخچهٔ نسخه‌ها'}).click();
  await expect(notes.locator('.release-notes-list section').first()).toBeVisible();
  await expect(notes).not.toContainText('تغییر آزمایشی');
  await notes.locator('.release-action-secondary').click();
  await footer.getByRole('button',{name:'به‌روزرسانی',exact:true}).click();
  await expect(footer.getByRole('status')).toContainText('دریافت نسخه انجام نشد');
  await expect(footer.getByRole('button',{name:'تلاش دوباره'})).toBeVisible();
});

test('narrow menu keeps the version and download accessible on one line even with pending notes', async ({page}) => {
  const request = await page.request.get('/api/version');
  test.skip(!request.ok(), 'Web menu only');
  let payload = await request.json();
  await page.route('**/api/version', route => route.fulfill({ json:payload }));
  await page.setViewportSize({width:320,height:680});
  await page.goto('/s/1');
  await openMenu(page);
  const row = page.locator('.drawer-version-meta');
  const expectOneLine = async () => {
    const version = row.locator('.drawer-history-button span:visible');
    await expect(version).toHaveText(/[۰-۹.]+/);
    expect(await version.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await row.evaluate(el => {
      const buttons = Array.from(el.querySelectorAll('button'), b => b.getBoundingClientRect());
      return el.scrollWidth === el.clientWidth && buttons.every(b =>
        b.width >= 44 && b.height >= 44 && Math.abs(b.top - buttons[0].top) < 1);
    })).toBe(true);
  };
  await expect(row.getByRole('status')).toHaveText('برنامه به‌روز است.');
  await expectOneLine();
  payload = { version:'next-beta', channel:'beta', betaNote:'آزمایش' };
  await row.getByRole('button',{name:'بررسی به‌روزرسانی'}).click();
  await expect(row.getByRole('button',{name:'دیدن تغییرات'})).toBeVisible();
  await expect(row.getByRole('button',{name:'نسخه‌های نصبی'})).toBeVisible();
  await expectOneLine();
});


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
  await page.getByRole('button',{name:'نسخه‌های نصبی'}).click();
  const dialog = page.locator('.installer-dialog');
  const links = dialog.locator('.installer-files a');
  await expect(dialog.getByRole('region',{name:'پیشنهاد برای این دستگاه'})).toContainText('اندروید');
  await expect(links.first()).toHaveAttribute('href',/\/app-arm64-release\.apk$/);
  await expect(links.first()).toContainText('آرم ۶۴ بیتی');
  expect(await links.evaluateAll(items=>items.map(a=>a.href.split('/').pop()).sort())).toEqual([...files].sort());
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});
