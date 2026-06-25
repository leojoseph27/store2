// scripts/seed-customer-activity-fast.ts
// Optimized version — builds all data in memory, then bulk-inserts with createMany.
import { db } from '../src/lib/db'

let seed = 20250625
const rng = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 }
const pick = <T,>(arr: T[]): T => arr[Math.floor(rng() * arr.length)]
const randInt = (min: number, max: number) => min + Math.floor(rng() * (max - min + 1))

async function main() {
  console.log('=== FAST SEED CUSTOMER ACTIVITY ===\n')

  // Warm up
  for (let i = 0; i < 5; i++) {
    try { await db.customer.count(); console.log('Neon awake'); break } catch { await new Promise(r => setTimeout(r, 3000)) }
  }

  const customers = await db.customer.findMany({ select: { id: true } })
  const products = await db.product.findMany({ select: { id: true }, where: { isVisible: true, isDiscontinued: false } })
  console.log(`Customers: ${customers.length} | Products: ${products.length}`)

  const now = new Date()
  const rvRows: { customerId: string; productId: string; viewedAt: Date }[] = []
  const wlRows: { customerId: string; productId: string; createdAt: Date }[] = []
  const rvSeen = new Set<string>()
  const wlSeen = new Set<string>()

  // Hot products
  const hotViewed = products.slice(0, 5)
  const hotViewTargets = [120, 97, 86, 70, 61]
  const hotWl = products.slice(5, 10)
  const hotWlTargets = [35, 28, 21, 17, 14]

  // Per-customer activity
  for (let ci = 0; ci < customers.length; ci++) {
    const customer = customers[ci]
    const viewCount = randInt(5, 20)
    let wishlistCount: number
    const roll = rng()
    if (roll < 0.15) wishlistCount = 0
    else if (roll < 0.75) wishlistCount = randInt(2, 4)
    else wishlistCount = randInt(5, 6)

    const shuffled = [...products].sort(() => rng() - 0.5).slice(0, Math.max(viewCount, wishlistCount))

    for (let vi = 0; vi < viewCount; vi++) {
      const product = shuffled[vi % shuffled.length]
      const key = `${customer.id}:${product.id}`
      if (rvSeen.has(key)) continue
      rvSeen.add(key)
      let daysAgo: number
      if (ci < 10 && vi < 3) daysAgo = 0
      else if (ci < 15 && vi < 2) daysAgo = 1
      else daysAgo = randInt(0, 29)
      const viewedAt = new Date(now.getTime() - daysAgo * 86400000 - randInt(0, 23) * 3600000 - randInt(0, 59) * 60000)
      rvRows.push({ customerId: customer.id, productId: product.id, viewedAt })
    }

    for (let wi = 0; wi < wishlistCount; wi++) {
      const product = shuffled[wi % shuffled.length]
      const key = `${customer.id}:${product.id}`
      if (wlSeen.has(key)) continue
      wlSeen.add(key)
      const createdAt = new Date(now.getTime() - randInt(0, 29) * 86400000 - randInt(0, 23) * 3600000)
      wlRows.push({ customerId: customer.id, productId: product.id, createdAt })
    }
  }

  console.log(`Base: ${rvRows.length} views, ${wlRows.length} wishlist`)

  // Boost hot viewed products
  for (let hi = 0; hi < hotViewed.length; hi++) {
    const product = hotViewed[hi]
    const target = hotViewTargets[hi]
    // Count how many customers already view this product
    const existing = rvRows.filter(r => r.productId === product.id).length
    const needed = Math.max(0, target - existing)
    for (let i = 0; i < needed; i++) {
      const customer = pick(customers)
      const key = `${customer.id}:${product.id}`
      if (rvSeen.has(key)) continue
      rvSeen.add(key)
      rvRows.push({ customerId: customer.id, productId: product.id, viewedAt: new Date(now.getTime() - randInt(0, 29) * 86400000) })
    }
  }

  // Boost hot wishlisted products
  for (let hi = 0; hi < hotWl.length; hi++) {
    const product = hotWl[hi]
    const target = hotWlTargets[hi]
    const existing = wlRows.filter(w => w.productId === product.id).length
    const needed = Math.max(0, target - existing)
    for (let i = 0; i < needed; i++) {
      const customer = pick(customers)
      const key = `${customer.id}:${product.id}`
      if (wlSeen.has(key)) continue
      wlSeen.add(key)
      wlRows.push({ customerId: customer.id, productId: product.id, createdAt: new Date(now.getTime() - randInt(0, 29) * 86400000) })
    }
  }

  // Ensure 25+ views today
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0)
  const todayViews = rvRows.filter(r => r.viewedAt >= startOfToday).length
  if (todayViews < 25) {
    const needed = 25 - todayViews
    for (let i = 0; i < needed; i++) {
      const customer = pick(customers)
      const product = pick(products)
      const key = `${customer.id}:${product.id}`
      if (rvSeen.has(key)) continue
      rvSeen.add(key)
      rvRows.push({ customerId: customer.id, productId: product.id, viewedAt: new Date(now.getTime() - randInt(0, 5) * 3600000) })
    }
  }

  // Ensure activity every day for 30 days
  for (let d = 0; d < 30; d++) {
    const dayStart = new Date(now.getTime() - d * 86400000); dayStart.setHours(0, 0, 0, 0)
    const dayEnd = new Date(dayStart.getTime() + 86400000)
    const dayViews = rvRows.filter(r => r.viewedAt >= dayStart && r.viewedAt < dayEnd).length
    if (dayViews === 0) {
      const needed = randInt(3, 8)
      for (let i = 0; i < needed; i++) {
        const customer = pick(customers)
        const product = pick(products)
        const key = `${customer.id}:${product.id}`
        if (rvSeen.has(key)) continue
        rvSeen.add(key)
        rvRows.push({ customerId: customer.id, productId: product.id, viewedAt: new Date(dayStart.getTime() + randInt(9, 20) * 3600000) })
      }
    }
  }

  console.log(`Final: ${rvRows.length} views, ${wlRows.length} wishlist items`)

  // Clear existing + bulk insert
  console.log('Clearing existing activity data...')
  await db.recentlyViewedProduct.deleteMany()
  await db.wishlistItem.deleteMany()

  console.log('Bulk inserting recently viewed...')
  // Insert in batches of 100 to avoid query size limits
  for (let i = 0; i < rvRows.length; i += 100) {
    await db.recentlyViewedProduct.createMany({ data: rvRows.slice(i, i + 100), skipDuplicates: true })
  }

  console.log('Bulk inserting wishlist...')
  for (let i = 0; i < wlRows.length; i += 100) {
    await db.wishlistItem.createMany({ data: wlRows.slice(i, i + 100), skipDuplicates: true })
  }

  // Report
  const [finalRv, finalWl] = await Promise.all([db.recentlyViewedProduct.count(), db.wishlistItem.count()])
  console.log(`\n=== DONE ===`)
  console.log(`RecentlyViewedProduct: ${finalRv}`)
  console.log(`WishlistItem: ${finalWl}`)

  // Top 10 viewed
  const topViewed = await db.recentlyViewedProduct.groupBy({ by: ['productId'], _count: { id: true }, orderBy: { _count: { id: 'desc' } }, take: 10 })
  console.log(`\nTop 10 Viewed:`)
  for (const tv of topViewed) {
    const p = await db.product.findUnique({ where: { id: tv.productId }, select: { productName: true } })
    console.log(`  ${tv._count.id} views — ${p?.productName}`)
  }

  // Top 10 wishlisted
  const topWl = await db.wishlistItem.groupBy({ by: ['productId'], _count: { id: true }, orderBy: { _count: { id: 'desc' } }, take: 10 })
  console.log(`\nTop 10 Wishlisted:`)
  for (const tw of topWl) {
    const p = await db.product.findUnique({ where: { id: tw.productId }, select: { productName: true } })
    console.log(`  ${tw._count.id} wishlists — ${p?.productName}`)
  }

  const viewsToday = await db.recentlyViewedProduct.count({ where: { viewedAt: { gte: startOfToday, lte: now } } })
  console.log(`\nViews today: ${viewsToday}`)

  await db.$disconnect()
}

main().catch((e) => { console.error(e); process.exit(1) })
