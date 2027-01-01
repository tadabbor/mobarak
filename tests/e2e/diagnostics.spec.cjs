const {test,expect}=require("@playwright/test")
test.beforeEach(async({page})=>{
  await page.addInitScript(()=>localStorage.setItem("mubarak.ui-language.v1","fa"))
})
test("a notebook visit does not enable motion or create any issue",async({page})=>{
  const issues=[]
  page.on("request",req=>{if(req.url().includes("/issues"))issues.push(req.url())})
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

test("a safe snapshot survives reload and is identical for TXT, share and a single public draft",async({page})=>{
  await page.addInitScript(()=>{
    window.drafts=[]
    window.open=(...args)=>window.drafts.push(args)
    Object.defineProperty(navigator,"canShare",{value:()=>true})
    Object.defineProperty(navigator,"share",{value:async({files})=>{window.shared=await files[0].text()}})
  })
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
  const text=await panel.locator("pre").innerText()
  expect(text).toContain("study type-error")
  expect(text).toContain("study rejection")
  expect(text).not.toMatch(/secret-note|private|localhost|https?:|\?s=/)
  expect(await page.evaluate(()=>window.drafts)).toEqual([])
  const pending=page.waitForEvent("download")
  await panel.getByRole("button",{name:/TXT/}).click()
  const file=await pending
  expect(file.suggestedFilename()).toBe("mobarak-log.txt")
  expect(require("node:fs").readFileSync(await file.path(),"utf8")).toBe(text)
  await panel.getByRole("button",{name:"اشتراک‌گذاری"}).click()
  await expect.poll(()=>page.evaluate(()=>window.shared)).toBe(text)
  await panel.getByRole("button",{name:/پیش‌نویس/}).click()
  const drafts=await page.evaluate(()=>window.drafts)
  expect(drafts).toHaveLength(1)
  const url=new URL(drafts[0][0])
  expect(url.origin+url.pathname).toBe("https://github.com/tadabbor/mobarak/issues/new")
  expect(url.searchParams.get("body")).toContain(text)
  expect(drafts[0][2]).toContain("noreferrer")
  await panel.getByRole("button",{name:"پاک کردن گزارش"}).click()
  await expect(panel.locator("pre")).not.toContainText("type-error")
  expect(await page.evaluate(()=>localStorage.getItem("mushaf.support.errors.v1"))).toBeNull()
})

test("motion is opt-in, three impulses only open a preview, and the menu works without the sensor",async({page})=>{
  await page.addInitScript(()=>{
    window.approvals=0
    window.open=()=>{window.sent=true}
    Object.defineProperty(window,"DeviceMotionEvent",{value:{requestPermission:async()=>++window.approvals===1?"denied":"granted"}})
  })
  await page.goto("/s/1")
  await page.getByRole("button",{name:"منوی برنامه",exact:true}).click()
  await page.locator(".drawer").getByRole("button",{name:"گزارش مشکل"}).click()
  const panel=dialog(page)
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
  await expect(dialog(page).locator("pre")).toContainText("reader reading-data")
  await dialog(page).getByRole("button",{name:"بستن"}).click()
  await expect(retry).toBeVisible()
})
