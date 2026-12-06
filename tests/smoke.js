/* Browser smoke test: opens the real app in Chromium and walks through the main
   flow (add an addiction, log a slip, check the stats, export a backup), failing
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

    await page.click("#pAdd");
    await page.locator("#xover .chip", { hasText: "Smoking" }).click();
    await page.locator("#xover").getByRole("button", { name: "Add", exact: true }).click();
    await page.waitForFunction(() => {
      const d = JSON.parse(localStorage.getItem("reset-tracker-v1") || "{}");
      return d.items && d.items.length === 1;
    });
    check(true, "an addiction can be added and is saved");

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

    await page.click("button[data-tab='stats']:visible");
    await page.waitForSelector("#view-allstats:not([hidden])");
    check(await page.locator("#asEmpty").isHidden(), "the stats tab opens and shows the addiction");

    await page.click("button[data-tab='settings']:visible");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#export")]);
    const backup = JSON.parse(fs.readFileSync(await dl.path(), "utf8"));
    check(
      Array.isArray(backup.items) && backup.items.length === 1 && !backup.lock,
      "export makes a backup without the PIN"
    );

    await page.reload();
    await page.waitForSelector("html.ready");
    check(
      await page.evaluate(() => JSON.parse(localStorage.getItem("reset-tracker-v1")).items.length === 1),
      "data survives a reload"
    );

    const blocked = await page.evaluate(() =>
      fetch("index.html").then(
        () => false,
        () => true
      )
    );
    check(blocked, "the Content Security Policy blocks network requests");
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
