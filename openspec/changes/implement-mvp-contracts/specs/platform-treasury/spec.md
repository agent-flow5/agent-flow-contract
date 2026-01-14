# Spec: Platform Treasury

平台金库合约,负责 USDT 充值、提现和账单结算。

## ADDED Requirements

### Requirement: 用户 MUST 能够充值 USDT 获得平台代币
Users SHALL be able to deposit USDT and receive an equal amount of platform tokens, provided they have approved the Treasury contract.

#### Scenario: 用户成功充值 USDT
```
GIVEN 用户 A 拥有 1000 USDT
AND 用户 A 已授权 Treasury 1000 USDT
WHEN 用户 A 调用 deposit(1000 * 10^6, 用户A)
THEN Treasury 的 USDT 余额增加 1000 * 10^6
AND 用户 A 的平台代币余额增加 1000 * 10^6
AND 触发 Deposited(用户A, 1000 * 10^6) 事件
```

#### Scenario: 用户充值到指定接收地址
```
GIVEN 用户 A 拥有 500 USDT
AND 用户 A 已授权 Treasury 500 USDT
WHEN 用户 A 调用 deposit(500 * 10^6, 用户B)
THEN Treasury 的 USDT 余额增加 500 * 10^6
AND 用户 B 的平台代币余额增加 500 * 10^6
AND 用户 A 的平台代币余额不变
```

#### Scenario: 未授权时充值失败
```
GIVEN 用户 A 拥有 1000 USDT
AND 用户 A 未授权 Treasury
WHEN 用户 A 调用 deposit(1000 * 10^6, 用户A)
THEN 交易回滚
AND 错误信息包含 "ERC20: insufficient allowance"
```

#### Scenario: USDT 余额不足时充值失败
```
GIVEN 用户 A 拥有 100 USDT
AND 用户 A 已授权 Treasury 1000 USDT
WHEN 用户 A 调用 deposit(1000 * 10^6, 用户A)
THEN 交易回滚
AND 错误信息包含 "ERC20: transfer amount exceeds balance"
```

#### Scenario: 合约暂停时充值失败
```
GIVEN 合约已暂停
AND 用户 A 拥有 1000 USDT 并已授权
WHEN 用户 A 调用 deposit(1000 * 10^6, 用户A)
THEN 交易回滚
AND 错误信息包含 "Pausable: paused"
```

### Requirement: 用户 MUST 能够提现平台代币换回 USDT
Users SHALL be able to withdraw platform tokens and receive an equal amount of USDT, provided they have approved the Treasury contract and Treasury has sufficient USDT balance.

#### Scenario: 用户成功提现
```
GIVEN 用户 A 拥有 1000 个平台代币
AND 用户 A 已授权 Treasury 1000 * 10^6 平台代币
AND Treasury 拥有至少 1000 USDT
WHEN 用户 A 调用 withdraw(1000 * 10^6, 用户A)
THEN 用户 A 的平台代币余额减少 1000 * 10^6
AND 用户 A 的 USDT 余额增加 1000 * 10^6
AND Treasury 的 USDT 余额减少 1000 * 10^6
AND 触发 Withdrawn(用户A, 1000 * 10^6) 事件
```

#### Scenario: 提现到指定地址
```
GIVEN 用户 A 拥有 500 个平台代币
AND 用户 A 已授权 Treasury 500 * 10^6 平台代币
AND Treasury 拥有至少 500 USDT
WHEN 用户 A 调用 withdraw(500 * 10^6, 用户B)
THEN 用户 A 的平台代币余额减少 500 * 10^6
AND 用户 B 的 USDT 余额增加 500 * 10^6
```

#### Scenario: 未授权时提现失败
```
GIVEN 用户 A 拥有 1000 个平台代币
AND 用户 A 未授权 Treasury
WHEN 用户 A 调用 withdraw(1000 * 10^6, 用户A)
THEN 交易回滚
AND 错误信息包含 "ERC20: insufficient allowance"
```

#### Scenario: 平台代币余额不足时提现失败
```
GIVEN 用户 A 拥有 100 个平台代币
AND 用户 A 已授权 Treasury 1000 * 10^6
WHEN 用户 A 调用 withdraw(1000 * 10^6, 用户A)
THEN 交易回滚
AND 错误信息包含 "ERC20: burn amount exceeds balance"
```

#### Scenario: Treasury USDT 余额不足时提现失败
```
GIVEN 用户 A 拥有 1000 个平台代币
AND 用户 A 已授权 Treasury 1000 * 10^6
AND Treasury 仅拥有 100 USDT
WHEN 用户 A 调用 withdraw(1000 * 10^6, 用户A)
THEN 交易回滚
AND 错误信息包含 "ERC20: transfer amount exceeds balance"
```

#### Scenario: 合约暂停时提现失败
```
GIVEN 合约已暂停
AND 用户 A 拥有 1000 个平台代币并已授权
WHEN 用户 A 调用 withdraw(1000 * 10^6, 用户A)
THEN 交易回滚
AND 错误信息包含 "Pausable: paused"
```

### Requirement: SYSTEM 角色 MUST 能够执行账单结算
The backend service with SYSTEM_ROLE SHALL be able to execute bill settlements by burning user platform tokens and minting them to agents, and each bill MUST be settled only once (idempotency).

#### Scenario: 成功结算账单
```
GIVEN 后端服务拥有 SYSTEM_ROLE
AND 用户 A 拥有 1000 个平台代币
AND 用户 A 已授权 Treasury 500 * 10^6
AND 账单 ID "bill-001" 未结算
AND 合约未暂停
WHEN 后端调用 settle("bill-001", 用户A, AgentB, 500 * 10^6)
THEN 用户 A 的平台代币余额减少 500 * 10^6
AND Agent B 的平台代币余额增加 500 * 10^6
AND 平台代币总供应量不变
AND isSettled("bill-001") 返回 true
AND 触发 Settled("bill-001", 用户A, AgentB, 500 * 10^6) 事件
```

#### Scenario: 重复结算同一账单失败
```
GIVEN 后端服务拥有 SYSTEM_ROLE
AND 账单 ID "bill-001" 已结算
WHEN 后端调用 settle("bill-001", 用户A, AgentB, 500 * 10^6)
THEN 交易回滚
AND 错误信息包含 "Already settled"
```

#### Scenario: 非 SYSTEM 角色无法结算
```
GIVEN 攻击者没有 SYSTEM_ROLE
AND 用户 A 拥有 1000 个平台代币并已授权
WHEN 攻击者调用 settle("bill-002", 用户A, 攻击者, 1000 * 10^6)
THEN 交易回滚
AND 错误信息包含 "AccessControl"
```

#### Scenario: 用户授权不足时结算失败
```
GIVEN 后端服务拥有 SYSTEM_ROLE
AND 用户 A 拥有 1000 个平台代币
AND 用户 A 仅授权 Treasury 100 * 10^6
WHEN 后端调用 settle("bill-003", 用户A, AgentB, 500 * 10^6)
THEN 交易回滚
AND 错误信息包含 "ERC20: insufficient allowance"
```

#### Scenario: 合约暂停时结算失败
```
GIVEN 合约已暂停
AND 后端服务拥有 SYSTEM_ROLE
WHEN 后端调用 settle("bill-004", 用户A, AgentB, 500 * 10^6)
THEN 交易回滚
AND 错误信息包含 "Pausable: paused"
```

### Requirement: 合约 MUST 提供只读查询函数
The contract MUST provide read-only query functions for frontend and backend state inspection.

#### Scenario: 查询账单是否已结算
```
GIVEN 账单 "bill-001" 已结算
AND 账单 "bill-002" 未结算
WHEN 调用 isSettled("bill-001")
THEN 返回 true

WHEN 调用 isSettled("bill-002")
THEN 返回 false
```

#### Scenario: 查询 Treasury 的 USDT 余额
```
GIVEN Treasury 持有 10000 USDT
WHEN 调用 usdtBalance()
THEN 返回 10000 * 10^6
```

### Requirement: PAUSER 角色 MUST 能够暂停和恢复合约
Addresses with PAUSER_ROLE SHALL be able to pause and unpause all business operations in emergency situations.

#### Scenario: 暂停合约
```
GIVEN 管理员拥有 PAUSER_ROLE
AND 合约未暂停
WHEN 管理员调用 pause()
THEN 合约状态变为已暂停
AND 所有 deposit/withdraw/settle 操作被阻止
```

#### Scenario: 恢复合约
```
GIVEN 管理员拥有 PAUSER_ROLE
AND 合约已暂停
WHEN 管理员调用 unpause()
THEN 合约状态变为未暂停
AND deposit/withdraw/settle 操作可以正常执行
```

### Requirement: 合约 MUST 防止重入攻击
All external functions MUST be protected against reentrancy attacks using ReentrancyGuard.

#### Scenario: 重入攻击被阻止
```
GIVEN 恶意合约尝试在 deposit 回调中再次调用 deposit
WHEN 恶意合约调用 deposit
THEN 第二次 deposit 调用被阻止
AND 错误信息包含 "ReentrancyGuard: reentrant call"
```

### Requirement: 合约部署时 MUST 正确初始化
The contract MUST be initialized at deployment with USDT and platform token addresses, and the deployer SHALL be granted DEFAULT_ADMIN_ROLE.

#### Scenario: 部署后验证初始状态
```
GIVEN 合约已部署,usdtToken 为 0xUSDT, platformToken 为 0xToken
WHEN 查询合约状态
THEN usdtToken 地址为 0xUSDT (immutable)
AND platformToken 地址为 0xToken (immutable)
AND 部署者拥有 DEFAULT_ADMIN_ROLE
AND 合约未暂停
AND 不存在任何已结算的账单
```

### Requirement: 合约 MUST 定义清晰的角色常量
The contract MUST define role identifier constants for reference by other contracts and scripts.

#### Scenario: 查询角色标识符
```
WHEN 查询 SYSTEM_ROLE 常量
THEN 返回 keccak256("SYSTEM_ROLE")

WHEN 查询 PAUSER_ROLE 常量
THEN 返回 keccak256("PAUSER_ROLE")

WHEN 查询 DEFAULT_ADMIN_ROLE 常量
THEN 返回 0x00
```
