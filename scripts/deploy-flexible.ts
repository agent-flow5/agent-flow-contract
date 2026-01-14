import { ethers } from "hardhat";
import * as fs from "fs";

/**
 * 灵活部署脚本 - 支持独立部署单个合约
 *
 * 使用方法:
 * 1. 全部部署: npx hardhat run scripts/deploy-flexible.ts --network localhost
 * 2. 只部署 Token: DEPLOY_TOKEN=true npx hardhat run scripts/deploy-flexible.ts --network localhost
 * 3. 只部署 Treasury: DEPLOY_TREASURY=true npx hardhat run scripts/deploy-flexible.ts --network localhost
 * 4. 使用已有的 USDT: USDT_ADDRESS=0x... npx hardhat run scripts/deploy-flexible.ts --network localhost
 */
async function main() {
  const [deployer] = await ethers.getSigners();
  const network = await ethers.provider.getNetwork();

  console.log("🚀 开始部署合约...\n");
  console.log("📍 部署信息:");
  console.log(`Network: ${network.name}`);
  console.log(`ChainId: ${network.chainId}`);
  console.log(`Deployer: ${deployer.address}`);
  console.log(`Balance: ${ethers.formatEther(await ethers.provider.getBalance(deployer.address))} ETH\n`);

  // 读取现有部署信息（如果有）
  const deploymentFile = "./deployments.json";
  let existingDeployment: any = {};
  if (fs.existsSync(deploymentFile)) {
    existingDeployment = JSON.parse(fs.readFileSync(deploymentFile, "utf8"));
    console.log("📋 发现已有部署记录");
  }

  const deployment: any = {
    network: network.name,
    chainId: network.chainId.toString(),
    deployer: deployer.address,
    timestamp: new Date().toISOString(),
    contracts: {},
    roles: {},
  };

  // ==========================================
  // 1. 部署或复用 MockUSDT
  // ==========================================
  let usdtAddress = process.env.USDT_ADDRESS;

  if (usdtAddress) {
    console.log(`📌 使用已有的 USDT: ${usdtAddress}`);
    deployment.contracts.mockUSDT = {
      address: usdtAddress,
      name: "USDT (Existing)",
      symbol: "USDT",
    };
  } else if (process.env.DEPLOY_USDT !== "false") {
    console.log("📝 部署 MockUSDT...");
    const MockUSDT = await ethers.getContractFactory("MockUSDT");
    const mockUSDT = await MockUSDT.deploy();
    await mockUSDT.waitForDeployment();
    usdtAddress = await mockUSDT.getAddress();

    console.log(`✅ MockUSDT 部署成功: ${usdtAddress}\n`);
    deployment.contracts.mockUSDT = {
      address: usdtAddress,
      name: await mockUSDT.name(),
      symbol: await mockUSDT.symbol(),
    };
  } else {
    // 复用已有的
    if (existingDeployment.contracts?.mockUSDT) {
      usdtAddress = existingDeployment.contracts.mockUSDT.address;
      deployment.contracts.mockUSDT = existingDeployment.contracts.mockUSDT;
      console.log(`📌 复用已有的 USDT: ${usdtAddress}\n`);
    } else {
      throw new Error("未找到 USDT 地址，请设置 USDT_ADDRESS 或部署新的");
    }
  }

  // ==========================================
  // 2. 部署或复用 PlatformToken
  // ==========================================
  let tokenAddress: string;

  if (process.env.DEPLOY_TOKEN === "true" || !existingDeployment.contracts?.platformToken) {
    console.log("📝 部署 PlatformToken...");
    const PlatformToken = await ethers.getContractFactory("PlatformToken");
    const platformToken = await PlatformToken.deploy();
    await platformToken.waitForDeployment();
    tokenAddress = await platformToken.getAddress();

    console.log(`✅ PlatformToken 部署成功: ${tokenAddress}`);
    console.log(`   Name: ${await platformToken.name()}`);
    console.log(`   Symbol: ${await platformToken.symbol()}\n`);

    deployment.contracts.platformToken = {
      address: tokenAddress,
      name: await platformToken.name(),
      symbol: await platformToken.symbol(),
    };
  } else {
    // 复用已有的
    tokenAddress = existingDeployment.contracts.platformToken.address;
    deployment.contracts.platformToken = existingDeployment.contracts.platformToken;
    console.log(`📌 复用已有的 Token: ${tokenAddress}\n`);
  }

  // ==========================================
  // 3. 部署或复用 PlatformTreasury
  // ==========================================
  let treasuryAddress: string;

  if (process.env.DEPLOY_TREASURY === "true" || !existingDeployment.contracts?.treasury) {
    console.log("📝 部署 PlatformTreasury...");
    const PlatformTreasury = await ethers.getContractFactory("PlatformTreasury");
    const treasury = await PlatformTreasury.deploy(usdtAddress, tokenAddress);
    await treasury.waitForDeployment();
    treasuryAddress = await treasury.getAddress();

    console.log(`✅ PlatformTreasury 部署成功: ${treasuryAddress}\n`);

    deployment.contracts.treasury = {
      address: treasuryAddress,
      name: "Platform Treasury",
    };

    // ==========================================
    // 4. 自动授予 TREASURY_ROLE
    // ==========================================
    console.log("🔐 授予 Treasury 合约 TREASURY_ROLE...");
    const platformToken = await ethers.getContractAt("PlatformToken", tokenAddress);
    const TREASURY_ROLE = ethers.keccak256(ethers.toUtf8Bytes("TREASURY_ROLE"));

    const tx = await platformToken.grantRole(TREASURY_ROLE, treasuryAddress);
    await tx.wait();
    console.log("✅ TREASURY_ROLE 已授予\n");

    deployment.roles = {
      defaultAdmin: deployer.address,
      treasury: treasuryAddress,
      system: "需要使用独立脚本授予",
      pauser: "需要使用独立脚本授予",
    };
  } else {
    // 复用已有的
    treasuryAddress = existingDeployment.contracts.treasury.address;
    deployment.contracts.treasury = existingDeployment.contracts.treasury;
    deployment.roles = existingDeployment.roles;
    console.log(`📌 复用已有的 Treasury: ${treasuryAddress}\n`);
  }

  // ==========================================
  // 5. 保存部署信息
  // ==========================================
  fs.writeFileSync(deploymentFile, JSON.stringify(deployment, null, 2));
  console.log(`💾 部署信息已保存到 ${deploymentFile}\n`);

  // ==========================================
  // 6. 部署总结
  // ==========================================
  console.log("=" .repeat(60));
  console.log("🎉 部署完成！\n");
  console.log("📋 合约地址:");
  console.log(`MockUSDT:        ${deployment.contracts.mockUSDT.address}`);
  console.log(`PlatformToken:   ${deployment.contracts.platformToken.address}`);
  console.log(`PlatformTreasury: ${deployment.contracts.treasury.address}\n`);

  console.log("🔐 角色配置:");
  console.log(`DEFAULT_ADMIN: ${deployment.roles.defaultAdmin}`);
  console.log(`TREASURY_ROLE: ${deployment.roles.treasury} ✅ 已自动设置`);
  console.log(`SYSTEM_ROLE:   ${deployment.roles.system}`);
  console.log(`PAUSER_ROLE:   ${deployment.roles.pauser}\n`);

  console.log("📝 后续步骤:");
  console.log("1. 授予后端服务 SYSTEM_ROLE:");
  console.log(`   npx hardhat run scripts/roles/grant-system-role.ts --network ${network.name} -- <backend-address>`);
  console.log("\n2. 授予安全团队 PAUSER_ROLE:");
  console.log(`   npx hardhat run scripts/roles/grant-pauser-role.ts --network ${network.name} -- <pauser-address>`);
  console.log("\n3. 验证合约（Sepolia）:");
  console.log(`   npx hardhat verify --network sepolia ${deployment.contracts.platformToken.address}`);
  console.log("=" .repeat(60));
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
