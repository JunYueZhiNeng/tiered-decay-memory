'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')

const {
  TieredMemory,
  ManualPinPolicy,
  KeywordPinPolicy,
  PinPolicy
} = require('../src')

function makeMemory(overrides = {}) {
  return new TieredMemory({
    hotMaxAgeMs: 1000,
    decayIntervalMs: 500,
    ...overrides
  })
}

test('add：新记忆默认进入 hot、level 0，并返回自增 id', () => {
  const mem = makeMemory()
  const id1 = mem.add('第一条', { now: 0 })
  const id2 = mem.add('第二条', { now: 1 })
  assert.equal(id1, 1)
  assert.equal(id2, 2)

  const item = mem.get(id1)
  assert.equal(item.tier, 'hot')
  assert.equal(item.level, 0)
  assert.equal(item.pinned, false)
  assert.equal(item.createdAt, 0)
})

test('add：空内容或非字符串必须抛错', () => {
  const mem = makeMemory()
  assert.throws(() => mem.add('   '), /content 必须是非空字符串/)
  assert.throws(() => mem.add(123), /content 必须是非空字符串/)
  assert.throws(() => mem.add(null), /content 必须是非空字符串/)
})

test('构造：非法 pinPolicy / clock 必须拒绝', () => {
  assert.throws(() => new TieredMemory({ pinPolicy: {} }), /PinPolicy 的实例/)
  assert.throws(() => new TieredMemory({ clock: 1 }), /clock 必须是函数/)
})

test('pin/unpin：钉住后可取消，作用于存在的 id', () => {
  const mem = makeMemory()
  const id = mem.add('x', { now: 0 })
  mem.pin(id)
  assert.equal(mem.get(id).pinned, true)
  mem.unpin(id)
  assert.equal(mem.get(id).pinned, false)
  assert.throws(() => mem.pin(999), /记忆不存在/)
})

test('tick：hot 到期沉淀到 cold 并升一级，未到期不变', () => {
  const mem = makeMemory()
  const id = mem.add('x', { now: 0 })

  assert.deepEqual(mem.tick(999), { promoted: 0, decayed: 0, forgotten: 0 })
  assert.equal(mem.get(id).tier, 'hot')

  const r = mem.tick(1000)
  assert.equal(r.promoted, 1)
  const item = mem.get(id)
  assert.equal(item.tier, 'cold')
  assert.equal(item.level, 1)
  assert.equal(item.lastDecayAt, 1000)
})

test('tick：cold 逐级衰减，达到最高级后物理删除', () => {
  const mem = makeMemory()
  const id = mem.add('x', { now: 0 })
  mem.tick(1000) // promote -> cold level 1

  // 每经过 500ms 升一级：2..8
  let t = 1000
  for (let level = 2; level <= 8; level += 1) {
    t += 500
    const r = mem.tick(t)
    assert.equal(r.decayed, 1, `level ${level} 应衰减`)
    assert.equal(mem.get(id).level, level)
  }

  // 下一次升到 9，触发删除
  t += 500
  const r = mem.tick(t)
  assert.equal(r.forgotten, 1)
  assert.equal(mem.get(id), undefined)
})

test('tick：pinned 记忆永不衰减、永不删除', () => {
  const mem = makeMemory()
  const id = mem.add('关键', { now: 0, pinned: true })
  mem.tick(100000)
  const item = mem.get(id)
  assert.ok(item)
  assert.equal(item.tier, 'hot')
  assert.equal(item.level, 0)
  assert.equal(item.pinned, true)
})

test('recall：按创建时间倒序并受 limit 限制', () => {
  const mem = makeMemory()
  mem.add('a', { now: 10 })
  mem.add('b', { now: 20 })
  mem.add('c', { now: 30 })
  const rows = mem.recall(2)
  assert.equal(rows.length, 2)
  assert.equal(rows[0].content, 'c')
  assert.equal(rows[1].content, 'b')
})

test('pinned：返回所有钉住项，按创建时间升序', () => {
  const mem = makeMemory()
  const a = mem.add('a', { now: 1, pinned: true })
  mem.add('b', { now: 2 })
  const c = mem.add('c', { now: 3, pinned: true })
  const rows = mem.pinned()
  assert.deepEqual(rows.map((i) => i.id), [a, c])
})

test('stats：正确统计各层与钉住数量', () => {
  const mem = makeMemory()
  mem.add('hot1', { now: 500 })
  mem.add('pin1', { now: 0, pinned: true })
  const coldId = mem.add('soon', { now: 0 })
  mem.tick(1000)
  assert.equal(mem.get(coldId).tier, 'cold')
  assert.equal(mem.get(1).tier, 'hot') // 年龄仅 500，未到沉淀阈值
  assert.deepEqual(mem.stats(), { total: 3, hot: 1, cold: 1, pinned: 1 })
})

test('toJSON/fromJSON：序列化往返后状态一致', () => {
  const mem = makeMemory()
  mem.add('普通', { now: 0 })
  mem.add('关键', { now: 0, pinned: true })
  mem.tick(1000)

  const json = JSON.stringify(mem.toJSON())
  const restored = TieredMemory.fromJSON(JSON.parse(json))
  assert.deepEqual(restored.stats(), mem.stats())
  assert.equal(restored.get(2).content, '关键')
})

test('consolidate：KeywordPinPolicy 命中的记忆被 pin，且随后执行衰减', async () => {
  const policy = new KeywordPinPolicy(['重要'])
  const mem = makeMemory({ pinPolicy: policy })
  mem.add('一条普通记录', { now: 0 })
  const importantId = mem.add('这是重要的事情', { now: 0 })

  const r = await mem.consolidate({ userText: 'x' }, 1000)
  assert.ok(r.pinnedIds.includes(importantId))
  assert.equal(mem.get(importantId).pinned, true)
  // 普通记录在 1000ms 时被 promote
  assert.equal(r.promoted, 1)
})

test('consolidate：ManualPinPolicy 中预先钉住的 id 被保留', async () => {
  const policy = new ManualPinPolicy()
  const mem = makeMemory({ pinPolicy: policy })
  const id = mem.add('手动关键', { now: 0 })
  policy.pin(id)

  const r = await mem.consolidate({}, 1000)
  assert.deepEqual(r.pinnedIds, [id])
  assert.equal(mem.get(id).pinned, true)
})

test('自定义 PinPolicy：基类方法直接调用必须抛错，返回非数组被拒绝', async () => {
  const base = new PinPolicy('base')
  await assert.rejects(() => base.choosePins({}), /子类必须实现/)
  assert.throws(() => PinPolicy.normalizeResult('nope'), /必须返回数组/)
  assert.deepEqual(PinPolicy.normalizeResult([1, null, 2]), [1, 2])
})
