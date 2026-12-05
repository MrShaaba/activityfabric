# Validation record

Executed on the local workspace with Node.js v22.23.2 using `npm test`.

- 23 tests passed; 0 failed; 0 skipped.
- 18 engine tests cover explicit expectations, edge cases, and bounded generated-case invariants.
- 5 API tests use real ephemeral loopback HTTP servers, exercising UI asset serving, presets, model execution, CSV response, malformed/invalid inputs, and persistence across fresh server instances. Snapshot replay and rejection of modified snapshots are also exercised over HTTP.
- Persistence tests create and remove temporary directories; they do not replace the interactive saved run.
- Fixture data is synthetic. No external service calls are part of the test suite.

The exact assertions are in `test/engine.test.js` and `test/api.test.js`. This record reports the executed native/API checks. Browser appearance, keyboard navigation, file download behavior and responsive layout have not been verified in a real browser in this implementation pass. Serving the HTML/JS over HTTP is not evidence of browser interaction correctness. No load benchmark, integration test against a real service, or crash/power-loss test was performed.

Reproduce with `npm test` from this directory. The test suite needs Node.js 22+ only.
