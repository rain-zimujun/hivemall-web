import type { Address, CartItem, Item, MallService, Order, Page, Product } from '../domain'
import { total, validCount } from '../domain'

const categories = [
  '手机数码',
  '电脑办公',
  '影音娱乐',
  '智能穿戴',
  '家用电器',
  '家居生活',
  '运动户外',
  '服饰箱包',
].map((categoryName, index) => ({ categoryName, categoryId: index + 1 }))
// 每张本地图片是一幅 3×3 商品图集。序号仅用于示例数据，和 Java 商品主键无关。
const catalog: Array<[string, string, number, number, number, string, string]> = [
  [
    'Nova 15 Pro 智能手机',
    '冰川蓝 · 256GB',
    4999,
    5499,
    1,
    '热卖',
    '轻盈的金属机身搭配细腻的蓝色磨砂背板。三摄组合覆盖广角、人像与远景，在不同光线下记录日常。',
  ],
  [
    'Focal X100 复古相机',
    '银黑色 · 定焦镜头',
    6299,
    6699,
    1,
    '新品',
    '经典旁轴造型，保留手动拨盘和舒适的蒙皮握感。小巧定焦镜头适合街拍与旅行。',
  ],
  [
    'Mellow 蘑菇氛围灯',
    '日落橙 · 三档调光',
    239,
    299,
    6,
    '新品',
    '圆润的搪瓷灯罩将暖光洒在桌面上。轻触底座可切换三档亮度，适合放在床头和阅读角。',
  ],
  [
    'Pulse S 智能运动手表',
    '活力橙 · 46 mm',
    899,
    1099,
    4,
    '热卖',
    '轻巧的表身搭配透气编织表带，抬腕查看运动记录和日程提醒。可切换多种运动模式。',
  ],
  [
    'Stride 复古休闲跑鞋',
    '燕麦白拼松绿 · 42 码',
    469,
    599,
    7,
    '',
    '网眼鞋面搭配柔软翻毛材质，轻量中底缓冲每一步。经典低帮版型，适合日常散步和通勤。',
  ],
  [
    'HIVE Studio Pro 无线降噪耳机',
    '暖沙白 · 头戴式',
    1299,
    1599,
    3,
    '新品',
    '柔软织物耳垫，贴合耳廓。主动降噪与通透模式随心切换，兼顾专注工作和城市通勤。配备旅行收纳包与 USB-C 充电线。',
  ],
  [
    'AirBook 14 轻薄笔记本',
    '银白色 · 16GB + 512GB',
    5199,
    5799,
    2,
    '',
    '轻量化铝合金机身，14 英寸高清屏幕与全尺寸键盘，适合随身办公和旅行。',
  ],
  [
    'Brunch 双槽烤面包机',
    '薄荷绿 · 复古系列',
    359,
    429,
    5,
    '新品',
    '两片独立宽槽，旋转调节烘烤程度。抽拉式接屑盘方便清理，清晨轻松准备一份热早餐。',
  ],
  [
    'Forma 头层牛皮托特包',
    '焦糖棕 · 中号',
    799,
    899,
    8,
    '',
    '细致的荔枝纹皮革和加固手柄，搭配宽阔开口。内袋收纳钥匙和随身小物。',
  ],
  [
    'Key75 无线机械键盘',
    '奶油白 · 轻音轴',
    399,
    459,
    2,
    '热卖',
    '紧凑布局为鼠标留出更多空间。双色键帽配亮黄色点缀，兼顾输入手感与桌面美感。',
  ],
  [
    'Tone 便携蓝牙音箱',
    '奶油白 · 编织网面',
    599,
    699,
    3,
    '',
    '复古旋钮和细密编织面料，配以柔软提手。午后的阳台、周末的草地，随处都有音乐。',
  ],
  [
    'Loop 轻盈智能手环',
    '浅藤紫 · 运动版',
    229,
    269,
    4,
    '新品',
    '圆弧形表盘和亲肤表带，让日常佩戴更加自在。可查看步数、提醒和活动记录。',
  ],
  [
    'Koma 手冲电热壶',
    '象牙白 · 800 ml',
    369,
    429,
    5,
    '',
    '修长壶嘴带来平稳水流，握柄贴合手掌。为居家手冲咖啡设计。',
  ],
  [
    'Cove 单人休闲沙发',
    '苔藓绿 · 绒面',
    1599,
    1799,
    6,
    '',
    '包裹式靠背搭配厚实坐垫，为起居室留出一个柔软的阅读角。',
  ],
  [
    'Trail 城市通勤双肩包',
    '深海蓝 · 22 L',
    389,
    459,
    8,
    '热卖',
    '分层收纳，宽肩带分散重量。内置电脑隔层，适合日常通勤和两日短途出行。',
  ],
  [
    'Court 室内外训练篮球',
    '赤陶红 · 7 号球',
    169,
    199,
    7,
    '',
    '细密颗粒表面带来扎实握感，适合周末球场训练。',
  ],
  [
    'Snap Mini 一次成像相机',
    '樱花粉 · 即拍即得',
    629,
    699,
    1,
    '新品',
    '按下快门，获得可以拿在手里的旅行回忆。轻巧机身搭配近摄模式，相纸需另购。',
  ],
  [
    'Loom 绞花针织衫',
    '燕麦色 · M 码',
    329,
    399,
    8,
    '',
    '松软纱线编织出立体纹理，罗纹收口与圆领版型，适合秋冬叠穿。',
  ],
]
const items: Product[] = catalog.map(
  ([goodsName, goodsIntro, sellingPrice, originalPrice, categoryId, tag, goodsDetailContent], i) => ({
    goodsId: i + 1,
    goodsName,
    goodsIntro,
    sellingPrice,
    originalPrice,
    categoryId,
    tag,
    goodsDetailContent,
    goodsCoverImg: 'sample:' + i,
  }),
)
function get(id: number) {
  const p = items.find((p) => p.goodsId === id)
  if (!p) throw Error('没有找到这件商品')
  return p
}
const pick = (...ids: number[]) => ids.map(get)
function line(id: number, goodsCount = 1): Item {
  const { goodsId, goodsName, goodsCoverImg, sellingPrice } = get(id)
  return { goodsId, goodsName, goodsCoverImg, sellingPrice, goodsCount }
}
function date(offset = 0) {
  const now = new Date(Date.now() - offset * 86400000)
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 19)
    .replace('T', ' ')
}
function makeOrder(no: string, status: number, days: number, lines: Item[]): Order {
  return {
    orderNo: no,
    orderStatus: status,
    totalPrice: total(lines),
    createTime: date(days),
    newBeeMallOrderItemVOS: lines,
  }
}
type DemoData = { cart: CartItem[]; orders: Order[]; addresses: Address[] }
const seed = (): DemoData => ({
  cart: [
    { cartItemId: 101, ...line(10) },
    { cartItemId: 102, ...line(3) },
  ],
  orders: [
    makeOrder('HM260821301625', 3, 1, [line(6)]),
    makeOrder('HM260819105038', 1, 2, [line(2), line(9)]),
    makeOrder('HM260813200017', 4, 8, [line(11)]),
  ],
  addresses: [
    {
      addressId: 100,
      userName: '小禾',
      userPhone: '13800000000',
      defaultFlag: 1,
      provinceName: '浙江省',
      cityName: '杭州市',
      regionName: '西湖区',
      detailAddress: '蜂巢路 8 号体验中心（示例）',
    },
  ],
})
function page<T>(list: T[], current = 1, pageSize = 20): Page<T> {
  const start = (current - 1) * pageSize
  return {
    currPage: current,
    totalPage: Math.ceil(list.length / pageSize),
    totalCount: list.length,
    pageSize,
    list: list.slice(start, start + pageSize),
  }
}
export const demoKey = 'hivemall.sample.v1'
function read(): DemoData {
  try {
    const raw = sessionStorage.getItem(demoKey)
    if (raw) return JSON.parse(raw)
  } catch {
    /* 不允许浏览器存储时使用内存 */
  }
  return seed()
}
export function createDemo(): MallService {
  const db = read()
  function save() {
    try {
      sessionStorage.setItem(demoKey, JSON.stringify(db))
    } catch {
      /* 当前标签页仍可继续体验 */
    }
  }
  function findOrder(orderNo: string) {
    const o = db.orders.find((o) => o.orderNo === orderNo)
    if (!o) throw Error('没有找到该订单，请返回订单列表查看')
    return o
  }
  function update(orderNo: string, valid: number[], status: number) {
    const o = findOrder(orderNo)
    if (!valid.includes(o.orderStatus)) throw Error('订单状态已经变化，请刷新后重试')
    o.orderStatus = status
    save()
  }
  function settle(ids: number[]) {
    const list = db.cart.filter((i) => ids.includes(i.cartItemId))
    if (!list.length || list.length !== ids.length) throw Error('购物车已变化，请重新选择')
    return list
  }
  return {
    async home() {
      return {
        recommendGoodses: pick(1, 2, 5, 4, 11, 6, 3, 7, 9, 8, 17, 10, 15, 12, 14, 13, 18, 16),
        newGoodses: pick(6, 17, 8, 2, 12, 3, 7, 10),
        hotGoodses: pick(4, 1, 11, 5, 15, 10, 6, 9),
      }
    },
    async categories() {
      return categories
    },
    async search({ goodsCategoryId, keyword = '', orderBy, pageNumber }) {
      const words = keyword.toLowerCase().trim().split(/\s+/)
      const found = items.filter(
        (p) =>
          (!goodsCategoryId || p.categoryId === goodsCategoryId) &&
          words.every((word) =>
            [p.goodsName, p.goodsIntro, p.tag, categories[p.categoryId! - 1].categoryName]
              .join(' ')
              .toLowerCase()
              .includes(word),
          ),
      )
      if (orderBy === 'new') found.reverse()
      if (orderBy === 'price') found.sort((a, b) => a.sellingPrice - b.sellingPrice)
      return page(found, pageNumber)
    },
    async product(id) {
      return get(id)
    },
    async profile() {
      return { nickName: '小禾', loginName: '13800000000', introduceSign: 'HiveMall 体验账号' }
    },
    async login() {},
    async register() {
      throw Error('体验模式无需注册')
    },
    async logout() {},
    async cart() {
      return db.cart.map((i) => ({ ...i }))
    },
    async add(goodsId, goodsCount) {
      validCount(goodsCount)
      if (db.cart.some((i) => i.goodsId === goodsId)) throw Error('商品已在购物车，可直接修改数量')
      db.cart.unshift({ ...line(goodsId, goodsCount), cartItemId: Date.now() })
      save()
    },
    async change(id, count) {
      validCount(count)
      const item = db.cart.find((i) => i.cartItemId === id)
      if (!item) throw Error('购物项不存在')
      item.goodsCount = count
      save()
    },
    async remove(id) {
      db.cart = db.cart.filter((i) => i.cartItemId !== id)
      save()
    },
    async settle(ids) {
      return settle(ids).map((i) => ({ ...i }))
    },
    async addresses() {
      return db.addresses.map((a) => ({ ...a }))
    },
    async saveAddress(address) {
      const next = { ...address, addressId: address.addressId || Date.now() }
      if (next.defaultFlag) db.addresses.forEach((a) => (a.defaultFlag = 0))
      db.addresses = [next, ...db.addresses.filter((a) => a.addressId !== next.addressId)]
      save()
    },
    async removeAddress(id) {
      db.addresses = db.addresses.filter((a) => a.addressId !== id)
      save()
    },
    async submit(ids, addressId) {
      if (!db.addresses.some((a) => a.addressId === addressId)) throw Error('请选择收货地址')
      const no = 'HM' + Date.now()
      db.orders.unshift(
        makeOrder(
          no,
          0,
          0,
          settle(ids).map(({ cartItemId, ...item }) => item),
        ),
      )
      db.cart = db.cart.filter((i) => !ids.includes(i.cartItemId))
      save()
      return no
    },
    async orders(current, status) {
      return page(
        db.orders.filter((o) => status === undefined || status === o.orderStatus).map((o) => ({ ...o })),
        current,
        10,
      )
    },
    async order(no) {
      return { ...findOrder(no) }
    },
    async cancel(no) {
      update(no, [0, 1, 2, 3], -1)
    },
    async finish(no) {
      update(no, [3], 4)
    },
    async pay(no) {
      update(no, [0], 1)
    },
  }
}
