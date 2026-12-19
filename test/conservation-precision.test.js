// Regression: long-running ledgers must not fail conservation solely due to
// IEEE754 accumulation noise, while small ledgers stay strictly checked.
const test = require('node:test')
const assert = require('node:assert/strict')
const { ThreeSlotMemory } = require('..')

test('conservation tolerates float noise over 365 cycles at million scale', async () => {
  const memory = new ThreeSlotMemory({ coreCapacity: 1000 })
  for (let day = 0; day < 365; day += 1) {
    memory.intake(10000, { content: `day ${day}` })
    await memory.advance(1)
  }
  const check = memory.checkConservation()
  assert.equal(check.balanced, true)
  assert.ok(Math.abs(check.residual) <= check.intake * 1e-12)
})

test('conservation still detects a real imbalance', async () => {
  const memory = new ThreeSlotMemory({ coreCapacity: 1000 })
  memory.intake(10000, { content: 'x' })
  await memory.advance(1)
  // Tamper with the public audit counter: a real discrepancy must fail even
  // when it is small in relative terms.
  memory.intakeCumulative += 1
  const check = memory.checkConservation()
  assert.equal(check.balanced, false)
  assert.equal(check.residual, 1)
})
