'use strict'

const { PinPolicy } = require('./PinPolicy')
const { normalize } = require('../search/tokenizer')

/**
 * KeywordPinPolicy —— 基于关键词的自动 pin 策略（纯规则、零模型）。
 *
 * 当一条候选记忆的内容包含任一配置关键词时，其 id 会被 pin。
 * 用于演示"如何在不调用模型的情况下接入自动决策"；
 * 真实项目中可仿照本类，把关键词判断替换为本地/远程模型判断。
 */
class KeywordPinPolicy extends PinPolicy {
  /**
   * @param {Array<string>} keywords 命中即 pin 的关键词
   * @param {{ caseInsensitive?: boolean }} [options]
   */
  constructor(keywords, options = {}) {
    super('keyword')
    if (!Array.isArray(keywords) || keywords.length === 0) {
      throw new Error('KeywordPinPolicy: keywords 必须是非空数组')
    }
    this.caseInsensitive = options.caseInsensitive !== false
    this._keywords = keywords
      .map((k) => (this.caseInsensitive ? normalize(k) : String(k).trim()))
      .filter((k) => k !== '')
  }

  /**
   * 判断一段文本是否命中任一关键词。
   * @param {string} content
   * @returns {boolean}
   */
  matches(content) {
    const text = this.caseInsensitive ? normalize(content) : String(content)
    return this._keywords.some((kw) => text.includes(kw))
  }

  /**
   * @param {{ candidates?: Array<{id:number|string, content:string}> }} context
   * @returns {Promise<Array<number|string>>}
   */
  async choosePins(context = {}) {
    const candidates = Array.isArray(context.candidates) ? context.candidates : []
    const hit = []
    for (const item of candidates) {
      if (item && this.matches(item.content)) hit.push(item.id)
    }
    return PinPolicy.normalizeResult(hit)
  }
}

module.exports = { KeywordPinPolicy }
