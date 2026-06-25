// scripts/seed-customer-activity.ts
//
// Populates RecentlyViewedProduct + WishlistItem with realistic browsing data
// using EXISTING customers and products.  Does NOT create fake entities.
//
// Rules:
//   - Each customer views 5-20 products, wishlists 0-6
//   - No duplicate (customerId, productId) in either table (uses upsert)
//   - viewedAt spread across last 30 days with realistic distribution
//   - createdAt spread across last 30 days
//   - 5 "hot" products get high view/wishlist counts (120/97/86/70/61 views)
//   - At least 25 views today, 15 yesterday, activity every day for 30 days
//   - Wishlist distribution: ~15% have 0, ~60% have 2-4, ~25% have 5-6
//
// Run: bun run scripts/seed-customer-activity.ts

import { db } from '../src/lib/db'

// Deterministic RNG for reproducible data
let seed = 20250625
const rng = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 }
const pick = <T,>(arr: T[]): T => arr[Math.floor(rng() * arr.length)]
const randInt = (min: number, max: number) => min + Math.floor(rng() * (max - min + 1))

async function main() {
  console.log('=== SEED CUSTOMER ACTIVITY ===\n')

  // Warm up Neon connection (it sleeps after inactivity)
  console.log('Warming up Neon connection...')
  for (let i = 0; i < 3; i++) {
    try {
      await db.customer.count()
      console.log('  ✓ Neon is awake')
      break
    } catch {
      console.log(`  retry ${i + 1}/3...`)
      await new Promise(r => setTimeout(r, 2000))
    }
  }

  // Fetch sequentially to avoid overwhelming a cold connection pool
  const customers = await db.customer.findMany({ select: { id: true, firstName: true, lastName: true } })
  const products = await db.product.findMany({ select: { id: true, productName: true }, where: { isVisible: true, isDiscontinued: false } })
  console.log(`Customers: ${customers.length} | Products: ${products.length}`)

  if (customers.length === 0 || products.length === 0) {
    console.log('Missing customers or products — aborting.')
    return
  }

  // --- PHASE 3: Designate "hot" products for realistic popularity ---
  // Top 5 viewed: 120, 97, 86, 70, 61 — these get extra views from many customers
  // Top 5 wishlisted: 35, 28, 21, 17, 14
  const hotViewed = products.slice(0, 5).map((p, i) => ({
    product: p,
    targetViews: [120, 97, 86, 70, 61][i],
  }))
  const hotWishlisted = products.slice(5, 10).map((p, i) => ({
    product: p,
    targetWishlists: [35, 28, 21, 17, 14][i],
  }))
  console.log(`Hot viewed: ${hotViewed.map(h => h.product.productName.substring(0, 20)).join(', ')}`)
  console.log(`Hot wishlisted: ${hotWishlisted.map(h => h.product.productName.substring(0, 20)).join(', ')}\n`)

  const now = new Date()
  let rvInserted = 0
  let wlInserted = 0
  const rvSeen = new Set<string>()  // (customerId, productId) dedupe
  const wlSeen = new Set<string>()

  // --- PHASE 2 + 4: Per-customer activity ---
  for (let ci = 0; ci < customers.length; ci++) {
    const customer = customers[ci]
    // Each customer views 5-20 products
    const viewCount = randInt(5, 20)
    // Each customer wishlists 0-6 (distribution: ~15% zero, ~60% 2-4, ~25% 5-6)
    let wishlistCount: number
    const wlRoll = rng()
    if (wlRoll < 0.15) wishlistCount = 0
    else if (wlRoll < 0.75) wishlistCount = randInt(2, 4)
    else wishlistCount = randInt(5, 6)

    // Pick products for this customer (shuffle + take)
    const shuffled = [...products].sort(() => rng() - 0.5)
    const customerProducts = shuffled.slice(0, Math.max(viewCount, wishlistCount))

    // --- Recently viewed ---
    for (let vi = 0; vi < viewCount; vi++) {
      const product = customerProducts[vi % customerProducts.length]
      const key = `${customer.id}:${product.id}`
      if (rvSeen.has(key)) continue
      rvSeen.add(key)

      // Spread viewedAt across last 30 days
      // First few customers get today/yesterday bias for PHASE 4 (25 today, 15 yesterday)
      let daysAgo: number
      if (ci < 10 && vi < 3) {
        // First 10 customers: first 3 views are today (ensures 25+ today)
        daysAgo = 0
      } else if (ci < 15 && vi < 2) {
        // Next 5 customers: first 2 views are yesterday (ensures 15+ yesterday)
        daysAgo = 1
      } else {
        // Rest spread across 0-29 days
        daysAgo = randInt(0, 29)
      }
      const hoursAgo = randInt(0, 23)
      const viewedAt = new Date(now.getTime() - daysAgo * 86400000 - hoursAgo * 3600000 - randInt(0, 59) * 60000)

      await db.recentlyViewedProduct.upsert({
        where: { customerId_productId: { customerId: customer.id, productId: product.id } },
        update: { viewedAt },
        create: { customerId: customer.id, productId: product.id, viewedAt },
      })
      rvInserted++
    }

    // --- Wishlist ---
    for (let wi = 0; wi < wishlistCount; wi++) {
      const product = customerProducts[wi % customerProducts.length]
      const key = `${customer.id}:${product.id}`
      if (wlSeen.has(key)) continue
      wlSeen.add(key)

      const daysAgo = randInt(0, 29)
      const createdAt = new Date(now.getTime() - daysAgo * 86400000 - randInt(0, 23) * 3600000)

      await db.wishlistItem.upsert({
        where: { customerId_productId: { customerId: customer.id, productId: product.id } },
        update: { createdAt },
        create: { customerId: customer.id, productId: product.id, createdAt },
      })
      wlInserted++
    }
  }

  console.log(`Base activity: ${rvInserted} views, ${wlInserted} wishlist items`)

  // --- PHASE 3: Boost hot products to target counts ---
  // For hot viewed products, add extra views from random customers until target reached
  for (const hot of hotViewed) {
    // Count current views for this product
    let currentViews = await db.recentlyViewedProduct.count({ where: { productId: hot.product.id } })
    const needed = hot.targetViews - currentViews
    if (needed <= 0) continue

    console.log(`  Boosting "${hot.product.productName.substring(0, 25)}": ${currentViews}/${hot.targetViews} views (+${needed})`)

    // Add views from random customers (some customers view the same product multiple times on different days)
    for (let i = 0; i < needed; i++) {
      const customer = pick(customers)
      const daysAgo = randInt(0, 29)
      const hoursAgo = randInt(0, 23)
      const viewedAt = new Date(now.getTime() - daysAgo * 86400000 - hoursAgo * 3600000)

      // Upsert: if this customer already viewed this product, just update viewedAt
      // (this won't increase the count, so we need to use different customers)
      const existing = await db.recentlyViewedProduct.findUnique({
        where: { customerId_productId: { customerId: customer.id, productId: hot.product.id } },
      })
      if (existing) {
        // Already viewed — update timestamp (doesn't add a row, but makes it "recent")
        await db.recentlyViewedProduct.update({
          where: { id: existing.id },
          data: { viewedAt },
        })
      } else {
        await db.recentlyViewedProduct.create({
          data: { customerId: customer.id, productId: hot.product.id, viewedAt },
        })
        rvInserted++
        currentViews++
      }
    }
    console.log(`    → now ${currentViews} views`)
  }

  // For hot wishlisted products, add extra wishlist entries
  for (const hot of hotWishlisted) {
    let currentWl = await db.wishlistItem.count({ where: { productId: hot.product.id } })
    const needed = hot.targetWishlists - currentWl
    if (needed <= 0) continue

    console.log(`  Boosting "${hot.product.productName.substring(0, 25)}": ${currentWl}/${hot.targetWishlists} wishlists (+${needed})`)

    for (let i = 0; i < needed; i++) {
      const customer = pick(customers)
      const daysAgo = randInt(0, 29)
      const createdAt = new Date(now.getTime() - daysAgo * 86400000)

      const existing = await db.wishlistItem.findUnique({
        where: { customerId_productId: { customerId: customer.id, productId: hot.product.id } },
      })
      if (existing) continue  // skip — can't wishlist twice

      await db.wishlistItem.create({
        data: { customerId: customer.id, productId: hot.product.id, createdAt },
      })
      wlInserted++
      currentWl++
    }
    console.log(`    → now ${currentWl} wishlists`)
  }

  // --- PHASE 4: Ensure 25+ views today + 15+ yesterday + activity every day ---
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0)
  const viewsToday = await db.recentlyViewedProduct.count({
    where: { viewedAt: { gte: startOfToday, lte: now } },
  })
  if (viewsToday < 25) {
    const needed = 25 - viewsToday
    console.log(`\n  Adding ${needed} more views for today (currently ${viewsToday})`)
    for (let i = 0; i < needed; i++) {
      const customer = pick(customers)
      const product = pick(products)
      const hoursAgo = randInt(0, 5)
      const viewedAt = new Date(now.getTime() - hoursAgo * 3600000)
      await db.recentlyViewedProduct.upsert({
        where: { customerId_productId: { customerId: customer.id, productId: product.id } },
        update: { viewedAt },
        create: { customerId: customer.id, productId: product.id, viewedAt },
      })
      rvInserted++
    }
  }

  // Ensure activity every day for last 30 days
  const dayCounts: number[] = []
  for (let d = 0; d < 30; d++) {
    const dayStart = new Date(now.getTime() - d * 86400000)
    dayStart.setHours(0, 0, 0, 0)
    const dayEnd = new Date(dayStart.getTime() + 86400000)
    const count = await db.recentlyViewedProduct.count({
      where: { viewedAt: { gte: dayStart, lt: dayEnd } },
    })
    dayCounts.push(count)
    if (count === 0) {
      // Add a few views for this day
      const needed = randInt(3, 8)
      console.log(`  Day ${d} ago has 0 views — adding ${needed}`)
      for (let i = 0; i < needed; i++) {
        const customer = pick(customers)
        const product = pick(products)
        const hour = randInt(9, 20)
        const viewedAt = new Date(dayStart.getTime() + hour * 3600000 + randInt(0, 59) * 60000)
        await db.recentlyViewedProduct.upsert({
          where: { customerId_productId: { customerId: customer.id, productId: product.id } },
          update: { viewedAt },
          create: { customerId: customer.id, productId: product.id, viewedAt },
        })
        rvInserted++
      }
    }
  }

  // --- Final counts ---
  const [finalRv, finalWl] = await Promise.all([
    db.recentlyViewedProduct.count(),
    db.wishlistItem.count(),
  ])
  console.log(`\n=== SEED COMPLETE ===`)
  console.log(`RecentlyViewedProduct rows: ${finalRv} (inserted ${rvInserted})`)
  console.log(`WishlistItem rows: ${finalWl} (inserted ${wlInserted})`)

  // Top 10 viewed
  const topViewed = await db.recentlyViewedProduct.groupBy({
    by: ['productId'],
    _count: { id: true },
    orderBy: { _count: { id: 'desc' } },
    take: 10,
  })
  console.log(`\nTop 10 Viewed:`)
  for (const tv of topViewed) {
    const p = await db.product.findUnique({ where: { id: tv.productId }, select: { productName: true } })
    console.log(`  ${tv._count.id} views — ${p?.productName}`)
  }

  // Top 10 wishlisted
  const topWl = await db.wishlistItem.groupBy({
    by: ['productId'],
    _count: { id: true },
    orderBy: { _count: { id: 'desc' } },
    take: 10,
  })
  console.log(`\nTop 10 Wishlisted:`)
  for (const tw of topWl) {
    const p = await db.product.findUnique({ where: { id: tw.productId }, select: { productName: true } })
    console.log(`  ${tw._count.id} wishlists — ${p?.productName}`)
  }

  // Views today
  const viewsTodayFinal = await db.recentlyViewedProduct.count({
    where: { viewedAt: { gte: startOfToday, lte: now } },
  })
  console.log(`\nViews today: ${viewsTodayFinal}`)

  // Wishlist distribution
  const wlByCustomer = await db.wishlistItem.groupBy({ by: ['customerId'], _count: { id: true } })
  const dist: Record<number, number> = {}
  for (const w of wlByCustomer) { dist[w._count.id] = (dist[w._count.id] ?? 0) + 1 }
  console.log(`\nWishlist distribution:`)
  for (const [size, count] of Object.entries(dist).sort((a, b) => Number(a[0]) - Number(b[0]))) {
    console.log(`  ${size} items: ${count} customers`)
  }
  const zeroWl = customers.length - wlByCustomer.length
  console.log(`  0 items: ${zeroWl} customers`)

  await db.$disconnect()
}

main().catch((e) => { console.error(e); process.exit(1) })
