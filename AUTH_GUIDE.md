# SSH 认证方式说明

## 工作原理

这个 SSH 代理工具支持两种认证方式，并且会根据用户的连接方式自动选择：

```
用户 --[密码/密钥认证]--> 代理服务器 --[对应的认证方式]--> 目标 Linux 服务器
```

## 认证流程

1. **用户连接代理**
   - 用户可以选择用密码或 SSH 密钥连接代理服务器
   - 代理服务器会接受任何密码或密钥（不做验证）

2. **代理识别认证方式**
   - 如果用户使用密码连接 → 代理识别为 `password` 方式
   - 如果用户使用 SSH 密钥连接 → 代理识别为 `publickey` 方式

3. **代理连接目标服务器**
   - 用户用密码连接 → 代理用配置文件中的 `password` 连接目标服务器
   - 用户用密钥连接 → 代理用配置文件中的 `privateKey` 连接目标服务器

## 配置方式

### 方式 1: 只支持密码认证

```json
{
  "targetServer": {
    "host": "192.168.1.100",
    "port": 22,
    "username": "root",
    "password": "MyPassword123"
  }
}
```

用户连接: `ssh -p 2222 user@proxy-server`
- 用户必须使用密码方式连接
- 如果用户尝试用 SSH 密钥连接，会失败

### 方式 2: 只支持 SSH 密钥认证

```json
{
  "targetServer": {
    "host": "192.168.1.100",
    "port": 22,
    "username": "root",
    "privateKey": "/path/to/private/key"
  }
}
```

用户连接: `ssh -i ~/.ssh/id_rsa -p 2222 user@proxy-server`
- 用户必须使用 SSH 密钥方式连接
- 如果用户尝试用密码连接，会失败

### 方式 3: 同时支持两种认证（推荐）

```json
{
  "targetServer": {
    "host": "192.168.1.100",
    "port": 22,
    "username": "root",
    "password": "MyPassword123",
    "privateKey": "/path/to/private/key"
  }
}
```

用户可以自由选择:
- 密码方式: `ssh -p 2222 user@proxy-server`
- 密钥方式: `ssh -i ~/.ssh/id_rsa -p 2222 user@proxy-server`

## 用户连接示例

### 使用密码连接

```bash
# 基本连接
ssh -p 2222 username@proxy-server-ip

# 会提示输入密码（输入任意密码都可以）
```

### 使用 SSH 密钥连接

```bash
# 使用默认密钥
ssh -p 2222 username@proxy-server-ip

# 指定密钥文件
ssh -i ~/.ssh/id_rsa -p 2222 username@proxy-server-ip

# Windows 用户
ssh -i C:\Users\YourName\.ssh\id_rsa -p 2222 username@proxy-server-ip
```

## 重要说明

1. **用户名不重要**: 用户连接时输入的用户名不会被使用，代理会用配置文件中的 `username` 连接目标服务器

2. **密码不验证**: 用户输入任何密码都会被接受，代理只是识别认证方式

3. **密钥不验证**: 用户使用任何 SSH 密钥都会被接受，代理只是识别认证方式

4. **自动选择**: 代理会根据用户的认证方式，自动选择对应的凭据连接目标服务器

## 安全考虑

这个设计的目的是让你能够监控用户的操作，而不是做访问控制。如果你需要：

- **限制谁可以连接**: 使用防火墙或 IP 白名单
- **验证用户身份**: 需要修改代码添加用户认证逻辑
- **记录用户信息**: 所有连接都会在服务器日志中记录

## 日志输出

当用户连接时，你会看到类似的日志：

```
[SSH代理] 新连接来自 192.168.1.50 (会话 1)
[SSH代理] 会话 1 用户认证: john, 方法: password
[SSH代理] 会话 1 使用密码认证连接目标服务器
[SSH代理] 会话 1 已连接到目标服务器
[SSH代理] 会话 1 shell 已建立
```

或者：

```
[SSH代理] 新连接来自 192.168.1.51 (会话 2)
[SSH代理] 会话 2 用户认证: alice, 方法: publickey
[SSH代理] 会话 2 使用公钥认证连接目标服务器
[SSH代理] 会话 2 已连接到目标服务器
[SSH代理] 会话 2 shell 已建立
```

这样你就能清楚地知道用户使用的是哪种认证方式。
