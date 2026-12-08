import { afterEach, describe, expect, it, vi } from "vitest";
import { runCloudTask } from "../src/cloud";
import { createProject, createTask } from "../src/domain";
afterEach(() => vi.unstubAllGlobals());
describe("Free-only online queue", () => {
  it("requests the free route with a zero price ceiling and frozen context", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: "A useful plan" } }],
            model: "test/free",
          }),
        ),
      );
    vi.stubGlobal("fetch", fetch);
    const p = createProject("Test");
    p.memory.goal = "Original goal";
    const t = createTask(p, "Make a plan");
    p.memory.goal = "Changed goal";
    const result = await runCloudTask(
      t,
      "fake-session-key",
      new AbortController().signal,
    );
    const body = JSON.parse(fetch.mock.calls[0][1].body);
    expect(body.model).toBe("openrouter/free");
    expect(body.provider.max_price).toEqual({ prompt: 0, completion: 0 });
    expect(body.messages[1].content).toContain("Original goal");
    expect(body.messages[1].content).not.toContain("Changed goal");
    expect(result.text).toBe("A useful plan");
  });
  it("never retries a quota error with a paid route", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(new Response("{}", { status: 429 }));
    vi.stubGlobal("fetch", fetch);
    await expect(
      runCloudTask(
        createTask(createProject(), "Plan"),
        "fake-key",
        new AbortController().signal,
      ),
    ).rejects.toThrow("No paid fallback");
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("treats empty responses as recoverable failures", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}")));
    await expect(
      runCloudTask(
        createTask(createProject(), "Plan"),
        "fake-key",
        new AbortController().signal,
      ),
    ).rejects.toThrow("empty response");
  });
});
