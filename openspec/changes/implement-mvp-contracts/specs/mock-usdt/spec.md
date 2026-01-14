# Spec: Mock USDT

测试用的 USDT 代币合约,仅用于开发和测试环境。

## ADDED Requirements

### Requirement: MockUSDT MUST 实现标准 ERC20 接口
MockUSDT MUST comply with the ERC20 standard to simulate real USDT behavior for testing purposes.

#### Scenario: 查询代币信息
```
WHEN 查询代币信息
THEN name() 返回 "Mock USDT"
AND symbol() 返回 "USDT"
AND decimals() 返回 6
```

#### Scenario: 转账功能正常工作
```
GIVEN 用户 A 拥有 1000 USDT
WHEN 用户 A 调用 transfer(用户B, 500 * 10^6)
THEN 用户 A 余额减少 500 * 10^6
AND 用户 B 余额增加 500 * 10^6
AND 触发 Transfer 事件
```

### Requirement: 任何人 MUST 能够铸造代币用于测试
MockUSDT MUST provide a public mint function to facilitate testing, allowing anyone to mint tokens for test purposes.

#### Scenario: 用户铸造测试代币
```
GIVEN 用户 A 需要测试代币
WHEN 用户 A 调用 mint(用户A, 10000 * 10^6)
THEN 用户 A 余额增加 10000 * 10^6
AND 总供应量增加 10000 * 10^6
```

#### Scenario: 任何地址都可以调用 mint
```
GIVEN 任意地址 0xAny
WHEN 该地址调用 mint(目标地址, 1000 * 10^6)
THEN 交易成功
AND 目标地址余额增加
```

### Requirement: 合约部署时 MUST 正确初始化
The contract MUST be initialized at deployment with token name "Mock USDT", symbol "USDT", and 6 decimals.

#### Scenario: 部署后验证初始状态
```
GIVEN 合约已部署
WHEN 查询合约状态
THEN name() 返回 "Mock USDT"
AND symbol() 返回 "USDT"
AND decimals() 返回 6
AND totalSupply() 返回 0
```
