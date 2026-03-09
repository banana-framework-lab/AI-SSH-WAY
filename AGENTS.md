# AGENTS.md - Developer Guide for AI Coding Agents

This document provides guidelines for AI coding agents working on the ssh-way project.

## Project Overview

ssh-way is an SSH proxy server with real-time monitoring capabilities. It allows administrators to monitor and control user SSH sessions in real-time.

**Architecture:**
- `server.js` - SSH proxy server that forwards connections and broadcasts session data
- `monitor-client.js` - CLI client for monitoring and controlling active sessions
- Communication via WebSocket for real-time monitoring
- User authentication with username/password
- Session management by username (not session ID)

## Build & Run Commands

### Start the SSH proxy server
```bash
npm start
```

### Start the monitoring client
```bash
npm run monitor
```

### Install dependencies
```bash
npm install
```

### No tests currently
The project does not have automated tests yet. Manual testing is required.

## Code Style Guidelines

### Module System
- **Type:** CommonJS (`require`/`module.exports`)
- **No ES6 imports:** Use `const module = require('module')` not `import`

### Imports
```javascript
// Node.js built-ins first
const fs = require('fs');
const crypto = require('crypto');

// Third-party modules
const ssh2 = require('ssh2');
const { Server: SSHServer, Client: SSHClient } = ssh2;
const WebSocket = require('ws');

// Destructure when needed
const { Server, Client } = require('ssh2');
```

### Naming Conventions
- **Variables/Functions:** camelCase (`activeSessions`, `handleMessage`)
- **Constants:** UPPER_SNAKE_CASE for true constants (`MONITOR_PORT`)
- **Classes:** PascalCase (not used in this project)
- **Files:** kebab-case (`monitor-client.js`)
- **Session objects:** Use descriptive properties
  ```javascript
  const session = {
    id: sessionId,
    username: null,
    clientIP: info.ip,
    startTime: new Date().toISOString(),
    stream: null,
    targetStream: null
  };
  ```

### Formatting
- **Indentation:** 2 spaces (no tabs)
- **Semicolons:** Required at end of statements
- **Quotes:** Single quotes for strings (`'hello'`)
- **Line length:** No strict limit, but keep readable
- **Braces:** Always use braces for blocks, even single-line
  ```javascript
  if (condition) {
    doSomething();
  }
  ```

### Comments
- Use Chinese comments for user-facing messages in console logs
- Use English for code comments explaining logic
- Format: `// Comment` or `/* Multi-line comment */`
```javascript
// 处理监控端连接
console.log('[监控端] 新的监控客户端已连接');

// Handle session cleanup when client disconnects
client.on('close', () => {
  // Clean up resources
});
```

### Error Handling
- Always wrap JSON parsing in try-catch
- Log errors with descriptive prefixes
- Use console.error for errors, console.log for info
```javascript
try {
  const msg = JSON.parse(data);
  handleMessage(msg);
} catch (err) {
  console.error('[监控端] 解析命令失败:', err);
}
```

### Async Patterns
- Use callbacks for event handlers (Node.js style)
- No async/await in current codebase
- Event-driven architecture with `.on()` handlers
```javascript
ws.on('message', (data) => {
  // Handle message
});

sshClient.on('ready', () => {
  // Handle ready state
});
```

### Data Structures
- Use `Map` for session storage (not plain objects)
- Use `Set` for client collections
```javascript
const activeSessions = new Map();
const monitorClients = new Set();
```

### WebSocket Message Format
All WebSocket messages use JSON with a `type` field:
```javascript
{
  type: 'session_started',
  sessionId: 1,
  username: 'smallpig',
  clientIP: '127.0.0.1',
  startTime: '2026-03-09T10:00:00.000Z'
}
```

### SSH Stream Handling
- `clientStream` - User's SSH client connection
- `targetStream` - Connection to target server
- Always save `targetStream` to session object for monitor control
```javascript
session.targetStream = targetStream;
```

### Configuration
- Store in `config.json` (gitignored)
- Provide `config.example.json` as template
- Load synchronously at startup
```javascript
const config = JSON.parse(fs.readFileSync('./config.json', 'utf8'));
```

### Host Key Management
- Generate once and persist to `host_key` file
- Reuse same key across restarts to avoid SSH warnings
```javascript
if (fs.existsSync(keyPath)) {
  return fs.readFileSync(keyPath, 'utf8');
}
```

### Logging Format
Use prefixed logs for clarity:
```javascript
console.log(`[SSH代理] 会话 ${sessionId} 用户认证成功`);
console.log(`[监控端] 新的监控客户端已连接`);
console.error(`[SSH代理] 会话 ${sessionId} 错误:`, err.message);
```

## Key Implementation Details

### Session Management
- Sessions identified by auto-incrementing `sessionIdCounter`
- Users identified by username from config
- Monitor uses username, not session ID
- Store both `stream` (client) and `targetStream` (server) in session

### Command Execution from Monitor
- Send commands to `targetStream`, not `clientStream`
- Use `\r` (carriage return) to execute commands
- Commands sent via WebSocket `send_input` message type

### Authentication Flow
1. Client connects → `authentication` event
2. Verify username exists in config
3. Verify password matches
4. Accept authentication
5. Broadcast `session_started` with username after `ready` event

### Data Flow
```
User Input → clientStream → targetStream → Target Server
Target Output → targetStream → clientStream → User
                            ↓
                    Monitor (via WebSocket)
```

## Common Pitfalls

1. **Don't write to clientStream for command execution** - Use targetStream
2. **Don't forget to save targetStream to session** - Monitor needs it
3. **Use `\r` not `\n` for command execution** - SSH requires carriage return
4. **Broadcast session_started after authentication** - Not on initial connection
5. **Always check if session exists** - Sessions can be deleted anytime
6. **NEVER mix readline with raw mode on Windows** - See Terminal Input Handling section below

## Terminal Input Handling (Critical for Windows)

### The Problem
On Windows, `readline.createInterface()` and `process.stdin.setRawMode()` are incompatible:
- Once raw mode is enabled, readline stops responding to input after switching back
- This causes the monitor client to freeze after exiting watch mode
- Symptoms: Can type characters but commands don't execute (no response to Enter key)

### The Solution
**Use raw mode exclusively for all input handling:**

```javascript
// DON'T: Mix readline with raw mode
const rl = readline.createInterface({ input: process.stdin });
// ... later ...
process.stdin.setRawMode(true);  // This breaks readline permanently

// DO: Use raw mode from the start
if (process.stdin.isTTY) {
  process.stdin.setRawMode(true);
}
process.stdin.on('data', handleInput);

function handleInput(data) {
  const byte = data[0];
  
  if (watchMode) {
    // Forward all input to SSH session
    ws.send(JSON.stringify({ type: 'send_input', data: data.toString() }));
  } else {
    // Manually handle command line editing
    if (byte === 13) { // Enter
      // Execute command
    } else if (byte === 127 || byte === 8) { // Backspace
      // Remove last character
    } else if (byte >= 32 && byte <= 126) { // Printable
      // Add to buffer
    }
  }
}
```

### Key Points
- **No readline module** - Handle all input manually in raw mode
- **Single input handler** - Use `watchMode` flag to switch behavior
- **Manual line editing** - Implement backspace, enter, character input yourself
- **No mode switching** - Stay in raw mode throughout the entire session
- **Simple state management** - Just toggle `watchMode` boolean, no stdin reconfiguration

## Testing Workflow

1. Start server: `npm start`
2. Connect user: `ssh smallpig@127.0.0.1 -p 2222` (password: 123456)
3. Start monitor: `npm run monitor`
4. Test commands: `list`, `watch smallpig`, send commands, `/kick`, `/exit`

## File Structure
```
ssh-way/
├── server.js           # Main SSH proxy server
├── monitor-client.js   # Monitoring CLI client
├── config.json         # Configuration (gitignored)
├── config.example.json # Configuration template
├── host_key            # Persistent SSH host key (gitignored)
├── package.json        # Dependencies and scripts
└── *.md                # Documentation
```
