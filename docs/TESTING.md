# Verification

Launch validation uses synthetic example projects. No personal project data or real API keys are part of the test fixtures.

## Automated checks

- TypeScript production check and Vite/Workbox build.
- Unit tests for snapshot isolation, handoff fidelity, interrupted-task recovery, backup validation, bounded local context, free-only routing, quota failure, and empty response handling.
- Chrome browser tests for note capture, worksheets, memory editing, handoff content, offline reload and persistence, mocked queue completion, key exclusion from exports, retryable provider failure, opted-in reconnect processing, backup merge, Markdown safety, mobile navigation, and second-tab protection.
- Dependency audit.

## Hardware integration

`tests/local-model.mjs` launches an isolated Chrome profile, downloads actual model files, generates a response with WebGPU, switches the browser offline, reloads the app, loads the cached model, and generates another response. It checks that earlier conversation context remains available. This test is opt-in because it downloads hundreds of megabytes and requires a compatible GPU.

## Verification limits

Cloud success/failure flows are tested with controlled responses at the real API endpoint boundary. A live OpenRouter completion is not included without a user-owned key. Tests confirm the client request and response handling, not free-provider uptime or quotas.

Offline support depends on browser caching and GPU availability. Desktop Chrome is the directly tested browser; mobile layout testing does not establish mobile GPU compatibility. There is no claim of universal browser/device support or server execution while the page is closed.
