'use strict'

const { CompactionPolicy } = require('./CompactionPolicy')

function norm(content) {
  return String(content).trim().replace(/\s+/g, ' ').toLowerCase()
}

/**
 * DedupCompactionPolicy —— 默认核心压缩策略（零依赖、确定性）。
 *
 * 只做"相同内容去重/合并"，不做语义摘要，也不删除彼此不同的核心：
 * - 同一内容只保留一条代表（取最早进入者），重复条目的尺寸计入 reclaimed；
 * - 去重后若仍超过容量，如实标记 overCapacity，保留内容、不静默丢弃。
 *
 * 需要语义级摘要时，注入基于模型的 CompactionPolicy 实现即可。
 */
class DedupCompactionPolicy extends CompactionPolicy {
  constructor() {
    super('dedup')
  }

  async compact({ coreItems, capacity }) {
    const groups = new Map()
    let originalSize = 0

    for (const item of coreItems) {
      originalSize += Number(item.size) || 0
      const key = norm(item.content)
      if (!groups.has(key)) {
        groups.set(key, { ...item })
      } else {
        const kept = groups.get(key)
        // 保留信息更全的尺寸，但不重复计数内容。
        kept.size = Math.max(Number(kept.size) || 0, Number(item.size) || 0)
      }
    }

    const items = Array.from(groups.values())
    const dedupSize = items.reduce((acc, it) => acc + (Number(it.size) || 0), 0)
    const merged = coreItems.length - items.length
    const reclaimed = originalSize - dedupSize
    const overCapacity = Number.isFinite(capacity) && dedupSize > capacity

    return CompactionPolicy.normalizeResult({ items, reclaimed, merged, overCapacity })
  }
}

module.exports = { DedupCompactionPolicy }
