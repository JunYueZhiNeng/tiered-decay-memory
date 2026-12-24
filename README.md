# tiered-decay-memory

[中文说明](./README.zh-CN.md) | English

[![ci](https://github.com/JunYueZhiNeng/tiered-decay-memory/actions/workflows/ci.yml/badge.svg)](https://github.com/JunYueZhiNeng/tiered-decay-memory/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](./LICENSE)
![node](https://img.shields.io/badge/node-%3E%3D18-brightgreen)
[![npm](https://img.shields.io/npm/v/tiered-decay-memory.svg)](https://www.npmjs.com/package/tiered-decay-memory)
[![downloads](https://img.shields.io/npm/dm/tiered-decay-memory.svg)](https://www.npmjs.com/package/tiered-decay-memory)

A **model-agnostic memory lifecycle library**: zero dependencies, deterministic
rules. It gives any LLM or agent the ability to **remember, forget, and
distill** — instead of piling up context forever.

Long-term companionship has a basic problem: memory cannot grow unbounded, and
it cannot all be lost either. The default model is **three-slot quantitative
storage with decay and destruction**: active memory splits on a tidal rhythm,
removed content settles into a sediment slot that weathers through nine levels,
and a tiny fraction is distilled into a bounded core slot for long-term keeping.

## Features

- **Zero runtime dependencies** — Node.js built-ins only; easy to audit, embed, and run offline.
- **Model-agnostic** — no model, network, or database binding; the engine is pure deterministic time rules.
- **Three-slot model** — A: tidal split, B: nine-level weathering, C: bounded core, with a machine-checked conservation law.
- **Two named ideas** — the core keeps ~1% of key memories ("Shouyi", keep-one); sediment fades exponentially before destruction ("Yinyue-style", like the moon behind slow clouds).
- **Pluggable policies** — pinning (`PinPolicy`) and compaction (`CompactionPolicy`) are injected ports; model logic stays outside the library.
- **Fail-closed core** — default compaction only dedups/merges; it never silently deletes distinct core items.
- **Injectable clock** — compress time in tests, control every decay step.
- **Built-in local search** — keyword scoring with no model and no network, plus serialization round-trips.

## When to use it — and when not to

Most "agent memory" projects are a vector store plus a prompt. This one is the
opposite: it is the **lifecycle** layer — what happens to a memory over time.

**Use it when:**

- Your agent runs for months, and the context can't grow forever.
- You need memory to *die* on a schedule, and need to prove it died (hash-only tombstones).
- You want memory rules to be deterministic and auditable — no model in the loop, no network.
- You're offline, air-gapped, or on a device where a vector DB is too heavy.
- You need a conservation law you can assert in tests: nothing vanishes unaccounted.

**Don't use it when:**

- You need semantic similarity search. This is keyword + substring scoring, by design.
  Pair it with an embedder if you need that; keep this as the retention policy.
- You want a managed service with a dashboard. The library is the floor;
  a hosted option is separate and optional.
- You need multi-agent shared memory today. `toJSON`/`fromJSON` is there,
  but cross-node sync is on the [roadmap](./ROADMAP.md), not in 0.2.1.

**How it differs from a vector store:** a vector store answers "what is similar?"
This answers "what survives, for how long, and what is provably gone?"

## Install

### From npm — recommended

```bash
npm install tiered-decay-memory
```

Published on the official registry: https://www.npmjs.com/package/tiered-decay-memory
Zero dependencies, Node 18+.

If a regional mirror lags behind (wrong version resolved), pin the official
registry explicitly:

```bash
npm install tiered-decay-memory --registry=https://registry.npmjs.org
```

### From GitHub — same source, pinned

```bash
npm install github:JunYueZhiNeng/tiered-decay-memory
```

Pin an exact version:

```bash
npm install github:JunYueZhiNeng/tiered-decay-memory#v0.2.1
```

### From a CDN — no install

```js
import { ThreeSlotMemory } from 'https://cdn.jsdelivr.net/gh/JunYueZhiNeng/tiered-decay-memory@v0.2.1/src/index.js'
```

## Quickstart

```js
const { ThreeSlotMemory } = require('tiered-decay-memory')
const memory = new ThreeSlotMemory({ coreCapacity: 1000 })

memory.intake(10000, { content: 'User prefers short answers.' })
await memory.advance(1) // one tidal cycle (default: 1 day)

console.log(memory.summary())
console.log(memory.checkConservation())
```

Run the full example: `node examples/quickstart.js`. Real output:

```text
summary: {
  A: 3333, B: 6666, C: 1, coreItems: 1,
  intakeCumulative: 10000, extractedCumulative: 1,
  destroyedCumulative: 0, releasedCumulative: 0,
  compactionEvents: 0, overCapacity: false, tombstones: 0
}
conservation: { balanced: true, intake: 10000, accounted: 10000, residual: 0 }
restored balanced: true
search "short": [ 'User preference: keep replies short' ]
stats: { total: 2, hot: 1, cold: 0, pinned: 1 }
```

## Three-slot lifecycle

Default parameters: retention $r = 1/3$, removal $d = 2/3$, extraction
$\epsilon = 0.01\%$, max level 9.

- **Slot A (active)** — each cycle extracts $\epsilon$ first, then splits the
  rest by $d/r$: $2/3$ moves to B, $1/3$ stays.
- **Slot B (sediment)** — receives A's removed content, drops one level per
  cycle; recall difficulty is $1 - L/10$, and level 9 means physical destruction.
- **Slot C (core)** — bounded; overflow triggers compaction; current usage
  stays bounded while cumulative extraction grows linearly with time.

Key formulas:

$$E = \epsilon M,\quad X = d(M - E),\quad K = r(M - E),\quad E + X + K = M$$

$$f(k) = \big(r(1 - \epsilon)\big)^k,\qquad c(t) = \epsilon t$$

Conservation holds at all times ($I$ intake, $D$ destroyed, $P$ released by
compaction):

$$\sum I_t = A_t + \sum_L B_t(L) + C_t + D_t + P_t$$

The checker uses a float-aware tolerance (strict 1e-9 for small ledgers,
relative 1e-12 at scale) and always reports the raw residual.

## Compaction policy

The default `DedupCompactionPolicy` only merges identical content; if the core
is still over capacity afterwards, it marks `overCapacity` truthfully and keeps
the content. For semantic summarization, implement the port outside the library
and inject it:

```js
const { CompactionPolicy } = require('tiered-decay-memory')
class ModelCompactionPolicy extends CompactionPolicy {
  constructor(client) { super('model'); this.client = client }
  async compact({ coreItems, capacity, now }) {
    const merged = await this.client.summarize(coreItems)
    return { items: merged, reclaimed: 0, merged: 0, overCapacity: false }
  }
}
new ThreeSlotMemory({ coreCapacity: 1000, compactionPolicy: new ModelCompactionPolicy(client) })
```

## Classic two-tier API (v0.1, still supported)

For simple "hot settles to cold, cold decays, pin what matters" use cases:

```js
const { TieredMemory } = require('tiered-decay-memory')
const memory = new TieredMemory()
const id = memory.add('User preference: keep replies short')
memory.pin(id)
memory.tick()
const hits = memory.search('short')
```

- **Hot**: settles to cold after `hotMaxAgeMs` (default 30 days).
- **Cold**: drops one level per `decayIntervalMs` (default 7 days), 0–9, destroyed at 9.
- **Pinned**: via `PinPolicy` (`ManualPinPolicy`, `KeywordPinPolicy` built in); pinned items never decay.

## Clock injection (for tests)

```js
let now = 0
const memory = new ThreeSlotMemory({ clock: () => now })
memory.intake(10000)
now += 3 * 24 * 60 * 60 * 1000
await memory.tick(now) // exact time travel, no real waiting
```

## Serialization & persistence

```js
const data = memory.toJSON()
const restored = ThreeSlotMemory.fromJSON(data, { compactionPolicy, clock })
```

Serialized output is neutral data; encryption and storage belong to the layer
above. This library never touches keys or credentials.

## Benchmarks

Reproducible numbers (including an honest O(N) search limitation) live in
[BENCHMARK.md](./BENCHMARK.md); run `node bench/run.js` yourself. Headline:
365 tidal cycles over 3.65M memory units take ~10 ms on a modest cloud VM.

## Docs & project

- **Official spec archive (canonical, timestamped)**: https://shuangshengjiai.com/opensource/ — GitHub is the official mirror (Gitee planned).
- [Three-slot spec v0.2](./docs/SPEC-v0.2.md) (with a 2TB/day capacity appendix)
- [Tiered decay spec v0.1](./docs/SPEC.md)
- [ROADMAP](./ROADMAP.md) · [BENCHMARK](./BENCHMARK.md) · [CONTRIBUTING](./CONTRIBUTING.md)
- [SECURITY](./SECURITY.md) · [TRADEMARKS](./TRADEMARKS.md) · [NOTICE](./NOTICE)

## Hosted service (optional)

This library is open source and fully self-hostable. If you want a managed
platform instead (a memory-enabled AI open API), see
https://console.shuangshengjiai.com — an independent, optional, closed-source
service that does not limit this library in any way.

## License & trademarks

[Apache License 2.0](./LICENSE). Brand names and logos (SSJ, 双生纪/双行纪,
TwinAgent, the knot logo) are **not** covered by the license — see
[TRADEMARKS.md](./TRADEMARKS.md).
