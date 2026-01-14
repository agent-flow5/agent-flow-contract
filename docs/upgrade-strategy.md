# 合约升级策略

## 核心原则：智能合约不可变

**一旦部署，合约代码无法修改。** 这是区块链的基本特性。

- ✅ 改代码 → 必须重新部署 → **地址会变**
- ✅ 调用函数 → 不需要重新部署 → **地址不变**

---

## 开发阶段：频繁重新部署

### 本地开发
```bash
# 每次改代码都重新部署
npx hardhat node  # 终端1: 启动节点
npx hardhat run scripts/deploy.ts --network localhost  # 终端2: 部署

# 地址变了没关系，因为是本地测试
```

### 测试网部署（Sepolia）
```bash
# 初次部署
npx hardhat run scripts/deploy.ts --network sepolia

# 发现 bug，改代码后重新部署
npx hardhat run scripts/deploy.ts --network sepolia
# ⚠️ 地址会变！需要通知前端/后端更新地址
```

**问题：每次地址都变，前后端都要更新配置。**

---

## 生产阶段：避免地址变化

### 方案 1: 不升级，部署新版本（简单）

**适用场景：小型项目，用户量少**

```bash
# 部署新版本
npx hardhat run scripts/deploy.ts --network mainnet
# 新地址: 0x新合约地址...

# 旧合约依然存在，用户需要手动迁移
```

**流程：**
1. 部署新合约
2. 暂停旧合约（`pause()`）
3. 通知用户迁移资产
4. 前端切换到新地址

**优点：**
- 简单，无需额外开发
- 旧合约可以保留作为历史记录

**缺点：**
- 用户体验差（需要手动迁移）
- 流动性分散（一部分资产在旧合约）

---

### 方案 2: 代理模式（推荐）

**适用场景：生产环境，需要无缝升级**

使用 OpenZeppelin 的 Upgradeable Contracts：

```solidity
// 使用 UUPS 代理模式
import "@openzeppelin/contracts-upgradeable/token/ERC20/ERC20Upgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";

contract PlatformTokenV1 is ERC20Upgradeable, UUPSUpgradeable {
    function initialize() public initializer {
        __ERC20_init("Agent Platform Token", "APT");
    }

    function _authorizeUpgrade(address) internal override onlyRole(DEFAULT_ADMIN_ROLE) {}
}
```

**升级流程：**
```bash
# 初次部署（通过代理）
npx hardhat run scripts/deploy-proxy.ts --network mainnet
# 代理地址: 0xProxy（永远不变）
# 实现地址: 0xV1

# 升级到 V2
npx hardhat run scripts/upgrade-proxy.ts --network mainnet
# 代理地址: 0xProxy（不变！）
# 实现地址: 0xV2（新）
```

**优点：**
- 地址永远不变
- 用户无感知升级
- 状态数据保留

**缺点：**
- 需要额外开发（代理合约）
- Gas 费稍高
- 升级有风险（需要充分测试）

---

### 方案 3: 配置分离（折中）

**适用场景：核心逻辑不变，但地址/参数需要调整**

```solidity
contract PlatformTreasury {
    // 可以更新的配置
    address public usdtToken;  // 可以更换 USDT 地址
    address public platformToken;  // 可以更换 Token 地址

    function updateUSDTAddress(address newUsdt) external onlyRole(DEFAULT_ADMIN_ROLE) {
        usdtToken = newUsdt;
    }
}
```

**优点：**
- 不需要代理模式
- 部分配置可以动态更新
- Gas 费低

**缺点：**
- 只能修改配置，不能改逻辑
- 如果逻辑有 bug，还是要重新部署

---

## 实际工作流程

### 开发 → 测试网 → 主网

```mermaid
graph LR
    A[本地开发] -->|频繁部署| B[Sepolia 测试]
    B -->|稳定后| C[主网部署]
    C -->|发现 bug| D[代理升级 or 新版本]
```

### 阶段 1: 本地开发（地址无所谓）
```bash
# 改代码 → 重新部署 → 测试 → 改代码 → 重新部署
npx hardhat run scripts/deploy.ts --network localhost
```

### 阶段 2: Sepolia 测试网（地址尽量稳定）
```bash
# 初次部署
npx hardhat run scripts/deploy.ts --network sepolia
# 记录地址: Token=0xAAA, Treasury=0xBBB

# 小修改（只改 Treasury）
USDT_ADDRESS=0x旧USDT DEPLOY_TREASURY=true \
npx hardhat run scripts/deploy-flexible.ts --network sepolia
# Token 地址不变！只有 Treasury 地址变了
```

### 阶段 3: 主网（地址绝对不能变）
```bash
# 选项 1: 使用代理模式（推荐）
npx hardhat run scripts/deploy-proxy.ts --network mainnet

# 选项 2: 不升级，部署新版本并迁移
npx hardhat run scripts/deploy.ts --network mainnet
```

---

## 具体问题解答

### Q1: 改了代码，必须重新部署吗？
**是的。** 合约代码不可变。

### Q2: 重新部署后地址会变吗？
**是的。** 除非使用代理模式。

### Q3: 每次都要部署三个合约吗？
**不一定。** 使用 `deploy-flexible.ts`：

```bash
# 只重新部署 Token（复用 USDT）
USDT_ADDRESS=0x旧USDT DEPLOY_TOKEN=true \
npx hardhat run scripts/deploy-flexible.ts --network sepolia

# 只重新部署 Treasury（复用 USDT 和 Token）
USDT_ADDRESS=0x旧USDT TOKEN_ADDRESS=0x旧Token DEPLOY_TREASURY=true \
npx hardhat run scripts/deploy-flexible.ts --network sepolia
```

### Q4: Sepolia 上需要部署 MockUSDT 吗？
**不需要。** Sepolia 有公共的 USDT 测试币，或者你可以部署一次后一直复用：

```bash
# 使用 Sepolia 上的 USDT（假设地址是 0x123...）
USDT_ADDRESS=0x123... npx hardhat run scripts/deploy.ts --network sepolia
```

### Q5: 如何通知前端/后端地址变了？
1. **手动方式：** 前后端读取 `deployments.json`
2. **自动方式：** 使用环境变量或配置服务
3. **最佳实践：** 在测试网稳定后再部署主网，避免频繁变更

---

## 推荐方案

### 当前项目（MVP 阶段）
- **本地/测试网：** 直接重新部署，不用代理（简单）
- **测试网稳定后：** 尽量避免重新部署
- **主网上线前：** 考虑引入代理模式

### 未来迭代（生产阶段）
- 使用 OpenZeppelin Upgradeable Contracts
- UUPS 代理模式（比 Transparent Proxy 更省 gas）
- 多签钱包控制升级权限

---

## 工具脚本使用

### 全部重新部署
```bash
npx hardhat run scripts/deploy.ts --network sepolia
```

### 只部署单个合约
```bash
# 只部署 Token（复用 USDT 和 Treasury）
USDT_ADDRESS=0x... DEPLOY_TOKEN=true \
npx hardhat run scripts/deploy-flexible.ts --network sepolia

# 只部署 Treasury（复用 USDT 和 Token）
USDT_ADDRESS=0x... TOKEN_ADDRESS=0x... DEPLOY_TREASURY=true \
npx hardhat run scripts/deploy-flexible.ts --network sepolia
```

### 查看角色配置
```bash
npx hardhat run scripts/roles/list-roles.ts --network sepolia
```

---

## 最佳实践

1. **开发阶段：** 频繁部署，快速迭代
2. **测试网阶段：** 尽量稳定，减少地址变更
3. **主网部署：** 充分测试，使用代理模式
4. **升级前：** 审计代码，多签控制
5. **升级后：** 验证合约，监控异常

---

## 相关链接

- [OpenZeppelin Upgradeable Contracts](https://docs.openzeppelin.com/contracts/4.x/upgradeable)
- [UUPS vs Transparent Proxy](https://docs.openzeppelin.com/contracts/4.x/api/proxy#UUPSUpgradeable)
- [Hardhat Deploy Plugin](https://github.com/wighawag/hardhat-deploy)
