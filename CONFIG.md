# 配置文件说明

## 快速开始

1. 复制示例配置文件：
   ```bash
   cp config.example.json config.json
   ```

2. 编辑 `config.json`，修改以下内容：
   - 添加允许连接的用户（用户名和密码）
   - 设置目标 Linux 服务器的连接信息

3. 启动服务器：
   ```bash
   npm start
   ```

## 配置文件结构

```json
{
  "proxyServer": {
    "host": "0.0.0.0",
    "port": 2222
  },
  "users": [
    {
      "username": "smallpig",
      "password": "123456"
    }
  ],
  "targetServer": {
    "host": "192.168.1.100",
    "port": 22,
    "username": "root",
    "password": "server-password"
  },
  "monitorServer": {
    "port": 3000
  }
}
```

## 配置项说明

### proxyServer - 代理服务器配置

用户会连接到这个代理服务器。

- **host**: 监听地址
  - `"0.0.0.0"` - 监听所有网络接口（推荐，允许远程连接）
  - `"127.0.0.1"` - 只允许本机连接
  - `"192.168.1.10"` - 只监听指定 IP

- **port**: 监听端口
  - 默认 `2222`
  - 用户使用此端口连接：`ssh user@server-ip -p 2222`

### users - 允许连接的用户列表

可以添加多个用户，每个用户有独立的用户名和密码。

```json
"users": [
  {
    "username": "smallpig",
    "password": "123456"
  },
  {
    "username": "bigpig",
    "password": "654321"
  },
  {
    "username": "admin",
    "password": "admin888"
  }
]
```

- **username**: 用户名（用户连接时使用）
- **password**: 密码（用户连接时输入）

**注意**：
- 所有用户最终都会以 `targetServer.username` 的身份连接到目标服务器
- 这里的用户名和密码只用于代理服务器的认证
- 不同用户可以有不同的密码，方便管理和追踪

### targetServer - 目标服务器配置

这是真实的 Linux 服务器，代理会转发所有连接到这里。

- **host**: 目标服务器 IP 或域名
  - 例如：`"192.168.1.100"` 或 `"server.example.com"`

- **port**: SSH 端口
  - 默认 `22`
  - 如果目标服务器 SSH 端口不是 22，需要修改

- **username**: 连接目标服务器的用户名
  - 所有代理用户都会以这个身份登录目标服务器
  - 例如：`"root"` 或 `"ubuntu"`

#### 认证方式 1：密码认证

```json
"targetServer": {
  "host": "192.168.1.100",
  "port": 22,
  "username": "root",
  "password": "your-server-password"
}
```

#### 认证方式 2：SSH 密钥认证

```json
"targetServer": {
  "host": "192.168.1.100",
  "port": 22,
  "username": "root",
  "privateKey": "C:\\Users\\Admin\\.ssh\\id_rsa"
}
```

**路径格式：**
- Windows: `"C:\\Users\\Admin\\.ssh\\id_rsa"` 或 `"C:/Users/Admin/.ssh/id_rsa"`
- Linux/Mac: `"/home/user/.ssh/id_rsa"`

### monitorServer - 监控服务器配置

监控客户端连接到这个端口。

- **port**: WebSocket 端口
  - 默认 `3000`
  - 监控客户端使用：`npm run monitor`

## 完整配置示例

### 示例 1：单用户 + 密码认证

```json
{
  "proxyServer": {
    "host": "0.0.0.0",
    "port": 2222
  },
  "users": [
    {
      "username": "developer",
      "password": "dev123"
    }
  ],
  "targetServer": {
    "host": "192.168.1.100",
    "port": 22,
    "username": "root",
    "password": "server-password"
  },
  "monitorServer": {
    "port": 3000
  }
}
```

用户连接：`ssh developer@your-server-ip -p 2222`

### 示例 2：多用户 + SSH 密钥认证

```json
{
  "proxyServer": {
    "host": "0.0.0.0",
    "port": 2222
  },
  "users": [
    {
      "username": "alice",
      "password": "alice123"
    },
    {
      "username": "bob",
      "password": "bob456"
    },
    {
      "username": "charlie",
      "password": "charlie789"
    }
  ],
  "targetServer": {
    "host": "production-server.com",
    "port": 22,
    "username": "ubuntu",
    "privateKey": "/home/admin/.ssh/production_key"
  },
  "monitorServer": {
    "port": 3000
  }
}
```

用户连接：
- `ssh alice@your-server-ip -p 2222` (密码: alice123)
- `ssh bob@your-server-ip -p 2222` (密码: bob456)
- `ssh charlie@your-server-ip -p 2222` (密码: charlie789)

### 示例 3：自定义端口

```json
{
  "proxyServer": {
    "host": "0.0.0.0",
    "port": 8022
  },
  "users": [
    {
      "username": "admin",
      "password": "admin888"
    }
  ],
  "targetServer": {
    "host": "192.168.1.100",
    "port": 2222,
    "username": "root",
    "password": "server-password"
  },
  "monitorServer": {
    "port": 8080
  }
}
```

- 用户连接：`ssh admin@your-server-ip -p 8022`
- 监控连接：`node monitor-client.js 8080`

## 安全建议

1. **不要提交 config.json 到 git**
   - 已在 `.gitignore` 中排除

2. **使用强密码**
   - 用户密码至少 8 位
   - 包含字母、数字、特殊字符

3. **定期更换密码**
   - 建议每月更换一次

4. **使用 SSH 密钥**
   - 比密码更安全
   - 推荐用于生产环境

5. **限制访问**
   - 使用防火墙限制谁可以连接到代理端口
   - 只允许信任的 IP 访问

6. **监控日志**
   - 定期检查服务器日志
   - 发现异常及时处理

## 常见问题

**Q: 如何添加新用户？**
A: 在 `users` 数组中添加新的用户对象，重启服务器即可。

**Q: 用户可以修改目标服务器的文件吗？**
A: 可以。所有用户都以 `targetServer.username` 的身份操作，拥有相同的权限。

**Q: 如何删除用户？**
A: 从 `users` 数组中删除对应的用户对象，重启服务器。

**Q: 端口被占用怎么办？**
A: 修改 `proxyServer.port` 或 `monitorServer.port` 为其他端口。

**Q: 可以连接到多个目标服务器吗？**
A: 当前版本不支持。所有用户都连接到同一个目标服务器。
