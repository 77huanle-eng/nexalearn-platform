/**
 * NexaLearn n8n All Workflows Auto-Importer
 * Tự động nạp, kích hoạt (Active=1) và đăng ký Webhook cho cả 3 workflows:
 * 1. NexaLearn AI Crawler & Ingestion Pipeline (`ai-crawler-trigger`)
 * 2. NexaLearn Claude Master AI Hub (`claude-ai-hub`)
 * 3. Coursera AI Agent Delivery (`ai-agent-delivery`)
 *
 * Hỗ trợ đường dẫn:
 * - Docker: /home/node/.n8n/database.sqlite
 * - Windows local: %USERPROFILE%/.n8n/database.sqlite
 * - Hoặc truyền đường dẫn tùy chỉnh qua CLI arg: node import_workflow.js [path/to/database.sqlite]
 */

const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

function resolveDbPath() {
  if (process.argv[2] && fs.existsSync(process.argv[2])) {
    return process.argv[2];
  }
  const dockerPath = '/home/node/.n8n/database.sqlite';
  if (fs.existsSync(dockerPath)) return dockerPath;

  const home = process.env.USERPROFILE || process.env.HOME || '';
  const localPath = path.join(home, '.n8n', 'database.sqlite');
  if (fs.existsSync(localPath)) return localPath;

  const cwdPath = path.join(process.cwd(), 'database.sqlite');
  if (fs.existsSync(cwdPath)) return cwdPath;

  // Mặc định trả về docker path hoặc local path
  return fs.existsSync(localPath) ? localPath : dockerPath;
}

const dbPath = resolveDbPath();
console.log(`[n8n-importer] Connecting to n8n database: ${dbPath}`);

let db;
try {
  db = new DatabaseSync(dbPath);
} catch (e) {
  console.error(`[n8n-importer] Không thể mở SQLite database tại ${dbPath}:`, e.message);
  process.exit(1);
}

const WORKFLOW_SPECS = [
  {
    fileName: 'n8n_ai_crawler_workflow.json',
    defaultId: 'crawlerin0000001',
    defaultVersionId: '4a93d905-801f-47fc-ae16-84efff141421',
    webhookPath: 'ai-crawler-trigger',
    webhookNodeName: 'Node 1b: Webhook Trigger',
    method: 'POST'
  },
  {
    fileName: 'n8n_claude_master_hub.json',
    defaultId: 'claudehub0000001',
    defaultVersionId: 'e75f80b2-4d0f-4f62-b7d6-3e498cbe6f76',
    webhookPath: 'claude-ai-hub',
    webhookNodeName: 'Webhook: Claude AI Hub',
    method: 'POST'
  },
  {
    fileName: 'n8n_delivery_workflow.json',
    defaultId: 'kqyzvAfgETuUHpxK',
    defaultVersionId: '4a93d905-801f-47fc-ae16-84efff141423',
    webhookPath: 'ai-agent-delivery',
    webhookNodeName: 'AI Agent Webhook',
    method: 'POST'
  }
];

try {
  db.exec('PRAGMA foreign_keys = OFF;');

  for (const spec of WORKFLOW_SPECS) {
    let filePath = path.join(__dirname, spec.fileName);
    if (!fs.existsSync(filePath)) {
      // Thử tìm trong /home/node/.n8n/
      const altPath = path.join('/home/node/.n8n', spec.fileName);
      if (fs.existsSync(altPath)) filePath = altPath;
    }

    if (!fs.existsSync(filePath)) {
      console.warn(`[!] Không tìm thấy file: ${spec.fileName}, bỏ qua.`);
      continue;
    }

    const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const wfId = data.id || spec.defaultId;
    const versionId = data.versionId || spec.defaultVersionId;
    const wfName = data.name || spec.fileName;
    const nodesJson = JSON.stringify(data.nodes || []);
    const connJson = JSON.stringify(data.connections || {});
    const settingsJson = JSON.stringify(data.settings || {});

    // 1. Upsert workflow_entity
    const existing = db.prepare('SELECT id FROM workflow_entity WHERE id = ?').get(wfId);
    if (existing) {
      db.prepare(`
        UPDATE workflow_entity 
        SET name = ?,
            active = 1,
            nodes = ?,
            connections = ?,
            settings = ?,
            versionId = ?,
            activeVersionId = ?,
            triggerCount = 1,
            updatedAt = STRFTIME('%Y-%m-%d %H:%M:%f', 'NOW')
        WHERE id = ?
      `).run(wfName, nodesJson, connJson, settingsJson, versionId, versionId, wfId);
    } else {
      db.prepare(`
        INSERT INTO workflow_entity (id, name, active, nodes, connections, settings, versionId, activeVersionId, triggerCount, createdAt, updatedAt)
        VALUES (?, ?, 1, ?, ?, ?, ?, ?, 1, STRFTIME('%Y-%m-%d %H:%M:%f', 'NOW'), STRFTIME('%Y-%m-%d %H:%M:%f', 'NOW'))
      `).run(wfId, wfName, nodesJson, connJson, settingsJson, versionId, versionId);
    }

    // 2. Cập nhật workflow_history
    db.prepare('DELETE FROM workflow_history WHERE workflowId = ?').run(wfId);
    db.prepare(`
      INSERT INTO workflow_history (versionId, workflowId, authors, nodes, connections, name, autosaved, nodeGroups)
      VALUES (?, ?, 'Admin', ?, ?, ?, 0, '[]')
    `).run(versionId, wfId, nodesJson, connJson, wfName);

    // 3. Cập nhật workflow_published_version
    db.prepare('DELETE FROM workflow_published_version WHERE workflowId = ?').run(wfId);
    db.prepare(`
      INSERT INTO workflow_published_version (workflowId, publishedVersionId)
      VALUES (?, ?)
    `).run(wfId, versionId);

    // 4. Tìm webhook node trong nodes
    let webhookNode = (data.nodes || []).find(n => n.type && n.type.toLowerCase().includes('webhook') && n.parameters && n.parameters.path);
    const webhookPath = webhookNode?.parameters?.path || spec.webhookPath;
    const webhookNodeName = webhookNode?.name || spec.webhookNodeName;
    const method = webhookNode?.parameters?.httpMethod || spec.method;
    const webhookId = webhookNode?.webhookId || webhookPath;

    // 5. Cập nhật webhook_entity
    db.prepare('DELETE FROM webhook_entity WHERE workflowId = ?').run(wfId);
    db.prepare(`
      INSERT INTO webhook_entity (workflowId, webhookPath, method, node, webhookId, pathLength)
      VALUES (?, ?, ?, ?, ?, 1)
    `).run(wfId, webhookPath, method, webhookNodeName, webhookId);

    console.log(`[+] Đã kích hoạt workflow '${wfName}' -> Webhook: /webhook/${webhookPath} [${method}]`);
  }

  db.exec('PRAGMA foreign_keys = ON;');
  console.log('[SUCCESS] Đã nạp và kích hoạt thành công toàn bộ 3 workflow n8n!');
} catch (err) {
  console.error('[!] Lỗi khi nạp workflows vào n8n:', err);
  process.exit(1);
}
