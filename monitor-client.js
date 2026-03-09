const WebSocket = require('ws');

const MONITOR_PORT = process.argv[2] || 3000;
const ws = new WebSocket(`ws://localhost:${MONITOR_PORT}`);

const sessions = new Map();
const userSessions = new Map();
let currentSessionId = null;
let currentUsername = null;
let watchMode = false;

// Command mode input buffer
let commandBuffer = '';

function showPrompt() {
  if (!watchMode) {
    process.stdout.write('\rmonitor> ' + commandBuffer);
  }
}

function clearLine() {
  process.stdout.write('\r' + ' '.repeat(80) + '\r');
}

ws.on('open', () => {
  console.log('='.repeat(60));
  console.log('已连接到 SSH 监控服务器');
  console.log('='.repeat(60));
  console.log('\n可用命令:');
  console.log('  list                - 列出所有在线用户');
  console.log('  watch <username>    - 监控指定用户');
  console.log('  help                - 显示帮助');
  console.log('  exit                - 退出监控客户端');
  console.log('='.repeat(60) + '\n');
  
  // Enable raw mode for all input handling
  if (process.stdin.isTTY) {
    process.stdin.setRawMode(true);
  }
  process.stdin.resume();
  process.stdin.on('data', handleInput);
  
  showPrompt();
});

ws.on('message', (data) => {
  try {
    const msg = JSON.parse(data);
    handleMessage(msg);
  } catch (err) {
    console.error('解析消息失败:', err);
  }
});

ws.on('close', () => {
  console.log('\n与监控服务器的连接已断开');
  process.exit(0);
});

ws.on('error', (err) => {
  console.error('WebSocket 错误:', err.message);
  process.exit(1);
});

function handleMessage(msg) {
  switch (msg.type) {
    case 'session_list':
      if (!watchMode) {
        clearLine();
        console.log('\n当前在线用户:');
        console.log('-'.repeat(60));
        if (msg.sessions.length === 0) {
          console.log('  (无在线用户)');
        } else {
          msg.sessions.forEach(s => {
            sessions.set(s.id, s);
            if (s.username) {
              userSessions.set(s.username, s.id);
              console.log(`  ${s.username} (来自 ${s.clientIP})`);
              console.log(`    连接时间: ${new Date(s.startTime).toLocaleString()}`);
            }
          });
        }
        console.log('-'.repeat(60));
        showPrompt();
      }
      break;
      
    case 'session_started':
      if (msg.username) {
        const existingSession = sessions.get(msg.sessionId);
        if (!existingSession || !existingSession.username) {
          sessions.set(msg.sessionId, {
            id: msg.sessionId,
            username: msg.username,
            clientIP: msg.clientIP,
            startTime: msg.startTime
          });
          userSessions.set(msg.username, msg.sessionId);
          
          if (!watchMode) {
            clearLine();
            console.log(`[用户上线] ${msg.username} 已连接 (来自 ${msg.clientIP})`);
            showPrompt();
          }
        }
      } else {
        sessions.set(msg.sessionId, {
          id: msg.sessionId,
          username: null,
          clientIP: msg.clientIP,
          startTime: msg.startTime
        });
      }
      break;
      
    case 'session_ended':
      const endedSession = sessions.get(msg.sessionId);
      if (endedSession && endedSession.username) {
        userSessions.delete(endedSession.username);
      }
      sessions.delete(msg.sessionId);
      
      if (currentSessionId === msg.sessionId) {
        console.log(`\n\n[用户下线] ${currentUsername} 已断开连接 (原因: ${msg.reason})`);
        exitWatchMode();
      } else if (!watchMode && endedSession && endedSession.username) {
        clearLine();
        console.log(`[用户下线] ${endedSession.username} 已断开连接`);
        showPrompt();
      }
      break;
      
    case 'session_output':
      if (currentSessionId === msg.sessionId && watchMode) {
        const output = Buffer.from(msg.data, 'base64').toString();
        process.stdout.write(output);
      }
      break;
  }
}

function handleCommand(input) {
  const parts = input.trim().split(/\s+/);
  const cmd = parts[0];
  
  if (!cmd) {
    showPrompt();
    return;
  }
  
  switch (cmd) {
    case 'list':
      ws.send(JSON.stringify({ type: 'list_sessions' }));
      break;
      
    case 'watch':
      const username = parts[1];
      if (!username) {
        console.log('错误: 请提供用户名');
        console.log('用法: watch <username>');
        showPrompt();
      } else {
        const sessionId = userSessions.get(username);
        if (!sessionId) {
          console.log(`错误: 用户 ${username} 不在线`);
          console.log('提示: 使用 list 命令查看在线用户');
          showPrompt();
        } else {
          enterWatchMode(username, sessionId);
        }
      }
      break;
      
    case 'help':
      console.log('\n可用命令:');
      console.log('  list                - 列出所有在线用户');
      console.log('  watch <username>    - 监控指定用户');
      console.log('  help                - 显示帮助');
      console.log('  exit                - 退出监控客户端');
      console.log('\n示例:');
      console.log('  watch smallpig      - 监控用户 smallpig');
      showPrompt();
      break;
      
    case 'exit':
      console.log('\n再见!');
      ws.close();
      process.exit(0);
      break;
      
    default:
      console.log(`未知命令: ${cmd}. 输入 'help' 查看帮助`);
      showPrompt();
      break;
  }
}

function enterWatchMode(username, sessionId) {
  currentSessionId = sessionId;
  currentUsername = username;
  watchMode = true;
  commandBuffer = '';
  
  console.clear();
  
  console.log('='.repeat(60));
  console.log(`  正在监控用户: ${username}`);
  console.log('  Ctrl+D: 退出监控  |  Ctrl+K: 踢出用户');
  console.log('='.repeat(60));
  console.log('');
}

function exitWatchMode() {
  watchMode = false;
  const username = currentUsername;
  currentSessionId = null;
  currentUsername = null;
  commandBuffer = '';
  
  console.clear();
  console.log(`已退出监控模式 (用户: ${username})\n`);
  showPrompt();
}

function handleInput(data) {
  const byte = data[0];
  
  if (watchMode) {
    // Watch mode: forward all input to SSH session
    if (byte === 4) { // Ctrl+D
      exitWatchMode();
      return;
    }
    
    if (byte === 11) { // Ctrl+K
      ws.send(JSON.stringify({ type: 'kick_session', sessionId: currentSessionId }));
      console.log(`\n[已踢出用户 ${currentUsername}]`);
      exitWatchMode();
      return;
    }
    
    ws.send(JSON.stringify({ 
      type: 'send_input', 
      sessionId: currentSessionId, 
      data: data.toString()
    }));
  } else {
    // Command mode: handle line editing
    if (byte === 3) { // Ctrl+C
      console.log('\n再见!');
      ws.close();
      process.exit(0);
    } else if (byte === 13) { // Enter
      process.stdout.write('\n');
      const cmd = commandBuffer.trim();
      commandBuffer = '';
      if (cmd) {
        handleCommand(cmd);
      } else {
        showPrompt();
      }
    } else if (byte === 127 || byte === 8) { // Backspace
      if (commandBuffer.length > 0) {
        commandBuffer = commandBuffer.slice(0, -1);
        clearLine();
        showPrompt();
      }
    } else if (byte >= 32 && byte <= 126) { // Printable characters
      commandBuffer += data.toString();
      process.stdout.write(data.toString());
    }
  }
}

// Ctrl+C is handled in handleInput function

process.on('exit', () => {
  if (process.stdin.isTTY && process.stdin.isRaw) {
    process.stdin.setRawMode(false);
  }
});
