# Relay

**Your ideas, uninterrupted.** A free, open-source workspace for offline brainstorming and online continuation.

**[Try Relay](https://relay-offline.jamesbonds520.chatgpt.site)** · [How it works](docs/ARCHITECTURE.md) · [Privacy](docs/PRIVACY.md) · [Report an issue](https://github.com/Jameslovecs/relay-offline/issues)

Relay is a working browser app, not a waitlist. No Relay account or API key is needed to take notes, use guided worksheets, save project memory, export handoffs, or use on-device AI.

## Start thinking

1. Open the [live app](https://relay-offline.jamesbonds520.chatgpt.site).
2. Start with a thought, or explore the sample project. **Just save** captures a note without a response. **Guided mode** offers reusable thinking worksheets; it is explicitly not an AI model.
3. Choose **Set up local AI**. Download the Quick model (~400 MB) or Balanced model (~1 GB) while connected. A desktop browser with WebGPU and sufficient memory is required.
4. Once the model is ready, **Local AI** generates responses on your device. After the app and model are cached, you can disconnect, reopen Relay, load the downloaded model, and continue.
5. Keep important goals, decisions, assumptions, and questions in **Project memory**. Use **Save to memory** on a message to select and edit a useful excerpt.
6. **Hand off** copies or downloads your context for another AI chat. **Task queue** saves an instruction with the exact conversation and memory version it was created from.

For a trip, download the model and test an offline reload before leaving. Use your browser's Install app / Add to Home Screen option when available. Export a JSON backup before clearing site data or switching devices.

## Online task execution

Online execution is optional and uses your own [OpenRouter key](https://openrouter.ai/settings/keys). Relay sends requests only to `openrouter/free` and includes a zero price ceiling for both prompt and completion tokens. It never substitutes a paid route. Free-model availability and provider limits vary.

1. Add a writing or planning task to the queue.
2. Select **Connect free model**, enter your key, and acknowledge which saved context will be shared.
3. Select **Run online**, or explicitly enable automatic running while the tab is open.
4. Review the completed result, copy it, or bring it back into the conversation.

The key lives only in tab memory. It is not saved to IndexedDB, localStorage, backups, or a Relay server. Refreshing the page clears it. Free providers have their own data policies; inspect the handoff before sending sensitive context. See the [free router documentation](https://openrouter.ai/docs/guides/routing/routers/free-router).

**This release executes text-generation tasks while the browser tab is open.** It does not run a server-side agent after you close the app. It cannot browse the web, send messages, or deploy code on your behalf. Tasks interrupted by page closure are recovered for a later run.

## Run locally

Prerequisites: Node.js **22.14+** (or a current compatible LTS), npm, and a WebGPU browser for local AI. Notes and worksheets also work without WebGPU.

```sh
git clone https://github.com/Jameslovecs/relay-offline.git
cd relay-offline
npm ci
npm run dev
```

Open the URL printed by Vite. No `.env` file, database service, or API secret is required. The service worker is enabled in the production build, so test offline behavior with:

```sh
npm run build
npm run preview -- --port 4173
```

Open `http://127.0.0.1:4173` once online and wait for the offline app cache. Then download a local model. HTTPS is required on public hosts; localhost is considered a secure context for development.

## Checks

```sh
npm run check       # TypeScript
npm test            # Context, import, recovery, and free-only cloud policy
npm run build      # Production app and offline service worker
npm run test:e2e    # Browser flows; requires Google Chrome
npm audit          # Dependency advisories
```

The browser suite covers offline reload and persistence, context snapshots, mock cloud completion, quota errors, reconnect processing, backup import/export, credential exclusion, safe Markdown, mobile navigation, and multiple-tab protection. Cloud tests use controlled responses, not a real API key.

For an opt-in **real-model** integration test (downloads model weights to a separate temporary browser profile):

```sh
node tests/local-model.mjs
# Test the larger model:
RELAY_MODEL=balanced node tests/local-model.mjs
# Test a deployed origin:
node tests/local-model.mjs https://your-site.example
```

That test generates a real response, disconnects the browser, reloads the application, loads cached weights, and generates another response using earlier context. Model output varies. See [verification notes](docs/TESTING.md) for the launch checks and limits.

## Deploy

`npm run build` produces the complete static app in `dist/`. Serve that directory at an HTTPS origin's root with `index.html` as the navigation fallback. The repository includes a CI build/test workflow. Publishing is separate from CI.

The live release uses ChatGPT Sites static hosting. `.openai/hosting.json` identifies this deployment; it contains no credentials. If you fork this project, remove or replace that Site identity before deploying through Sites. The app also works on other HTTPS static hosts without a server runtime. Do not put user API keys in environment variables or the frontend build.

## Practical limits

- Quick is a small 0.5B model: useful for short prompts, but less capable than cloud models. Balanced 1.5B is a larger optional download. Both can be wrong.
- Local inference needs WebGPU, compatible graphics drivers, available GPU memory, and the initial download. Unsupported devices can still use notes, worksheets, memory, queues, and handoffs.
- Local prompts use a compact memory and recent messages to fit the model context window. Full conversations remain available in exports and task snapshots.
- Projects are local to this browser and origin. There is no account sync or collaborative editing. A second tab is blocked where the Web Locks API is available to avoid overwriting work.
- Browser caches can be evicted under disk pressure. Removing browser data removes projects and model weights. Backups matter.
- Online work needs the tab open, a network connection, and a valid user key. Free quotas can be exhausted. A failed task stays available for retry or export.
- There is no autonomous research, background server, native desktop application, or automatic access to a ChatGPT account.

## Stack and license

React + TypeScript + Vite, WebLLM in a Web Worker, IndexedDB for project data, and a Workbox service worker for offline app assets. Qwen 2.5 models are downloaded on demand from the public MLC model repositories. No analytics package is included.

Application source: [MIT](LICENSE). WebLLM, Qwen, and other dependencies retain their own licenses. See the [WebLLM documentation](https://webllm.mlc.ai/docs/) and model cards for [Quick](https://huggingface.co/mlc-ai/Qwen2.5-0.5B-Instruct-q4f16_1-MLC) and [Balanced](https://huggingface.co/mlc-ai/Qwen2.5-1.5B-Instruct-q4f16_1-MLC).
