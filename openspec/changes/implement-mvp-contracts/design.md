# 设计文档: 实现 MVP 合约

## 架构概览

系统采用**双合约分离**模式:

```
User (USDT) → PlatformTreasury → PlatformToken
                    ↓
              (结算逻辑)
```

### 关键架构决策

#### 1. 为什么分离 Token 和 Treasury?
**决策:** PlatformToken 处理代币操作,PlatformTreasury 处理 USDT 和业务逻辑。

**理由:**
- **风险隔离**: USDT 储备留在 Treasury;Token 合约漏洞不会直接暴露资金
- **可升级性**: Treasury 可以替换/升级而无需迁移代币余额
- **清晰权限**: Token 只信任 Treasury 进行 mint/burn;Treasury 管理结算逻辑

**考虑过的替代方案:** 单一合约同时处理代币和 USDT
- 拒绝理由: 风险面更大,更难升级,违反单一职责原则

#### 2. 为什么使用 burn/mint 而不是 transfer?
**决策:** 账单结算时销毁用户代币并为 Agent 铸造新代币。

**理由:**
- **系统结算模型**: 平台代币是 USDT 索取权凭证,而非直接价值
- **记账清晰**: 每次结算创建新的 Agent 索取权,同时销毁用户索取权
- **防止代币通胀**: 总供应量始终等于 USDT 储备
- **语义清晰**: burn = 消费索取权, mint = 新增索取权

**考虑过的替代方案:** 将冻结的代币从用户转移到 Agent
- 拒绝理由: 无法体现"系统结算"模型,即平台作为价值转移的中介

#### 3. 基于角色的访问控制模型
**决策:** 使用 OpenZeppelin AccessControl,定义三个角色。

**角色:**
- `DEFAULT_ADMIN_ROLE`: 授予/撤销角色 (建议使用多签)
- `TREASURY_ROLE`: 铸造/销毁代币 (仅 Treasury 合约)
- `PAUSER_ROLE`: 紧急暂停 (多签 + 安全团队)
- `SYSTEM_ROLE` (仅 Treasury): 执行结算 (后端服务)

**理由:**
- OpenZeppelin AccessControl 久经考验
- 细粒度权限减少爆炸半径
- Treasury 合约(非热钱包)控制代币供应

**考虑过的替代方案:** Ownable 模式
- 拒绝理由: 粒度太粗,单一 owner 是单点故障

#### 4. 幂等性和结算安全
**决策:** `settled[billId]` 映射防止重复结算。

**理由:**
- 网络问题可能导致结算重试
- 防止意外给 Agent 重复铸币
- 显式状态跟踪提高可审计性

**模式:**
```solidity
require(!settled[billId], "Already settled");
settled[billId] = true;
// ... 执行结算
```

#### 5. 1:1 USDT:Token 比例
**决策:** 无汇率计算;直接 1:1 转换。

**理由:**
- 简化 MVP 实现
- 两种代币使用相同小数位 (USDT 为 6 位)
- 降低 gas 成本 (无需除法/乘法)
- 更易于审计和验证

**考虑过的替代方案:** 动态汇率
- 拒绝理由: 增加复杂度而无明显 MVP 收益;如需要可后续添加

## 合约规格

### PlatformToken
**继承:** `ERC20`, `AccessControl`, `Pausable`

**状态:**
- 标准 ERC20 状态 (余额, 授权额度)
- 角色映射 (继承自 AccessControl)
- 暂停标志 (继承自 Pausable)

**关键操作:**
- `mint(to, amount)`: 仅 TREASURY_ROLE, 遵守暂停
- `burnFrom(from, amount)`: 仅 TREASURY_ROLE, 需要授权, 遵守暂停
- `pause()/unpause()`: 仅 PAUSER_ROLE

**访问模式:**
- Treasury → Token: mint (充值后), burnFrom (提现/结算时)
- Token 从不调用 Treasury

### PlatformTreasury
**继承:** `AccessControl`, `Pausable`, `ReentrancyGuard`

**状态:**
- `usdtToken`: IERC20 (immutable)
- `platformToken`: IPlatformToken (immutable)
- `settled`: mapping(bytes32 => bool)

**关键操作:**
- `deposit(usdtAmount, to)`: 用户在授权后调用; 转移 USDT, 铸造代币
- `withdraw(ptAmount, to)`: 用户在授权后调用; 销毁代币, 转移 USDT
- `settle(billId, payer, agent, ptAmount)`: 系统调用; 从 payer 销毁, 为 agent 铸造

**访问模式:**
- User → USDT: 授权 Treasury
- User → Treasury: deposit/withdraw
- Backend → Treasury: settle (SYSTEM_ROLE)
- Treasury → USDT: transferFrom (充值), transfer (提现)
- Treasury → Token: mint (充值/结算), burnFrom (提现/结算)

### MockUSDT
**用途:** 仅测试用;标准 ERC20,带公共 mint 函数用于测试设置。

## 数据流场景

### 充值流程
```
1. User: usdt.approve(treasury, amount)
2. User: treasury.deposit(amount, userAddress)
3. Treasury: usdt.transferFrom(user, treasury, amount)
4. Treasury: token.mint(userAddress, amount)
5. Event: Deposited(user, amount)
```

### 提现流程
```
1. User: token.approve(treasury, amount)
2. User: treasury.withdraw(amount, userAddress)
3. Treasury: token.burnFrom(user, amount)
4. Treasury: usdt.transfer(userAddress, amount)
5. Event: Withdrawn(user, amount)
```

### 结算流程
```
1. Backend: treasury.settle(billId, payer, agent, amount)
2. Treasury: require(!settled[billId])
3. Treasury: settled[billId] = true
4. Treasury: token.burnFrom(payer, amount) [需要事先授权]
5. Treasury: token.mint(agent, amount)
6. Event: Settled(billId, payer, agent, amount)
```

## 安全考虑

### 访问控制
- Token mint/burn: 仅 Treasury 合约 (非 EOA)
- 结算: 仅 SYSTEM_ROLE (后端服务)
- 暂停: PAUSER_ROLE (多签)
- 角色管理: DEFAULT_ADMIN_ROLE (多签)

### 重入保护
- Treasury 在所有外部函数上使用 `ReentrancyGuard`
- 遵循 checks-effects-interactions 模式

### 授权管理
- 在用户文档中说明 ERC20 授权竞态条件
- 考虑对 USDT 操作使用 SafeERC20

### 暂停能力
- 紧急暂停停止 deposit/withdraw/settle
- 不影响代币转账 (Agent 仍可转移已赚取的代币)

### 整数溢出
- Solidity 0.8.24+ 内置溢出检查
- 无需额外的 SafeMath

### 前置交易
- Deposit/withdraw 由用户发起;前置交易影响有限
- 结算由后端控制;不易受前置交易攻击

## 测试策略

### 单元测试 (每个合约)
1. **PlatformToken**
   - 部署和初始化
   - 使用正确角色 mint/burn
   - 无角色时 mint/burn 回滚
   - Pause/unpause 行为
   - 标准 ERC20 操作

2. **PlatformTreasury**
   - Deposit 成功和失败情况
   - Withdraw 成功和失败情况
   - 结算幂等性
   - settle 的角色检查
   - Pause 行为
   - 余额不足处理

3. **MockUSDT**
   - 标准 ERC20 行为
   - 公共 mint 用于测试设置

### 集成测试
- 完整 deposit → 冻结(链下) → settle → withdraw 周期
- 多用户和多 Agent
- 边界情况: 零金额, 余额不足, 缺少授权

### 覆盖率目标
- 关键路径 100% 覆盖率 (deposit, withdraw, settle)
- 所有 require 语句被测试
- 所有事件在测试中被触发

## 部署顺序

### 初始部署（一次性执行）

1. 部署 MockUSDT (仅测试网)
2. 部署 PlatformToken
3. 部署 PlatformTreasury(usdtAddress, tokenAddress)
4. **自动设置 TREASURY_ROLE**: 在 Token 上授予 Treasury 合约地址
5. 验证角色配置
6. 在 Etherscan 上验证所有合约
7. 保存部署信息到 `deployments.json`

**注意:** SYSTEM_ROLE 和 PAUSER_ROLE 不在部署脚本中设置，使用独立脚本管理。

### 部署后角色管理（随时可执行）

使用独立脚本管理可变角色：

```bash
# 授予 SYSTEM_ROLE（后端服务）
npx hardhat run scripts/roles/grant-system-role.ts --network sepolia 0xBackend...

# 授予 PAUSER_ROLE（安全团队）
npx hardhat run scripts/roles/grant-pauser-role.ts --network sepolia 0xSecurity...

# 撤销 SYSTEM_ROLE（人员离职）
npx hardhat run scripts/roles/revoke-system-role.ts --network sepolia 0xFormer...

# 查询所有角色
npx hardhat run scripts/roles/list-roles.ts --network sepolia
```

## 角色管理详细设计

### 角色类型和职责

#### DEFAULT_ADMIN_ROLE
- **初始化**: 部署者自动获得（OpenZeppelin AccessControl 默认行为）
- **权限**: 授予/撤销其他所有角色
- **持有者**: 部署者账户（建议后续转移给多签）
- **管理方式**: 部署时自动设置

#### TREASURY_ROLE (PlatformToken)
- **用途**: 唯一可以 mint/burn 平台代币的地址
- **持有者**: PlatformTreasury 合约地址（唯一）
- **管理方式**: 部署脚本自动授予
- **原因**: 固定不变，合约到合约的信任关系

#### SYSTEM_ROLE (PlatformTreasury)
- **用途**: 执行账单结算（settle 函数）
- **持有者**: 多个后端服务 EOA 地址
- **管理方式**: 独立脚本授予/撤销
- **使用场景**:
  - 开发环境: 开发者本地钱包
  - 测试环境: 测试服务器钱包
  - 生产环境: 生产服务器钱包（支持多个用于高可用）
  - 备用服务: 灾备钱包
- **原因**: 频繁变动（人员变化、环境切换、密钥轮换）

#### PAUSER_ROLE (Token & Treasury)
- **用途**: 紧急暂停合约所有操作
- **持有者**: 安全团队成员、多签钱包
- **管理方式**: 独立脚本授予/撤销
- **原因**: 人员变动（安全团队人员调整）

### 角色管理工作流程

#### 1. 授予新的 SYSTEM_ROLE

```typescript
// scripts/roles/grant-system-role.ts
// 使用方式:
// npx hardhat run scripts/roles/grant-system-role.ts --network sepolia 0xNewBackend...

const treasury = await ethers.getContractAt("PlatformTreasury", deployments.treasury);
const SYSTEM_ROLE = await treasury.SYSTEM_ROLE();
await treasury.grantRole(SYSTEM_ROLE, newBackendWallet);
```

#### 2. 撤销旧的 SYSTEM_ROLE（人员离职）

```typescript
// scripts/roles/revoke-system-role.ts
await treasury.revokeRole(SYSTEM_ROLE, oldBackendWallet);
```

#### 3. 查询角色持有者

```typescript
// scripts/roles/list-roles.ts
const hasRole = await treasury.hasRole(SYSTEM_ROLE, address);
```

### 脚本目录结构

```
scripts/
├── deploy.ts                      # 部署脚本（仅设置 TREASURY_ROLE）
├── deployments.json               # 部署信息（自动生成）
└── roles/
    ├── grant-system-role.ts       # 授予 SYSTEM_ROLE
    ├── revoke-system-role.ts      # 撤销 SYSTEM_ROLE
    ├── grant-pauser-role.ts       # 授予 PAUSER_ROLE
    ├── revoke-pauser-role.ts      # 撤销 PAUSER_ROLE
    ├── list-roles.ts              # 查询所有角色
    └── transfer-admin.ts          # 转移 DEFAULT_ADMIN_ROLE 给多签
```

### 安全考虑

1. **部署者安全**:
   - 部署完成后考虑将 DEFAULT_ADMIN_ROLE 转移给多签钱包
   - 使用硬件钱包进行部署操作

2. **角色最小权限**:
   - TREASURY_ROLE 只授予 Treasury 合约，不授予 EOA
   - SYSTEM_ROLE 只能调用 settle，无法修改合约参数

3. **角色审计**:
   - 定期运行 list-roles 脚本审计角色分配
   - 记录所有角色变更操作的交易哈希

4. **密钥管理**:
   - 生产环境的 SYSTEM_ROLE 使用 KMS 或硬件钱包
   - 定期轮换 SYSTEM_ROLE 密钥

5. **应急响应**:
   - PAUSER_ROLE 持有者能够立即暂停合约
   - 建议授予多个可信任的独立方

## 未决问题
无 - MVP 范围的设计已完全明确。
