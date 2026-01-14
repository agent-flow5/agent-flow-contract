# 任务清单: 实现 MVP 合约

## 第一阶段: 项目基础设施 (可并行)
- [ ] 初始化 Hardhat 项目配置
  - 安装依赖: hardhat, @nomicfoundation/hardhat-ethers, ethers
  - 配置 hardhat.config.ts (Sepolia 网络, etherscan verify)
  - 设置 .env 模板
  - **验证**: `npx hardhat compile` 成功运行

- [ ] 配置 TypeChain 类型生成
  - 安装 @typechain/hardhat, @typechain/ethers-v6
  - 在 hardhat.config.ts 中配置 typechain
  - **验证**: 编译后生成 typechain-types 目录

- [ ] 配置测试框架
  - 安装 @nomicfoundation/hardhat-chai-matchers
  - 创建测试辅助工具 (test/helpers)
  - **验证**: `npx hardhat test` 可以运行空测试

- [ ] 安装 OpenZeppelin 合约
  - 安装 @openzeppelin/contracts
  - **验证**: 可以导入 @openzeppelin/contracts 包

## 第二阶段: MockUSDT 合约
- [ ] 实现 MockUSDT 合约
  - 继承 OpenZeppelin ERC20
  - 添加公共 mint 函数用于测试
  - 设置 6 decimals (与真实 USDT 一致)
  - **验证**: 合约编译通过

- [ ] 编写 MockUSDT 测试
  - 测试基本 ERC20 功能
  - 测试公共 mint
  - **验证**: 所有测试通过

## 第三阶段: PlatformToken 合约
- [ ] 实现 PlatformToken 合约
  - 继承 ERC20, AccessControl, Pausable
  - 定义 TREASURY_ROLE, PAUSER_ROLE
  - 实现 mint(to, amount) - onlyRole(TREASURY_ROLE), whenNotPaused
  - 实现 burnFrom(from, amount) - onlyRole(TREASURY_ROLE), whenNotPaused
  - 实现 pause()/unpause() - onlyRole(PAUSER_ROLE)
  - 重写 _update 以在暂停时阻止转账
  - **验证**: 合约编译通过, TypeChain 生成类型

- [ ] 编写 PlatformToken 单元测试
  - 测试部署和初始化
  - 测试 mint: 成功和权限拒绝
  - 测试 burnFrom: 成功、权限拒绝、授权不足
  - 测试 pause/unpause 行为
  - 测试暂停时转账被阻止
  - 测试角色授予和撤销
  - **验证**: 测试覆盖率 >95%

## 第四阶段: PlatformTreasury 合约
- [ ] 实现 PlatformTreasury 合约
  - 继承 AccessControl, Pausable, ReentrancyGuard
  - 定义 SYSTEM_ROLE, PAUSER_ROLE
  - 存储 usdtToken, platformToken (immutable)
  - 存储 settled mapping
  - 实现 deposit(usdtAmount, to)
  - 实现 withdraw(ptAmount, to)
  - 实现 settle(billId, payer, agent, ptAmount)
  - 实现只读函数: isSettled, usdtBalance
  - 实现 pause/unpause
  - 定义事件: Deposited, Withdrawn, Settled
  - **验证**: 合约编译通过

- [ ] 编写 PlatformTreasury 单元测试
  - 测试 deposit: 成功、USDT 不足、未授权
  - 测试 withdraw: 成功、Token 不足、未授权、Treasury USDT 不足
  - 测试 settle: 成功、重复结算、权限拒绝、payer 授权不足
  - 测试 isSettled 查询
  - 测试 pause 阻止所有操作
  - 测试重入攻击防护
  - **验证**: 测试覆盖率 >95%

## 第五阶段: 集成测试
- [ ] 编写端到端集成测试
  - 完整流程: 用户充值 → 冻结(链下模拟) → 结算 → 提现
  - 多用户多 Agent 场景
  - 边界情况: 零金额、余额不足、缺少授权
  - **验证**: 所有集成测试通过

- [ ] 验证 TypeChain 类型正确性
  - 在测试中使用生成的类型
  - 确保类型安全的合约交互
  - **验证**: TypeScript 编译无错误

## 第六阶段: 部署脚本和文档
- [ ] 编写部署脚本
  - scripts/deploy.ts: 部署所有合约
  - 包含角色授予逻辑
  - 输出合约地址和验证命令
  - **验证**: 可以部署到本地 hardhat 网络

- [ ] 编写部署验证脚本
  - 验证角色配置正确
  - 验证合约关联正确
  - **验证**: 脚本可以验证部署状态

- [ ] 更新 README.md
  - 添加项目结构说明
  - 添加编译、测试、部署命令
  - 添加角色配置指南
  - **验证**: 文档清晰完整

- [ ] 生成 ABI 和合约地址文档
  - 导出 ABI 到 artifacts/
  - 创建部署地址记录
  - **验证**: 前端/后端可以使用导出的 ABI

## 依赖关系
- 第一阶段必须完成后才能开始其他阶段
- 第二、三、四阶段可以并行开发
- 第五阶段依赖第二、三、四阶段完成
- 第六阶段依赖第五阶段完成

## 时间估算
省略 - OpenSpec 不包含时间估算
