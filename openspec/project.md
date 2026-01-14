# Project Context

## Purpose
Agent Market 区块链智能合约系统,提供去中心化的 Agent 任务支付和结算基础设施。用户使用 USDT 充值获得平台代币,在任务完成时通过链上结算将代币从用户转移到 Agent。

## Tech Stack
- **Solidity**: 0.8.24
- **Framework**: Hardhat
- **Libraries**: OpenZeppelin Contracts (ERC20, AccessControl, Pausable, ReentrancyGuard, SafeERC20)
- **Type Generation**: TypeChain with ethers v6
- **Testing**: Hardhat + Chai + Mocha
- **Network**: Sepolia Testnet (测试阶段)

## Project Conventions

### Code Style
- Solidity 版本: `pragma solidity 0.8.24`
- 使用 OpenZeppelin 标准库实现
- 遵循 Solidity 命名约定: PascalCase 用于合约名,camelCase 用于函数和变量
- 使用 NatSpec 注释文档化所有公共函数

### Architecture Patterns
- **关注点分离**: Token 合约处理代币逻辑,Treasury 合约处理业务逻辑
- **角色访问控制**: 使用 OpenZeppelin AccessControl,避免单一 owner 模式
- **系统结算模型**: 平台代币是 USDT 的索取权凭证,结算通过 burn/mint 实现
- **不可变引用**: 关键地址(USDT, Token)在 Treasury 中使用 immutable
- **紧急暂停**: 所有合约支持 pause/unpause 机制

### Testing Strategy
- 每个合约必须有完整的单元测试
- 测试覆盖率要求: 关键路径 100%,整体 >95%
- 集成测试覆盖完整的用户流程: 充值 → 冻结 → 结算 → 提现
- 测试必须验证: 成功路径、权限检查、边界条件、错误处理
- 使用 TypeChain 生成的类型确保类型安全

### Git Workflow
- 主分支: `main`
- 功能分支: `feature/<功能名>`
- 提交信息格式: `<type>: <description>`
  - type: feat, fix, test, docs, refactor, chore
  - 示例: `feat: implement PlatformToken contract`
- 每个 PR 必须通过所有测试和 lint 检查

## Domain Context

### 核心概念
- **平台代币 (Platform Token)**: ERC20 代币,1:1 锚定 USDT,用于系统内部计价
- **Treasury (金库)**: 管理 USDT 储备和所有资金操作的中心合约
- **Bill Released (账单确认)**: 任务完成并确认的时刻,触发不可逆的链上结算
- **系统结算**: 结算通过销毁用户代币并铸造给 Agent 实现,而非简单转账

### 业务流程
1. **充值**: 用户授权并充值 USDT → Treasury 铸造等量平台代币
2. **任务创建**: 用户在链下冻结平台代币,并授权 Treasury
3. **Bill Released**: 系统调用 settle() → 销毁用户代币 + 铸造给 Agent
4. **提现**: Agent 授权并提现平台代币 → 销毁代币 + 返还 USDT

### 角色定义
- **User**: 创建任务的用户,支付平台代币
- **Agent**: 完成任务的 AI Agent,接收平台代币
- **System**: 后端服务,持有 SYSTEM_ROLE,负责调用 settle
- **Admin**: 持有 DEFAULT_ADMIN_ROLE,管理角色和参数
- **Pauser**: 持有 PAUSER_ROLE,可以暂停合约

## Important Constraints
- **不可逆结算**: Bill Released 后无法回滚,所有争议必须在此之前解决
- **1:1 锚定**: 平台代币与 USDT 始终保持 1:1 兑换比例
- **单一货币**: MVP 仅支持 USDT,不支持其他稳定币
- **测试网优先**: Sepolia 测试网验证后再考虑主网
- **安全优先**: 所有资金操作必须有权限检查、暂停机制和重入保护

## External Dependencies
- **OpenZeppelin Contracts**: 经过审计的标准合约库
- **Infura**: Sepolia 测试网 RPC 服务
- **Etherscan**: 合约验证和浏览服务
- **USDT Contract**: Sepolia 测试网上使用 MockUSDT,主网使用真实 USDT

## Security Considerations
- 所有 mint/burn 操作仅限 Treasury 合约调用
- 使用 ReentrancyGuard 防止重入攻击
- settled[billId] 映射确保账单幂等性
- 禁止在 rescueERC20 中救援 USDT,避免信任风险
- 多签钱包管理 DEFAULT_ADMIN_ROLE 和 PAUSER_ROLE
