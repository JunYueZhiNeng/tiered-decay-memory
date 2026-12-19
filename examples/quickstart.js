// Quickstart: three-slot memory lifecycle + classic two-tier API.
// Run: node examples/quickstart.js
const { ThreeSlotMemory, TieredMemory } = require('..')

async function main() {
  // --- Three-slot model: active -> sediment -> core ---
  const memory = new ThreeSlotMemory({ coreCapacity: 1000 })

  memory.intake(10000, { content: 'User prefers short answers.' })
  await memory.advance(1) // one tidal cycle (default: 1 day)

  console.log('summary:', memory.summary())
  console.log('conservation:', memory.checkConservation())

  // Serialization round-trip: persist anywhere, restore later.
  const restored = ThreeSlotMemory.fromJSON(memory.toJSON())
  console.log('restored balanced:', restored.checkConservation().balanced)

  // --- Classic two-tier model: hot -> cold, with pinning ---
  const classic = new TieredMemory()
  const id = classic.add('User preference: keep replies short')
  classic.pin(id) // pinned items never decay
  classic.add('One-off small talk')
  classic.tick()

  console.log('search "short":', classic.search('short').map((hit) => hit.item?.content ?? hit.content ?? hit))
  console.log('stats:', classic.stats())
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
