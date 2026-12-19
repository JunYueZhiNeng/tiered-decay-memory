// Micro-benchmark. Numbers are machine-dependent; run it yourself:
//   node bench/run.js
// No warm-up tricks, no hidden caching: plain wall-clock timing.
const { ThreeSlotMemory, TieredMemory } = require('..')

function ms(start) {
  return Number(process.hrtime.bigint() - start) / 1e6
}

async function main() {
  const out = { node: process.version, platform: process.platform, arch: process.arch }

  // 1) Three-slot: 365 tidal cycles, one intake of 10,000 units per cycle.
  {
    const memory = new ThreeSlotMemory({ coreCapacity: 1000 })
    let start = process.hrtime.bigint()
    for (let day = 0; day < 365; day += 1) {
      memory.intake(10000, { content: `day ${day}` })
      await memory.advance(1)
    }
    out.threeSlot365CyclesMs = +ms(start).toFixed(1)
    out.threeSlotSummary = memory.summary()
    out.threeSlotConservation = memory.checkConservation()

    start = process.hrtime.bigint()
    const json = JSON.stringify(memory.toJSON())
    out.serializeMs = +ms(start).toFixed(2)
    out.serializedBytes = Buffer.byteLength(json)

    start = process.hrtime.bigint()
    ThreeSlotMemory.fromJSON(JSON.parse(json))
    out.deserializeMs = +ms(start).toFixed(2)
  }

  // 2) Classic store: 10,000 adds, then 1,000 keyword searches.
  {
    const classic = new TieredMemory()
    let start = process.hrtime.bigint()
    for (let i = 0; i < 10000; i += 1) {
      classic.add(`note ${i}: user preference number ${i % 50}`)
    }
    out.classic10kAddsMs = +ms(start).toFixed(1)

    start = process.hrtime.bigint()
    let hits = 0
    for (let i = 0; i < 1000; i += 1) hits += classic.search('preference 7').length
    out.classic1kSearchesMs = +ms(start).toFixed(1)
    out.classicSearchHits = hits
  }

  console.log(JSON.stringify(out, null, 2))
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
