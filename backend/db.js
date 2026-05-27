const Database = require('better-sqlite3');
const path = require('path');

const dbPath = process.env.DB_PATH || path.join(__dirname, 'data.sqlite');
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');

// 기존 데이터가 있는 경우의 마이그레이션은 CREATE 직후 ALTER로 처리
db.exec(`
  CREATE TABLE IF NOT EXISTS leads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    score INTEGER NOT NULL,
    grade TEXT NOT NULL,
    grade_label TEXT,
    debt_range TEXT,
    secured_debt TEXT,
    creditor_count TEXT,
    income_range TEXT,
    income_type TEXT,
    dependents TEXT,
    assets TEXT,
    delinquency TEXT,
    legal_action TEXT,
    past_filing TEXT,
    credit_status TEXT,
    desired_process TEXT,
    channel TEXT,
    consult_requested INTEGER DEFAULT 0,
    consult_name TEXT,
    consult_phone TEXT,
    consult_note TEXT,
    raw_answers TEXT,
    user_agent TEXT,
    ip TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_leads_created ON leads(created_at);
  CREATE INDEX IF NOT EXISTS idx_leads_grade ON leads(grade);

  CREATE TABLE IF NOT EXISTS ad_spend (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    channel TEXT NOT NULL,
    period  TEXT NOT NULL,
    amount  INTEGER NOT NULL DEFAULT 0,
    note    TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    UNIQUE(channel, period)
  );
`);

// 후발 마이그레이션: 컬럼 추가 (멱등)
function addColIfMissing(table, col, type) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some(c => c.name === col)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`);
  }
}
addColIfMissing('leads', 'source', "TEXT DEFAULT 'diagnosis'");
addColIfMissing('leads', 'region', 'TEXT');
addColIfMissing('leads', 'preferred_time', 'TEXT');
addColIfMissing('leads', 'user_id', 'INTEGER');
addColIfMissing('leads', 'status', "TEXT DEFAULT 'new'");
addColIfMissing('leads', 'admin_note', 'TEXT');
// score/grade를 NOT NULL로 유지하되 랜딩에서는 sentinel 사용 (score=0, grade='-')

// ── 회원 ───────────────────────────────────────────
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE,
    password_hash TEXT,
    name TEXT NOT NULL,
    phone TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone ON users(phone) WHERE phone IS NOT NULL;
`);

// 기존 users 테이블이 email/password_hash NOT NULL이면 nullable로 마이그레이션
(() => {
  const cols = db.prepare("PRAGMA table_info(users)").all();
  const emailCol = cols.find(c => c.name === 'email');
  const pwCol = cols.find(c => c.name === 'password_hash');
  const needsMigrate = (emailCol && emailCol.notnull === 1) || (pwCol && pwCol.notnull === 1);
  // 이전 실행에서 부분 실패로 남은 users_new는 항상 정리
  db.exec('DROP TABLE IF EXISTS users_new');
  if (!needsMigrate) return;

  const prevFk = db.pragma('foreign_keys', { simple: true });
  db.pragma('foreign_keys = OFF');
  try {
    const migrate = db.transaction(() => {
      db.exec(`
        CREATE TABLE users_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          email TEXT UNIQUE,
          password_hash TEXT,
          name TEXT NOT NULL,
          phone TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
        );
        INSERT INTO users_new (id, email, password_hash, name, phone, created_at)
          SELECT id, email, password_hash, name, phone, created_at FROM users;
        DROP TABLE users;
        ALTER TABLE users_new RENAME TO users;
        CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone ON users(phone) WHERE phone IS NOT NULL;
      `);
    });
    migrate();
  } finally {
    db.pragma(`foreign_keys = ${prevFk ? 'ON' : 'OFF'}`);
  }
})();

db.exec(`

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    order_id TEXT UNIQUE NOT NULL,
    product_id TEXT NOT NULL,
    product_name TEXT NOT NULL,
    amount INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    payment_key TEXT,
    method TEXT,
    receipt_url TEXT,
    raw_response TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    paid_at TEXT,
    FOREIGN KEY(user_id) REFERENCES users(id)
  );
  CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
  CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

  CREATE TABLE IF NOT EXISTS feedback (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    content TEXT NOT NULL,
    attachment_name TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    ip TEXT
  );
`);

module.exports = db;
