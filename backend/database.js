const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, 'time_bank.db');
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      avatar TEXT,
      balance INTEGER DEFAULT 10,
      is_verified INTEGER DEFAULT 0,
      building_number TEXT,
      unit_number TEXT,
      room_number TEXT,
      verified_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS user_skills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      skill TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id),
      UNIQUE(user_id, skill)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS donations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      amount INTEGER NOT NULL,
      message TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS demands (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      publisher_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      category TEXT,
      reward INTEGER NOT NULL,
      status TEXT DEFAULT 'open',
      completed_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (publisher_id) REFERENCES users(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      demand_id INTEGER NOT NULL,
      helper_id INTEGER NOT NULL,
      status TEXT DEFAULT 'accepted',
      cancelled_at DATETIME,
      completed_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (demand_id) REFERENCES demands(id),
      FOREIGN KEY (helper_id) REFERENCES users(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_user_id INTEGER,
      to_user_id INTEGER,
      amount INTEGER NOT NULL,
      order_id INTEGER,
      type TEXT NOT NULL,
      description TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (order_id) REFERENCES orders(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      image TEXT,
      cost INTEGER NOT NULL,
      stock INTEGER NOT NULL DEFAULT 0,
      category TEXT,
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS item_redemptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      cost INTEGER NOT NULL,
      status TEXT DEFAULT 'pending',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (item_id) REFERENCES items(id),
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS ratings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      from_user_id INTEGER NOT NULL,
      to_user_id INTEGER NOT NULL,
      score INTEGER NOT NULL,
      comment TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (order_id) REFERENCES orders(id),
      FOREIGN KEY (from_user_id) REFERENCES users(id),
      FOREIGN KEY (to_user_id) REFERENCES users(id),
      UNIQUE(order_id, from_user_id)
    )
  `);

  const usersStmt = db.prepare(`SELECT COUNT(*) as count FROM users`);
  usersStmt.get((err, row) => {
    if (err) {
      console.error('检查用户数据失败:', err.message);
      return;
    }
    
    if (row.count === 0) {
      const insertUser = db.prepare(`INSERT INTO users (name, avatar, balance, is_verified, building_number, unit_number, room_number, verified_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
      
      const users = [
        ['李明', 'https://api.dicebear.com/7.x/avataaars/svg?seed=liming', 50, 1, '3号楼', '2单元', '1502', '2025-01-15 10:30:00'],
        ['王芳', 'https://api.dicebear.com/7.x/avataaars/svg?seed=wangfang', 30, 1, '5号楼', '1单元', '803', '2025-02-20 14:00:00'],
        ['张伟', 'https://api.dicebear.com/7.x/avataaars/svg?seed=zhangwei', 80, 0, null, null, null, null],
        ['刘洋', 'https://api.dicebear.com/7.x/avataaars/svg?seed=liuyang', 25, 1, '2号楼', '3单元', '2105', '2025-03-10 09:15:00']
      ];

      users.forEach(user => {
        insertUser.run(user[0], user[1], user[2], user[3], user[4], user[5], user[6], user[7]);
      });
      
      insertUser.finalize();
      console.log('✓ 示例用户数据已插入');
    }
  });
  usersStmt.finalize();

  const skillsStmt = db.prepare(`SELECT COUNT(*) as count FROM user_skills`);
  skillsStmt.get((err, row) => {
    if (err) {
      console.error('检查技能数据失败:', err.message);
      return;
    }
    
    if (row.count === 0) {
      const insertSkill = db.prepare(`INSERT INTO user_skills (user_id, skill) VALUES (?, ?)`);
      
      const skills = [
        [1, '宠物照顾'],
        [1, '烹饪'],
        [1, '手工'],
        [2, '教育辅导'],
        [2, '数学'],
        [2, '英语'],
        [3, '跑腿代办'],
        [3, '搬运'],
        [3, '家电维修'],
        [4, '植物养护'],
        [4, '园艺'],
        [4, '摄影']
      ];

      skills.forEach(skill => {
        insertSkill.run(skill[0], skill[1]);
      });
      
      insertSkill.finalize();
      console.log('✓ 示例技能数据已插入');
    }
  });
  skillsStmt.finalize();

  const donationsStmt = db.prepare(`SELECT COUNT(*) as count FROM donations`);
  donationsStmt.get((err, row) => {
    if (err) {
      console.error('检查捐赠数据失败:', err.message);
      return;
    }
    
    if (row.count === 0) {
      const insertDonation = db.prepare(`INSERT INTO donations (user_id, amount, message) VALUES (?, ?, ?)`);
      
      const donations = [
        [1, 5, '支持公益活动，帮助有需要的邻居'],
        [2, 3, '献出一点爱心，传递温暖'],
        [4, 10, '感谢社区，回馈邻居']
      ];

      donations.forEach(donation => {
        insertDonation.run(donation[0], donation[1], donation[2]);
      });
      
      insertDonation.finalize();
      console.log('✓ 示例捐赠数据已插入');
    }
  });
  donationsStmt.finalize();

  const demandsStmt = db.prepare(`SELECT COUNT(*) as count FROM demands`);
  demandsStmt.get((err, row) => {
    if (err) {
      console.error('检查需求数据失败:', err.message);
      return;
    }
    
    if (row.count === 0) {
      const insertDemand = db.prepare(`INSERT INTO demands (publisher_id, title, description, category, reward) VALUES (?, ?, ?, ?, ?)`);
      
      const demands = [
        [1, '帮忙遛狗', '每天下午5点帮忙遛狗30分钟，小狗很温顺', '宠物', 5],
        [2, '辅导小学数学作业', '每周一、三、五晚上辅导孩子数学作业', '教育', 10],
        [3, '帮忙取快递', '快递在小区门口菜鸟驿站，帮忙送到5号楼', '跑腿', 3],
        [4, '植物浇水', '出差一周，帮忙给阳台上的绿植浇水', '生活', 4],
        [1, '帮忙搬运重物', '新买的书架需要搬到3楼', '跑腿', 6],
        [2, '英语辅导', '孩子英语基础差，需要每周辅导2次', '教育', 8]
      ];

      demands.forEach(demand => {
        insertDemand.run(demand[0], demand[1], demand[2], demand[3], demand[4]);
      });
      
      insertDemand.finalize();
      console.log('✓ 示例需求数据已插入');
    }
  });
  demandsStmt.finalize();

  const itemsStmt = db.prepare(`SELECT COUNT(*) as count FROM items`);
  itemsStmt.get((err, row) => {
    if (err) {
      console.error('检查物品数据失败:', err.message);
      return;
    }
    
    if (row.count === 0) {
      const insertItem = db.prepare(`INSERT INTO items (name, description, cost, stock, category) VALUES (?, ?, ?, ?, ?)`);
      
      const items = [
        ['自制手工饼干', '邻居阿姨亲手做的黄油饼干，香甜可口', 8, 20, '美食'],
        ['小区停车位券', '小区地下停车场1天使用权', 15, 50, '服务'],
        ['儿童绘本套装', '10本经典儿童绘本，适合3-6岁', 25, 10, '物品'],
        ['绿植盆栽', '多肉植物小盆栽，好养易活', 12, 30, '物品'],
        ['家政服务1小时', '专业家政清洁服务1小时', 20, 100, '服务'],
        ['健身器材借用', '瑜伽垫/哑铃等健身器材借用1天', 6, 15, '服务']
      ];

      items.forEach(item => {
        insertItem.run(item[0], item[1], item[2], item[3], item[4]);
      });
      
      insertItem.finalize();
      console.log('✓ 示例物品数据已插入');
    }
  });
  itemsStmt.finalize();
});

module.exports = db;
