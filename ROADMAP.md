# Roadmap

[中文](#中文) | English

The goal: make **memory lifecycle governance** a model-agnostic, boring,
auditable standard layer — every agent gets "remember, forget, distill"
without lock-in. The open library is the shell; the hosted platform and the
TwinAgent brain stay closed.

## Now — v0.2.0 (done)

- Three-slot memory spec + zero-dependency reference implementation.
- Deterministic tidal split (active), 9-level decay (sediment), bounded core
  with ~1% extraction ("Shouyi" / keep-one) and "Yinyue-style" gradual decay.
- Conservation ledger with float-aware tolerance, fail-closed compaction.
- Pluggable `PinPolicy` / `CompactionPolicy` ports, injectable clock.
- Classic two-tier API kept for simple hot/cold use cases.
- Apache-2.0 on GitHub, 44 tests passing.

## Next — v0.2.x (in progress)

- English + Chinese docs, runnable examples, reproducible benchmarks. (done)
- CI badge via GitHub Actions. (done)
- npm registry release: https://www.npmjs.com/package/tiered-decay-memory (done, 0.2.1)
- Gitee mirror for mainland-China access.
- Public spec archive with timestamps on the project site. (done:
  https://shuangshengjiai.com/opensource/)
- Indexed retrieval backend to replace the O(N) full-scan local search.

## Later — v0.3+

- Python and Go implementations of the same spec.
- Adapters for mainstream agent frameworks.
- Compaction policy reference implementations (bring your own model).
- Hosted, managed option for teams that do not want to self-host:
  https://console.shuangshengjiai.com (independent, optional, closed-source).

## Non-goals (explicitly out of scope)

- No model-based "brain", no character/persona IP, no business data in this
  repository. Intelligence enters only through the policy ports.
- No network access, no credentials, no hidden telemetry in the library.

## Release red lines (binding for every public release)

- **Open boundary**: only the spec (three-slot flow, Shouyi / Yinyue-style
  decay) and the zero-dependency reference implementation are published,
  under Apache-2.0. Active closed-source implementations, the closed brain,
  root/payment/upstream keys, internal codenames, internal paths, and the
  soul autofill area never enter the package, docs, logs, or screenshots.
- **Wording**: technical claims only. No militarized wording and no absolute
  security or permanence claims, no lifetime pricing promises. Talk about the
  forgetting boundary, three slots, edge-side trust, and Shouyi retention.
- **Funnel**: articles end with https://console.shuangshengjiai.com using
  "free to start / invite-only beta / business partnership" wording only;
  no public self-serve large plans until compliance is confirmed.
- **Official sources**: the project-site spec archive (timestamped) is the
  canonical source; GitHub is the official mirror, cross-linked (Gitee mirror planned).
  README, LICENSE, manifest and SHA256SUMS must match across all three.
- **Pre-release gate**: zero hits in secret/key/private-key/internal-path
  scans, CI green on all supported Node versions, unpack-and-run verified,
  benchmarks real and reproducible, package name checked for squatting and
  confusion before publishing.
- **Platform etiquette**: each community gets a native write-up following
  its own rules; no cross-posted hard ads, no spam.

---

## 中文

目标：让**记忆生命周期治理**成为模型无关、可审计的通用标准层——任何 Agent
都能"记住、遗忘、沉淀"，且不被任何厂商绑定。开源的是外壳与规范；托管平台与
TwinAgent 大脑闭源。

- **现在 v0.2.0（已完成）**：三槽规范与零依赖参考实现、定量潮汐拆分、九级风化、
  约 1% 萃取（守一）、隐月式渐进风化、守恒审计（浮点容差）、fail-closed 压缩、
  可插拔策略端口、可注入时钟、经典两级 API、Apache-2.0、44 项测试。
- **下一步 v0.2.x（进行中）**：双语文档/示例/基准（已完成）、CI 徽章（已完成）、
  npm 官方源发布（已完成 0.2.1）、Gitee 镜像、索引检索替代全表扫描；官网规范库主源已上线：
  https://shuangshengjiai.com/opensource/
- **远期 v0.3+**：Python/Go 实现、主流 Agent 框架适配、压缩策略参考实现、
  托管云承接（console.shuangshengjiai.com，独立可选、闭源）。
- **明确不做**：本仓库不含模型大脑、角色 IP、业务数据；不联网、不持密钥、无遥测。

### 发布红线（每次公开发布必须遵守）

- **开源边界**：只公开三槽流转规范（守一/隐月式）与零依赖参考实现，Apache-2.0。
  现役闭源实现、闭源大脑、根密钥/支付密钥/上游 Key、内部代号、内部路径、
  灵魂自填区一律不进包、不进文档、不进日志截图。
- **文案口径**：只讲技术——遗忘界、三槽、端侧可信、守一存根；不使用军事化、
  绝对化措辞，不作永久性安全承诺，不承诺终身价格。
- **导流口径**：文末统一挂 https://console.shuangshengjiai.com ，仅用
  "免费起步/邀请内测/对公合作"；合规确认前不公开自助大套餐。
- **主源与镜像**：官网规范库（带时间戳）为官方主源，GitHub 为官方镜像互链（Gitee 待接入）；
  两处 README、LICENSE、manifest、SHA256SUMS 同版本同哈希。
- **发布前过闸**：敏感词/密钥/私钥/内网路径零命中，CI 全绿，解压即跑实测，
  benchmark 真实可复现，包名先查重防抢注防混淆。
- **平台规矩**：各平台按各自规则原生发文，不硬广、不刷屏。
