/* Browser smoke test: opens the real app in Chromium and walks through the main
   flow (add an addiction, log a slip, check the stats, export and import plain and
   passphrase-protected backups), failing
   on any page error or Content Security Policy violation.
   Run with `npm run test:e2e` after `npx playwright install chromium`. */
"use strict";
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2"
};

function serve() {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split("?")[0].split("#")[0]);
    if (p.endsWith("/")) p += "index.html";
    const f = path.join(ROOT, path.normalize(p));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
      res.writeHead(404);
      return res.end();
    }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise((r) => srv.listen(0, "127.0.0.1", () => r(srv)));
}

function check(ok, msg) {
  if (!ok) throw new Error(msg);
  console.log("ok - " + msg);
}

(async () => {
  const srv = await serve();
  const url = "http://127.0.0.1:" + srv.address().port + "/";
  const opts = process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {};
  const browser = await chromium.launch(opts);
  const errors = [];
  let code = 0;
  try {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      acceptDownloads: true,
      serviceWorkers: "block"
    });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push("page error: " + e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push("console: " + m.text());
    });
    await page.goto(url);
    await page.waitForSelector("html.ready");
    check(true, "the app starts");
    const x = page.locator("#xover");

    await page.click("#pAdd");
    await page.locator("#xover .chip", { hasText: "Smoking" }).click();
    await page.locator("#xover").getByRole("button", { name: "Add", exact: true }).click();
    await page.waitForFunction(() => {
      const d = JSON.parse(localStorage.getItem("reset-tracker-v1") || "{}");
      return d.items && d.items.length === 1;
    });
    check(true, "an addiction can be added and is saved");
    if (process.env.SHOTS) {
      await page.locator("#btnUrge").scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(process.env.SHOTS, "urges.png") });
    }

    await page.click("#dBack").catch(() => {});
    await page.click("nav button[data-tab='today']:visible, button[data-tab='today']:visible");
    await page.locator("button[aria-label^='I slipped']:visible").first().click();
    /* the slip survey may open: close it */
    await page.keyboard.press("Escape");
    const slipped = await page.evaluate(() => {
      const d = JSON.parse(localStorage.getItem("reset-tracker-v1"));
      return Object.values(d.items[0].log).includes("slip") && Object.keys(d.items[0].slipAt).length === 1;
    });
    check(slipped, "a slip can be logged, with a time");

    /* the recovery timeline shows for smoking, on the addiction's page */
    await page.click("button[data-tab='progress']:visible");
    await page.locator("#progList .acard").first().click();
    await page.waitForSelector("#recSec:not([hidden])");
    check((await page.locator("#recList li").count()) === 9, "the smoking recovery timeline is shown");
    if (process.env.SHOTS) {
      await page.locator("#recSec").scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(process.env.SHOTS, "recovery.png") });
    }

    /* switch it to cut down, count past the limit */
    await page.click("#dEdit");
    await x.getByRole("button", { name: "Cut down", exact: true }).click();
    await x.locator(".cutform input").first().fill("2");
    await x.getByRole("button", { name: "Save", exact: true }).click();
    await page.waitForSelector("#cutBox:not([hidden])");
    check(await page.locator("#recSec").isHidden(), "cut-down mode hides the recovery timeline");
    for (let i = 0; i < 3; i++) {
      await page.click("#cutPlus");
      /* a clean day can bring up a milestone ("Day one"): close it */
      await page.waitForTimeout(400);
      const thanks = page.getByRole("button", { name: "Thanks" });
      if (await thanks.isVisible()) await thanks.click();
    }
    const cut = await page.evaluate(() => {
      const it = JSON.parse(localStorage.getItem("reset-tracker-v1")).items[0];
      const k = Object.keys(it.counts).sort().pop();
      return { n: it.counts[k], log: it.log[k], limit: it.cut.limit };
    });
    check(cut.n === 3 && cut.limit === 2 && cut.log === "slip", "counting past the daily limit logs a slip");
    if (process.env.SHOTS) {
      await page.locator("#cutBox").scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(process.env.SHOTS, "cut.png") });
    }

    /* challenges: join one from the Progress tab */
    await page.click("#dBack");
    await page.waitForSelector("#chSec:not([hidden])");
    await page.locator("#chAvail .chmore").click();
    await page
      .locator("#chAvail .chcard", { hasText: "Ride out 10 urges" })
      .getByRole("button", { name: "Join" })
      .click();
    await page.waitForSelector("#chActive .chcard");
    check(
      await page.evaluate(() => JSON.parse(localStorage.getItem("reset-tracker-v1")).ch.joined[0].id === "urges10"),
      "a challenge can be joined and is saved"
    );
    if (process.env.SHOTS) {
      await page.locator("#chSec").scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(process.env.SHOTS, "challenges.png") });
    }

    await page.click("button[data-tab='stats']:visible");
    await page.waitForSelector("#view-allstats:not([hidden])");
    check(await page.locator("#asEmpty").isHidden(), "the stats tab opens and shows the addiction");

    await page.click("button[data-tab='settings']:visible");
    await page.click("#export");
    let [dl] = await Promise.all([
      page.waitForEvent("download"),
      x.getByRole("button", { name: "Export", exact: true }).click()
    ]);
    const backup = JSON.parse(fs.readFileSync(await dl.path(), "utf8"));
    check(
      Array.isArray(backup.items) && backup.items.length === 1 && !backup.lock,
      "export without a passphrase makes a plain backup without the PIN"
    );

    /* a protected backup: encrypted, and only opens with the right passphrase */
    await page.click("#export");
    await x.locator("input[type=password]").nth(0).fill("short");
    await x.getByRole("button", { name: "Export", exact: true }).click();
    check((await x.locator(".pass-msg").textContent()).includes("8 characters"), "a short passphrase is refused");
    await x.locator("input[type=password]").nth(0).fill("correct horse");
    await x.locator("input[type=password]").nth(1).fill("correct horse");
    [dl] = await Promise.all([
      page.waitForEvent("download"),
      x.getByRole("button", { name: "Export", exact: true }).click()
    ]);
    const sealedPath = await dl.path();
    const sealedText = fs.readFileSync(sealedPath, "utf8");
    check(
      JSON.parse(sealedText).unplugged === "protected" && !sealedText.includes("Smoking"),
      "a protected backup has nothing readable in it"
    );
    await page.evaluate(() => {
      const d = JSON.parse(localStorage.getItem("reset-tracker-v1"));
      d.items[0].name = "Changed";
      localStorage.setItem("reset-tracker-v1", JSON.stringify(d));
    });
    await page.reload();
    await page.waitForSelector("html.ready");
    await page.click("button[data-tab='settings']:visible");
    await page.setInputFiles("#file", {
      name: "b.json",
      mimeType: "application/json",
      buffer: Buffer.from(sealedText)
    });
    await x.locator("input[type=password]").fill("wrong horse");
    await x.getByRole("button", { name: "Open", exact: true }).click();
    await page.waitForFunction(() => /isn.t right/.test(document.querySelector("#xover .pass-msg").textContent));
    check(true, "a wrong passphrase is refused");
    await x.locator("input[type=password]").fill("correct horse");
    await x.getByRole("button", { name: "Open", exact: true }).click();
    await page.click("#askYes");
    await page.waitForFunction(
      () => JSON.parse(localStorage.getItem("reset-tracker-v1")).items[0].name.indexOf("Smoking") === 0
    );
    check(true, "the right passphrase restores the protected backup");

    /* a protected "move to a new phone" link asks for the passphrase, then offers the import */
    const frag = await page.evaluate(() =>
      UP.pack.pack(UP.pack.transferObj(UP.app.data)).then((p) => UP.pack.sealLink(p, "link pass phrase"))
    );
    await page.goto(url + "#e=" + frag);
    await page.waitForSelector("html.ready");
    if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, "pass-dialog.png") });
    await x.locator("input[type=password]").fill("link pass phrase");
    await x.getByRole("button", { name: "Open", exact: true }).click();
    await x.getByRole("button", { name: "Import and replace" }).waitFor();
    check(true, "a protected transfer link opens with its passphrase");
    await x.getByRole("button", { name: "Cancel" }).click();

    await page.reload();
    await page.waitForSelector("html.ready");
    check(
      await page.evaluate(() => JSON.parse(localStorage.getItem("reset-tracker-v1")).items.length === 1),
      "data survives a reload"
    );

    const blocked = await page.evaluate(() =>
      fetch("https://example.com/").then(
        () => false,
        () => true
      )
    );
    check(blocked, "the Content Security Policy blocks requests to other sites");
    for (let i = errors.length - 1; i >= 0; i--)
      if (/Refused to connect|connect-src/.test(errors[i])) errors.splice(i, 1);

    check(
      errors.length === 0,
      "no page errors or CSP violations" + (errors.length ? ":\n  " + errors.join("\n  ") : "")
    );
  } catch (e) {
    console.error("not ok - " + e.message.split("\n")[0]);
    try {
      const pg = browser.contexts()[0].pages()[0];
      const shot = path.join(require("node:os").tmpdir(), "unplugged-smoke.png");
      await pg.screenshot({ path: shot });
      console.error("screenshot: " + shot);
      console.error(
        "visible buttons:\n  " +
          (await pg.evaluate(() =>
            [...document.querySelectorAll("button")]
              .filter((b) => b.offsetParent)
              .map((b) => b.textContent.trim().slice(0, 40) + " [" + (b.getAttribute("aria-label") || "") + "]")
              .join("\n  ")
          ))
      );
    } catch (x) {}
    if (errors.length) console.error(errors.join("\n"));
    code = 1;
  } finally {
    await browser.close();
    srv.close();
  }
  process.exit(code);
})();
