import type { WebWorkerMLCEngine, InitProgressReport } from "@mlc-ai/web-llm";
import { localMessages, type Project, type Lens } from "./domain";
export const MODEL_ID = "Qwen2.5-0.5B-Instruct-q4f16_1-MLC";
export const LOCAL_MODELS = [
  {
    id: MODEL_ID,
    name: "Quick · Qwen 2.5 0.5B",
    download: "400 MB",
    storage: "1 GB",
    detail: "Fast setup for short prompts and rough ideas.",
  },
  {
    id: "Qwen2.5-1.5B-Instruct-q4f16_1-MLC",
    name: "Balanced · Qwen 2.5 1.5B",
    download: "1 GB",
    storage: "2 GB",
    detail: "More capable responses. Needs more memory and a larger download.",
  },
];
export function preferredModel() {
  try {
    const saved = localStorage.getItem("relay-model-preference");
    return LOCAL_MODELS.some((m) => m.id === saved) ? saved! : MODEL_ID;
  } catch {
    return MODEL_ID;
  }
}
let engine: WebWorkerMLCEngine | undefined;
let engineModel: string | undefined;
let worker: Worker | undefined;
export async function hasGPU(): Promise<boolean> {
  try {
    const gpu = (
      navigator as Navigator & {
        gpu?: { requestAdapter: () => Promise<unknown> };
      }
    ).gpu;
    return !!(await gpu?.requestAdapter());
  } catch {
    return false;
  }
}
export const isModelCached = async (modelId = MODEL_ID) => {
  const { hasModelInCache } = await import("@mlc-ai/web-llm");
  return hasModelInCache(modelId).catch(() => false);
};
export async function loadModel(
  progress: (p: InitProgressReport) => void,
  modelId = MODEL_ID,
) {
  if (engine && engineModel === modelId) return;
  if (engine) await engine.unload();
  engine = undefined;
  engineModel = undefined;
  worker?.terminate();
  worker = new Worker(new URL("./ai.worker.ts", import.meta.url), {
    type: "module",
  });
  try {
    const { CreateWebWorkerMLCEngine } = await import("@mlc-ai/web-llm");
    engine = await CreateWebWorkerMLCEngine(
      worker,
      modelId,
      { initProgressCallback: progress },
      { context_window_size: 4096 },
    );
    engineModel = modelId;
  } catch (e) {
    worker?.terminate();
    worker = undefined;
    engine = undefined;
    throw e;
  }
}
export async function generateLocal(
  p: Project,
  lens: Lens,
  onText: (text: string) => void,
) {
  if (!engine) throw new Error("Load the local model first.");
  const stream = await engine.chat.completions.create({
    messages: localMessages(p, lens),
    temperature: 0.7,
    max_tokens: 650,
    stream: true,
  });
  let result = "";
  for await (const chunk of stream) {
    result += chunk.choices[0]?.delta.content ?? "";
    onText(result);
  }
  return result;
}
export function interruptLocal() {
  engine?.interruptGenerate();
}
export async function removeModel(modelId = MODEL_ID) {
  if (engine) await engine.unload();
  engine = undefined;
  engineModel = undefined;
  worker?.terminate();
  worker = undefined;
  const { deleteModelAllInfoInCache } = await import("@mlc-ai/web-llm");
  await deleteModelAllInfoInCache(modelId);
}
