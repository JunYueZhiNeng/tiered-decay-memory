'use strict'

const { PinPolicy } = require('./PinPolicy')

/**
 * ManualPinPolicy —— 手动 pin 策略（内置默认实现）。
 *
 * 不依赖任何模型：由调用方显式 pin/unpin 指定 id，choosePins 仅返回当前集合。
 * 这保证记忆库在没有任何外部决策能力时依然完整可用，也便于在测试中确定行为。
 */
class ManualPinPolicy extends PinPolicy {
  /**
   * @param {Array<number|string>} [initialIds] 初始 pin 的 id
   */
  constructor(initialIds = []) {
    super('manual')
    if (!Array.isArray(initialIds)) {
      throw new Error('ManualPinPolicy: initialIds 必须是数组')
    }
    this._pinned = new Set(initialIds)
  }

  /**
   * 钉住一个 id。
   * @param {number|string} id
   */
  pin(id) {
    if (id === null || id === undefined || id === '') {
      throw new Error('ManualPinPolicy.pin: id 不能为空')
    }
    this._pinned.add(id)
  }

  /**
   * 取消钉住一个 id。
   * @param {number|string} id
   */
  unpin(id) {
    this._pinned.delete(id)
  }

  /**
   * @returns {Promise<Array<number|string>>}
   */
  async choosePins() {
    return Array.from(this._pinned)
  }
}

module.exports = { ManualPinPolicy }
