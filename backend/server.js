const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const db = require('./database');

const app = express();
const PORT = 3002;

app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

const CURRENT_USER_ID = 1;

const runQuery = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
};

const runUpdate = (sql, params = []) => {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function(err) {
      if (err) reject(err);
      else resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
};

const runTransaction = (operations) => {
  return new Promise((resolve, reject) => {
    db.serialize(() => {
      db.run('BEGIN TRANSACTION', async (err) => {
        if (err) return reject(err);
        
        try {
          const result = await operations();
          db.run('COMMIT', (commitErr) => {
            if (commitErr) {
              db.run('ROLLBACK');
              return reject(commitErr);
            }
            resolve(result);
          });
        } catch (operationErr) {
          db.run('ROLLBACK', () => {
            reject(operationErr);
          });
        }
      });
    });
  });
};

app.get('/api/users', async (req, res) => {
  try {
    const users = await runQuery('SELECT id, name, avatar, balance FROM users');
    res.json({ success: true, data: users });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/users/:id', async (req, res) => {
  try {
    const users = await runQuery('SELECT id, name, avatar, balance FROM users WHERE id = ?', [req.params.id]);
    if (users.length === 0) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }
    res.json({ success: true, data: users[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/users/current', async (req, res) => {
  try {
    const users = await runQuery('SELECT id, name, avatar, balance FROM users WHERE id = ?', [CURRENT_USER_ID]);
    if (users.length === 0) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }
    res.json({ success: true, data: users[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/demands', async (req, res) => {
  try {
    const demands = await runQuery(`
      SELECT d.*, u.name as publisher_name, u.avatar as publisher_avatar
      FROM demands d
      JOIN users u ON d.publisher_id = u.id
      ORDER BY d.created_at DESC
    `);
    res.json({ success: true, data: demands });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/demands/open', async (req, res) => {
  try {
    const demands = await runQuery(`
      SELECT d.*, u.name as publisher_name, u.avatar as publisher_avatar
      FROM demands d
      JOIN users u ON d.publisher_id = u.id
      WHERE d.status = 'open'
      ORDER BY d.created_at DESC
    `);
    res.json({ success: true, data: demands });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/demands', async (req, res) => {
  const { title, description, category, reward } = req.body;
  
  if (!title || !reward) {
    return res.status(400).json({ success: false, message: '标题和悬赏时间币不能为空' });
  }

  if (reward <= 0) {
    return res.status(400).json({ success: false, message: '悬赏时间币必须大于0' });
  }

  try {
    const publisherCheck = await runQuery(
      'SELECT balance FROM users WHERE id = ?',
      [CURRENT_USER_ID]
    );

    if (publisherCheck.length === 0) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }

    if (publisherCheck[0].balance < reward) {
      return res.status(400).json({ success: false, message: '时间币余额不足' });
    }

    const result = await runTransaction(async () => {
      await runUpdate(
        'UPDATE users SET balance = balance - ? WHERE id = ?',
        [reward, CURRENT_USER_ID]
      );

      const insertResult = await runUpdate(
        'INSERT INTO demands (publisher_id, title, description, category, reward) VALUES (?, ?, ?, ?, ?)',
        [CURRENT_USER_ID, title, description, category, reward]
      );

      await runUpdate(
        'INSERT INTO transactions (from_user_id, to_user_id, amount, type, description) VALUES (?, NULL, ?, ?, ?)',
        [CURRENT_USER_ID, reward, 'frozen', `发布需求"${title}"冻结`]
      );

      return insertResult;
    });

    res.status(201).json({ 
      success: true, 
      message: '需求发布成功', 
      data: { id: result.lastID } 
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/demands/:id/accept', async (req, res) => {
  const demandId = req.params.id;
  const helperId = CURRENT_USER_ID;

  try {
    const demandCheck = await runQuery(
      'SELECT * FROM demands WHERE id = ?',
      [demandId]
    );

    if (demandCheck.length === 0) {
      return res.status(404).json({ success: false, message: '需求不存在' });
    }

    const demand = demandCheck[0];

    if (demand.publisher_id === helperId) {
      return res.status(400).json({ success: false, message: '不能接自己发布的需求' });
    }

    const result = await runTransaction(async () => {
      const updateResult = await runUpdate(
        'UPDATE demands SET status = ? WHERE id = ? AND status = ?',
        ['accepted', demandId, 'open']
      );

      if (updateResult.changes === 0) {
        throw new Error('该需求已被其他人接单或已取消');
      }

      const orderResult = await runUpdate(
        'INSERT INTO orders (demand_id, helper_id, status) VALUES (?, ?, ?)',
        [demandId, helperId, 'accepted']
      );

      return orderResult;
    });

    res.json({ 
      success: true, 
      message: '接单成功',
      data: { orderId: result.lastID }
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

app.post('/api/orders/:id/cancel', async (req, res) => {
  const orderId = req.params.id;
  const userId = CURRENT_USER_ID;

  try {
    const orderCheck = await runQuery(`
      SELECT o.*, d.publisher_id, d.reward, d.title, d.id as demand_id
      FROM orders o
      JOIN demands d ON o.demand_id = d.id
      WHERE o.id = ?
    `, [orderId]);

    if (orderCheck.length === 0) {
      return res.status(404).json({ success: false, message: '订单不存在' });
    }

    const order = orderCheck[0];

    if (order.status !== 'accepted') {
      return res.status(400).json({ success: false, message: '该订单已完成或已取消' });
    }

    if (order.helper_id !== userId && order.publisher_id !== userId) {
      return res.status(403).json({ success: false, message: '无权取消此订单' });
    }

    await runTransaction(async () => {
      await runUpdate(
        'UPDATE orders SET status = ?, cancelled_at = datetime() WHERE id = ?',
        ['cancelled', orderId]
      );

      await runUpdate(
        'UPDATE demands SET status = ? WHERE id = ?',
        ['open', order.demand_id]
      );

      await runUpdate(
        'UPDATE users SET balance = balance + ? WHERE id = ?',
        [order.reward, order.publisher_id]
      );

      await runUpdate(
        'INSERT INTO transactions (from_user_id, to_user_id, amount, type, description, order_id) VALUES (?, ?, ?, ?, ?, ?)',
        [null, order.publisher_id, order.reward, 'refund', `取消订单"${order.title}"退还`, orderId]
      );
    });

    res.json({ success: true, message: '订单已取消，时间币已退还' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/orders/:id/complete', async (req, res) => {
  const orderId = req.params.id;

  try {
    const orderCheck = await runQuery(`
      SELECT o.*, d.publisher_id, d.reward, d.title, d.id as demand_id
      FROM orders o
      JOIN demands d ON o.demand_id = d.id
      WHERE o.id = ?
    `, [orderId]);

    if (orderCheck.length === 0) {
      return res.status(404).json({ success: false, message: '订单不存在' });
    }

    const order = orderCheck[0];

    if (order.status !== 'accepted') {
      return res.status(400).json({ success: false, message: '该订单已完成或取消' });
    }

    if (order.publisher_id !== CURRENT_USER_ID) {
      return res.status(403).json({ success: false, message: '只有发布者可以确认完成' });
    }

    await runTransaction(async () => {
      await runUpdate(
        'UPDATE orders SET status = ?, completed_at = datetime() WHERE id = ?',
        ['completed', orderId]
      );

      await runUpdate(
        'UPDATE demands SET status = ?, completed_at = datetime() WHERE id = ?',
        ['completed', order.demand_id]
      );

      await runUpdate(
        'UPDATE users SET balance = balance + ? WHERE id = ?',
        [order.reward, order.helper_id]
      );

      await runUpdate(
        'INSERT INTO transactions (from_user_id, to_user_id, amount, order_id, type, description) VALUES (?, ?, ?, ?, ?, ?)',
        [order.publisher_id, order.helper_id, order.reward, orderId, 'transfer', `完成"${order.title}"转账`]
      );
    });

    res.json({ success: true, message: '订单完成，时间币已转账' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/items', async (req, res) => {
  try {
    const items = await runQuery(`
      SELECT * FROM items 
      WHERE is_active = 1 AND stock > 0 
      ORDER BY created_at DESC
    `);
    res.json({ success: true, data: items });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/items/:id/redeem', async (req, res) => {
  const itemId = req.params.id;
  const userId = CURRENT_USER_ID;
  const { quantity = 1 } = req.body;

  if (quantity < 1) {
    return res.status(400).json({ success: false, message: '兑换数量必须大于0' });
  }

  try {
    const itemCheck = await runQuery('SELECT * FROM items WHERE id = ? AND is_active = 1', [itemId]);
    
    if (itemCheck.length === 0) {
      return res.status(404).json({ success: false, message: '物品不存在或已下架' });
    }

    const item = itemCheck[0];
    const totalCost = item.cost * quantity;

    if (item.stock < quantity) {
      return res.status(400).json({ success: false, message: `库存不足，仅剩${item.stock}件` });
    }

    const userCheck = await runQuery('SELECT balance FROM users WHERE id = ?', [userId]);
    
    if (userCheck.length === 0) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }

    if (userCheck[0].balance < totalCost) {
      return res.status(400).json({ success: false, message: '时间币余额不足' });
    }

    const result = await runTransaction(async () => {
      const stockUpdate = await runUpdate(
        'UPDATE items SET stock = stock - ? WHERE id = ? AND stock >= ?',
        [quantity, itemId, quantity]
      );

      if (stockUpdate.changes === 0) {
        throw new Error('库存不足，兑换失败');
      }

      await runUpdate(
        'UPDATE users SET balance = balance - ? WHERE id = ?',
        [totalCost, userId]
      );

      const redemptionResult = await runUpdate(
        'INSERT INTO item_redemptions (item_id, user_id, quantity, cost) VALUES (?, ?, ?, ?)',
        [itemId, userId, quantity, totalCost]
      );

      await runUpdate(
        'INSERT INTO transactions (from_user_id, to_user_id, amount, type, description) VALUES (?, NULL, ?, ?, ?)',
        [userId, totalCost, 'redemption', `兑换"${item.name}" x${quantity}`]
      );

      return redemptionResult;
    });

    res.status(201).json({ 
      success: true, 
      message: '兑换成功',
      data: { redemptionId: result.lastID }
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

app.get('/api/users/:id/redemptions', async (req, res) => {
  try {
    const redemptions = await runQuery(`
      SELECT ir.*, i.name as item_name, i.description as item_description
      FROM item_redemptions ir
      JOIN items i ON ir.item_id = i.id
      WHERE ir.user_id = ?
      ORDER BY ir.created_at DESC
    `, [req.params.id]);
    res.json({ success: true, data: redemptions });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/orders/:id/ratings', async (req, res) => {
  try {
    const ratings = await runQuery(`
      SELECT r.*, u.name as from_user_name, u.avatar as from_user_avatar
      FROM ratings r
      JOIN users u ON r.from_user_id = u.id
      WHERE r.order_id = ?
    `, [req.params.id]);
    res.json({ success: true, data: ratings });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/orders/:id/rate', async (req, res) => {
  const orderId = req.params.id;
  const fromUserId = CURRENT_USER_ID;
  const { score, comment } = req.body;

  if (!score || score < 1 || score > 5) {
    return res.status(400).json({ success: false, message: '评分必须是1-5分' });
  }

  try {
    const orderCheck = await runQuery(`
      SELECT o.*, d.publisher_id
      FROM orders o
      JOIN demands d ON o.demand_id = d.id
      WHERE o.id = ? AND o.status = 'completed'
    `, [orderId]);

    if (orderCheck.length === 0) {
      return res.status(400).json({ success: false, message: '订单不存在或未完成，无法评价' });
    }

    const order = orderCheck[0];

    if (fromUserId !== order.helper_id && fromUserId !== order.publisher_id) {
      return res.status(403).json({ success: false, message: '无权评价此订单' });
    }

    const toUserId = fromUserId === order.helper_id ? order.publisher_id : order.helper_id;

    const existingRating = await runQuery(
      'SELECT * FROM ratings WHERE order_id = ? AND from_user_id = ?',
      [orderId, fromUserId]
    );

    if (existingRating.length > 0) {
      return res.status(400).json({ success: false, message: '您已经评价过此订单' });
    }

    const result = await runUpdate(
      'INSERT INTO ratings (order_id, from_user_id, to_user_id, score, comment) VALUES (?, ?, ?, ?, ?)',
      [orderId, fromUserId, toUserId, score, comment || '']
    );

    res.status(201).json({ 
      success: true, 
      message: '评价成功',
      data: { ratingId: result.lastID }
    });
  } catch (err) {
    if (err.message.includes('UNIQUE constraint failed')) {
      return res.status(400).json({ success: false, message: '您已经评价过此订单' });
    }
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/users/:id/ratings', async (req, res) => {
  try {
    const ratings = await runQuery(`
      SELECT r.*, 
             u.name as from_user_name, 
             u.avatar as from_user_avatar,
             d.title as demand_title
      FROM ratings r
      JOIN users u ON r.from_user_id = u.id
      JOIN orders o ON r.order_id = o.id
      JOIN demands d ON o.demand_id = d.id
      WHERE r.to_user_id = ?
      ORDER BY r.created_at DESC
    `, [req.params.id]);

    const avgRating = await runQuery(`
      SELECT AVG(score) as avg_score, COUNT(*) as count
      FROM ratings WHERE to_user_id = ?
    `, [req.params.id]);

    res.json({ 
      success: true, 
      data: {
        ratings,
        stats: avgRating[0] || { avg_score: 0, count: 0 }
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/users/:id/demands', async (req, res) => {
  try {
    const demands = await runQuery(`
      SELECT d.*, u.name as publisher_name, u.avatar as publisher_avatar
      FROM demands d
      JOIN users u ON d.publisher_id = u.id
      WHERE d.publisher_id = ?
      ORDER BY d.created_at DESC
    `, [req.params.id]);
    res.json({ success: true, data: demands });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/users/:id/orders', async (req, res) => {
  try {
    const orders = await runQuery(`
      SELECT o.*, d.title as demand_title, d.reward, d.category,
             pu.name as publisher_name, pu.avatar as publisher_avatar,
             hu.name as helper_name, hu.avatar as helper_avatar,
             (SELECT COUNT(*) FROM ratings r WHERE r.order_id = o.id AND r.from_user_id = ?) as my_rated,
             (SELECT COUNT(*) FROM ratings r WHERE r.order_id = o.id) as total_ratings
      FROM orders o
      JOIN demands d ON o.demand_id = d.id
      JOIN users pu ON d.publisher_id = pu.id
      JOIN users hu ON o.helper_id = hu.id
      WHERE o.helper_id = ? OR d.publisher_id = ?
      ORDER BY o.created_at DESC
    `, [req.params.id, req.params.id, req.params.id]);
    res.json({ success: true, data: orders });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/users/:id/transactions', async (req, res) => {
  try {
    const transactions = await runQuery(`
      SELECT t.*,
             fu.name as from_user_name,
             tu.name as to_user_name
      FROM transactions t
      LEFT JOIN users fu ON t.from_user_id = fu.id
      LEFT JOIN users tu ON t.to_user_id = tu.id
      WHERE t.from_user_id = ? OR t.to_user_id = ?
      ORDER BY t.created_at DESC
    `, [req.params.id, req.params.id]);
    res.json({ success: true, data: transactions });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/stats', async (req, res) => {
  try {
    const userCount = await runQuery('SELECT COUNT(*) as count FROM users');
    const demandCount = await runQuery('SELECT COUNT(*) as count FROM demands');
    const completedCount = await runQuery("SELECT COUNT(*) as count FROM demands WHERE status = 'completed'");
    const totalTransferred = await runQuery("SELECT COALESCE(SUM(amount), 0) as total FROM transactions WHERE type = 'transfer'");
    const itemCount = await runQuery('SELECT COUNT(*) as count FROM items WHERE is_active = 1 AND stock > 0');
    const verifiedUserCount = await runQuery('SELECT COUNT(*) as count FROM users WHERE is_verified = 1');
    const charityPool = await runQuery('SELECT COALESCE(SUM(amount), 0) as total FROM donations');

    res.json({
      success: true,
      data: {
        userCount: userCount[0].count,
        demandCount: demandCount[0].count,
        completedCount: completedCount[0].count,
        totalTransferred: totalTransferred[0].total,
        itemCount: itemCount[0].count,
        verifiedUserCount: verifiedUserCount[0].count,
        charityPool: charityPool[0].total
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/users/:id/skills', async (req, res) => {
  try {
    const skills = await runQuery(`
      SELECT * FROM user_skills 
      WHERE user_id = ? 
      ORDER BY created_at DESC
    `, [req.params.id]);
    res.json({ success: true, data: skills });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/users/:id/skills', async (req, res) => {
  const { skill } = req.body;
  const userId = parseInt(req.params.id);
  
  if (!skill || skill.trim() === '') {
    return res.status(400).json({ success: false, message: '技能名称不能为空' });
  }

  if (userId !== CURRENT_USER_ID) {
    return res.status(403).json({ success: false, message: '无权修改其他用户技能' });
  }

  try {
    const result = await runUpdate(
      'INSERT INTO user_skills (user_id, skill) VALUES (?, ?)',
      [userId, skill.trim()]
    );
    res.status(201).json({ 
      success: true, 
      message: '技能添加成功',
      data: { id: result.lastID }
    });
  } catch (err) {
    if (err.message.includes('UNIQUE constraint failed')) {
      return res.status(400).json({ success: false, message: '该技能已添加' });
    }
    res.status(500).json({ success: false, message: err.message });
  }
});

app.delete('/api/users/:id/skills/:skillId', async (req, res) => {
  const userId = parseInt(req.params.id);
  const skillId = parseInt(req.params.skillId);

  if (userId !== CURRENT_USER_ID) {
    return res.status(403).json({ success: false, message: '无权删除其他用户技能' });
  }

  try {
    const result = await runUpdate(
      'DELETE FROM user_skills WHERE id = ? AND user_id = ?',
      [skillId, userId]
    );
    
    if (result.changes === 0) {
      return res.status(404).json({ success: false, message: '技能不存在' });
    }
    
    res.json({ success: true, message: '技能已删除' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/recommendations', async (req, res) => {
  try {
    const userSkills = await runQuery(
      'SELECT skill FROM user_skills WHERE user_id = ?',
      [CURRENT_USER_ID]
    );

    if (userSkills.length === 0) {
      const defaultDemands = await runQuery(`
        SELECT d.*, u.name as publisher_name, u.avatar as publisher_avatar,
               u.is_verified, u.building_number, u.unit_number, u.room_number
        FROM demands d
        JOIN users u ON d.publisher_id = u.id
        WHERE d.status = 'open' AND d.publisher_id != ?
        ORDER BY d.created_at DESC
        LIMIT 10
      `, [CURRENT_USER_ID]);
      
      return res.json({ 
        success: true, 
        data: { 
          isPersonalized: false,
          demands: defaultDemands 
        }
      });
    }

    const skillList = userSkills.map(s => s.skill);
    
    const personalizedDemands = await runQuery(`
      SELECT d.*, u.name as publisher_name, u.avatar as publisher_avatar,
             u.is_verified, u.building_number, u.unit_number, u.room_number
      FROM demands d
      JOIN users u ON d.publisher_id = u.id
      WHERE d.status = 'open' AND d.publisher_id != ?
      ORDER BY 
        CASE 
          WHEN d.category IN ('${skillList.join("','")}') THEN 1
          ELSE 2
        END,
        u.is_verified DESC,
        d.created_at DESC
      LIMIT 10
    `, [CURRENT_USER_ID]);

    res.json({ 
      success: true, 
      data: { 
        isPersonalized: true,
        userSkills: skillList,
        demands: personalizedDemands 
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/charity/stats', async (req, res) => {
  try {
    const totalDonations = await runQuery('SELECT COALESCE(SUM(amount), 0) as total FROM donations');
    const donationCount = await runQuery('SELECT COUNT(*) as count FROM donations');
    const donorCount = await runQuery('SELECT COUNT(DISTINCT user_id) as count FROM donations');

    const recentDonations = await runQuery(`
      SELECT d.*, u.name as donor_name, u.avatar as donor_avatar
      FROM donations d
      JOIN users u ON d.user_id = u.id
      ORDER BY d.created_at DESC
      LIMIT 10
    `);

    res.json({
      success: true,
      data: {
        totalAmount: totalDonations[0].total,
        donationCount: donationCount[0].count,
        donorCount: donorCount[0].count,
        recentDonations
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/donations', async (req, res) => {
  const { amount, message } = req.body;

  if (!amount || amount <= 0) {
    return res.status(400).json({ success: false, message: '捐赠金额必须大于0' });
  }

  try {
    const userCheck = await runQuery(
      'SELECT balance FROM users WHERE id = ?',
      [CURRENT_USER_ID]
    );

    if (userCheck.length === 0) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }

    if (userCheck[0].balance < amount) {
      return res.status(400).json({ success: false, message: '时间币余额不足' });
    }

    const result = await runTransaction(async () => {
      await runUpdate(
        'UPDATE users SET balance = balance - ? WHERE id = ?',
        [amount, CURRENT_USER_ID]
      );

      const donationResult = await runUpdate(
        'INSERT INTO donations (user_id, amount, message) VALUES (?, ?, ?)',
        [CURRENT_USER_ID, amount, message || '']
      );

      await runUpdate(
        'INSERT INTO transactions (from_user_id, to_user_id, amount, type, description) VALUES (?, NULL, ?, ?, ?)',
        [CURRENT_USER_ID, amount, 'donation', message ? `公益捐赠: ${message}` : '公益捐赠']
      );

      return donationResult;
    });

    res.status(201).json({ 
      success: true, 
      message: '感谢您的爱心捐赠！',
      data: { id: result.lastID }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/users/:id/donations', async (req, res) => {
  try {
    const donations = await runQuery(`
      SELECT * FROM donations 
      WHERE user_id = ? 
      ORDER BY created_at DESC
    `, [req.params.id]);
    res.json({ success: true, data: donations });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/users/:id/verification', async (req, res) => {
  try {
    const users = await runQuery(`
      SELECT id, name, is_verified, building_number, unit_number, room_number, verified_at 
      FROM users WHERE id = ?
    `, [req.params.id]);
    
    if (users.length === 0) {
      return res.status(404).json({ success: false, message: '用户不存在' });
    }

    res.json({ success: true, data: users[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.post('/api/users/:id/verification', async (req, res) => {
  const { building_number, unit_number, room_number } = req.body;
  const userId = parseInt(req.params.id);

  if (userId !== CURRENT_USER_ID) {
    return res.status(403).json({ success: false, message: '无权修改其他用户认证信息' });
  }

  if (!building_number || !unit_number || !room_number) {
    return res.status(400).json({ success: false, message: '请填写完整的门牌号信息' });
  }

  try {
    await runUpdate(`
      UPDATE users 
      SET is_verified = 1, 
          building_number = ?, 
          unit_number = ?, 
          room_number = ?,
          verified_at = datetime()
      WHERE id = ?
    `, [building_number, unit_number, room_number, userId]);

    res.json({ 
      success: true, 
      message: '街坊认证成功！',
      data: {
        is_verified: 1,
        building_number,
        unit_number,
        room_number
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/api/verified-users', async (req, res) => {
  try {
    const users = await runQuery(`
      SELECT id, name, avatar, balance, 
             is_verified, building_number, unit_number, room_number, verified_at
      FROM users 
      WHERE is_verified = 1
      ORDER BY verified_at DESC
    `);
    res.json({ success: true, data: users });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`✓ 邻里互助时间银行 后端服务已启动`);
    console.log(`✓ 服务地址: http://localhost:${PORT}`);
    console.log(`✓ 当前模拟用户ID: ${CURRENT_USER_ID}`);
  });
}

module.exports = app;
