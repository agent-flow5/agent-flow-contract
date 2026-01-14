import { ethers } from "hardhat";
import * as fs from "fs";

/**
 * 铸造 USDT 测试币
 *
 * 使用方法:
 * 1. 给自己铸造: npx hardhat run scripts/mint-usdt.ts --network sepolia
 * 2. 给指定地址: npx hardhat run scripts/mint-usdt.ts --network sepolia -- 0xAddress 1000
 */
async function main() {
  // 读取部署信息
  const deploymentFile = "./deployments.json";
  if (!fs.existsSync(deploymentFile)) {
    console.error("❌ deployments.json 不存在，请先部署合约");
    process.exit(1);
  }

  const deployment = JSON.parse(fs.readFileSync(deploymentFile, "utf8"));
  const usdtAddress = deployment.contracts.mockUSDT.address;

  console.log("💰 铸造 USDT 测试币\n");
  console.log(`MockUSDT 地址: ${usdtAddress}\n`);

  // 获取 MockUSDT 合约实例
  const usdt = await ethers.getContractAt("MockUSDT", usdtAddress);
  const [deployer] = await ethers.getSigners();

  // 解析命令行参数
  const args = process.argv.slice(2);

  // 默认值
  let recipient = deployer.address;
  let amount = "10000"; // 默认铸造 10000 USDT

  // 如果提供了参数
  if (args.length > 0 && args[0] !== "--network") {
    // 跳过 --network sepolia 参数
    const actualArgs = args.filter(arg => arg !== "--network" && !arg.includes("sepolia") && !arg.includes("localhost"));

    if (actualArgs.length >= 1) {
      recipient = actualArgs[0];
    }
    if (actualArgs.length >= 2) {
      amount = actualArgs[1];
    }
  }

  // 验证地址
  try {
    recipient = ethers.getAddress(recipient);
  } catch (error) {
    console.error(`❌ 无效的地址: ${recipient}`);
    process.exit(1);
  }

  // 转换金额（6 位小数）
  const amountWei = ethers.parseUnits(amount, 6);

  console.log("📋 铸造信息:");
  console.log(`接收地址: ${recipient}`);
  console.log(`铸造数量: ${amount} USDT\n`);

  // 确认操作
  if (recipient !== deployer.address) {
    console.log(`⚠️  即将给 ${recipient} 铸造 ${amount} USDT`);
  } else {
    console.log(`⚠️  即将给自己铸造 ${amount} USDT`);
  }

  // 执行铸造
  console.log("\n⏳ 正在铸造...");
  const tx = await usdt.mint(recipient, amountWei);
  console.log(`交易哈希: ${tx.hash}`);

  console.log("⏳ 等待确认...");
  await tx.wait();

  // 查询余额
  const balance = await usdt.balanceOf(recipient);
  console.log(`\n✅ 铸造成功！`);
  console.log(`${recipient} 的 USDT 余额: ${ethers.formatUnits(balance, 6)} USDT\n`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
