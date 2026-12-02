#!/usr/bin/env node
/** Isolated browser QA for /for-you.  Never calls an external origin. */
import { pathToFileURL } from "node:url";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const baseURL = process.env.FOCUS_QA_BASE_URL ?? "http://127.0.0.1:3126";
const target = new URL(baseURL);
if (!["127.0.0.1", "localhost", "[::1]"].includes(target.hostname) || target.username || target.password || !["http:", "https:"].includes(target.protocol)) {
  throw new Error("Focus QA must target an unauthenticated loopback server");
}
const modulePath = process.env.PLAYWRIGHT_MODULE ?? "/Users/jarvi/印占/node_modules/playwright/index.js";
const artifactDir = new URL("../qa/focus/", import.meta.url);
const receipt = { startedAt: new Date().toISOString(), baseURL, modulePath, checks: [], errors: [], screenshots: [] };
const check = (name, ok, detail = "") => {
  receipt.checks.push({ name, ok, detail });
  if (!ok) receipt.errors.push(`${name}${detail ? `: ${detail}` : ""}`);
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const fixture = { date: "2026-11-03", generatedAt: "2026-11-03T00:00:00.000Z" };
const category = (items, reason = "preview") => ({ ...fixture, mode: "category", reason, candidateCount: 7, items });
const item = (marketId, matchedTopics) => ({ marketId, matchedTopics });

await mkdir(artifactDir, { recursive: true });
let browser;
try {
  const resolvedModule = modulePath.endsWith(".js") ? modulePath : `${modulePath.replace(/\/$/, "")}/index.js`;
  const imported = await import(pathToFileURL(resolvedModule).href);
  const chromium = imported.chromium ?? imported.default?.chromium;
  if (!chromium) throw new Error("Playwright chromium export is unavailable");
  const readerSource = await readFile(new URL("../components/FocusReader.tsx", import.meta.url), "utf8");
  check("leading outcome is paired with leadingChange", /formatMove\(market\.leadingChange\)\.text/.test(readerSource) && !/formatMove\(market\.move24h\)\.text/.test(readerSource));
  browser = await chromium.launch({ headless: true });
  async function pageFor({ width = 1440, dark = false, storageBroken = false } = {}) {
    const context = await browser.newContext({ viewport: { width, height: 1000 }, colorScheme: dark ? "dark" : "light" });
    if (storageBroken) await context.addInitScript(() => {
      for (const method of ["getItem", "setItem", "removeItem"]) Object.defineProperty(Storage.prototype, method, { configurable: true, value() { throw new Error("blocked storage"); } });
    });
    const page = await context.newPage();
    const consoleErrors = [];
    const pageErrors = [];
    const blockedRequests = [];
    // The route deliberately aborts non-local font/analytics requests. Do not
    // turn that expected isolation evidence into a product console failure.
    page.on("console", (message) => { if (message.type() === "error" && !message.text().includes("net::ERR_FAILED")) consoleErrors.push(message.text()); });
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== baseURL) {
        blockedRequests.push(url.href);
        return route.fulfill({ status: 204, body: "" });
      }
      return route.continue();
    });
    return { context, page, consoleErrors, pageErrors, blockedRequests };
  }
  async function open(session) {
    const response = await session.page.goto(`${baseURL}/for-you`, { waitUntil: "networkidle" });
    check("preview page responds", response?.ok() === true, String(response?.status()));
    await session.page.getByRole("heading", { name: "先读你关心的三条" }).waitFor();
  }
  async function screen(session, name) {
    const path = new URL(`${name}.png`, artifactDir);
    await session.page.screenshot({ path: path.pathname, fullPage: true });
    receipt.screenshots.push(`qa/focus/${name}.png`);
  }
  async function choose(page, labels) {
    for (const label of labels) await page.getByLabel(new RegExp(label)).check();
  }
  async function assertClean(session, name, { expectedConsole = [] } = {}) {
    check(`${name}: no page errors`, session.pageErrors.length === 0, session.pageErrors.join(" | "));
    const unexpectedConsole = session.consoleErrors.filter((message) => !expectedConsole.some((pattern) => pattern.test(message)));
    check(`${name}: no console errors`, unexpectedConsole.length === 0, unexpectedConsole.join(" | "));
    check(`${name}: external requests contained`, true, `${session.blockedRequests.length} blocked`);
    const overflow = await session.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    check(`${name}: no horizontal overflow`, overflow);
  }

  // Real local preview: verifies safe category fallback and fixture integrity without a model call.
  let s = await pageFor();
  await open(s);
  check("0 topics disables submit", await s.page.getByRole("button", { name: /查看我的三条/ }).isDisabled());
  await choose(s.page, ["宏观", "加密", "AI进展"]);
  check("fourth topic is disabled", await s.page.getByLabel(/科技/).isDisabled());
  await s.page.getByRole("button", { name: /查看我的三条/ }).click();
  await s.page.getByRole("heading", { name: /本期先读这/ }).waitFor();
  check("real preview is category fallback", (await s.page.locator(".focus-method").textContent())?.includes("当前按主题") === true);
  check("category selection is capped at three", await s.page.locator(".focus-list > li").count() === 3);
  check("original fixture market title remains", await s.page.getByRole("heading", { name: /美联储下一次会议是否降息/ }).count() === 1);
  check("leading option pairs 62% with its own +4pt change", /降息 25 基点\s*62%\s*该选项 24h\s*▲ 4\.0pt/.test(await s.page.locator(".focus-list > li").first().textContent() ?? ""));
  check("fixture notice remains visible", await s.page.getByText(/本地体验预览/).count() === 1);
  check("successful selection collapses topic form", await s.page.locator(".focus-preferences").isHidden());
  check("current topics remain visible after selection", await s.page.getByText("当前关注").count() === 1);
  const followingStyle = await s.page.locator(".focus-following").evaluate((el) => ({
    display: getComputedStyle(el).display,
    labelSize: getComputedStyle(el.querySelector("span")).fontSize,
  }));
  check("compact current-topics row has final flex and 10px label styles", followingStyle.display === "flex" && followingStyle.labelSize === "10px", JSON.stringify(followingStyle));
  await screen(s, "desktop-category");
  await s.page.getByRole("button", { name: "调整主题" }).click();
  check("adjusting alone preserves current results", await s.page.locator(".focus-list > li").count() === 3);
  await s.page.getByLabel(/宏观/).uncheck();
  check("editing a topic clears stale results", await s.page.locator(".focus-list > li").count() === 0);
  await screen(s, "desktop-editing");
  await assertClean(s, "desktop category");
  await s.context.close();

  // Persistence, malformed storage, storage failure, keyboard and mobile layouts.
  s = await pageFor({ width: 390 });
  await open(s);
  await choose(s.page, ["宏观"]);
  await s.page.getByRole("button", { name: /查看我的三条/ }).click();
  await s.page.getByText("当前关注").waitFor();
  await screen(s, "mobile-390-category");
  const storedBeforeReload = await s.page.evaluate(() => localStorage.getItem("predaily.focus.topics.v1"));
  check("selected topic is written to localStorage", storedBeforeReload?.includes("macro") === true, String(storedBeforeReload));
  await s.page.reload({ waitUntil: "networkidle" });
  await s.page.waitForFunction(() => document.querySelector('input[name="topics"][value="macro"]')?.checked === true);
  check("topics restore from localStorage", await s.page.getByLabel(/宏观/).isChecked());
  await s.page.getByRole("button", { name: "清除偏好" }).click();
  await s.page.reload({ waitUntil: "networkidle" });
  check("clear preferences persists", !(await s.page.getByLabel(/宏观/).isChecked()));
  await s.page.evaluate(() => localStorage.setItem("predaily.focus.topics.v1", "not json"));
  await s.page.reload({ waitUntil: "networkidle" });
  check("malformed localStorage recovers", !(await s.page.getByLabel(/宏观/).isChecked()));
  await s.page.getByLabel(/宏观/).focus();
  await s.page.keyboard.press("Space");
  check("keyboard selects topic", await s.page.getByLabel(/宏观/).isChecked());
  await screen(s, "mobile-390-idle");
  await assertClean(s, "mobile 390");
  await s.context.close();
  for (const width of [360, 320]) {
    s = await pageFor({ width }); await open(s); await screen(s, `mobile-${width}`); await assertClean(s, `mobile ${width}`); await s.context.close();
  }
  s = await pageFor({ storageBroken: true }); await open(s); await choose(s.page, ["宏观"]); await s.page.getByRole("button", { name: /查看我的三条/ }).click();
  await s.page.getByText(/浏览器未能保存偏好/).waitFor(); check("storage denial leaves flow usable", true); await assertClean(s, "storage denial"); await s.context.close();

  // Mock API branches. The browser never talks to Jev; this only checks UI contract handling.
  s = await pageFor(); await open(s);
  let uploadedFeedback = false;
  await s.page.route("**/api/focus", async (route) => {
    const body = route.request().postDataJSON();
    if (JSON.stringify(body).includes("feedback")) uploadedFeedback = true;
    await route.fulfill({ contentType: "application/json", body: JSON.stringify(category([item("preview-1", ["macro"])])) });
  });
  await choose(s.page, ["宏观"]); await s.page.getByRole("button", { name: /查看我的三条/ }).click();
  await s.page.getByRole("heading", { name: "本期先读这 1 条" }).waitFor();
  check("one result is not padded", await s.page.locator(".focus-list > li").count() === 1);
  await s.page.getByRole("button", { name: "有帮助" }).click();
  check("feedback is not uploaded", !uploadedFeedback);
  const storedFeedback = await s.page.evaluate(() => localStorage.getItem("predaily.focus.feedback.v1"));
  check("feedback is written to localStorage", storedFeedback?.includes("useful") === true, String(storedFeedback));
  await s.page.reload({ waitUntil: "networkidle" });
  await s.page.getByRole("button", { name: /查看我的三条/ }).click();
  await s.page.getByText("当前关注").waitFor();
  check("feedback persists locally", await s.page.getByText(/已记下这条反馈/).count() === 1);
  await assertClean(s, "one-result feedback"); await s.context.close();

  s = await pageFor(); await open(s);
  await s.page.route("**/api/focus", (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify(category([])) }));
  await choose(s.page, ["政治"]); await s.page.getByRole("button", { name: /查看我的三条/ }).click();
  await s.page.getByText(/不会用无关内容凑满三条/).waitFor();
  check("politics no-match shows honest empty state", true); await assertClean(s, "no match"); await s.context.close();

  s = await pageFor(); await open(s);
  await s.page.route("**/api/focus", (route) => route.fulfill({ status: 503, contentType: "application/json", body: '{"error":"unavailable"}' }));
  await choose(s.page, ["宏观"]); await s.page.getByRole("button", { name: /查看我的三条/ }).click();
  await s.page.getByText(/这次筛选未完成/).waitFor(); check("network failure offers recovery", await s.page.getByRole("button", { name: "刷新页面" }).count() === 1); await assertClean(s, "network failure", { expectedConsole: [/503/] }); await s.context.close();

  s = await pageFor(); await open(s);
  let delayed = true;
  await s.page.route("**/api/focus", async (route) => {
    if (delayed) { await sleep(500); return route.fulfill({ contentType: "application/json", body: JSON.stringify(category([item("preview-1", ["macro"])])) }); }
    return route.fulfill({ contentType: "application/json", body: JSON.stringify({ ...fixture, mode: "jev", candidateCount: 7, items: [item("preview-5", ["ai"])] }) });
  });
  await choose(s.page, ["宏观"]); await s.page.getByRole("button", { name: /查看我的三条/ }).click(); await s.page.getByLabel(/宏观/).uncheck(); await s.page.getByLabel(/AI进展/).check(); delayed = false;
  await s.page.getByRole("button", { name: /查看我的三条/ }).click();
  await s.page.getByRole("heading", { name: "本期先读这 1 条" }).waitFor();
  await sleep(650);
  check("stale request cannot overwrite new selection", await s.page.getByRole("heading", { name: /下一代 AI 模型/ }).count() === 1);
  check("mocked jev mode is labelled as matching, not live claim", (await s.page.locator(".focus-method").textContent())?.includes("按你关注的主题匹配") === true);
  await screen(s, "mock-jev-mode"); await assertClean(s, "mock jev"); await s.context.close();

  // UI rejects server data that is not a member of this edition, or a stale edition date.
  for (const [name, payload] of [["invalid-id", category([item("not-in-edition", ["macro"])] )], ["wrong-date", { ...category([item("preview-1", ["macro"])]), date: "2026-11-02" }]]) {
    s = await pageFor(); await open(s); await s.page.route("**/api/focus", (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify(payload) })); await choose(s.page, ["宏观"]); await s.page.getByRole("button", { name: /查看我的三条/ }).click(); await s.page.getByText(/本期内容可能已更新/).waitFor(); check(`${name} response is rejected`, true); await s.context.close();
  }
  s = await pageFor(); await open(s); const editionLink = s.page.getByRole("link", { name: /也可以先看完整早报/ }); const href = await editionLink.getAttribute("href"); check("fixture edition link is isolated", href === "/preview/focus/edition", String(href)); await editionLink.click(); await s.page.getByText(/本地 QA 虚构示例/).waitFor(); check("fixture edition route loads", true); await assertClean(s, "fixture edition"); await s.context.close();
  s = await pageFor({ dark: true }); await open(s); const background = await s.page.locator("body").evaluate((el) => getComputedStyle(el).backgroundColor); check("dark preference keeps white product canvas", background === "rgb(255, 255, 255)", background); await screen(s, "dark-preference"); await assertClean(s, "dark preference"); await s.context.close();
} catch (error) {
  receipt.errors.push(error instanceof Error ? error.stack ?? error.message : String(error));
} finally {
  if (browser) await browser.close();
  receipt.finishedAt = new Date().toISOString();
  receipt.passed = receipt.errors.length === 0;
  await writeFile(new URL("receipt.json", artifactDir), `${JSON.stringify(receipt, null, 2)}\n`);
  console.log(JSON.stringify({ passed: receipt.passed, checks: receipt.checks.length, errors: receipt.errors }));
  if (!receipt.passed) process.exitCode = 1;
}
