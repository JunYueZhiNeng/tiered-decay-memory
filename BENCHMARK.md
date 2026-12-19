# Benchmarks

All numbers below are produced by `bench/run.js` on a real machine, with no
warm-up tricks. Reproduce them yourself:

```bash
node bench/run.js
```

## Environment

- CPU: AMD EPYC 9Y24 (cloud VM), 8 GiB RAM
- Node.js: v22.23.4, linux x64
- Date: 2026-12-19

## Results

| Workload | Time | Notes |
| --- | --- | --- |
| Three-slot: 365 tidal cycles, 10,000 units intake per cycle (3.65M units total) | ~9.3 ms | includes per-cycle extraction, decay and destruction |
| Conservation check after 365 cycles | balanced: true | residual ~2.4e-8, pure IEEE754 accumulation noise (relative error < 1e-14) |
| Serialize full state (35 KB JSON) | ~0.55 ms | |
| Deserialize / restore | ~1.56 ms | |
| Classic store: 10,000 `add()` | ~45.6 ms | ~220k writes/s |
| Classic store: 1,000 keyword searches over 10,000 items | ~4,886 ms | ~5 ms per search |

## Honest limitations

- The built-in local search is a **full O(N) scan** with keyword scoring. It is
  designed for thousands of in-memory items, not millions. An indexed retrieval
  backend is on the [roadmap](./ROADMAP.md); until then, plug in your own
  retrieval layer for large datasets.
- The three-slot engine tracks **quantities** with deterministic rules; any
  semantic decision (what matters, what to summarize) is injected through
  `PinPolicy` / `CompactionPolicy` ports and is not benchmarked here.
- Numbers vary by machine. Treat this file as a reproducible baseline, not a
  promise.
