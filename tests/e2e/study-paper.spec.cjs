const { test, expect } = require("@playwright/test");
async function quick(page, query) {
  await page.locator(".reader-quick-search-trigger").click();
  const input = page.locator(".quick-surah-search input[type=search]");
  await input.fill(query);
  if (/^[٠-٩۰-۹]+$/.test(query))
    await page
      .locator(".quick-destination-chips button")
      .filter({ hasText: "آیه" })
      .first()
      .click();
}
test("personal text, structure and progress follow the selected surah", async ({
  page,
}) => {
  await page.goto("/study/taha?s=1");
  const editor = page.locator(".study-paper .tiptap");
  const choose = page.locator("[data-study-go]");

  await expect(editor.locator(".ayah-marker")).toHaveCount(7);
  await editor.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("شرط");
  for (let i = 0; i < 3; i++) await page.getByTitle("افزایش تورفتگی").click();
  await expect(editor.locator("p").last()).toHaveAttribute("style", /3.75em/);
  await page.getByTitle("جدول شرط و جواب").click();
  await expect(editor.locator("td")).toHaveCount(6);
  await choose.click();
  await expect(page.locator("[data-surah-row]")).toHaveCount(114);
  await page.locator('[data-surah-row="114"]').click();
  await expect(editor.locator(".ayah-marker")).toHaveCount(6);
  await expect(editor).not.toContainText("شرط");
  await page.reload();
  await choose.click();
  await expect(page.locator('[data-surah-row="1"]')).toContainText("✅");
  await page.locator('[data-surah-row="1"]').click();
  await expect(editor).toContainText("شرط");
  await expect(editor.locator("td")).toHaveCount(6);
});

test("split a verse and format the new paragraph", async ({ page }) => {
  await page.goto("/study/taha?s=1");
  const editor = page.locator(".study-paper .tiptap");
  await editor.click();
  await editor.locator(".verse-word").nth(1).click();
  await page.keyboard.press("Enter");
  await page.getByTitle("فهرست نشانه‌دار").click();
  await expect(editor.locator("ul li .ayah-marker").first()).toHaveText("١");
  await page.getByTitle("فهرست شماره‌دار").click();
  await expect(editor.locator("ol li .ayah-marker").first()).toHaveText("١");
});

test("verse lock, nested headings and collapsible notes", async ({ page }) => {
  await page.goto("/study/taha?s=1");
  const editor = page.locator(".study-paper .tiptap");
  const words = editor.locator(".verse-word");
  await expect(words.first()).toBeVisible();
  const original = await words.allTextContents();
  await editor.click();
  await page.keyboard.press("Control+Home");
  await page.keyboard.press("Delete");
  await page.keyboard.insertText("test");
  await expect(editor).not.toContainText("test");
  expect(await words.allTextContents()).toEqual(original);
  await page.getByTitle("عنوان فصل").click();
  await page.keyboard.insertText("فصل اول");
  await page.keyboard.press("Enter");
  await page.getByTitle("عنوان بخش").click();
  await page.keyboard.insertText("سیاق اول");
  await words.nth(4).click();
  await page.getByTitle("درج یادداشت").click();
  await page.keyboard.insertText("توضیح من");
  await expect(editor.locator("aside")).toContainText("توضیح من");
  await page.getByTitle("پنهان کردن یادداشت‌ها").click();
  await expect(editor.locator("aside")).toBeHidden();
  await page.getByTitle("نمایش یادداشت‌ها").click();
  await editor.locator(".note-toggle").click();
  await expect(editor.locator("aside")).toBeHidden();
  await editor.locator(".note-toggle").click();
  await editor.locator(".fold-toggle:not(.note-toggle)").first().click();
  await expect(editor.locator("h2")).toBeHidden();
  await editor.locator(".fold-toggle:not(.note-toggle)").first().click();
  await expect(editor.locator("h2")).toContainText("سیاق اول");
  await page.reload();
  await expect(editor.locator("aside")).toContainText("توضیح من");
  expect(await words.allTextContents()).toEqual(original);
});

test("reader typography and jump by number or phrase", async ({ page }) => {
  await page.goto("/study/taha?s=2");
  await quick(page, "۲۵۵");
  const hit = page.locator(".verse-word[data-found]").first();
  await expect(hit).toHaveAttribute("data-ayah", "255");
  await expect(hit).toBeInViewport();
  const paragraph = page.locator(".study-paper p").first();
  await expect(paragraph).toHaveCSS("text-align", "justify");
  await expect(paragraph).toHaveCSS("font-size", "22px");
  await expect(paragraph).toHaveCSS("line-height", "45.1px");
  await expect(page.locator(".study-paper")).not.toContainText(
    /[\u06D6-\u06DC\u06DE\u06E9\u06DF\u06E3\u06EB\u06E2\u06ED]/,
  );
  await quick(page, "لا ريب فيه");
  await expect(hit).toHaveAttribute("data-ayah", "2");
  await expect(hit).toBeInViewport();
});
test("pinch controls text size and bottom toolbar heading acts at the tapped word", async ({
  page,
}) => {
  await page.goto("/study/taha?s=1");
  const paper = page.locator(".study-paper");
  const word = paper.locator(".verse-word").nth(5);
  await word.click();
  await page
    .locator(".study-actions-row")
    .getByRole("button", { name: "عنوان بخش" })
    .click();
  await page.keyboard.insertText("بخش من");
  await expect(paper.locator("h2")).toHaveText("بخش من");
  await paper.evaluate((el) => {
    const send = (type, d) =>
      el.dispatchEvent(
        new TouchEvent(type, {
          bubbles: true,
          touches: d
            ? [0, d].map(
                (x, i) =>
                  new Touch({
                    target: el,
                    identifier: i,
                    clientX: 80 + x,
                    clientY: 400,
                  }),
              )
            : [],
        }),
      );
    send("touchstart", 100);
    send("touchmove", 150);
    send("touchend", 0);
  });
  await expect(paper.locator(".tiptap")).toHaveCSS("font-size", "33px");
  await page.reload();
  await expect(paper.locator(".tiptap")).toHaveCSS("font-size", "33px");
});

test("resume Hajj from the notebook entry and reuse pinned surah chips", async ({
  page,
}) => {
  await page.goto("/study/taha?s=22");
  const go = page.locator("[data-study-go]");
  await expect(go).toHaveText("حج");
  await go.click();
  await page
    .locator("[data-search-and-go] .drawer-recent-shortcuts:not([inert]) .chip")
    .filter({ hasText: "حج" })
    .first()
    .click({ delay: 700 });
  await page.keyboard.press("Escape");
  await quick(page, "٥٥");
  const verse = page.locator('.verse-word[data-ayah="55"]').first();
  await expect(verse).toBeInViewport();
  await page.goto("/study/taha?fallback=1");
  await expect(go).toHaveText("حج");
  await expect(verse).toBeInViewport();
  await go.click();
  await expect(
    page.locator("[data-search-and-go] .chip[data-pinned]").first(),
  ).toBeVisible();
  await page.locator('[data-surah-row="1"]').click();
  await expect(go).toContainText("فاتحه");
  await go.click();
  await page.locator("[data-search-and-go] .chip[data-pinned]").first().click();
  await expect(go).toHaveText("حج");
  await expect(verse).toBeInViewport();
});

test("shared Go accepts a surah name and Arabic verse digits", async ({
  page,
}) => {
  await page.goto("/study/taha?s=1");
  await page.locator("[data-study-go]").click();
  const panel = page.locator("[data-search-and-go]");
  await panel.getByRole("combobox").fill("حج ٥٥");
  const option = panel
    .locator(".drawer-destination-options button")
    .filter({ hasText: "٥٥" })
    .first();
  await option.click();
  await expect(page.locator(".verse-word[data-found]").first()).toHaveAttribute(
    "data-ayah",
    "55",
  );
  await expect(
    page.locator(".verse-word[data-found]").first(),
  ).toBeInViewport();
});

test("a jump during font loading takes precedence over the saved position", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const ready = new Promise((resolve) => {
      window.finishFonts = resolve;
    });
    Object.defineProperty(document.fonts, "ready", { value: ready });
  });
  await page.goto("/study/taha?s=22");
  await quick(page, "٥٥");
  const verse = page.locator('.verse-word[data-ayah="55"]').first();
  await expect(verse).toBeInViewport();
  await page.evaluate(() => window.finishFonts());
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("mushaf.study.position.v1.22"))?.y,
      ),
    )
    .toBeGreaterThan(1000);
  await expect(verse).toBeInViewport();
});

test("Persian list markers and chapter-first outline survive folding and reload", async ({
  page,
}) => {
  await page.goto("/study/taha?s=1");
  const editor = page.locator(".study-paper .tiptap");
  await editor.locator(".verse-word").nth(1).click();
  for (const label of [
    "عنوان فصل",
    "عنوان بخش",
    "عنوان بخش",
    "عنوان بخش",
    "عنوان فصل",
    "عنوان بخش",
  ]) {
    await page.getByTitle(label).click();
    await page.keyboard.insertText("هدینگ");
    await page.keyboard.press("Enter");
  }
  const outline = editor.locator("[data-heading-number]");
  const numbers = () =>
    outline.evaluateAll((nodes) => nodes.map((n) => n.dataset.headingNumber));
  const expected = ["۱", "۱-۱", "۱-۲", "۱-۳", "۲", "۲-۱"];
  await expect.poll(numbers).toEqual(expected);
  await page.keyboard.insertText("فهرست");
  await page.getByTitle("فهرست شماره‌دار").click();
  await expect(editor.locator("ol li")).toHaveCSS("list-style-type", "persian");
  await editor.locator(".fold-toggle").first().click();
  await expect(editor.locator("h2").first()).toBeHidden();
  await expect.poll(numbers).toEqual(expected);
  await page.reload();
  await expect.poll(numbers).toEqual(expected);
  await editor.locator(".fold-toggle").first().click();
  await expect(outline.nth(3)).toHaveText("هدینگ");
});

test("heading commands convert the entire current line, including inside notes", async ({
  page,
}) => {
  await page.goto("/study/taha?s=1");
  const editor = page.locator(".study-paper .tiptap");
  await editor.locator(".verse-word").nth(2).click();
  await page.getByTitle("درج یادداشت").click();
  await page.keyboard.insertText("متن کامل عنوان");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.getByTitle("عنوان فصل").click();
  const heading = editor.locator("aside h1");
  await expect(heading).toHaveText("متن کامل عنوان");
  await expect(heading).toHaveAttribute("data-heading-number", "۱");
  await expect(editor.locator("aside p")).toHaveCount(0);
  await page.getByTitle("عنوان بخش").click();
  await expect(editor.locator("aside h2")).toHaveText("متن کامل عنوان");
  await expect(editor.locator("aside .fold-toggle")).toHaveCSS("float", "left");
  await page.reload();
  await expect(editor.locator("aside h2")).toHaveAttribute(
    "data-heading-number",
    "۱",
  );
});

test("one bottom bar follows the keyboard, with help and the reader search settings", async ({
  page,
}) => {
  await page.goto("/study/taha?s=1");
  const bar = page.locator(".paper-tools");
  await expect(bar).toHaveCount(1);
  await expect(page.locator(".study-floating,.study-pins")).toHaveCount(0);
  await expect(page.getByText(/واژه‌های قرآن قفل/)).toHaveCount(0);
  await page.getByRole("button", { name: "راهنمای دفتر مطالعه" }).click();
  await expect(page.getByText(/واژه‌های قرآن قفل/)).toBeVisible();
  await page.keyboard.press("Escape");
  await page.evaluate(() => {
    Object.defineProperty(visualViewport, "height", {
      value: innerHeight - 260,
      configurable: true,
    });
    visualViewport.dispatchEvent(new Event("resize"));
  });
  await expect(bar).toHaveCSS("bottom", "260px");
  await page.evaluate(() => {
    delete visualViewport.height;
    visualViewport.dispatchEvent(new Event("resize"));
  });
  await expect(bar).toHaveCSS("bottom", "0px");
  await page.locator(".reader-quick-search-trigger").click();
  await expect(page.locator(".quick-search-mode button")).toHaveCount(3);
  await expect(page.locator(".quick-search-scope button")).toHaveCount(2);
  await page.locator(".quick-search-scope button").last().click();
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem("mushaf.quick-search-scope")),
    )
    .toBe('"quran"');
});
