import * as fs from "fs";
import { ethers } from "hardhat";
import * as path from "path";

async function main() {
  console.log("\n🔍 查询角色配置\n");

  const [signer] = await ethers.getSigners();
  console.log("查询账户:", signer.address);

  const deploymentsPath = path.join(__dirname, "../..", "deployments.json");
  if (!fs.existsSync(deploymentsPath)) {
    console.error("❌ 错误: 找不到 deployments.json");
    process.exit(1);
  }

  const deployments = JSON.parse(fs.readFileSync(deploymentsPath, "utf8"));
  const treasuryAddress = deployments.contracts.treasury.address;
  const tokenAddress = deployments.contracts.platformToken.address;

  const treasury = await ethers.getContractAt("PlatformTreasury", treasuryAddress);
  const token = await ethers.getContractAt("PlatformToken", tokenAddress);

  // 获取角色标识符
  const DEFAULT_ADMIN_ROLE = await treasury.DEFAULT_ADMIN_ROLE();
  const TREASURY_ROLE = await token.TREASURY_ROLE();
  const SYSTEM_ROLE = await treasury.SYSTEM_ROLE();
  const PAUSER_ROLE = await treasury.PAUSER_ROLE();

  console.log("=".repeat(80));
  console.log("📋 合约地址");
  console.log("=".repeat(80));
  console.log("Token:    ", tokenAddress);
  console.log("Treasury: ", treasuryAddress);

  console.log("\n" + "=".repeat(80));
  console.log("🔑 角色标识符");
  console.log("=".repeat(80));
  console.log("DEFAULT_ADMIN_ROLE:", DEFAULT_ADMIN_ROLE);
  console.log("TREASURY_ROLE:     ", TREASURY_ROLE);
  console.log("SYSTEM_ROLE:       ", SYSTEM_ROLE);
  console.log("PAUSER_ROLE:       ", PAUSER_ROLE);

  console.log("\n" + "=".repeat(80));
  console.log("👤 当前账户的角色");
  console.log("=".repeat(80));

  // Token 角色
  console.log("\nPlatformToken:");
  console.log("  - DEFAULT_ADMIN_ROLE:", await token.hasRole(DEFAULT_ADMIN_ROLE, signer.address));
  console.log("  - TREASURY_ROLE:     ", await token.hasRole(TREASURY_ROLE, signer.address));
  console.log("  - PAUSER_ROLE:       ", await token.hasRole(PAUSER_ROLE, signer.address));

  // Treasury 角色
  console.log("\nPlatformTreasury:");
  console.log("  - DEFAULT_ADMIN_ROLE:", await treasury.hasRole(DEFAULT_ADMIN_ROLE, signer.address));
  console.log("  - SYSTEM_ROLE:       ", await treasury.hasRole(SYSTEM_ROLE, signer.address));
  console.log("  - PAUSER_ROLE:       ", await treasury.hasRole(PAUSER_ROLE, signer.address));

  console.log("\n" + "=".repeat(80));
  console.log("🏢 重要角色持有者");
  console.log("=".repeat(80));

  // Treasury 合约是否有 TREASURY_ROLE
  const treasuryHasTreasuryRole = await token.hasRole(TREASURY_ROLE, treasuryAddress);
  console.log("\nTreasury 合约:");
  console.log("  - 拥有 TREASURY_ROLE:", treasuryHasTreasuryRole ? "✅" : "❌");

  console.log("\n" + "=".repeat(80));
  console.log("ℹ️  说明");
  console.log("=".repeat(80));
  console.log("- DEFAULT_ADMIN_ROLE: 可以管理所有角色");
  console.log("- TREASURY_ROLE: 可以 mint/burn 平台代币 (应该只有 Treasury 合约)");
  console.log("- SYSTEM_ROLE: 可以执行账单结算 (后端服务)");
  console.log("- PAUSER_ROLE: 可以暂停/恢复合约 (安全团队)");

  console.log("\n✨ 完成！\n");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("\n❌ 查询失败:", error);
    process.exit(1);
  });
