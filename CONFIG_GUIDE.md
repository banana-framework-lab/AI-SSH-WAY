# config.json 配置说明

由于 JSON 不支持注释，这里用单独的文件说明每个配置项的含义。

## 完整配置示例

```json
{
  "proxyServer": {
    "host": "0.0.0.0",
    "port": 2222,
    "hostKeys": []
  },
  "targetServer": {
    "host": "192.168.1.100",
    "port": 22,
    "username": "root",
    "password": "your-password"
  },
  "monitorServer": {
    "port": 3000
  }
}
```

## 配置项详细说明

### proxyServer (代理服务器配置)

这是你的代理服务器的配置，用户会连接到这个服务器。

- **host**: `"0.0.0.0"`
  - 监听的 IP 地址
  - `"0.0.0.0"` = 监听所有网络接口（推荐）
  - `"127.0.0.1"` = 只允许本机连接
  - `"192.168.1.10"` = 只监听指定 IP

- **port**: `2222`
  - 代理服务器监听的端口
  - 用户需要用这个端口连接
  - 例如: `ssh -p 2222 user@your-server`
  - 可以改成任意未被占用的端口

- **hostKeys**: `[]`
  - SSH 主机密钥（保持为空数组即可）
  - 程序会自动生成临时密钥

---

### targetServer (目标服务器配置)

这是真实的 Linux 服务器，代理会转发连接到这里。

**重要**: 用户连接代理时使用的认证方式（密码或 SSH 密钥），会决定代理连接目标服务器时使用的认证方式。

- **host**: `"192.168.1.100"`
  - 目标 Linux 服务器的 IP 地址或域名
  - 例如: `"192.168.1.100"` 或 `"server.example.com"`
  - 这是你想让用户最终连接到的服务器

- **port**: `22`
  - 目标服务器的 SSH 端口
  - 默认是 22
  - 如果目标服务器 SSH 端口不是 22，需要修改

- **username**: `"root"`
  - 连接目标服务器使用的用户名
  - 代理会用这个账号登录目标服务器
  - 所有用户都会以这个身份登录

#### 认证方式 1: 密码认证

- **password**: `"your-password"`
  - 连接目标服务器的密码
  - 当用户使用密码连接代理时，代理会使用这个密码连接目标服务器
  - **安全提示**: 不要把真实密码提交到 git

#### 认证方式 2: SSH 密钥认证

```json
{
  "targetServer": {
    "host": "192.168.1.100",
    "port": 22,
    "username": "root",
    "privateKey": "C:\\Users\\YourName\\.ssh\\id_rsa"
  }
}
```

- **privateKey**: `"C:\\Users\\YourName\\.ssh\\id_rsa"`
  - SSH 私钥文件的路径
  - Windows 路径需要用双反斜杠 `\\` 或单斜杠 `/`
  - Linux/Mac 路径: `"/home/user/.ssh/id_rsa"`
  - 当用户使用 SSH 密钥连接代理时，代理会使用这个私钥连接目标服务器

#### 同时支持两种认证方式

你可以同时配置 `password` 和 `privateKey`，代理会根据用户的连接方式自动选择：

```json
{
  "targetServer": {
    "host": "192.168.1.100",
    "port": 22,
    "username": "root",
    "password": "your-password",
    "privateKey": "C:\\Users\\YourName\\.ssh\\id_rsa"
  }
}
```

- 用户用密码连接 → 代理用密码连接目标服务器
- 用户用 SSH 密钥连接 → 代理用私钥连接目标服务器

---

### monitorServer (监控服务器配置)

这是监控端连接的 WebSocket 服务器。

- **port**: `3000`
  - 监控服务器的端口
  - 你的监控客户端会连接到这个端口
  - 例如: `node monitor-client.js 3000`
  - 可以改成任意未被占用的端口

---

## 实际配置示例

### 示例 1: 只支持密码认证

```json
{
  "proxyServer": {
    "host": "0.0.0.0",
    "port": 2222,
    "hostKeys": []
  },
  "targetServer": {
    "host": "192.168.1.100",
    "port": 22,
    "username": "admin",
    "password": "MySecretPassword123"
  },
  "monitorServer": {
    "port": 3000
  }
}
```

用户连接方式: `ssh -p 2222 anyname@your-proxy-server-ip`
- 用户必须使用密码连接（任意密码都会被接受）
- 代理会用配置的密码连接目标服务器

### 示例 2: 只支持 SSH 密钥认证

```json
{
  "proxyServer": {
    "host": "0.0.0.0",
    "port": 2222,
    "hostKeys": []
  },
  "targetServer": {
    "host": "server.example.com",
    "port": 22,
    "username": "root",
    "privateKey": "/home/user/.ssh/id_rsa"
  },
  "monitorServer": {
    "port": 3000
  }
}
```

用户连接方式: `ssh -i ~/.ssh/id_rsa -p 2222 anyname@your-proxy-server-ip`
- 用户必须使用 SSH 密钥连接
- 代理会用配置的私钥连接目标服务器

### 示例 3: 同时支持两种认证方式（推荐）

```json
{
  "proxyServer": {
    "host": "0.0.0.0",
    "port": 2222,
    "hostKeys": []
  },
  "targetServer": {
    "host": "192.168.1.100",
    "port": 22,
    "username": "root",
    "password": "MyPassword123",
    "privateKey": "C:\\Users\\Admin\\.ssh\\id_rsa"
  },
  "monitorServer": {
    "port": 3000
  }
}
```

用户连接方式:
- 密码方式: `ssh -p 2222 user@your-proxy-server-ip`
- 密钥方式: `ssh -i ~/.ssh/id_rsa -p 2222 user@your-proxy-server-ip`

代理会自动根据用户的认证方式选择对应的方式连接目标服务器。

### 示例 4: 只允许本机连接

```json
{
  "proxyServer": {
    "host": "127.0.0.1",
    "port": 2222,
    "hostKeys": []
  },
  "targetServer": {
    "host": "10.0.0.50",
    "port": 22,
    "username": "ubuntu",
    "password": "password123"
  },
  "monitorServer": {
    "port": 3000
  }
}
```

用户连接方式: `ssh -p 2222 user@localhost` (只能在本机连接)

### 示例 5: 自定义端口

```json
{
  "proxyServer": {
    "host": "0.0.0.0",
    "port": 8022,
    "hostKeys": []
  },
  "targetServer": {
    "host": "192.168.1.100",
    "port": 2222,
    "username": "root",
    "password": "password"
  },
  "monitorServer": {
    "port": 8080
  }
}
```

- 用户连接: `ssh -p 8022 user@your-server`
- 监控连接: `node monitor-client.js 8080`

---

## 配置步骤

1. 复制 `config.example.json` 为 `config.json`
2. 修改 `targetServer.host` 为你的 Linux 服务器 IP
3. 修改 `targetServer.username` 和 `targetServer.password`
4. 如果需要，修改端口号
5. 保存文件
6. 运行 `npm start`

---

## 安全建议

1. **不要提交密码到 git**: `config.json` 已经在 `.gitignore` 中
2. **使用私钥认证**: 比密码更安全
3. **限制访问**: 使用防火墙限制谁可以连接到 2222 端口
4. **定期更换密码**: 如果使用密码认证
5. **监控日志**: 定期检查谁在连接

---

## 常见问题

**Q: 用户连接时需要输入密码吗？**
A: 用户可以选择使用密码或 SSH 密钥连接代理服务器。代理服务器会根据用户的认证方式，自动选择对应的方式连接目标服务器。

**Q: 用户输入的密码会被验证吗？**
A: 不会。用户输入任何密码都会被接受。代理服务器只是识别用户使用的认证方式（密码或密钥），然后用配置文件中的凭据连接目标服务器。

**Q: 如何让用户只能用密码连接？**
A: 在配置文件中只设置 `password`，不设置 `privateKey`。

**Q: 如何让用户只能用 SSH 密钥连接？**
A: 在配置文件中只设置 `privateKey`，不设置 `password`。

**Q: 可以让不同用户连接到不同的服务器吗？**
A: 当前版本不支持。所有用户都会连接到同一个目标服务器。如需此功能，需要修改代码。

**Q: Windows 路径怎么写？**
A: 使用双反斜杠 `"C:\\Users\\Name\\.ssh\\id_rsa"` 或单斜杠 `"C:/Users/Name/.ssh/id_rsa"`

**Q: 端口被占用怎么办？**
A: 修改 `proxyServer.port` 或 `monitorServer.port` 为其他未被占用的端口。
