const {test,expect}=require("@playwright/test")
test.beforeEach(async({page})=>{
  await page.addInitScript(()=>localStorage.setItem("mubarak.ui-language.v1","fa"))
})
test("a notebook visit does not enable motion or create any issue",async({page})=>{
  const issues=[]
  page.on("request",req=>{if(/problem-reports|\/issues/.test(req.url()))issues.push(req.url())})
  await page.goto("/study?s=1")
  await expect(page.locator(".study-paper .ayah-marker")).toHaveCount(7)
  expect(await page.evaluate(()=>localStorage.getItem("mushaf.support.shake.v1"))).toBeNull()
  expect(issues).toEqual([])
})

const dialog=page=>page.getByRole("dialog",{name:"گزارش مشکل"})
const openStudy=async page=>{
  await page.getByRole("button",{name:"راهنمای دفتر مطالعه"}).click()
  await page.getByRole("button",{name:"گزارش مشکل"}).click()
  await expect(dialog(page)).toBeVisible()
}

test("a safe snapshot survives reload and is identical for TXT, share and one anonymous issue",async({page})=>{
  await page.addInitScript(()=>{
    window.open=()=>{window.opened=true}
    Object.defineProperty(navigator,"canShare",{value:()=>true})
    Object.defineProperty(navigator,"share",{value:async({files})=>{window.shared=await files[0].text()}})
  })
  const posts=[]
  let release
  const waiting=new Promise(resolve=>{release=resolve})
  await page.route("**/api/problem-reports",async route=>{
    posts.push(route.request())
    await waiting
    await route.fulfill({status:201,json:{number:123,html_url:"https://private.test"}})
  })
  await page.context().addCookies([{name:"session",value:"secret-note",url:test.info().project.use.baseURL || process.env.READER_URL || "http://127.0.0.1:3009"}])
  await page.goto("/study?s=1&private=secret-note")
  await expect(page.locator(".study-paper .ayah-marker")).toHaveCount(7)
  await page.evaluate(()=>{
    window.dispatchEvent(new ErrorEvent("error",{message:"secret-note",filename:"private/path",error:new TypeError("secret-note")}))
    window.dispatchEvent(new PromiseRejectionEvent("unhandledrejection",{reason:"secret-note",promise:Promise.resolve()}))
  })
  const stored=await page.evaluate(()=>localStorage.getItem("mushaf.support.errors.v1"))
  expect(stored).toContain("type-error")
  expect(stored).not.toContain("secret-note")
  await page.reload()
  await openStudy(page)
  const panel=dialog(page)
  await panel.getByRole("combobox").selectOption("slow")
  await expect(panel.locator("pre")).toBeHidden()
  await panel.locator("summary").click()
  const text=await panel.locator("pre").innerText()
  expect(text).toContain("study type-error")
  expect(text).toContain("study rejection")
  expect(text).not.toMatch(/secret-note|private|localhost|https?:|\?s=/)
  expect(posts).toEqual([])
  const pending=page.waitForEvent("download")
  await panel.getByRole("button",{name:/TXT/}).click()
  const file=await pending
  expect(file.suggestedFilename()).toBe("mobarak-log.txt")
  expect(require("node:fs").readFileSync(await file.path(),"utf8")).toBe(text)
  await panel.getByRole("button",{name:"اشتراک‌گذاری"}).click()
  await expect.poll(()=>page.evaluate(()=>window.shared)).toBe(text)
  const send=panel.locator(".report-notice button")
  await send.click()
  await expect(send).toBeDisabled()
  await expect.poll(()=>posts.length).toBe(1)
  const headers=await posts[0].allHeaders()
  expect(headers.cookie).toBeUndefined()
  expect(headers.authorization).toBeUndefined()
  expect(headers.referer).toBe(new URL(page.url()).origin+"/")
  expect(headers.origin).toBe(new URL(page.url()).origin)
  expect(posts[0].method()).toBe("POST")
  expect(posts[0].postData()).not.toMatch(/private|secret-note|day|https?:|\?s=/)
  const body=posts[0].postDataJSON()
  expect(body).toEqual({area:"study",kind:"slow",release:expect.any(String),build:expect.any(String),events:expect.any(Array)})
  expect(text).toBe(["Mobarak / diagnostics v2","Current release: "+body.release+(body.build?" "+body.build:""),
    "Report: study slow","Events (oldest first):",...body.events].join("\n"))
  release()
  const receipt=panel.locator(".report-notice a")
  await expect(receipt).toHaveAttribute("href","https://github.com/tadabbor/mobarak/issues/123")
  await expect(receipt).toHaveAttribute("rel","noreferrer")
  await expect(send).toHaveCount(0)
  expect(posts).toHaveLength(1)
  expect(await page.evaluate(()=>!!window.opened)).toBe(false)
  await panel.getByRole("button",{name:"پاک کردن گزارش"}).click()
  await expect(panel.locator("pre")).not.toContainText("type-error")
  expect(await page.evaluate(()=>localStorage.getItem("mushaf.support.errors.v1"))).toBeNull()
})

test("motion is opt-in, three impulses only open a preview, and the menu works without the sensor",async({page})=>{
  const requests=[]
  await page.route("**/api/problem-reports",route=>{requests.push(1);return route.abort()})
  await page.addInitScript(()=>{
    window.approvals=0
    window.open=()=>{window.sent=true}
    Object.defineProperty(window,"DeviceMotionEvent",{value:{requestPermission:async()=>++window.approvals===1?"denied":"granted"}})
  })
  await page.goto("/s/1")
  await page.getByRole("button",{name:"منوی برنامه",exact:true}).click()
  await page.locator(".drawer-version-footer").getByRole("button",{name:"گزارش مشکل"}).click()
  const panel=dialog(page)
  await expect(panel.getByRole("link",{name:/ربات بله/})).toHaveAttribute("href","https://ble.ir/mobarak_bot")
  await expect(panel.locator("pre")).toHaveCount(0)
  await panel.getByRole("button",{name:/در مبارک/}).click()
  await panel.getByRole("button",{name:"بازگشت به روش‌های گزارش"}).click()
  await panel.getByRole("button",{name:/در مبارک/}).click()
  const toggle=panel.getByRole("switch")
  await expect(toggle).not.toBeChecked()
  await toggle.click()
  await expect(panel.getByRole("status")).toBeVisible()
  await expect(toggle).not.toBeChecked()
  await toggle.click()
  await expect(toggle).toBeChecked()
  await panel.getByRole("button",{name:"بستن"}).click()
  await expect(panel).toBeHidden()
  await page.evaluate(async()=>{
    for(let i=0;i<3;i++){
      const e=new Event("devicemotion")
      Object.assign(e,{acceleration:{x:19,y:4,z:2}})
      window.dispatchEvent(e)
      await new Promise(r=>setTimeout(r,220))
    }
  })
  await expect(panel).toBeVisible()
  expect(await page.evaluate(()=>!!window.sent)).toBe(false)
  expect(requests).toEqual([])
  await toggle.click()
  await expect(toggle).not.toBeChecked()
})

test("a previous unresponsive tab leaves a one-time marker with no personal details",async({page})=>{
  await page.goto("/study?s=1")
  await expect(page.locator(".study-paper .ayah-marker")).toHaveCount(7)
  await page.evaluate(async()=>{
    await new Promise((resolve,reject)=>{
      const open=indexedDB.open("mobarak-responsiveness",1)
      open.onupgradeneeded=()=>open.result.createObjectStore("signals")
      open.onerror=reject
      open.onsuccess=()=>{
        const db=open.result
        const tx=db.transaction("signals","readwrite")
        tx.objectStore("signals").put({day:Math.floor(Date.now()/86400000),area:"reader",detail:"bad-private-input"},"pending")
        tx.oncomplete=()=>{db.close();resolve()}
        tx.onerror=reject
      }
    })
  })
  await page.reload()
  await expect.poll(()=>page.evaluate(()=>localStorage.getItem("mushaf.support.errors.v1"))).toContain("possible-freeze")
  await openStudy(page)
  await dialog(page).locator("summary").click()
  await expect(dialog(page).locator("pre")).toContainText("reader possible-freeze")
  await expect(dialog(page).locator("pre")).not.toContainText("bad-private-input")
  await dialog(page).getByRole("button",{name:"پاک کردن گزارش"}).click()
  await page.reload()
  await openStudy(page)
  await expect(dialog(page).locator("pre")).not.toContainText("possible-freeze")
})

test("startup failure keeps retry separate and a report available without the reader",async({page})=>{
  await page.route("**/data/meta.json*",route=>route.abort())
  await page.goto("/s/1")
  const retry=page.locator(".startup-error button")
  await expect(retry).toBeVisible()
  await page.getByRole("button",{name:"گزارش مشکل"}).click()
  await dialog(page).locator("summary").click()
  await expect(dialog(page).locator("pre")).toContainText("reader reading-data")
  await dialog(page).getByRole("button",{name:"بستن"}).click()
  await expect(retry).toBeVisible()
})

test("a manual reader report needs a category and stays available if sending fails",async({page})=>{
  const posts=[]
  await page.route("**/api/problem-reports",async route=>{
    posts.push(route.request().postDataJSON())
    if(posts.length===3)return route.abort()
    await route.fulfill({status:posts.length===1?503:429,json:{message:"secret-note"}})
  })
  await page.goto("/s/1")
  await page.getByRole("button",{name:"منوی برنامه",exact:true}).click()
  await page.locator(".drawer-version-footer").getByRole("button",{name:"گزارش مشکل"}).click()
  const panel=dialog(page)
  await expect(panel.getByRole("link",{name:/ربات بله/})).toHaveAttribute("href","https://ble.ir/mobarak_bot")
  await expect(panel.locator("pre")).toHaveCount(0)
  await panel.getByRole("button",{name:/در مبارک/}).click()
  await panel.locator("summary").click()
  await panel.getByRole("button",{name:"پاک کردن گزارش"}).click()
  const send=panel.locator(".report-notice button")
  await expect(send).toBeDisabled()
  await panel.getByRole("combobox").selectOption("display")
  const preview=await panel.locator("pre").innerText()
  expect(preview).toContain("Report: reader display")
  for(const hint of ["فعال نیست","کمی بعد","تأیید نشد"]){
    await send.click()
    await expect(panel.getByRole("alert")).toContainText(hint)
    await expect(panel).not.toContainText("secret-note")
    await expect(panel.locator("pre")).toHaveText(preview)
    await expect(panel.getByRole("button",{name:/TXT/})).toBeEnabled()
  }
  expect(posts).toHaveLength(3)
  expect(posts[0]).toMatchObject({area:"reader",kind:"display",events:[]})
})
