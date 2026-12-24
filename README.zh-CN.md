# tiered-decay-memory

中文 | [English](./README.md)

[![ci](https://github.com/JunYueZhiNeng/tiered-decay-memory/actions/workflows/ci.yml/badge.svg)](https://github.com/JunYueZhiNeng/tiered-decay-memory/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](./LICENSE)
![node](https://img.shields.io/badge/node-%3E%3D18-brightgreen)
[![npm](https://img.shields.io/npm/v/tiered-decay-memory.svg)](https://www.npmjs.com/package/tiered-decay-memory)
[![downloads](https://img.shields.io/npm/dm/tiered-decay-memory.svg)](https://www.npmjs.com/package/tiered-decay-memory)

模型无关（model-agnostic）的**记忆生命周期库**：零依赖、确定性规则，让任何大模型或 Agent
都拥有“记住、遗忘、沉淀”的能力，而不是无限堆积。

它解决长期陪伴型 AI 的基础问题——记忆不能无限增长，也不能全部丢失。当前默认提供
**三槽位定量分布存储降级销毁**模型：活跃记忆按时间潮汐定量拆分，移除的内容进入沉淀槽
九级风化，极少数被萃取进有界的核心槽长期保留。

## 特性

- **零运行时依赖**：仅使用 Node.js 内置能力，便于审计、嵌入与离线运行。
- **模型无关**：不绑定任何模型、网络或数据库，引擎只负责确定性的时间规则。
- **三槽位模型**：A 时间潮汐、B 九级风化、C 有界核心，带机器校验的守恒律。
- **两个理念名**：核心长期守住约 1% 关键记忆，称“守一”；沉淀记忆如月亮被乌云渐次遮蔽般指数风化、先降级再销毁，称“隐月式”。
- **可插拔策略**：保留（`PinPolicy`）与压缩（`CompactionPolicy`）都通过端口注入，模型逻辑留在库外。
- **核心 fail-closed**：默认压缩只去重合并，绝不静默删除彼此不同的核心。
- **可注入时钟**：测试时可压缩时间、精确控制每一次衰减。
- **内置本地检索**：无模型、无网络也能做关键词打分检索，并支持序列化往返。

## 安装

### 从 npm 官方源安装（推荐）

```bash
npm install tiered-decay-memory
```

包地址：https://www.npmjs.com/package/tiered-decay-memory 。零依赖，Node 18+。

国内网络如遇淘宝镜像同步滞后（装到的版本号不对，或提示 `notarget`），直接指定官方源即可：

```bash
npm install tiered-decay-memory --registry=https://registry.npmjs.org
```

### 从 GitHub 安装（同一份源码，可锁版本）

```bash
npm install github:JunYueZhiNeng/tiered-decay-memory
```

锁定到指定版本：

```bash
npm install github:JunYueZhiNeng/tiered-decay-memory#v0.2.1
```

### 从 CDN 直接引用（免安装）

```js
import { ThreeSlotMemory } from 'https://cdn.jsdelivr.net/gh/JunYueZhiNeng/tiered-decay-memory@v0.2.1/src/index.js'
```

这不是功能缺失：本包零依赖，上面的 GitHub 安装拉到的就是同一个 tag 的源码，文件、版本、`require('tiered-decay-memory')` 用法完全一致。

## 托管服务

本库开源、零依赖，可完全自托管；需要官方托管平台（有记忆的 AI 开放接口），见：

https://console.shuangshengjiai.com

托管平台是独立的可选服务，不影响本库的开源能力与自托管部署。

## 快速上手（三槽位）

```js
const { ThreeSlotMemory } = require('tiered-decay-memory')

const memory = new ThreeSlotMemory({ coreCapacity: 1000 })

// 进入一批记忆（可带内容，尺寸单位由调用方定义，例如字节）
memory.intake(10000, { content: '今天在江边走了走' })

// 推进若干个潮汐周期（默认每周期 1 天）
await memory.advance(1)

// 或基于注入时钟按已过去的整周期推进
await memory.tick(Date.now())

// 量化摘要与守恒校验
console.log(memory.summary())
console.log(memory.checkConservation()) // { balanced: true, residual: 0 }
```

## 三槽位生命周期

默认参数：保留率 $r=1/3$、移除率 $d=2/3$、萃取率 $\epsilon=0.01\%$、最高等级 9。

- **槽 A（active）**：每周期先萃取 $\epsilon$，剩余按 $d/r$ 拆分——$2/3$ 移 B、$1/3$ 留存。
- **槽 B（sediment）**：承接 A 移除的内容，每周期降一级；召回难易度 $1-L/10$，等级越高越难想起，9 级后物理销毁。
- **槽 C（core）**：有界核心，超容量触发压缩；当前占用始终有界，累计萃取随时间线性增长。

关键公式：

$$E=\epsilon M,\quad X=d(M-E),\quad K=r(M-E),\quad E+X+K=M$$

$$f(k)=\big(r(1-\epsilon)\big)^k,\qquad c(t)=\epsilon t$$

任意时刻满足守恒（`I` 流入、`D` 销毁、`P` 压缩释放）：

$$\sum I_t=A_t+\sum_L B_t(L)+C_t+D_t+P_t$$

守恒校验采用浮点感知容差（小规模严格 1e-9，大规模按流量 1e-12 相对容差），原始残差始终如实返回。

## 压缩策略（CompactionPolicy）

默认 `DedupCompactionPolicy` 只做相同内容去重合并；去重后仍超容量时如实标记
`overCapacity` 并保留内容。需要语义摘要时，在库外实现端口并注入：

```js
const { CompactionPolicy } = require('tiered-decay-memory')

class ModelCompactionPolicy extends CompactionPolicy {
  constructor(client) {
    super('model')
    this.client = client
  }

  async compact({ coreItems, capacity, now }) {
    const merged = await this.client.summarize(coreItems)
    return { items: merged, reclaimed: 0, merged: 0, overCapacity: false }
  }
}

new ThreeSlotMemory({ coreCapacity: 1000, compactionPolicy: new ModelCompactionPolicy(client) })
```

## 经典两级 API（v0.1，继续保留）

更简单的 hot/cold 两级模型仍可用，适合只需要“热层沉淀 + 冷层衰减 + 钉住”的场景：

```js
const { TieredMemory } = require('tiered-decay-memory')

const memory = new TieredMemory()
const id = memory.add('用户偏好：回复尽量简短')
memory.tick()                 // 热层到期沉淀、冷层逐级衰减
const hits = memory.search('回复偏好')
```

- 热层（hot）：存活超过 `hotMaxAgeMs`（默认 30 天）后沉淀到冷层。
- 冷层（cold）：每 `decayIntervalMs`（默认 7 天）降一级，0 到 9，9 级后物理删除。
- 钉住（pinned）：通过 `PinPolicy`（内置 `ManualPinPolicy`、`KeywordPinPolicy`）决定，钉住项不衰减。

## 注入时钟（便于测试）

```js
let now = 0
const memory = new ThreeSlotMemory({ clock: () => now })
memory.intake(10000)
now += 3 * 24 * 60 * 60 * 1000
await memory.tick(now) // 精确控制时间推进，无需真实等待
```

## 序列化与持久化

```js
const data = memory.toJSON()
const restored = ThreeSlotMemory.fromJSON(data, { compactionPolicy, clock })
```

序列化结果为中立数据，由上层决定加密或存储方式，本库不碰密钥。

## API 概览

ThreeSlotMemory：

| 方法 / 字段 | 说明 |
| --- | --- |
| `intake(amount, opts?)` | 进入一批记忆，`opts.content` 可带内容 |
| `advance(cycles, now?)` | 推进若干潮汐周期（async） |
| `tick(now?)` | 按时钟推进整周期（async） |
| `summary()` | 量化摘要（含只加不减的审计计数） |
| `checkConservation()` | 守恒校验，返回 `{ balanced, residual }` |
| `A` / `B` / `C` | 各槽当前量 |
| `toJSON()` / `fromJSON()` | 序列化与恢复 |

TieredMemory：

| 方法 | 说明 |
| --- | --- |
| `add(content, opts?)` | 写入记忆，返回 id |
| `pin(id)` / `unpin(id)` | 钉住 / 取消钉住 |
| `tick(now?)` | 一轮时间衰减 |
| `consolidate(turn?, now?)` | 先策略钉住再衰减 |
| `recall(limit?)` / `search(query?)` | 召回 / 本地检索 |
| `stats()` / `toJSON()` / `fromJSON()` | 统计与序列化 |

## 规范与文档

- **官方主源（带时间戳）**：https://shuangshengjiai.com/opensource/ —— GitHub 为官方镜像（Gitee 待接入）。
- [三槽位规范 v0.2](./docs/SPEC-v0.2.md)（含 2TB/天容量附录）
- [分级衰减规范 v0.1](./docs/SPEC.md)
- [ROADMAP](./ROADMAP.md) · [BENCHMARK](./BENCHMARK.md) · [CONTRIBUTING](./CONTRIBUTING.md)
- [SECURITY](./SECURITY.md) · [TRADEMARKS](./TRADEMARKS.md) · [NOTICE](./NOTICE)

## 示例与基准

- 可运行示例：`node examples/quickstart.js`
- 可复现基准（含检索全表扫描的如实局限）：`node bench/run.js`，结果见 [BENCHMARK.md](./BENCHMARK.md)

## 许可证与商标

[Apache License 2.0](./LICENSE)。品牌名与标识（SSJ、双生纪/双行纪、TwinAgent、双生结图形）
**不在**许可证授权范围内，详见 [TRADEMARKS.md](./TRADEMARKS.md)。
