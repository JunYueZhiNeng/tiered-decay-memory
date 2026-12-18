'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')

const {
  ThreeSlotMemory,
  CompactionPolicy,
  DedupCompactionPolicy,
  tidalSplit,
  survivingFraction,
  recallEase,
  recallDecay,
  linearExtractionRate
} = require('../src')

function make(overrides = {}) {
  return new ThreeSlotMemory({ clock: () => 0, ...overrides })
}

test('纯函数：tidalSplit 严格守恒（萃取+移B+保留=总量）', () => {
  const p = { extractRate: 1e-4, removeRatio: 2 / 3, retainRatio: 1 / 3 }
  const r = tidalSplit(10000, p)
  assert.ok(Math.abs(r.extracted + r.toB + r.retained - 10000) < 1e-9)
  assert.equal(r.extracted, 1)
  assert.equal(r.toB, 6666)
  assert.equal(r.retained, 3333)
})

test('纯函数：survivingFraction 随周期几何下降，recallEase 随等级下降', () => {
  const p = { extractRate: 1e-4, retainRatio: 1 / 3 }
  assert.ok(survivingFraction(1, p) < survivingFraction(0, p))
  assert.ok(Math.abs(recallEase(1, 9) - 0.9) < 1e-12)
  assert.ok(Math.abs(recallEase(9, 9) - 0.1) < 1e-12)
  assert.ok(Math.abs(linearExtractionRate(9900, 1e-4) - 0.99) < 1e-12)
})

test('intake：非法数量与非法内容必须拒绝', () => {
  const m = make()
  assert.throws(() => m.intake(0), /amount 必须是正数/)
  assert.throws(() => m.intake(-5), /amount 必须是正数/)
  assert.throws(() => m.intake(NaN), /amount 必须是正数/)
  assert.throws(() => m.intake(10, { content: '  ' }), /content 必须是非空字符串/)
})

test('构造：比例不自洽、非法压缩策略/时钟必须拒绝', () => {
  assert.throws(() => new ThreeSlotMemory({ retainRatio: 0.5 }), /retainRatio \+ removeRatio/)
  assert.throws(() => new ThreeSlotMemory({ compactionPolicy: {} }), /CompactionPolicy 的实例/)
  assert.throws(() => new ThreeSlotMemory({ clock: 1 }), /clock 必须是函数/)
})

test('单周期：10000 一批按 0.01% 萃取、66% 移 B、33% 留 A', async () => {
  const m = make()
  m.intake(10000)
  const s = await m.advance(1)
  assert.equal(s.A, 3333)
  assert.equal(s.B, 6666)
  assert.equal(s.C, 1)
  assert.equal(s.extractedCumulative, 1)
})

test('多周期：A 中留存逐周期几何风化，无新流入', async () => {
  const m = make()
  m.intake(10000)
  await m.advance(1)
  const a1 = m.A
  await m.advance(1)
  const a2 = m.A
  assert.ok(a2 < a1)
  assert.ok(m.checkConservation().balanced)
})

test('B 槽九级时间风化：到第 9 级后物理销毁', async () => {
  const m = make()
  m.intake(10000)
  await m.advance(12) // 足够多周期让最早进入 B 的内容走完 9 级并销毁
  assert.ok(m.destroyedCumulative > 0)
  assert.ok(m.checkConservation().balanced)
})

test('有内容萃取生成核心条目，且核心占用有界、超容量触发压缩', async () => {
  const m = make({ coreCapacity: 1.5 })
  m.intake(10000, { content: '同一件事' })
  await m.advance(1)
  assert.equal(m.coreItems.length, 1)
  assert.equal(m.compactionEvents, 0) // C=1 未超 1.5

  m.intake(10000, { content: '同一件事' })
  await m.advance(1)
  assert.equal(m.compactionEvents, 1)
  assert.equal(m.coreItems.length, 1) // 重复内容去重合并
  assert.ok(m.releasedCumulative > 0)
  assert.ok(m.checkConservation().balanced)
})

test('默认策略 fail-closed：不同核心不被静默删除，超容量如实标记', async () => {
  const m = make({ coreCapacity: 0.5 })
  m.intake(10000, { content: '独特记忆甲' })
  await m.advance(1)
  assert.equal(m.overCapacity, true)
  assert.equal(m.coreItems.length, 1) // 内容保留，未被丢弃
})

test('自定义 CompactionPolicy 可注入并被调用', async () => {
  let called = 0
  class CustomPolicy extends CompactionPolicy {
    constructor() { super('custom') }
    async compact(ctx) {
      called += 1
      return { items: ctx.coreItems, reclaimed: 0, merged: 0, overCapacity: false }
    }
  }
  const m = make({ coreCapacity: 0.5, compactionPolicy: new CustomPolicy() })
  m.intake(10000, { content: 'x' })
  await m.advance(1)
  assert.equal(called, 1)
})

test('CompactionPolicy 基类方法直接调用必须抛错，返回值校验', async () => {
  const base = new CompactionPolicy('base')
  await assert.rejects(() => base.compact({}), /子类必须实现/)
  assert.throws(() => CompactionPolicy.normalizeResult({}), /items 数组/)
})

test('recallDecay：指数可回忆度随等级下降，非法 rho 拒绝', () => {
  assert.ok(recallDecay(2, 0.5) < recallDecay(1, 0.5))
  assert.equal(recallDecay(0, 0.5), 1)
  assert.equal(recallDecay(2, 0.5, 100), 25)
  assert.throws(() => recallDecay(1, 1.2), /rho 必须在/)
})

test('灭账存根：9 级销毁只留时间/等级/量，不存内容，且只加不减', async () => {
  const m = make()
  m.intake(10000, { content: '会被风化的事' })
  await m.advance(12)
  assert.ok(m.destructionStubs.length > 0)
  for (const stub of m.destructionStubs) {
    assert.equal(stub.content, undefined)
    assert.equal(stub.level, 9)
  }
  assert.equal(m.summary().tombstones, m.destructionStubs.length)
})

test('addHashTombstone：已知标识只留哈希存根，非法标识拒绝', () => {
  const m = make()
  m.addHashTombstone('memory-id-7')
  const stub = m.destructionStubs[0]
  assert.equal(stub.hash !== undefined, true)
  assert.equal(stub.content, undefined)
  assert.throws(() => m.addHashTombstone(''), /identifier 必须非空/)
})

test('灭账存根随 toJSON/fromJSON 完整保留', async () => {
  const m = make()
  m.addHashTombstone('abc')
  const restored = ThreeSlotMemory.fromJSON(JSON.parse(JSON.stringify(m.toJSON())))
  assert.equal(restored.destructionStubs.length, 1)
})

test('toJSON/fromJSON：序列化往返后状态与守恒一致', async () => {
  const m = make()
  m.intake(10000, { content: '关键' })
  await m.advance(2)
  const json = JSON.stringify(m.toJSON())
  const restored = ThreeSlotMemory.fromJSON(JSON.parse(json))
  assert.deepEqual(restored.summary(), m.summary())
  assert.equal(restored.checkConservation().balanced, true)
})

test('tick：基于时钟按已过去的整周期推进', async () => {
  const DAY = 24 * 60 * 60 * 1000
  let now = 0
  const m = new ThreeSlotMemory({ clock: () => now })
  m.intake(10000)
  now = DAY * 3
  const s = await m.tick(now)
  assert.equal(s.A > 0 && s.B > 0, true)
  assert.equal(m.lastTickAt, now)
})
