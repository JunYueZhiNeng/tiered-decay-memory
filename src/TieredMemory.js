'use strict'

const { ManualPinPolicy } = require('./pins/ManualPinPolicy')
const { PinPolicy } = require('./pins/PinPolicy')
const { normalize, tokenize } = require('./search/tokenizer')

/**
 * TieredMemory —— 分级时间衰减记忆库（零依赖、确定性、可注入决策与时钟）。
 *
 * 记忆分层与生命周期：
 * - hot（热层）：新记忆默认进入，清晰但易逝；存活超过 hotMaxAgeMs 后沉淀到 cold。
 * - cold（冷层）：每经过 decayIntervalMs 衰减一级（level 0 -> 9）；达到 MAX_LEVEL 后物理删除。
 * - pinned（钉住）：被 pin 的记忆不参与衰减、不会被删除，用于长期保留的关键内容。
 *
 * 本类只包含确定性规则，不直接调用任何模型；"哪些内容应被 pin"由注入的 PinPolicy 决定。
 * 因此更换底层模型或决策实现时，记忆的衰减规律保持不变。
 */

const MAX_LEVEL = 9
const DAY_MS = 24 * 60 * 60 * 1000
const DEFAULT_HOT_MAX_AGE_MS = 30 * DAY_MS   // hot -> cold：默认 30 天
const DEFAULT_DECAY_INTERVAL_MS = 7 * DAY_MS // cold 每级：默认 7 天

class TieredMemory {
  /**
   * @param {object} [options]
   * @param {number} [options.hotMaxAgeMs] hot 沉淀到 cold 的年龄阈值
   * @param {number} [options.decayIntervalMs] cold 每衰减一级的时间间隔
   * @param {import('./pins/PinPolicy').PinPolicy} [options.pinPolicy] 保留决策实现
   * @param {() => number} [options.clock] 时钟函数，默认 Date.now
   */
  constructor(options = {}) {
    this.hotMaxAgeMs = options.hotMaxAgeMs || DEFAULT_HOT_MAX_AGE_MS
    this.decayIntervalMs = options.decayIntervalMs || DEFAULT_DECAY_INTERVAL_MS

    if (options.pinPolicy !== undefined && !(options.pinPolicy instanceof PinPolicy)) {
      throw new Error('TieredMemory: pinPolicy 必须是 PinPolicy 的实例')
    }
    this._pinPolicy = options.pinPolicy || new ManualPinPolicy()

    if (options.clock !== undefined && typeof options.clock !== 'function') {
      throw new Error('TieredMemory: clock 必须是函数')
    }
    this._clock = options.clock || (() => Date.now())

    this._nextId = 1
    /** @type {Map<number, object>} */
    this._items = new Map()
    this.lastTickAt = null
  }

  /**
   * 新增一条记忆，默认进入 hot、level 0。
   * @param {string} content
   * @param {{ pinned?: boolean, now?: number }} [opts]
   * @returns {number} 记忆 id
   */
  add(content, opts = {}) {
    if (typeof content !== 'string' || content.trim() === '') {
      throw new Error('TieredMemory.add: content 必须是非空字符串')
    }
    const now = opts.now ?? this._clock()
    const id = this._nextId++
    this._items.set(id, {
      id,
      tier: 'hot',
      content: content.trim(),
      level: 0,
      pinned: !!opts.pinned,
      createdAt: now,
      lastDecayAt: now
    })
    return id
  }

  /**
   * 取一条记忆的浅拷贝。
   * @param {number} id
   * @returns {object|undefined}
   */
  get(id) {
    const item = this._items.get(id)
    return item ? { ...item } : undefined
  }

  /**
   * 钉住一条记忆；钉住后不再衰减、不会被删除。
   * @param {number} id
   */
  pin(id) {
    const item = this._items.get(id)
    if (!item) throw new Error(`TieredMemory.pin: 记忆不存在 id=${id}`)
    item.pinned = true
  }

  /**
   * 取消钉住；记忆重新进入正常衰减流程。
   * @param {number} id
   */
  unpin(id) {
    const item = this._items.get(id)
    if (!item) throw new Error(`TieredMemory.unpin: 记忆不存在 id=${id}`)
    item.pinned = false
  }

  /**
   * 执行一轮时间衰减。幂等：是否变化由时间差决定，可安全重复调用。
   * @param {number} [now]
   * @returns {{ promoted:number, decayed:number, forgotten:number }}
   */
  tick(now = this._clock()) {
    const result = { promoted: 0, decayed: 0, forgotten: 0 }

    for (const item of Array.from(this._items.values())) {
      if (item.pinned) continue

      if (item.tier === 'hot' && now - item.createdAt >= this.hotMaxAgeMs) {
        item.tier = 'cold'
        item.level = Math.min(MAX_LEVEL, item.level + 1)
        item.lastDecayAt = now
        result.promoted += 1
      } else if (item.tier === 'cold' && now - item.lastDecayAt >= this.decayIntervalMs) {
        item.level = Math.min(MAX_LEVEL, item.level + 1)
        item.lastDecayAt = now
        result.decayed += 1
      }

      if (!item.pinned && item.level >= MAX_LEVEL) {
        this._items.delete(item.id)
        result.forgotten += 1
      }
    }

    this.lastTickAt = now
    return result
  }

  /**
   * 一轮完整整理：先通过注入的策略决定 pin 哪些，再执行时间衰减。
   * @param {object} [turn] 本轮上下文（如对话），原样传给 pinPolicy
   * @param {number} [now]
   * @returns {Promise<{ pinnedIds:number[], promoted:number, decayed:number, forgotten:number }>}
   */
  async consolidate(turn = {}, now = this._clock()) {
    const candidates = Array.from(this._items.values()).map((i) => ({ id: i.id, content: i.content }))
    const memoryIds = candidates.map((c) => c.id)

    const rawIds = await this._pinPolicy.choosePins({ memoryIds, candidates, turn, now })
    const pinnedIds = []
    for (const id of PinPolicy.normalizeResult(rawIds)) {
      if (this._items.has(id) && !this._items.get(id).pinned) {
        this.pin(id)
        pinnedIds.push(id)
      }
    }

    const decay = this.tick(now)
    return { pinnedIds, ...decay }
  }

  /**
   * 召回最近记忆，按创建时间倒序。
   * @param {number} [limit]
   * @returns {Array<object>}
   */
  recall(limit = 20) {
    return Array.from(this._items.values())
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit)
      .map((i) => ({ ...i }))
  }

  /**
   * 取所有被 pin 的记忆，按创建时间升序。
   * @returns {Array<object>}
   */
  pinned() {
    return Array.from(this._items.values())
      .filter((i) => i.pinned)
      .sort((a, b) => a.createdAt - b.createdAt)
      .map((i) => ({ ...i }))
  }

  /**
   * 本地确定性检索：按 token 与子串打分，不依赖模型或网络。
   * @param {string} query
   * @param {{ topK?: number }} [opts]
   * @returns {Array<object>}
   */
  search(query, opts = {}) {
    const topK = opts.topK || 10
    const q = normalize(query)
    if (!q) return []

    const tokens = tokenize(q)
    if (tokens.size === 0) return []
    const hasLong = Array.from(tokens).some((t) => t.length >= 2)

    const scored = []
    for (const item of this._items.values()) {
      const content = normalize(item.content)
      let score = 0

      if (q.length >= 2 && content.includes(q)) score += 5

      for (const tok of tokens) {
        if (hasLong && tok.length === 1 && /[一-龥]/.test(tok)) continue
        if (content.includes(tok)) score += tok.length
      }
      if (score === 0) continue

      if (item.pinned) score += 2
      scored.push({ item, score })
    }

    return scored
      .sort((a, b) => (b.score - a.score) || (b.item.createdAt - a.item.createdAt))
      .slice(0, topK)
      .map(({ item, score }) => ({ ...item, score }))
  }

  /**
   * 统计信息，用于监控与审计。
   * @returns {{ total:number, hot:number, cold:number, pinned:number }}
   */
  stats() {
    let hot = 0
    let cold = 0
    let pinnedCount = 0
    for (const i of this._items.values()) {
      if (i.pinned) pinnedCount += 1
      else if (i.tier === 'hot') hot += 1
      else cold += 1
    }
    return { total: this._items.size, hot, cold, pinned: pinnedCount }
  }

  /**
   * 序列化；内容可由上层加密后再写入，本层不碰密钥。
   * @returns {object}
   */
  toJSON() {
    return {
      version: 1,
      hotMaxAgeMs: this.hotMaxAgeMs,
      decayIntervalMs: this.decayIntervalMs,
      nextId: this._nextId,
      lastTickAt: this.lastTickAt,
      items: Array.from(this._items.values())
    }
  }

  /**
   * 从序列化数据恢复；pinPolicy 与 clock 可重新注入。
   * @param {object} data
   * @param {object} [options]
   * @returns {TieredMemory}
   */
  static fromJSON(data, options = {}) {
    if (!data || !Array.isArray(data.items)) {
      throw new Error('TieredMemory.fromJSON: 数据非法')
    }
    const memory = new TieredMemory({
      hotMaxAgeMs: data.hotMaxAgeMs,
      decayIntervalMs: data.decayIntervalMs,
      ...options
    })
    memory._nextId = data.nextId || 1
    memory.lastTickAt = data.lastTickAt || null
    for (const it of data.items) {
      memory._items.set(it.id, { ...it })
    }
    return memory
  }
}

TieredMemory.MAX_LEVEL = MAX_LEVEL
module.exports = { TieredMemory, MAX_LEVEL, DEFAULT_HOT_MAX_AGE_MS, DEFAULT_DECAY_INTERVAL_MS }
