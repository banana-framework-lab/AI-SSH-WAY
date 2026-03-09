# SSH 监控代理工具

这是一个 SSH 代理服务器，允许你监控和控制其他用户的 SSH 会话。

## 功能特性

1. **会话共享**: 用户通过代理连接到 Linux 服务器，你可以实时看到他们的所有操作
2. **实时监控**: 查看用户的输入和输出
3. **远程控制**: 可以向用户的会话发送命令
4. **会话管理**: 随时中断/踢出用户的连接

## 工作原理

```
用户 SSH 客户端 
    ↓
SSH 代理服务器 (本工具, 端口 2222)
    ↓
目标 Linux 服务器 (端口 22)
    
同时:
监控客户端 ← WebSocket (端口 3000) ← SSH 代理服务器
```

代理服务器作为中间人:
- 接收用户的 SSH 连接
- 转发到真实的 Linux 服务器
- 将所有数据流复制一份发送给监控端
- 监控端可以查看、控制、中断会话

## 安装

```bash
npm install
```

## 配置

编辑 `config.json`:

```json
{
  "proxyServer": {
    "host": "0.0.0.0",
    "port": 2222
  },
  "targetServer": {
    "host": "your-linux-server.com",
    "port": 22,
    "username": "your-username",
    "password": "your-password"
  },
  "monitorServer": {
    "port": 3000
  }
}
```

配置说明:
- `proxyServer.port`: 用户连接的端口 (默认 2222)
- `targetServer`: 真实的 Linux 服务器信息
- `monitorServer.port`: 监控端连接的端口 (默认 3000)

## 使用方法

### 1. 启动代理服务器

```bash
node server.js
```

你会看到:
```
[SSH代理服务器] 监听在 0.0.0.0:2222
[监控服务器] 启动在端口 3000
```

### 2. 启动监控客户端

在另一个终端窗口:

```bash
node monitor-client.js
```

或指定端口:

```bash
node monitor-client.js 3000
```

### 3. 让用户连接

用户使用以下命令连接:

```bash
ssh -p 2222 username@your-server-ip
```

注意: 这里的 `username` 是目标 Linux 服务器的用户名，不是代理服务器的。

### 4. 监控和控制

在监控客户端中，你可以使用以下命令:

```
monitor> list                    # 列出所有活跃会话
monitor> watch 1                 # 实时监控会话 1 的输出
monitor> kick 1                  # 踢出会话 1
monitor> input 1 ls -la          # 向会话 1 发送命令
monitor> help                    # 显示帮助
monitor> exit                    # 退出
```

## 监控示例

```
monitor> list

当前活跃会话:
------------------------------------------------------------
  [1] john 来自 192.168.1.100
       开始时间: 2026-03-09T10:30:00.000Z
  [2] alice 来自 192.168.1.101
       开始时间: 2026-03-09T10:35:00.000Z
------------------------------------------------------------

monitor> watch 1

正在监控会话 1... (按 Ctrl+C 停止监控)
============================================================
john@server:~$ ls
file1.txt  file2.txt  documents/
john@server:~$ cd documents
john@server:~/documents$ pwd
/home/john/documents
```

## 在 Xshell/Tabby 中使用

你也可以直接在 Xshell 或 Tabby 中连接到监控服务器:

1. 启动 `server.js`
2. 在 Xshell/Tabby 中创建新连接:
   - 协议: SSH
   - 主机: localhost
   - 端口: 2222
3. 连接后，你会看到用户的所有操作

或者使用 WebSocket 客户端连接到端口 3000 进行监控。

## 安全建议

1. **不要暴露到公网**: 这个工具应该只在内网使用
2. **使用防火墙**: 限制谁可以连接到代理端口
3. **记录日志**: 所有操作都会在服务器端打印日志
4. **定期审计**: 检查谁在使用这个工具

## 故障排除

### 用户无法连接

- 检查防火墙是否开放了 2222 端口
- 确认 `config.json` 中的目标服务器信息正确
- 查看服务器日志输出

### 监控客户端无法连接

- 确认 `server.js` 正在运行
- 检查端口 3000 是否被占用
- 尝试使用 `node monitor-client.js 3000` 指定端口

### 看不到用户输出

- 确认使用了 `watch <id>` 命令
- 检查会话 ID 是否正确
- 按 Ctrl+C 停止监控后重新尝试

## 技术细节

- 使用 `ssh2` 库实现 SSH 协议
- 使用 `ws` 库实现 WebSocket 通信
- 数据使用 Base64 编码传输
- 支持多个监控客户端同时连接

## 许可证

ISC
