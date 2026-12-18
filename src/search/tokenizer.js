'use strict'

/**
 * tokenizer —— 确定性文本归一化与分词（零依赖、不联网、不调用模型）。
 *
 * 设计目标：让记忆库在没有任何模型/向量服务的情况下，也能做可复现的本地检索。
 * - 英文与数字按词切分；
 * - 中文按单字切分，并额外生成相邻两字（bigram），提升中文短语召回；
 * - 同一输入永远得到同一结果，便于测试与审计。
 */

/**
 * 归一化：转小写、折叠连续空白、去除首尾空白；保留标点。
 * @param {string} s
 * @returns {string}
 */
function normalize(s) {
  return String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ' ').trim()
}

/**
 * 分词：返回去重的 token 集合（英文/数字词 + 中文单字 + 中文 bigram）。
 * @param {string} text 已归一化或原始文本均可
 * @returns {Set<string>}
 */
function tokenize(text) {
  const normalized = normalize(text)
  const tokens = new Set()

  const words = normalized.match(/[a-z0-9]+/g)
  if (words) {
    for (const w of words) tokens.add(w)
  }

  const hanRuns = normalized.match(/[一-龥]+/g)
  if (hanRuns) {
    for (const run of hanRuns) {
      const chars = Array.from(run)
      for (let i = 0; i < chars.length; i += 1) {
        tokens.add(chars[i])
        if (i + 1 < chars.length) {
          tokens.add(chars[i] + chars[i + 1])
        }
      }
    }
  }

  return tokens
}

module.exports = { normalize, tokenize }
