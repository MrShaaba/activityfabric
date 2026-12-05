# Activity Fabric

A deterministic event-delivery simulator with a recipient timeline and explicit delivery versus render acknowledgements. The fixture is synthetic. It runs fully offline on Node.js 22+ with no dependencies.

## Run

```sh
cd activityfabric
npm test
npm start
```

Open http://127.0.0.1:4411. Override the port with `PORT=4511 npm start`. No installation or external account is required. The server binds to loopback.

Choose a preset, edit JSON, and run. The default demonstrates routing, render backpressure, retries, reconnect, and duplicate publication. The conflicting-retry preset intentionally fails. Expand complete evidence for event payloads and full recipient state. JSON and CSV exports are downloadable; JSON import accepts a scenario, an exported run, or a raw snapshot. Editing input clears results and disables exports. Restore saved input reloads the last scenario, which must be recomputed.

## Model

Input has `streams`, `recipients`, `retryAfter` (default 3 ticks), and `commands`. Each recipient has a unique `id`, subscriptions in `streams`, and a shared window of 1–100 across those streams. Commands execute sequentially; wall-clock time has no influence.

| Command | Fields | Effect |
| --- | --- | --- |
| publish | id, stream, payload, optional recipients | Append to stream; route to subscribed recipients or an explicit subscribed subset |
| connect | recipient, optional cursors | Connect and make pending events eligible for resend |
| disconnect | recipient | Stop delivery until connected |
| pump | recipient | Fill available slots and retry timed-out pending deliveries |
| tick | by (0–100000) | Advance simulated clock; does not itself send anything |
| ack | recipient, event, stage: delivery or render | Acknowledge transport receipt or completed rendering |

Event IDs are global and immutable. Repeating an ID with the same stream, payload and sorted recipient set is deduplicated; conflicting reuse rejects the run. Object key order is irrelevant to payload equality. A stream's sequence is distinct from a recipient's per-stream position: routing a stream event to someone else does not create a gap in this recipient's render sequence.

The window counts sent but not rendered events. A delivery acknowledgement leaves its slot occupied. Render acknowledgement requires delivery acknowledgement and the next recipient-local position in that stream. Different streams have independent render cursors. Duplicate render acknowledgement is idempotent. Retry timeout applies to all pending sent events, including delivered events awaiting render. A pump sends at most one retry per pending event, regardless of elapsed ticks.

On reconnect, the server's saved render cursor is authoritative. Supplied cursors may be omitted, equal, or older, but cannot be ahead of saved render progress. Older client cursors do **not** cause already-rendered events to be rendered again. Pending delivery receipts reset and events become immediately eligible for resend. An unrendered event must be sent in the current connection before it can be acknowledged. There is no persisted client display store in this model.

`snapshot` contains version 1, the complete scenario, and final state. `replay(snapshot)` recomputes the state from the full command log and rejects any difference. This is deterministic reconstruction, not a broker's incremental checkpoint format.

## API and persistence

- `GET /api/health`: project slug `activityfabric` and status.
- `GET /api/presets`: synthetic scenarios.
- `POST /api/run`: scenario JSON → metrics, timeline, state, snapshot.
- `POST /api/replay`: `{ "snapshot": ... }` → replayed result, rejecting inconsistent snapshots.
- `POST /api/export.csv`: scenario → deterministic timeline CSV.
- `GET /api/saved`: last successful run, or 404.

Successful run/replay writes `.artifacts/last-run.json` via temporary-file rename. Saves are serialized within one server process. Invalid runs do not overwrite the last success. Tests use temporary directories for persistence. JSON request bodies are capped at 1 MB; scenarios are capped at 5,000 commands. CSV is a timeline summary; JSON preserves all state.

## Limits

This is a simulated transport, not live streaming. It has no real connections, real timers, subscriber changes, expiration, dead-letter policy, client rendering, cross-process coordination or broker integration. Pending queues can grow; only in-flight work is bounded. Replay starts from the beginning and is intended for small scenarios. JSON persistence is one last-run file, without history or cross-process locking. Acknowledgements identify event and recipient but not individual attempt IDs. Ordering is enforced at render acknowledgement, not at delivery. No guarantees about physical networks or storage durability follow from these tests.

## Convenience launchers

From this directory, `./run.sh` starts this project and `./test.sh` runs its native test suite. These scripts change to their own directory, so they also work when invoked by absolute path.

## License

MIT. See `LICENSE`.
