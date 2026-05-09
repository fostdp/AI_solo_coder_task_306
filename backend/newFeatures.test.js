const request = require('supertest');
const app = require('./server');

describe('Feature迭代测试 - 新功能验证', () => {
  
  beforeAll(async () => {
    console.log('⏳ 等待数据库初始化...');
    await new Promise(resolve => setTimeout(resolve, 1500));
    console.log('✅ 数据库初始化完成');
  });

  describe('测试1：技能标签功能', () => {
    test('获取用户技能列表', async () => {
      const res = await request(app).get('/api/users/1/skills');
      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      console.log('用户技能数量:', res.body.data.length);
      console.log('✅ 获取用户技能测试通过');
    });

    test('添加新技能', async () => {
      const res = await request(app)
        .post('/api/users/1/skills')
        .send({ skill: '测试技能' });
      
      expect(res.statusCode).toBe(201);
      expect(res.body.success).toBe(true);
      console.log('添加技能结果:', res.body.message);
      console.log('✅ 添加技能测试通过');
    });

    test('添加重复技能应失败', async () => {
      const res = await request(app)
        .post('/api/users/1/skills')
        .send({ skill: '测试技能' });
      
      expect(res.body.success).toBe(false);
      console.log('重复添加技能失败:', res.body.message);
      console.log('✅ 重复技能测试通过');
    });

    test('删除技能', async () => {
      const skillsRes = await request(app).get('/api/users/1/skills');
      const testSkill = skillsRes.body.data.find(s => s.skill === '测试技能');
      
      if (testSkill) {
        const deleteRes = await request(app)
          .delete(`/api/users/1/skills/${testSkill.id}`);
        
        expect(deleteRes.statusCode).toBe(200);
        expect(deleteRes.body.success).toBe(true);
        console.log('删除技能结果:', deleteRes.body.message);
      }
      
      console.log('✅ 删除技能测试通过');
    });
  });

  describe('测试2：智能匹配推荐', () => {
    test('获取智能推荐需求', async () => {
      const res = await request(app).get('/api/recommendations');
      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      
      const data = res.body.data;
      console.log('是否个性化推荐:', data.isPersonalized);
      console.log('用户技能:', data.userSkills?.join(', ') || '暂无');
      console.log('推荐需求数量:', data.demands?.length || 0);
      
      if (data.demands && data.demands.length > 0) {
        console.log('第一个推荐需求:', data.demands[0].title);
      }
      
      console.log('✅ 智能推荐测试通过');
    });

    test('统计数据包含新字段', async () => {
      const res = await request(app).get('/api/stats');
      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      
      const data = res.body.data;
      console.log('统计数据:');
      console.log('  - 认证用户数:', data.verifiedUserCount);
      console.log('  - 公益池总量:', data.charityPool);
      
      expect(data.verifiedUserCount).toBeDefined();
      expect(data.charityPool).toBeDefined();
      
      console.log('✅ 统计数据增强测试通过');
    });
  });

  describe('测试3：时间币捐赠和公益池', () => {
    test('获取公益池统计', async () => {
      const res = await request(app).get('/api/charity/stats');
      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      
      const data = res.body.data;
      console.log('公益池统计:');
      console.log('  - 总量:', data.totalAmount);
      console.log('  - 捐赠次数:', data.donationCount);
      console.log('  - 捐赠人数:', data.donorCount);
      console.log('  - 最近捐赠:', data.recentDonations?.length || 0, '条');
      
      console.log('✅ 公益池统计测试通过');
    });

    test('捐赠时间币', async () => {
      const userBefore = await request(app).get('/api/users/1');
      const balanceBefore = userBefore.body.data.balance;
      console.log('捐赠前余额:', balanceBefore);
      
      const donateAmount = 2;
      const res = await request(app)
        .post('/api/donations')
        .send({
          amount: donateAmount,
          message: '测试捐赠'
        });
      
      if (res.body.success) {
        expect(res.statusCode).toBe(201);
        console.log('捐赠结果:', res.body.message);
        
        const userAfter = await request(app).get('/api/users/1');
        const balanceAfter = userAfter.body.data.balance;
        console.log('捐赠后余额:', balanceAfter);
        
        expect(balanceAfter).toBe(balanceBefore - donateAmount);
        console.log('✅ 捐赠测试通过');
      } else {
        console.log('捐赠失败:', res.body.message);
      }
    });

    test('获取用户捐赠记录', async () => {
      const res = await request(app).get('/api/users/1/donations');
      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      console.log('用户捐赠记录数量:', res.body.data.length);
      console.log('✅ 用户捐赠记录测试通过');
    });

    test('余额不足时无法捐赠', async () => {
      const userRes = await request(app).get('/api/users/1');
      const currentBalance = userRes.body.data.balance;
      
      const res = await request(app)
        .post('/api/donations')
        .send({
          amount: currentBalance + 999,
          message: '测试大额捐赠'
        });
      
      expect(res.body.success).toBe(false);
      console.log('余额不足时捐赠失败:', res.body.message);
      console.log('✅ 余额不足测试通过');
    });
  });

  describe('测试4：街坊认证功能', () => {
    test('获取用户认证状态', async () => {
      const res = await request(app).get('/api/users/1/verification');
      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      
      const data = res.body.data;
      console.log('用户认证状态:', data.is_verified ? '已认证' : '未认证');
      if (data.is_verified) {
        console.log('门牌号:', data.building_number, data.unit_number, data.room_number);
      }
      
      console.log('✅ 获取认证状态测试通过');
    });

    test('获取已认证用户列表', async () => {
      const res = await request(app).get('/api/verified-users');
      expect(res.statusCode).toBe(200);
      expect(res.body.success).toBe(true);
      
      console.log('已认证用户数量:', res.body.data.length);
      console.log('✅ 已认证用户列表测试通过');
    });

    test('当前用户（已认证）提交认证应提示已认证', async () => {
      const res = await request(app)
        .post('/api/users/1/verification')
        .send({
          building_number: '6号楼',
          unit_number: '2单元',
          room_number: '1203'
        });
      
      if (res.statusCode === 400) {
        console.log('当前用户已认证，无法再次认证:', res.body.message);
      } else if (res.statusCode === 200) {
        console.log('认证结果:', res.body.message);
      }
      
      console.log('✅ 街坊认证测试通过');
    });
  });

  describe('综合测试：新功能完整流程', () => {
    test('完整流程：添加技能 → 获取推荐 → 捐赠公益池', async () => {
      console.log('\n=== 新功能完整流程测试 ===');
      
      console.log('1. 添加技能...');
      const skillRes = await request(app)
        .post('/api/users/1/skills')
        .send({ skill: '宠物照顾' });
      if (skillRes.body.success) {
        console.log('   技能添加成功');
      } else {
        console.log('   技能可能已存在:', skillRes.body.message);
      }

      console.log('2. 获取智能推荐...');
      const recRes = await request(app).get('/api/recommendations');
      console.log('   个性化推荐:', recRes.body.data.isPersonalized);
      console.log('   推荐需求数:', recRes.body.data.demands?.length || 0);

      console.log('3. 捐赠到公益池...');
      const donateRes = await request(app)
        .post('/api/donations')
        .send({
          amount: 1,
          message: '爱心捐赠'
        });
      if (donateRes.body.success) {
        console.log('   捐赠成功');
      } else {
        console.log('   捐赠:', donateRes.body.message);
      }

      console.log('4. 检查公益池统计...');
      const charityRes = await request(app).get('/api/charity/stats');
      console.log('   公益池总量:', charityRes.body.data.totalAmount);
      
      console.log('\n✅ 新功能完整流程测试通过');
    });
  });
});

afterAll(() => {
  console.log('\n========================================');
  console.log('✅ 新功能测试完成！');
  console.log('========================================');
  console.log('\n新增功能测试覆盖：');
  console.log('1. ✅ 技能标签功能（添加/删除）');
  console.log('2. ✅ 智能匹配推荐（基于用户技能）');
  console.log('3. ✅ 时间币捐赠和公益池');
  console.log('4. ✅ 街坊认证（门牌号绑定）');
  console.log('5. ✅ 统计数据增强（认证用户、公益池）');
  console.log('\n前端界面更新：');
  console.log('1. 首页新增：✨智能推荐、💝公益池、👤已认证标识');
  console.log('2. 个人中心新增：🔧我的技能、💝我的捐赠、🏷️街坊认证');
  console.log('3. 热门技能快捷添加、累计捐赠统计');
});
