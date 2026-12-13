import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import sparse from "../data/rank-sparse.json" with { type: "json" };
import precision from "../data/rank-precision.json" with { type: "json" };
import cases from "../src/cases.json" with { type: "json" };
import fieldLesson from "../src/field-case.json" with { type: "json" };
import tableLesson from "../src/table-case.json" with { type: "json" };
import widths from "../data/optional-fields.json" with { type: "json" };

const launchOptions = process.env.CHROME_PATH
  ? { executablePath: process.env.CHROME_PATH }
  : { channel: "chrome" };
const browser = await chromium.launch({
  ...launchOptions,
  headless: true,
  args: ["--renderer-process-limit=1"],
});
try {
  const page = await browser.newPage({ offline: true });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("request", (req) => {
    if (/^https?:/.test(req.url())) errors.push(req.url());
  });
  // Loading the actual artifact as a file also exercises its content policy.
  const url = new URL("../dist/index.html", import.meta.url).href;
  await page.goto(url);
  await page.waitForSelector("#stage svg");
  const chapter = async (route) => {
    await page.evaluate((hash) => (location.hash = hash), route);
    const id = route.split("?")[0];
    await page.waitForFunction((id) => document.querySelector("#choose").value === id, id);
  };
  for (const width of [1360, 960, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const entry of cases) {
      await chapter(entry.id);
      assert.equal(await page.locator("#title").innerText(), entry.title);
      assert.equal(await page.locator("#links a").count(), 5);
      const overflow = await page.evaluate(() => {
        const stage = document.getElementById("stage");
        return Math.max(
          document.documentElement.scrollWidth - innerWidth,
          stage.scrollWidth - stage.clientWidth,
        );
      });
      assert.ok(overflow <= 1, entry.name + " at " + width);
    }
  }
  await page.setViewportSize({ width: 1200, height: 900 });

  // A link should reproduce an edited control state, even in a new document.
  async function roundTrip(expected) {
    const hash = new URL(page.url()).hash;
    assert.equal(hash, "#" + expected);
    const before = await page.locator("#stage").innerHTML();
    await page.reload();
    assert.equal(await page.locator("#stage").innerHTML(), before);
  }
  await chapter("turf");
  await page.getByRole("button", { name: "Concave" }).click();
  await page.locator("#corner").selectOption("5");
  await page.locator("#reverse").check();
  assert.match(await page.locator(".plots").innerText(), /Endpoints meet/);
  await roundTrip("turf?shape=1&corner=5&reverse=1");
  await page.locator("#copy-point").check();
  assert.match(await page.locator(".plots").innerText(), /Closed · 1° off/);
  await roundTrip("turf?shape=1&corner=5&reverse=1&copy=1");
  await page.getByRole("button", { name: "Open step" }).click();
  assert.equal(await page.locator("#corner").isVisible(), false);
  assert.equal(await page.locator("#copy-point").isVisible(), false);
  assert.deepEqual(await page.locator(".plots small").allTextContents(), [
    "Correct offsets",
    "Correct offsets",
  ]);
  await page.locator("#reverse").uncheck();
  assert.deepEqual(await page.locator(".plots small").allTextContents(), [
    "Join · 1° off",
    "Correct offsets",
  ]);
  await roundTrip("turf?shape=2&reverse=0");
  await page.getByRole("button", { name: "Split side", exact: true }).click();
  assert.equal(await page.locator("#corner").isVisible(), false);
  assert.equal(await page.locator("#copy-point").isVisible(), false);
  const zero = "0° along the side";
  const drift = [
    ["30.594° along the side", "20.396° along the side"],
    ["1.061° along the side", zero],
  ];
  for (const width of [1360, 960, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [example, labels] of drift.entries()) {
      await page.locator("#split").selectOption(String(example));
      for (const [index, label] of labels.entries()) {
        await page.locator("#reverse").setChecked(Boolean(index));
        assert.deepEqual(await page.locator(".split-plots small").allTextContents(), [
          label,
          zero,
        ]);
        assert.equal(
          await page.locator(".split-plots .before").count(),
          Number(label !== zero),
        );
        assert.match(await page.locator("#readout").innerText(), /1° distance/);
        assert.ok(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        );
      }
    }
  }
  await roundTrip("turf?shape=3&split=1&reverse=1");
  await page.locator("#reverse").uncheck();
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.getByRole("button", { name: "Rectangle" }).click();
  assert.equal(await page.locator("#copy-point").isChecked(), false);
  assert.match(await page.locator(".plots").innerText(), /Gap of 1.414°/);
  await page.locator("#copy-point").check();
  await roundTrip("turf?shape=0&corner=0&reverse=0&copy=1");
  await page.setViewportSize({ width: 320, height: 770 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.setViewportSize({ width: 1200, height: 900 });
  await chapter("ranks");
  const outputs = () => page.locator(".rank-scores output").allTextContents();
  assert.deepEqual(await outputs(), ["0.667", "0.667"]);
  await page.locator("#rank-step").selectOption({ value: "4" });
  assert.deepEqual(await outputs(), ["NaN", "NaN"]);
  await page.locator("#rank-step").selectOption({ value: "6" });
  assert.deepEqual(await outputs(), ["-0.5", "-0.5"]);
  await page.locator("#rank-min").selectOption({ value: "2" });
  assert.deepEqual(await outputs(), ["NaN", "NaN"]);
  await page.locator("#rank-step").selectOption({ value: "8" });
  assert.deepEqual(await outputs(), ["-1", "-1"]);
  assert.match(await page.locator("#readout").innerText(), /position 6/);
  await roundTrip("ranks?view=0&step=8&min=2");
  await page.getByRole("button", { name: "Linux timings" }).click();
  await page.locator("#rank-size").selectOption({ value: "0" });
  assert.equal(await page.locator("#readout b").innerText(), "Same scan");
  await page.locator("#rank-size").selectOption({ value: "5" });
  await page.locator("#rank-data").selectOption({ value: "3" });
  assert.equal(await page.locator(".rank-times progress").count(), 3);
  await roundTrip("ranks?view=1&data=3&size=5");
  await page.getByRole("button", { name: "Missing data" }).click();
  const decision = () => page.locator("#readout b").innerText();
  const cell = (n) => page.locator(".rank-gaps button").nth(n - 1);
  assert.equal(await decision(), "Sort the block");
  assert.equal(await page.locator(".rank-gaps .ranked small").innerText(), "4");
  assert.match(await page.locator("#readout").innerText(), /only the final value/);
  for (const width of [1360, 960, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(() => {
      const stage = document.getElementById("stage");
      return Math.max(
        document.documentElement.scrollWidth - innerWidth,
        stage.scrollWidth - stage.clientWidth,
      );
    });
    assert.ok(overflow <= 1, "Missing data at " + width);
  }
  await cell(1).click();
  assert.equal(await decision(), "Skip the sort");
  assert.equal(await cell(1).getAttribute("aria-pressed"), "false");
  assert.ok(await cell(1).evaluate((button) => button === document.activeElement));
  await roundTrip("ranks?view=2&mask=136&need=1");
  await cell(1).press("Space");
  assert.equal(await decision(), "Sort the block");
  await page.locator("#gap-min").selectOption({ label: "3" });
  assert.equal(await decision(), "Skip the sort");
  await cell(3).click();
  assert.equal(await decision(), "Sort the block");
  await roundTrip("ranks?view=2&mask=141&need=2");
  await page.locator("#gap-reset").click();
  await roundTrip("ranks?view=2&mask=137&need=1");
  // Iterate the eight toggles in Gray-code order, changing one value
  // per step. Compare the caption's span test to the scan shown in each cell.
  const gapStates = await page.evaluate(() => {
    const minimum = document.getElementById("gap-min");
    const gaps = () => Array.from(document.querySelectorAll(".rank-gaps button"));
    let seen = 0;
    for (const choice of minimum.options) {
      minimum.value = choice.value;
      minimum.dispatchEvent(new Event("change"));
      const start = Number(new URLSearchParams(location.hash.split("?")[1]).get("mask"));
      for (let i = 0; i < 256; i++) {
        if (i) gaps()[Math.log2(i & -i)].click();
        const mask = start ^ i ^ (i >> 1);
        const query = new URLSearchParams(location.hash.split("?")[1]);
        if (Number(query.get("mask")) !== mask || query.get("need") !== choice.value)
          throw new Error("State mismatch at " + location.hash);
        const hits = document.querySelectorAll(".rank-gaps .ranked small");
        const last = hits[hits.length - 1];
        const title = document.querySelector("#readout b").textContent;
        const note = document.querySelector("#readout span").textContent;
        if (title !== (last ? "Sort the block" : "Skip the sort"))
          throw new Error("Wrong decision at " + location.hash);
        if (last && !note.startsWith("Position " + last.textContent + " qualifies"))
          throw new Error("Wrong witness at " + location.hash);
        seen++;
      }
    }
    return seen;
  });
  assert.equal(gapStates, 1024);
  await page.getByRole("button", { name: "Float32" }).click();
  const cells = page.locator(".rank-wide output");
  assert.deepEqual(await cells.allTextContents(), ["NaN", "-5.9604645e-8", "0", "0"]);
  await roundTrip("ranks?view=3&sample=2&result=0");
  const sample = page.locator("#wide-case");
  const result = page.locator("#wide-step");
  await sample.selectOption({ label: "One gap" });
  assert.equal(await decision(), "Expected NaN");
  assert.deepEqual(await cells.allTextContents(), ["0", "NaN", "NaN", "NaN"]);
  await result.focus();
  await result.press("ArrowDown");
  assert.equal(await decision(), "Expected 1");
  await roundTrip("ranks?view=3&sample=1&result=1");
  for (const width of [1360, 960, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [i, row] of precision.rows.entries()) {
      await sample.selectOption({ value: String(i) });
      for (const j of row.start.keys()) {
        await result.selectOption({ value: String(j) });
        const expected = [row.scan[j], row.blocks[j], row.fixed[j], row.fixed[j]];
        const titles = await page
          .locator(".rank-wide td")
          .evaluateAll((items) =>
            items.map((item) => (item.title === "NaN" ? null : Number(item.title))),
          );
        assert.deepEqual(titles, expected);
        const flags = await page
          .locator(".rank-wide td")
          .evaluateAll((items) => items.map((item) => item.classList.contains("differs")));
        assert.deepEqual(
          flags,
          expected.map((v) => v !== row.fixed[j]),
        );
        const ok = await page.evaluate(() => {
          const stage = document.getElementById("stage");
          return (
            document.documentElement.scrollWidth <= innerWidth &&
            stage.scrollWidth <= stage.clientWidth + 1 &&
            Array.from(stage.querySelectorAll("td")).every(
              (td) => td.scrollWidth <= td.clientWidth + 1,
            )
          );
        });
        assert.ok(ok, `Float32 at ${width}, sample ${i}, result ${j}`);
      }
    }
  }
  await roundTrip("ranks?view=3&sample=2&result=3");
  await page.getByRole("button", { name: "Gap spacing" }).click();
  const spacing = page.locator("#rank-spacing");
  assert.equal(await spacing.inputValue(), "1");
  assert.equal(await decision(), "Seven sorts avoided");
  await roundTrip("ranks?view=4&spacing=1");
  for (const width of [1360, 960, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [i, row] of sparse.rows.entries()) {
      await spacing.selectOption({ value: String(i) });
      const details = await page.locator(".rank-period").evaluate((section) => {
        const blocks = Array.from(section.querySelectorAll("li"));
        const items = [...blocks, ...section.querySelectorAll("strong")];
        return {
          results: blocks.map((el) => Number(el.querySelector("b").textContent)),
          methods: blocks.map((el) => el.querySelector("span").textContent),
          times: Array.from(section.querySelectorAll("strong"), (el) => el.textContent),
          fits:
            document.documentElement.scrollWidth <= innerWidth + 1 &&
            section.scrollWidth <= section.clientWidth + 1 &&
            items.every((el) => el.scrollWidth <= el.clientWidth + 1),
        };
      });
      assert.ok(details.fits, `Spacing ${row.spacing} at ${width}`);
      assert.equal(details.results.length, 7);
      assert.equal(
        details.results.reduce((a, b) => a + b),
        row.outputs,
      );
      assert.deepEqual(
        details.times,
        [row.previous, row.trial, row.revised].map((x) => x.toFixed(3) + " ms"),
      );
      const routes = details.results.map((n) => (!n ? "skip" : n <= 32 ? "scan" : "sort"));
      assert.deepEqual(details.methods, routes);
      if (row.spacing === 8192) assert.equal(await decision(), "4 sorts and 3 scans");
    }
  }
  await spacing.selectOption({ label: "4,128" });
  assert.equal(await decision(), "Seven sorts avoided");
  await spacing.focus();
  await spacing.press("ArrowDown");
  assert.equal(await decision(), "Sort all seven blocks");
  await roundTrip("ranks?view=4&spacing=5");

  await page.setViewportSize({ width: 1200, height: 900 });

  await chapter("lark");
  const countOutputs = () => page.locator(".parse-counts output").allTextContents();
  assert.deepEqual(await countOutputs(), ["256", "1", "1"]);
  await page.getByRole("button", { name: "Two rules", exact: true }).click();
  assert.deepEqual(await countOutputs(), ["256", "1", "256"]);
  const visibleTree = () => page.locator(".parse-tree code").textContent();
  const originalTree = await visibleTree();
  await page.locator("#lane-0").focus();
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(() => document.activeElement.id), "lane-0");
  assert.equal(await page.locator("#lane-0").getAttribute("aria-pressed"), "true");
  assert.equal(await visibleTree(), originalTree);
  assert.equal(await page.locator(".parse-tree span").textContent(), "Path 129 of 256");
  await page.getByRole("button", { name: "Both", exact: true }).click();
  assert.deepEqual(await countOutputs(), ["512", "1", "256"]);
  await page.locator("#lane-7").click();
  await roundTrip("lark?form=2&size=7&path=129");
  await page.locator("#letters").selectOption({ label: "3" });
  assert.equal(await page.locator(".parse-tree span").textContent(), "Path 5 of 8");
  assert.deepEqual(await countOutputs(), ["16", "1", "8"]);
  await page.locator("#letters").selectOption({ label: "8" });
  await roundTrip("lark?form=2&size=7&path=128");
  await page.getByRole("button", { name: "Empty steps", exact: true }).click();
  assert.equal(await page.locator(".parse-track button").count(), 0);
  await roundTrip("lark?form=0&size=7&path=0");

  await page.getByRole("button", { name: "Tokens", exact: true }).click();
  assert.deepEqual(await countOutputs(), ["a · b", "a · a", "a · b"]);
  const declaration = page.locator("#rule-order");
  await declaration.selectOption({ label: "Right first" });
  assert.deepEqual(await countOutputs(), ["a · b", "b · b", "a · b"]);
  await roundTrip("lark?form=3&left=1&right=2&order=1");
  await page.locator("#keep-0").press("Space");
  assert.equal(await page.evaluate(() => document.activeElement.id), "keep-0");
  assert.deepEqual(await countOutputs(), ["– · b", "b · b", "– · b"]);
  await page.locator("#keep-1").click();
  assert.equal(await page.locator("#readout b").innerText(), "Same output");
  await roundTrip("lark?form=3&left=2&right=2&order=1");
  const pairs = await page.evaluate(() => {
    const menu = document.getElementById("rule-order");
    const rows = [];
    for (const option of menu.options) {
      menu.value = option.value;
      menu.dispatchEvent(new Event("change"));
      for (let i = 0; i < 16; i++) {
        if (i) document.getElementById("keep-" + Math.log2(i & -i)).click();
        const query = new URLSearchParams(location.hash.split("?")[1]);
        const outputs = [...document.querySelectorAll(".parse-counts output")];
        rows.push({
          left: Number(query.get("left")),
          right: Number(query.get("right")),
          order: Number(query.get("order")),
          actual: outputs.map((row) => row.textContent),
        });
      }
    }
    return rows;
  });
  assert.equal(new Set(pairs.map((p) => [p.left, p.right, p.order].join())).size, 32);
  for (const pair of pairs) {
    const names = ["–", "a", "b", "ab"];
    const sides = [names[pair.left], names[pair.right]];
    const shared = sides[pair.order];
    assert.deepEqual(pair.actual, [
      sides.join(" · "),
      shared + " · " + shared,
      sides.join(" · "),
    ]);
  }
  await chapter("lark?form=3&left=3&right=3&order=0");
  await page.waitForFunction(
    () =>
      document.querySelector("#rule-order").value === "0" &&
      document.querySelector(".parse-counts output").textContent === "ab · ab",
  );
  for (const width of [1360, 960, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(
      await page.evaluate(() => {
        const table = document.querySelector(".parse-counts");
        const stage = document.getElementById("stage");
        return (
          document.documentElement.scrollWidth <= innerWidth + 1 &&
          stage.scrollWidth <= stage.clientWidth + 1 &&
          Array.from(table.children).every((c) => c.scrollWidth <= c.clientWidth + 1)
        );
      }),
      "Tokens at " + width,
    );
  }
  await page.setViewportSize({ width: 1200, height: 900 });

  await page.getByRole("button", { name: "Groups", exact: true }).click();
  assert.deepEqual(await countOutputs(), ["3", "2", "2"]);
  assert.equal(await visibleTree(), "ab");
  const nextGroup = page.locator("#next-group");
  await nextGroup.press("Enter");
  assert.equal(await visibleTree(), "a | b");
  assert.equal(await page.evaluate(() => document.activeElement.id), "next-group");
  await roundTrip("lark?form=4&word=ab&path=1");
  await page.locator("#reverse-word").press("Space");
  assert.equal(await visibleTree(), "b | a");
  assert.deepEqual(await countOutputs(), ["2", "1", "1"]);
  assert.ok(await nextGroup.isDisabled());
  await roundTrip("lark?form=4&word=ba&path=0");
  await page.locator("#group-letter-0").press("Enter");
  assert.equal(await page.evaluate(() => document.activeElement.id), "group-letter-0");
  assert.equal(await visibleTree(), "c | a");
  await page.locator("#word-size").selectOption({ label: "5" });
  await roundTrip("lark?form=4&word=cacab&path=0");
  await page.locator("#word-size").selectOption({ label: "1" });
  assert.ok(await page.locator("#reverse-word").isDisabled());
  await roundTrip("lark?form=4&word=c&path=0");
  await chapter("lark?form=4&word=__proto__&path=900");
  await page.waitForFunction(
    () => document.querySelector(".parse-tree code")?.textContent === "ab",
  );
  await page.getByRole("button", { name: "Two rules", exact: true }).click();
  assert.deepEqual(await countOutputs(), ["256", "1", "256"]);

  for (const width of [1360, 960, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [word, path, text, before, ways] of [
      ["aabc", 7, "a | a | b | c", "6", "8"],
      ["aaaaa", 15, "a | a | a | a | a", "32", "16"],
      ["cba", 0, "c | b | a", "2", "1"],
    ]) {
      await chapter(`lark?form=4&word=${word}&path=${path}`);
      await page.waitForFunction(
        (text) => document.querySelector(".parse-tree code")?.textContent === text,
        text,
      );
      assert.deepEqual(await countOutputs(), [before, ways, ways]);
      assert.ok(
        await page.evaluate(() => {
          const boxes = document.querySelectorAll(
            "#stage, #controls, .group-input, .parse-tree, .parse-counts > div",
          );
          return (
            document.documentElement.scrollWidth <= innerWidth + 1 &&
            [...boxes].every((box) => box.scrollWidth <= box.clientWidth + 1)
          );
        }),
        `Groups at ${width} for ${word}`,
      );
    }
  }
  await page.setViewportSize({ width: 1200, height: 900 });

  await page.getByRole("button", { name: "Fields", exact: true }).click();
  assert.equal(await visibleTree(), "ACEGIK");
  assert.equal(await page.locator("#title").innerText(), fieldLesson.title);
  assert.deepEqual(await countOutputs(), ["4,108", "46", "4,096"]);
  assert.deepEqual(
    await page
      .locator("#links a")
      .evaluateAll((links) => links.slice(0, 4).map((link) => link.href)),
    [fieldLesson.walk, fieldLesson.source, fieldLesson.issue, fieldLesson.checks],
  );
  await page.locator("#field-0").press("Space");
  assert.equal(await page.evaluate(() => document.activeElement.id), "field-0");
  assert.equal(await visibleTree(), "CEGIK");
  assert.equal(await page.locator("#field-2 span").textContent(), "0");
  assert.equal(await page.locator("#field-0").getAttribute("aria-pressed"), "false");
  await roundTrip("lark?form=5&width=12&mask=1364");
  await page.locator("#fields-all").press("Enter");
  assert.equal(await visibleTree(), "ABCDEFGHIJKL");
  assert.equal(await page.locator("#field-11 span").textContent(), "11");
  await page.locator("#field-width").selectOption({ label: "8" });
  assert.deepEqual(await countOutputs(), ["264", "264", "256"]);
  await roundTrip("lark?form=5&width=8&mask=255");
  await page.locator("#field-width").selectOption({ label: "9" });
  assert.deepEqual(await countOutputs(), ["521", "34", "512"]);
  await page.locator("#fields-invert").press("Enter");
  assert.equal(await visibleTree(), "I");
  assert.equal(await page.evaluate(() => document.activeElement.id), "fields-invert");
  await roundTrip("lark?form=5&width=9&mask=256");
  await page.locator("#fields-none").click();
  assert.equal(await visibleTree(), "Empty input");
  assert.equal(await page.locator('.field-letters [aria-pressed="true"]').count(), 0);
  await roundTrip("lark?form=5&width=9&mask=0");
  for (const { width, before, after } of widths) {
    await page.locator("#field-width").selectOption({ label: String(width) });
    assert.equal(await page.locator(".field-letters button").count(), width);
    assert.deepEqual(
      await countOutputs(),
      [before, after, 2 ** width].map((n) => n.toLocaleString("en-US")),
    );
    await page.locator("#fields-all").click();
    assert.equal(await visibleTree(), "ABCDEFGHIJKL".slice(0, width));
  }
  assert.equal(
    await page.locator('#printable a[href$="optional-fields.md"]').getAttribute("href"),
    fieldLesson.walk,
  );
  await chapter("lark?form=5&width=0&mask=4096");
  await page.waitForFunction(
    () => document.querySelector(".parse-tree code")?.textContent === "ACEGIK",
  );
  assert.equal(await page.locator(".field-letters button").count(), 12);
  await page.getByRole("button", { name: "Two rules", exact: true }).click();
  const repeated = cases.find((item) => item.id === "lark");
  assert.equal(await page.locator("#title").innerText(), repeated.title);
  assert.equal(await page.locator("#links a").first().getAttribute("href"), repeated.walk);
  assert.ok(await page.locator("#field-width").isHidden());

  for (const width of [1360, 960, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [n, mask, text] of [
      [1, 0, "Empty input"],
      [8, 129, "AH"],
      [9, 256, "I"],
      [12, 4095, "ABCDEFGHIJKL"],
    ]) {
      await chapter(`lark?form=5&width=${n}&mask=${mask}`);
      await page.waitForFunction(
        (word) => document.querySelector(".parse-tree code")?.textContent === word,
        text,
      );
      assert.equal(await page.locator(".field-letters button").count(), n);
      assert.ok(
        await page.evaluate(() => {
          const boxes = document.querySelectorAll(
            "#stage, #controls, #grammar, .field-letters, .field-actions, .parse-tree, .parse-counts > div",
          );
          return (
            document.documentElement.scrollWidth <= innerWidth + 1 &&
            [...boxes].every((box) => box.scrollWidth <= box.clientWidth + 1)
          );
        }),
        `Fields at ${width} for ${n} letters`,
      );
    }
  }
  await page.setViewportSize({ width: 1200, height: 900 });

  await page.getByRole("button", { name: "Tables", exact: true }).click();
  assert.equal(await page.locator("#title").innerText(), tableLesson.title);
  assert.equal(await page.locator("#links a").first().getAttribute("href"), tableLesson.walk);
  const costs = () => page.locator("#table-rows td").allTextContents();
  const last = [
    "63",
    "63",
    "2,269",
    "4,286",
    "6",
    "6",
    "574",
    "6,110",
    "8",
    "8",
    "675",
    "5,977",
  ];
  assert.deepEqual(await costs(), last);
  assert.equal(await page.locator("#table-rows circle").count(), 3);
  await roundTrip("lark?form=6&field=64&cap=8");
  await page.getByRole("slider", { name: "Only field present" }).press("Home");
  assert.equal(await page.evaluate(() => document.activeElement.id), "table-field");
  assert.deepEqual(await costs(), last.with(0, "1").with(8, "1"));
  await roundTrip("lark?form=6&field=1&cap=8");
  await page.getByRole("slider", { name: "Step limit" }).press("Home");
  assert.deepEqual((await costs()).slice(-4), last.slice(4, 8));
  await roundTrip("lark?form=6&field=1&cap=6");
  await page.locator("#table-cap").press("End");
  assert.equal(await page.evaluate(() => document.activeElement.id), "table-cap");
  assert.deepEqual((await costs()).slice(-4), last.with(0, "1").slice(0, 4));
  await roundTrip("lark?form=6&field=1&cap=63");
  await chapter("lark?form=6&field=0&cap=5");
  await page.waitForFunction(() => document.getElementById("cap-number")?.textContent === "8");
  assert.deepEqual(await costs(), last);
  for (const width of [1360, 960, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [field, cap] of [
      [64, 6],
      [1, 8],
      [32, 27],
      [64, 63],
    ]) {
      await chapter(`lark?form=6&field=${field}&cap=${cap}`);
      await page.waitForFunction(
        ([f, h]) =>
          document.querySelector("#table-cap")?.value === String(h) &&
          document.querySelector("#table-field")?.value === String(f),
        [field, cap],
      );
      assert.ok(
        await page.evaluate(() => {
          const boxes = document.querySelectorAll(
            "#stage, #controls, #grammar, .table-demo, .table-controls, .table-demo th, .table-demo td",
          );
          return (
            document.documentElement.scrollWidth <= innerWidth + 1 &&
            [...boxes].every((box) => box.scrollWidth <= box.clientWidth + 1)
          );
        }),
        `Tables at ${width} with field ${field} and cap ${cap}`,
      );
    }
  }
  await page.setViewportSize({ width: 1200, height: 900 });

  await chapter("sql");
  assert.deepEqual(await page.locator(".flow .part").allTextContents(), [
    "ALTER DATABASE db",
    "SET default_transaction_read_only = ON",
    "ALTER DATABASE db SET default_transaction_read_only = ON",
    "ALTER DATABASE db SET default_transaction_read_only = ON",
  ]);
  await page.locator("#command").selectOption("1");
  assert.deepEqual(await page.locator(".flow .part").allTextContents(), [
    "ALTER DATABASE db SET search_path TO team",
    "ALTER DATABASE db SET search_path TO team, public",
    "ALTER DATABASE db SET search_path TO team, public",
  ]);
  assert.deepEqual(await page.locator(".flow .flag").allTextContents(), [
    "Parse error",
    "1 statement",
    "1 statement",
  ]);
  await page.locator("#command").selectOption("6");
  assert.deepEqual(await page.locator(".flag").allTextContents(), [
    "2 statements",
    "2 statements",
    "2 statements",
  ]);
  await roundTrip("sql?case=6");
  await page.locator("#command").selectOption("7");
  const parsed = await page
    .locator(".sql-results .flowrow")
    .nth(1)
    .locator(".part")
    .allTextContents();
  assert.deepEqual(parsed, [
    "ALTER DATABASE db SET search_path TO 'x; SET a TO b', public",
    "SET search_path TO team",
  ]);
  await roundTrip("sql?case=7");
  await chapter("leaflet");
  assert.deepEqual(await page.locator(".plots small").allTextContents(), [
    "10, 15, 25, 35",
    "15, 10, 35, 25",
  ]);
  assert.equal(await page.locator(".plots .before").count(), 1);
  await page.getByRole("button", { name: "WMS 1.1.1" }).click();
  assert.deepEqual(await page.locator(".plots small").allTextContents(), [
    "10, 15, 25, 35",
    "10, 15, 25, 35",
  ]);
  assert.equal(await page.locator(".plots .before").count(), 0);
  await roundTrip("leaflet?protocol=0&crs=0");
  const east = "10, 15, 25, 35";
  const north = "15, 10, 35, 25";
  for (const [i, code] of ["TEST:NE", "TEST:EN", "EPSG:4326"].entries()) {
    await page.selectOption("#crs", String(i));
    for (const v of [1, 0, 1]) {
      await page.getByRole("button", { name: v ? "WMS 1.3.0" : "WMS 1.1.1" }).click();
      assert.deepEqual(await page.locator(".plots small").allTextContents(), [
        v && i === 2 ? north : east,
        v && i !== 1 ? north : east,
      ]);
      assert.equal(await page.locator("#readout b").innerText(), (v ? "CRS=" : "SRS=") + code);
      assert.equal(await page.locator(".plots .before").count(), Number(v && i === 0));
    }
  }
  await roundTrip("leaflet?protocol=1&crs=2");
  await chapter("beets");
  const colors = () => page.locator(".music-output b").allTextContents();
  assert.deepEqual(await colors(), ["Blue", "Red", "Blue"]);
  await page.getByRole("button", { name: "Reset" }).click();
  await page.getByRole("button", { name: "Detach" }).click();
  await page.getByRole("button", { name: "Reload" }).click();
  assert.deepEqual(await colors(), ["No field", "Red", "No field"]);
  await roundTrip("beets?steps=dl");
  await page.getByRole("button", { name: "Remove A" }).click();
  assert.deepEqual(await colors(), ["No field", "NotFoundError", "No field"]);
  await page.getByRole("button", { name: "Undo" }).click();
  assert.deepEqual(await colors(), ["No field", "Red", "No field"]);

  await chapter("ajv");
  await page.getByRole("button", { name: "Clear" }).click();
  await page.locator('[data-bit="0"]').check();
  await page.locator('[data-bit="3"]').check();
  assert.deepEqual(await page.locator("#outcomes .flag").allTextContents(), [
    "Rejected",
    "Rejected",
    "Rejected",
    "Accepted",
  ]);
  await roundTrip("ajv?mask=9");
  await chapter("math");
  await page.getByRole("button", { name: "Numeric control" }).click();
  await roundTrip("math?method=1");
  await page.getByRole("button", { name: "Illustrative ties" }).click();
  assert.equal(await page.locator("#readout b").innerText(), "Inconsistent ties");
  await roundTrip("math?method=2");

  // As an independent model, assign each value one of three integer ranks.
  // Every consistent order on three values has such a representation.
  const valid = new Set();
  for (let a = 0; a < 3; a++)
    for (let b = 0; b < 3; b++)
      for (let c = 0; c < 3; c++) valid.add([a - b, b - c, c - a].map(Math.sign).join());
  assert.equal(valid.size, 13);
  let accepted = 0;
  for (let code = 0; code < 27; code++) {
    const signs = [1, 3, 9].map((place) => (Math.floor(code / place) % 3) - 1);
    for (const [i, value] of signs.entries()) {
      const control = page.locator("#sign-" + i);
      if ((await control.inputValue()) !== String(value))
        await control.selectOption(String(value));
    }
    assert.equal(new URL(page.url()).hash, "#math?code=" + code);
    const verdict = await page.locator("#readout b").innerText();
    const consistent = valid.has(signs.join());
    if (verdict === "Consistent on these inputs") accepted++;
    assert.equal(
      verdict,
      consistent
        ? "Consistent on these inputs"
        : signs.includes(0)
          ? "Inconsistent ties"
          : "Strict cycle",
      "Edited signs " + signs,
    );
    const graph = page.locator("#arrows");
    assert.equal(
      await graph.locator("line[stroke-dasharray]").count(),
      signs.filter((v) => v === 0).length,
    );
    if ([0, 13, 19, 26].includes(code)) await roundTrip("math?code=" + code);
  }
  assert.equal(accepted, 13);
  const inputs = page.locator("#compare-data");
  await inputs.focus();
  await inputs.press("ArrowDown");
  assert.equal(await inputs.inputValue(), "1");
  assert.equal(await decision(), "Strict cycle");
  assert.ok(await inputs.evaluate((control) => document.activeElement === control));
  await roundTrip("math?mixed=1&method=0");
  const signsHere = () =>
    page
      .locator(".cycle select")
      .evaluateAll((controls) => controls.map((control) => Number(control.value)));
  for (const width of [1360, 960, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const label of ["Natural sort", "Lexical control", "Group numbers"]) {
      await page.getByRole("button", { name: label, exact: true }).click();
      const grouped = label === "Group numbers";
      assert.deepEqual(await signsHere(), grouped ? [1, -1, -1] : [-1, -1, -1]);
      assert.equal(await decision(), grouped ? "Consistent on these inputs" : "Strict cycle");
      assert.deepEqual(await page.locator("#arrows text").allTextContents(), [
        "3n",
        "false",
        "1",
      ]);
      assert.equal(await page.locator(".cycle [data-changed]").count(), grouped ? 1 : 0);
      if (grouped) {
        assert.equal(await page.locator("#readout span").innerText(), "false < 1 < 3n");
        assert.equal(
          await page.locator(".cycle [data-changed] .code").innerText(),
          "3n, false",
        );
      }
      const fits = await page.evaluate(() => {
        const stage = document.getElementById("stage");
        return (
          document.documentElement.scrollWidth <= innerWidth + 1 &&
          stage.scrollWidth <= stage.clientWidth + 1 &&
          Array.from(stage.querySelectorAll("td")).every(
            (cell) => cell.scrollWidth <= cell.clientWidth + 1,
          )
        );
      });
      assert.ok(fits, label + " at " + width);
    }
  }
  await roundTrip("math?mixed=1&method=2");
  await page.locator("#sign-0").selectOption("-1");
  assert.equal(await decision(), "Strict cycle");
  assert.equal(await page.locator(".cycle [data-changed]").count(), 0);
  await roundTrip("math?mixed=1&code=0");
  // The same 27 edited tables should work on the mixed inputs. Assign
  // every digit in the page, then check the URL and verdict independently.
  const tables = await page.evaluate(() => {
    const controls = Array.from(document.querySelectorAll(".cycle select"));
    return Array.from({ length: 27 }, (_, i) => {
      for (const [k, input] of controls.entries()) {
        input.value = String((Math.floor(i / 3 ** k) % 3) - 1);
        input.dispatchEvent(new Event("change"));
      }
      return [location.hash, document.querySelector("#readout b").textContent];
    });
  });
  for (const [i, [fragment, verdict]] of tables.entries()) {
    const signs = [1, 3, 9].map((k) => (Math.floor(i / k) % 3) - 1);
    assert.equal(fragment, "#math?mixed=1&code=" + i);
    assert.equal(
      verdict,
      valid.has(signs.join())
        ? "Consistent on these inputs"
        : signs.includes(0)
          ? "Inconsistent ties"
          : "Strict cycle",
    );
  }
  await roundTrip("math?mixed=1&code=26");
  await inputs.selectOption({ label: "Strings" });
  assert.equal(await page.locator("#compare-note").isVisible(), false);
  await roundTrip("math?method=0");
  await page.setViewportSize({ width: 1200, height: 900 });
  await chapter("mido");
  await page.getByRole("button", { name: "Original", exact: true }).click();
  await page.locator("#event").selectOption("4");
  assert.equal(await page.locator(".race .warn").count(), 2);
  await roundTrip("mido?marker=0&event=4");
  await page.getByRole("button", { name: "Callback", exact: true }).click();
  const midiRows = page.locator(".race .parts");
  for (const version of [0, 1, 2]) {
    await page.locator("#revision").selectOption(String(version));
    for (let stop = 0; stop < 4; stop++) {
      await page.locator("#stop").selectOption(String(stop));
      const notes = ["Note 1", "Note 2", "Note 3", "Note 4"];
      const heard = version === 2 ? notes.slice(0, stop + 1) : notes.slice();
      if (version === 1) heard.push("Close marker");
      const pending = version === 2 ? notes.slice(stop + 1) : [];
      assert.deepEqual(await midiRows.nth(0).locator(".part").allTextContents(), heard);
      assert.deepEqual(
        await midiRows.nth(1).locator(".part").allTextContents(),
        pending.length ? pending : ["No notes"],
      );
      assert.equal(await midiRows.nth(2).locator(".warn").count(), version === 2 ? 0 : 1);
    }
  }
  await page.locator("#stop").selectOption("1");
  await roundTrip("mido?mode=1&revision=2&stop=1");
  await page.locator("#revision").selectOption("1");
  for (const width of [1360, 960, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(() => {
      const stage = document.querySelector("#stage");
      return Math.max(
        document.documentElement.scrollWidth - innerWidth,
        stage.scrollWidth - stage.clientWidth,
      );
    });
    assert.ok(overflow <= 1, "MIDI callback at " + width);
  }
  await page.getByRole("button", { name: "Final note", exact: true }).click();
  for (const width of [1360, 960, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (let pause = 0; pause < 2; pause++) {
      await page.locator("#pause").selectOption(String(pause));
      for (let driver = 0; driver < 3; driver++) {
        await page.locator("#driver").selectOption(String(driver));
        const before = driver < 2 ? "60, 61, 94" : "60, 61";
        const after = driver < 2 || pause ? "60, 61, 94" : "60, 61";
        assert.deepEqual(await page.locator(".handoff td").allTextContents(), [
          before,
          after,
          "None",
          "None",
          driver === 2 ? "94" : "None",
          "None",
          "None",
          "None",
          "None",
          "None",
        ]);
        const overflow = await page.evaluate(() => {
          const stage = document.querySelector("#stage");
          return Math.max(
            document.documentElement.scrollWidth - innerWidth,
            stage.scrollWidth - stage.clientWidth,
          );
        });
        assert.ok(overflow <= 1, "MIDI final note at " + width);
      }
    }
  }
  await roundTrip("mido?mode=2&pause=1&driver=2");
  await page.getByRole("button", { name: "Readers", exact: true }).click();
  await page.locator("#event").selectOption("4");
  assert.equal(await page.locator(".race .pass").count(), 3);
  await page.setViewportSize({ width: 1200, height: 900 });
  await chapter("poly");
  await page.locator("#polygon").selectOption("3");
  await page.locator("#precision").selectOption("1");
  assert.deepEqual(await page.locator(".measure .num").allTextContents(), ["26,720", "26,720"]);
  await roundTrip("poly?polygon=3&precision=1");

  await chapter("flight");
  assert.equal(await page.locator("#readout b").innerText(), "40 px left of center");
  // Compare both drawings with the visible interval rather than their captions.
  const flightStates = await page.evaluate(() => {
    const results = [];
    const sidebar = document.querySelector("#sidebar");
    const time = document.querySelector("#time");
    for (const side of sidebar.options) {
      sidebar.value = side.value;
      sidebar.dispatchEvent(new Event("change"));
      for (const tick of time.options) {
        time.value = tick.value;
        time.dispatchEvent(new Event("change"));
        const marks = Array.from(document.querySelectorAll(".flight svg"), (svg) =>
          Array.from(svg.querySelectorAll("circle"), (c) => Number(c.getAttribute("cx"))),
        );
        const query = new URLSearchParams(location.hash.split("?")[1]);
        results.push({
          width: Number(query.get("width")),
          ms: Number(query.get("ms")),
          progress: document.querySelector(".halt progress").value,
          marks,
        });
      }
    }
    return results;
  });
  assert.equal(new Set(flightStates.map((s) => [s.ms, s.width].join())).size, 70);
  for (const { width, ms, progress, marks } of flightStates) {
    const center = 256 + width / 2;
    assert.equal(progress, ms);
    assert.deepEqual(marks, [
      [center, 256],
      [center, center],
    ]);
  }
  await page.locator("#sidebar").selectOption("1");
  await page.locator("#time").selectOption("2");
  assert.equal(await page.locator("#readout b").innerText(), "40 px right of center");
  await roundTrip("flight?width=-80&ms=20");
  await chapter("flight?width=Infinity&ms=20.1");
  assert.equal(await page.locator(".halt progress").getAttribute("value"), "50");
  assert.equal(await page.locator("#readout b").innerText(), "40 px left of center");

  await chapter("beets?steps=impossible");
  assert.deepEqual(await colors(), ["Blue", "Red", "Blue"]);
  await chapter("ajv?mask=64");
  assert.equal(await page.locator("#outcomes .warn").count(), 1);
  await page.locator("#next").click();
  await page.waitForFunction(() => location.hash === "#math");
  assert.deepEqual(errors, []);
  console.log(
    "Eleven chapters, 70 flights, 27 sign tables on two input sets, 1,024 gap patterns, 32 token settings, 12 callback traces, 6 paired final notes, 4 split outlines, 12 float32 comparisons, 12 gap spacings, 3 mixed comparisons, 12 field widths, three grouping policies and 310 responsive views verified offline.",
  );
} finally {
  await browser.close();
}
