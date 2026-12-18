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
  await editor.evaluate((root) => {
    window.getSelection().collapse(root.querySelector("p"), 1);
  });
  await expect.poll(() => editor.evaluate(() => window.getSelection().anchorOffset)).toBeGreaterThan(0);
  await page.keyboard.press("Enter");
  await page.getByTitle("فهرست نشانه‌دار").click();
  await expect(editor.locator("ul li")).toContainText("﴿١﴾");
  await page.getByTitle("فهرست شماره‌دار").click();
  await expect(editor.locator("ol li")).toContainText("﴿١﴾");
});
