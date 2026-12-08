# Architecture

Relay is a static progressive web app. There is no application backend or shared database.

## Data and continuity

`src/domain.ts` defines the versioned workspace schema, project memory, message provenance, immutable task snapshots, handoff formatting, prompt budgeting, import validation, and interrupted-task recovery.

Every project owns its messages, four editable memory fields, a context revision, and its task queue. Context mutations increment the revision. Queue status changes do not. Creating a task deep-clones the context; changes to the project cannot modify an existing task's input. Results remain separate until the user chooses to bring them into the conversation.

`src/storage.ts` persists the workspace with IndexedDB transactions. Writes show a saved/saving indicator. Failed writes surface an export action. A corrupt or unreadable workspace is never replaced with an empty workspace. A Web Lock prevents two supported browser tabs editing the same origin at once.

Imports are validated, stripped to the known schema, assigned new project/task identities, and merged with existing projects. Imports never restore API keys or trigger online work unless a currently connected session has explicitly enabled automatic queue processing.

## Offline inference

`src/ai.ts` manages WebLLM's model lifecycle and `src/ai.worker.ts` owns the inference worker. The library is code-split to keep initial UI rendering light. The app service worker precaches all built JavaScript, including the inference library and worker. WebLLM separately caches model configuration, tokenizer, weight shards, and WASM binaries.

Model selection is a non-sensitive localStorage preference. Weights are downloaded only when the visitor chooses Download. Cached model availability is checked through WebLLM. The download completes before Relay claims the model is ready.

The Quick model favors download size; Balanced offers a larger option. Prompts include current memory and a recent bounded window of messages. Raw conversations and handoff exports are not truncated by this local-inference budget. Errors leave the user's message saved.

## Online queue

`src/cloud.ts` uses direct HTTPS requests from the visitor's browser to OpenRouter. The route is fixed to `openrouter/free`, with zero maximum prompt/completion pricing. There is no paid fallback or hidden key. The key is a React state value and a transient reference, never included in persistent app state.

The queue executes one task at a time. Execution requires a connected session and an online browser. Optional automatic processing is session-only and user-controlled. Losing the network aborts a running request and returns the task to the queue; an ordinary provider error becomes a retryable failure. A timeout prevents indefinite running. Reopening the app recovers previously running tasks to a queued state. Nothing runs while the app is closed.

The remote model receives a writing/planning instruction and an immutable handoff, not tool access. Model names in results identify the provider-selected model when supplied.

## Rendering and security boundaries

React escapes user text. `react-markdown` renders Markdown without raw HTML execution. Images become text placeholders, so a model response cannot load a tracking image. Links open in another tab with `noopener noreferrer`. Imports use Zod validation and a 10 MB limit. No user-defined API endpoints are accepted.

The source repository contains static code, setup docs, tests, and a Site ID only. User data stays in browser storage. Build and test output, local runtime state, secrets, and browser profiles are excluded from version control.
