'use strict'

/**
 * CompactionPolicy —— 核心槽（C）压缩合并的决策端口（抽象契约）。
 *
 * 设计边界：
 * - 记忆库本身只做确定性的槽位流转，不做语义摘要；
 * - 默认实现（DedupCompactionPolicy）只做零依赖的内容去重/合并；
 * - 需要语义级摘要时，由外部（本地模型或远程大模型）实现本端口并注入，
 *   更换实现时引擎代码无需改动。
 *
 * 安全红线：压缩只能"合并/去重"，禁止静默删除彼此不同的核心语义。
 * 若去重后仍超过容量，实现必须如实返回 overCapacity，由调用方决定，
 * 不得擅自丢弃核心内容（fail-closed）。
 */
class CompactionPolicy {
  /**
   * @param {string} name 策略名称，用于日志与审计
   */
  constructor(name) {
    if (!name || typeof name !== 'string') {
      throw new Error('CompactionPolicy: name 必须是非空字符串')
    }
    this.name = name
  }

  /**
   * 压缩核心条目。
   * 子类必须重写，禁止直接调用基类方法。
   * @param {{ coreItems: Array<object>, capacity: number, now: number }} context
   * @returns {Promise<{ items: Array<object>, reclaimed: number, merged: number, overCapacity: boolean }>}
   */
  async compact(context) { // eslint-disable-line no-unused-vars
    throw new Error(`CompactionPolicy[${this.name}]: 子类必须实现 compact()`)
  }

  /**
   * 校验返回值结构。
   * @param {any} result
   * @returns {{ items: Array<object>, reclaimed: number, merged: number, overCapacity: boolean }}
   */
  static normalizeResult(result) {
    if (!result || !Array.isArray(result.items)) {
      throw new Error('CompactionPolicy: compact 必须返回包含 items 数组的对象')
    }
    return {
      items: result.items,
      reclaimed: Number(result.reclaimed) || 0,
      merged: Number(result.merged) || 0,
      overCapacity: !!result.overCapacity
    }
  }
}

module.exports = { CompactionPolicy }
