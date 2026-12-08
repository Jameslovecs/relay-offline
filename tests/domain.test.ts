import { describe, it, expect } from "vitest";
import {
  createProject,
  createTask,
  handoff,
  importProjects,
  initialState,
  localMessages,
  recoverState,
  snapshot,
} from "../src/domain";

describe("Context continuity", () => {
  it("keeps queued context immutable when the project changes", () => {
    const p = createProject("Library");
    p.memory.goal = "Lend tools";
    p.revision = 3;
    p.messages.push({
      id: "m1",
      role: "user",
      content: "Start with five neighbors",
      createdAt: 1,
      source: "note",
    });
    const task = createTask(p, "Draft a pilot plan");
    p.memory.goal = "Sell tools";
    p.messages[0].content = "Changed";
    p.revision++;
    const text = handoff(task.snapshot, task.instruction);
    expect(text).toContain("Lend tools");
    expect(text).toContain("Start with five neighbors");
    expect(text).not.toContain("Sell tools");
    expect(task.snapshot.revision).toBe(3);
  });
  it("recovers interrupted tasks without losing their input", () => {
    const s = initialState();
    const t = createTask(s.projects[0], "Draft something");
    t.status = "running";
    s.projects[0].tasks.push(t);
    const recovered = recoverState(s);
    expect(recovered.projects[0].tasks[0].status).toBe("queued");
    expect(recovered.projects[0].tasks[0].instruction).toBe("Draft something");
  });
  it("imports copies with new identities and strips unknown fields", () => {
    const s = initialState();
    const text = JSON.stringify({ ...s, apiKey: "fake-test-secret" });
    const copy = importProjects(text);
    expect(copy[0].id).not.toBe(s.projects[0].id);
    expect(JSON.stringify(copy)).not.toContain("fake-test-secret");
  });
  it("rejects malformed backups", () => {
    expect(() => importProjects('{"version":1,"projects":[]}')).toThrow();
    expect(() => importProjects("{broken")).toThrow();
  });
  it("bounds local prompt while leaving the full export untouched", () => {
    const p = createProject();
    p.memory.goal = "g".repeat(10000);
    for (let i = 0; i < 30; i++)
      p.messages.push({
        id: String(i),
        role: i % 2 ? "assistant" : "user",
        content: "x".repeat(3000),
        source: "local",
        createdAt: i,
      });
    p.messages.push({
      id: "latest",
      role: "user",
      content: "This is the latest thought",
      source: "note",
      createdAt: 100,
    });
    const local = localMessages(p, "explore");
    expect(local.at(-1)?.content).toBe("This is the latest thought");
    expect(local.reduce((n, m) => n + m.content.length, 0)).toBeLessThan(9500);
    expect(handoff(snapshot(p)).length).toBeGreaterThan(90000);
  });
});
