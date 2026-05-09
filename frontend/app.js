const { createApp, ref, reactive, onMounted, computed, provide, inject, watch } = Vue;
const { createRouter, createWebHashHistory, useRouter, useRoute } = VueRouter;

const API_BASE = 'http://localhost:3002/api';
const CURRENT_USER_ID = 1;

const api = {
  async request(method, endpoint, data = null) {
    const options = {
      method,
      headers: {
        'Content-Type': 'application/json'
      }
    };
    if (data) {
      options.body = JSON.stringify(data);
    }
    const response = await fetch(`${API_BASE}${endpoint}`, options);
    return await response.json();
  },
  get(endpoint) {
    return this.request('GET', endpoint);
  },
  post(endpoint, data) {
    return this.request('POST', endpoint, data);
  },
  delete(endpoint) {
    return this.request('DELETE', endpoint);
  }
};

const ToastKey = Symbol('toast');

const HomePage = {
  template: `
    <div class="home-container">
      <div class="page-header">
        <h1 class="page-title">🏠 邻里互助时间银行</h1>
        <p class="page-subtitle">发布需求或帮助邻居，用时间币兑换好物</p>
      </div>

      <div class="stats-bar">
        <div class="stat-item">
          <div class="stat-value">{{ stats.userCount }}</div>
          <div class="stat-label">社区居民</div>
        </div>
        <div class="stat-item">
          <div class="stat-value">{{ stats.verifiedUserCount || 0 }}</div>
          <div class="stat-label">已认证街坊</div>
        </div>
        <div class="stat-item">
          <div class="stat-value">{{ stats.completedCount }}</div>
          <div class="stat-label">已完成互助</div>
        </div>
        <div class="stat-item">
          <div class="stat-value">{{ stats.charityPool || 0 }}</div>
          <div class="stat-label">💝 公益池</div>
        </div>
        <div class="stat-item">
          <div class="stat-value">{{ stats.itemCount }}</div>
          <div class="stat-label">可兑换物品</div>
        </div>
      </div>

      <div class="content-body">
        <div class="profile-tabs">
          <div 
            :class="['tab-item', { active: activeTab === 'demands' }]"
            @click="activeTab = 'demands'; loadRecommendations()"
          >
            ✨ 智能推荐
          </div>
          <div 
            :class="['tab-item', { active: activeTab === 'all-demands' }]"
            @click="activeTab = 'all-demands'"
          >
            📋 全部需求
          </div>
          <div 
            :class="['tab-item', { active: activeTab === 'items' }]"
            @click="activeTab = 'items'; loadItems()"
          >
            🎁 物品兑换
          </div>
          <div 
            :class="['tab-item', { active: activeTab === 'charity' }]"
            @click="activeTab = 'charity'; loadCharityStats()"
          >
            💝 公益池
          </div>
        </div>

        <div v-if="activeTab === 'demands'">
          <div class="actions" style="margin-top: 1.5rem;">
            <div>
              <span style="color: #666; margin-right: 1rem;">我的余额：</span>
              <span class="reward-badge">⏱️ {{ currentUser?.balance || 0 }}</span>
            </div>
            <button class="btn-primary" @click="showModal = true">
              ➕ 发布需求
            </button>
          </div>

          <div v-if="recommendations.isPersonalized" style="margin-top: 1rem; padding: 0.75rem 1rem; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); border-radius: 8px; color: white;">
            ✨ 基于你的技能推荐：{{ recommendations.userSkills?.join('、') || '暂无' }}
          </div>

          <div v-if="loading" class="loading">
            <div class="spinner"></div>
            <p>加载中...</p>
          </div>

          <div v-else-if="recommendations.demands?.length === 0" class="empty-state">
            <div class="empty-state-icon">📭</div>
            <p>暂无匹配需求，去查看全部需求吧！</p>
          </div>

          <div v-else class="demand-list">
            <div v-for="demand in recommendations.demands" :key="demand.id" class="demand-card">
              <div class="demand-header">
                <h3 class="demand-title">
                  {{ demand.title }}
                  <span v-if="recommendations.isPersonalized && isSkillMatch(demand.category)" style="color: #667eea; font-size: 0.75rem; margin-left: 0.5rem;">
                    ⭐ 技能匹配
                  </span>
                </h3>
                <span class="reward-badge">
                  ⏱️ {{ demand.reward }}
                </span>
              </div>

              <div class="demand-meta">
                <div class="publisher">
                  <img :src="demand.publisher_avatar" class="avatar" alt="avatar">
                  <span class="publisher-name">
                    {{ demand.publisher_name }}
                    <span v-if="demand.is_verified" style="color: #48bb78; margin-left: 0.25rem;">✓ 已认证</span>
                  </span>
                </div>
                <span class="category-tag">{{ getCategoryLabel(demand.category) }}</span>
                <span :class="['status-badge', 'status-' + demand.status]">
                  {{ getStatusLabel(demand.status) }}
                </span>
              </div>

              <p class="demand-description">{{ demand.description }}</p>

              <div class="demand-footer">
                <span class="demand-time">{{ formatTime(demand.created_at) }}</span>
                <div v-if="demand.status === 'open'">
                  <button 
                    v-if="demand.publisher_id !== CURRENT_USER_ID"
                    class="btn-success"
                    @click="acceptDemand(demand)"
                  >
                    ✋ 我来帮忙
                  </button>
                  <span v-else style="color: #999;">这是你发布的</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div v-else-if="activeTab === 'all-demands'">
          <div class="actions" style="margin-top: 1.5rem;">
            <div>
              <span style="color: #666; margin-right: 1rem;">我的余额：</span>
              <span class="reward-badge">⏱️ {{ currentUser?.balance || 0 }}</span>
            </div>
            <button class="btn-primary" @click="showModal = true">
              ➕ 发布需求
            </button>
          </div>

          <div v-if="loading" class="loading">
            <div class="spinner"></div>
            <p>加载中...</p>
          </div>

          <div v-else-if="allDemands.length === 0" class="empty-state">
            <div class="empty-state-icon">📭</div>
            <p>暂无需求，快来发布第一个吧！</p>
          </div>

          <div v-else class="demand-list">
            <div v-for="demand in allDemands" :key="demand.id" class="demand-card">
              <div class="demand-header">
                <h3 class="demand-title">{{ demand.title }}</h3>
                <span class="reward-badge">
                  ⏱️ {{ demand.reward }}
                </span>
              </div>

              <div class="demand-meta">
                <div class="publisher">
                  <img :src="demand.publisher_avatar" class="avatar" alt="avatar">
                  <span class="publisher-name">
                    {{ demand.publisher_name }}
                    <span v-if="demand.is_verified" style="color: #48bb78; margin-left: 0.25rem;">✓ 已认证</span>
                  </span>
                </div>
                <span class="category-tag">{{ getCategoryLabel(demand.category) }}</span>
                <span :class="['status-badge', 'status-' + demand.status]">
                  {{ getStatusLabel(demand.status) }}
                </span>
              </div>

              <p class="demand-description">{{ demand.description }}</p>

              <div class="demand-footer">
                <span class="demand-time">{{ formatTime(demand.created_at) }}</span>
                <div v-if="demand.status === 'open'">
                  <button 
                    v-if="demand.publisher_id !== CURRENT_USER_ID"
                    class="btn-success"
                    @click="acceptDemand(demand)"
                  >
                    ✋ 我来帮忙
                  </button>
                  <span v-else style="color: #999;">这是你发布的</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div v-else-if="activeTab === 'charity'">
          <div style="margin-top: 1.5rem;">
            <div style="background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%); border-radius: 12px; padding: 1.5rem; color: white; margin-bottom: 1rem;">
              <h3 style="margin: 0 0 0.5rem 0;">💝 社区公益池</h3>
              <p style="margin: 0.25rem 0; opacity: 0.9;">捐赠你的时间币，帮助需要的邻居</p>
            </div>

            <div class="stats-bar" style="margin-bottom: 1.5rem;">
              <div class="stat-item">
                <div class="stat-value">{{ charityStats.totalAmount || 0 }}</div>
                <div class="stat-label">公益池总量</div>
              </div>
              <div class="stat-item">
                <div class="stat-value">{{ charityStats.donorCount || 0 }}</div>
                <div class="stat-label">爱心街坊</div>
              </div>
              <div class="stat-item">
                <div class="stat-value">{{ charityStats.donationCount || 0 }}</div>
                <div class="stat-label">捐赠次数</div>
              </div>
            </div>

            <div class="demand-card" style="margin-bottom: 1.5rem;">
              <h3 style="margin-top: 0;">我要捐赠</h3>
              <div style="display: flex; gap: 1rem; align-items: center; margin-top: 1rem;">
                <input 
                  v-model.number="donationAmount"
                  type="number" 
                  min="1"
                  :max="currentUser?.balance || 0"
                  class="form-input"
                  style="width: 120px; margin: 0;"
                  placeholder="数量"
                >
                <button 
                  class="btn-primary"
                  @click="donate"
                  :disabled="!donationAmount || donationAmount <= 0 || donationAmount > (currentUser?.balance || 0)"
                >
                  💝 捐赠
                </button>
              </div>
              <textarea 
                v-model="donationMessage"
                class="form-textarea"
                style="margin-top: 1rem;"
                placeholder="写一句鼓励的话（可选）..."
                rows="2"
              ></textarea>
            </div>

            <h3 style="margin-bottom: 1rem;">❤️ 最近捐赠</h3>
            <div v-if="charityLoading" class="loading">
              <div class="spinner"></div>
              <p>加载中...</p>
            </div>
            <div v-else-if="charityStats.recentDonations?.length === 0" class="empty-state">
              <div class="empty-state-icon">💝</div>
              <p>暂无捐赠记录</p>
            </div>
            <div v-else>
              <div v-for="donation in charityStats.recentDonations" :key="donation.id" class="order-card" style="padding: 1rem;">
                <div style="display: flex; align-items: center; justify-content: space-between;">
                  <div style="display: flex; align-items: center;">
                    <img :src="donation.donor_avatar" class="avatar" alt="donor">
                    <span style="margin-left: 0.5rem;">{{ donation.donor_name }}</span>
                  </div>
                  <span class="reward-badge">+{{ donation.amount }}</span>
                </div>
                <p style="margin: 0.5rem 0 0 0; color: #666; font-size: 0.875rem;">
                  {{ donation.message || '爱心捐赠' }}
                </p>
                <div class="demand-time" style="margin-top: 0.25rem;">{{ formatTime(donation.created_at) }}</div>
              </div>
            </div>
          </div>
        </div>

        <div v-else-if="activeTab === 'items'">
          <div class="actions" style="margin-top: 1.5rem;">
            <div>
              <span style="color: #666; margin-right: 1rem;">我的余额：</span>
              <span class="reward-badge">⏱️ {{ currentUser?.balance || 0 }}</span>
            </div>
          </div>

          <div v-if="itemsLoading" class="loading">
            <div class="spinner"></div>
            <p>加载中...</p>
          </div>

          <div v-else-if="items.length === 0" class="empty-state">
            <div class="empty-state-icon">🎁</div>
            <p>暂无可兑换物品</p>
          </div>

          <div v-else class="demand-list">
            <div v-for="item in items" :key="item.id" class="demand-card">
              <div class="demand-header">
                <h3 class="demand-title">{{ item.name }}</h3>
                <span class="reward-badge">
                  ⏱️ {{ item.cost }}
                </span>
              </div>

              <div class="demand-meta">
                <span class="category-tag">{{ item.category }}</span>
                <span class="status-badge" style="background: #e6fffa; color: #38b2ac;">
                  库存: {{ item.stock }}
                </span>
              </div>

              <p class="demand-description">{{ item.description }}</p>

              <div class="demand-footer">
                <div>
                  <span class="demand-time">需要时间币：</span>
                  <span style="color: #667eea; font-weight: 600;">{{ item.cost }}</span>
                </div>
                <button 
                  class="btn-success"
                  @click="redeemItem(item)"
                  :disabled="item.cost > currentUser?.balance || item.stock === 0"
                >
                  🎁 立即兑换
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div v-if="showModal" class="modal-overlay" @click.self="showModal = false">
        <div class="modal">
          <div class="modal-header">
            <h2 class="modal-title">发布求助需求</h2>
            <button class="modal-close" @click="showModal = false">✕</button>
          </div>

          <form @submit.prevent="submitDemand">
            <div class="form-group">
              <label class="form-label">需求标题 *</label>
              <input 
                v-model="formData.title"
                type="text" 
                class="form-input"
                placeholder="例如：帮忙遛狗"
                required
              >
            </div>

            <div class="form-group">
              <label class="form-label">详细描述</label>
              <textarea 
                v-model="formData.description"
                class="form-textarea"
                placeholder="描述一下具体需求..."
              ></textarea>
            </div>

            <div class="form-group">
              <label class="form-label">分类</label>
              <select v-model="formData.category" class="form-select">
                <option value="生活">生活服务</option>
                <option value="跑腿">跑腿代办</option>
                <option value="教育">辅导教育</option>
                <option value="宠物">宠物照顾</option>
                <option value="其他">其他</option>
              </select>
            </div>

            <div class="form-group">
              <label class="form-label">悬赏时间币 *</label>
              <input 
                v-model.number="formData.reward"
                type="number" 
                class="form-input"
                min="1"
                :max="currentUser?.balance || 0"
                placeholder="1"
                required
              >
              <p class="form-hint">当前可用余额：{{ currentUser?.balance || 0 }} 时间币</p>
            </div>

            <div class="form-actions">
              <button type="button" class="btn-secondary" @click="showModal = false">取消</button>
              <button type="submit" class="btn-primary" :disabled="submitting">
                {{ submitting ? '发布中...' : '发布需求' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `,
  setup() {
    const toast = inject(ToastKey);
    const loading = ref(true);
    const itemsLoading = ref(false);
    const activeTab = ref('demands');
    const demands = ref([]);
    const allDemands = ref([]);
    const items = ref([]);
    const recommendations = reactive({
      isPersonalized: false,
      userSkills: [],
      demands: []
    });
    const charityStats = reactive({
      totalAmount: 0,
      donationCount: 0,
      donorCount: 0,
      recentDonations: []
    });
    const charityLoading = ref(false);
    const donationAmount = ref(null);
    const donationMessage = ref('');
    const stats = ref({
      userCount: 0,
      demandCount: 0,
      completedCount: 0,
      itemCount: 0,
      verifiedUserCount: 0,
      charityPool: 0
    });
    const currentUser = ref(null);
    const showModal = ref(false);
    const submitting = ref(false);
    
    const formData = reactive({
      title: '',
      description: '',
      category: '生活',
      reward: 1
    });

    const categories = {
      '生活': '生活服务',
      '跑腿': '跑腿代办',
      '教育': '辅导教育',
      '宠物': '宠物照顾',
      '其他': '其他'
    };

    const statusLabels = {
      'open': '可接单',
      'accepted': '进行中',
      'completed': '已完成',
      'cancelled': '已取消'
    };

    function getCategoryLabel(category) {
      return categories[category] || category;
    }

    function getStatusLabel(status) {
      return statusLabels[status] || status;
    }

    function isSkillMatch(category) {
      return recommendations.userSkills?.includes(category);
    }

    function formatTime(dateStr) {
      const date = new Date(dateStr);
      const now = new Date();
      const diff = now - date;
      
      if (diff < 60000) return '刚刚';
      if (diff < 3600000) return Math.floor(diff / 60000) + ' 分钟前';
      if (diff < 86400000) return Math.floor(diff / 3600000) + ' 小时前';
      if (diff < 604800000) return Math.floor(diff / 86400000) + ' 天前';
      
      return date.toLocaleDateString('zh-CN');
    }

    async function loadData() {
      loading.value = true;
      try {
        const [demandsResult, allDemandsResult, statsResult, userResult, recResult] = await Promise.all([
          api.get('/demands/open'),
          api.get('/demands/open'),
          api.get('/stats'),
          api.get('/users/current'),
          api.get('/recommendations')
        ]);

        if (demandsResult.success) demands.value = demandsResult.data;
        if (allDemandsResult.success) allDemands.value = allDemandsResult.data;
        if (statsResult.success) stats.value = statsResult.data;
        if (userResult.success) currentUser.value = userResult.data;
        if (recResult.success) {
          recommendations.isPersonalized = recResult.data.isPersonalized;
          recommendations.userSkills = recResult.data.userSkills || [];
          recommendations.demands = recResult.data.demands || [];
        }
      } catch (err) {
        toast('网络错误，请稍后重试', 'error');
      } finally {
        loading.value = false;
      }
    }

    async function loadRecommendations() {
      loading.value = true;
      try {
        const recResult = await api.get('/recommendations');
        if (recResult.success) {
          recommendations.isPersonalized = recResult.data.isPersonalized;
          recommendations.userSkills = recResult.data.userSkills || [];
          recommendations.demands = recResult.data.demands || [];
        }
      } catch (err) {
        toast('加载推荐失败', 'error');
      } finally {
        loading.value = false;
      }
    }

    async function loadItems() {
      itemsLoading.value = true;
      try {
        const result = await api.get('/items');
        if (result.success) items.value = result.data;
      } catch (err) {
        toast('加载物品失败', 'error');
      } finally {
        itemsLoading.value = false;
      }
    }

    async function loadCharityStats() {
      charityLoading.value = true;
      try {
        const result = await api.get('/charity/stats');
        if (result.success) {
          Object.assign(charityStats, result.data);
        }
      } catch (err) {
        toast('加载公益数据失败', 'error');
      } finally {
        charityLoading.value = false;
      }
    }

    async function acceptDemand(demand) {
      try {
        const result = await api.post(`/demands/${demand.id}/accept`);
        if (result.success) {
          toast(result.message, 'success');
          await loadData();
        } else {
          toast(result.message, 'error');
        }
      } catch (err) {
        toast('接单失败，请稍后重试', 'error');
      }
    }

    async function redeemItem(item) {
      try {
        const result = await api.post(`/items/${item.id}/redeem`, { quantity: 1 });
        if (result.success) {
          toast(result.message, 'success');
          await loadData();
          await loadItems();
        } else {
          toast(result.message, 'error');
        }
      } catch (err) {
        toast('兑换失败，请稍后重试', 'error');
      }
    }

    async function donate() {
      if (!donationAmount.value || donationAmount.value <= 0) {
        toast('请输入捐赠数量', 'error');
        return;
      }

      if (donationAmount.value > currentUser.value.balance) {
        toast('余额不足', 'error');
        return;
      }

      try {
        const result = await api.post('/donations', {
          amount: donationAmount.value,
          message: donationMessage.value || ''
        });

        if (result.success) {
          toast(result.message, 'success');
          donationAmount.value = null;
          donationMessage.value = '';
          await loadData();
          await loadCharityStats();
        } else {
          toast(result.message, 'error');
        }
      } catch (err) {
        toast('捐赠失败，请稍后重试', 'error');
      }
    }

    async function submitDemand() {
      if (!formData.title || !formData.reward) {
        toast('请填写完整信息', 'error');
        return;
      }

      if (formData.reward > currentUser.value.balance) {
        toast('余额不足', 'error');
        return;
      }

      submitting.value = true;
      try {
        const result = await api.post('/demands', {
          title: formData.title,
          description: formData.description,
          category: formData.category,
          reward: formData.reward
        });

        if (result.success) {
          toast(result.message, 'success');
          showModal.value = false;
          formData.title = '';
          formData.description = '';
          formData.category = '生活';
          formData.reward = 1;
          await loadData();
        } else {
          toast(result.message, 'error');
        }
      } catch (err) {
        toast('发布失败，请稍后重试', 'error');
      } finally {
        submitting.value = false;
      }
    }

    onMounted(() => {
      loadData();
    });

    return {
      loading,
      itemsLoading,
      activeTab,
      demands,
      allDemands,
      items,
      recommendations,
      charityStats,
      charityLoading,
      donationAmount,
      donationMessage,
      stats,
      currentUser,
      showModal,
      submitting,
      formData,
      getCategoryLabel,
      getStatusLabel,
      isSkillMatch,
      formatTime,
      loadItems,
      loadRecommendations,
      loadCharityStats,
      acceptDemand,
      redeemItem,
      donate,
      submitDemand,
      CURRENT_USER_ID
    };
  }
};

const ProfilePage = {
  template: `
    <div class="profile-container">
      <div class="profile-header">
        <img :src="currentUser?.avatar" class="profile-avatar" alt="avatar">
        <div class="profile-info">
          <h2>{{ currentUser?.name }}</h2>
          <div class="balance-display">
            <span>💰 时间币余额：</span>
            <span class="balance-value">{{ currentUser?.balance || 0 }}</span>
          </div>
          <div v-if="userRatings.stats.count > 0" style="margin-top: 0.5rem;">
            <span style="color: rgba(255,255,255,0.9);">⭐ 平均评分：{{ userRatings.stats.avg_score?.toFixed(1) || 0 }} ({{ userRatings.stats.count }}条评价)</span>
          </div>
        </div>
      </div>

      <div class="profile-tabs">
        <div 
          v-for="tab in tabs" 
          :key="tab.key"
          :class="['tab-item', { active: activeTab === tab.key }]"
          @click="activeTab = tab.key"
        >
          {{ tab.label }}
        </div>
      </div>

      <div class="tab-content">
        <div v-if="loading" class="loading">
          <div class="spinner"></div>
          <p>加载中...</p>
        </div>

        <div v-else-if="activeTab === 'demands'">
          <div v-if="myDemands.length === 0" class="empty-state">
            <div class="empty-state-icon">📝</div>
            <p>你还没有发布任何需求</p>
          </div>
          <div v-else class="demand-list">
            <div v-for="demand in myDemands" :key="demand.id" class="demand-card">
              <div class="demand-header">
                <h3 class="demand-title">{{ demand.title }}</h3>
                <span class="reward-badge">⏱️ {{ demand.reward }}</span>
              </div>
              
              <div class="demand-meta">
                <span class="category-tag">{{ getCategoryLabel(demand.category) }}</span>
                <span :class="['status-badge', 'status-' + demand.status]">
                  {{ getStatusLabel(demand.status) }}
                </span>
              </div>
              
              <p class="demand-description">{{ demand.description }}</p>
              
              <div class="demand-footer">
                <span class="demand-time">{{ formatTime(demand.created_at) }}</span>
              </div>
            </div>
          </div>
        </div>

        <div v-else-if="activeTab === 'orders'">
          <div v-if="orders.length === 0" class="empty-state">
            <div class="empty-state-icon">📋</div>
            <p>你还没有任何订单</p>
          </div>
          <div v-else>
            <div v-for="order in orders" :key="order.id" class="order-card">
              <div class="order-header">
                <h3 class="order-title">{{ order.demand_title }}</h3>
                <span :class="['status-badge', 'status-' + order.status]">
                  {{ getStatusLabel(order.status) }}
                </span>
              </div>
              
              <div class="order-info">
                <div class="order-item">
                  <span class="order-item-label">分类</span>
                  <span class="order-item-value">{{ getCategoryLabel(order.category) }}</span>
                </div>
                <div class="order-item">
                  <span class="order-item-label">酬劳</span>
                  <span class="order-item-value" style="color: #667eea;">⏱️ {{ order.reward }}</span>
                </div>
                <div class="order-item">
                  <span class="order-item-label">角色</span>
                  <span class="order-item-value">
                    {{ order.helper_id === CURRENT_USER_ID ? '我是帮助者' : '我是发布者' }}
                  </span>
                </div>
              </div>
              
              <div class="order-users">
                <div class="publisher">
                  <img :src="order.publisher_avatar" class="avatar" alt="publisher">
                  <span>{{ order.publisher_name }} (发布者)</span>
                </div>
                <span class="arrow">➡️</span>
                <div class="publisher">
                  <img :src="order.helper_avatar" class="avatar" alt="helper">
                  <span>{{ order.helper_name }} (帮助者)</span>
                </div>
              </div>
              
              <div class="demand-time">创建时间：{{ formatTime(order.created_at) }}</div>
              
              <div style="margin-top: 1rem; display: flex; gap: 0.5rem; flex-wrap: wrap;">
                <button 
                  v-if="order.status === 'accepted'"
                  class="btn-secondary"
                  @click="cancelOrder(order)"
                >
                  ❌ 取消订单
                </button>
                <button 
                  v-if="order.status === 'accepted' && order.publisher_id === CURRENT_USER_ID"
                  class="btn-success"
                  @click="completeOrder(order)"
                >
                  ✅ 确认完成
                </button>
                <button 
                  v-if="order.status === 'completed' && order.my_rated === 0"
                  class="btn-primary"
                  @click="showRatingModal(order)"
                >
                  ⭐ 去评价
                </button>
                <span 
                  v-if="order.status === 'completed' && order.my_rated > 0"
                  style="color: #48bb78; font-weight: 500; padding: 0.75rem 1.25rem;"
                >
                  ✓ 已评价
                </span>
              </div>
            </div>
          </div>
        </div>

        <div v-else-if="activeTab === 'transactions'">
          <div v-if="transactions.length === 0" class="empty-state">
            <div class="empty-state-icon">💰</div>
            <p>暂无交易记录</p>
          </div>
          <div v-else>
            <div v-for="transaction in transactions" :key="transaction.id" class="transaction-card">
              <div class="transaction-left">
                <div :class="['transaction-icon', getTransactionIconClass(transaction)]">
                  {{ getTransactionIcon(transaction) }}
                </div>
                <div class="transaction-info">
                  <span class="transaction-type">
                    {{ getTransactionType(transaction) }}
                  </span>
                  <span class="transaction-time">{{ formatTime(transaction.created_at) }}</span>
                </div>
              </div>
              <div :class="['transaction-amount', getTransactionClass(transaction)]">
                {{ getTransactionAmount(transaction) }}
              </div>
            </div>
          </div>
        </div>

        <div v-else-if="activeTab === 'redemptions'">
          <div v-if="redemptions.length === 0" class="empty-state">
            <div class="empty-state-icon">🎁</div>
            <p>暂无兑换记录</p>
          </div>
          <div v-else>
            <div v-for="redeem in redemptions" :key="redeem.id" class="order-card">
              <div class="order-header">
                <h3 class="order-title">{{ redeem.item_name }}</h3>
                <span class="reward-badge">⏱️ {{ redeem.cost }}</span>
              </div>
              <div class="order-info">
                <div class="order-item">
                  <span class="order-item-label">数量</span>
                  <span class="order-item-value">{{ redeem.quantity }}</span>
                </div>
                <div class="order-item">
                  <span class="order-item-label">状态</span>
                  <span class="order-item-value">{{ redeem.status === 'pending' ? '待领取' : '已领取' }}</span>
                </div>
                <div class="order-item">
                  <span class="order-item-label">兑换时间</span>
                  <span class="order-item-value">{{ formatTime(redeem.created_at) }}</span>
                </div>
              </div>
              <p class="demand-description">{{ redeem.item_description }}</p>
            </div>
          </div>
        </div>

        <div v-else-if="activeTab === 'skills'">
          <div style="margin-bottom: 1.5rem;">
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 1rem;">
              <h3 style="margin: 0;">🔧 我的技能标签</h3>
              <span style="color: #666; font-size: 0.875rem;">添加技能可以获得更精准的推荐</span>
            </div>
            
            <div style="display: flex; gap: 1rem; margin-bottom: 1rem;">
              <input 
                v-model="newSkill"
                type="text" 
                class="form-input"
                style="flex: 1; margin: 0;"
                placeholder="输入技能标签，如：宠物照顾、英语辅导..."
                @keyup.enter="addSkill"
              >
              <button 
                class="btn-primary"
                @click="addSkill"
                :disabled="!newSkill || !newSkill.trim()"
              >
                ➕ 添加
              </button>
            </div>

            <div v-if="skills.length === 0" class="empty-state">
              <div class="empty-state-icon">🔧</div>
              <p>还没有添加技能，快来添加吧！</p>
            </div>

            <div v-else style="display: flex; flex-wrap: wrap; gap: 0.5rem;">
              <span 
                v-for="skill in skills" 
                :key="skill.id"
                style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 0.5rem 1rem; border-radius: 20px; display: inline-flex; align-items: center; gap: 0.5rem;"
              >
                {{ skill.skill }}
                <button 
                  @click="deleteSkill(skill.id)"
                  style="background: none; border: none; color: white; cursor: pointer; font-size: 1rem;"
                >
                  ✕
                </button>
              </span>
            </div>

            <div style="margin-top: 1.5rem; padding: 1rem; background: #f8fafc; border-radius: 8px;">
              <h4 style="margin: 0 0 0.5rem 0; color: #475569;">💡 热门技能标签</h4>
              <div style="display: flex; flex-wrap: wrap; gap: 0.5rem;">
                <button 
                  v-for="tag in popularSkills" 
                  :key="tag"
                  @click="quickAddSkill(tag)"
                  style="padding: 0.375rem 0.75rem; border: 1px solid #d1d5db; border-radius: 15px; background: white; cursor: pointer; color: #4b5563;"
                >
                  + {{ tag }}
                </button>
              </div>
            </div>
          </div>
        </div>

        <div v-else-if="activeTab === 'donations'">
          <div style="margin-bottom: 1.5rem;">
            <div style="background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%); border-radius: 12px; padding: 1.5rem; color: white; margin-bottom: 1rem;">
              <h3 style="margin: 0 0 0.5rem 0;">💝 我的公益捐赠</h3>
              <p style="margin: 0.25rem 0 0 0; opacity: 0.9;">累计捐赠：<strong>{{ totalDonationAmount }} 时间币</strong></p>
            </div>

            <div v-if="myDonations.length === 0" class="empty-state">
              <div class="empty-state-icon">💝</div>
              <p>暂无捐赠记录</p>
            </div>

            <div v-else>
              <div v-for="donation in myDonations" :key="donation.id" class="order-card" style="padding: 1rem;">
                <div style="display: flex; align-items: center; justify-content: space-between;">
                  <div>
                    <h4 style="margin: 0 0 0.25rem 0;">爱心捐赠</h4>
                    <p style="margin: 0; color: #666; font-size: 0.875rem;">
                      {{ donation.message || '献出一份爱心' }}
                    </p>
                  </div>
                  <span class="reward-badge" style="background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%); color: white;">
                    -{{ donation.amount }}
                  </span>
                </div>
                <div class="demand-time" style="margin-top: 0.5rem;">{{ formatTime(donation.created_at) }}</div>
              </div>
            </div>
          </div>
        </div>

        <div v-else-if="activeTab === 'verification'">
          <div style="margin-bottom: 1.5rem;">
            <div 
              :style="verificationData.is_verified ? 'background: linear-gradient(135deg, #48bb78 0%, #38a169 100%)' : 'background: #f8fafc; border: 2px dashed #d1d5db;'"
              style="border-radius: 12px; padding: 1.5rem; margin-bottom: 1rem; color: white;"
            >
              <div style="display: flex; align-items: center; gap: 1rem;">
                <div style="font-size: 2.5rem;">
                  {{ verificationData.is_verified ? '✅' : '🔒' }}
                </div>
                <div>
                  <h3 style="margin: 0 0 0.25rem 0;" :style="verificationData.is_verified ? 'color: white;' : 'color: #333;'">
                    {{ verificationData.is_verified ? '已认证街坊' : '未认证' }}
                  </h3>
                  <p style="margin: 0;" :style="verificationData.is_verified ? 'color: rgba(255,255,255,0.9);' : 'color: #666;'">
                    {{ verificationData.is_verified ? '认证时间：' + formatTime(verificationData.verified_at) : '绑定门牌号提升可信度' }}
                  </p>
                </div>
              </div>
              <div v-if="verificationData.is_verified" style="margin-top: 1rem;">
                <span style="background: rgba(255,255,255,0.2); padding: 0.375rem 0.75rem; border-radius: 4px; margin-right: 0.5rem;">
                  {{ verificationData.building_number }}
                </span>
                <span style="background: rgba(255,255,255,0.2); padding: 0.375rem 0.75rem; border-radius: 4px; margin-right: 0.5rem;">
                  {{ verificationData.unit_number }}
                </span>
                <span style="background: rgba(255,255,255,0.2); padding: 0.375rem 0.75rem; border-radius: 4px;">
                  {{ verificationData.room_number }}
                </span>
              </div>
            </div>

            <div v-if="!verificationData.is_verified">
              <h4 style="margin: 0 0 1rem 0;">🏷️ 提交街坊认证</h4>
              <form @submit.prevent="submitVerification">
                <div style="display: flex; gap: 1rem; margin-bottom: 1rem;">
                  <div class="form-group" style="flex: 1; margin: 0;">
                    <label class="form-label">楼号</label>
                    <input 
                      v-model="verificationForm.building_number"
                      type="text" 
                      class="form-input"
                      placeholder="如：3号楼"
                      required
                    >
                  </div>
                  <div class="form-group" style="flex: 1; margin: 0;">
                    <label class="form-label">单元</label>
                    <input 
                      v-model="verificationForm.unit_number"
                      type="text" 
                      class="form-input"
                      placeholder="如：2单元"
                      required
                    >
                  </div>
                  <div class="form-group" style="flex: 1; margin: 0;">
                    <label class="form-label">房间号</label>
                    <input 
                      v-model="verificationForm.room_number"
                      type="text" 
                      class="form-input"
                      placeholder="如：1502"
                      required
                    >
                  </div>
                </div>
                <button 
                  type="submit" 
                  class="btn-primary"
                  :disabled="verificationSubmitting"
                >
                  {{ verificationSubmitting ? '提交中...' : '提交认证' }}
                </button>
              </form>
            </div>

            <div v-else style="padding: 1rem; background: #f0fff4; border-radius: 8px; border: 1px solid #9ae6b4;">
              <p style="margin: 0; color: #276749;">
                ✅ 你已完成街坊认证，其他邻居可以看到你的认证状态，更容易获得信任！
              </p>
            </div>
          </div>
        </div>

        <div v-else-if="activeTab === 'ratings'">
          <div v-if="userRatings.ratings.length === 0" class="empty-state">
            <div class="empty-state-icon">⭐</div>
            <p>暂无评价记录</p>
          </div>
          <div v-else>
            <div v-for="rating in userRatings.ratings" :key="rating.id" class="order-card">
              <div class="order-header">
                <div class="publisher">
                  <img :src="rating.from_user_avatar" class="avatar" alt="rater">
                  <span>{{ rating.from_user_name }}</span>
                </div>
                <div style="color: #ff9966;">
                  <span v-for="n in 5" :key="n">
                    {{ n <= rating.score ? '⭐' : '☆' }}
                  </span>
                </div>
              </div>
              <p class="demand-description">{{ rating.comment || '暂无评价内容' }}</p>
              <div class="demand-time">
                评价订单：{{ rating.demand_title }} | {{ formatTime(rating.created_at) }}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div v-if="ratingModal.show" class="modal-overlay" @click.self="ratingModal.show = false">
        <div class="modal">
          <div class="modal-header">
            <h2 class="modal-title">评价</h2>
            <button class="modal-close" @click="ratingModal.show = false">✕</button>
          </div>

          <form @submit.prevent="submitRating">
            <div class="form-group">
              <label class="form-label">订单：{{ ratingModal.order?.demand_title }}</label>
              <div style="margin-top: 1rem;">
                <span style="font-size: 2rem; cursor: pointer;">
                  <span 
                    v-for="n in 5" 
                    :key="n"
                    @click="ratingForm.score = n"
                    style="margin-right: 0.5rem;"
                  >
                    {{ n <= ratingForm.score ? '⭐' : '☆' }}
                  </span>
                </span>
              </div>
            </div>

            <div class="form-group">
              <label class="form-label">评价内容</label>
              <textarea 
                v-model="ratingForm.comment"
                class="form-textarea"
                placeholder="写点什么..."
              ></textarea>
            </div>

            <div class="form-actions">
              <button type="button" class="btn-secondary" @click="ratingModal.show = false">取消</button>
              <button type="submit" class="btn-primary" :disabled="ratingSubmitting">
                {{ ratingSubmitting ? '提交中...' : '提交评价' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `,
  setup() {
    const toast = inject(ToastKey);
    const loading = ref(true);
    const activeTab = ref('demands');
    const currentUser = ref(null);
    const myDemands = ref([]);
    const orders = ref([]);
    const transactions = ref([]);
    const redemptions = ref([]);
    const userRatings = ref({ ratings: [], stats: { avg_score: 0, count: 0 } });

    const ratingModal = reactive({
      show: false,
      order: null
    });

    const ratingForm = reactive({
      score: 5,
      comment: ''
    });

    const ratingSubmitting = ref(false);

    const skills = ref([]);
    const newSkill = ref('');
    const popularSkills = ['宠物照顾', '教育辅导', '跑腿代办', '生活服务', '烹饪', '手工', '园艺', '摄影', '家电维修', '搬运'];

    const myDonations = ref([]);
    const totalDonationAmount = ref(0);

    const verificationData = reactive({
      is_verified: 0,
      building_number: '',
      unit_number: '',
      room_number: '',
      verified_at: null
    });
    const verificationForm = reactive({
      building_number: '',
      unit_number: '',
      room_number: ''
    });
    const verificationSubmitting = ref(false);

    const tabs = [
      { key: 'demands', label: '📝 我的需求' },
      { key: 'orders', label: '📋 我的订单' },
      { key: 'transactions', label: '💰 交易记录' },
      { key: 'redemptions', label: '🎁 我的兑换' },
      { key: 'skills', label: '🔧 我的技能' },
      { key: 'donations', label: '💝 我的捐赠' },
      { key: 'verification', label: '🏷️ 街坊认证' },
      { key: 'ratings', label: '⭐ 收到的评价' }
    ];

    const categories = {
      '生活': '生活服务',
      '跑腿': '跑腿代办',
      '教育': '辅导教育',
      '宠物': '宠物照顾',
      '其他': '其他'
    };

    const statusLabels = {
      'open': '可接单',
      'accepted': '进行中',
      'completed': '已完成',
      'cancelled': '已取消'
    };

    function getCategoryLabel(category) {
      return categories[category] || category;
    }

    function getStatusLabel(status) {
      return statusLabels[status] || status;
    }

    function formatTime(dateStr) {
      const date = new Date(dateStr);
      const now = new Date();
      const diff = now - date;
      
      if (diff < 60000) return '刚刚';
      if (diff < 3600000) return Math.floor(diff / 60000) + ' 分钟前';
      if (diff < 86400000) return Math.floor(diff / 3600000) + ' 小时前';
      if (diff < 604800000) return Math.floor(diff / 86400000) + ' 天前';
      
      return date.toLocaleDateString('zh-CN');
    }

    function getTransactionType(transaction) {
      if (transaction.type === 'frozen') {
        return transaction.description || '发布需求冻结';
      }
      if (transaction.type === 'refund') {
        return transaction.description || '取消订单退还';
      }
      if (transaction.type === 'redemption') {
        return transaction.description || '物品兑换';
      }
      if (transaction.to_user_id === CURRENT_USER_ID) {
        return `来自 ${transaction.from_user_name} 的转账`;
      }
      return `转账给 ${transaction.to_user_name}`;
    }

    function getTransactionIcon(transaction) {
      if (transaction.type === 'frozen') return '❄️';
      if (transaction.type === 'refund') return '↩️';
      if (transaction.type === 'redemption') return '🎁';
      if (transaction.to_user_id === CURRENT_USER_ID) return '💵';
      return '💸';
    }

    function getTransactionIconClass(transaction) {
      if (transaction.type === 'frozen' || transaction.type === 'redemption') return 'frozen';
      return 'transfer';
    }

    function getTransactionClass(transaction) {
      if (transaction.type === 'frozen' || transaction.type === 'redemption') return 'negative';
      if (transaction.to_user_id === CURRENT_USER_ID) return 'positive';
      if (transaction.type === 'refund') return 'positive';
      return 'negative';
    }

    function getTransactionAmount(transaction) {
      if (transaction.type === 'refund') return `+${transaction.amount}`;
      if (transaction.type === 'frozen' || transaction.type === 'redemption') return `-${transaction.amount}`;
      if (transaction.to_user_id === CURRENT_USER_ID) return `+${transaction.amount}`;
      return `-${transaction.amount}`;
    }

    async function loadData() {
      loading.value = true;
      try {
        const results = await Promise.all([
          api.get('/users/current'),
          api.get(`/users/${CURRENT_USER_ID}/demands`),
          api.get(`/users/${CURRENT_USER_ID}/orders`),
          api.get(`/users/${CURRENT_USER_ID}/transactions`),
          api.get(`/users/${CURRENT_USER_ID}/redemptions`),
          api.get(`/users/${CURRENT_USER_ID}/ratings`),
          api.get(`/users/${CURRENT_USER_ID}/skills`),
          api.get(`/users/${CURRENT_USER_ID}/donations`),
          api.get(`/users/${CURRENT_USER_ID}/verification`)
        ]);

        if (results[0].success) currentUser.value = results[0].data;
        if (results[6].success) skills.value = results[6].data;
        
        if (results[7].success) {
          myDonations.value = results[7].data;
          totalDonationAmount.value = results[7].data.reduce((sum, d) => sum + d.amount, 0);
        }
        
        if (results[8].success) {
          Object.assign(verificationData, results[8].data);
          if (results[8].data.is_verified) {
            verificationForm.building_number = results[8].data.building_number;
            verificationForm.unit_number = results[8].data.unit_number;
            verificationForm.room_number = results[8].data.room_number;
          }
        }
        if (results[1].success) myDemands.value = results[1].data;
        if (results[2].success) orders.value = results[2].data;
        if (results[3].success) transactions.value = results[3].data;
        if (results[4].success) redemptions.value = results[4].data;
        if (results[5].success) userRatings.value = results[5].data;
      } catch (err) {
        toast('网络错误，请稍后重试', 'error');
      } finally {
        loading.value = false;
      }
    }

    async function cancelOrder(order) {
      if (!confirm('确定要取消这个订单吗？时间币将退还给发布者。')) {
        return;
      }

      try {
        const result = await api.post(`/orders/${order.id}/cancel`);
        if (result.success) {
          toast(result.message, 'success');
          await loadData();
        } else {
          toast(result.message, 'error');
        }
      } catch (err) {
        toast('取消失败，请稍后重试', 'error');
      }
    }

    async function completeOrder(order) {
      if (!confirm('确认这个订单已完成？确认后时间币将转账给帮助者。')) {
        return;
      }

      try {
        const result = await api.post(`/orders/${order.id}/complete`);
        if (result.success) {
          toast(result.message, 'success');
          await loadData();
        } else {
          toast(result.message, 'error');
        }
      } catch (err) {
        toast('操作失败，请稍后重试', 'error');
      }
    }

    function showRatingModal(order) {
      ratingModal.order = order;
      ratingForm.score = 5;
      ratingForm.comment = '';
      ratingModal.show = true;
    }

    async function submitRating() {
      if (ratingForm.score < 1 || ratingForm.score > 5) {
        toast('请选择评分', 'error');
        return;
      }

      ratingSubmitting.value = true;
      try {
        const result = await api.post(`/orders/${ratingModal.order.id}/rate`, {
          score: ratingForm.score,
          comment: ratingForm.comment
        });

        if (result.success) {
          toast(result.message, 'success');
          ratingModal.show = false;
          await loadData();
        } else {
          toast(result.message, 'error');
        }
      } catch (err) {
        toast('评价失败，请稍后重试', 'error');
      } finally {
        ratingSubmitting.value = false;
      }
    }

    async function addSkill() {
      if (!newSkill.value || !newSkill.value.trim()) {
        toast('请输入技能名称', 'error');
        return;
      }

      try {
        const result = await api.post(`/users/${CURRENT_USER_ID}/skills`, {
          skill: newSkill.value.trim()
        });

        if (result.success) {
          toast(result.message, 'success');
          newSkill.value = '';
          await loadData();
        } else {
          toast(result.message, 'error');
        }
      } catch (err) {
        toast('添加技能失败，请稍后重试', 'error');
      }
    }

    function quickAddSkill(tag) {
      newSkill.value = tag;
      addSkill();
    }

    async function deleteSkill(skillId) {
      try {
        const result = await api.delete(`/users/${CURRENT_USER_ID}/skills/${skillId}`);
        if (result.success) {
          toast(result.message, 'success');
          await loadData();
        } else {
          toast(result.message, 'error');
        }
      } catch (err) {
        toast('删除技能失败，请稍后重试', 'error');
      }
    }

    async function submitVerification() {
      if (!verificationForm.building_number || !verificationForm.unit_number || !verificationForm.room_number) {
        toast('请填写完整的门牌号信息', 'error');
        return;
      }

      verificationSubmitting.value = true;
      try {
        const result = await api.post(`/users/${CURRENT_USER_ID}/verification`, {
          building_number: verificationForm.building_number,
          unit_number: verificationForm.unit_number,
          room_number: verificationForm.room_number
        });

        if (result.success) {
          toast(result.message, 'success');
          await loadData();
        } else {
          toast(result.message, 'error');
        }
      } catch (err) {
        toast('认证失败，请稍后重试', 'error');
      } finally {
        verificationSubmitting.value = false;
      }
    }

    onMounted(() => {
      loadData();
    });

    watch(activeTab, () => {
      loadData();
    });

    return {
      loading,
      activeTab,
      currentUser,
      myDemands,
      orders,
      transactions,
      redemptions,
      userRatings,
      ratingModal,
      ratingForm,
      ratingSubmitting,
      skills,
      newSkill,
      popularSkills,
      myDonations,
      totalDonationAmount,
      verificationData,
      verificationForm,
      verificationSubmitting,
      tabs,
      getCategoryLabel,
      getStatusLabel,
      formatTime,
      getTransactionType,
      getTransactionIcon,
      getTransactionIconClass,
      getTransactionClass,
      getTransactionAmount,
      cancelOrder,
      completeOrder,
      showRatingModal,
      submitRating,
      addSkill,
      quickAddSkill,
      deleteSkill,
      submitVerification,
      CURRENT_USER_ID
    };
  }
};

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', component: HomePage },
    { path: '/profile', component: ProfilePage }
  ]
});

const App = {
  template: `
    <div id="app">
      <header class="header">
        <div class="header-content">
          <div class="logo">
            <span class="logo-icon">⏱️</span>
            <span class="logo-text">邻里互助时间银行</span>
          </div>
          <nav class="nav">
            <router-link to="/" exact-active-class="active" class="nav-link">
              <span>🏠</span> 首页
            </router-link>
            <router-link to="/profile" active-class="active" class="nav-link">
              <span>👤</span> 我的
            </router-link>
          </nav>
        </div>
      </header>
      
      <main class="main">
        <router-view></router-view>
      </main>

      <div v-if="toastState.show" class="toast" :class="toastState.type">
        {{ toastState.message }}
      </div>
    </div>
  `,
  setup() {
    const toastState = reactive({
      show: false,
      message: '',
      type: 'success'
    });

    let toastTimer = null;

    function showToast(message, type = 'success') {
      if (toastTimer) clearTimeout(toastTimer);
      toastState.message = message;
      toastState.type = type;
      toastState.show = true;
      toastTimer = setTimeout(() => {
        toastState.show = false;
      }, 3000);
    }

    provide(ToastKey, showToast);

    return {
      toastState
    };
  }
};

const app = createApp(App);
app.use(router);
app.mount('#app');

console.log('✓ 邻里互助时间银行 前端已加载');
