'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')

const { ManualPinPolicy, KeywordPinPolicy } = require('../src')

test('ManualPinPolicy：默认空，pin/unpin 后 choosePins 反映集合', async () => {
  const policy = new ManualPinPolicy()
  assert.deepEqual(await policy.choosePins(), [])
  policy.pin(3)
  policy.pin(5)
  policy.unpin(3)
  assert.deepEqual(await policy.choosePins(), [5])
})

test('ManualPinPolicy：初始 id 与空值校验', () => {
  const policy = new ManualPinPolicy([1, 2])
  assert.throws(() => policy.pin(''), /id 不能为空/)
})

test('KeywordPinPolicy：命中任一关键词即返回对应 id', async () => {
  const policy = new KeywordPinPolicy(['密码', '生日'])
  const candidates = [
    { id: 1, content: '今天聊了天气' },
    { id: 2, content: '她的生日是明天' },
    { id: 3, content: '记下了账号密码' }
  ]
  const ids = await policy.choosePins({ candidates })
  assert.deepEqual(ids.sort(), [2, 3])
})

test('KeywordPinPolicy：默认忽略大小写，可关闭', () => {
  const ci = new KeywordPinPolicy(['API'])
  assert.equal(ci.matches('调用 api 接口'), true)

  const cs = new KeywordPinPolicy(['API'], { caseInsensitive: false })
  assert.equal(cs.matches('调用 api 接口'), false)
  assert.equal(cs.matches('调用 API 接口'), true)
})

test('KeywordPinPolicy：无 candidates 时返回空，非法构造抛错', async () => {
  const policy = new KeywordPinPolicy(['x'])
  assert.deepEqual(await policy.choosePins({}), [])
  assert.throws(() => new KeywordPinPolicy([]), /keywords 必须是非空数组/)
})
