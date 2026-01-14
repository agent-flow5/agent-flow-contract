// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/**
 * @title MockUSDT
 * @notice 仅用于测试的 Mock USDT 代币
 * @dev 标准 ERC20 代币，包含公开的铸造函数便于测试
 */
contract MockUSDT is ERC20 {
    /**
     * @notice 构造函数，初始化代币名称和符号
     * @dev 小数位数设置为 6 以匹配真实 USDT
     */
    constructor() ERC20("Mock USDT", "USDT") {}

    /**
     * @notice 返回代币的小数位数
     * @dev 覆盖 ERC20 默认值 (18) 以匹配 USDT (6)
     * @return 小数位数 (6)
     */
    function decimals() public pure override returns (uint8) {
        return 6;
    }

    /**
     * @notice 向任意地址铸造代币
     * @dev 公开函数仅用于测试便利 - 不可用于生产环境
     * @param to 接收铸造代币的地址
     * @param amount 铸造数量（最小单位，6 位小数）
     */
    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}
