import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  // 获取地址：优先使用环境变量，其次尝试命令行参数
  const newPauserAddress = process.env.ADDRESS || process.env.WALLET || process.argv.find(arg => arg.startsWith("0x"));

  if (!newPauserAddress) {
    console.error("❌ 错误: 请提供 Pauser 地址");
    console.log("\n使用方式:");
    console.log("ADDRESS=0x地址 npx hardhat run scripts/roles/grant-pauser-role.ts --network sepolia");
    process.exit(1);
  }

  if (!ethers.isAddress(newPauserAddress)) {
    console.error("❌ 错误: 无效的以太坊地址");
    process.exit(1);
  }

  console.log("\n🔑 授予 PAUSER_ROLE\n");

  const [admin] = await ethers.getSigners();
  console.log("操作账户:", admin.address);

  const deploymentsPath = path.join(__dirname, "../..", "deployments.json");
  if (!fs.existsSync(deploymentsPath)) {
    console.error("❌ 错误: 找不到 deployments.json");
    process.exit(1);
  }

  const deployments = JSON.parse(fs.readFileSync(deploymentsPath, "utf8"));
  const treasuryAddress = deployments.contracts.treasury.address;
  const tokenAddress = deployments.contracts.platformToken.address;

  console.log("Treasury 地址:", treasuryAddress);
  console.log("Token 地址:", tokenAddress);
  console.log("新 Pauser:", newPauserAddress);

  const treasury = await ethers.getContractAt("PlatformTreasury", treasuryAddress);
  const token = await ethers.getContractAt("PlatformToken", tokenAddress);

  const PAUSER_ROLE = await treasury.PAUSER_ROLE();

  // 授予 Treasury 的 PAUSER_ROLE
  console.log("\n📝 正在授予 Treasury 的 PAUSER_ROLE...");
  const hasTreasuryRole = await treasury.hasRole(PAUSER_ROLE, newPauserAddress);
  if (!hasTreasuryRole) {
    const tx1 = await treasury.grantRole(PAUSER_ROLE, newPauserAddress);
    await tx1.wait();
    console.log("✅ Treasury PAUSER_ROLE 授予成功");
  } else {
    console.log("⚠️  Treasury PAUSER_ROLE 已存在");
  }

  // 授予 Token 的 PAUSER_ROLE
  console.log("\n📝 正在授予 Token 的 PAUSER_ROLE...");
  const hasTokenRole = await token.hasRole(PAUSER_ROLE, newPauserAddress);
  if (!hasTokenRole) {
    const tx2 = await token.grantRole(PAUSER_ROLE, newPauserAddress);
    await tx2.wait();
    console.log("✅ Token PAUSER_ROLE 授予成功");
  } else {
    console.log("⚠️  Token PAUSER_ROLE 已存在");
  }

  console.log("\n✨ 完成！\n");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("\n❌ 操作失败:", error);
    process.exit(1);
  });
