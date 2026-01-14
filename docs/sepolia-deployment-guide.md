# Sepolia 测试网部署指南

## 准备工作

### 1. 创建 `.env` 文件
```bash
cp .env.example .env
```

### 2. 配置环境变量

编辑 `.env` 文件：

```env
# 部署账户私钥（从 MetaMask 导出）
# ⚠️ 警告：只用于测试网！不要使用主网私钥！
PRIVATE_KEY=0x你的私钥

# Sepolia RPC URL（选择一个）
# 选项1: Infura (需要注册 https://infura.io)
SEPOLIA_RPC_URL=https://sepolia.infura.io/v3/YOUR_PROJECT_ID

# 选项2: Alchemy (需要注册 https://alchemy.com)
SEPOLIA_RPC_URL=https://eth-sepolia.g.alchemy.com/v2/YOUR_API_KEY

# 选项3: 公共节点（免费但可能不稳定）
SEPOLIA_RPC_URL=https://rpc.sepolia.org

# Etherscan API Key（用于验证合约，可选）
# 注册: https://etherscan.io/apis
ETHERSCAN_API_KEY=你的API密钥
```

### 3. 获取 Sepolia ETH

部署合约需要支付 gas 费（约 0.01-0.05 ETH）。

**免费水龙头：**
- [Alchemy Sepolia Faucet](https://sepoliafaucet.com/) - 推荐
- [Infura Sepolia Faucet](https://www.infura.io/faucet/sepolia)
- [QuickNode Faucet](https://faucet.quicknode.com/ethereum/sepolia)

**步骤：**
1. 访问水龙头网站
2. 输入你的钱包地址（部署账户）
3. 等待接收 0.5-1 ETH（测试币）

---

## 部署流程

### 方案 A: 部署所有合约（包括 MockUSDT）

**推荐用于测试网，因为可以自由铸造 USDT。**

```bash
# 1. 编译合约
pnpm compile

# 2. 部署到 Sepolia
npx hardhat run scripts/deploy.ts --network sepolia

# 输出示例：
# 🚀 开始部署合约...
#
# 📍 部署信息:
# Network: sepolia
# ChainId: 11155111
# Deployer: 0xYourAddress
# Balance: 0.5 ETH
#
# 📝 部署 MockUSDT...
# ✅ MockUSDT 部署成功: 0xUSDTAddress
#
# 📝 部署 PlatformToken...
# ✅ PlatformToken 部署成功: 0xTokenAddress
#
# 📝 部署 PlatformTreasury...
# ✅ PlatformTreasury 部署成功: 0xTreasuryAddress
#
# 🔐 授予 Treasury 合约 TREASURY_ROLE...
# ✅ TREASURY_ROLE 已授予
#
# 💾 部署信息已保存到 deployments.json
```

### 方案 B: 使用已有的 USDT 合约

**如果 Sepolia 上有可用的 USDT 测试合约：**

```bash
# 指定已有的 USDT 地址
USDT_ADDRESS=0x已有的USDT合约地址 \
npx hardhat run scripts/deploy.ts --network sepolia
```

---

## 部署后操作

### 1. 验证合约（推荐）

验证后可以在 Etherscan 上查看源代码并交互。

```bash
# 验证 MockUSDT
npx hardhat verify --network sepolia <MockUSDT地址>

# 验证 PlatformToken
npx hardhat verify --network sepolia <PlatformToken地址>

# 验证 PlatformTreasury
npx hardhat verify --network sepolia <PlatformTreasury地址> \
  <USDT地址> <PlatformToken地址>
```

### 2. 授予后端服务权限

```bash
# 授予 SYSTEM_ROLE 给后端服务
npx hardhat run scripts/roles/grant-system-role.ts \
  --network sepolia -- 0x后端钱包地址

# 授予 PAUSER_ROLE 给安全团队
npx hardhat run scripts/roles/grant-pauser-role.ts \
  --network sepolia -- 0x安全团队地址
```

### 3. 查看角色配置

```bash
npx hardhat run scripts/roles/list-roles.ts --network sepolia
```

---

## 测试部署的合约

### 1. 铸造 USDT 测试币

如果你部署了 MockUSDT，可以给任何地址铸造测试币：

```typescript
// scripts/mint-usdt.ts
import { ethers } from "hardhat";
import deployment from "../deployments.json";

async function main() {
  const [deployer] = await ethers.getSigners();
  const usdt = await ethers.getContractAt("MockUSDT", deployment.contracts.mockUSDT.address);

  // 给自己铸造 10000 USDT
  const amount = ethers.parseUnits("10000", 6);
  const tx = await usdt.mint(deployer.address, amount);
  await tx.wait();

  console.log(`✅ 铸造 10000 USDT 给 ${deployer.address}`);
}

main();
```

运行：
```bash
npx hardhat run scripts/mint-usdt.ts --network sepolia
```

### 2. 测试充值流程

```typescript
// 1. 授权 Treasury 使用 USDT
await usdt.approve(treasuryAddress, ethers.parseUnits("100", 6));

// 2. 充值 100 USDT
await treasury.deposit(ethers.parseUnits("100", 6), userAddress);

// 3. 检查 APT 余额
const balance = await platformToken.balanceOf(userAddress);
console.log(`APT 余额: ${ethers.formatUnits(balance, 6)}`);
```

---

## 在 Etherscan 上查看

部署成功后，可以在 Sepolia Etherscan 上查看合约：

- MockUSDT: `https://sepolia.etherscan.io/address/<MockUSDT地址>`
- PlatformToken: `https://sepolia.etherscan.io/address/<PlatformToken地址>`
- PlatformTreasury: `https://sepolia.etherscan.io/address/<PlatformTreasury地址>`

**验证后可以在网页上直接调用合约：**
1. 访问合约地址
2. 点击 "Contract" 标签
3. 点击 "Write Contract"
4. 连接 MetaMask
5. 调用合约函数

---

## 常见问题

### Q1: 部署失败：insufficient funds
**原因：** 账户 ETH 不足以支付 gas 费。

**解决：** 从水龙头获取更多 Sepolia ETH。

### Q2: 部署失败：HH117 Empty string for network URL
**原因：** `.env` 文件中的 `SEPOLIA_RPC_URL` 未设置。

**解决：** 检查 `.env` 文件，确保 RPC URL 正确填写。

### Q3: 验证失败：Already Verified
**原因：** 合约已经验证过了。

**解决：** 无需重复验证，直接使用即可。

### Q4: 测试网上需要部署 MockUSDT 吗？
**是的！** 除非 Sepolia 上有可用的 USDT 测试合约，否则需要部署自己的 MockUSDT。

**优点：**
- 可以随意铸造测试币
- 完全可控
- 不依赖第三方

### Q5: 部署后地址会变吗？
**不会。** 一旦部署成功，合约地址永久固定在 Sepolia 测试网上。

---

## 部署检查清单

部署前：
- [ ] 创建并配置 `.env` 文件
- [ ] 获取 Sepolia ETH（至少 0.05 ETH）
- [ ] 测试 RPC 连接 `curl $SEPOLIA_RPC_URL`
- [ ] 编译合约 `pnpm compile`

部署中：
- [ ] 运行部署脚本
- [ ] 确认所有合约部署成功
- [ ] 记录合约地址（保存在 `deployments.json`）

部署后：
- [ ] 验证合约源代码
- [ ] 授予 SYSTEM_ROLE 和 PAUSER_ROLE
- [ ] 测试充值/提现/结算流程
- [ ] 在 Etherscan 上确认所有交易

---

## 生产环境注意事项

**Sepolia 是测试网，不要在主网使用以下做法：**

❌ 不要使用 `MockUSDT`（主网使用真实 USDT）
❌ 不要使用测试私钥
❌ 不要跳过审计
❌ 不要单签管理员权限（使用多签）

**主网部署前：**
1. 完整的安全审计
2. 使用硬件钱包或多签
3. 使用真实的 USDT 合约
4. 设置时间锁
5. 购买保险（可选）

---

## 相关资源

- [Sepolia Testnet Info](https://sepolia.dev/)
- [Hardhat Documentation](https://hardhat.org/docs)
- [Etherscan Sepolia](https://sepolia.etherscan.io/)
- [OpenZeppelin Contracts](https://docs.openzeppelin.com/contracts/)
