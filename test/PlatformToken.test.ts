import { expect } from "chai";
import { ethers } from "hardhat";
import { PlatformToken } from "../typechain-types";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

describe("PlatformToken", function () {
  let platformToken: PlatformToken;
  let owner: SignerWithAddress;
  let treasury: SignerWithAddress;
  let pauser: SignerWithAddress;
  let user1: SignerWithAddress;
  let user2: SignerWithAddress;
  let attacker: SignerWithAddress;

  let TREASURY_ROLE: string;
  let PAUSER_ROLE: string;
  let DEFAULT_ADMIN_ROLE: string;

  beforeEach(async function () {
    [owner, treasury, pauser, user1, user2, attacker] = await ethers.getSigners();

    const PlatformTokenFactory = await ethers.getContractFactory("PlatformToken");
    platformToken = await PlatformTokenFactory.deploy();
    await platformToken.waitForDeployment();

    TREASURY_ROLE = await platformToken.TREASURY_ROLE();
    PAUSER_ROLE = await platformToken.PAUSER_ROLE();
    DEFAULT_ADMIN_ROLE = await platformToken.DEFAULT_ADMIN_ROLE();

    // 授予角色
    await platformToken.grantRole(TREASURY_ROLE, treasury.address);
    await platformToken.grantRole(PAUSER_ROLE, pauser.address);
  });

  describe("部署和初始化", function () {
    it("应该正确设置代币名称和符号", async function () {
      expect(await platformToken.name()).to.equal("Agent Platform Token");
      expect(await platformToken.symbol()).to.equal("APT");
    });

    it("应该设置 6 位小数", async function () {
      expect(await platformToken.decimals()).to.equal(6);
    });

    it("初始总供应量应该为 0", async function () {
      expect(await platformToken.totalSupply()).to.equal(0);
    });

    it("部署者应该拥有 DEFAULT_ADMIN_ROLE", async function () {
      expect(await platformToken.hasRole(DEFAULT_ADMIN_ROLE, owner.address)).to.be.true;
    });

    it("合约应该未暂停", async function () {
      expect(await platformToken.paused()).to.be.false;
    });
  });

  describe("角色管理", function () {
    it("TREASURY_ROLE 应该能够被授予", async function () {
      const newTreasury = user1.address;
      await platformToken.grantRole(TREASURY_ROLE, newTreasury);
      expect(await platformToken.hasRole(TREASURY_ROLE, newTreasury)).to.be.true;
    });

    it("PAUSER_ROLE 应该能够被授予", async function () {
      const newPauser = user1.address;
      await platformToken.grantRole(PAUSER_ROLE, newPauser);
      expect(await platformToken.hasRole(PAUSER_ROLE, newPauser)).to.be.true;
    });

    it("角色应该能够被撤销", async function () {
      await platformToken.revokeRole(TREASURY_ROLE, treasury.address);
      expect(await platformToken.hasRole(TREASURY_ROLE, treasury.address)).to.be.false;
    });

    it("非管理员无法授予角色", async function () {
      await expect(
        platformToken.connect(attacker).grantRole(TREASURY_ROLE, attacker.address)
      ).to.be.reverted;
    });
  });

  describe("Mint 功能", function () {
    it("Treasury 角色可以铸造代币", async function () {
      const mintAmount = ethers.parseUnits("1000", 6);

      await expect(platformToken.connect(treasury).mint(user1.address, mintAmount))
        .to.emit(platformToken, "Transfer")
        .withArgs(ethers.ZeroAddress, user1.address, mintAmount);

      expect(await platformToken.balanceOf(user1.address)).to.equal(mintAmount);
      expect(await platformToken.totalSupply()).to.equal(mintAmount);
    });

    it("非 Treasury 角色无法铸造代币", async function () {
      const mintAmount = ethers.parseUnits("1000", 6);

      await expect(
        platformToken.connect(attacker).mint(user1.address, mintAmount)
      ).to.be.reverted;
    });

    it("合约暂停时无法铸造代币", async function () {
      await platformToken.connect(pauser).pause();
      const mintAmount = ethers.parseUnits("1000", 6);

      await expect(
        platformToken.connect(treasury).mint(user1.address, mintAmount)
      ).to.be.revertedWithCustomError(platformToken, "EnforcedPause");
    });

    it("多次铸造应该累加余额", async function () {
      const mintAmount1 = ethers.parseUnits("100", 6);
      const mintAmount2 = ethers.parseUnits("200", 6);

      await platformToken.connect(treasury).mint(user1.address, mintAmount1);
      await platformToken.connect(treasury).mint(user1.address, mintAmount2);

      expect(await platformToken.balanceOf(user1.address)).to.equal(mintAmount1 + mintAmount2);
    });
  });

  describe("BurnFrom 功能", function () {
    beforeEach(async function () {
      const mintAmount = ethers.parseUnits("1000", 6);
      await platformToken.connect(treasury).mint(user1.address, mintAmount);
    });

    it("Treasury 角色可以销毁代币", async function () {
      const burnAmount = ethers.parseUnits("200", 6);
      await platformToken.connect(user1).approve(treasury.address, burnAmount);

      await expect(platformToken.connect(treasury).burnFrom(user1.address, burnAmount))
        .to.emit(platformToken, "Transfer")
        .withArgs(user1.address, ethers.ZeroAddress, burnAmount);

      expect(await platformToken.balanceOf(user1.address)).to.equal(
        ethers.parseUnits("800", 6)
      );
      expect(await platformToken.totalSupply()).to.equal(ethers.parseUnits("800", 6));
    });

    it("销毁时应该减少授权额度", async function () {
      const approveAmount = ethers.parseUnits("500", 6);
      const burnAmount = ethers.parseUnits("200", 6);

      await platformToken.connect(user1).approve(treasury.address, approveAmount);
      await platformToken.connect(treasury).burnFrom(user1.address, burnAmount);

      expect(await platformToken.allowance(user1.address, treasury.address)).to.equal(
        approveAmount - burnAmount
      );
    });

    it("授权不足时无法销毁", async function () {
      const burnAmount = ethers.parseUnits("200", 6);
      const approveAmount = ethers.parseUnits("100", 6);

      await platformToken.connect(user1).approve(treasury.address, approveAmount);

      await expect(
        platformToken.connect(treasury).burnFrom(user1.address, burnAmount)
      ).to.be.revertedWithCustomError(platformToken, "ERC20InsufficientAllowance");
    });

    it("非 Treasury 角色无法销毁代币", async function () {
      const burnAmount = ethers.parseUnits("200", 6);
      await platformToken.connect(user1).approve(attacker.address, burnAmount);

      await expect(
        platformToken.connect(attacker).burnFrom(user1.address, burnAmount)
      ).to.be.reverted;
    });

    it("合约暂停时无法销毁代币", async function () {
      const burnAmount = ethers.parseUnits("200", 6);
      await platformToken.connect(user1).approve(treasury.address, burnAmount);
      await platformToken.connect(pauser).pause();

      await expect(
        platformToken.connect(treasury).burnFrom(user1.address, burnAmount)
      ).to.be.revertedWithCustomError(platformToken, "EnforcedPause");
    });
  });

  describe("Pause/Unpause 功能", function () {
    it("Pauser 角色可以暂停合约", async function () {
      await expect(platformToken.connect(pauser).pause())
        .to.emit(platformToken, "Paused")
        .withArgs(pauser.address);

      expect(await platformToken.paused()).to.be.true;
    });

    it("Pauser 角色可以恢复合约", async function () {
      await platformToken.connect(pauser).pause();

      await expect(platformToken.connect(pauser).unpause())
        .to.emit(platformToken, "Unpaused")
        .withArgs(pauser.address);

      expect(await platformToken.paused()).to.be.false;
    });

    it("非 Pauser 角色无法暂停合约", async function () {
      await expect(platformToken.connect(attacker).pause()).to.be.reverted;
    });

    it("非 Pauser 角色无法恢复合约", async function () {
      await platformToken.connect(pauser).pause();
      await expect(platformToken.connect(attacker).unpause()).to.be.reverted;
    });
  });

  describe("暂停状态下的转账限制", function () {
    beforeEach(async function () {
      const mintAmount = ethers.parseUnits("1000", 6);
      await platformToken.connect(treasury).mint(user1.address, mintAmount);
      await platformToken.connect(pauser).pause();
    });

    it("暂停时无法 transfer", async function () {
      const transferAmount = ethers.parseUnits("100", 6);

      await expect(
        platformToken.connect(user1).transfer(user2.address, transferAmount)
      ).to.be.revertedWithCustomError(platformToken, "EnforcedPause");
    });

    it("暂停时无法 transferFrom", async function () {
      const transferAmount = ethers.parseUnits("100", 6);
      await platformToken.connect(pauser).unpause();
      await platformToken.connect(user1).approve(user2.address, transferAmount);
      await platformToken.connect(pauser).pause();

      await expect(
        platformToken.connect(user2).transferFrom(user1.address, user2.address, transferAmount)
      ).to.be.revertedWithCustomError(platformToken, "EnforcedPause");
    });

    it("恢复后可以正常转账", async function () {
      await platformToken.connect(pauser).unpause();
      const transferAmount = ethers.parseUnits("100", 6);

      await expect(platformToken.connect(user1).transfer(user2.address, transferAmount))
        .to.emit(platformToken, "Transfer")
        .withArgs(user1.address, user2.address, transferAmount);

      expect(await platformToken.balanceOf(user2.address)).to.equal(transferAmount);
    });
  });

  describe("ERC20 标准功能", function () {
    beforeEach(async function () {
      const mintAmount = ethers.parseUnits("1000", 6);
      await platformToken.connect(treasury).mint(user1.address, mintAmount);
    });

    it("应该支持 transfer", async function () {
      const transferAmount = ethers.parseUnits("100", 6);

      await expect(platformToken.connect(user1).transfer(user2.address, transferAmount))
        .to.emit(platformToken, "Transfer")
        .withArgs(user1.address, user2.address, transferAmount);

      expect(await platformToken.balanceOf(user2.address)).to.equal(transferAmount);
    });

    it("应该支持 approve 和 transferFrom", async function () {
      const approveAmount = ethers.parseUnits("500", 6);
      const transferAmount = ethers.parseUnits("200", 6);

      await platformToken.connect(user1).approve(user2.address, approveAmount);
      await platformToken.connect(user2).transferFrom(user1.address, user2.address, transferAmount);

      expect(await platformToken.balanceOf(user2.address)).to.equal(transferAmount);
      expect(await platformToken.allowance(user1.address, user2.address)).to.equal(
        approveAmount - transferAmount
      );
    });
  });
});
