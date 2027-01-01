const {test,expect}=require("@playwright/test");

test("the notebook index offers sync next to file transfer without asking for a token",async({page})=>{
  await page.route("**/api/study/github",route=>route.fulfill({json:{login:""}}));
  await page.goto("/study?s=22");
  await page.locator(".study-index-trigger").click();
  const header=page.locator(".study-index .transfer-title");
  await expect(header.locator(".transfer-trigger")).toBeVisible();
  await header.locator(".study-sync-trigger").click();
  await expect(page.locator(".study-cloud input")).toHaveCount(0);
  await expect(page.getByRole("button",{name:"ورود با گیت‌هاب"})).toBeEnabled();
});

test("signed-in readers can select a repository and save just the current surah",async({page})=>{
  const saved=[];
  await page.route("**/api/study/github",route=>{
    const {action,raw}=route.request().postDataJSON();
    if(action==="push")saved.push(JSON.parse(raw).surah);
    const result={status:{login:"reader"},list:{repos:["reader/notes","reader/other"],all:false,manage:""},inspect:{branch:"main",private:true,sha:""},push:"a".repeat(40)};
    return route.fulfill({json:result[action]});
  });
  await page.goto("/study?s=22#github");
  await page.getByRole("button",{name:"reader/notes"}).click();
  await page.getByRole("button",{name:"ذخیرهٔ اولین نسخهٔ این سوره"}).click();
  await expect(page.getByText("نسخه‌ها یکسان‌اند.")).toBeVisible();
  expect(saved).toEqual([22]);
});
