# Agent Market Smart Contracts

Agent Market 平台的智能合约系统，提供去中心化的 Agent 任务支付和结算基础设施。

## 📋 项目概述

本项目实现了一个基于区块链的支付和结算系统，主要功能包括：

- **USDT 充值/提现**: 用户充值 USDT 获得平台代币 (APT)，支持 1:1 兑换
- **账单结算**: 后端服务调用智能合约完成任务结算（burn 用户代币 + mint 给 Agent）
- **角色管理**: 基于 OpenZeppelin AccessControl 的细粒度权限控制
- **紧急暂停**: 支持紧急情况下暂停所有操作

## 🏗️ 架构设计

### 合约分离模式

```
User (USDT) → PlatformTreasury → PlatformToken
                    ↓
              (Settlement Logic)
```

- **PlatformToken**: ERC20 代币合约，处理代币逻辑
- **PlatformTreasury**: 金库合约，管理 USDT 和业务逻辑
- **MockUSDT**: 测试用 USDT 代币（仅测试网）

### 系统结算模型

平台代币是 USDT 索取权凭证，账单结算通过 **burn + mint** 操作完成，而非简单转账。这确保了总供应量始终等于 USDT 储备。

## 📁 项目结构

```
.
├── contracts/              # 智能合约源代码
│   ├── MockUSDT.sol       # 测试用 USDT 代币
│   ├── PlatformToken.sol  # 平台代币 (APT)
│   └── PlatformTreasury.sol  # 金库合约
├── test/                   # 测试文件
│   ├── MockUSDT.test.ts
│   ├── PlatformToken.test.ts
│   └── PlatformTreasury.test.ts
├── scripts/                # 部署和管理脚本
│   ├── deploy.ts          # 部署脚本
│   └── roles/             # 角色管理脚本
├── hardhat.config.ts       # Hardhat 配置
├── tsconfig.json           # TypeScript 配置
└── package.json            # 项目依赖
```

## 🚀 快速开始

### 1. 安装依赖

```bash
pnpm install
```

### 2. 配置环境变量

复制 `.env.example` 为 `.env` 并填写配置：

```bash
cp .env.example .env
```

### 3. 编译合约

```bash
npx hardhat compile
```

### 4. 运行测试

```bash
npx hardhat test
```

## 📦 部署

### 部署到 Sepolia 测试网

```bash
npx hardhat run scripts/deploy.ts --network sepolia
```

部署完成后会生成 `deployments.json` 文件。

## 🔑 角色管理

### 授予 SYSTEM_ROLE（后端服务）

```bash
npx hardhat run scripts/roles/grant-system-role.ts --network sepolia 0xBackendAddress
```

### 授予 PAUSER_ROLE（安全团队）

```bash
npx hardhat run scripts/roles/grant-pauser-role.ts --network sepolia 0xSecurityAddress
```

### 查询所有角色

```bash
npx hardhat run scripts/roles/list-roles.ts --network sepolia
```

## 📝 合约说明

### PlatformToken (APT)

- **名称**: Agent Platform Token
- **符号**: APT
- **小数位**: 6

### PlatformTreasury

管理 USDT 充值/提现和账单结算。

### MockUSDT

测试用 USDT 代币（仅测试网）。

## 🧪 测试

项目包含 72 个测试用例，覆盖率 >95%。

## 📄 许可证

MIT


MockUSDT:          0xbac7d7AAE206282201E83b31005fF2651565fc2C
PlatformToken:     0xdea48b60cc5bCC6170d6CD81964dE443a8015456
PlatformTreasury:  0x44b5dd766B90156A08e449CD3049B2267A7bDD65