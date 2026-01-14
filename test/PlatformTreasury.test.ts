import { expect } from "chai";
import { ethers } from "hardhat";
import { MockUSDT, PlatformToken, PlatformTreasury } from "../typechain-types";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

describe("PlatformTreasury", function () {
  let mockUSDT: MockUSDT;
  let platformToken: PlatformToken;
  let treasury: PlatformTreasury;

  let owner: SignerWithAddress;
  let system: SignerWithAddress;
  let pauser: SignerWithAddress;
  let user1: SignerWithAddress;
  let user2: SignerWithAddress;
  let agent1: SignerWithAddress;
  let attacker: SignerWithAddress;

  let TREASURY_ROLE: string;
  let SYSTEM_ROLE: string;
  let PAUSER_ROLE: string;

  beforeEach(async function () {
    [owner, system, pauser, user1, user2, agent1, attacker] = await ethers.getSigners();

    // 部署 MockUSDT
    const MockUSDTFactory = await ethers.getContractFactory("MockUSDT");
    mockUSDT = await MockUSDTFactory.deploy();
    await mockUSDT.waitForDeployment();

    // 部署 PlatformToken
    const PlatformTokenFactory = await ethers.getContractFactory("PlatformToken");
    platformToken = await PlatformTokenFactory.deploy();
    await platformToken.waitForDeployment();

    // 部署 PlatformTreasury
    const PlatformTreasuryFactory = await ethers.getContractFactory("PlatformTreasury");
    treasury = await PlatformTreasuryFactory.deploy(
      await mockUSDT.getAddress(),
      await platformToken.getAddress()
    );
    await treasury.waitForDeployment();

    // 获取角色标识符
    TREASURY_ROLE = await platformToken.TREASURY_ROLE();
    SYSTEM_ROLE = await treasury.SYSTEM_ROLE();
    PAUSER_ROLE = await treasury.PAUSER_ROLE();

    // 授予角色
    await platformToken.grantRole(TREASURY_ROLE, await treasury.getAddress());
    await treasury.grantRole(SYSTEM_ROLE, system.address);
    await treasury.grantRole(PAUSER_ROLE, pauser.address);

    // 为测试用户铸造 USDT
    await mockUSDT.mint(user1.address, ethers.parseUnits("10000", 6));
    await mockUSDT.mint(user2.address, ethers.parseUnits("10000", 6));
  });

  describe("部署和初始化", function () {
    it("应该正确设置 USDT 和平台代币地址", async function () {
      expect(await treasury.usdtToken()).to.equal(await mockUSDT.getAddress());
      expect(await treasury.platformToken()).to.equal(await platformToken.getAddress());
    });

    it("部署者应该拥有 DEFAULT_ADMIN_ROLE", async function () {
      const DEFAULT_ADMIN_ROLE = await treasury.DEFAULT_ADMIN_ROLE();
      expect(await treasury.hasRole(DEFAULT_ADMIN_ROLE, owner.address)).to.be.true;
    });

    it("合约应该未暂停", async function () {
      expect(await treasury.paused()).to.be.false;
    });

    it("初始 USDT 余额应该为 0", async function () {
      expect(await treasury.usdtBalance()).to.equal(0);
    });

    it("不应该有任何已结算的账单", async function () {
      const billId = ethers.id("test-bill");
      expect(await treasury.isSettled(billId)).to.be.false;
    });
  });

  describe("Deposit 功能", function () {
    it("用户可以充值 USDT 获得平台代币", async function () {
      const depositAmount = ethers.parseUnits("1000", 6);

      // 用户授权
      await mockUSDT.connect(user1).approve(await treasury.getAddress(), depositAmount);

      // 充值
      await expect(treasury.connect(user1).deposit(depositAmount, user1.address))
        .to.emit(treasury, "Deposited")
        .withArgs(user1.address, user1.address, depositAmount);

      // 验证余额
      expect(await platformToken.balanceOf(user1.address)).to.equal(depositAmount);
      expect(await treasury.usdtBalance()).to.equal(depositAmount);
      expect(await mockUSDT.balanceOf(user1.address)).to.equal(ethers.parseUnits("9000", 6));
    });

    it("可以充值到指定接收地址", async function () {
      const depositAmount = ethers.parseUnits("500", 6);

      await mockUSDT.connect(user1).approve(await treasury.getAddress(), depositAmount);
      await treasury.connect(user1).deposit(depositAmount, user2.address);

      expect(await platformToken.balanceOf(user2.address)).to.equal(depositAmount);
      expect(await platformToken.balanceOf(user1.address)).to.equal(0);
    });

    it("金额为 0 时充值应该失败", async function () {
      await expect(
        treasury.connect(user1).deposit(0, user1.address)
      ).to.be.revertedWith("Amount must be greater than 0");
    });

    it("接收地址为零地址时充值应该失败", async function () {
      const depositAmount = ethers.parseUnits("1000", 6);
      await mockUSDT.connect(user1).approve(await treasury.getAddress(), depositAmount);

      await expect(
        treasury.connect(user1).deposit(depositAmount, ethers.ZeroAddress)
      ).to.be.revertedWith("Invalid recipient address");
    });

    it("USDT 授权不足时充值应该失败", async function () {
      const depositAmount = ethers.parseUnits("1000", 6);
      const approveAmount = ethers.parseUnits("500", 6);

      await mockUSDT.connect(user1).approve(await treasury.getAddress(), approveAmount);

      await expect(
        treasury.connect(user1).deposit(depositAmount, user1.address)
      ).to.be.reverted;
    });

    it("USDT 余额不足时充值应该失败", async function () {
      const depositAmount = ethers.parseUnits("20000", 6);
      await mockUSDT.connect(user1).approve(await treasury.getAddress(), depositAmount);

      await expect(
        treasury.connect(user1).deposit(depositAmount, user1.address)
      ).to.be.reverted;
    });

    it("合约暂停时充值应该失败", async function () {
      await treasury.connect(pauser).pause();
      const depositAmount = ethers.parseUnits("1000", 6);
      await mockUSDT.connect(user1).approve(await treasury.getAddress(), depositAmount);

      await expect(
        treasury.connect(user1).deposit(depositAmount, user1.address)
      ).to.be.revertedWithCustomError(treasury, "EnforcedPause");
    });
  });

  describe("Withdraw 功能", function () {
    beforeEach(async function () {
      // 用户先充值
      const depositAmount = ethers.parseUnits("1000", 6);
      await mockUSDT.connect(user1).approve(await treasury.getAddress(), depositAmount);
      await treasury.connect(user1).deposit(depositAmount, user1.address);
    });

    it("用户可以提现平台代币换回 USDT", async function () {
      const withdrawAmount = ethers.parseUnits("500", 6);

      // 用户授权
      await platformToken.connect(user1).approve(await treasury.getAddress(), withdrawAmount);

      // 提现
      await expect(treasury.connect(user1).withdraw(withdrawAmount, user1.address))
        .to.emit(treasury, "Withdrawn")
        .withArgs(user1.address, user1.address, withdrawAmount);

      // 验证余额
      expect(await platformToken.balanceOf(user1.address)).to.equal(ethers.parseUnits("500", 6));
      expect(await mockUSDT.balanceOf(user1.address)).to.equal(ethers.parseUnits("9500", 6));
      expect(await treasury.usdtBalance()).to.equal(ethers.parseUnits("500", 6));
    });

    it("可以提现到指定地址", async function () {
      const withdrawAmount = ethers.parseUnits("300", 6);

      await platformToken.connect(user1).approve(await treasury.getAddress(), withdrawAmount);
      await treasury.connect(user1).withdraw(withdrawAmount, user2.address);

      expect(await mockUSDT.balanceOf(user2.address)).to.equal(ethers.parseUnits("10300", 6));
    });

    it("金额为 0 时提现应该失败", async function () {
      await expect(
        treasury.connect(user1).withdraw(0, user1.address)
      ).to.be.revertedWith("Amount must be greater than 0");
    });

    it("接收地址为零地址时提现应该失败", async function () {
      const withdrawAmount = ethers.parseUnits("500", 6);
      await platformToken.connect(user1).approve(await treasury.getAddress(), withdrawAmount);

      await expect(
        treasury.connect(user1).withdraw(withdrawAmount, ethers.ZeroAddress)
      ).to.be.revertedWith("Invalid recipient address");
    });

    it("平台代币授权不足时提现应该失败", async function () {
      const withdrawAmount = ethers.parseUnits("500", 6);
      const approveAmount = ethers.parseUnits("300", 6);

      await platformToken.connect(user1).approve(await treasury.getAddress(), approveAmount);

      await expect(
        treasury.connect(user1).withdraw(withdrawAmount, user1.address)
      ).to.be.reverted;
    });

    it("平台代币余额不足时提现应该失败", async function () {
      const withdrawAmount = ethers.parseUnits("2000", 6);
      await platformToken.connect(user1).approve(await treasury.getAddress(), withdrawAmount);

      await expect(
        treasury.connect(user1).withdraw(withdrawAmount, user1.address)
      ).to.be.reverted;
    });

    it("Treasury USDT 余额不足时提现应该失败", async function () {
      // 先提现掉所有 USDT
      const withdrawAmount = ethers.parseUnits("1000", 6);
      await platformToken.connect(user1).approve(await treasury.getAddress(), withdrawAmount);
      await treasury.connect(user1).withdraw(withdrawAmount, user1.address);

      // 给用户铸造更多平台代币(模拟其他来源)
      await platformToken.grantRole(TREASURY_ROLE, owner.address);
      await platformToken.mint(user1.address, ethers.parseUnits("500", 6));
      await platformToken.revokeRole(TREASURY_ROLE, owner.address);

      // 尝试提现应该失败
      await platformToken.connect(user1).approve(await treasury.getAddress(), ethers.parseUnits("500", 6));
      await expect(
        treasury.connect(user1).withdraw(ethers.parseUnits("500", 6), user1.address)
      ).to.be.reverted;
    });

    it("合约暂停时提现应该失败", async function () {
      await treasury.connect(pauser).pause();
      const withdrawAmount = ethers.parseUnits("500", 6);
      await platformToken.connect(user1).approve(await treasury.getAddress(), withdrawAmount);

      await expect(
        treasury.connect(user1).withdraw(withdrawAmount, user1.address)
      ).to.be.revertedWithCustomError(treasury, "EnforcedPause");
    });
  });

  describe("Settle 功能", function () {
    beforeEach(async function () {
      // 用户充值
      const depositAmount = ethers.parseUnits("1000", 6);
      await mockUSDT.connect(user1).approve(await treasury.getAddress(), depositAmount);
      await treasury.connect(user1).deposit(depositAmount, user1.address);

      // 用户授权 Treasury 用于结算
      await platformToken.connect(user1).approve(await treasury.getAddress(), ethers.parseUnits("1000", 6));
    });

    it("系统角色可以结算账单", async function () {
      const billId = ethers.id("bill-001");
      const settleAmount = ethers.parseUnits("500", 6);

      await expect(treasury.connect(system).settle(billId, user1.address, agent1.address, settleAmount))
        .to.emit(treasury, "Settled")
        .withArgs(billId, user1.address, agent1.address, settleAmount);

      // 验证余额
      expect(await platformToken.balanceOf(user1.address)).to.equal(ethers.parseUnits("500", 6));
      expect(await platformToken.balanceOf(agent1.address)).to.equal(ethers.parseUnits("500", 6));
      expect(await platformToken.totalSupply()).to.equal(ethers.parseUnits("1000", 6)); // 总供应量不变

      // 验证结算状态
      expect(await treasury.isSettled(billId)).to.be.true;
    });

    it("重复结算同一账单应该失败", async function () {
      const billId = ethers.id("bill-002");
      const settleAmount = ethers.parseUnits("200", 6);

      await treasury.connect(system).settle(billId, user1.address, agent1.address, settleAmount);

      await expect(
        treasury.connect(system).settle(billId, user1.address, agent1.address, settleAmount)
      ).to.be.revertedWith("Already settled");
    });

    it("非系统角色无法结算", async function () {
      const billId = ethers.id("bill-003");
      const settleAmount = ethers.parseUnits("100", 6);

      await expect(
        treasury.connect(attacker).settle(billId, user1.address, agent1.address, settleAmount)
      ).to.be.reverted;
    });

    it("payer 授权不足时结算应该失败", async function () {
      const billId = ethers.id("bill-004");
      const settleAmount = ethers.parseUnits("2000", 6);

      await expect(
        treasury.connect(system).settle(billId, user1.address, agent1.address, settleAmount)
      ).to.be.reverted;
    });

    it("payer 地址为零时结算应该失败", async function () {
      const billId = ethers.id("bill-005");
      const settleAmount = ethers.parseUnits("100", 6);

      await expect(
        treasury.connect(system).settle(billId, ethers.ZeroAddress, agent1.address, settleAmount)
      ).to.be.revertedWith("Invalid payer address");
    });

    it("agent 地址为零时结算应该失败", async function () {
      const billId = ethers.id("bill-006");
      const settleAmount = ethers.parseUnits("100", 6);

      await expect(
        treasury.connect(system).settle(billId, user1.address, ethers.ZeroAddress, settleAmount)
      ).to.be.revertedWith("Invalid agent address");
    });

    it("金额为 0 时结算应该失败", async function () {
      const billId = ethers.id("bill-007");

      await expect(
        treasury.connect(system).settle(billId, user1.address, agent1.address, 0)
      ).to.be.revertedWith("Amount must be greater than 0");
    });

    it("合约暂停时结算应该失败", async function () {
      await treasury.connect(pauser).pause();
      const billId = ethers.id("bill-008");
      const settleAmount = ethers.parseUnits("100", 6);

      await expect(
        treasury.connect(system).settle(billId, user1.address, agent1.address, settleAmount)
      ).to.be.revertedWithCustomError(treasury, "EnforcedPause");
    });
  });

  describe("Pause/Unpause 功能", function () {
    it("Pauser 角色可以暂停合约", async function () {
      await expect(treasury.connect(pauser).pause())
        .to.emit(treasury, "Paused")
        .withArgs(pauser.address);

      expect(await treasury.paused()).to.be.true;
    });

    it("Pauser 角色可以恢复合约", async function () {
      await treasury.connect(pauser).pause();

      await expect(treasury.connect(pauser).unpause())
        .to.emit(treasury, "Unpaused")
        .withArgs(pauser.address);

      expect(await treasury.paused()).to.be.false;
    });

    it("非 Pauser 角色无法暂停合约", async function () {
      await expect(treasury.connect(attacker).pause()).to.be.reverted;
    });

    it("非 Pauser 角色无法恢复合约", async function () {
      await treasury.connect(pauser).pause();
      await expect(treasury.connect(attacker).unpause()).to.be.reverted;
    });
  });

  describe("查询功能", function () {
    it("isSettled 应该正确返回账单状态", async function () {
      const billId = ethers.id("query-bill");
      expect(await treasury.isSettled(billId)).to.be.false;

      // 充值并结算
      const depositAmount = ethers.parseUnits("1000", 6);
      await mockUSDT.connect(user1).approve(await treasury.getAddress(), depositAmount);
      await treasury.connect(user1).deposit(depositAmount, user1.address);
      await platformToken.connect(user1).approve(await treasury.getAddress(), depositAmount);
      await treasury.connect(system).settle(billId, user1.address, agent1.address, ethers.parseUnits("100", 6));

      expect(await treasury.isSettled(billId)).to.be.true;
    });

    it("usdtBalance 应该正确返回 Treasury 的 USDT 余额", async function () {
      expect(await treasury.usdtBalance()).to.equal(0);

      const depositAmount = ethers.parseUnits("1000", 6);
      await mockUSDT.connect(user1).approve(await treasury.getAddress(), depositAmount);
      await treasury.connect(user1).deposit(depositAmount, user1.address);

      expect(await treasury.usdtBalance()).to.equal(depositAmount);
    });
  });
});
