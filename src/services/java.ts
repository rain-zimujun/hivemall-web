import md5 from 'blueimp-md5'
import type { CategoryDTO, MallService, Query } from '../domain'
import { simulatedPayment } from '../mode'

const tokenKey = 'hivemall.mall.access'
let token = ''
try {
  token = sessionStorage.getItem(tokenKey) || ''
} catch {}
export function setToken(value: string) {
  token = value
  try {
    if (value) sessionStorage.setItem(tokenKey, value)
    else sessionStorage.removeItem(tokenKey)
  } catch {}
}
export const authenticated = () => !!token
export class LoginRequired extends Error {
  constructor() {
    super('请登录后继续')
  }
}
export class UncertainResult extends Error {
  constructor() {
    super('暂时无法确认提交结果，请先查看我的订单，避免重复下单')
  }
}
export class BusinessError extends Error {}
type Result<T> = { resultCode: number; message: string; data: T }
function query(data: Query | Record<string, string | number | undefined>) {
  const params = new URLSearchParams()
  for (const [key, val] of Object.entries(data)) {
    if (val !== undefined && val !== '') params.set(key, String(val))
  }
  return '?' + params.toString()
}
// 只访问同源 Java 路径。HttpOnly 续签 Cookie 由浏览器管理。
export async function request<T>(path: string, method = 'GET', data?: unknown): Promise<T> {
  const sentToken = token
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (sentToken) headers.token = sentToken
  if (data) headers['Content-Type'] = 'application/json'
  let payload: Result<T>
  try {
    const response = await fetch('/api/v1' + path, {
      method,
      headers,
      body: data ? JSON.stringify(data) : undefined,
      credentials: 'same-origin',
      signal: AbortSignal.timeout(12000),
      cache: 'no-store',
    })
    const refreshed = response.headers.get('X-Access-Token')
    if (refreshed && sentToken === token) setToken(refreshed)
    if (response.status === 401) throw new LoginRequired()
    payload = await response.json()
    if (!response.ok && payload.resultCode === 200) throw Error()
    if (typeof payload?.resultCode !== 'number') throw Error()
  } catch (err) {
    if (err instanceof LoginRequired) {
      setToken('')
      throw err
    }
    if (path === '/saveOrder') throw new UncertainResult()
    throw new Error('无法连接 HiveMall 服务，请检查后端后重试')
  }
  if (
    payload.resultCode === 416 ||
    payload.resultCode === 419 ||
    /未登录|请.{0,3}登录|登录.{0,4}(失效|过期)|token.{0,4}(失效|过期)/i.test(payload.message)
  ) {
    if (sentToken === token) setToken('')
    throw new LoginRequired()
  }
  if (payload.resultCode !== 200) throw new BusinessError(payload.message || '操作失败，请稍后重试')
  return payload.data
}
const safeNo = (n: string) => '/order/' + encodeURIComponent(n)

export const java: MallService = {
  home: () => request('/index-infos'),
  async categories() {
    const rows = await request<CategoryDTO[]>('/categories')
    return (rows ?? []).map((c) => ({
      categoryId: c.categoryId,
      categoryName: c.categoryName,
      children: (c.secondLevelCategoryVOS ?? []).map((sub) => ({
        categoryId: sub.categoryId,
        categoryName: sub.categoryName,
        children: sub.thirdLevelCategoryVOS ?? [],
      })),
    }))
  },
  search: (q) => request('/search' + query(q)),
  product: (id) => request('/goods/detail/' + id),
  profile: () => request('/user/info'),
  async login(loginName, password) {
    // 与当前 MallUserLoginParam 兼容。注册端由服务器处理原始密码。
    const data = await request<{ accessToken: string }>('/user/login', 'POST', {
      loginName,
      passwordMd5: md5(password),
    })
    if (!data?.accessToken) throw Error('登录响应缺少凭证')
    setToken(data.accessToken)
  },
  register: (loginName, password) => request('/user/register', 'POST', { loginName, password }),
  async logout() {
    try {
      await request('/user/logout', 'POST')
    } finally {
      setToken('')
    }
  },
  cart: () => request('/shop-cart'),
  add: (goodsId, goodsCount) => request('/shop-cart', 'POST', { goodsId, goodsCount }),
  change: (cartItemId, goodsCount) => request('/shop-cart', 'PUT', { cartItemId, goodsCount }),
  remove: (id) => request('/shop-cart/' + id, 'DELETE'),
  settle: (ids) => request('/shop-cart/settle' + query({ cartItemIds: ids.join(',') })),
  addresses: () => request('/address'),
  saveAddress(address) {
    const {
      addressId,
      userName,
      userPhone,
      defaultFlag,
      provinceName,
      cityName,
      regionName,
      detailAddress,
    } = address
    const fields = { userName, userPhone, defaultFlag, provinceName, cityName, regionName, detailAddress }
    return addressId
      ? request('/address', 'PUT', { ...fields, addressId })
      : request('/address', 'POST', fields)
  },
  removeAddress: (id) => request('/address/' + id, 'DELETE'),
  async submit(cartItemIds, addressId) {
    const no = await request<string>('/saveOrder', 'POST', { cartItemIds, addressId })
    if (typeof no !== 'string' || !no.trim()) throw new UncertainResult()
    return no
  },
  orders: (pageNumber, status) => request('/order' + query({ pageNumber, status })),
  order: (no) => request(safeNo(no)),
  cancel: (no) => request(safeNo(no) + '/cancel', 'PUT'),
  finish: (no) => request(safeNo(no) + '/finish', 'PUT'),
  pay(orderNo, payType) {
    if (!simulatedPayment) throw Error('未开启模拟支付')
    return request('/paySuccess' + query({ orderNo, payType }))
  },
}
