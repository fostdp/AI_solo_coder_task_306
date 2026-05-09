# 邻里互助时间银行 - 全栈应用

社区居民互助平台，可以发布需求、接单服务、赚取时间币。

## 项目架构

```
time-bank/
├── backend/                 # Node.js 后端
│   ├── server.js           # Express 服务器
│   ├── database.js         # SQLite 数据库模型
│   ├── package.json        # 后端依赖
│   └── time_bank.db        # SQLite 数据库（自动生成）
└── frontend/               # Vue 3 前端
    ├── index.html          # 主页面
    ├── app.js              # Vue 应用逻辑
    └── styles.css          # 样式表
```

## 功能特性

### 后端 (Node.js + Express + SQLite)

- **用户管理**：查询用户信息和余额
- **需求管理**：发布需求、查询需求列表
- **订单系统**：接单、完成订单
- **时间币流转**：冻结、转账、查询交易记录
- **事务一致性**：使用 SQLite 事务确保积分流转的原子性

### 前端 (Vue 3 + Vue Router)

- **求助广场**：查看所有可接需求、发布新需求、接单
- **个人中心**：查看我的需求、我的订单、交易记录、时间币余额

## 数据库设计

### 核心表结构

1. **users** - 用户表
   - id, name, avatar, balance, created_at

2. **demands** - 需求表
   - id, publisher_id, title, description, category, reward, status, created_at
   - 状态：open（可接单）、accepted（进行中）、completed（已完成）

3. **orders** - 订单表
   - id, demand_id, helper_id, status, created_at

4. **transactions** - 交易记录表
   - id, from_user_id, to_user_id, amount, order_id, type, created_at
   - 类型：frozen（冻结）、transfer（转账）

## 事务一致性机制

使用 SQLite 的 `BEGIN TRANSACTION` / `COMMIT` / `ROLLBACK` 确保：

1. **发布需求**：冻结时间币 -> 创建需求 -> 记录冻结交易（原子操作）
2. **完成订单**：更新订单状态 -> 更新需求状态 -> 转账时间币 -> 记录交易（原子操作）

任何一步失败都会自动回滚，确保数据一致性。

## 快速启动

### 1. 安装后端依赖

```bash
cd backend
npm install
```

### 2. 启动后端服务

```bash
cd backend
node server.js
```

服务地址：http://localhost:3002

### 3. 启动前端

```bash
cd frontend
python3 -m http.server 8080
```

或者直接用浏览器打开：

```bash
open frontend/index.html
```

访问地址：http://localhost:8080

## API 接口

### 用户接口
- `GET /api/users` - 获取所有用户
- `GET /api/users/:id` - 获取指定用户
- `GET /api/users/current` - 获取当前用户

### 需求接口
- `GET /api/demands` - 获取所有需求
- `GET /api/demands/open` - 获取可接需求
- `POST /api/demands` - 发布需求
- `POST /api/demands/:id/accept` - 接单

### 订单接口
- `POST /api/orders/:id/complete` - 完成订单

### 个人数据接口
- `GET /api/users/:id/demands` - 我的需求
- `GET /api/users/:id/orders` - 我的订单
- `GET /api/users/:id/transactions` - 交易记录

### 统计接口
- `GET /api/stats` - 平台统计数据

## 使用流程

1. **发布需求**：在求助广场点击"发布需求"，填写标题、描述、分类和悬赏时间币
2. **接单**：在求助广场查看需求，点击"我来帮忙"接单
3. **完成服务**：完成服务后，发布者在个人中心确认完成
4. **获得时间币**：订单完成后，时间币自动转账给帮助者

## 示例数据

首次启动时会自动创建：
- 4个示例用户（李明、王芳、张伟、刘洋）
- 4个示例需求（遛狗、辅导作业、取快递、植物浇水）

当前模拟用户：李明（ID: 1，初始余额：15 时间币）

## 技术栈

- 后端：Node.js, Express, SQLite3
- 前端：Vue 3, Vue Router（CDN方式，无需构建）
- 样式：CSS3（响应式设计）
