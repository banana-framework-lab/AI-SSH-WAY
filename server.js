const ssh2 = require('ssh2');
const { Server: SSHServer, Client: SSHClient } = ssh2;
const WebSocket = require('ws');
const fs = require('fs');
const crypto = require('crypto');

// 加载配置
const config = JSON.parse(fs.readFileSync('./config.json', 'utf8'));

// 存储活跃的会话
const activeSessions = new Map();
let sessionIdCounter = 0;

// WebSocket 服务器用于监控端连接
const wss = new WebSocket.Server({ port: config.monitorServer.port });
const monitorClients = new Set();

console.log(`[监控服务器] 启动在端口 ${config.monitorServer.port}`);
console.log(`[提示] 运行 'npm run monitor' 启动监控客户端\n`);

// 处理监控端连接
wss.on('connection', (ws) => {
  console.log('[监控端] 新的监控客户端已连接');
  monitorClients.add(ws);
  
  // 发送当前活跃会话列表
  ws.send(JSON.stringify({
    type: 'session_list',
    sessions: Array.from(activeSessions.entries()).map(([id, session]) => ({
      id,
      username: session.username,
      clientIP: session.clientIP,
      startTime: session.startTime
    }))
  }));
  
  // 处理监控端命令
  ws.on('message', (message) => {
    try {
      const cmd = JSON.parse(message);
      handleMonitorCommand(cmd, ws);
    } catch (err) {
      console.error('[监控端] 解析命令失败:', err);
    }
  });
  
  ws.on('close', () => {
    console.log('[监控端] 监控客户端已断开');
    monitorClients.delete(ws);
  });
});

// 处理监控端命令
function handleMonitorCommand(cmd, ws) {
  switch (cmd.type) {
    case 'kick_session':
      kickSession(cmd.sessionId);
      break;
    case 'send_input':
      sendInputToSession(cmd.sessionId, cmd.data);
      break;
    case 'list_sessions':
      ws.send(JSON.stringify({
        type: 'session_list',
        sessions: Array.from(activeSessions.entries()).map(([id, session]) => ({
          id,
          username: session.username,
          clientIP: session.clientIP,
          startTime: session.startTime
        }))
      }));
      break;
  }
}

// 踢出会话
function kickSession(sessionId) {
  const session = activeSessions.get(sessionId);
  if (session) {
    console.log(`[控制] 踢出会话 ${sessionId}`);
    if (session.stream) {
      session.stream.write('\r\n\r\n*** 你的连接已被管理员中断 ***\r\n\r\n');
      session.stream.end();
    }
    if (session.sshClient) {
      session.sshClient.end();
    }
    if (session.connection) {
      session.connection.end();
    }
    activeSessions.delete(sessionId);
    broadcastToMonitors({
      type: 'session_ended',
      sessionId,
      reason: 'kicked'
    });
  }
}

// 向会话发送输入
function sendInputToSession(sessionId, data) {
  const session = activeSessions.get(sessionId);
  if (session && session.targetStream) {
    // 写入到目标服务器的流，这样命令会在目标服务器上执行
    session.targetStream.write(data);
  }
}

// 广播消息到所有监控端
function broadcastToMonitors(data) {
  const message = JSON.stringify(data);
  monitorClients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

// 生成或加载 SSH 主机密钥
function getHostKey() {
  const keyPath = './host_key';
  
  // 如果密钥文件存在，直接读取
  if (fs.existsSync(keyPath)) {
    console.log('[SSH代理] 使用已存在的主机密钥');
    return fs.readFileSync(keyPath, 'utf8');
  }
  
  // 否则生成新密钥并保存
  console.log('[SSH代理] 生成新的主机密钥...');
  const privateKey = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs1', format: 'pem' }
  }).privateKey;
  
  fs.writeFileSync(keyPath, privateKey);
  console.log('[SSH代理] 主机密钥已保存到 host_key');
  
  return privateKey;
}

// 创建 SSH 代理服务器
const hostKey = getHostKey();

new SSHServer({
  hostKeys: [hostKey]
}, (client, info) => {
  const sessionId = ++sessionIdCounter;
  const clientIP = info.ip;
  
  console.log(`[SSH代理] 新连接来自 ${clientIP}`);
  
  const session = {
    id: sessionId,
    clientIP,
    startTime: new Date().toISOString(),
    connection: client,
    username: null,
    sshClient: null,
    stream: null,
    targetStream: null
  };
  
  activeSessions.set(sessionId, session);
  
  // 广播新会话
  broadcastToMonitors({
    type: 'session_started',
    sessionId,
    clientIP,
    startTime: session.startTime
  });
  
  // 辅助函数：获取日志前缀
  const getLogPrefix = () => {
    return session.username ? `[${session.username}]` : `[会话 ${sessionId}]`;
  };
  
  client.on('authentication', (ctx) => {
    const username = ctx.username;
    session.username = username;
    
    console.log(`[SSH代理] 用户 ${username} 尝试登录 (来自 ${clientIP}), 方法: ${ctx.method}`);
    
    // 检查用户是否在允许列表中
    const user = config.users.find(u => u.username === username);
    
    if (!user) {
      console.log(`[SSH代理] 用户 ${username} 不在允许列表中`);
      ctx.reject();
      return;
    }
    
    // 验证密码
    if (ctx.method === 'password') {
      if (ctx.password === user.password) {
        console.log(`[SSH代理] 用户 ${username} 密码验证成功`);
        ctx.accept();
      } else {
        console.log(`[SSH代理] 用户 ${username} 密码错误`);
        ctx.reject();
      }
    } else if (ctx.method === 'none') {
      console.log(`[SSH代理] 用户 ${username} 要求密码认证`);
      ctx.reject(['password']);
    } else if (ctx.method === 'publickey') {
      console.log(`[SSH代理] 用户 ${username} 拒绝公钥认证，要求密码认证`);
      ctx.reject(['password']);
    } else if (ctx.method === 'keyboard-interactive') {
      console.log(`[SSH代理] 用户 ${username} 拒绝 keyboard-interactive 认证，要求密码认证`);
      ctx.reject(['password']);
    } else {
      console.log(`[SSH代理] 用户 ${username} 不支持的认证方法: ${ctx.method}`);
      ctx.reject(['password']);
    }
  });
  
  client.on('ready', () => {
    console.log(`[SSH代理] ${getLogPrefix()} 认证成功，已连接`);
    
    // 更新监控端的会话信息，包含用户名
    broadcastToMonitors({
      type: 'session_started',
      sessionId,
      username: session.username,
      clientIP: session.clientIP,
      startTime: session.startTime
    });
  });
  
  client.on('session', (accept, reject) => {
    const clientSession = accept();
    
    clientSession.on('pty', (accept, reject, info) => {
      accept && accept();
    });
    
    clientSession.on('shell', (accept, reject) => {
      const clientStream = accept();
      session.stream = clientStream;
      
      console.log(`[SSH代理] ${getLogPrefix()} 正在连接到目标服务器 ${config.targetServer.host}:${config.targetServer.port}...`);
      
      // 创建到目标服务器的连接
      const sshClient = new SSHClient();
      session.sshClient = sshClient;
      
      sshClient.on('ready', () => {
        console.log(`[SSH代理] ${getLogPrefix()} 已连接到目标服务器`);
        
        // 在目标服务器上打开 shell
        sshClient.shell((err, targetStream) => {
          if (err) {
            console.error(`[SSH代理] ${getLogPrefix()} 打开 shell 失败:`, err);
            clientStream.write('\r\n无法打开远程 shell\r\n');
            clientStream.end();
            return;
          }
          
          // 保存 targetStream 到 session，这样监控端可以向目标服务器发送命令
          session.targetStream = targetStream;
          
          console.log(`[SSH代理] ${getLogPrefix()} shell 已建立，开始转发数据`);
          
          // 客户端 -> 目标服务器
          clientStream.on('data', (data) => {
            targetStream.write(data);
            // 广播输入到监控端
            broadcastToMonitors({
              type: 'session_input',
              sessionId,
              data: data.toString('base64')
            });
          });
          
          // 目标服务器 -> 客户端 + 监控端
          targetStream.on('data', (data) => {
            clientStream.write(data);
            // 广播输出到监控端
            broadcastToMonitors({
              type: 'session_output',
              sessionId,
              data: data.toString('base64')
            });
          });
          
          // 处理关闭
          clientStream.on('close', () => {
            targetStream.end();
            console.log(`[SSH代理] ${getLogPrefix()} 客户端流已关闭`);
          });
          
          targetStream.on('close', () => {
            clientStream.end();
            console.log(`[SSH代理] ${getLogPrefix()} 目标流已关闭`);
          });
        });
      });
      
      sshClient.on('error', (err) => {
        console.error(`[SSH代理] ${getLogPrefix()} 连接目标服务器失败:`, err.message);
        clientStream.write(`\r\n连接目标服务器失败: ${err.message}\r\n`);
        clientStream.end();
      });
      
      // 构建目标服务器认证信息
      const targetAuth = {
        host: config.targetServer.host,
        port: config.targetServer.port,
        username: config.targetServer.username,
        readyTimeout: 30000
      };
      
      // 使用配置的认证方式连接目标服务器
      if (config.targetServer.password) {
        targetAuth.password = config.targetServer.password;
      } else if (config.targetServer.privateKey) {
        try {
          targetAuth.privateKey = fs.readFileSync(config.targetServer.privateKey);
        } catch (err) {
          console.error(`[SSH代理] ${getLogPrefix()} 读取私钥文件失败:`, err.message);
          clientStream.write(`\r\n读取私钥文件失败: ${err.message}\r\n`);
          clientStream.end();
          return;
        }
      }
      
      sshClient.connect(targetAuth);
    });
  });
  
  client.on('close', () => {
    console.log(`[SSH代理] ${getLogPrefix()} 连接已关闭`);
    if (session.sshClient) {
      session.sshClient.end();
    }
    activeSessions.delete(sessionId);
    broadcastToMonitors({
      type: 'session_ended',
      sessionId,
      reason: 'client_disconnect'
    });
  });
  
  client.on('error', (err) => {
    console.error(`[SSH代理] ${getLogPrefix()} 错误:`, err.message);
  });
  
}).listen(config.proxyServer.port, config.proxyServer.host, () => {
  console.log(`[SSH代理服务器] 监听在 ${config.proxyServer.host}:${config.proxyServer.port}`);
  console.log(`\n用户连接命令:`);
  config.users.forEach(user => {
    console.log(`  ssh ${user.username}@127.0.0.1 -p ${config.proxyServer.port}`);
    console.log(`  密码: ${user.password}`);
  });
  console.log('');
});
