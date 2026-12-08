import { test, expect, type Page } from "@playwright/test";

async function open(page: Page) {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Thinking space." }),
  ).toBeVisible();
}
async function memory(page: Page, text: string) {
  await page
    .getByRole("button", { name: "Edit the goal", exact: true })
    .click();
  await page.getByRole("textbox", { name: "The goal", exact: true }).fill(text);
  await page.getByRole("button", { name: "Save", exact: true }).click();
}
async function queue(page: Page, text: string) {
  await page.getByRole("button", { name: /^Task queue/ }).click();
  await page.getByRole("button", { name: "Add task", exact: true }).click();
  await page.getByLabel("What should the online model work on?").fill(text);
  await page.getByRole("button", { name: "Add to queue", exact: true }).click();
}
async function connect(page: Page) {
  await page
    .getByRole("button", { name: "Connect free model", exact: true })
    .click();
  await page.getByLabel("OpenRouter API key").fill("fake-key-e2e-only");
  await page.getByRole("checkbox").check();
  await page
    .getByRole("button", { name: "Connect for this session", exact: true })
    .click();
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
}

test("notes, guided response, memory, handoff and offline persistence", async ({
  page,
  context,
}) => {
  await open(page);
  await page.getByRole("button", { name: "New project", exact: false }).click();
  await page.getByLabel("Project name").fill("Weekend tool library");
  await page.getByRole("button", { name: "Create project" }).click();
  await page
    .getByLabel("Your thought")
    .fill("Let neighbors share a drill and a tent.");
  await page.getByRole("button", { name: "Just save", exact: true }).click();
  await expect(page.locator(".message.user")).toHaveCount(1);
  await expect(page.locator(".message.assistant")).toHaveCount(0);
  await memory(page, "Help five neighbors borrow instead of buy.");
  await page
    .getByLabel("Your thought")
    .fill("What is the smallest experiment?");
  await page.getByRole("button", { name: "Send thought", exact: true }).click();
  await expect(page.locator(".message.assistant")).toHaveCount(1);
  await expect(
    page.getByText("Guided worksheet", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Hand off", exact: true }).click();
  await expect(page.getByLabel("Handoff preview")).toContainText(
    "Help five neighbors",
  );
  await expect(page.getByLabel("Handoff preview")).toContainText(
    "Let neighbors share a drill",
  );
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.evaluate(() => navigator.serviceWorker.ready);
  // Ensure the first page is controlled before the hard offline reload.
  await page.reload();
  await expect(
    page.getByText("Help five neighbors borrow instead of buy.", {
      exact: true,
    }),
  ).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText("Offline", { exact: true })).toBeVisible();
  await expect(page.locator(".message")).toHaveCount(3);
  await page.getByLabel("Your thought").fill("Captured without the internet.");
  await page.getByRole("button", { name: "Just save", exact: true }).click();
  await expect(
    page.getByText("Saved on device", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByText("Captured without the internet.", { exact: true }),
  ).toBeVisible();
});

test("online task uses immutable context, returns a result, and keeps credentials out of backups", async ({
  page,
}) => {
  await open(page);
  await memory(page, "Original goal: lend tools.");
  await queue(page, "Write a pilot plan.");
  await memory(page, "New goal: lend camping equipment.");
  await expect(
    page.getByText(
      "Your project has changed. This task keeps its original context.",
    ),
  ).toBeVisible();
  let requests: any[] = [];
  await page.route(
    "https://openrouter.ai/api/v1/chat/completions",
    async (route) => {
      requests.push(route.request().postDataJSON());
      await route.fulfill({
        json: {
          choices: [
            {
              message: {
                content:
                  "## Pilot plan\nStart with five neighbors and ten tools.",
              },
            },
          ],
          model: "qa/free",
        },
      });
    },
  );
  await connect(page);
  expect(requests).toHaveLength(0);
  await page.getByRole("button", { name: "Run online", exact: true }).click();
  await expect(page.getByText("Completed", { exact: true })).toBeVisible();
  expect(requests).toHaveLength(1);
  expect(requests[0].model).toBe("openrouter/free");
  expect(requests[0].provider.max_price).toEqual({ prompt: 0, completion: 0 });
  expect(requests[0].messages[1].content).toContain(
    "Original goal: lend tools.",
  );
  expect(requests[0].messages[1].content).not.toContain("New goal:");
  await page.getByRole("button", { name: "View result", exact: true }).click();
  await expect(
    page.getByText("Start with five neighbors and ten tools.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Bring into conversation" }).click();
  await expect(page.getByText("Online result", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Your data", exact: true }).click();
  const dl = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export all projects (.json)", exact: true })
    .click();
  const stream = await (await dl).createReadStream();
  let raw = "";
  for await (const chunk of stream!) raw += chunk;
  expect(raw).not.toContain("fake-key-e2e-only");
  expect(raw).toContain("Start with five neighbors");
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.reload();
  await page.getByRole("button", { name: /^Task queue/ }).click();
  await expect(
    page.getByText("Online model not connected", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Completed", { exact: true })).toBeVisible();
});

test("free quota failure is recoverable and never starts a paid fallback", async ({
  page,
}) => {
  await open(page);
  await queue(page, "Draft a brief.");
  let count = 0;
  await page.route(
    "https://openrouter.ai/api/v1/chat/completions",
    async (route) => {
      count++;
      await route.fulfill({ status: 429, json: { error: "quota" } });
    },
  );
  await connect(page);
  await page.getByRole("button", { name: "Run online", exact: true }).click();
  await expect(page.getByText(/No paid fallback was used/)).toBeVisible();
  expect(count).toBe(1);
  await expect(
    page.getByRole("button", { name: "Run online", exact: true }),
  ).toBeEnabled();
});

test("opted-in queue waits offline and resumes when online", async ({
  page,
  context,
}) => {
  await open(page);
  await queue(page, "Create a checklist.");
  await connect(page);
  let count = 0;
  await page.route(
    "https://openrouter.ai/api/v1/chat/completions",
    async (route) => {
      count++;
      await route.fulfill({
        json: {
          choices: [{ message: { content: "A checklist ready to use." } }],
        },
      });
    },
  );
  await context.setOffline(true);
  await expect(page.getByText("Offline", { exact: true })).toBeVisible();
  await page.getByRole("checkbox").check();
  expect(count).toBe(0);
  await context.setOffline(false);
  await expect(page.getByText("Completed", { exact: true })).toBeVisible();
  expect(count).toBe(1);
});

test("backup import merges projects and rejects malformed data", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("button", { name: "Your data", exact: true }).click();
  const input = page.getByLabel("Import backup file");
  await input.setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"projects":[]}'),
  });
  await expect(page.getByRole("alert")).toContainText(
    "not a valid Relay backup",
  );
  const backup = {
    version: 1,
    activeId: "p",
    projects: [
      {
        id: "p",
        title: "Imported idea",
        revision: 1,
        createdAt: 1,
        updatedAt: 1,
        memory: {
          goal: "A restored goal",
          decisions: "",
          assumptions: "",
          questions: "",
        },
        messages: [],
        tasks: [],
      },
    ],
  };
  await input.setInputFiles({
    name: "valid.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await expect(
    page.getByText("A restored goal", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".project-item")).toHaveCount(2);
});

test("markdown never executes HTML or loads remote tracking images", async ({
  page,
}) => {
  await open(page);
  const fetched: string[] = [];
  page.on("request", (req) => fetched.push(req.url()));
  await page
    .getByLabel("Your thought")
    .fill(
      "<script>window.pwned=true</script>\n![track](https://example.com/tracker.png)\n[bad](javascript:alert(1))",
    );
  await page.getByRole("button", { name: "Just save", exact: true }).click();
  await expect(page.locator(".message")).toHaveCount(1);
  expect(await page.evaluate(() => (window as any).pwned)).toBeUndefined();
  expect(fetched.some((url) => url.includes("tracker.png"))).toBe(false);
  expect(await page.locator(".message a").getAttribute("href")).not.toContain(
    "javascript",
  );
});

test("mobile layout, navigation and project memory remain usable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await expect(
    page.getByRole("button", { name: "Open navigation" }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page.getByRole("button", { name: "Memory", exact: true }).click();
  await memory(page, "A mobile thought.");
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("button", { name: /^Task queue/ }).click();
  await expect(
    page.getByRole("heading", { name: "Your task queue." }),
  ).toBeVisible();
  await page.screenshot({
    path: "/tmp/relay-mobile-queue.png",
    fullPage: true,
  });
});

test("a second tab cannot silently overwrite the active workspace", async ({
  page,
  context,
}) => {
  await open(page);
  const second = await context.newPage();
  await second.goto("/");
  await expect(
    second.getByText("Your workspace is open in another tab.", { exact: true }),
  ).toBeVisible();
  await page.close();
  await second.reload();
  await expect(
    second.getByRole("heading", { name: "Thinking space." }),
  ).toBeVisible();
});
