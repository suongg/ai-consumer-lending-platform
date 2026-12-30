const { chromium } = require("playwright"),
  fs = require("fs"),
  assert = require("assert");
(async () => {
  const b = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ||
      (process.platform === "win32"
        ? "C:/Program Files/Google/Chrome/Application/chrome.exe"
        : undefined),
  });
  try {
    const p = await b.newPage({ reducedMotion: "reduce" });
    p.setDefaultTimeout(12000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const base =
      process.env.DEMO_URL ||
      require("url").pathToFileURL(__dirname + "/public/demo/index.html").href;
    fs.mkdirSync("demo-output", { recursive: true });
    const go = async (n) => {
      await p.goto(
        base + "#" + ({ 8: "queue", 16: "overview", 17: "report" }[n] || n),
      );
      await p.waitForFunction((n) => page === n, n);
      await p.evaluate(() => document.fonts.ready);
    };
    for (const width of [1440, 768, 360]) {
      await p.setViewportSize({ width, height: 1024 });
      for (let n = 1; n <= 22; n++) {
        await go(n);
        const r = await p.evaluate(() => [
          document.body.scrollWidth,
          document.body.scrollHeight,
          (space.hidden ? dashboard : space).innerText.slice(0, 50),
        ]);
        assert(r[0] <= width && r[2], JSON.stringify([width, n, r]));
        if (width === 1440)
          await p.screenshot({
            path: "demo-output/S" + n + ".png",
            fullPage: true,
          });
      }
    }
    await p.setViewportSize({ width: 1440, height: 1024 });
    const click = async (s) => p.locator(s).first().click();
    const at = (n) => p.waitForFunction((n) => page === n, n);
    await go(1);
    await click("#login .primary");
    await at(16);
    await click('nav a[href="#3"]');
    await at(3);
    await p.fill("[name=find]", "khang");
    assert.equal(await p.locator("#listing tbody tr:visible").count(), 1);
    await click("#listing td button");
    await at(4);
    await click('#space a[href="#7"]');
    await at(7);
    await click('[data-do="level:4"]');
    await click("dialog .primary");
    await at(9);
    await click("#proposal .primary");
    await at(8);
    await click(".cta");
    await at(10);
    await click("#decision .primary");
    await click("dialog .primary");
    await at(11);
    await click('[data-do="response:0"]');
    await at(12);
    console.log("Complete", await p.innerText("#space h1"));
    await go(6);
    await p.fill("input[name=base]", "200000000");
    await click("#loan .primary");
    console.log(await p.innerText("#validation"));
    await click("[data-do=resetLoan]");
    await click("#loan .primary");
    await at(7);
    await go(20);
    await click("#listing td button");
    await click("dialog .primary");
    console.log(await p.innerText("#result"));
    await go(17);
    await click(".bars button");
    await p.keyboard.press("Escape");
    await go(19);
    await click('[data-do="cohort:0"]');
    console.log(await p.innerText("#cohort"));
    await go(22);
    await click("[data-do=incident]");
    console.log(await p.innerText("dialog h2"));
    await p.keyboard.press("Escape");
    await go(1);
    await p.selectOption("#login select", { label: "Quản trị viên" });
    await click("#login .primary");
    await at(20);
    await go(10);
    await click('input[value="3"]');
    await click("#decision .primary");
    await click("dialog .primary");
    await at(12);
    assert((await p.innerText("#space")).includes("Không cấp"));
    await go(11);
    assert((await p.innerText("#space")).includes("Chưa có phương án"));
    await go(5);
    await p.fill("[name=find]", "zzz");
    assert.equal(await p.locator("#listing tbody tr:visible").count(), 0);
    await click("[data-do=clear]");
    await click("[data-do=sortList]");
    assert.equal(await p.locator("#listing tbody tr:visible").count(), 8);
    await p.setViewportSize({ width: 360, height: 800 });
    await click("nav button");
    assert.equal(await p.locator(".directory a").count(), 22);
    await click('.directory a[href="#14"]');
    await at(14);
    await click('[data-do="record:3"]');
    assert((await p.innerText("dialog")).includes("2 triệu"));
    await p.keyboard.press("Escape");
    assert.deepEqual(errors, []);
    console.log("PASS: 22 x 3 + flows");
  } finally {
    await b.close();
  }
})();
