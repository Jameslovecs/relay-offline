// Opt-in hardware integration test. Downloads ~400 MB to an isolated browser profile.
// Run: node tests/local-model.mjs [https://your-deployment.example]
import { chromium, expect } from "@playwright/test";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const base = process.argv[2] || "http://127.0.0.1:4173";
const profile =
  process.env.RELAY_TEST_PROFILE ||
  (await mkdtemp(join(tmpdir(), "relay-model-")));
const context = await chromium.launchPersistentContext(profile, {
  channel: "chrome",
  headless: true,
  viewport: { width: 1440, height: 1000 },
});
const page = context.pages()[0];
page.on("pageerror", (e) => console.error("Page error:", e.message));
try {
  await page.goto(base);
  await page.getByRole("heading", { name: "Thinking space." }).waitFor();
  console.log(
    "WebGPU available:",
    await page.evaluate(async () => !!(await navigator.gpu?.requestAdapter())),
  );
  await page
    .getByRole("button", { name: "Set up local AI", exact: true })
    .click();
  if (process.env.RELAY_MODEL === "balanced")
    await page
      .getByLabel("Local model", { exact: true })
      .selectOption("Qwen2.5-1.5B-Instruct-q4f16_1-MLC");
  await page
    .getByRole("button", {
      name: /Download & enable local AI|Load downloaded model/,
    })
    .click();
  console.log("Loading real model…");
  const report = setInterval(async () => {
    try {
      console.log(
        (
          await page.locator(".download-progress").innerText({ timeout: 1000 })
        ).slice(0, 450),
      );
    } catch {}
  }, 20000);
  try {
    await expect(
      page.getByRole("button", { name: "Local AI is ready", exact: true }),
    ).toBeVisible({ timeout: 600000 });
  } finally {
    clearInterval(report);
  }
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page
    .getByLabel("Your thought")
    .fill(
      "Suggest three concrete names for a free neighborhood tool lending library. Keep your answer short.",
    );
  await page.getByRole("button", { name: "Send thought", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Stop generating", exact: true }),
  ).toBeHidden({ timeout: 120000 });
  // Streaming articles intentionally have no message tools until committed.
  await expect(page.locator(".message.assistant .message-tools")).toHaveCount(1, {
    timeout: 120000,
  });
  let reply = await page
    .locator(".message.assistant .prose")
    .last()
    .innerText();
  expect(reply.length).toBeGreaterThan(30);
  console.log("REAL LOCAL RESPONSE:", reply.slice(0, 800));
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect(
    page.getByText("Saved on device", { exact: true }),
  ).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText("Offline", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Load local AI", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Load downloaded model", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Local AI is ready", exact: true }),
  ).toBeVisible({ timeout: 120000 });
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page
    .getByLabel("Your thought")
    .fill(
      "We chose the name Tool Circle. Suggest one simple way to test this idea with five neighbors this weekend.",
    );
  await page.getByRole("button", { name: "Send thought", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Stop generating", exact: true }),
  ).toBeHidden({ timeout: 120000 });
  await expect(page.locator(".message.assistant .message-tools")).toHaveCount(2, {
    timeout: 120000,
  });
  reply = await page.locator(".message.assistant .prose").last().innerText();
  expect(reply.length).toBeGreaterThan(30);
  console.log("REAL OFFLINE RESPONSE AFTER RELOAD:", reply.slice(0, 1000));
  await page.screenshot({ path: "/tmp/relay-offline-ai.png", fullPage: true });
  console.log(
    "PASS: model download, local generation, offline reload, cached model load, context continuation.",
  );
} finally {
  await context.close();
  console.log("Isolated browser profile:", profile);
}
