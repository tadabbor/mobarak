const { test, expect } = require("@playwright/test");
async function tool(page,title) {
  const direct = page.locator(".study-actions-row").getByRole("button",{name:title,exact:true});
  if(await direct.isVisible())return direct.click();
  await expect(page.locator(".study-menu")).toHaveCount(0);
  await page.getByTitle("ابزارهای بیشتر").click();
  await page.locator(".study-menu[data-state=open]").getByRole("button",{name:title,exact:true}).click();
  await expect(page.locator(".study-menu")).toHaveCount(0);
}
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
  for (let i = 0; i < 3; i++) await tool(page,"افزایش تورفتگی");
  await expect(editor.locator("p").last()).toHaveAttribute("style", /3.75em/);
  await expect(page.getByTitle("جدول شرط و جواب")).toHaveCount(0);
  await expect(editor.locator("td")).toHaveCount(0);
  await choose.click();
  await expect(page.locator("[data-surah-row]")).toHaveCount(114);
  await page.locator('[data-surah-row="114"]').click();
  await expect(editor.locator(".ayah-marker")).toHaveCount(6);
  await expect(editor).not.toContainText("شرط");
  await page.reload();
  await choose.click();
  await expect(page.locator('[data-surah-row="1"] .study-surah-badge bdi')).toHaveText(/^[١-٩][٠-٩]*$/);
  await page.locator('[data-surah-row="1"]').click();
  await expect(editor).toContainText("شرط");
  await expect(editor.locator("td")).toHaveCount(0);
});

test("split a verse and format the new paragraph", async ({ page }) => {
  await page.goto("/study/taha?s=1");
  const editor = page.locator(".study-paper .tiptap");
  await editor.click();
  await editor.locator(".verse-word").nth(1).click();
  for(const title of ["عنوان فصل","عنوان بخش"])await expect(page.getByRole("button",{name:title,exact:true})).toBeDisabled();
  await page.keyboard.press("Enter");
  for(const title of ["عنوان فصل","عنوان بخش"])await expect(page.getByRole("button",{name:title,exact:true})).toBeDisabled();
  await page.getByTitle("فهرست نشانه‌دار").click();
  await expect(editor.locator("ul li .ayah-marker").first()).toHaveText("١");
  await page.getByTitle("فهرست شماره‌دار").click();
  await expect(editor.locator("ol li .ayah-marker").first()).toHaveText("١");
});

test("verse lock, nested headings and anchored notes", async ({ page }) => {
  await page.goto("/study/taha?s=1");
  const editor = page.locator(".study-paper .tiptap");
  const words = editor.locator(".verse-word");
  await expect(words.first()).toBeVisible();
  const original = await words.allTextContents();
  await editor.click();
  await page.keyboard.press("Control+Home");
  await page.keyboard.press("Delete");
  await page.keyboard.insertText("test");
  // Typing before the first protected verse creates an editable paragraph.
  await expect(editor.locator("p").first()).toHaveText("test");
  await expect(editor.locator("p:has(.verse-word)").first()).not.toContainText("test");
  expect(await words.allTextContents()).toEqual(original);
  await page.getByTitle("عنوان فصل").click();
  await page.keyboard.insertText("فصل اول");
  await page.keyboard.press("Enter");
  await page.getByTitle("عنوان بخش").click();
  await page.keyboard.insertText("سیاق اول");
  await words.nth(4).click();
  await tool(page,"درج یادداشت");
  const draft=page.getByRole("textbox",{name:"متن یادداشت"});
  await draft.fill("توضیح من");
  await page.keyboard.press("Escape");
  await expect(editor.locator("[data-annotation]")).toHaveAttribute("data-annotation","توضیح من");
  await tool(page,"پنهان کردن یادداشت‌ها");
  await expect(page.locator(".study-paper.hide-notes")).toBeVisible();
  await tool(page,"نمایش یادداشت‌ها");
  await editor.locator("[data-annotation]").click();
  const read=page.locator(".study-note-read");
  await expect(read).toHaveText("توضیح من");
  await expect(draft).toHaveCount(0);
  await read.click();
  await expect(draft).toBeFocused();
  await expect(draft).toHaveValue("توضیح من");
  await page.keyboard.press("Escape");
  await editor.locator(".fold-toggle:not(.note-toggle)").first().click();
  await expect(editor.locator("h2")).toBeHidden();
  await editor.locator(".fold-toggle:not(.note-toggle)").first().click();
  await expect(editor.locator("h2")).toContainText("سیاق اول");
  await page.reload();
  await expect(editor.locator("[data-annotation]")).toHaveAttribute("data-annotation","توضیح من");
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
test("pinch controls text size and bottom toolbar heading acts at the tapped verse boundary", async ({
  page,
}) => {
  await page.goto("/study/taha?s=1");
  const paper = page.locator(".study-paper");
  const word = paper.locator('.verse-word[data-ayah="2"] .quran-word').first();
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
  await editor.locator(".ayah-marker").first().click();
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
  await expect(editor.locator("ol li .study-number")).toHaveText("١.");
  await editor.locator(".fold-toggle").first().click();
  await expect(editor.locator("h2").first()).toBeHidden();
  await expect.poll(numbers).toEqual(expected);
  await page.reload();
  await expect.poll(numbers).toEqual(expected);
  await editor.locator(".fold-toggle").first().click();
  await expect(outline.nth(3)).toHaveText("هدینگ");
});

test("heading commands convert the entire personal line and the index keeps file actions", async ({page}) => {
  await page.goto("/study/taha?s=1");
  const editor = page.locator(".study-paper .tiptap");
  await editor.locator(".ayah-marker").first().click();
  await page.getByTitle("عنوان فصل").click();
  await page.keyboard.insertText("متن کامل عنوان");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.getByTitle("عنوان بخش").click();
  await expect(editor.locator("h2")).toHaveText("متن کامل عنوان");
  await expect(editor.locator("h1")).toHaveCount(0);
  await page.reload();
  await expect(editor.locator("h2")).toHaveAttribute("data-heading-number", "۱");
  await expect(page.locator(".study-header").getByTitle("مطالعات من")).toHaveCount(0);
  await page.locator(".study-index-trigger").click();
  const index=page.locator(".study-index");
  await expect(index.getByTitle("مطالعات من")).toBeVisible();
  const transfer=index.getByTitle("ورود و خروج فایل دفتر");
  await expect(transfer).toHaveText("");
  await expect(transfer).toHaveCSS("border-top-width","0px");
  await transfer.click();
  await expect(page.getByRole("button",{name:"درون‌ریزی پشتیبان"})).toBeVisible();
});

test.describe("touch editing",()=>{
  test.use({hasTouch:true});
  test("panning over a word keeps selected and remaining matches until a tap",async({page})=>{
    await page.goto("/study?s=22");
    const word=page.locator('.verse-word[data-ayah="68"][data-word="3"] .quran-word');
    await word.tap();
    await word.tap();
    const add=page.locator(".study-add-match");
    await add.tap();
    await expect(add).toHaveAttribute("data-selected","2");
    const target=page.locator('.verse-word[data-ayah="60"] .quran-word').first();
    await target.evaluate(el=>{
      el.scrollIntoView({block:"center",behavior:"instant"});
      const rect=el.getBoundingClientRect();
      const send=(type,dy)=>el.dispatchEvent(new PointerEvent(type,{
        bubbles:true,cancelable:true,isPrimary:true,pointerType:"touch",pointerId:75,
        clientX:rect.left+3,clientY:rect.top+4+dy
      }));
      send("pointerdown",0);
      send("pointermove",-50);
      send("pointercancel",-50);
      window.scrollBy(0,50);
    });
    await expect(add).toHaveAttribute("data-selected","2");
    await expect(page.locator('[data-band="other"]')).toHaveCount(1);
    await expect(page.locator('[data-band="active"]')).toHaveCount(1);
    await target.tap();
    await expect(add).toHaveCount(0);
    await expect(page.locator(".study-bands i")).toHaveCount(0);
  });
  test("one tap after a verse allows Enter, two taps select the verse",async({page})=>{
    await page.goto("/study/taha?s=22");
    const editor=page.locator(".study-paper .tiptap");
    const marker=editor.locator(".ayah-marker").first();
    await marker.tap();
    await expect(editor).toBeFocused();
    await expect(page.locator(".study-repeat")).toHaveCount(0);
    await page.keyboard.press("Enter");
    await expect(editor.locator("p").first().locator(".ayah-marker")).toHaveCount(1);
    await expect(editor.locator("p").nth(1).locator(".verse-word").first()).toHaveAttribute("data-ayah","2");
    const second=editor.locator(".ayah-marker").nth(1);
    await second.tap();
    await second.tap();
    await expect(page.locator("[data-study-edge]")).toHaveCount(2);
    await expect(page.locator(".study-repeat")).toBeVisible();
  });
});

test("one bottom bar follows the keyboard, with help and the reader search settings", async ({
  page,
}) => {
  await page.goto("/study/taha?s=1");
  const bar = page.locator(".paper-tools");
  await expect(bar).toHaveCount(1);
  await expect(page.locator(".study-floating,.study-pins")).toHaveCount(0);
  await expect(page.getByText(/واژه‌های قرآن ثابت/)).toHaveCount(0);
  await page.getByRole("button", { name: "راهنمای دفتر مطالعه" }).click();
  await expect(page.getByText(/واژه‌های قرآن ثابت/)).toBeVisible();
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

test("the notebook header stays accessible below an update notice",async({page})=>{
  await page.route("**/api/version",route=>route.fulfill({json:{version:"next-test-build",releases:[]}}));
  await page.goto("/study/taha?s=22");
  const notice=page.locator(".app-update-notice");
  await expect(notice).toBeVisible();
  const index=page.locator(".study-index-trigger");
  await expect(index).toBeVisible();
  await page.evaluate(()=>window.scrollTo(0,600));
  await expect.poll(async()=>{
    const [bar,button]=await Promise.all([notice.boundingBox(),index.boundingBox()]);
    return button.y-(bar.y+bar.height);
  }).toBeGreaterThanOrEqual(-1);
  await index.click();
  await expect(page.locator(".study-index")).toBeVisible();
});

test.describe("touch boundaries",()=>{
  test.use({hasTouch:true});
  test("tap the first word, split, undo and redo without blurring the editor",async({page})=>{
    await page.goto("/study/taha?s=22");
    const editor=page.locator(".study-paper .tiptap");
    const first=editor.locator('.verse-word[data-ayah="2"] .quran-word').first();
    await first.tap();
    await expect(page).toHaveURL(/\/study\?s=22$/);
    await expect(editor).toBeFocused();
    await editor.evaluate(el=>el.addEventListener("blur",()=>el.dataset.lostFocus="yes"));
    await page.keyboard.press("Enter");
    const second=editor.locator("p").nth(1).locator(".verse-word").first();
    await expect(second).toHaveAttribute("data-ayah","2");
    await page.locator(".study-actions-row").getByTitle("برگرداندن تغییر").tap();
    await expect(editor.locator("p").first().locator('[data-ayah="2"]').first()).toBeVisible();
    await page.locator(".study-actions-row").getByTitle("انجام دوباره").tap();
    await expect(second).toHaveAttribute("data-ayah","2");
    await expect(editor).toBeFocused();
    await expect(editor).not.toHaveAttribute("data-lost-focus","yes");
  });
});

test("verse notes survive reload and tint leaves the final space clear",async({page})=>{
  await page.goto("/study?s=1");
  const editor=page.locator(".study-paper .tiptap");
  const verse=editor.locator('.verse-word[data-ayah="1"] .quran-word');
  await editor.locator(".ayah-marker").first().dblclick();
  await page.locator(".study-repeat").getByTitle("درج یادداشت").click();
  const draft=page.locator(".study-draft");
  await draft.locator("textarea").fill("شرح آیه");
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(editor.locator("[data-annotation]")).toHaveCount(1);
  await expect(editor.locator("[data-annotation-start]")).toHaveCount((await verse.count())-1);
  const underline=page.locator(".study-note-lines i");
  await expect(underline.first()).toHaveCSS("border-bottom-style","dotted");
  // A note has one dotted underline per visual line, including justified
  // gaps but excluding the whitespace after the last word.
  const checkLines=async()=>{
    const boxes=await verse.evaluateAll(tokens=>{
      const lines=[];
      for(const token of tokens){
        const r=token.getBoundingClientRect();
        let previous=lines[lines.length-1];
        if(!previous || Math.abs(previous.top-r.top)>3)lines.push({top:r.top,left:r.left,right:r.right});
        else { previous.left=Math.min(previous.left,r.left);previous.right=Math.max(previous.right,r.right); }
      }
      return lines;
    });
    await expect(underline).toHaveCount(boxes.length);
    await expect.poll(async()=>underline.evaluateAll((lines,expected)=>lines.length===expected.length &&
      lines.every((line,i)=>{
        const rect=line.getBoundingClientRect();
        return Math.abs(rect.left-expected[i].left)<1 && Math.abs(rect.right-expected[i].right)<1;
      }),boxes)).toBe(true);
  };
  await checkLines();
  await page.setViewportSize({width:320,height:740});
  await page.evaluate(()=>document.fonts.ready.then(()=>true));
  await checkLines();
  if(await page.evaluate(()=>navigator.maxTouchPoints>0)){
    await verse.last().tap();
    await expect(editor).not.toBeFocused();
  }else await verse.last().click();
  await expect(draft.locator(".study-note-read")).toHaveText("شرح آیه");
  await expect(draft.locator("textarea")).toHaveCount(0);
  await draft.getByTitle("ویرایش",{exact:true}).click();
  await expect(draft.locator("textarea")).toBeFocused();
  await expect(draft.locator("textarea")).toHaveValue("شرح آیه");
  await draft.getByTitle("رنگ نشانه").click();
  await draft.getByTitle("سبز",{exact:true}).click();
  await expect(editor.locator('[data-tint="mint"] .quran-word')).toHaveCount(await verse.count());
  await expect(verse.last()).not.toHaveCSS("background-color","rgba(0, 0, 0, 0)");
  await expect(editor.locator('[data-tint="mint"]').last()).toHaveCSS("background-color","rgba(0, 0, 0, 0)");
  await expect(editor.locator('[data-tint="mint"] .verse-word').last()).toHaveCSS("background-color","rgba(0, 0, 0, 0)");
  await draft.getByTitle("حذف",{exact:true}).click();
  await expect(editor.locator("[data-annotation],[data-annotation-start]")).toHaveCount(0);
  await expect(underline).toHaveCount(0);
});

test("heading buttons toggle off and the fold chevron follows expansion",async({page})=>{
  await page.goto("/study?s=1");
  const editor=page.locator(".study-paper .tiptap");
  await editor.locator(".ayah-marker").first().click();
  await tool(page,"عنوان فصل");
  await page.keyboard.insertText("عنوان آزمایشی");
  const toggle=editor.locator(".fold-toggle").first();
  await expect(toggle).toHaveAttribute("aria-expanded","true");
  const expectCentered=async()=>{
    await expect(toggle.locator("svg")).toBeVisible();
    const offset=await editor.locator("[data-heading-number]").evaluate(heading=>{
      const line=heading.getBoundingClientRect();
      const icon=heading.querySelector(".fold-toggle svg").getBoundingClientRect();
      return Math.abs(icon.top+icon.height/2-line.top-line.height/2);
    });
    expect(offset).toBeLessThanOrEqual(1);
  };
  await expectCentered();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded","false");
  await expectCentered();
  await toggle.click();
  await editor.locator("h1").click();
  await tool(page,"عنوان فصل");
  await expect(editor.locator("h1")).toHaveCount(0);
  await expect(editor.locator("p").filter({hasText:"عنوان آزمایشی"})).toHaveCount(1);
  await tool(page,"عنوان بخش");
  await expect(editor.locator("h2")).toHaveText("عنوان آزمایشی");
  await page.keyboard.press("End");
  await page.keyboard.insertText(" ادامهٔ عنوان".repeat(15));
  await expectCentered();
  await tool(page,"عنوان بخش");
  await expect(editor.locator("h2")).toHaveCount(0);
  await expect(editor.locator("p").filter({hasText:"عنوان آزمایشی"})).toHaveCount(1);
});

test("a backward list selection touching the previous paragraph leaves that paragraph alone",async({page})=>{
  await page.goto("/study?s=1");
  const editor=page.locator(".study-paper .tiptap");
  await editor.locator(".ayah-marker").first().click();
  await tool(page,"عنوان فصل");
  for(const value of ["عنوان","اول","دوم"]){
    await page.keyboard.insertText(value);
    await page.keyboard.press("Enter");
  }
  await page.keyboard.insertText("سوم");
  await editor.evaluate(root=>{
    const lines=Array.from(root.querySelectorAll("p")).filter(p=>!p.querySelector(".verse-word") && p.textContent.trim());
    const a=lines[0].firstChild,b=lines[2].firstChild;
    window.getSelection().setBaseAndExtent(b,b.length,a,a.length);
  });
  await expect(page.locator(".study-repeat")).toBeVisible();
  await tool(page,"فهرست نشانه‌دار");
  await expect(editor.locator("ul li")).toHaveText(["دوم","سوم"]);
  await expect(editor.locator(":scope > p").filter({hasText:"اول"})).toHaveCount(1);
});

test("turning off a new empty heading restores the original verse paragraphs",async({page})=>{
  await page.goto("/study?s=22");
  const editor=page.locator(".study-paper .tiptap");
  const start=editor.locator('.verse-word[data-ayah="2"] .quran-word').first();
  await start.click();
  const shape=()=>editor.locator(":scope > *").evaluateAll(nodes=>nodes.map(n=>
    [n.tagName,n.querySelectorAll(".verse-word").length,n.textContent]));
  const original=await shape();
  for(const title of ["عنوان فصل","عنوان بخش"]){
    await tool(page,title);
    await expect(editor.locator("[data-heading-number]")).toHaveCount(1);
    await tool(page,title);
    await expect(editor.locator("[data-heading-number]")).toHaveCount(0);
    expect(await shape()).toEqual(original);
  }
  // Keep the user's own paragraph break when the heading was inserted
  // at an existing boundary, even after saving and opening the document.
  await page.keyboard.press("Enter");
  await expect(editor.locator("p").nth(1).locator(".verse-word").first()).toHaveAttribute("data-ayah","2");
  const split=await shape();
  await tool(page,"عنوان فصل");
  await expect(editor.locator("h1")).toHaveCount(1);
  await page.reload();
  await editor.locator("h1").click();
  await tool(page,"عنوان فصل");
  await expect(editor.locator("h1")).toHaveCount(0);
  expect(await shape()).toEqual(split);
});

test("single and overlapping notes use the same color and inline editing",async({page})=>{
  await page.goto("/study?s=1");
  const editor=page.locator(".study-paper .tiptap");
  const words=editor.locator('.verse-word[data-ayah="1"] .quran-word');
  const draft=page.locator(".study-draft");
  const close=async()=>{
    await expect(draft.getByTitle("بستن")).toHaveCount(0);
    await page.locator(".study-header h1").click();
    await expect(draft).toHaveCount(0);
  };
  const write=async value=>{
    await page.locator(".study-repeat").getByTitle("درج یادداشت").click();
    await expect(draft.locator("textarea")).toHaveValue("");
    await draft.locator("textarea").fill(value);
    await close();
  };
  await editor.locator(".ayah-marker").first().dblclick();
  await write("تمام آیه");
  await words.first().dblclick();
  await words.nth(1).click({modifiers:["Shift"]});
  await write("دو واژه");
  await page.reload();
  const line=label=>page.locator(".study-note-lines").getByRole("button",{name:label,exact:true}).first();
  await expect(line("تمام آیه")).toBeVisible();
  await expect(line("دو واژه")).toBeVisible();
  const a=await line("تمام آیه").boundingBox(), b=await line("دو واژه").boundingBox();
  expect(b.y-a.y).toBeGreaterThanOrEqual(4);
  await line("تمام آیه").click();
  await expect(draft.locator(".study-note-read")).toHaveText("تمام آیه");
  await close();
  await words.first().click();
  const rows=draft.locator(".study-note-row");
  const checkColor=async label=>expect(rows.filter({hasText:label})).toHaveCSS("border-inline-start-color",
    await line(label).evaluate(el=>getComputedStyle(el).color));
  await expect(draft.locator(".study-note-read")).toHaveCount(2);
  await expect(draft.locator("textarea")).toHaveCount(0);
  await checkColor("دو واژه");
  await checkColor("تمام آیه");
  await draft.locator(".study-note-read").filter({hasText:"دو واژه"}).click();
  await expect(draft.locator("textarea")).toBeFocused();
  await expect(draft.locator("textarea")).toHaveValue("دو واژه");
  await draft.locator("textarea").fill("توضیح دوم");
  await draft.getByTitle("ویرایش",{exact:true}).click();
  await expect(draft.locator("textarea")).toHaveValue("تمام آیه");
  await close();
  await page.reload();
  await words.first().click();
  await expect(draft.locator(".study-note-read span")).toHaveText(["تمام آیه","توضیح دوم"]);
  await draft.locator(".study-note-read").filter({hasText:"توضیح دوم"}).click();
  await draft.getByTitle("حذف",{exact:true}).click();
  await expect(line("توضیح دوم")).toHaveCount(0);
  await words.first().click();
  await expect(draft.locator(".study-note-read")).toHaveText("تمام آیه");
  await checkColor("تمام آیه");
});

test("focus stays at the left of the header and the notebook title adapts", async ({page}) => {
  await page.goto("/study?s=22");
  const header = page.locator(".study-header");
  const focus = header.getByTitle("حالت تمرکز", {exact: true});
  const editor = page.locator(".study-paper .tiptap");
  await expect(editor).toHaveAttribute("contenteditable", "true");
  for (const width of [320, 390, 807, 1280]) {
    await page.setViewportSize({width, height: 797});
    await expect(header.locator(width <= 540 ? ".study-title-short" : ".study-title-full")).toBeVisible();
    await expect(header.locator(width <= 540 ? ".study-title-full" : ".study-title-short")).toBeHidden();
    await expect(header.locator("[data-study-go]")).toBeVisible();
    await expect(header.locator(".study-index-trigger")).toBeVisible();
    await expect(focus).toBeInViewport({ratio: 1});
    await expect.poll(() => focus.evaluate(button => {
      const bar = button.closest("header");
      return bar.scrollWidth <= bar.clientWidth + 1 &&
        button.getBoundingClientRect().right <= bar.querySelector(".study-index-trigger").getBoundingClientRect().left + 1;
    })).toBe(true);
    await expect(page.locator(".paper-tools").getByTitle("حالت تمرکز")).toHaveCount(0);
    await focus.click();
    await expect(editor).toHaveAttribute("contenteditable","false");
    await expect(page.locator(".study-actions-row")).toBeHidden();
    await header.getByTitle("بازگشت به ویرایش").click();
    await expect(editor).toHaveAttribute("contenteditable","true");
    await expect(page.locator(".study-actions-row")).toBeVisible();
  }
});

test("return to the visible word across notebook and reader without a second splash",async({page})=>{
  await page.addInitScript(()=>{
    localStorage.setItem("mubarak.ui-language.v1","fa");
    localStorage.setItem("mushaf.safavi-default.v1","true");
  });
  await page.goto("/s/22");
  await expect(page.locator(".startup-splash")).toHaveCount(0);
  const verse=(n)=>page.locator(`[data-reading-scroll] [data-ayah="${n}"][data-pos="1"]`).first();
  await verse(35).evaluate(el=>el.scrollIntoView({block:"start"}));
  await page.getByTitle("دفتر مطالعه",{exact:true}).first().click();
  const word=n=>page.locator(`.verse-word[data-ayah="${n}"][data-word="1"]`).first();
  await expect(word(35)).toBeInViewport();
  await word(53).evaluate(el=>{
    const top=document.querySelector(".study-navigation").getBoundingClientRect().bottom;
    window.scrollBy(0,el.getBoundingClientRect().top-top-3);
  });
  await page.locator(".study-header a").click();
  await expect(page.locator(".startup-splash")).toBeHidden();
  await expect(verse(53)).toBeInViewport();
  await expect.poll(()=>verse(53).evaluate(el=>Math.abs(el.getBoundingClientRect().top-
    el.closest("[data-reading-scroll]").getBoundingClientRect().top))).toBeLessThan(55);
});

test("glass focus button floats above the page and bold is immediate",async({page})=>{
  await page.goto("/study?s=22");
  const editor=page.locator(".study-paper .tiptap");
  const first=editor.locator(".quran-word").first();
  await expect(first).toBeVisible();
  await page.evaluate(()=>document.fonts.ready.then(()=>true));
  const top=(await first.boundingBox()).y;
  await page.getByTitle("حالت تمرکز").click();
  await expect.poll(async()=>(await first.boundingBox()).y).toBeLessThan(top-30);
  const exit=page.getByTitle("بازگشت به ویرایش");
  await page.mouse.move(5,200);
  await expect(exit).toHaveCSS("opacity","0.55");
  await exit.click();
  await first.dblclick();
  await page.locator(".study-repeat").getByTitle("پررنگ").click();
  await expect(editor.locator("strong .quran-word").first()).toBeVisible();
  await expect(page.locator(".study-bands i")).toHaveCount(0);
});

for(const [kind,title] of [["ol","فهرست شماره‌دار"],["ul","فهرست نشانه‌دار"]]){
  test(kind+" verse item keeps its prefix, separator and marker indent",async({page})=>{
    await page.goto("/study?s=22");
    const editor=page.locator(".study-paper .tiptap");
    const first=editor.locator(".quran-word").first();
    await first.click();
    await tool(page,title);
    const item=editor.locator(kind+" > li").first();
    await expect(item).toBeVisible();
    await first.click();
    await page.keyboard.insertText("ایمان آوردگان");
    await expect(item).toContainText("ایمان آوردگان");
    await expect(item.locator(".study-label-colon")).toHaveCount(1);
    const label=item.locator(".study-item-label");
    await expect(label).toHaveCSS("font-weight","400");
    const textColor=await item.evaluate(el=>getComputedStyle(el).color);
    const heading=await editor.evaluate(el=>{
      const sample=document.createElement("h1");
      el.parentElement.append(sample);
      const style=getComputedStyle(sample);
      const result={paper:style.backgroundColor,rule:style.borderInlineStart};
      sample.remove();
      return result;
    });
    await expect(label).toHaveCSS("border-inline-start",heading.rule);
    await expect(first).not.toHaveCSS("background-color",heading.paper);
    for(const part of [label,item.locator(".study-label-colon")]){
      await expect(part).toHaveCSS("color",textColor);
      await expect(part).toHaveCSS("background-color",heading.paper);
      await expect(part).toHaveCSS("font-size",await page.evaluate(()=>getComputedStyle(document.documentElement).fontSize));
    }
    const right=async()=>item.evaluate(el=>el.getBoundingClientRect().right);
    const before=await right();
    await tool(page,"افزایش تورفتگی");
    await expect.poll(right).toBeLessThan(before-10);
    await page.reload();
    await expect(item).toContainText("ایمان آوردگان");
    await expect(item.locator(".study-label-colon")).toHaveCount(1);
    await expect.poll(right).toBeLessThan(before-10);
  });
}

test("only selected occurrences get the full selection color in Mulk",async({page})=>{
  await page.goto("/study?s=67");
  const word=page.locator('.verse-word[data-ayah="23"] .quran-word').first();
  await word.dblclick();
  const other=page.locator('.study-bands [data-band="other"]');
  const current=page.locator('.study-bands i:not([data-band])').first();
  await expect(current).toHaveCSS("opacity","1");
  await expect(other.first()).toHaveCSS("opacity","0.55");
  const before=await other.count();
  await page.locator(".study-add-match").click();
  await expect(other).toHaveCount(before-1);
  await expect(page.locator('.study-bands [data-band="active"]').first()).toHaveCSS("opacity","1");
});

test("add matches in order and apply one list transaction to selected matches",async({page})=>{
  await page.goto("/study?s=22");
  const editor=page.locator(".study-paper .tiptap");
  const word=n=>editor.locator(`.verse-word[data-ayah="${n}"] .quran-word`).first();
  await expect(word(3)).toBeVisible();
  const box=await word(3).boundingBox();
  await word(3).dblclick({position:{x:box.width-4,y:box.height/2}});
  await editor.locator('.verse-word[data-ayah="3"] .quran-word').nth(1).click({modifiers:["Shift"]});
  const add=page.locator(".study-repeat .study-add-match");
  await expect(add).toBeVisible();
  await page.keyboard.press("Control+d");
  await expect(add).toHaveAttribute("data-selected","2");
  await add.click();
  await expect(add).toHaveAttribute("data-selected","3");
  await tool(page,"فهرست نشانه‌دار");
  for(const n of [3,8,11])await expect(editor.locator(`ul li .verse-word[data-ayah="${n}"][data-word="1"]`)).toHaveCount(1);
  await expect(editor.locator('ul li .verse-word[data-ayah="75"]')).toHaveCount(0);
  await expect(add).toHaveAttribute("data-selected","3");
  await page.keyboard.press("Escape");
  await expect(add).toHaveCount(0);
  await tool(page,"برگرداندن تغییر");
  await expect(editor.locator("ul")).toHaveCount(0);
  await word(3).dblclick({position:{x:box.width-4,y:box.height/2}});
  await editor.locator('.verse-word[data-ayah="3"] .quran-word').nth(1).click({modifiers:["Shift"]});
  await expect(add).toHaveAttribute("data-selected","1");
  // Dispatch W on the editor without invoking a browser's close-tab/window shortcut.
  const keyW=shiftKey=>editor.evaluate((el,shiftKey)=>el.dispatchEvent(new KeyboardEvent("keydown",
    {code:"KeyW",ctrlKey:true,shiftKey,cancelable:true,bubbles:true})),shiftKey);
  const remove=page.locator(".study-repeat .study-remove-match");
  await keyW(false);
  await keyW(false);
  await expect(add).toHaveAttribute("data-selected","3");
  await keyW(true);
  await expect(add).toHaveAttribute("data-selected","2");
  await remove.click();
  await expect(add).toHaveAttribute("data-selected","1");
  await expect(remove).toHaveCount(0);
  await page.keyboard.press("Control+d");
  await page.keyboard.press("Control+d");
  await page.keyboard.press("Backspace");
  await expect(add).toHaveAttribute("data-selected","2");
  const expectIndent=async amount=>{
    await expect(add).toHaveAttribute("data-selected","2");
    for(const n of [3,8])await expect(word(n).locator("xpath=ancestor::p")).toHaveAttribute("style",amount);
    await expect(word(11).locator("xpath=ancestor::p")).not.toHaveAttribute("style",/1\.25em|2\.5em/);
  };
  await page.keyboard.press("Tab");
  await expectIndent(/1\.25em/);
  await page.keyboard.press("Tab");
  await expectIndent(/2\.5em/);
  await page.keyboard.press("Shift+Tab");
  await expectIndent(/1\.25em/);
  await tool(page,"افزایش تورفتگی");
  await expectIndent(/2\.5em/);
  await page.keyboard.press("Control+d");
  await expect(add).toHaveAttribute("data-selected","3");
  await page.keyboard.press("Backspace");
  await expect(add).toHaveAttribute("data-selected","2");
  await page.keyboard.press("Escape");
  await expect(page.locator(".study-repeat,.study-bands i")).toHaveCount(0);
});

test("notebook transfers use opposite actions and print only the report", async ({page}) => {
  await page.goto("/study?s=1");
  await page.locator(".study-index-trigger").click();
  await page.locator(".study-index").getByTitle("ورود و خروج فایل دفتر").click();
  const dialog = page.getByRole("dialog", {name:"ورود و خروج فایل دفتر"});
  await expect(dialog.getByRole("button",{name:"برون‌بری پشتیبان"}).locator(".lucide-upload")).toBeVisible();
  await expect(dialog.getByRole("button",{name:"درون‌ریزی پشتیبان"}).locator(".lucide-download")).toBeVisible();
  await expect(dialog).not.toContainText("بدون رمز");
  const download = page.waitForEvent("download");
  await dialog.getByRole("button",{name:"Word"}).click();
  expect((await download).suggestedFilename()).toMatch(/\.docx$/);
  await expect(dialog.getByRole("status")).toContainText("Word");

  const popup = page.waitForEvent("popup");
  await dialog.getByRole("button",{name:"چاپ / PDF"}).click();
  const report = await popup;
  await report.emulateMedia({media:"print"});
  await expect(report.locator("article")).toHaveCSS("direction","rtl");
  await expect(report.locator("article")).toHaveCSS("text-align","right");
  await expect(report.locator("h1")).toContainText("فاتحه");
  await expect(report.locator(".font-quran").first()).toBeVisible();
  await expect(report.locator("header")).toBeHidden();
  await expect(report.getByRole("dialog",{includeHidden:true})).toHaveCount(0);
  await report.close();
  await expect(dialog).toBeVisible();
});

test("heading start moves by verse and focus mode toggles the entire row", async ({page}) => {
  await page.goto("/study?s=22");
  const paper = page.locator(".study-paper .tiptap");
  const heading = paper.locator("h2").first();
  const firstVerse = paper.locator("h2 + p .verse-word").first();
  await paper.locator('.verse-word[data-ayah="5"] .quran-word').first().click();
  await tool(page, "عنوان بخش");
  await page.keyboard.insertText("بخش آزمایشی");
  await expect(firstVerse).toHaveAttribute("data-ayah", "5");
  const floating = page.locator(".study-float.study-repeat");
  await expect(page.locator(".paper-tools select,.paper-tools .study-heading-start")).toHaveCount(0);
  await floating.getByTitle("انتقال عنوان به آیهٔ بعد").click();
  await expect(firstVerse).toHaveAttribute("data-ayah", "6");
  await floating.getByTitle("انتقال عنوان به آیهٔ قبل").click();
  await expect(firstVerse).toHaveAttribute("data-ayah", "5");
  await expect(heading).toHaveText("بخش آزمایشی");
  const arrowInset = () => heading.evaluate(el =>
    el.querySelector(".fold-toggle svg").getBoundingClientRect().left - el.getBoundingClientRect().left);
  const editInset = await arrowInset();
  await page.getByTitle("حالت تمرکز", {exact:true}).click();
  const toggle = heading.locator(".fold-toggle");
  const surface = () => heading.evaluate(el => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor]);
  const openSurface = await surface();
  const arrowColor = await toggle.evaluate(el => getComputedStyle(el).color);
  expect(await arrowInset()).toBeCloseTo(editInset, 0);
  await heading.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).not.toHaveCSS("color", arrowColor);
  expect(await surface()).toEqual(openSurface);
  expect(await arrowInset()).toBeCloseTo(editInset, 0);
  await expect(firstVerse).toBeHidden();
  await heading.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(firstVerse).toBeVisible();
});

test("Hajj: fa-qul shows both lighter matches until added",async({page})=>{
  await page.goto("/study?s=22");
  await page.locator('.verse-word[data-ayah="68"][data-word="3"] .quran-word').dblclick();
  const other=page.locator('.study-bands [data-band="other"]');
  const added=page.locator('.study-bands [data-band="active"]');
  await expect(other).toHaveCount(2);
  await expect(other.first()).toHaveCSS("opacity","0.55");
  await page.locator(".study-add-match").click();
  await expect(other).toHaveCount(1);
  await expect(added).toHaveCount(1);
  await expect(added).toHaveCSS("opacity","1");
  await page.locator(".study-remove-match").click();
  await expect(other).toHaveCount(2);
  await expect(added).toHaveCount(0);
});

test("repeat add stays put and paragraph breaks are idempotent",async({page})=>{
  await page.goto("/study?s=22");
  const editor=page.locator(".study-paper .tiptap");
  const word=n=>editor.locator(`.verse-word[data-ayah="${n}"] .quran-word`).first();
  await expect(word(3)).toBeVisible();
  const box=await word(3).boundingBox();
  await word(3).dblclick({position:{x:box.width-4,y:box.height/2}});
  await editor.locator('.verse-word[data-ayah="3"] .quran-word').nth(1).click({modifiers:["Shift"]});
  const add=page.locator(".study-repeat .study-add-match");
  await expect(add).toBeVisible();
  const initial=await add.boundingBox();
  for(const count of [2,3]){
    await page.mouse.click(initial.x+initial.width/2,initial.y+initial.height/2);
    await expect(add).toHaveAttribute("data-selected",String(count));
    const now=await add.boundingBox();
    expect(now.x).toBeCloseTo(initial.x,0);
    expect(now.y).toBeCloseTo(initial.y,0);
  }
  await page.keyboard.press("Enter");
  for(const n of [3,8,11])await expect(editor.locator(`p > :nth-child(1 of .verse-word)[data-ayah="${n}"][data-word="1"]`)).toHaveCount(1);
  const count=await editor.locator("p").count();
  await page.getByTitle("شروع بند جدید پیش از موارد انتخاب‌شده").click();
  await expect(editor.locator("p")).toHaveCount(count);
});

test("Word bullet shortcut uses the toolbar command and has a visible hint",async({page})=>{
  await page.goto("/study?s=22");
  const editor=page.locator(".study-paper .tiptap");
  await editor.locator(".quran-word").first().click();
  const bullet=page.locator(".study-actions-row").getByRole("button",{name:"فهرست نشانه‌دار",exact:true});
  if(await bullet.isVisible())await expect(bullet).toHaveAttribute("title",/Shift\+L/);
  await page.keyboard.press("Control+Shift+L");
  await expect(editor.locator("ul li").first()).toBeVisible();
});

test("typing above the opening verse keeps the protected text intact",async({page})=>{
  await page.goto("/study?s=22");
  const editor=page.locator(".study-paper .tiptap");
  const word=editor.locator(".quran-word").first();
  const original=await word.innerText();
  await word.click();
  await page.keyboard.press("Control+Home");
  await page.keyboard.insertText("یادداشت");
  await expect(editor.locator("p").first()).toHaveText("یادداشت");
  await expect(word).toHaveText(original);
});

test("two backspaces remove just the marker and then the indent",async({page})=>{
  await page.goto("/study?s=22");
  const editor=page.locator(".study-paper .tiptap");
  const word=n=>editor.locator(`.verse-word[data-ayah="${n}"] .quran-word`).first();
  await expect(word(3)).toBeVisible();
  const box=await word(3).boundingBox();
  await word(3).dblclick({position:{x:box.width-4,y:box.height/2}});
  await editor.locator('.verse-word[data-ayah="3"] .quran-word').nth(1).click({modifiers:["Shift"]});
  const add=page.locator(".study-repeat .study-add-match");
  await expect(add).toBeVisible();
  await page.keyboard.press("Control+d");
  await expect(add).toHaveAttribute("data-selected","2");
  await add.click();
  await expect(add).toHaveAttribute("data-selected","3");
  await tool(page,"فهرست شماره‌دار");
  await page.keyboard.press("Escape");
  await word(8).click();
  await page.keyboard.press("Backspace");
  const line=word(8).locator("xpath=ancestor::p");
  await expect(editor.locator(".study-number")).toHaveText(["١.","٢."]);
  await expect(line).toHaveAttribute("style",/1\.25em/);
  await page.keyboard.press("Backspace");
  await expect(line).not.toHaveAttribute("style",/1\.25em/);
  await page.keyboard.press("Tab");
  await expect(line).toHaveAttribute("style",/1\.25em/);
  await page.keyboard.press("Shift+Tab");
  await expect(line).not.toHaveAttribute("style",/1\.25em/);
});
