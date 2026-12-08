import { handoff, type Task } from "./domain";
export const CLOUD_MODEL = "openrouter/free";
export const CLOUD_URL = "https://openrouter.ai/api/v1/chat/completions";
export async function runCloudTask(
  task: Task,
  key: string,
  signal: AbortSignal,
): Promise<{ text: string; model: string }> {
  if (!key.trim()) throw new Error("Connect your OpenRouter key first.");
  const context = handoff(task.snapshot, task.instruction);
  if (context.length > 80_000)
    throw new Error(
      "This context is too large for the free queue. Export a handoff or start a focused project.",
    );
  const response = await fetch(CLOUD_URL, {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key.trim()}`,
      "X-Title": "Relay Offline",
    },
    body: JSON.stringify({
      model: CLOUD_MODEL,
      max_tokens: 1800,
      temperature: 0.7,
      messages: [
        {
          role: "system",
          content:
            "You are Relay, a practical project collaborator. Complete the requested writing or planning task using the supplied context. State uncertainty. You do not have browsing or execution tools: never claim to have searched, verified facts, sent messages, or deployed code. Return a useful Markdown deliverable.",
        },
        { role: "user", content: context },
      ],
      // Never fall back to a paid route, including if a provider is unavailable.
      provider: { max_price: { prompt: 0, completion: 0 } },
    }),
  });
  if (!response.ok) {
    if (response.status === 401)
      throw new Error(
        "The key was not accepted. Reconnect with a valid OpenRouter key.",
      );
    if (response.status === 402 || response.status === 429)
      throw new Error(
        "The free model quota is unavailable or exhausted. Try later, or export the handoff. No paid fallback was used.",
      );
    throw new Error(
      `The free provider could not complete this task (HTTP ${response.status}). Try again later.`,
    );
  }
  const data = await response.json();
  if (data.error)
    throw new Error(
      "The provider returned an error. Try later or export the handoff.",
    );
  const content = data.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim())
    throw new Error(
      "The provider returned an empty response. Your task is saved; you can retry it.",
    );
  return {
    text: content.slice(0, 100_000),
    model: typeof data.model === "string" ? data.model : CLOUD_MODEL,
  };
}
