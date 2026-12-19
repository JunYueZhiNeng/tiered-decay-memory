'use strict'

const { CompactionPolicy } = require('./CompactionPolicy')
const { DedupCompactionPolicy } = require('./DedupCompactionPolicy')

const DAY_MS = 24 * 60 * 60 * 1000

const DEFAULTS = {
  retainRatio: 1 / 3,      // 每周期 A 保留比例（33.33%）
  removeRatio: 2 / 3,      // 每周期 A 移到 B 的比例（66.67%）
  extractRate: 1 / 10000,  // 每周期萃取率 0.01%
  maxLevel: 9,             // B 槽降级等级
  tidalIntervalMs: DAY_MS, // A 潮汐周期（默认 1 天）
  degradeIntervalMs: DAY_MS, // B 每级时间（默认 1 天）
  coreCapacity: Infinity   // C 槽容量上界（有界核心）
}

/**
 * 单次潮汐拆分（纯函数）。
 * 先按 extractRate 萃取，再把剩余按 remove/retain 拆分，严格守恒。
 * @param {number} amount
 * @param {object} p
 */
function tidalSplit(amount, p) {
  const extracted = p.extractRate * amount
  const rest = amount - extracted
  const toB = p.removeRatio * rest
  const retained = p.retainRatio * rest
  return { extracted, toB, retained }
}

/**
 * 一批记忆在 A 中存活 k 个周期后的比例（几何风化）。
 * @param {number} k
 * @param {object} p
 */
function survivingFraction(k, p) {
  return Math.pow(p.retainRatio * (1 - p.extractRate), k)
}

/**
 * B 槽某等级的召回难易度：等级越高越难想起。
 * @param {number} level
 * @param {number} maxLevel
 */
function recallEase(level, maxLevel) {
  return 1 - level / (maxLevel + 1)
}

/**
 * B 槽指数可回忆度（隐月式）：R(L)=base·rho^L，0<rho<1。
 * 隐月式：如月亮被乌云渐次遮蔽，删除并非瞬间发生，而是可回忆度随时间指数风化、先降级再销毁。
 * 比线性更贴近真实记忆的指数风化；与 recallEase 并存，按场景选择。
 * @param {number} level
 * @param {number} rho
 * @param {number} [base]
 */
function recallDecay(level, rho, base = 1) {
  if (!(rho > 0 && rho < 1)) {
    throw new Error('recallDecay: rho 必须在 (0,1)')
  }
  return base * Math.pow(rho, level)
}

/**
 * 确定性字符串哈希（FNV-1a 32 位，零依赖），用于灭账存根，不存内容。
 * @param {string} str
 */
function fnv1a(str) {
  let h = 0x811c9dc5
  const s = String(str)
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

/**
 * 线性累计萃取率（审计口径）：extractRate × 周期数。
 * @param {number} cycles
 * @param {number} extractRate
 */
function linearExtractionRate(cycles, extractRate) {
  return extractRate * cycles
}

class ThreeSlotMemory {
  /**
   * @param {object} [options]
   */
  constructor(options = {}) {
    this.retainRatio = options.retainRatio ?? DEFAULTS.retainRatio
    this.removeRatio = options.removeRatio ?? DEFAULTS.removeRatio
    this.extractRate = options.extractRate ?? DEFAULTS.extractRate
    this.maxLevel = options.maxLevel ?? DEFAULTS.maxLevel
    this.tidalIntervalMs = options.tidalIntervalMs ?? DEFAULTS.tidalIntervalMs
    this.degradeIntervalMs = options.degradeIntervalMs ?? DEFAULTS.degradeIntervalMs
    this.coreCapacity = options.coreCapacity ?? DEFAULTS.coreCapacity

    if (Math.abs(this.retainRatio + this.removeRatio - 1) > 1e-9) {
      throw new Error('ThreeSlotMemory: retainRatio + removeRatio 必须等于 1')
    }
    if (this.extractRate < 0 || this.extractRate > 1) {
      throw new Error('ThreeSlotMemory: extractRate 必须在 [0,1]')
    }

    if (options.compactionPolicy !== undefined && !(options.compactionPolicy instanceof CompactionPolicy)) {
      throw new Error('ThreeSlotMemory: compactionPolicy 必须是 CompactionPolicy 的实例')
    }
    this.compactionPolicy = options.compactionPolicy || new DedupCompactionPolicy()

    if (options.clock !== undefined && typeof options.clock !== 'function') {
      throw new Error('ThreeSlotMemory: clock 必须是函数')
    }
    this._clock = options.clock || (() => Date.now())
    this.originAt = this._clock()

    // 量化状态
    this._A = 0
    this._B = new Array(this.maxLevel + 1).fill(0)
    this._coreUnbacked = 0
    this.coreItems = []
    this._queue = []
    this._nextCoreId = 1

    // 只加不减的审计计数
    this.intakeCumulative = 0
    this.extractedCumulative = 0
    this.destroyedCumulative = 0
    this.releasedCumulative = 0
    this.compactionEvents = 0
    this.overCapacity = false
    /** @type {Array<{ts:number, level:number, amount?:number, hash?:string}>} 灭账存根（只加不减，不存内容） */
    this.tombstones = []
    this.lastTickAt = null
  }

  /** A 槽当前量 */
  get A() {
    return this._A
  }

  /** B 槽各等级量（副本） */
  get B() {
    return [...this._B]
  }

  /** C 槽当前占用 = 有内容核心 + 无内容萃取 */
  get C() {
    return this._coreItemSize() + this._coreUnbacked
  }

  _coreItemSize() {
    return this.coreItems.reduce((acc, it) => acc + (Number(it.size) || 0), 0)
  }

  /** 灭账存根（副本），只加不减 */
  get destructionStubs() {
    return this.tombstones.map((t) => ({ ...t }))
  }

  /**
   * 为已知标识的永久销毁补一条哈希存根（内容不入库，只留哈希）。
   * @param {string|number} identifier
   * @param {number} [now]
   */
  addHashTombstone(identifier, now = this._clock()) {
    if (identifier === null || identifier === undefined || String(identifier).trim() === '') {
      throw new Error('ThreeSlotMemory.addHashTombstone: identifier 必须非空')
    }
    this.tombstones.push({ ts: now, level: this.maxLevel, hash: fnv1a(String(identifier)) })
    return this
  }

  /**
   * 进入一批记忆（可带内容与尺寸）。
   * @param {number} amount
   * @param {{ content?: string }} [opts]
   */
  intake(amount, opts = {}) {
    const value = Number(amount)
    if (!Number.isFinite(value) || value <= 0) {
      throw new Error('ThreeSlotMemory.intake: amount 必须是正数')
    }
    if (opts.content !== undefined && (typeof opts.content !== 'string' || opts.content.trim() === '')) {
      throw new Error('ThreeSlotMemory.intake: content 必须是非空字符串')
    }
    this._queue.push({ amount: value, content: opts.content })
    this.intakeCumulative += value
    return this
  }

  /**
   * 推进若干个潮汐周期（确定性，便于测试）。
   * @param {number} cycles
   * @param {number} [now]
   */
  async advance(cycles, now = this._clock()) {
    const steps = Math.max(0, Math.floor(cycles))
    const degradePerTidal = Math.max(1, Math.round(this.tidalIntervalMs / this.degradeIntervalMs))

    for (let s = 0; s < steps; s += 1) {
      // 1. 新队列并入 A
      let queuedAmount = 0
      for (const b of this._queue) {
        queuedAmount += b.amount
      }
      this._A += queuedAmount

      // 2. 对整个 A 做潮汐拆分
      const split = tidalSplit(this._A, this)
      this.extractedCumulative += split.extracted

      // 有内容的萃取生成核心条目
      for (const b of this._queue) {
        if (b.content) {
          const size = this.extractRate * b.amount
          this.coreItems.push({ id: this._nextCoreId++, content: b.content.trim(), size })
        }
      }
      // 无内容（含历史留存再萃取）部分
      const backedExtracted = this._queue.reduce((acc, b) => acc + (b.content ? this.extractRate * b.amount : 0), 0)
      this._coreUnbacked += split.extracted - backedExtracted

      this._A = split.retained

      // 3. B 先按时间风化，再接收新移入
      for (let d = 0; d < degradePerTidal; d += 1) {
        const dying = this._B[this.maxLevel]
        this.destroyedCumulative += dying
        if (dying > 0) {
          // 灭账存根：只留时间、等级与销毁量，不存任何内容。
          this.tombstones.push({ ts: now, level: this.maxLevel, amount: dying })
        }
        for (let L = this.maxLevel; L >= 1; L -= 1) {
          this._B[L] = this._B[L - 1]
        }
        this._B[0] = 0
      }
      this._B[0] += split.toB

      this._queue = []

      // 4. 有界核心：超容量触发压缩
      if (Number.isFinite(this.coreCapacity) && this.C > this.coreCapacity) {
        const result = await this.compactionPolicy.compact({
          coreItems: this.coreItems,
          capacity: this.coreCapacity,
          now
        })
        const before = this._coreItemSize()
        this.coreItems = result.items
        const after = this._coreItemSize()
        const reclaimed = before - after
        this.releasedCumulative += reclaimed
        this.compactionEvents += 1
        this.overCapacity = result.overCapacity
      }
    }
    return this.summary()
  }

  /**
   * 基于时钟推进（计算已过去的整周期数）。
   * @param {number} [now]
   */
  async tick(now = this._clock()) {
    const baseline = this.lastTickAt === null ? this.originAt : this.lastTickAt
    const elapsed = Math.max(0, Math.floor((now - baseline) / this.tidalIntervalMs))
    const out = await this.advance(elapsed, now)
    this.lastTickAt = now
    return out
  }

  /**
   * 质量守恒校验：流入 = A + B + C + 已销毁 + 压缩释放。
   * @returns {{ balanced: boolean, intake: number, accounted: number, residual: number }}
   */
  checkConservation() {
    const bSum = this._B.reduce((a, x) => a + x, 0)
    const accounted = this._A + bSum + this.C + this.destroyedCumulative + this.releasedCumulative
    const residual = this.intakeCumulative - accounted
    // Float-aware tolerance: keep the strict 1e-9 bound for small ledgers,
    // but scale with throughput so long-running ledgers are not failed by
    // IEEE754 accumulation noise alone. The raw residual is always reported.
    const tolerance = Math.max(1e-9, Math.abs(this.intakeCumulative) * 1e-12)
    return {
      balanced: Math.abs(residual) <= tolerance,
      intake: this.intakeCumulative,
      accounted,
      residual
    }
  }

  /**
   * 量化摘要（含审计口径）。
   */
  summary() {
    const bSum = this._B.reduce((a, x) => a + x, 0)
    return {
      A: this._A,
      B: bSum,
      C: this.C,
      coreItems: this.coreItems.length,
      intakeCumulative: this.intakeCumulative,
      extractedCumulative: this.extractedCumulative,
      destroyedCumulative: this.destroyedCumulative,
      releasedCumulative: this.releasedCumulative,
      compactionEvents: this.compactionEvents,
      overCapacity: this.overCapacity,
      tombstones: this.tombstones.length
    }
  }

  toJSON() {
    return {
      version: 1,
      params: {
        retainRatio: this.retainRatio,
        removeRatio: this.removeRatio,
        extractRate: this.extractRate,
        maxLevel: this.maxLevel,
        tidalIntervalMs: this.tidalIntervalMs,
        degradeIntervalMs: this.degradeIntervalMs,
        coreCapacity: Number.isFinite(this.coreCapacity) ? this.coreCapacity : null
      },
      state: {
        A: this._A,
        B: this._B,
        coreUnbacked: this._coreUnbacked,
        coreItems: this.coreItems,
        nextCoreId: this._nextCoreId,
        queue: this._queue,
        intakeCumulative: this.intakeCumulative,
        extractedCumulative: this.extractedCumulative,
        destroyedCumulative: this.destroyedCumulative,
        releasedCumulative: this.releasedCumulative,
        compactionEvents: this.compactionEvents,
        overCapacity: this.overCapacity,
        tombstones: this.tombstones,
        lastTickAt: this.lastTickAt
      }
    }
  }

  static fromJSON(data, options = {}) {
    if (!data || !data.params || !data.state || !Array.isArray(data.state.B)) {
      throw new Error('ThreeSlotMemory.fromJSON: 数据非法')
    }
    const mem = new ThreeSlotMemory({ ...data.params, ...options,
      coreCapacity: data.params.coreCapacity === null ? Infinity : data.params.coreCapacity })
    const st = data.state
    mem._A = st.A
    mem._B = st.B
    mem._coreUnbacked = st.coreUnbacked
    mem.coreItems = st.coreItems
    mem._nextCoreId = st.nextCoreId
    mem._queue = st.queue || []
    mem.intakeCumulative = st.intakeCumulative
    mem.extractedCumulative = st.extractedCumulative
    mem.destroyedCumulative = st.destroyedCumulative
    mem.releasedCumulative = st.releasedCumulative
    mem.compactionEvents = st.compactionEvents
    mem.overCapacity = st.overCapacity
    mem.tombstones = Array.isArray(st.tombstones) ? st.tombstones : []
    mem.lastTickAt = st.lastTickAt
    return mem
  }
}

module.exports = {
  ThreeSlotMemory,
  CompactionPolicy,
  DedupCompactionPolicy,
  tidalSplit,
  survivingFraction,
  recallEase,
  recallDecay,
  linearExtractionRate,
  THREE_SLOT_DEFAULTS: DEFAULTS
}
