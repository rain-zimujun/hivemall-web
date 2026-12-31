import { createApp } from 'vue'
import { createRouter, createWebHashHistory } from 'vue-router'
import App from './App.vue'
import Home from './pages/Home.vue'
import Browse from './pages/Browse.vue'
import Detail from './pages/Detail.vue'
import Bag from './pages/Bag.vue'
import Orders from './pages/Orders.vue'
import Account from './pages/Account.vue'
import Desk from './pages/Desk.vue'
import { demo } from './mode'
import './styles/base.css'
import './styles/home.css'
import './styles/shop.css'
import './styles/support.css'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', component: Home, meta: { title: '商城首页' } },
    { path: '/browse', component: Browse, meta: { title: '全部商品' } },
    { path: '/favorites', component: Browse, meta: { title: '我的收藏' } },
    { path: '/goods/:id(\\d+)', component: Detail, meta: { title: '商品详情' } },
    { path: '/cart', component: Bag, meta: { title: '购物车', member: true } },
    { path: '/checkout', component: Bag, meta: { title: '确认订单', member: true } },
    { path: '/orders/:no?', component: Orders, meta: { title: '我的订单', member: true } },
    { path: '/account', component: Account, meta: { title: '个人中心', member: true } },
    { path: '/admin', redirect: '/admin/voice' },
    {
      path: '/admin/voice',
      component: () => import('./pages/VoiceAdmin.vue'),
      meta: { title: '语音客服 · 管理后台', admin: true },
    },
    ...(demo ? [{ path: '/desk', component: Desk, meta: { title: '演示坐席工作台' } }] : []),
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior(_to, _from, savedPosition) {
    return savedPosition || { top: 0 }
  },
})
router.afterEach((to) => {
  document.title = String(to.meta.title) + ' · HiveMall'
})
createApp(App).use(router).mount('#app')
