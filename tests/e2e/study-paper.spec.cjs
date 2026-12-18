const { test, expect } = require("@playwright/test");
test("personal text, structure and progress follow the selected surah", async ({
  page,
}) => {
  await page.goto("/study/taha?s=1");
  const editor = page.locator(".study-paper .tiptap");
  const choose = page.locator("header select");
  await expect(choose.locator("option")).toHaveCount(114);
  await expect(editor).toContainText("﴿٧﴾");
  await editor.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("شرط");
  for (let i = 0; i < 3; i++) await page.getByTitle("افزایش تورفتگی").click();
  await expect(editor.locator("p").last()).toHaveAttribute("style", /3.75em/);
  await page.getByTitle("جدول شرط و جواب").click();
  await expect(editor.locator("td")).toHaveCount(6);
  await choose.selectOption("114");
  await expect(editor).toContainText("﴿٦﴾");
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
  await expect(editor.locator("ul li")).toContainText("﴿١﴾");
  await page.getByTitle("فهرست شماره‌دار").click();
  await expect(editor.locator("ol li")).toContainText("﴿١﴾");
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
