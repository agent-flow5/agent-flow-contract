# Spec: Platform Token

平台代币合约,用于系统内部计价和结算。

## ADDED Requirements

### Requirement: 平台代币 MUST 实现标准 ERC20 接口
The platform token MUST comply with the ERC20 standard for compatibility with wallets and DeFi protocols.

#### Scenario: 用户查询代币余额
```
GIVEN 用户地址为 0xUser
AND 该用户拥有 1000 个平台代币
WHEN 调用 balanceOf(0xUser)
THEN 返回 1000 * 10^6 (假设 6 decimals)
```

#### Scenario: 用户转账代币给其他用户
```
GIVEN 用户 A 拥有 1000 个平台代币
WHEN 用户 A 调用 transfer(用户B, 100 * 10^6)
THEN 用户 A 余额减少 100 * 10^6
AND 用户 B 余额增加 100 * 10^6
AND 触发 Transfer 事件
```

#### Scenario: 用户授权后允许第三方转账
```
GIVEN 用户 A 拥有 1000 个平台代币
WHEN 用户 A 调用 approve(Treasury, 500 * 10^6)
AND Treasury 调用 transferFrom(用户A, 用户B, 200 * 10^6)
THEN 转账成功
AND 授权额度减少到 300 * 10^6
```

### Requirement: Treasury 角色 MUST 能够铸造代币
Only addresses with TREASURY_ROLE SHALL be able to mint new tokens, and minting MUST be blocked when the contract is paused.

#### Scenario: Treasury 为用户铸造代币
```
GIVEN Treasury 合约拥有 TREASURY_ROLE
AND 合约未暂停
WHEN Treasury 调用 mint(用户A, 100 * 10^6)
THEN 用户 A 余额增加 100 * 10^6
AND 总供应量增加 100 * 10^6
AND 触发 Transfer(address(0), 用户A, 100 * 10^6) 事件
```

#### Scenario: 非 Treasury 角色无法铸造代币
```
GIVEN 攻击者地址没有 TREASURY_ROLE
WHEN 攻击者调用 mint(攻击者, 1000000 * 10^6)
THEN 交易回滚
AND 错误信息包含 "AccessControl"
```

#### Scenario: 合约暂停时无法铸造代币
```
GIVEN Treasury 合约拥有 TREASURY_ROLE
AND 合约已暂停
WHEN Treasury 调用 mint(用户A, 100 * 10^6)
THEN 交易回滚
AND 错误信息包含 "Pausable: paused"
```

### Requirement: Treasury 角色 MUST 能够从用户销毁代币
Only addresses with TREASURY_ROLE SHALL be able to burn tokens, which MUST require prior user approval and MUST be blocked when the contract is paused.

#### Scenario: Treasury 销毁用户代币
```
GIVEN 用户 A 拥有 1000 个平台代币
AND 用户 A 已授权 Treasury 500 * 10^6
AND Treasury 合约拥有 TREASURY_ROLE
AND 合约未暂停
WHEN Treasury 调用 burnFrom(用户A, 200 * 10^6)
THEN 用户 A 余额减少 200 * 10^6
AND 总供应量减少 200 * 10^6
AND 授权额度减少到 300 * 10^6
AND 触发 Transfer(用户A, address(0), 200 * 10^6) 事件
```

#### Scenario: 销毁金额超过授权额度时失败
```
GIVEN 用户 A 拥有 1000 个平台代币
AND 用户 A 已授权 Treasury 100 * 10^6
AND Treasury 合约拥有 TREASURY_ROLE
WHEN Treasury 调用 burnFrom(用户A, 200 * 10^6)
THEN 交易回滚
AND 错误信息包含 "insufficient allowance"
```

#### Scenario: 非 Treasury 角色无法销毁代币
```
GIVEN 用户 A 拥有 1000 个平台代币
AND 攻击者获得了用户 A 的授权
AND 攻击者没有 TREASURY_ROLE
WHEN 攻击者调用 burnFrom(用户A, 100 * 10^6)
THEN 交易回滚
AND 错误信息包含 "AccessControl"
```

### Requirement: PAUSER 角色 MUST 能够暂停和恢复合约
Addresses with PAUSER_ROLE SHALL be able to pause and unpause the contract in emergency situations, which MUST block all token transfers, minting, and burning operations.

#### Scenario: 紧急情况下暂停合约
```
GIVEN 管理员拥有 PAUSER_ROLE
AND 合约未暂停
WHEN 管理员调用 pause()
THEN 合约状态变为已暂停
AND 触发 Paused 事件
```

#### Scenario: 暂停状态下阻止所有转账操作
```
GIVEN 合约已暂停
AND 用户 A 拥有 1000 个平台代币
WHEN 用户 A 尝试调用 transfer(用户B, 100 * 10^6)
THEN 交易回滚
AND 错误信息包含 "Pausable: paused"
```

#### Scenario: 恢复合约正常运行
```
GIVEN 管理员拥有 PAUSER_ROLE
AND 合约已暂停
WHEN 管理员调用 unpause()
THEN 合约状态变为未暂停
AND 用户可以正常转账
AND 触发 Unpaused 事件
```

#### Scenario: 非 PAUSER 角色无法暂停合约
```
GIVEN 攻击者没有 PAUSER_ROLE
WHEN 攻击者调用 pause()
THEN 交易回滚
AND 错误信息包含 "AccessControl"
```

### Requirement: 合约 MUST 使用 6 位小数与 USDT 对齐
The platform token MUST use 6 decimals to match USDT, simplifying 1:1 conversion logic.

#### Scenario: 查询代币小数位数
```
WHEN 调用 decimals()
THEN 返回 6
```

### Requirement: 合约 MUST 定义清晰的角色常量
The contract MUST define role identifier constants for reference by other contracts and scripts.

#### Scenario: 查询角色标识符
```
WHEN 查询 TREASURY_ROLE 常量
THEN 返回 keccak256("TREASURY_ROLE")

WHEN 查询 PAUSER_ROLE 常量
THEN 返回 keccak256("PAUSER_ROLE")

WHEN 查询 DEFAULT_ADMIN_ROLE 常量
THEN 返回 0x00 (OpenZeppelin 默认)
```

### Requirement: 合约部署时 MUST 正确初始化
The contract MUST be initialized at deployment with token name, symbol, and the deployer SHALL be granted DEFAULT_ADMIN_ROLE.

#### Scenario: 部署后验证初始状态
```
GIVEN 合约已部署,名称为 "Agent Platform Token",符号为 "APT"
WHEN 查询合约状态
THEN name() 返回 "Agent Platform Token"
AND symbol() 返回 "APT"
AND totalSupply() 返回 0
AND 部署者拥有 DEFAULT_ADMIN_ROLE
AND 合约未暂停
```
