'use strict'

/**
 * PinPolicy —— "选择哪些记忆应被长期保留"的决策端口（抽象契约）。
 *
 * 这是本库与外部世界之间的边界：
 * - 记忆库本身只负责"分级、衰减、删除"等确定性规则，不判断什么内容重要；
 * - 具体的判断逻辑（人工规则、关键词、本地模型或远程大模型）由本端口的子类实现；
 * - 调用方在构造记忆库时把实现注入进来，更换决策实现时记忆库代码无需改动。
 *
 * 约定：choosePins 必须返回一个字符串/数字 id 的数组（可为空数组），
 * 这些 id 对应的记忆会被 pin（钉住），从而不再衰减、不会被删除。
 */
class PinPolicy {
  /**
   * @param {string} name 策略名称，用于日志与审计
   */
  constructor(name) {
    if (!name || typeof name !== 'string') {
      throw new Error('PinPolicy: name 必须是非空字符串')
    }
    this.name = name
  }

  /**
   * 抽象方法：根据当前上下文，返回需要 pin 的记忆 id 列表。
   * 子类必须重写，禁止直接调用基类方法。
   * @param {{ memoryIds?: Array<number|string>, turn?: object, now?: number }} context
   * @returns {Promise<Array<number|string>>}
   */
  async choosePins(context) { // eslint-disable-line no-unused-vars
    throw new Error(`PinPolicy[${this.name}]: 子类必须实现 choosePins()`)
  }

  /**
   * 统一校验返回值，供子类/适配器复用。
   * @param {any} ids
   * @returns {Array<number|string>}
   */
  static normalizeResult(ids) {
    if (!Array.isArray(ids)) {
      throw new Error('PinPolicy: choosePins 必须返回数组')
    }
    return ids.filter((id) => id !== null && id !== undefined && id !== '')
  }
}

module.exports = { PinPolicy }
