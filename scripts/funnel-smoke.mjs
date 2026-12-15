// Run with Playwright against a clean, credential-free dev server on loopback.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
const base = "http://127.0.0.1:4379";
const browser = await chromium.launch();
async function check(name, test, desktop = false) {
  const p = await browser.newPage({viewport: desktop ? {width:1280,height:900} : {width:390,height:844}});
  const errors = [];
  p.on("pageerror", e => errors.push(e.message));
  p.setDefaultTimeout(9000);
  await p.route("**/*", r => r.request().url().startsWith(base+"/") ? r.continue() : r.abort());
  const go = path => p.goto(base+path, { timeout: 30000 });
  const click = re => p.getByRole("button",{name:re}).click();
  await p.addInitScript(()=>{document.addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent='nextjs-portal{display:none!important}';document.head.append(s)})});
  try {
    await test({p, go, click});
    assert.deepEqual(errors, []);
    console.log("PASS",name);
  } finally { await p.close(); }
}
try {
  await check("desktop quiz choices, back, reduced motion", async ({p,go,click}) => {
    await p.emulateMedia({reducedMotion:"reduce"});
    await go('/start');
    await p.getByLabel('Current city').fill('Lisbon');
    await click(/Continue/);
    await p.locator('input').first().fill('Bali');
    await click(/Continue/);
    await click(/Take the quick quiz/i);
    await p.waitForTimeout(550);for(let i=0;i<10;i++){
const opts=p.locator('main button');const count=(await opts.count())-2;
for(let j=0;j<count;j++)await opts.nth(j).click();
await opts.first().click();
if(i===1){await click(/^Back$/);
    await click(/^Next$/)}
await click(i===9?/Reveal my matches/i:/^Next$/);
}
await p.waitForURL('**/results/*',{timeout:16000});
    await p.getByText(/Life in your top match/).waitFor();
  },true);
  await check("mobile preview, local checkout and all ranking pages", async ({p,go,click}) => {
    await go('/start/words');
    await p.locator('textarea').fill('I work remotely and I like a quiet tropical beach with a tight budget. Safety is important and I love yoga.');
    await click(/Read my answer/);
    await click(/find my place/i);
    await click(/see my results now/i);
    await p.waitForURL('**/results/*');
    await click(/explore this match/i);
    await p.getByText('How this place fits your answers').waitFor();
    await click(/hide details/i);
    await p.getByLabel(/email address/i).fill('local@example.com');
    await click(/unlock my full results/i);
    const saved = p.waitForEvent("download");
    await p.getByRole("link", { name: /Download my results/i }).click();
    const download = await saved;
    assert.equal(download.suggestedFilename(), "Find-Your-Place.txt");
    assert.equal(await download.failure(), null);
    await click(/show top 50/i);
    await click(/^Show more$/);
    await click(/^Show more$/);
    assert.equal(await p.getByRole("button",{name:/^Show more$/}).count(),0);
    await p.reload();
    await p.getByText("Show top 50").waitFor();
  });
  await check("AI profile automatic reveal", async ({p,go,click}) => {
    await go("/start/ai");
    await p.getByPlaceholder(/Paste the full profile/).fill("I want a quiet tropical beach and warm weather. I work remotely and enjoy hiking and yoga.");
    await click(/Read my profile/);
    const start = Date.now();
    await click(/find my place/i);
    await p.waitForURL("**/results/*",{timeout:20000});
    assert(Date.now()-start>=9800);
    await p.getByText(/Life in your top match/).waitFor();
  });
  await check("receipt link delay, retry, late local unlock and reload", async ({p,go,click}) => {
    await go('/start/words');
    await p.locator('textarea').fill('I work remotely and I like a quiet tropical beach with a tight budget. Safety is important and I love yoga.');
    await click(/Read my answer/);
    await click(/find my place/i);
    await click(/see my results now/i);
    await p.waitForURL('**/results/*');let id=p.url().split('/').pop();
    await go('/results/'+id+'?unlocked=1');
    await p.getByText("Your unlock is delayed").waitFor({timeout:24000});if(await p.getByRole('button',{name:/unlock my full/i}).count())throw Error("second checkout");
    await click(/Check again/);const result=await p.request.post(base+'/api/unlock',{data:{runId:id}});assert.equal(result.status(),200);
    await p.getByText('Show top 50').waitFor();
    await p.reload();
    await p.getByText('Show top 50').waitFor();
  });
  await check("story gallery, individual image handoff, recovery and download", async ({p,go,click}) => {
    const created = await p.request.post(base + "/api/score", {
      data: { source: "quiz", inputs: { preferredClimate: "tropical", beachMountain: "beach" } },
    });
    const { runId } = await created.json();
    assert.ok(runId);
    const url = "/results/" + runId;
    const invalid = await p.request.get(base + "/api/share/" + runId + "?slide=place&view=reveal");
    assert.equal(invalid.status(), 409);
    const dna = /\/api\/share\/[^/]+\?slide=dna/;
    await p.route(dna, r => r.fulfill({status: 200, contentType: "text/html", body: "invalid"}));
    await go(url);
    const gallery = p.getByRole("region", { name: "Story gallery" });
    await gallery.scrollIntoViewIfNeeded();
    await gallery.getByRole("button", {name: "Retry"}).waitFor();
    await p.unroute(dna);
    await click(/^Retry$/);
    await click(/^Preview your place DNA$/);
    await click(/^Close preview$/);
    assert.equal(await gallery.locator("li").count(), 2);
    const unlock = await p.request.post(base + "/api/unlock", { data: {runId} });
    assert.equal(unlock.status(), 200);
    await go(url);
    await p.getByText("Show top 50").waitFor();
    await gallery.scrollIntoViewIfNeeded();
    await p.evaluate(() => {
      window.calls = [];
      Object.defineProperties(navigator, {
        canShare: { configurable: true, value: () => true },
        share: { configurable: true, value: async payload => {
          const file = payload.files[0];
          window.calls.push([Object.keys(payload), payload.files.length, file.name, file.type, navigator.userActivation.isActive]);
          if (window.calls.length === 2) throw new DOMException("Cancelled", "AbortError");
        } },
      });
    });
    for (const label of ["your place DNA", "your top match", "the quiz invitation"]) {
      await gallery.getByRole("button", {name: "Share " + label, exact: true}).click({timeout: 20000});
      assert.equal(await p.locator("dialog[open]").count(), 0);
    }
    assert.deepEqual(await p.evaluate(() => window.calls),
      ["dna","place","cta"].map(id => [["files"],1,"find-your-place-"+id+".png","image/png",true]));
    await p.evaluate(() => Object.defineProperty(navigator, "canShare", {value: () => false}));
    await click(/^Share your top match$/);
    const dialog = p.getByRole("dialog");
    await dialog.getByText(/Save the image or/).waitFor();
    const saving = p.waitForEvent("download");
    await dialog.getByRole("link", {name: "Save your top match"}).click();
    const file = await saving;
    assert.equal(file.suggestedFilename(), "find-your-place-place.png");
    assert.equal(await file.failure(), null);
    await p.keyboard.press("Escape");
    await dialog.waitFor({state:"hidden"});
    const importText = await p.getByText(/in this browser to compare costs/).innerText();
    await click(/^Save and compare$/);
    await p.waitForURL("**/planner?source=report");
    await p.getByText(/Saved shortlist restored/).waitFor();
    const selected = await p.locator('select[aria-label^="Place "] option:checked').allTextContents();
    assert.equal(new Set(selected).size, 3);
    assert.ok(importText.includes(selected.join(", ")));
  });
  await check("exclude locations, preserve purchased scores, save planner changes", async ({p,go,click}) => {
    await p.emulateMedia({reducedMotion:"reduce"});
    await go("/start");
    await p.getByLabel("Current city").fill("London");
    await click(/Continue/);
    await p.locator("summary").click();
    await p.getByLabel("Exclude a city or country").selectOption("Thailand");
    await click(/Continue/);
    await click(/Describe yourself/);
    await p.locator("textarea").fill("I work remotely. I love tropical beaches. I am on a tight budget. I want to avoid Vietnam.");
    await click(/Read my answer/);
    await click(/Remove exclusion for Thailand/);
    await p.getByRole("button",{name:/Remove exclusion for Vietnam/}).waitFor();
    await click(/find my place/i);
    await p.waitForURL("**/results/*");
    const runId = p.url().split("/").pop();
    const read = async () => (await p.request.get(base + "/api/result/" + runId)).json();
    const preview = await read();
    assert.deepEqual(preview.free.inputs.excludedPlaces, ["Vietnam"]);
    assert(!preview.locked);
    await p.getByText("The full ranking of " + preview.free.topCount + " places").waitFor();
    await p.getByLabel(/email address/i).fill("local@example.com");
    await click(/unlock my full results/i);
    await p.getByText("Show top 50").waitFor();
    const paid = await read();
    assert.equal(paid.locked.ranking.length, preview.free.topCount);
    assert(!paid.locked.ranking.some(place => place.country === "Vietnam"));
    const estimate = await p.request.post(base + "/api/refine", {data:{
      runId, additionalInputs:{annualIncomeBand:"50-100k",taxResidenceCountry:"Canada"},
    }});
    assert.equal(estimate.status(), 200);
    assert.deepEqual((await read()).locked, paid.locked);
    await go("/planner");
    await p.getByLabel("What matters most?").selectOption("mountain_access_score");
    await click(/Jun.*Aug/);
    await p.getByRole("slider").press("Home");
    await p.getByLabel("Place 1",{exact:true}).selectOption({label:"Oslo"});
    await click(/Save on this device/);
    await p.getByText(/Saved in this browser/).waitFor();
    await p.reload();
    await p.getByText(/Saved shortlist restored/).waitFor();
    assert.equal(await p.getByRole("slider").inputValue(),"500");
    assert.equal(await p.locator('select[aria-label="Place 1"] option:checked').textContent(),"Oslo");
  });
} finally { await browser.close(); }
