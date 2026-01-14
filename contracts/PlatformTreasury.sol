// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/**
 * @title IPlatformToken
 * @notice PlatformToken 铸造和销毁操作的接口
 */
interface IPlatformToken is IERC20 {
    function mint(address to, uint256 amount) external;
    function burnFrom(address from, uint256 amount) external;
}

/**
 * @title PlatformTreasury
 * @notice 管理 USDT 充值、提现和账单结算
 * @dev 使用系统结算模型：销毁付款方代币并铸造给 agent
 *
 * 角色说明:
 * - DEFAULT_ADMIN_ROLE: 授予部署者，可以管理所有角色
 * - SYSTEM_ROLE: 可以执行账单结算（后端服务）
 * - PAUSER_ROLE: 可以暂停和恢复合约（紧急情况）
 */
contract PlatformTreasury is AccessControl, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @notice 系统后端服务的角色标识符
    bytes32 public constant SYSTEM_ROLE = keccak256("SYSTEM_ROLE");

    /// @notice 紧急暂停操作的角色标识符
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");

    /// @notice USDT 代币合约（不可变）
    IERC20 public immutable usdtToken;

    /// @notice 平台代币合约（不可变）
    IPlatformToken public immutable platformToken;

    /// @notice 跟踪已结算账单的映射 (billId => isSettled)
    mapping(bytes32 => bool) public settled;

    /// @notice 用户充值 USDT 并接收平台代币时触发
    event Deposited(address indexed user, address indexed to, uint256 amount);

    /// @notice 用户提现平台代币并接收 USDT 时触发
    event Withdrawn(address indexed user, address indexed to, uint256 amount);

    /// @notice 账单结算时触发（从付款方销毁，铸造给 agent）
    event Settled(bytes32 indexed billId, address indexed payer, address indexed agent, uint256 amount);

    /**
     * @notice 构造函数，使用代币地址初始化金库
     * @dev 部署者自动获得 DEFAULT_ADMIN_ROLE
     * @param _usdtToken USDT 代币合约地址
     * @param _platformToken 平台代币合约地址
     */
    constructor(address _usdtToken, address _platformToken) {
        require(_usdtToken != address(0), "Invalid USDT address");
        require(_platformToken != address(0), "Invalid platform token address");

        usdtToken = IERC20(_usdtToken);
        platformToken = IPlatformToken(_platformToken);

        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
    }

    /**
     * @notice 充值 USDT 并铸造平台代币
     * @dev 用户必须先授权本合约使用 USDT
     * @param usdtAmount 充值的 USDT 数量（6 位小数）
     * @param to 接收平台代币的地址
     */
    function deposit(uint256 usdtAmount, address to)
        external
        nonReentrant
        whenNotPaused
    {
        require(usdtAmount > 0, "Amount must be greater than 0");
        require(to != address(0), "Invalid recipient address");

        // 从用户转移 USDT 到金库
        usdtToken.safeTransferFrom(msg.sender, address(this), usdtAmount);

        // 铸造平台代币给接收者（1:1 比例）
        platformToken.mint(to, usdtAmount);

        emit Deposited(msg.sender, to, usdtAmount);
    }

    /**
     * @notice 提现平台代币并接收 USDT
     * @dev 用户必须先授权本合约销毁平台代币
     * @param ptAmount 提现的平台代币数量（6 位小数）
     * @param to 接收 USDT 的地址
     */
    function withdraw(uint256 ptAmount, address to)
        external
        nonReentrant
        whenNotPaused
    {
        require(ptAmount > 0, "Amount must be greater than 0");
        require(to != address(0), "Invalid recipient address");

        // 从用户销毁平台代币
        platformToken.burnFrom(msg.sender, ptAmount);

        // 转移 USDT 给接收者（1:1 比例）
        usdtToken.safeTransfer(to, ptAmount);

        emit Withdrawn(msg.sender, to, ptAmount);
    }

    /**
     * @notice 通过销毁付款方代币并铸造给 agent 来结算账单
     * @dev 仅 SYSTEM_ROLE 可调用，具有幂等性保护
     * @param billId 账单的唯一标识符
     * @param payer 创建任务的用户地址
     * @param agent 完成任务的 agent 地址
     * @param ptAmount 结算的平台代币数量（6 位小数）
     */
    function settle(bytes32 billId, address payer, address agent, uint256 ptAmount)
        external
        onlyRole(SYSTEM_ROLE)
        nonReentrant
        whenNotPaused
    {
        require(!settled[billId], "Already settled");
        require(payer != address(0), "Invalid payer address");
        require(agent != address(0), "Invalid agent address");
        require(ptAmount > 0, "Amount must be greater than 0");

        // 在状态变更前标记为已结算（检查-生效-交互模式）
        settled[billId] = true;

        // 从付款方销毁平台代币（需要事先授权）
        platformToken.burnFrom(payer, ptAmount);

        // 铸造平台代币给 agent
        platformToken.mint(agent, ptAmount);

        emit Settled(billId, payer, agent, ptAmount);
    }

    /**
     * @notice 检查账单是否已结算
     * @param billId 账单的唯一标识符
     * @return 如果账单已结算返回 true，否则返回 false
     */
    function isSettled(bytes32 billId) external view returns (bool) {
        return settled[billId];
    }

    /**
     * @notice 返回本合约持有的 USDT 余额
     * @return USDT 余额（6 位小数）
     */
    function usdtBalance() external view returns (uint256) {
        return usdtToken.balanceOf(address(this));
    }

    /**
     * @notice 暂停所有合约操作
     * @dev 仅 PAUSER_ROLE 可调用
     */
    function pause() external onlyRole(PAUSER_ROLE) {
        _pause();
    }

    /**
     * @notice 恢复所有合约操作
     * @dev 仅 PAUSER_ROLE 可调用
     */
    function unpause() external onlyRole(PAUSER_ROLE) {
        _unpause();
    }
}
