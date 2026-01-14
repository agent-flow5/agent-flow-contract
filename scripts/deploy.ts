import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  console.log("\n🚀 开始部署 Agent Market 合约...\n");

  const [deployer] = await ethers.getSigners();
  console.log("部署账户:", deployer.address);
  console.log("账户余额:", ethers.formatEther(await ethers.provider.getBalance(deployer.address)), "ETH\n");

  // 1. 部署 MockUSDT (仅测试网)
  console.log("📝 部署 MockUSDT...");
  const MockUSDTFactory = await ethers.getContractFactory("MockUSDT");
  const mockUSDT = await MockUSDTFactory.deploy();
  await mockUSDT.waitForDeployment();
  const mockUSDTAddress = await mockUSDT.getAddress();
  console.log("✅ MockUSDT 部署到:", mockUSDTAddress);

  // 2. 部署 PlatformToken
  console.log("\n📝 部署 PlatformToken...");
  const PlatformTokenFactory = await ethers.getContractFactory("PlatformToken");
  const platformToken = await PlatformTokenFactory.deploy();
  await platformToken.waitForDeployment();
  const platformTokenAddress = await platformToken.getAddress();
  console.log("✅ PlatformToken 部署到:", platformTokenAddress);

  // 3. 部署 PlatformTreasury
  console.log("\n📝 部署 PlatformTreasury...");
  const PlatformTreasuryFactory = await ethers.getContractFactory("PlatformTreasury");
  const treasury = await PlatformTreasuryFactory.deploy(mockUSDTAddress, platformTokenAddress);
  await treasury.waitForDeployment();
  const treasuryAddress = await treasury.getAddress();
  console.log("✅ PlatformTreasury 部署到:", treasuryAddress);

  // 4. 授予 TREASURY_ROLE 给 Treasury 合约
  console.log("\n🔑 配置角色...");
  const TREASURY_ROLE = await platformToken.TREASURY_ROLE();
  const grantTx = await platformToken.grantRole(TREASURY_ROLE, treasuryAddress);
  await grantTx.wait();
  console.log("✅ 已授予 TREASURY_ROLE 给 Treasury 合约");

  // 5. 验证角色配置
  console.log("\n🔍 验证角色配置...");
  const hasTreasuryRole = await platformToken.hasRole(TREASURY_ROLE, treasuryAddress);
  const hasAdminRole = await platformToken.hasRole(
    await platformToken.DEFAULT_ADMIN_ROLE(),
    deployer.address
  );

  if (!hasTreasuryRole) {
    throw new Error("❌ Treasury 角色配置失败");
  }
  if (!hasAdminRole) {
    throw new Error("❌ Admin 角色配置失败");
  }
  console.log("✅ 角色配置验证通过");

  // 6. 保存部署信息
  const deployments = {
    network: (await ethers.provider.getNetwork()).name,
    chainId: (await ethers.provider.getNetwork()).chainId.toString(),
    deployer: deployer.address,
    timestamp: new Date().toISOString(),
    contracts: {
      mockUSDT: {
        address: mockUSDTAddress,
        name: "Mock USDT",
        symbol: "USDT",
      },
      platformToken: {
        address: platformTokenAddress,
        name: "Agent Platform Token",
        symbol: "APT",
      },
      treasury: {
        address: treasuryAddress,
        name: "Platform Treasury",
      },
    },
    roles: {
      defaultAdmin: deployer.address,
      treasury: treasuryAddress,
      system: "需要使用独立脚本授予",
      pauser: "需要使用独立脚本授予",
    },
  };

  const deploymentsPath = path.join(__dirname, "..", "deployments.json");
  fs.writeFileSync(deploymentsPath, JSON.stringify(deployments, null, 2));
  console.log("\n💾 部署信息已保存到:", deploymentsPath);

  // 7. 输出摘要
  console.log("\n" + "=".repeat(60));
  console.log("📋 部署摘要");
  console.log("=".repeat(60));
  console.log("MockUSDT:         ", mockUSDTAddress);
  console.log("PlatformToken:    ", platformTokenAddress);
  console.log("PlatformTreasury: ", treasuryAddress);
  console.log("=".repeat(60));

  console.log("\n⚠️  重要提示:");
  console.log("1. TREASURY_ROLE 已自动授予 Treasury 合约");
  console.log("2. 需要使用独立脚本授予 SYSTEM_ROLE 给后端服务");
  console.log("3. 需要使用独立脚本授予 PAUSER_ROLE 给安全团队");

  console.log("\n📝 后续步骤:");
  console.log("# 授予 SYSTEM_ROLE (后端服务)");
  console.log(`npx hardhat run scripts/roles/grant-system-role.ts --network <network> <backend-address>`);
  console.log("\n# 授予 PAUSER_ROLE (安全团队)");
  console.log(`npx hardhat run scripts/roles/grant-pauser-role.ts --network <network> <pauser-address>`);

  // 如果是测试网，输出验证命令
  const network = (await ethers.provider.getNetwork()).name;
  if (network === "sepolia") {
    console.log("\n🔍 Etherscan 验证命令:");
    console.log(`npx hardhat verify --network sepolia ${mockUSDTAddress}`);
    console.log(`npx hardhat verify --network sepolia ${platformTokenAddress}`);
    console.log(`npx hardhat verify --network sepolia ${treasuryAddress} ${mockUSDTAddress} ${platformTokenAddress}`);
  }

  console.log("\n✨ 部署完成！\n");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("\n❌ 部署失败:", error);
    process.exit(1);
  });
