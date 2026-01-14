# Change: Implement MVP Contracts

## Why
Agent Market 平台需要链上支付和结算系统,用户充值 USDT 获得平台代币,在任务完成时通过销毁和铸造操作完成结算。此 MVP 建立了基础的链上结算层,采用 Token 和 Treasury 分离的架构以实现风险隔离和可升级性。

## What Changes
- **新增** PlatformToken 合约: ERC20 代币,支持 mint/burn,基于角色的访问控制和暂停机制
- **新增** PlatformTreasury 合约: 管理 USDT 充值/提现和账单结算,具有幂等性保护
- **新增** MockUSDT 合约: 用于测试的 USDT 模拟代币
- **新增** Hardhat 项目配置: TypeChain 类型生成,测试框架,部署脚本
- **新增** 完整的单元测试和集成测试套件
- **新增** 部署脚本和文档

## Impact
**受影响的规格:**
- platform-token (新增)
- platform-treasury (新增)
- mock-usdt (新增)

**受影响的代码:**
- 新建 contracts/ 目录: PlatformToken.sol, PlatformTreasury.sol, MockUSDT.sol
- 新建 test/ 目录: 完整的测试套件
- 新建 scripts/ 目录: 部署和验证脚本
- 新建 hardhat.config.ts 和相关配置文件

**依赖项:**
- OpenZeppelin Contracts (ERC20, AccessControl, Pausable, ReentrancyGuard, SafeERC20)
- Hardhat + TypeChain + ethers v6
- Sepolia 测试网和 Infura RPC

**角色管理策略:**
- `DEFAULT_ADMIN_ROLE`: 部署者自动获得,用于管理其他角色
- `TREASURY_ROLE`: 部署脚本中自动授予 Treasury 合约地址(固定不变)
- `SYSTEM_ROLE`: 使用独立脚本管理,支持多个后端服务地址(频繁变动)
- `PAUSER_ROLE`: 使用独立脚本管理,授予安全团队/多签(人员变动)
- 提供完整的角色授予/撤销/查询脚本,支持人员离职等场景

**风险与缓解:**
- USDT 授权前置攻击 → 文档说明正确的 approve 模式,使用 SafeERC20
- Treasury 角色配置错误 → 部署脚本包含角色验证,清晰的文档
- 账单重复结算 → settled[billId] 映射确保幂等性
- USDT 救援滥用 → 明确禁止在 rescueERC20 中救援 USDT
- 角色管理混乱 → 固定角色自动设置,变动角色独立脚本管理
