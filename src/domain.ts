export type Product = {
  goodsId: number
  goodsName: string
  goodsIntro?: string
  goodsCoverImg: string
  goodsCarouselList?: string[]
  goodsDetailContent?: string
  sellingPrice: number
  originalPrice?: number
  tag?: string
  categoryId?: number
}

export type Category = { categoryId: number; categoryName: string; children?: Category[] }
export type CategoryDTO = Category & {
  secondLevelCategoryVOS?: Array<Category & { thirdLevelCategoryVOS?: Category[] }>
}
export interface Home {
  hotGoodses: Product[]
  newGoodses: Product[]
  recommendGoodses: Product[]
  carousels?: Array<{ carouselUrl: string; redirectUrl: string }>
}
export type Section = 'recommended' | 'new' | 'hot'
export const sections: Record<Section, keyof Omit<Home, 'carousels'>> = {
  recommended: 'recommendGoodses',
  new: 'newGoodses',
  hot: 'hotGoodses',
}
export const sectionNames = { recommended: '为你推荐', new: '新品上架', hot: '人气热卖' }
export type Page<T> = {
  totalCount: number
  currPage: number
  totalPage: number
  pageSize: number
  list: T[]
}
export type Query = { keyword?: string; goodsCategoryId?: number; orderBy?: string; pageNumber?: number }
export type User = { nickName: string; loginName: string; introduceSign?: string }
export type Item = Pick<Product, 'goodsId' | 'goodsName' | 'goodsCoverImg' | 'sellingPrice'> & {
  goodsCount: number
}
export type CartItem = Item & { cartItemId: number }
export type Address = {
  addressId: number
  userName: string
  userPhone: string
  defaultFlag: number
  provinceName: string
  cityName: string
  regionName: string
  detailAddress: string
}
export type Order = {
  orderNo: string
  orderStatus: number
  totalPrice: number
  createTime: string
  newBeeMallOrderItemVOS: Item[]
  payTypeString?: string
  payTime?: string
}
export const statuses: Record<number, string> = {
  0: '待支付',
  1: '已支付',
  2: '配货完成',
  3: '出库成功',
  4: '交易成功',
  '-1': '手动关闭',
  '-2': '超时关闭',
  '-3': '商家关闭',
}
export function statusText(code: number) {
  return statuses[code] || '暂时无法确认'
}
export function formatPrice(price: number) {
  return Number(price).toLocaleString('zh-CN', {
    minimumFractionDigits: price % 1 ? 2 : 0,
    maximumFractionDigits: 2,
  })
}
export function total(items: Item[]) {
  return (
    items.reduce((sum, item) => sum + Math.round(Number(item.sellingPrice) * 100) * item.goodsCount, 0) /
    100
  )
}
export function addressText(a: Address) {
  return [a.provinceName, a.cityName, a.regionName, a.detailAddress].filter(Boolean).join(' ')
}
export function masked(value = '') {
  return value.replace(/^(\d{3})\d{4}(\d{4})$/, '$1****$2')
}
export function distinct(items: Product[]) {
  return Array.from(new Map(items.map((p) => [p.goodsId, p])).values())
}
export function validCount(count: number) {
  if (!Number.isInteger(count) || count < 1 || count > 5) throw new Error('每种商品限购 1 至 5 件')
}
export type MallService = {
  home(): Promise<Home>
  categories(): Promise<Category[]>
  search(q: Query): Promise<Page<Product>>
  product(id: number): Promise<Product>
  profile(): Promise<User>
  login(loginName: string, password: string): Promise<void>
  register(loginName: string, password: string): Promise<void>
  logout(): Promise<void>
  cart(): Promise<CartItem[]>
  add(goodsId: number, goodsCount: number): Promise<void>
  change(cartItemId: number, goodsCount: number): Promise<void>
  remove(cartItemId: number): Promise<void>
  settle(cartItemIds: number[]): Promise<CartItem[]>
  addresses(): Promise<Address[]>
  saveAddress(address: Address): Promise<void>
  removeAddress(id: number): Promise<void>
  submit(cartItemIds: number[], addressId: number): Promise<string>
  orders(page: number, status?: number): Promise<Page<Order>>
  order(orderNo: string): Promise<Order>
  cancel(orderNo: string): Promise<void>
  finish(orderNo: string): Promise<void>
  pay(orderNo: string, payType: number): Promise<void>
}
