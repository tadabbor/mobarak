const {test, expect} = require("@playwright/test");

const documentKey = "mushaf.study.document.v1.1";
const notebook = page => page.evaluate(key => localStorage.getItem(key), documentKey);
const editor = page => page.locator(".study-paper .tiptap");

async function displaySettings(page) {
  const title = "تنظیمات نمایش دفتر مطالعه";
  if (!await page.getByTitle(title, {exact:true}).isVisible())
    await page.getByTitle("ابزارهای بیشتر").click();
  await page.getByTitle(title, {exact:true}).click();
  return page.getByRole("dialog", {name:title});
}

test("the original notebook has stable word indices and no saved document on first visit", async ({page}) => {
  await page.goto("/study?s=1");
  const paper = editor(page);
  await expect(paper.locator(".ayah-marker")).toHaveCount(7);
  const words = paper.locator(".verse-word");
  expect(await words.evaluateAll(nodes => nodes.every((n,i) => n.dataset.index === String(i)))).toBe(true);
  await expect(paper.locator("p")).toHaveCount(1);
  expect(await notebook(page)).toBeNull();
});

test("display switches are independent and preserve saved words and personal edits", async ({page}) => {
  await page.goto("/study?s=1");
  const paper = editor(page);
  const words = paper.locator(".verse-word");
  await expect(paper.locator(".ayah-marker")).toHaveCount(7);
  const original = await words.allTextContents();
  const end = paper.locator('[data-ayah="2"][data-word="4"] .quran-word');
  const mark = () => end.evaluate(el => getComputedStyle(el, "::after").content);
  const top = n => paper.locator('[data-ayah="'+n+'"][data-word="1"] .quran-word').evaluate(el => el.getBoundingClientRect().top);
  await page.evaluate(() => document.fonts.ready);
  const first = await top(2);
  expect(await mark()).toBe("none");
  const settings = await displaySettings(page);
  const punctuation = settings.getByRole("switch",{name:"نشانه‌گذاری آیات"});
  const paragraphs = settings.getByRole("switch",{name:"پاراگراف‌بندی و تورفتگی"});
  await expect(paragraphs).not.toBeChecked();
  await punctuation.click();
  await expect.poll(mark).toBe('"؛"');
  await paragraphs.click();
  await expect.poll(async () => (await top(3)) - (await top(2))).toBeGreaterThan(30);
  await punctuation.click();
  await expect.poll(mark).toBe("none");
  await page.keyboard.press("Escape");
  expect(await notebook(page)).toBeNull();
  await page.reload();
  await expect(page.locator(".study-paper[data-paragraphs]")).toBeVisible();
  expect(await words.allTextContents()).toEqual(original);
  await paper.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("یادداشت من");
  await expect.poll(() => notebook(page)).toContain("یادداشت من");
  const saved = await notebook(page);
  await displaySettings(page);
  await expect(paragraphs).toBeChecked();
  await expect(punctuation).not.toBeChecked();
  await paragraphs.click();
  await punctuation.click();
  await page.keyboard.press("Escape");
  expect(await notebook(page)).toEqual(saved);
  expect(await words.allTextContents()).toEqual(original);
  await expect.poll(() => top(2)).toBeCloseTo(first,0);
  await displaySettings(page);
  await paragraphs.click();
  await page.keyboard.press("Escape");
  await page.goto("/study?s=4");
  const inside = editor(page).locator('[data-ayah="46"][data-word="11"] [data-inside]');
  await expect(inside).toHaveAttribute("data-inside","«");
  const starts = editor(page).locator(".verse-word[data-paragraph]");
  expect(await starts.evaluateAll(nodes => nodes.length > 0 && nodes.every(atom =>
    Math.abs(atom.getBoundingClientRect().top - atom.firstElementChild.getBoundingClientRect().top) < 2
  ))).toBe(true);
  await expect.poll(() => inside.evaluate(el => getComputedStyle(el,"::after").content)).toBe('"«"');
});

test("app settings configure the notebook only", async ({page}) => {
  await page.addInitScript(() => localStorage.setItem("mubarak.ui-language.v1", "fa"));
  await page.goto("/s/1");
  await page.getByRole("button",{name:"منوی برنامه",exact:true}).click();
  await page.locator(".drawer-version-footer").getByRole("button",{name:"تنظیمات",exact:true}).click();
  await page.locator(".settings-screen").getByRole("switch",{name:"نشانه‌گذاری آیات"}).click();
  await expect(page.locator(".quran-word[data-after]")).toHaveCount(0);
  await page.goto("/study?s=1");
  await expect(page.locator(".study-paper[data-punctuation]")).toBeVisible();
  await expect(editor(page).locator(".ayah-marker")).toHaveCount(7);
  expect(await notebook(page)).toBeNull();
});
