const { test, expect } = require("@playwright/test");
test("personal text, structure and progress follow the selected surah", async ({
  page,
}) => {
  await page.goto("/study/taha?s=1");
  const editor = page.locator(".study-paper .tiptap");
  const choose = page.locator("header select");
  await expect(choose.locator("option")).toHaveCount(114);
  await expect(editor.locator(".ayah-marker")).toHaveCount(7);
  await editor.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("شرط");
  for (let i = 0; i < 3; i++) await page.getByTitle("افزایش تورفتگی").click();
  await expect(editor.locator("p").last()).toHaveAttribute("style", /3.75em/);
  await page.getByTitle("جدول شرط و جواب").click();
  await expect(editor.locator("td")).toHaveCount(6);
  await choose.selectOption("114");
  await expect(editor.locator(".ayah-marker")).toHaveCount(6);
  await expect(editor).not.toContainText("شرط");
  await page.reload();
  await expect(choose.locator('option[value="1"]')).toContainText("✅");
  await choose.selectOption("1");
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
  await expect(editor.locator("ul li .ayah-marker").first()).toHaveText("۱");
  await page.getByTitle("فهرست شماره‌دار").click();
  await expect(editor.locator("ol li .ayah-marker").first()).toHaveText("۱");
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
  const search = page.getByRole("searchbox");
  await search.fill("۲۵۵");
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
  await search.fill("لا ريب فيه");
  await expect(hit).toHaveAttribute("data-ayah", "2");
  await expect(hit).toBeInViewport();
});
test("pinch controls text size and floating heading acts at the tapped word", async ({
  page,
}) => {
  await page.goto("/study/taha?s=1");
  const paper = page.locator(".study-paper");
  const word = paper.locator(".verse-word").nth(5);
  await word.click();
  await page
    .locator(".study-floating")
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
