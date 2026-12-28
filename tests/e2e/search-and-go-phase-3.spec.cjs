const { expect, test } = require('@playwright/test');
const labels = require('../../src/messages/fa.json');
const rootControl = page => page.viewportSize().width >= 1024
  ? page.locator('[data-phase3-settings]').getByRole('switch', {name: labels['search.acceptRoots']})
  : page.locator('[data-phase3-roots]');
const rootAttribute = page => page.viewportSize().width >= 1024 ? 'aria-checked' : 'aria-pressed';

test.skip(process.env.SEARCH_AND_GO_PHASE_3_E2E !== '1', 'Run against the Search and Go Phase 3 preview.');

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('mubarak.ui-language.v1', 'fa');
    localStorage.setItem('mushaf.safavi-default.v1', 'true');
  });
  await page.route('**/api/version', route => route.fulfill({ json: { version: 'fixture', releases: [] } }));
});

test('notebook surah picker keeps desktop settings out of the navigation field', async ({page}) => {
  await page.setViewportSize({width:1126,height:917});
  await page.goto('/study?s=22');
  await page.locator('[data-study-go]').click();
  const panel=page.locator('[data-search-browse-panel]');
  await expect(panel.locator('[data-surah-row="22"]')).toBeInViewport();
  await expect(panel.locator('.search-and-go-header [data-phase3-settings]')).toHaveCount(0);
  await expect.poll(()=>panel.locator('.search-and-go-header').evaluate(el=>el.offsetHeight)).toBeLessThan(160);
  await panel.getByRole('combobox').click();
  await expect(page.locator('.search-filter-pane [data-phase3-settings]')).toBeVisible();
  await page.setViewportSize({width:390,height:797});
  await expect(page.locator('.search-page-input .phase3-settings-trigger')).toBeVisible();
  await expect(page.locator('.search-filter-pane')).toHaveCount(0);
});

async function expandFilters(toggle) {
  if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
}

async function showControls(page) {
  const controls = page.locator('[data-phase3-controls]');
  await expect(controls).toBeVisible();
  await expect(page.locator('[data-phase3-scope]')).toBeVisible();
  await expect(controls.locator('[data-phase3-more]')).toBeVisible();
  return controls;
}

const addresses = panel => panel.locator('[data-search-address]').evaluateAll(cards => cards.map(card => card.dataset.searchAddress));

test('quick and advanced search agree on the matches for a multiword query', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('mushaf.quick-search-matching.v1', JSON.stringify({ orderedWords: true, allowWordGaps: false })));
  await page.goto('/s/20/a/34');
  await expect(page.locator('.reader-quick-search-trigger [data-reader-search-icon=quick]')).toBeVisible();
  await expect(page.locator('.reader-surah-link > [data-reader-search-icon=advanced]:first-child')).toBeVisible();
  await expect(page.locator('.reader-surah-link > .lucide-chevron-down:last-child')).toBeVisible();
  await page.locator('.reader-quick-search-trigger').click();
  const quick = page.locator('.quick-surah-search');
  await expect(quick.locator('.quick-search-back .lucide-arrow-right')).toBeVisible();
  await expect(quick.locator('.quick-search-advanced')).toBeVisible();
  await page.locator('.quick-search-actions').getByRole('button', { name: 'کل قرآن', exact: true }).click();
  const settings = quick.locator('.quick-search-settings');
  const settingsTrigger = settings.locator('summary');
  await settingsTrigger.click();
  await settings.getByRole('switch', { name: 'پذیرش واژهٔ میانی' }).click();
  const differentOrder = settings.getByRole('switch', { name: 'پذیرش ترتیب متفاوت' });
  await expect(differentOrder).toHaveAttribute('aria-checked', 'false');
  await differentOrder.click();
  await expect(differentOrder).toHaveAttribute('aria-checked', 'true');
  await settingsTrigger.press('Escape');
  await quick.getByRole('searchbox').fill('صبر نصر');
  await page.locator('.quick-search-status .analysis-position-button').click({ timeout: 30000 });
  const popup = page.locator('.quick-search-result-picker');
  const rows = popup.locator('[data-search-address]');
  await expect(rows.first()).toBeVisible();
  const quickResults = await addresses(popup);
  const matchedWords = await rows.first().locator('[data-search-match]').allTextContents();
  const normalize = text => text.replace(/\p{M}|ـ/gu, '');
  expect(matchedWords.some(word => normalize(word).includes('صبر'))).toBeTruthy();
  expect(matchedWords.some(word => normalize(word).includes('نصر'))).toBeTruthy();
  expect(matchedWords.map(normalize)).not.toContain('و');
  await expect(rows.first().locator('[data-highlight-state="selected"]')).toHaveText(matchedWords[0]);
  await popup.locator('.occurrence-picker-close').click();
  await quick.locator('.quick-search-advanced').click();
  const advanced = page.locator('[data-search-and-go]');
  await expect(advanced.locator('.search-page-input > .lucide-search')).toBeVisible();
  await expect(advanced.getByRole('combobox')).toHaveValue('صبر نصر');
  await expect(advanced.locator('[data-search-address]').first()).toBeVisible({ timeout: 30000 });
  const advancedResults = await addresses(advanced);
  expect(advancedResults).toEqual(quickResults.slice(0, advancedResults.length));
});

test('empty search stays active after blur and clear until Browse is chosen', async ({ page }) => {
  await page.goto('/s/20/a/34');
  await page.locator('.reader-surah-link').click();
  const entry = await page.evaluate(() => navigation.currentEntry.key);
  const panel = page.locator('[data-search-and-go]');
  const input = panel.getByRole('combobox');
  const browse = panel.locator('.drawer-content-shell');
  const empty = panel.locator('.search-and-go-empty');
  await expect(browse).toBeVisible();
  await input.click();
  await expect(browse).toBeHidden();
  await expect(empty.getByRole('heading')).toHaveText(labels['searchP3.emptyTitle']);
  await input.blur();
  await expect(empty).toBeVisible();
  await empty.getByRole('button', { name: 'صبر', exact: true }).click();
  await expect(input).toHaveValue('صبر');
  await expect(panel.locator('[data-search-address]').first()).toBeVisible();
  await expect(panel.locator('.search-results-summary [role=status]')).toHaveText(/آیه · .+ واژه$/);
  await input.fill('');
  await expect(empty).toBeVisible();
  await empty.getByRole('button', { name: labels['searchP3.browse'] }).click();
  await expect(browse).toBeVisible();
  await expect.poll(() => page.evaluate(() => navigation.currentEntry.key)).toBe(entry);
  if(page.viewportSize().width>=1024) await page.locator('.reader-surah-link').click(); else await panel.getByRole('button', { name: labels['ui.685e0d6bc0'], exact: true }).click();
  await expect(page).toHaveURL(/\/s\/20\/a\/34$/);
});

test('live history saves viewed searches on clear and browser Back, and Enter confirms immediately', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('mushaf.quick-search-matching.v1', JSON.stringify({allowWordGaps:true})));
  await page.goto('/s/48');
  const trigger = page.locator('.reader-surah-link');
  await trigger.click();
  const panel = page.locator('[data-search-and-go]');
  const input = panel.getByRole('combobox');
  const chips = panel.locator('.search-and-go-history .chip');
  const results = panel.locator('[data-search-address]');
  await input.fill('نصر و فت');
  await expect(results.first()).toBeVisible();
  await input.fill('');
  await expect(chips).toHaveText(['نصر و فت']);
  await input.fill('نصر و فتح');
  await expect(results.first()).toBeVisible();
  await page.goBack();
  await expect(panel).toHaveCount(0);
  await trigger.click();
  await input.click();
  await expect(chips).toHaveText(['نصر و فتح']);
  await input.fill('نصر');
  await expect(results.first()).toBeVisible();
  await input.fill('');
  await expect(chips).toHaveText(['نصر و فتح']);
  await input.fill('الرسالةز');
  await input.press('Enter');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('mushaf.search-and-go-history.v1')));
  expect(new URL(saved[0].operation.link, page.url()).searchParams.get('q')).toBe('الرسالةز');
  expect(saved[0].source).toBeUndefined();
});

test('outside clicks dismiss the open popup before another action can run', async ({ page }) => {
  await page.setViewportSize({width:390,height:800});
  await page.goto('/q?q=فتح+نصر&scope=all&rel=all');
  const panel = page.locator('[data-search-and-go]');
  const relation = panel.locator('details:has(.phase3-relation-popup)');
  const scope = panel.locator('[data-phase3-scope]');
  await relation.locator('summary').click();
  await expect(relation).toHaveAttribute('open', '');
  await scope.locator('summary').click();
  await expect(relation).not.toHaveAttribute('open', '');
  await expect(scope).not.toHaveAttribute('open', '');
  await scope.locator('summary').click();
  await expect(scope).toHaveAttribute('open', '');
  await panel.getByRole('combobox').click();
  await expect(scope).not.toHaveAttribute('open', '');

});

test('empty focus displays real mixed history with persistent pins and replay', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/s/20/a/34');
  const trigger = page.locator('.reader-surah-link');
  const panel = page.locator('[data-search-and-go]');
  const input = panel.getByRole('combobox');
  await trigger.click();
  await input.fill('طه ۴۰');
  await input.press('Enter');
  await expect(page).toHaveURL(/\/s\/20\/a\/40$/);
  await trigger.click();
  await input.fill('صبر');
  await panel.locator('.search-result-open').first().click();
  await expect(panel).toHaveCount(0);
  await trigger.click();
  await input.click();
  const history = panel.locator('.search-and-go-history');
  await expect(history.locator('li')).toHaveCount(2);
  await expect(history.locator('.lucide-search')).toHaveCount(1);
  await expect(history.locator('[data-reader-search-icon=advanced]')).toHaveCount(0);
  await expect(panel.locator('.search-and-go-empty h2')).toHaveText(labels['searchP3.history']);
  await expect(history.locator('.lucide-mouse-pointer-2')).toHaveCount(1);
  const chips = history.getByRole('button');
  await expect(chips).toHaveCount(2);
  expect((await chips.first().boundingBox()).y).toBe((await chips.last().boundingBox()).y);
  const pin = history.locator('li').filter({ has: page.locator('.lucide-mouse-pointer-2') }).getByRole('button');
  await pin.hover();
  await page.mouse.down();
  await expect(pin).toHaveAttribute('data-pinned', 'true');
  await page.mouse.up();
  await expect(input).toHaveValue('');
  await expect(history.locator('li').first().getByRole('button')).toHaveAttribute('data-pinned', 'true');
  await panel.getByRole('button', { name: labels['ui.685e0d6bc0'], exact: true }).click();
  await expect(panel).toHaveCount(0);
  await page.reload();
  await trigger.click();
  await input.click();
  await expect(history.locator('li').first().getByRole('button')).toHaveAttribute('data-pinned', 'true');
  await history.getByRole('button', { name: 'صبر', exact: true }).click();
  await expect(input).toHaveValue('صبر');
  await expect(panel.locator('.search-result-open').first()).toBeVisible();
});

test('suggestions share one RTL row while arrow selection crosses groups', async ({ page }) => {
  await page.goto('/s/20/a/34');
  await page.locator('.reader-surah-link').click();
  const input = page.locator('[data-search-and-go]').getByRole('combobox');
  await input.fill('طه');
  const row = page.locator('.search-and-go-suggestions');
  const destination = row.locator('.drawer-destination-options').getByRole('option').first();
  const completion = row.locator('[data-search-completions]').getByRole('option').first();
  await expect(completion).toBeVisible();
  await expect(row.locator('.lucide-mouse-pointer-2')).toHaveCount(1);
  await expect(destination.locator('svg')).toHaveCount(0);
  await expect(completion.locator('.lucide-search')).toHaveCount(1);
  await expect(completion.locator('[data-reader-search-icon=advanced]')).toHaveCount(0);
  const [navigationBox, completionBox] = await Promise.all([destination.boundingBox(), completion.boundingBox()]);
  expect(Math.abs(navigationBox.y - completionBox.y)).toBeLessThan(1);
  expect(navigationBox.height).toBe(completionBox.height);
  expect(navigationBox.x).toBeGreaterThan(completionBox.x);
  await expect(destination).toHaveAttribute('aria-selected', 'true');
  await input.press('ArrowDown');
  await expect(completion).toHaveAttribute('aria-selected', 'true');
});

test('choosing Takwir leaves the list while its text request is stalled', async ({ page }) => {
  await page.goto('/s/87/a/1');
  await expect(page.locator('[data-reading-scroll] [data-surah="87"][data-pos]').first()).toBeVisible();
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route(/\/data\/surah\/81\.json(?:\?.*)?$/, async route => {
    await gate;
    await route.continue();
  });
  const request = page.waitForRequest(/\/data\/surah\/81\.json/);
  await page.locator('.reader-surah-link').click();
  const panel = page.locator('[data-search-and-go]');
  await panel.locator('[data-surah-row="81"]').click();
  try {
    await request;
    await expect(panel).toBeHidden({ timeout: 2500 });
    await expect(page).toHaveURL(/\/s\/81\/a\/1$/);
  } finally {
    release();
  }
  await expect(page.locator('[data-reading-scroll] [data-surah="81"][data-ayah="1"][data-pos]').first()).toBeVisible();
});

test('a sole exact surah suggestion can be opened by tapping or submitting', async ({ page }) => {
  for (const action of ['list', 'suggestion', 'enter']) {
    await page.goto('/s/34');
    await page.locator('.reader-surah-link').click();
    const panel = page.locator('[data-search-and-go]');
    if (action === 'list') {
      await panel.locator('[data-surah-row="56"]').click();
    } else {
      const field = panel.getByRole('combobox');
      await field.fill('واقعه');
      const suggestion = panel.locator('.drawer-destination-options').getByRole('option', { name: 'سورهٔ واقعه' });
      await expect(suggestion).toHaveAttribute('aria-selected', 'true');
      if (action === 'enter') await field.press('Enter');
      else await suggestion.click();
    }
    await expect(page).toHaveURL(/\/s\/56\/a\/1$/);
    await expect(page.locator('[data-reading-scroll] [data-surah="56"][data-ayah="1"][data-pos]').first()).toBeVisible();
  }
});

test('on a narrow surface, research filters open above the summary without moving the result scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(`/q?q=${encodeURIComponent('صبر')}&h=0`);
  const panel = page.locator('[data-search-and-go]');
  const list = panel.locator('.search-page-results');
  const summary = panel.locator('.search-results-summary');
  await expect(panel.locator('[data-search-address]').first()).toBeVisible();
  await expect(summary.getByRole('status')).toHaveText('۸۴ آیه · ۹۲ واژه');
  await list.evaluate(element => { element.scrollTop = 300; });
  const before = await summary.boundingBox();
  const historyLength = await page.evaluate(() => history.length);
  const more = (await showControls(page)).locator('[data-phase3-more]');
  await more.click();
  const research = panel.locator('.phase3-research');
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  const box = await research.boundingBox();
  const after = await summary.boundingBox();
  expect(after.y).toBeGreaterThan(before.y);
  expect(after.y).toBeGreaterThanOrEqual(box.y + box.height - 1);
  expect(await list.evaluate(element => element.scrollTop)).toBe(300);
  await more.click();
  await expect(research).toBeHidden();
  expect(await list.evaluate(element => element.scrollTop)).toBe(300);
  expect(await page.evaluate(() => history.length)).toBe(historyLength);
});

test('a narrow visual viewport leaves filter controls and results reachable', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/s/20/a/34');
  await page.locator('.reader-surah-link').click();
  const panel = page.locator('[data-search-and-go]');
  const field = panel.getByRole('combobox');
  await field.fill('صبر');
  await expect(panel.locator('.search-result-card').first()).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(visualViewport, 'height', { configurable: true, get: () => innerHeight - 280 });
    visualViewport.dispatchEvent(new Event('resize'));
  });
  await expect.poll(() => panel.evaluate(el => el.getBoundingClientRect().bottom)).toBe(420);
  const row = panel.locator('.phase3-options');
  await expect(panel.locator('[data-phase3-scope]')).toBeInViewport();
  await row.locator('[data-phase3-more]').click();
  await expect(panel.locator('.phase3-research')).toBeVisible();
  const results = await panel.locator('.search-page-results').boundingBox();
  expect(results.height).toBeGreaterThan(80);
});

test('a shared search restores its scoped results and preserves sort changes after reload', async ({ page }) => {
  await page.goto(`/q?q=${encodeURIComponent('علم')}&at=20&scope=current&rel=any&sort=relevance&sort=mushaf&h=0`);
  const panel = page.locator('[data-search-and-go]');
  await expect(panel.getByRole('combobox')).toHaveValue('علم');
  await expect(panel.locator('[data-search-address]').first()).toBeVisible({ timeout: 20_000 });
  expect(await addresses(panel)).toContain('20:114');
  expect((await addresses(panel)).every(address => address.startsWith('20:'))).toBe(true);

  const controls = await showControls(page);
  const scope = panel.locator('[data-phase3-scope]');
  await scope.locator('summary').click();
  await expect(scope.getByRole('tab', { name: labels['searchP3.scopeTab.single'], exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(scope.locator('.phase3-scope-pick')).toContainText('طه');
  await scope.locator('summary').click();

  await expect(controls.locator('[data-phase3-relation]')).toHaveCount(0);
  expect(new URL(page.url()).searchParams.get('rel')).toBe('any');
  await expandFilters(controls.locator('[data-phase3-more]'));
  await expect(rootControl(page)).toHaveAttribute(rootAttribute(page), 'false');

  const sort = panel.locator('.search-results-summary [data-phase3-sort]');
  const sortChip = sort.locator('summary');
  const relevanceWidth = (await sortChip.boundingBox()).width;
  await sort.locator('summary').click();
  await expect(sort.getByRole('button', { name: labels['searchP3.sort.relevance'], exact: true })).toHaveAttribute('aria-pressed', 'true');
  await sort.getByRole('button', { name: labels['searchP3.lowToHigh'], exact: true }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get('dir')).toBe('desc');
  await sort.getByRole('button', { name: labels['searchP3.highToLow'], exact: true }).click();
  await sort.getByRole('button', { name: labels['searchP3.sort.mushaf'], exact: true }).click();
  await expect(sort).not.toHaveAttribute('open', '');
  expect((await sortChip.boundingBox()).width).toBe(relevanceWidth);
  await expect.poll(() => new URL(page.url()).searchParams.getAll('sort')).toEqual(['mushaf', 'relevance']);

  await page.reload();
  await showControls(page);
  await expect(panel.locator('.phase3-research')).toBeVisible();
  await sort.locator('summary').click();
  await expect(sort.getByRole('button', { name: labels['searchP3.sort.mushaf'], exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(panel.locator('[data-search-address]').first()).toBeVisible({ timeout: 20_000 });
  const ayahs = (await addresses(panel)).map(address => Number(address.split(':')[1]));
  expect(ayahs).toEqual([...ayahs].sort((left, right) => left - right));
});

test('Medinan and Meccan scopes filter real phrase results by chapter', async ({ page }) => {
  await page.goto(`/q?q=${encodeURIComponent('الأسماء الحسنى')}&scope=medinan&rel=phrase&h=0`);
  const panel = page.locator('[data-search-and-go]');
  await expect(panel.locator('[data-search-address="59:24"]')).toBeVisible({ timeout: 20_000 });
  expect(await addresses(panel)).toEqual(['59:24']);

  const controls = await showControls(page);
  const scope = panel.locator('[data-phase3-scope]');
  await scope.locator('summary').click();
  await scope.getByRole('button', { name: labels['searchP3.scope.meccan'], exact: true }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get('scope')).toBe('meccan');
  await expect.poll(async () => (await addresses(panel)).sort()).toEqual(['17:110', '20:8', '7:180']);
});

test('shared research filters restore the attested root, lemma, and form together', async ({ page }) => {
  const params = new URLSearchParams({ q: 'قوم', m: 'r', at: '20', scope: 'current', fr: 'قوم', fl: '>aqaAma', ff: 'IV', h: '0' });
  await page.goto(`/q?${params}`);
  const panel = page.locator('[data-search-and-go]');
  await expect(panel.locator('[data-search-address="20:14"]')).toBeVisible({ timeout: 20_000 });
  expect(await addresses(panel)).toEqual(['20:14']);

  const controls = await showControls(page);
  const research = panel.locator('.phase3-research');
  const toggle = controls.locator('[data-phase3-more]');
  await expandFilters(toggle);
  for (const group of ['roots', 'lemmas', 'forms']) {
    await expect(research.getByRole('group', { name: labels[`searchP3.filter.${group}`] }).getByRole('button', { pressed: true })).toHaveCount(1);
  }
  const selectedForm = research.getByRole('group', { name: labels['searchP3.filter.forms'] }).getByRole('button', { pressed: true });
  await selectedForm.click();
  await expect(research).toBeVisible();
  await expect.poll(() => new URL(page.url()).searchParams.has('ff')).toBe(false);
  if(page.viewportSize().width<1024){await toggle.click();await expect(research).toBeHidden();await toggle.click();}

  await expect(research.getByRole('button', { pressed: true })).toHaveCount(2);
});

test('return restores the original current-surah scope and same-root setting after reading elsewhere', async ({ page }) => {
  await page.goto('/s/20/a/34');
  await expect(page.locator('.startup-splash')).toHaveCount(0);
  await page.locator('.reader-surah-link').click();
  const panel = page.locator('[data-search-and-go]');
  const input = panel.getByRole('combobox');
  await input.fill('علم');
  const controls = await showControls(page);
  const scope = panel.locator('[data-phase3-scope]');
  await scope.locator('summary').click();
  await scope.getByRole('tab', { name: labels['searchP3.scopeTab.single'], exact: true }).click();
  await scope.locator('summary').click();
  await expandFilters(controls.locator('[data-phase3-more]'));
  const roots = rootControl(page);
  await roots.click();
  await expect(roots).toHaveAttribute(rootAttribute(page), 'true');

  const selected = panel.locator('[data-search-address="20:114"]').getByRole('link');
  await selected.click({ timeout: 20_000 });
  await expect(page).toHaveURL(/\/s\/20\/a\/114(?:\/w\/\d+)?$/);
  await page.locator('.reader-surah-link').click();
  await input.fill('بقره ۲۵۵');
  await input.press('Enter');
  await expect(page).toHaveURL(/\/s\/2\/a\/255$/);

  await page.locator('[data-advanced-search-return]').click();
  await expect(input).toHaveValue('علم');
  const params = new URL(page.url()).searchParams;
  expect(params.get('at')).toBe('20');
  expect(params.get('scope')).toBe('single');
  await expect(selected).toHaveAttribute('aria-current', 'true', { timeout: 20_000 });
  expect((await addresses(panel)).every(address => address.startsWith('20:'))).toBe(true);
  await expect(rootControl(page)).toHaveAttribute(rootAttribute(page), 'true');
});

test('search docks the filters beside desktop results and restores inline controls on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/s/20/a/34');
  await page.locator('.reader-surah-link').click();
  const surface = page.locator('[data-search-workspace]');
  const field = surface.getByRole('combobox');
  await expect(surface.locator('.search-workspace-research')).toHaveCount(0);
  await expect(surface.locator('[data-phase3-controls]')).toHaveCount(0);
  await expect(surface.locator('.search-page-input [data-phase3-settings]')).toHaveCount(0);
  await expect.poll(async () => (await surface.boundingBox()).width).toBeLessThan(500);
  await field.fill('صبر');
  await expect.poll(async () => (await surface.boundingBox()).width).toBe(1280);
  await expect(surface.locator('[data-phase3-relation]')).toHaveCount(0);
  const toggle = surface.locator('[data-phase3-more]');
  await expect(toggle).toHaveRole('heading');
  const tools = surface.locator('[data-phase3-research]');
  await expect(tools).toBeVisible();
  await field.fill('لکم دینکم');
  const relation = surface.locator('[data-phase3-relation]');
  await expect(relation.getByRole('radio',{checked:true})).toHaveCount(1);
  await expect(relation.locator('h3 svg').first()).toBeVisible();
  const heading=relation.locator('h3 button');
  await heading.click();
  await expect(relation.getByRole('radiogroup')).toBeHidden();
  await expect(heading.locator('small')).toHaveText(labels['searchP3.relation.all']);
  await heading.click();
  await expect(tools).toBeVisible();
  const [inlineWide, results] = await Promise.all([tools.boundingBox(), surface.locator('.search-page-results').boundingBox()]);
  expect(results.x).toBeGreaterThanOrEqual(inlineWide.x + inlineWide.width - 1);
  await page.setViewportSize({ width: 390, height: 800 });
  await expandFilters(toggle);
  await expect(tools).toBeVisible();
  const [inline, list] = await Promise.all([tools.boundingBox(), surface.locator('.search-page-results').boundingBox()]);
  expect(list.y).toBeGreaterThanOrEqual(inline.y + inline.height - 1);
});

test('a named context jumps to its reading range and استجابت finds the recorded root', async ({ page }) => {
  await page.goto('/s/20/a/34');
  const readerSearch = page.locator('.reader-surah-link');
  await readerSearch.click();
  const surface = page.locator('[data-search-workspace]');
  const field = surface.getByRole('combobox');
  await field.fill('طه سیاق ۳');
  await expect(surface.locator('.drawer-destination-options')).toContainText('سیاق ۳');
  await field.press('Enter');
  await expect(page).toHaveURL(/\/s\/20\/a\/24$/);
  await readerSearch.click();
  await field.fill('استجابت');
  const roots = rootControl(page);
  if (await roots.getAttribute(rootAttribute(page)) === 'false') await roots.click();
  await expect(surface.locator('[data-search-address="2:186"]')).toBeVisible();
});

for (const width of [320, 390, 1024]) {
  test(`search settings fit in the surah browser at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/s/2');
    await expect(page.locator('.startup-splash')).toHaveCount(0);
    const surface = page.locator('[data-search-workspace]');
    if (!await surface.isVisible()) await page.locator('.reader-surah-link').click();
    if(width>=1024){
      await expect(surface.locator('.phase3-settings-trigger')).toHaveCount(0);
      await expect(surface.locator('.search-and-go-header > button')).toHaveCount(0);
      await surface.getByRole('combobox').click();
      await expect(surface.locator('.search-filter-pane [data-phase3-settings]')).toBeVisible();
      return;
    }
    await surface.locator('.phase3-settings-trigger').click();
    await expect.poll(() => surface.evaluate(element => {
      const panel = element.getBoundingClientRect();
      const menu = element.querySelector('.phase3-settings > .reader-display-menu').getBoundingClientRect();
      return menu.left >= panel.left && menu.right <= panel.right;
    })).toBe(true);
  });
}

test('search settings travel with the query while research visibility remains a local preference', async ({ page }) => {
  await page.goto(`/q?q=${encodeURIComponent('صبر نصر')}&h=0`);
  const surface = page.locator('[data-search-workspace]');
  const settings = surface.locator('[data-phase3-settings]');
  await expect(surface.locator(page.viewportSize().width>=1024?'.search-filter-pane [data-phase3-settings]':'.search-page-input [data-phase3-settings]')).toBeVisible();
  await expect(rootControl(page)).toBeVisible();
  if(page.viewportSize().width<1024) await settings.locator('summary').click();
  const translation = settings.getByRole('switch', { name: labels['ui.2d6258b160'] });
  await expect(translation).toHaveCount(0);
  await expect(settings.getByRole('switch', { name: labels['ui.5105840a21'] })).toBeVisible();
  await expect(settings.getByRole('switch', { name: labels['ui.8a8b5ac72e'] })).toHaveCount(0);
  await settings.locator('[data-phase3-unit="surah"]').click();
  await settings.locator('[data-phase3-spelling]').click();
  await expect.poll(() => {
    const params = new URL(page.url()).searchParams;
    return [params.get('co'), params.get('sp')];
  }).toEqual(['surah', '1']);
  await page.reload();
  if(page.viewportSize().width<1024) await settings.locator('summary').click();
  await expect(settings.locator('[data-phase3-unit="surah"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(settings.locator('[data-phase3-spelling]')).toHaveAttribute('aria-checked', 'false');
  if(page.viewportSize().width<1024) await settings.locator('summary').click();
  await expandFilters(surface.locator('[data-phase3-more]'));
  await expect(surface.locator('[data-phase3-research]')).toBeVisible();
  await page.reload();
  await expect(surface.locator('[data-phase3-research]')).toBeVisible();
});

test('search aligns its rows and cards and keeps features only when the query is extended', async ({ page }) => {
  await page.setViewportSize({ width: 1197, height: 850 });
  await page.goto('/q?q=صبر&scope=all&rel=all&h=0');
  const surface = page.locator('[data-search-workspace]');
  const field = surface.getByRole('combobox');
  const list = surface.locator('.search-page-results');
  const firstCard = list.locator('.search-result-card').first();
  await expect(firstCard).toBeVisible();
  const more = surface.locator('[data-phase3-more]');
  await expandFilters(more);
  const research = surface.locator('[data-phase3-research]');
  await expect(research).toBeVisible();
  for (const width of [1197, 970, 390]) {
    await page.setViewportSize({ width, height: 850 });
    await expandFilters(more);
    const header = surface.locator('.search-and-go-header > button');
    await expect(async () => {
      const [a, b, features, card, roots, sort] = await Promise.all([
        header.first().boundingBox(), surface.locator('.search-page-input').boundingBox(), research.boundingBox(), firstCard.boundingBox(),
        rootControl(page).boundingBox(), surface.locator('[data-phase3-sort] summary').boundingBox(),
      ]);
      const left = Math.min(a.x, b.x);
      const right = Math.max(a.x + a.width, b.x + b.width);
      if (width >= 1024) {
        expect(features.x + features.width).toBeLessThanOrEqual(card.x);
        expect(Math.abs(card.x + card.width - right)).toBeLessThan(1);
        expect(Math.abs(card.x - sort.x)).toBeLessThan(1);
        return;
      }
      for (const x of [features.x, card.x, sort.x]) expect(Math.abs(x - left)).toBeLessThan(1);
      for (const x of [features.x + features.width, card.x + card.width, roots.x + roots.width]) expect(Math.abs(x - right)).toBeLessThan(1);
    }).toPass({ timeout: 10000 });
  }
  const feature = research.locator('button[aria-pressed]').first();
  await feature.click();
  await expect(more).toHaveAttribute('data-changed', 'true');
  await field.fill('صبر نصر');
  await expect(more).toHaveAttribute('data-changed', 'true');
  await field.fill('سلم');
  await expect(more).toHaveAttribute('data-changed', 'false');
  await expect(firstCard).toBeVisible();
  await expect(research.locator('button[aria-pressed="true"]')).toHaveCount(0);
});

test('scope tabs retain selections and count matching surahs outside the active scope', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/s/20/a/34');
  await page.locator('.reader-surah-link').click();
  const surface = page.locator('[data-search-workspace]');
  await surface.getByRole('combobox').fill('صبر');
  const scope = surface.locator('[data-phase3-scope]');
  const scopeTrigger = scope.locator('summary');
  const sort = surface.locator('[data-phase3-sort] summary');
  const allColor = await scopeTrigger.evaluate(button => getComputedStyle(button).backgroundColor);
  await scopeTrigger.click();
  expect((await sort.boundingBox()).x).toBeLessThan((await scopeTrigger.boundingBox()).x);
  await scope.getByRole('tab', { name: labels['searchP3.scopeTab.many'] }).click();
  await expect(scopeTrigger).toHaveAttribute('data-changed', 'true');
  expect(await scopeTrigger.evaluate(button => getComputedStyle(button).backgroundColor)).not.toBe(allColor);
  await expect(scope.locator('[role=checkbox]').first()).toBeVisible({ timeout: 20_000 });
  await expect(surface.locator('[data-search-address]')).toHaveCount(0);
  await scope.getByRole('button', { name: labels['searchP3.scopeAllSurahs'], exact: true }).click();
  await expect(scope.locator('[role=checkbox]')).toHaveCount(114);
  await scope.getByRole('searchbox').fill('۱۱۴');
  await scope.locator('[data-surah="114"]').click();
  await scope.getByRole('button', { name: labels['searchP3.scopeHasResults'] }).click();
  await expect(scope.locator('[data-surah="114"]')).toHaveAttribute('aria-checked', 'true');
  await expect(scope.locator('[data-surah="114"] .phase3-scope-count')).toHaveText('۰ مورد');
  await scope.getByRole('tab', { name: labels['searchP3.scopeTab.single'] }).click();
  await expect(scope.locator('.phase3-scope-pick')).toContainText('طه');
  await expect(scope.locator('.phase3-scope-pick')).toContainText(labels['searchP3.scopeCurrent']);
  const stepWidths = await scope.locator('.phase3-scope-stepper > button').evaluateAll(buttons => buttons.map(button => button.getBoundingClientRect().width));
  expect(stepWidths[1]).toBeGreaterThan(Math.max(stepWidths[0], stepWidths[2]));
  await scope.getByRole('button', { name: labels['searchP3.scopePrevious'] }).click();
  await expect(scope.locator('.phase3-scope-pick')).toContainText('مریم');
  await scope.getByRole('button', { name: labels['searchP3.scopeNext'] }).click();
  await scope.getByRole('tab', { name: labels['searchP3.scopeTab.many'] }).click();
  await expect(scope.locator('[data-surah="114"]')).toHaveAttribute('aria-checked', 'true');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await surface.getByRole('combobox').fill('صبر');
  await scope.locator('summary').click();
  await expect(scope.getByRole('tab', { name: labels['searchP3.scopeTab.many'] })).toHaveAttribute('aria-selected', 'true');
  await expect(scope.locator('[data-surah="114"]')).toHaveAttribute('aria-checked', 'true');
});

test('explicit roots match and the word order switch persists through search links', async ({ page }) => {
  await page.goto('/q?q=' + encodeURIComponent('برز جحم') + '&at=83&scope=all&rel=all&sort=mushaf');
  const surface = page.locator('[data-search-workspace]');
  const field = surface.getByRole('combobox');
  const result = surface.locator('[data-search-address="79:36"]');
  await expect(result).toBeVisible({ timeout: 20_000 });
  await field.fill('جحم برز');
  await expect(result).toBeVisible({ timeout: 20_000 });
  const settings = surface.locator('[data-phase3-settings]');
  if(page.viewportSize().width<1024) await settings.locator('summary').click();
  const firstSetting = settings.locator('.reader-display-controls > section').first();
  await expect(firstSetting.getByRole('heading')).toHaveText(labels['searchP3.matchWithin']);
  await expect(firstSetting.locator('h3 svg')).toBeVisible();
  await expect(settings.getByRole('switch').first()).toHaveAccessibleName(labels['ui.5105840a21']);
  const order = settings.getByRole('switch', { name: labels['searchP3.orderedWords'] });
  await expect(order).toHaveAttribute('aria-checked', 'true');
  await order.click();
  await expect(order).toHaveAttribute('aria-checked', 'false');
  await expect.poll(() => new URL(page.url()).searchParams.get('wo')).toBe('1');
  await expect(result).toHaveCount(0);
  await page.reload();
  if(page.viewportSize().width<1024) await settings.locator('summary').click();
  await expect(order).toHaveAttribute('aria-checked', 'false');
  await field.fill('برز جحم');
  await expect(result).toBeVisible({ timeout: 20_000 });
});

test('opening an ayah highlights the matched stems until search is dismissed', async ({ page }) => {
  await page.goto('/q?q=برز+جحم&s=26&scope=single&rel=all');
  const result = page.locator('[data-search-address="26:91"] .search-result-open');
  await result.click({ timeout: 30000 });
  await expect(page).toHaveURL(/\/s\/26\/a\/91$/);
  const verse = page.locator('main [data-surah="26"][data-ayah="91"]');
  await expect(verse.locator('[data-word-part="stem"][data-highlight-state="match"]')).toHaveCount(2);
  await expect(verse.locator('[data-word-part="prefix"][data-highlight-state]')).toHaveCount(0);
  await page.getByRole('button', { name: labels['ui.4d21d96f48'], exact: true }).click();
  await expect(verse.locator('[data-highlight-state="match"]')).toHaveCount(0);
});

test('reader return bands share the Quran margins and preserve the full advanced query', async ({ page }) => {
  await page.setViewportSize({ width: 686, height: 789 });
  const query = 'قال ...{0,10} موسى';
  await page.goto('/q?q=' + encodeURIComponent(query));
  const panel = page.locator('[data-search-and-go]');
  await panel.locator('[data-search-address="7:104"] a').click({ timeout: 25000 });
  const advanced = page.locator('[data-advanced-search-return]');
  await expect(advanced).toHaveText('بازگشت به جستجوی «قال ...{۰,۱۰}…»');
  await expect(advanced).toHaveAttribute('title', query);

  await page.locator('.reader-quick-search-trigger').click();
  const quick = page.locator('.quick-surah-search');
  const input = quick.getByRole('searchbox');
  await input.fill('آیه ۱۰');
  const destination = quick.locator('.quick-destination-chips .chip').first();
  await expect(destination).toHaveText('آیهٔ ۱۰ سورهٔ اعراف');
  const toolbar = await quick.boundingBox();
  expect((await advanced.boundingBox()).y).toBeGreaterThanOrEqual(toolbar.y + toolbar.height);
  await input.press('Enter');
  const back = page.locator('[data-quick-search-return]');
  await expect(back).toHaveCount(0);
  await expect(page).toHaveURL(/\/s\/7\/a\/10$/);
  for (const width of [686, 1280]) {
    await page.setViewportSize({ width, height: 789 });
    const text = page.locator('.surah-pull-content [data-quran-copy-surface]').first();
    await expect(text).toBeVisible();
    const quran = await text.boundingBox();
    const button = await advanced.boundingBox();
    expect(Math.abs(button.x + button.width - quran.x - quran.width)).toBeLessThan(2);
    const close = page.locator('.reader-search-dismiss');
    await expect(close).toHaveCount(1);
    expect(Math.abs((await close.boundingBox()).x - quran.x)).toBeLessThan(2);
    await expect(close).toHaveCSS('border-top-width', '0px');
  }
  await advanced.click();
  await expect(panel.getByRole('combobox')).toHaveValue(query);
});

test('navigation starts in a side panel and expands the same search field on focus', async ({ page }) => {
  await page.setViewportSize({ width: 970, height: 789 });
  await page.goto('/s/10/a/7');
  const toolbar = page.locator('.reader-toolbar');
  await expect(toolbar.locator('.reader-quick-search-trigger')).toHaveAttribute('title', 'جستجوی سریع');
  const trigger = toolbar.locator('.reader-surah-link');
  await expect(trigger).toHaveAttribute('title', 'جستجوی پیشرفته و پیمایش');
  await trigger.click();
  const panel = page.locator('[data-search-and-go]');
  const field = panel.getByRole('combobox');
  await expect(panel).toHaveAttribute('data-search-browse-panel', 'true');
  await expect.poll(async () => (await panel.boundingBox()).width).toBeLessThan(500);
  await expect(panel.locator('[data-surah-row]')).toHaveCount(114);
  const input = await field.elementHandle();
  await field.click();
  await expect(panel).not.toHaveAttribute('data-search-browse-panel');
  await expect.poll(async () => (await panel.boundingBox()).width).toBeGreaterThan(960);
  expect(await input.evaluate(element => element === document.activeElement)).toBe(true);
  await expect(panel.getByRole('button', { name: 'راهنمای جستجو' })).toHaveCount(0);
  await page.goto('/s/10');
  await page.getByRole('button',{name:'منوی برنامه',exact:true}).click();
  await page.locator('.drawer-version-footer').getByRole('button',{name:'تنظیمات',exact:true}).click();
  const settings=page.locator('.settings-screen');
  await expect(settings).toBeVisible();
  await expect(settings.getByRole('button',{name:'آموزش',exact:true})).toHaveCount(0);
  await settings.getByRole('button',{name:'زبان و تقویم'}).click();
  await expect(settings.locator('.copy-format-settings,.settings-guide')).toHaveCount(0);

});

test('wide navigation leaves the reader and quick-search return usable beside it', async ({ page }) => {
  await page.setViewportSize({ width: 1197, height: 909 });
  await page.addInitScript(() => localStorage.setItem('mushaf.desktop-navigation-width', '384'));
  await page.goto('/s/10/a/7');
  const initial = page.url();
  await page.locator('.reader-surah-link').click();
  const panel = page.locator('[data-search-and-go]');
  const toolbar = page.locator('.reader-toolbar');
  const text = page.locator('.surah-pull-content [data-quran-copy-surface]').first();
  await expect(panel).toBeVisible();
  await expect(panel).toHaveCSS('inline-size', '384px');
  await expect.poll(async () => {
    const p = await panel.boundingBox();
    const r = await text.boundingBox();
    return r.x + r.width <= p.x + 1;
  }).toBe(true);
  await toolbar.locator('.reader-quick-search-trigger').click();
  await toolbar.getByRole('searchbox').fill('یو');
  const back = page.locator('[data-quick-search-return]');
  await expect(back).toBeVisible({ timeout: 20000 });
  await expect(page.locator('[data-quick-search-dismiss]')).toBeHidden();
  const dock = await panel.boundingBox();
  expect(dock.y).toBeGreaterThanOrEqual((await toolbar.boundingBox()).height-1);
  const box=await back.boundingBox();
  expect(box.x+box.width).toBeLessThanOrEqual(dock.x+1);

  await back.click();
  await expect(page).toHaveURL(initial);
  await expect(panel).toBeVisible();
  const field = panel.getByRole('combobox');
  const input = await field.elementHandle();
  await field.click();
  await expect.poll(async () => (await panel.boundingBox()).width).toBeGreaterThan(1190);
  expect(await input.evaluate(element => element === document.activeElement)).toBe(true);
});

test('filtering صابر keeps prayer highlighted in the same verse', async ({page}) => {
  await page.goto('/q?q=صبر++صلاه&at=2&h=0&scope=all&rel=all&sort=mushaf&fl=SaAbir')
  const verse = page.locator('[data-search-address="2:153"]')
  await expect(verse).toBeVisible({timeout:20000})
  const matches = await verse.locator('[data-search-match]').allTextContents()
  const stems = matches.map(text => text.replace(/\p{M}|ـ/gu, ''))
  expect(stems.some(text => /صا?بر/.test(text))).toBe(true)
  expect(stems.some(text => text.includes('صل'))).toBe(true)
})

test('desktop search offers the scope, roots and guide before entering text', async ({page}) => {
  await page.setViewportSize({width:1357,height:917})
  await page.goto('/q?at=2&scope=all&rel=all&sort=mushaf')
  const pane = page.locator('.search-filter-pane')
  await expect(rootControl(page)).toBeVisible()
  await pane.locator('[data-phase3-scope] summary').click()
  await expect(pane.locator('.phase3-scope-tabs')).toBeVisible()
  await pane.locator('[data-phase3-scope] summary').click()
  await expect(pane.locator('[data-phase3-roots]')).toHaveCount(0)
  await page.evaluate(() => Object.defineProperty(navigator, 'userAgent', {value:'Android'}))
  await page.evaluate(() => Object.defineProperty(navigator, 'share', {value: async data => { window.shared = data.url }}))
  await pane.getByRole('button', {name: labels['search.shareLink']}).click()
  await expect.poll(() => page.evaluate(() => window.shared)).toContain('/q?')
  await pane.locator('.search-pane-footer > button').click()
  await expect(pane.locator('.search-guide-examples').first()).toBeVisible()
  const navigation = pane.locator('.search-guide-examples').first()
  for (const example of ['س ۳', 'آ ۱۰', 'ص ۴۲', 'ج ۳۰', 'ق ۴', 'آ اول', 'ق آخر']) {
    await expect(navigation.getByText(example, {exact:true})).toBeVisible()
  }
  await expect(page.locator('.search-and-go-header > button .lucide-arrow-right')).toBeVisible()
  await pane.locator('.filter-guide > button').click()
  await expect(rootControl(page)).toBeVisible()
})

test('نحل ۳ offers both verse and context in quick and advanced navigation', async ({page}) => {
  await page.goto('/s/16/a/4')
  await page.locator('.reader-quick-search-trigger').click()
  const quick = page.locator('.quick-surah-search input[type=search]')
  await quick.fill('نحل ۳')
  const choices = page.locator('.quick-destination-chips').getByRole('option')
  await expect(choices).toHaveText(['آیهٔ ۳ سورهٔ نحل', 'سیاق ۳ سورهٔ نحل'])
  await quick.press('Enter')
  await expect(page).toHaveURL(/\/s\/16\/a\/3$/)
  await page.locator('.reader-surah-link').click()
  const workspace = page.locator('[data-search-workspace]')
  await workspace.getByRole('combobox').fill('نحل ۳')
  const options = workspace.locator('.drawer-destination-options').getByRole('option')
  await expect(options).toHaveCount(2)
  await expect(options.last()).toHaveText('سیاق ۳ سورهٔ نحل · آیات ۳۳ تا ۴۰')
  await options.last().click()
  await expect(page).toHaveURL(/\/s\/16\/a\/33$/)
})

test('shared matching settings, root chip and summary translation follow the same state', async ({ page }) => {
  await page.goto('/s/103');
  await page.locator('.reader-quick-search-trigger').click();
  const quick = page.locator('.quick-surah-search');
  const menu = quick.locator('.quick-search-settings');
  const roots = region => region.getByRole('switch', { name: labels['search.acceptRoots'], exact: true });
  await menu.locator('summary').click();
  await expect(menu.locator('[data-phase3-unit]')).toHaveCount(3);
  await expect(menu.getByRole('switch').nth(1)).toHaveAccessibleName(labels['search.acceptRoots']);
  await expect(menu.locator('[data-phase3-word-order]')).toHaveAttribute('aria-checked', 'false');
  await expect(menu.getByRole('switch', {name:labels['quickSearch.allowWordGaps']})).toHaveAttribute('aria-checked','false');
  await roots(menu).click();
  await menu.locator('summary').click();
  await quick.getByRole('searchbox').fill('تواصی');
  await expect(page.locator('.quick-search-status .analysis-position-button')).toBeVisible();
  await page.setViewportSize({ width: 360, height: 800 });
  await quick.locator('.quick-search-advanced').click();
  const surface = page.locator('[data-search-workspace]');
  const chip = surface.locator('.phase3-options > .chip[data-phase3-roots]');
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
  await expect(surface.locator('[data-search-address="103:3"]')).toBeVisible();
  const shortcut = surface.locator('.search-results-summary').getByRole('button', { name: 'نمایش ترجمه', exact: true });
  await expect(shortcut.locator("span")).toBeHidden();
  await shortcut.click();
  await expect(surface.locator('.search-result-translation')).toBeVisible();
  await chip.click();
  const settings = surface.locator('[data-phase3-settings]');
  await settings.locator('summary').click();
  await expect(roots(settings)).toHaveAttribute('aria-checked', 'false');
  await expect(settings.getByRole('switch', {name: labels['ui.2d6258b160']})).toHaveCount(0);
  await roots(settings).click();
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
  await settings.locator('[data-phase3-spelling]').click();
  await expect(settings.getByRole('switch', {name: labels['ui.8a8b5ac72e']})).toHaveCount(0);
  await page.goto('/s/103');
  await page.locator('.reader-quick-search-trigger').click();
  await menu.locator('summary').click();
  await expect(roots(menu)).toHaveAttribute('aria-checked', 'true');
  await expect(menu.getByRole('switch', { name: labels['searchP3.spellingSensitive'] })).toHaveAttribute('aria-checked', 'false');
});

test('fresh multiword searches find spending and provision when roots are enabled', async ({page}) => {
  await page.goto('/s/2/a/3');
  await page.locator('.reader-surah-link').click();
  const surface = page.locator('[data-search-workspace]');
  await surface.getByRole('combobox').fill('انفاق رزق');
  const roots = rootControl(page);
  await expect(roots).toHaveAttribute(rootAttribute(page), 'false');
  await roots.click();
  const settings = surface.locator('[data-phase3-settings]');
  if (page.viewportSize().width < 1024) await settings.locator('summary').click();
  const gaps = settings.getByRole('switch', { name: labels['quickSearch.allowWordGaps'] });
  await expect(gaps).toHaveAttribute('aria-checked', 'true');
  await expect(settings.locator('[data-phase3-word-order]')).toHaveAttribute('aria-checked', 'true');
  const match = surface.locator('[data-search-address="2:3"] [data-search-match]');
  await expect.poll(async () => (await match.allTextContents()).join(' ').replace(/[\p{M}ـ]/gu, ''), {timeout: 20000})
    .toBe('رزقنهم ينفقون');
  await expect(surface.locator('.search-results-summary [role=status]')).toContainText('۱۶ آیه');
});

test('a shared Boolean lemma filter keeps both Allah highlights in Baqarah 61', async ({page}) => {
  await page.goto('/q?q=' + encodeURIComponent('(صبر | نصر) الله') + '&at=2&h=0&scope=all&rel=all&sort=mushaf&fl=Sabara')
  const marks = page.locator('[data-search-address="2:61"] [data-search-match]')
  await expect(marks).toHaveCount(3)
  expect((await marks.allTextContents()).map(word => word.replace(/[\p{M}ـ]/gu, '').replace(/ٱ/g, 'ا')))
    .toEqual(['نصبر', 'الله', 'الله'])
  await expect(page.locator('.search-results-summary [role=status]')).toHaveText('۱۹ آیه · ۴۷ واژه')
})

test('update banner reserves space and narrow settings pin the guide and copy action', async ({page}) => {
  await page.route('**/api/version', route => route.fulfill({ json: { version: 'upcoming-build', channel: 'beta' } }))
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', {value: undefined})
    Object.defineProperty(navigator, 'clipboard', {value: {writeText: async url => { window.copiedUrl = url }}})
  })
  await page.goto('/q?q=صبر&h=0&scope=all&rel=all&sort=mushaf')
  const banner = page.locator('.app-update-notice')
  const surface = page.locator('[data-search-workspace]')
  await expect(banner).toBeVisible()
  await expect(surface.locator('[data-search-address]').first()).toBeVisible()
  for (const width of [1404, 960]) {
    await page.setViewportSize({width,height:917})
    await expect.poll(async () => (await surface.boundingBox()).y).toBe((await banner.boundingBox()).height)
  }
  const settings = surface.locator('[data-phase3-settings]')
  await settings.locator('summary').click()
  const controls = settings.locator('.reader-display-controls')
  await expect(controls).toBeVisible()
  expect(await controls.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1)
  await page.setViewportSize({width:360,height:420})
  const footer = settings.locator('.search-pane-footer')
  await expect(footer).toBeInViewport({ratio:1})
  await footer.getByRole('button',{name:'لینک',exact:true}).click()
  await expect(footer.getByRole('status')).toHaveText('کپی شد')
  await expect.poll(() => page.evaluate(() => window.copiedUrl)).toContain('/q?')
  await footer.getByRole('button',{name:'راهنما',exact:true}).click()
  await expect(settings.locator('.filter-guide')).toBeVisible()
  await settings.locator('.filter-guide > button').click()
  await banner.locator('.app-update-later').click()
  await expect(banner).toHaveCount(0)
  await expect.poll(async () => (await surface.boundingBox()).y).toBe(0)
})

test('guide chips and text rows share navigation dimensions', async ({page}) => {
  await page.goto('/q?q=صبر&h=0&scope=all&rel=all&sort=mushaf')
  if (page.viewportSize().width < 1024) await page.locator('[data-phase3-settings] summary').click()
  await page.locator('.search-pane-footer > button:visible').click()
  const guide = page.locator('.filter-guide .settings-guide:visible')
  await expect(guide).toBeVisible()
  const metrics = await guide.evaluate(async el => {
    await document.fonts.ready
    const unique = (selector, measure) => [...new Set(Array.from(el.querySelectorAll(selector), measure))]
    const height = node => node.getBoundingClientRect().height
    return {
      heights: unique('.chip, .guide-settings-row, .navigation-guide > div:first-child', height),
      padding: unique('.chip', node => getComputedStyle(node).padding),
      backgrounds: unique('.chip', node => getComputedStyle(node).backgroundColor),
      gaps: unique('.search-guide-examples, .search-professional-examples', node => getComputedStyle(node).rowGap),
    }
  })
  expect(metrics).toEqual({heights:[24], padding:['2px 10px'], backgrounds:['rgba(0, 0, 0, 0)'], gaps:['6px']})
})

test('history shows one chip for repeated advanced searches from older storage', async ({page}) => {
  const query = '(صبر | نصر) الله'
  await page.addInitScript(q => {
    const entries = ['&at=2', '&at=3&fl=Sabara'].map((suffix, time) => ({
      operation: {type:'text', link:'/q?q=' + encodeURIComponent(q) + suffix}, time,
    }))
    localStorage.setItem('mushaf.search-and-go-history.v1', JSON.stringify(entries))
  }, query)
  await page.goto('/s/47')
  await page.locator('.reader-surah-link').click()
  const panel = page.locator('[data-search-and-go]')
  await panel.getByRole('combobox').click()
  await expect(panel.locator('.search-and-go-history .chip')).toHaveText([query])
})

test('toolbar chips keep the same geometry with or without the translation label', async ({page}) => {
  await page.goto('/q?q=صبر&h=0&scope=all&rel=all&sort=mushaf')
  const toolbar = page.locator('.phase3-result-controls')
  const translation = toolbar.locator('.search-summary-translation')
  await expect(translation).toBeVisible()
  const chips = toolbar.locator(':scope > .chip, :scope > details > summary.chip')
  await expect(chips).toHaveCount(3)
  for (const pressed of [false, true]) {
    if (pressed) await translation.click()
    await expect(translation).toHaveAttribute('aria-pressed', String(pressed))
    const metrics = await chips.evaluateAll(nodes => nodes.map(node => {
      const {top, height} = node.getBoundingClientRect()
      const {padding, gap, fontSize, lineHeight, borderRadius} = getComputedStyle(node)
      return {top, height, padding, gap, fontSize, lineHeight, borderRadius}
    }))
    expect(metrics[0].height).toBe(28)
    expect(metrics[1]).toEqual(metrics[0])
    expect(metrics[2]).toEqual(metrics[0])
  }
})

test('inherited root mode releases text switches and finds ابتغوا وسیله', async ({page}) => {
  await page.goto('/q?q=' + encodeURIComponent('بغي وسل') + '&m=r&scope=all&rel=all&wg=1');
  const surface = page.locator('[data-search-workspace]');
  const settings = surface.locator('[data-phase3-settings]');
  const mobile = page.viewportSize().width < 1024;
  if (mobile) await settings.locator('summary').click();
  for (const index of [0, 1, 2]) {
    const toggle = settings.getByRole('switch').nth(index);
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
  }
  if (mobile) await settings.locator('summary').click();
  await surface.getByRole('combobox').fill('ابتغوا وسیله');
  await expect(surface.locator('[data-search-address="5:35"]')).toBeVisible({timeout:20000});
});

test('quick search finds ابتغوا وسیله after switching from root mode', async ({page}) => {
  await page.goto('/s/5');
  await page.locator('.reader-quick-search-trigger').click();
  const quick = page.locator('.quick-surah-search');
  await page.locator('.quick-search-mode button').nth(1).click();
  const menu = quick.locator('.quick-search-settings');
  await menu.locator('summary').click();
  await menu.getByRole('switch', {name: labels['quickSearch.allowWordGaps']}).click();
  await menu.getByRole('switch', {name: labels['search.acceptRoots']}).click();
  await menu.locator('summary').click();
  await expect(page.locator('.quick-search-mode button').first()).toHaveAttribute('aria-pressed', 'true');
  await quick.getByRole('searchbox').fill('ابتغوا وسیله');
  await expect(page.locator('.quick-search-status .analysis-position-button')).toBeVisible();
});

test('صبر نصر offers the two separated matches without silently changing adjacency', async ({page}) => {
  await page.goto('/q?q=' + encodeURIComponent('صبر نصر') + '&h=1&scope=all&rel=all&wg=0');
  const panel = page.locator('[data-search-workspace]');
  const offer = panel.locator('[data-allow-gaps]');
  await expect(offer).toContainText('۲', {timeout: 30000});
  await expect(panel.locator('[data-search-address]')).toHaveCount(0);
  await offer.click();
  await expect(panel.locator('[data-search-address="2:250"]')).toBeVisible();
  await expect(panel.locator('[data-search-address="6:34"]')).toBeVisible();
  await expect(offer).toHaveCount(0);
  await expect.poll(() => new URL(page.url()).searchParams.get('wg')).toBe('1');
});

test('empty search applies both necessary changes from one verified chip', async ({page}) => {
  await page.goto('/q?q=' + encodeURIComponent('نصر صبر') + '&h=0&scope=all&rel=all&wg=0&wo=1');
  const offers = page.locator('.search-recoveries button').filter({hasText:labels['quickSearch.allowWordGaps']}).filter({hasText:labels['searchP3.orderedWords']});
  await expect(offers).toHaveCount(1, {timeout:30000});
  await expect(offers).toContainText(labels['quickSearch.allowWordGaps']);
  await expect(offers).toContainText(labels['searchP3.orderedWords']);
  await expect(offers).toContainText('۲');
  await offers.click();
  await expect(page.locator('[data-search-address]')).toHaveCount(2);
  await expect.poll(() => {
    const params = new URL(page.url()).searchParams;
    return [params.get('wo'), params.get('wg'), params.get('h')];
  }).toEqual([null, '1', '0']);
});

test('empty search corrects the actual field only after a click', async ({page}) => {
  await page.goto('/q?q=' + encodeURIComponent('الرحمنن') + '&n=1&h=0&scope=all&rel=all');
  const field = page.locator('[data-search-workspace]').getByRole('combobox');
  const fix = page.locator('.search-recoveries button').filter({hasText:'الرحمن'}).first();
  await expect(fix).toBeVisible({timeout:30000});
  await expect(field).toHaveValue('الرحمنن');
  await fix.click();
  await expect(field).toHaveValue('الرحمن');
  await expect(page.locator('[data-search-address]').first()).toBeVisible();
  await expect(fix).toHaveCount(0);
});

test('quick empty search offers an in-surah correction', async ({page}) => {
  await page.goto('/s/1');
  await page.locator('.reader-quick-search-trigger').click();
  const menu = page.locator('.quick-surah-search .quick-search-settings');
  await menu.locator('summary').click();
  await expect(menu.getByRole('switch', {name: labels['ui.8a8b5ac72e']})).toHaveCount(0);
  await expect(menu.getByRole('switch')).toHaveCount(5);
  await menu.locator('summary').click();
  const field = page.locator('.quick-surah-search').getByRole('searchbox');
  await field.fill('الرحمنن');
  await page.locator('.search-recoveries button').filter({hasText:'الرحمن'}).first().click({timeout:20000});
  await expect(field).toHaveValue('الرحمن');
  await expect(page.locator('.quick-search-status .analysis-position-button')).toBeVisible();
});

test('whole Quran recovery leads a restricted multi-surah search and keeps the query', async ({page}) => {
  await page.goto('/q?q=' + encodeURIComponent('صبر نصر') + '&h=1&scope=selected&s=1,103&rel=all&wg=1&wo=1');
  const first = page.locator('.search-recoveries button').first();
  await expect(first).toContainText(labels['searchP3.scopeIn.all'], {timeout:30000});
  await expect(first).toContainText('۲');
  await first.click();
  await expect(page.locator('[data-search-address]')).toHaveCount(2);
  await expect.poll(() => {
    const params = new URL(page.url()).searchParams;
    return ['scope','s','q','wo','wg'].map(key => params.get(key));
  }).toEqual(['all',null,'صبر نصر','1','1']);
});

test('quick whole Quran recovery moves from one surah to all', async ({page}) => {
  await page.goto('/s/1');
  await page.locator('.reader-quick-search-trigger').click();
  const field = page.locator('.quick-surah-search').getByRole('searchbox');
  await field.fill('تواصوا');
  const first = page.locator('.search-recoveries button').first();
  await expect(first).toContainText(labels['searchP3.scopeIn.all'], {timeout:30000});
  await expect(first).toContainText("۳");
  await first.click();
  await expect(page.locator('.quick-search-scope button').last()).toHaveAttribute('aria-pressed','true');
  await expect(field).toHaveValue('تواصوا');
  await expect(page.locator('.quick-search-status .analysis-position-button')).toBeVisible({timeout:20000});
});

test('context excerpts join separated verse hits and open the tapped verse', async ({page}) => {
  await page.goto('/q?q=' + encodeURIComponent('صبر نصر') + '&co=context&scope=all&rel=all&wg=1');
  const card = page.locator('.search-result-card').filter({has:page.locator('[data-search-address="3:13"]')});
  await expect(card).toBeVisible({timeout:30000});
  await expect(card.locator('[data-search-address]')).toHaveCount(2);
  await expect(card.locator('.search-verse-gap')).toHaveText('…');
  await expect(card.locator('[data-search-match]')).toHaveCount(2);
  await card.locator('[data-search-address="3:17"] .search-result-open').click();
  await expect.poll(() => page.url()).toContain('/s/3/a/17');
});

test('surah excerpts retain both terms and expand to every matching verse', async ({page}) => {
  await page.goto('/q?q=' + encodeURIComponent('صبر نصر') + '&co=surah&s=3&scope=single&rel=all&wg=1');
  const card = page.locator('.search-result-card');
  await expect(card).toHaveCount(1,{timeout:30000});
  const words = (await card.locator('[data-search-match]').allTextContents()).join(' ').replace(/[\p{M}ـ]/gu,'');
  expect(words).toMatch(/صا?بر/);
  expect(words).toContain('نصر');
  const preview = await card.locator('[data-search-address]').count();
  const toggle = card.locator('.search-excerpt-toggle');
  await toggle.click();
  expect(await card.locator('[data-search-address]').count()).toBeGreaterThan(preview);
  await toggle.click();
  await expect(card.locator('[data-search-address]')).toHaveCount(preview);
});

test('match unit chip returns to verse without changing the selected surahs', async ({page}) => {
  await page.goto('/q?q=' + encodeURIComponent('صبر نصر') + '&co=context&s=2,3,6&scope=selected&rel=all&wg=1');
  const panel = page.locator('[data-search-workspace]');
  const chip = panel.locator('[data-match-unit="context"]');
  await expect(chip).toBeVisible({timeout:30000});
  await chip.click();
  await expect(panel.locator('[data-match-unit]')).toHaveCount(0);
  await expect.poll(() => {
    const params = new URL(page.url()).searchParams;
    return ['co','scope','s','wg'].map(key => params.get(key));
  }).toEqual([null,'selected','2,3,6','1']);
  await expect(panel.locator('[data-search-address]')).toHaveCount(2,{timeout:20000});
  const settings = panel.locator('[data-phase3-settings]');
  if (page.viewportSize().width < 1024) await settings.locator('summary').click();
  await expect(settings.locator('[data-phase3-unit="verse"]')).toHaveAttribute('aria-pressed','true');
});

for (const [q,s,unit] of [['صبر نصر',3,'context'],['آدم رمضان',2,'surah']]) {
  test('empty multiword search offers the narrowest successful unit ' + unit, async ({page}) => {
    await page.goto('/q?q=' + encodeURIComponent(q) + '&h=' + (s===3?'1':'0') + '&scope=single&s=' + s + '&rel=all&wg=1');
    const offer = page.locator('[data-offer-unit]');
    await expect(offer).toHaveAttribute('data-offer-unit',unit,{timeout:30000});
    if (s === 3) await expect(page.locator('.search-recoveries button').first()).toContainText(labels['searchP3.scopeIn.all']);
    await offer.click();
    await expect(page.locator('[data-match-unit]')).toHaveAttribute('data-match-unit',unit);
    await expect(page.locator('.search-result-card')).toHaveCount(s===3?4:1,{timeout:20000});
    await expect.poll(()=>new URL(page.url()).searchParams.get('s')).toBe(String(s));
  });
}

test('consecutive hits flow together with separate verse targets', async ({page}) => {
  await page.goto('/q?q=' + encodeURIComponent('صبر نصر') + '&co=context&s=3&scope=single&h=1&rel=all&wg=1')
  const run = page.locator('.search-verse-run').filter({has:page.locator('[data-search-address="3:125"]')})
  await expect(run.locator('.ayah-marker')).toHaveText(['١٢٥','١٢٦'], {timeout:30000})
  await expect(run.locator('.search-result-meta')).toHaveCount(1)
  await expect(run.locator('.ayah-marker').first()).toHaveCSS('font-family', /Hafs/)
  const verse = await run.locator('.search-result-text').first().textContent()
  expect(verse).not.toMatch(/[\u06D6-\u06DC\u06DF\u06E2\u06E3\u06EB\u06ED]/u)
  expect(verse).toContain('بَلَىٰٓ')
  expect(verse).toContain('ءَالَـٰفٍ')
  await run.locator('[data-search-address="3:126"] .ayah-marker').click()
  await expect.poll(() => page.url()).toContain('/s/3/a/126')
})

test('Hajj miss offers and applies the whole Quran with roots together', async ({page}) => {
  await page.goto('/q?q=' + encodeURIComponent('صبرو نصرو') + '&s=22&scope=single&h=0&rel=all&wg=1')
  const roots = page.locator('[data-whole-quran][data-include-roots]')
  await expect(roots).toContainText(labels['search.acceptRoots'], {timeout:30000})
  await expect(roots).toContainText(labels['searchP3.scopeIn.all'])
  await expect(page.locator('[data-offer-unit="context"][data-whole-quran]')).toBeVisible()
  await roots.click()
  await expect(page.locator('.search-result-card')).toHaveCount(1,{timeout:20000})
  await expect(rootControl(page)).toHaveAttribute(rootAttribute(page),'true')
  await expect.poll(() => new URL(page.url()).searchParams.get('scope')).toBe('all')
})

test('word features disable without a panel and recover when options return', async ({page}) => {
  await page.addInitScript(() => localStorage.setItem('mushaf.search-research-open.v1','true'));
  await page.goto('/q?q=رحمت&s=28&scope=single&rel=all&sp=1&h=0&p=0');
  const workspace = page.locator('[data-search-workspace]');
  const toggle = workspace.getByRole('button', {name:labels['searchP3.research'],exact:true});
  const panel = workspace.locator('[data-phase3-research]');
  const unavailable = async () => {
    await expect(workspace.locator('.search-miss')).toBeVisible({timeout:20000});
    await expect(toggle).toBeDisabled();
    await expect(toggle).toHaveAttribute('aria-expanded','false');
    await expect(panel).toBeHidden();
    expect(await toggle.evaluate(el => ['::before','::after'].map(p => getComputedStyle(el,p).content))).toEqual(['none','none']);
  };
  await unavailable();
  const field = workspace.getByRole('combobox');
  await field.fill('رحمة');
  await expect(toggle).toBeEnabled({timeout:20000});
  await expect(panel.locator('.search-facet-row').first()).toBeVisible();
  await field.fill('رحمت');
  await unavailable();
  await field.fill('رحمة');
  await expect(toggle).toBeEnabled();
  await toggle.click();
  await expect(panel).toBeHidden();
  await toggle.click();
  await expect(panel).toBeVisible();
});

test('Qasas spelling recovery ranks the correction, its roots and the whole Quran', async ({page}) => {
  const url = '/q?q=رحمت&s=28&scope=single&rel=all&sp=1&h=0&p=0';
  const field = page.locator('[data-search-workspace]').getByRole('combobox');
  const offers = page.locator('.search-recoveries button');
  for (const index of [1,2]) {
    await page.goto(url);
    await expect(offers).toHaveCount(3,{timeout:30000});
    await expect(field).toHaveValue('رحمت');
    await expect(offers.locator('bdi')).toHaveText(['«رحمة»','«رحمة»','«رحمة»']);
    await expect(offers.locator('small')).toHaveText([/^۳ /,/^۵ /,/^۵۸ /]);
    await expect(offers.nth(1)).toContainText(labels['search.acceptRoots']);
    await expect(offers.nth(2)).toContainText(labels['searchP3.scopeIn.all']);
    await offers.nth(index).click();
    await expect(field).toHaveValue('رحمة');
    await expect(page.locator('.search-results-summary [role=status]')).toContainText(index === 1 ? '۵ آیه' : '۵۸ آیه',{timeout:20000});
    await expect.poll(() => new URL(page.url()).searchParams.get('scope')).toBe(index === 1 ? 'single' : 'all');
  }
});

test('quick corrections fit a single row and full search stacks neutral choices', async ({page}) => {
  await page.goto('/s/24');
  await page.locator('.reader-quick-search-trigger').click();
  await page.locator('.quick-search-scope button').last().click();
  await page.locator('.quick-surah-search input[type=search]').fill('رحمتت');
  const quick = page.locator('.quick-search-miss .search-recoveries');
  await expect(quick.locator('.chip').nth(1)).toBeAttached({timeout:30000});
  for (const width of (page.viewportSize().width >= 1024 ? [1126,320,1126] : [320])) {
    await page.setViewportSize({width,height:800});
    await expect(quick.locator('.chip:visible')).toHaveCount(width === 320 ? 1 : 2);
    await expect(quick.locator('.chip').first()).toHaveCSS('height','28px');
    await expect(quick.locator('.chip').first()).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    expect(await quick.evaluate(row => {
      const area = row.getBoundingClientRect();
      return Array.from(row.children).every(chip => {
        const rect = chip.getBoundingClientRect();
        return getComputedStyle(chip).visibility === 'hidden' ||
          (rect.left >= area.left - 0.5 && rect.right <= area.right + 0.5 && rect.top === area.top);
      });
    })).toBe(true);
  }

  await page.goto('/q?q=رحمت&s=28&scope=single&rel=all&sp=1&h=0&p=0');
  const offers = page.locator('.search-miss .chip');
  await expect(offers).toHaveCount(3,{timeout:30000});
  const face = page.locator('.search-miss .search-miss-face');
  await expect(face).toBeVisible();
  await expect(face.locator('g circle')).toHaveCount(2);
  await expect(face).toHaveAttribute('aria-hidden', 'true');
  await expect(offers.first()).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  await expect.poll(() => offers.evaluateAll(buttons => buttons.length === 3 && buttons.every((button,i) =>
    button.scrollWidth <= button.clientWidth + 1 &&
    (!i || button.getBoundingClientRect().top > buttons[i-1].getBoundingClientRect().bottom)
  ))).toBe(true);
});

test('corrections only label changes to the current scope', async ({page}) => {
  await page.goto('/q?q=' + encodeURIComponent('رحمتت') + '&at=24&scope=meccan&h=0&wg=1&rel=all&sort=mushaf')
  const offers = page.locator('.search-miss .search-recoveries button')
  const global = offers.filter({ hasText: labels['searchP3.scopeIn.all'] })
  // The reader's seven Madinan groups put Al-Insan in the Meccan scope, including 76:31.
  await expect(offers.first()).toContainText('۸۸', { timeout: 30000 })
  await expect(global.first()).toContainText('۱۱۴', { timeout: 30000 })
  await expect(offers.filter({ hasText: labels['searchP3.scopeIn.meccan'] })).toHaveCount(0)
  await offers.first().click()
  await expect(page.locator('[data-search-address]').first()).toBeVisible({ timeout: 20000 })
  await expect.poll(() => new URL(page.url()).searchParams.get('scope')).toBe('meccan')
})

test('typing keeps the final Persian query and reports input and result latency separately', async ({page}, testInfo) => {
  await page.goto('/q?q=' + encodeURIComponent('رحمة') + '&scope=all&h=0&wg=1&rel=all')
  const panel = page.locator('[data-search-and-go]')
  await expect(panel.locator('[data-search-address]').first()).toBeVisible({timeout:30000})
  const field = panel.getByRole('combobox').first()
  await measureTyping(page, field, '[data-search-address="58:22"]', testInfo.project.name + '/advanced')
})

test('quick search typing on a loaded surah', async ({page}, testInfo) => {
  await page.goto('/s/58')
  await page.locator('.reader-quick-search-trigger').click()
  const field = page.locator('.quick-surah-search input[type=search]')
  await measureTyping(page, field, '.quick-search-status button', testInfo.project.name + '/quick')
})

async function measureTyping(page, field, selector, name) {
  const phrase = 'کتب فی قلوبهم الایمان'
  await field.fill('')
  await field.evaluate((input, { phrase, selector }) => {
    window.samples = []
    input.addEventListener('input', event => {
      const start = event.timeStamp
      requestAnimationFrame(() => window.samples.push(performance.now() - start))
      if (input.value !== phrase) return
      const observer = new MutationObserver(() => {
        if (!document.querySelector(selector)) return
        observer.disconnect()
        requestAnimationFrame(() => { window.resultMs = performance.now() - start })
      })
      observer.observe(document.body, { childList: true, subtree: true })
    })
  }, { phrase, selector })
  for (const char of phrase) {
    await page.keyboard.insertText(char)
    await page.waitForTimeout(45)
  }
  await expect(field).toHaveValue(phrase)
  await expect(page.locator(selector).first()).toBeVisible({timeout:20000})
  await page.waitForFunction(() => window.resultMs > 0)
  const timing = await page.evaluate(() => {
    const sorted = window.samples.slice().sort((a,b) => a-b)
    return { letters: sorted.length, median: sorted[Math.floor(sorted.length / 2)],
      p95: sorted[Math.ceil(sorted.length * 0.95) - 1], resultMs: window.resultMs }
  })
  console.log('search-timing', name, JSON.stringify(timing))
  expect(timing.letters).toBe(phrase.length)
}
