const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync('/home/node/.n8n/database.sqlite');
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
console.log('Tables:', tables.map(t => t.name));

const webhookTable = tables.find(t => t.name.includes('webhook'));
if (webhookTable) {
  const info = db.prepare(`PRAGMA table_info(${webhookTable.name})`).all();
  console.log('Webhook table columns:', info);
  const rows = db.prepare(`SELECT * FROM ${webhookTable.name}`).all();
  console.log('Webhook table rows:', rows);
}
