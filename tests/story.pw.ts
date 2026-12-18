import { test, expect, type Page } from "@playwright/test";
test("two phones and two shelters", async ({ browser, baseURL }) => {
  const errors: string[] = [];
  async function session(who: string, width: number) {
    const p = await browser.newPage({
      baseURL,
      viewport: { width, height: 920 },
    });
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error" && !/409|Failed to load resource/.test(m.text()))
        errors.push(m.text());
    });
    await p.goto("/");
    await p.locator("#who").selectOption(who);
    await expect(p.locator("#who")).toHaveValue(who);
    return p;
  }
  const [l, a, b, r, k] = await Promise.all([
    session("lead", 1440),
    session("asha", 390),
    session("kabir", 360),
    session("river", 390),
    session("park", 390),
  ]);
  const click = async (p: Page, name: string) =>
    p.getByRole("button", { name, exact: true }).click();
  const sync = async (p: Page) => {
    const done = p.waitForResponse((x) => x.url().endsWith("/state"));
    await click(p, "Refresh");
    await done;
  };
  const fit = async (p: Page) =>
    expect(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  await click(l, "Centres");
  l.once("dialog", (d) => d.accept());
  await click(l, "Receive 100");
  await expect(l.getByText("Received", { exact: true })).toBeVisible();
  await click(l, "Overview");
  await l.screenshot({ path: "docs/board.png", fullPage: true });
  await click(l, "Dispatch");
  await l.getByText("Publish offer").first().click();
  await expect(l.getByText("Revoke")).toBeVisible();
  await Promise.all([sync(a), sync(b)]);
  await Promise.all([click(a, "Claim 70"), click(b, "Claim 70")]);
  await Promise.all(
    [a, b].map((p) =>
      expect(p.locator("#message")).toHaveText(/Saved|claimed/),
    ),
  );
  const win = (await a.locator("#message").innerText()).includes("Saved")
    ? a
    : b;
  await expect((win === a ? b : a).locator("#message")).toContainText(
    "30 blankets",
  );
  await click(win, "My runs");
  await click(win, "Pick up 70");
  await expect(win.getByText("In transit", { exact: true })).toBeVisible();
  await sync(r);
  await r.getByText("Edit target").click();
  await r.getByLabel("Target", { exact: true }).fill("40");
  await r.getByLabel("Reason").fill("Fewer beds needed");
  await expect(r.locator("output")).toContainText("30 need");
  await click(r, "Save target");
  await expect(r.getByText(/40 outstanding/)).toBeVisible();
  await click(l, "Overview");
  await l.getByLabel("Reason").first().fill("Park still needs 40");
  await click(l, "Suggest Park Shelter");
  await expect(
    l.getByText("Awaiting volunteer", { exact: false }),
  ).toBeVisible();
  await sync(win);
  await expect(win.getByText("Accept route")).toBeVisible();
  await fit(win);
  await win.screenshot({ path: "docs/route.png", fullPage: true });
  await click(win, "Accept route");
  await expect(win.getByText("Arrive at Park Shelter")).toBeVisible();
  for (const [dest, p, q] of [
    ["River", r, 40],
    ["Park", k, 30],
  ] as const) {
    await click(win, "Arrive at " + dest + " Shelter");
    await expect(win.locator("#message")).toContainText("arrive · " + q);
    await sync(p);
    await click(p, "Confirm " + q);
    await expect(p.locator("#message")).toContainText("Saved");
    await sync(win);
    await fit(p);
  }
  await click(l, "Activity");
  await expect(
    l.getByText(/100 received = 30 available .*70 delivered/),
  ).toBeVisible();
  await expect(l.getByText(/Park manager · confirm/)).toBeVisible();
  for (const p of [a, b, l]) await fit(p);
  expect(errors).toEqual([]);
  await l.context().setOffline(true);
  await click(l, "Refresh");
  await expect(l.locator("#sync")).toContainText("Offline");
  await l.context().setOffline(false);
  await sync(l);
  await expect(l.locator("#sync")).toContainText("Synced");
  for (const p of [a, b, r, k, l]) await p.close();
});
import { local, buildLocal } from "../server.ts";
import { once } from "node:events";
const app = local(":memory:");
test.beforeAll(async () => {
  buildLocal();
  app.listen(4189, "127.0.0.1");
  await once(app, "listening");
});
test.afterAll(() => {
  app.close();
  app.closeAllConnections();
});

test("donor and second scenario isolation, reduced pickup on phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 790 });
  await page.goto("/");
  const select = async (id: string, value: string) => {
    await Promise.all([
      page.waitForEvent("load"),
      page.locator("#" + id).selectOption(value),
    ]);
    await expect(page.locator("#" + id)).toHaveValue(value);
  };
  const click = async (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await select("network", "city");
  await expect(page.getByText(/30 in custody/)).toBeVisible();
  await select("who", "donor");
  await select("sku", "jackets");
  await click("Pledge jackets");
  await expect(page.getByText("Withdraw", { exact: true })).toBeVisible();
  await click("Withdraw");
  await expect(page.getByText("Withdrawn")).toBeVisible();
  await select("who", "lead");
  await click("Dispatch");
  await page.getByText("Publish offer").first().click();
  await expect(page.getByText("Revoke")).toBeVisible();
  await select("who", "kabir");
  await click("Claim 25");
  await expect(page.locator("#message")).toContainText("Saved");
  await select("who", "river");
  await page.getByText("Edit target").click();
  await page.getByLabel("Target", { exact: true }).fill("15");
  await page.getByLabel("Reason").fill("Count");
  await expect(page.locator("output")).toContainText("10 released");
  await click("Save target");
  await expect(page.locator("#message")).toContainText("Saved");
  await select("who", "kabir");
  await click("My runs");
  await expect(page.getByText("Pick up 15")).toBeVisible();
  await click("Cancel run");
  await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
