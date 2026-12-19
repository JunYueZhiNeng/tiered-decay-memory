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
- npm registry release (until then, install from GitHub).
- Gitee mirror for mainland-China access.
- Public spec archive with timestamps on the project site.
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

---

## 中文

目标：让**记忆生命周期治理**成为模型无关、可审计的通用标准层——任何 Agent
都能"记住、遗忘、沉淀"，且不被任何厂商绑定。开源的是外壳与规范；托管平台与
TwinAgent 大脑闭源。

- **现在 v0.2.0（已完成）**：三槽规范与零依赖参考实现、定量潮汐拆分、九级风化、
  约 1% 萃取（守一）、隐月式渐进风化、守恒审计（浮点容差）、fail-closed 压缩、
  可插拔策略端口、可注入时钟、经典两级 API、Apache-2.0、44 项测试。
- **下一步 v0.2.x（进行中）**：双语文档/示例/基准（已完成）、CI 徽章（已完成）、
  npm 发布、Gitee 镜像、官网规范库时间戳、索引检索替代全表扫描。
- **远期 v0.3+**：Python/Go 实现、主流 Agent 框架适配、压缩策略参考实现、
  托管云承接（console.shuangshengjiai.com，独立可选、闭源）。
- **明确不做**：本仓库不含模型大脑、角色 IP、业务数据；不联网、不持密钥、无遥测。
