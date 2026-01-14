## **MVP 合约范围**
+ PlatformToken（ERC20）
+ PlatformTreasury（USDT 收付）
+ 测试的代币：**MockUSDT ？**

**优点**

+ **资金隔离**：USDT 只在 Treasury，Token 合约就算出问题也不直接持有 USDT（风险更可控）
+ **可替换性强**：以后要升级/替换 Treasury（例如加手续费、多币种、限额、风控），Token 不动
+ **权限更清晰**：`mint/burn` 权限只给 Treasury，系统结算也只在 Treasury 发生

## 合约设计
### `PlatformToken`（平台币，ERC20）
**用途**：平台内部唯一计价与结算单位；只允许系统 mint/burn

> USDT 充值
>
>   ↓
>
> 平台币 mint 给用户
>
>   ↓
>
> 用户创建 Job**（1. 链下冻结平台币；2. 用户approve(PlatformTreasury, frozenAmount））**
>
>   ↓
>
> Job 完成 → **Bill Released**
>
>   ↓
>
> burn 用户的平台币  +  mint 给 Agent
>

**核心能力**

+ `mint(to, amount)` ✅（Treasury 才能调用）
+ `burnFrom(from, amount)` ✅（Treasury 才能调用 + allowance）
+ `pause/unpause` ✅（可选）
+ 其余 ERC20 标准函数 ✅

**一些解释**

> #### <font style="color:#DF2A3F;">为什么是 burn，而不是 transfer ？</font>
> 如果不用 burn，你可能会想这样做：
>
> “用户冻结的币，直接 transfer 给 Agent 不就行了？”
>
> 因为Agent Market 是 **系统结算模型：**
>
> + 平台币只是 **USDT 的锚定凭证**
> + 真正的“价值锚”在 Treasury 里的 USDT
> + 每一笔结算，本质是：
>     - **用户消费掉了一部分 USDT 的索取权**
>     - **Agent 获得了一部分新的 USDT 索取权**
>

> **<font style="color:#DF2A3F;">Bill Released</font>** = 平台确认一笔 Job 的服务已经完成，并正式执行“价值结算”的时刻。
>
> 在这一刻：
>
> + 用户 **真正付钱**
> + Agent **真正拿到钱**
> + 平台币 **发生 burn + mint**
> + 这一步 **不可撤销，任何“退款 / 争议 / rollback”都必须在 Bill Released 之前解决**
>

**权限设计**

**DEFAULT_ADMIN_ROLE（最高权限）**

能做什么：授予/撤销其他角色（grantRole/revokeRole）

建议持有人：多签（或你们最强安全账户）

注意：不要用普通 EOA 长期持有

**TREASURY_ROLE（唯一业务执行者）**

能做什么：

mint(to, amount)

burnFrom(from, amount)（结算时烧用户币）

建议持有人：PlatformTreasury 合约地址

关键：只给 Treasury 合约，不要给后端热钱包

**PAUSER_ROLE（紧急开关）**

能做什么：pause() / unpause()

建议持有人：多签 + 少量安全负责人账户

### `PlatformTreasury`（USDT 金库 + 充值/提现/结算枢纽）
**职责边界**

1. **收 USDT → 铸平台币**（deposit）
2. **烧平台币 → 退 USDT**（withdraw）
3. **Bill Released 结算**：烧用户平台币 + 给 Agent 铸平台币（settle）
4. 提供必要的**只读查询**（余额、参数）
5. 提供必要的**安全控制**（pause、角色）

**核心函数设计**

**A. **`**deposit(usdtAmount, to)**`

**用户行为：USDT → 平台币**

+ 前置：用户必须 `usdt.approve(treasury, usdtAmount)`
+ 流程：
    1. `usdt.transferFrom(msg.sender, address(this), usdtAmount)`
    2. `token.mint(to, ptAmount)`
+ `ptAmount` 计算：
    - MVP 推荐：1:1 按最小单位（即你在部署时把 token decimals 设成和 USDT 一致，最省事）

B**. **`**withdraw(ptAmount, to)**`

**用户行为：平台币 → USDT**

+ 前置：用户必须 `token.approve(treasury, ptAmount)`
+ 流程：
    1. `token.burnFrom(msg.sender, ptAmount)`
    2. `usdt.transfer(to, usdtAmount)`

**C. **`**settle(billId, payer, agent, ptAmount)**`

系统行为：Bill Released 的链上落地（不可逆）

+ 权限：`onlyRole(SYSTEM_ROLE)`
+ 逻辑：
    1. `require(!settled[billId])`
    2. `settled[billId] = true`
    3. `token.burnFrom(payer, ptAmount)`（需要 payer 提前 approve）
    4. `token.mint(agent, ptAmount)`

**只读函数**

+ `function isSettled(bytes32 billId) external view returns (bool);`
+ `function usdtBalance() external view returns (uint256);`

**管理函数**

+ `pause()` / `unpause()`（onlyRole(PAUSER_ROLE)）
+ （可选）`setLimits(maxDeposit, maxWithdraw)`（onlyRole(ADMIN)）
+ （可选）`rescueERC20(tokenAddr, to, amount)`（onlyRole(ADMIN)）
    - 强烈建议：**禁止 rescue USDT**（避免“管理员能把资金池拿走”的信任风险）

**权限模型**

DEFAULT_ADMIN_ROLE

配置参数/救援/授权系统账户

SYSTEM_ROLE

允许调用 settle

对应后端结算服务的 EOA/多签/服务账号

PAUSER_ROLE

暂停/恢复 deposit/withdraw/settle

Token 的 TREASURY_ROLE 要授予 Treasury 合约地址（这样 Treasury 才能 mint/burnFrom）。

**最小 ABI**（前端/后端真正会用到的）

**用户会用：**

    - `deposit(usdtAmount, to)`
    - `withdraw(ptAmount, to)`
    - `usdtBalance()`（可选）

**后端系统会用：**

    - `settle(billId, payer, agent, ptAmount)`
    - `isSettled(billId)`

## 技术方案
**总体架构选型**

+ **链上合约（Solidity）**：3 个合约（MVP）
    - `MockUSDT`（测试币）
    - `PlatformToken`（平台币 ERC20 + 权限）
    - `PlatformTreasury`（deposit/withdraw/settle + 去重）
+ **链下服务**：后端状态机（Job/Bill/冻结/Released）+ 调用 `settle`
+ **前端**：钱包连接 + approve + deposit/withdraw + 展示余额/授权状态

**合约工程工具链**

+ **Hardhat（主框架）**
    - 负责：编译、测试、部署脚本、网络配置、verify
+ **Solidity 版本**：`0.8.24`（或 `0.8.20`，选一个固定）
+ **OpenZeppelin Contracts**
    - `ERC20`, `AccessControl`, `Pausable`, `ReentrancyGuard`, `SafeERC20`
+ **TypeChain**：
    - `@typechain/hardhat`
    - `typechain`
    - `@typechain/ethers-v6`（建议直接用 ethers v6）
+ **ethers v6**：<font style="color:#DF2A3F;">后端脚本 + 前端对接都一致</font>

**Hardhat 插件选型**

+ 编译/部署/验证：
    - `hardhat`
    - `@nomicfoundation/hardhat-ethers`（ethers v6）
    - `@nomicfoundation/hardhat-verify`（Etherscan verify）
+ 类型生成：
    - `@typechain/hardhat`
    - `typechain`
    - `@typechain/ethers-v6`
+ 测试：
    - `chai` + `mocha`
    - `@nomicfoundation/hardhat-chai-matchers`
+ 环境变量：
    - `dotenv`
+ 代码质量：
    - `eslint` + `@typescript-eslint/*`
    - `prettier`

## 部署上链
**网络与节点**

+ 测试网：**Sepolia**
+ RPC：Infura
+ 钱包：MetaMask（前端联调标准）

## 角色管理方案

### 角色类型和用途

#### 1. DEFAULT_ADMIN_ROLE（最高管理员）
- **初始化方式**: 部署者自动获得（OpenZeppelin AccessControl 默认行为）
- **权限**: 授予/撤销其他所有角色
- **建议持有人**: 部署者账户，后续转移给多签钱包
- **管理方式**: 部署时自动设置

#### 2. TREASURY_ROLE（Treasury 合约专用）
- **用途**: 唯一可以 mint/burn 平台代币的地址
- **持有者**: **PlatformTreasury 合约地址**（唯一，固定不变）
- **管理方式**: **部署脚本中自动授予**
- **关键点**: 只授予 Treasury 合约，不授予任何 EOA 账户

#### 3. SYSTEM_ROLE（后端结算服务）
- **用途**: 执行账单结算（调用 Treasury.settle()）
- **持有者**: **多个后端服务 EOA 地址**
- **管理方式**: **使用独立脚本授予/撤销**
- **使用场景**:
  - 开发环境: 开发者本地钱包
  - 测试环境: 测试服务器 .env 钱包
  - 生产环境: 生产服务器 KMS 钱包（支持多个用于高可用）
  - 备用服务: 灾备钱包
- **关键点**: 频繁变动（人员离职、环境切换、密钥轮换）

#### 4. PAUSER_ROLE（紧急暂停权限）
- **用途**: 紧急暂停 Token 和 Treasury 合约的所有操作
- **持有者**: 安全团队成员、多签钱包
- **管理方式**: **使用独立脚本授予/撤销**
- **关键点**: 人员变动（安全团队人员调整）

### 部署流程

#### 初始部署（一次性）

```bash
# 执行部署脚本
npx hardhat run scripts/deploy.ts --network sepolia
```

**部署脚本做的事情**:
1. 部署 MockUSDT
2. 部署 PlatformToken
3. 部署 PlatformTreasury
4. **自动授予 TREASURY_ROLE** 给 Treasury 合约
5. 验证角色配置
6. 保存部署信息到 `deployments.json`

**注意**: 部署脚本**不设置** SYSTEM_ROLE 和 PAUSER_ROLE

#### 部署后角色管理（随时可用）

```bash
# 授予 SYSTEM_ROLE（添加新的后端服务）
npx hardhat run scripts/roles/grant-system-role.ts --network sepolia 0xBackend...

# 撤销 SYSTEM_ROLE（人员离职）
npx hardhat run scripts/roles/revoke-system-role.ts --network sepolia 0xFormer...

# 授予 PAUSER_ROLE（添加安全团队成员）
npx hardhat run scripts/roles/grant-pauser-role.ts --network sepolia 0xSecurity...

# 撤销 PAUSER_ROLE
npx hardhat run scripts/roles/revoke-pauser-role.ts --network sepolia 0xFormer...

# 查询所有角色
npx hardhat run scripts/roles/list-roles.ts --network sepolia

# 转移 ADMIN 给多签（可选）
npx hardhat run scripts/roles/transfer-admin.ts --network sepolia 0xMultisig...
```

### 脚本目录结构

```
scripts/
├── deploy.ts                      # 部署脚本（仅设置 TREASURY_ROLE）
├── deployments.json               # 部署信息（自动生成）
└── roles/                         # 角色管理脚本
    ├── grant-system-role.ts       # 授予 SYSTEM_ROLE
    ├── revoke-system-role.ts      # 撤销 SYSTEM_ROLE
    ├── grant-pauser-role.ts       # 授予 PAUSER_ROLE
    ├── revoke-pauser-role.ts      # 撤销 PAUSER_ROLE
    ├── list-roles.ts              # 查询所有角色持有者
    └── transfer-admin.ts          # 转移 DEFAULT_ADMIN_ROLE
```

### 为什么这样设计？

#### TREASURY_ROLE 在部署时自动设置
✅ **原因**:
- Treasury 合约地址在部署时就确定，固定不变
- 合约到合约的信任关系，不会变动
- 自动设置避免手动操作出错

#### SYSTEM_ROLE 和 PAUSER_ROLE 使用独立脚本
✅ **原因**:
- **人员变动**: 员工离职需要立即撤销权限
- **环境隔离**: 开发/测试/生产环境使用不同钱包
- **密钥轮换**: 定期更换后端服务密钥
- **高可用**: 生产环境需要多个后端钱包
- **灵活性**: 合约上链后仍可随时调整

### 安全最佳实践

1. **部署者安全**
   - 使用硬件钱包进行部署
   - 部署后将 DEFAULT_ADMIN_ROLE 转移给多签

2. **角色最小权限**
   - TREASURY_ROLE: 只授予 Treasury 合约
   - SYSTEM_ROLE: 只能调用 settle，无其他权限

3. **定期审计**
   - 每月运行 `list-roles.ts` 审计角色分配
   - 记录所有角色变更的交易哈希

4. **密钥管理**
   - 生产环境使用 KMS 或硬件钱包
   - 定期轮换 SYSTEM_ROLE 密钥

5. **应急响应**
   - 确保至少 2 个独立的 PAUSER_ROLE 持有者
   - 制定暂停合约的应急流程

## 交付文档
（部署后更新）

`PlatformToken`

合约地址：

ABI文件：

`PlatformTreasury`

合约地址：

ABI文件：

