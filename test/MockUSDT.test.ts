import { expect } from "chai";
import { ethers } from "hardhat";
import { MockUSDT } from "../typechain-types";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

describe("MockUSDT", function () {
  let mockUSDT: MockUSDT;
  let owner: SignerWithAddress;
  let user1: SignerWithAddress;
  let user2: SignerWithAddress;

  beforeEach(async function () {
    [owner, user1, user2] = await ethers.getSigners();

    const MockUSDTFactory = await ethers.getContractFactory("MockUSDT");
    mockUSDT = await MockUSDTFactory.deploy();
    await mockUSDT.waitForDeployment();
  });

  describe("部署和初始化", function () {
    it("应该正确设置代币名称和符号", async function () {
      expect(await mockUSDT.name()).to.equal("Mock USDT");
      expect(await mockUSDT.symbol()).to.equal("USDT");
    });

    it("应该设置 6 位小数", async function () {
      expect(await mockUSDT.decimals()).to.equal(6);
    });

    it("初始总供应量应该为 0", async function () {
      expect(await mockUSDT.totalSupply()).to.equal(0);
    });
  });

  describe("Mint 功能", function () {
    it("任何人都可以铸造代币", async function () {
      const mintAmount = ethers.parseUnits("1000", 6);

      await mockUSDT.connect(user1).mint(user1.address, mintAmount);

      expect(await mockUSDT.balanceOf(user1.address)).to.equal(mintAmount);
      expect(await mockUSDT.totalSupply()).to.equal(mintAmount);
    });

    it("可以为其他地址铸造代币", async function () {
      const mintAmount = ethers.parseUnits("500", 6);

      await mockUSDT.connect(user1).mint(user2.address, mintAmount);

      expect(await mockUSDT.balanceOf(user2.address)).to.equal(mintAmount);
      expect(await mockUSDT.balanceOf(user1.address)).to.equal(0);
    });

    it("多次铸造应该累加余额", async function () {
      const mintAmount1 = ethers.parseUnits("100", 6);
      const mintAmount2 = ethers.parseUnits("200", 6);

      await mockUSDT.mint(user1.address, mintAmount1);
      await mockUSDT.mint(user1.address, mintAmount2);

      expect(await mockUSDT.balanceOf(user1.address)).to.equal(mintAmount1 + mintAmount2);
    });

    it("应该触发 Transfer 事件", async function () {
      const mintAmount = ethers.parseUnits("100", 6);

      await expect(mockUSDT.mint(user1.address, mintAmount))
        .to.emit(mockUSDT, "Transfer")
        .withArgs(ethers.ZeroAddress, user1.address, mintAmount);
    });
  });

  describe("ERC20 标准功能", function () {
    beforeEach(async function () {
      const mintAmount = ethers.parseUnits("1000", 6);
      await mockUSDT.mint(user1.address, mintAmount);
    });

    it("应该支持 transfer 转账", async function () {
      const transferAmount = ethers.parseUnits("100", 6);

      await expect(mockUSDT.connect(user1).transfer(user2.address, transferAmount))
        .to.emit(mockUSDT, "Transfer")
        .withArgs(user1.address, user2.address, transferAmount);

      expect(await mockUSDT.balanceOf(user2.address)).to.equal(transferAmount);
      expect(await mockUSDT.balanceOf(user1.address)).to.equal(ethers.parseUnits("900", 6));
    });

    it("应该支持 approve 和 transferFrom", async function () {
      const approveAmount = ethers.parseUnits("500", 6);
      const transferAmount = ethers.parseUnits("200", 6);

      await mockUSDT.connect(user1).approve(user2.address, approveAmount);
      expect(await mockUSDT.allowance(user1.address, user2.address)).to.equal(approveAmount);

      await mockUSDT.connect(user2).transferFrom(user1.address, user2.address, transferAmount);

      expect(await mockUSDT.balanceOf(user2.address)).to.equal(transferAmount);
      expect(await mockUSDT.allowance(user1.address, user2.address)).to.equal(
        approveAmount - transferAmount
      );
    });

    it("余额不足时 transfer 应该失败", async function () {
      const transferAmount = ethers.parseUnits("2000", 6);

      await expect(
        mockUSDT.connect(user1).transfer(user2.address, transferAmount)
      ).to.be.revertedWithCustomError(mockUSDT, "ERC20InsufficientBalance");
    });

    it("授权不足时 transferFrom 应该失败", async function () {
      const transferAmount = ethers.parseUnits("100", 6);

      await expect(
        mockUSDT.connect(user2).transferFrom(user1.address, user2.address, transferAmount)
      ).to.be.revertedWithCustomError(mockUSDT, "ERC20InsufficientAllowance");
    });
  });
});
