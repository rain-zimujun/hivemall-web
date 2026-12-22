import { test, expect } from '@playwright/test'

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

test('真实触屏滑动可以更换主推图，且不会误入详情', async ({ page }) => {
  await page.goto('/')
  const hero = page.locator('.hero')
  await expect(hero).toBeVisible()
  const bounds = await hero.boundingBox()
  if (!bounds) throw new Error('未找到轮播图')
  const y = bounds.y + bounds.height / 2
  const client = await page.context().newCDPSession(page)
  const swipe = async (xs: number[]) => {
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: xs[0], y }] })
    for (const x of xs.slice(1)) {
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] })
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  await swipe([320, 260, 207, 150, 65])
  await expect(hero.locator('h1')).toHaveText('定格好时光')
  await swipe([62, 130, 210, 275, 310])
  await expect(hero.locator('h1')).toHaveText('静享好声音')
  await hero.getByText('立即选购').tap()
  await expect(page.locator('h1')).toContainText('Studio Pro')
})
