# Privacy and data handling

Relay's application code has no analytics, account system, or server-side chat database. Hosting infrastructure can still process normal web request metadata, such as IP addresses, request paths, and user agents.

## What stays on the device

- Projects, messages, memory, task instructions, context snapshots, and results are stored in IndexedDB for this browser and origin.
- The selected local model is stored as a non-sensitive preference in localStorage.
- Downloaded model files and application assets are cached by the browser.
- Local inference happens in a Web Worker using the device's GPU. Prompts are not sent to Hugging Face, MLC, or a cloud model for local generation.
- OpenRouter API keys are held only in the current page's memory. Refreshing, closing the tab, or disconnecting clears them. They are not encrypted on disk because Relay does not write them to disk.

## When network requests happen

- Opening Relay fetches its static application assets from the host.
- Choosing to download or load an uncached model fetches public model files from Hugging Face and MLC's GitHub hosting, including their delivery/CDN domains.
- Running an online task sends that task's saved conversation, memory, and instruction to OpenRouter and the selected provider. Their data policies apply. An explicit opt-in is required before connecting; running automatically is a separate option.
- Following an external link opens that service directly. A handoff is not sent to ChatGPT automatically.

## Your controls

Use **Your data** to export all projects as JSON, import a backup, export a project as Markdown, or delete a project. Use AI settings to remove a downloaded model. Clear the site's browser data to remove all local records and caches. Export first if you want to keep your work.

Browser storage is not an encrypted vault. Other people with access to the same browser profile may be able to see your projects. Private browsing, browser cleanup tools, or disk pressure can remove local data. Keep backups of important work.
