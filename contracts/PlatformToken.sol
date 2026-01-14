// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Pausable.sol";

/**
 * @title PlatformToken
 * @notice Agent Platform Token (APT) - 平台内部定价和结算单位
 * @dev 具有基于角色的访问控制和可暂停功能的 ERC20 代币
 *
 * 角色说明:
 * - DEFAULT_ADMIN_ROLE: 授予部署者，可以管理所有角色
 * - TREASURY_ROLE: 可以铸造和销毁代币（仅限 Treasury 合约）
 * - PAUSER_ROLE: 可以暂停和恢复合约（紧急情况）
 */
contract PlatformToken is ERC20, AccessControl, ERC20Pausable {
    /// @notice Treasury 合约的角色标识符
    bytes32 public constant TREASURY_ROLE = keccak256("TREASURY_ROLE");

    /// @notice 紧急暂停操作的角色标识符
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");

    /**
     * @notice 构造函数，初始化代币名称和符号
     * @dev 部署者自动获得 DEFAULT_ADMIN_ROLE
     */
    constructor() ERC20("Agent Platform Token", "APT") {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
    }

    /**
     * @notice 返回代币的小数位数
     * @dev 覆盖 ERC20 默认值 (18) 以匹配 USDT (6)，实现 1:1 兑换
     * @return 小数位数 (6)
     */
    function decimals() public pure override returns (uint8) {
        return 6;
    }

    /**
     * @notice 向指定地址铸造代币
     * @dev 仅 TREASURY_ROLE 可调用，且仅在未暂停时可用
     * @param to 接收铸造代币的地址
     * @param amount 铸造数量（最小单位，6 位小数）
     */
    function mint(address to, uint256 amount) external onlyRole(TREASURY_ROLE) whenNotPaused {
        _mint(to, amount);
    }

    /**
     * @notice 从指定地址销毁代币
     * @dev 仅 TREASURY_ROLE 可调用，需要事先授权，且仅在未暂停时可用
     * @param from 被销毁代币的地址
     * @param amount 销毁数量（最小单位，6 位小数）
     */
    function burnFrom(address from, uint256 amount) external onlyRole(TREASURY_ROLE) whenNotPaused {
        _spendAllowance(from, msg.sender, amount);
        _burn(from, amount);
    }

    /**
     * @notice 暂停所有代币操作
     * @dev 仅 PAUSER_ROLE 可调用。阻止转账、铸造和销毁
     */
    function pause() external onlyRole(PAUSER_ROLE) {
        _pause();
    }

    /**
     * @notice 恢复所有代币操作
     * @dev 仅 PAUSER_ROLE 可调用。恢复正常操作
     */
    function unpause() external onlyRole(PAUSER_ROLE) {
        _unpause();
    }

    /**
     * @notice 在转账、铸造和销毁时调用的内部更新函数
     * @dev 覆盖 ERC20 和 ERC20Pausable 以在所有操作上强制执行暂停
     * @param from 代币转出地址（铸造时为 address(0)）
     * @param to 代币转入地址（销毁时为 address(0)）
     * @param value 转移的代币数量
     */
    function _update(address from, address to, uint256 value)
        internal
        override(ERC20, ERC20Pausable)
    {
        super._update(from, to, value);
    }
}
