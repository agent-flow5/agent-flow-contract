import { ethers } from "hardhat";
import * as fs from "fs";

/**
 * 测试已部署的合约
 * 使用方法: npx hardhat run scripts/test-deployed.ts --network localhost
 */
async function main() {
  // 读取部署信息
  const deploymentFile = "./deployments.json";
  if (!fs.existsSync(deploymentFile)) {
    console.error("❌ deployments.json 不存在，请先运行部署脚本");
    return;
  }

  const deployment = JSON.parse(fs.readFileSync(deploymentFile, "utf8"));
  const { mockUSDT, platformToken, treasury } = deployment.contracts;

  console.log("📋 加载已部署的合约...\n");
  console.log(`MockUSDT: ${mockUSDT.address}`);
  console.log(`PlatformToken: ${platformToken.address}`);
  console.log(`Treasury: ${treasury.address}\n`);

  // 获取合约实例
  const usdt = await ethers.getContractAt("MockUSDT", mockUSDT.address);
  const token = await ethers.getContractAt("PlatformToken", platformToken.address);
  const treasuryContract = await ethers.getContractAt(
    "PlatformTreasury",
    treasury.address
  );

  // 获取测试账户
  const [deployer, user1, user2, backend] = await ethers.getSigners();

  console.log("👥 测试账户:");
  console.log(`Deployer: ${deployer.address}`);
  console.log(`User1: ${user1.address}`);
  console.log(`User2: ${user2.address}`);
  console.log(`Backend: ${backend.address}\n`);

  // ========================================
  // 测试 1: 授予 SYSTEM_ROLE 给后端账户
  // ========================================
  console.log("🔐 测试 1: 授予 SYSTEM_ROLE");
  const SYSTEM_ROLE = ethers.keccak256(ethers.toUtf8Bytes("SYSTEM_ROLE"));
  const hasRoleBefore = await treasuryContract.hasRole(SYSTEM_ROLE, backend.address);
  console.log(`Backend 是否有 SYSTEM_ROLE (授予前): ${hasRoleBefore}`);

  if (!hasRoleBefore) {
    const tx = await treasuryContract.grantRole(SYSTEM_ROLE, backend.address);
    await tx.wait();
    console.log("✅ 已授予 SYSTEM_ROLE 给 Backend");
  }

  const hasRoleAfter = await treasuryContract.hasRole(SYSTEM_ROLE, backend.address);
  console.log(`Backend 是否有 SYSTEM_ROLE (授予后): ${hasRoleAfter}\n`);

  // ========================================
  // 测试 2: 用户充值 USDT 换 APT
  // ========================================
  console.log("💰 测试 2: 用户充值");
  const depositAmount = ethers.parseUnits("100", 6); // 100 USDT

  // 铸造 USDT 给 user1
  console.log("Minting 100 USDT to User1...");
  await usdt.mint(user1.address, depositAmount);
  const usdtBalance = await usdt.balanceOf(user1.address);
  console.log(`User1 USDT 余额: ${ethers.formatUnits(usdtBalance, 6)} USDT`);

  // User1 授权 Treasury 使用 USDT
  console.log("User1 授权 Treasury 使用 USDT...");
  await usdt.connect(user1).approve(treasury.address, depositAmount);

  // User1 充值
  console.log("User1 充值 100 USDT...");
  await treasuryContract.connect(user1).deposit(depositAmount, user1.address);

  const aptBalance = await token.balanceOf(user1.address);
  console.log(`✅ User1 APT 余额: ${ethers.formatUnits(aptBalance, 6)} APT\n`);

  // ========================================
  // 测试 3: 后端结算账单
  // ========================================
  console.log("📝 测试 3: 账单结算");
  const billId = ethers.keccak256(ethers.toUtf8Bytes("bill-001"));
  const settlementAmount = ethers.parseUnits("50", 6); // 50 APT

  // User1 授权 Treasury 使用 APT
  console.log("User1 授权 Treasury 销毁 APT...");
  await token.connect(user1).approve(treasury.address, settlementAmount);

  // Backend 结算账单：User1 支付 50 APT 给 User2
  console.log("Backend 结算账单: User1 -> User2 (50 APT)...");
  await treasuryContract
    .connect(backend)
    .settle(billId, user1.address, user2.address, settlementAmount);

  const user1AptAfter = await token.balanceOf(user1.address);
  const user2AptAfter = await token.balanceOf(user2.address);
  console.log(`✅ User1 APT 余额: ${ethers.formatUnits(user1AptAfter, 6)} APT`);
  console.log(`✅ User2 APT 余额: ${ethers.formatUnits(user2AptAfter, 6)} APT`);

  const isSettled = await treasuryContract.isSettled(billId);
  console.log(`账单状态: ${isSettled ? "已结算" : "未结算"}\n`);

  // ========================================
  // 测试 4: User2 提现 APT 换回 USDT
  // ========================================
  console.log("💵 测试 4: User2 提现");
  const withdrawAmount = ethers.parseUnits("30", 6); // 30 APT

  // User2 授权 Treasury 使用 APT
  console.log("User2 授权 Treasury 使用 APT...");
  await token.connect(user2).approve(treasury.address, withdrawAmount);

  // User2 提现
  console.log("User2 提现 30 APT...");
  await treasuryContract.connect(user2).withdraw(withdrawAmount, user2.address);

  const user2UsdtAfter = await usdt.balanceOf(user2.address);
  const user2AptFinal = await token.balanceOf(user2.address);
  console.log(`✅ User2 USDT 余额: ${ethers.formatUnits(user2UsdtAfter, 6)} USDT`);
  console.log(`✅ User2 APT 余额: ${ethers.formatUnits(user2AptFinal, 6)} APT\n`);

  // ========================================
  // 最终状态
  // ========================================
  console.log("📊 最终状态汇总:");
  const treasuryUsdtBalance = await treasuryContract.usdtBalance();
  const totalAptSupply = await token.totalSupply();
  console.log(`Treasury USDT 余额: ${ethers.formatUnits(treasuryUsdtBalance, 6)} USDT`);
  console.log(`APT 总供应量: ${ethers.formatUnits(totalAptSupply, 6)} APT`);
  console.log(
    `1:1 比例验证: ${treasuryUsdtBalance === totalAptSupply ? "✅ 通过" : "❌ 失败"}\n`
  );

  console.log("🎉 测试完成！");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
