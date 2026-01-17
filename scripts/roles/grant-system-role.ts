import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  // 获取地址：优先使用环境变量，其次尝试命令行参数
  const newBackendWallet = process.env.ADDRESS || process.env.WALLET || process.argv.find(arg => arg.startsWith("0x"));

  if (!newBackendWallet) {
    console.error("❌ 错误: 请提供后端钱包地址");
    console.log("\n使用方式:");
    console.log("ADDRESS=0x地址 npx hardhat run scripts/roles/grant-system-role.ts --network sepolia");
    console.log("\n示例:");
    console.log("ADDRESS=0x1234... npx hardhat run scripts/roles/grant-system-role.ts --network sepolia");
    process.exit(1);
  }

  // 验证地址格式
  if (!ethers.isAddress(newBackendWallet)) {
    console.error("❌ 错误: 无效的以太坊地址");
    process.exit(1);
  }

  console.log("\n🔑 授予 SYSTEM_ROLE\n");

  const [admin] = await ethers.getSigners();
  console.log("操作账户:", admin.address);

  // 读取部署信息
  const deploymentsPath = path.join(__dirname, "../..", "deployments.json");
  if (!fs.existsSync(deploymentsPath)) {
    console.error("❌ 错误: 找不到 deployments.json");
    console.log("请先运行部署脚本: npx hardhat run scripts/deploy.ts");
    process.exit(1);
  }

  const deployments = JSON.parse(fs.readFileSync(deploymentsPath, "utf8"));
  const treasuryAddress = deployments.contracts.treasury.address;

  console.log("Treasury 地址:", treasuryAddress);
  console.log("新后端钱包:", newBackendWallet);

  // 连接到 Treasury 合约
  const treasury = await ethers.getContractAt("PlatformTreasury", treasuryAddress);

  // 验证操作者是否有管理员权限
  const DEFAULT_ADMIN_ROLE = await treasury.DEFAULT_ADMIN_ROLE();
  const hasAdminRole = await treasury.hasRole(DEFAULT_ADMIN_ROLE, admin.address);

  if (!hasAdminRole) {
    console.error("❌ 错误: 当前账户没有 DEFAULT_ADMIN_ROLE");
    process.exit(1);
  }

  // 检查地址是否已有角色
  const SYSTEM_ROLE = await treasury.SYSTEM_ROLE();
  const hasRole = await treasury.hasRole(SYSTEM_ROLE, newBackendWallet);

  if (hasRole) {
    console.log("⚠️  该地址已拥有 SYSTEM_ROLE");
    process.exit(0);
  }

  // 授予角色
  console.log("\n📝 正在授予 SYSTEM_ROLE...");
  const tx = await treasury.grantRole(SYSTEM_ROLE, newBackendWallet);
  console.log("交易哈希:", tx.hash);

  await tx.wait();
  console.log("✅ SYSTEM_ROLE 授予成功!");

  // 验证
  const verified = await treasury.hasRole(SYSTEM_ROLE, newBackendWallet);
  console.log("\n🔍 验证结果:", verified ? "✅ 已授予" : "❌ 失败");

  console.log("\n✨ 完成！\n");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("\n❌ 操作失败:", error);
    process.exit(1);
  });
