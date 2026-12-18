'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')

const { TieredMemory, normalize, tokenize } = require('../src')

test('normalize：小写、折叠空白、去首尾', () => {
  assert.equal(normalize('  Hello   World  '), 'hello world')
  assert.equal(normalize(null), '')
})

test('tokenize：英文按词切分', () => {
  const tokens = tokenize('hello world 123')
  assert.ok(tokens.has('hello'))
  assert.ok(tokens.has('world'))
  assert.ok(tokens.has('123'))
})

test('tokenize：中文生成单字与相邻 bigram', () => {
  const tokens = tokenize('苹果')
  assert.ok(tokens.has('苹'))
  assert.ok(tokens.has('果'))
  assert.ok(tokens.has('苹果'))
})

test('search：完整子串命中并按相关度排序', () => {
  const mem = new TieredMemory({ hotMaxAgeMs: 100000, decayIntervalMs: 100000 })
  mem.add('我喜欢吃红苹果', { now: 0 })
  mem.add('今天买了水果', { now: 1 })

  const rows = mem.search('苹果')
  assert.equal(rows.length, 1)
  assert.equal(rows[0].content, '我喜欢吃红苹果')
})

test('search：pinned 命中获得加权，空查询返回空', () => {
  const mem = new TieredMemory({ hotMaxAgeMs: 100000, decayIntervalMs: 100000 })
  const normalId = mem.add('关于项目的讨论', { now: 0 })
  const pinnedId = mem.add('项目', { now: 1, pinned: true })

  const rows = mem.search('项目')
  assert.equal(rows[0].id, pinnedId)
  assert.ok(rows.some((r) => r.id === normalId))
  assert.deepEqual(mem.search(''), [])
})

test('search：topK 限制返回数量', () => {
  const mem = new TieredMemory({ hotMaxAgeMs: 100000, decayIntervalMs: 100000 })
  for (let i = 0; i < 5; i += 1) mem.add(`重复关键词第${i}条`, { now: i })
  assert.equal(mem.search('关键词', { topK: 3 }).length, 3)
})
