# Unimplemented work

The following are concrete gaps, not current capabilities.

1. Add a bounded queued-event policy with explicit reject, evict or spill semantics.
2. Add attempt identifiers and late-ack cases across reconnect boundaries.
3. Implement compact checkpoints and replay from a retained suffix; prove equivalence to full replay.
4. Add deterministic fault injection for packet loss, reordering and reconnect schedules.
5. Add a timeline scrubber and recipient filtering for larger runs.
