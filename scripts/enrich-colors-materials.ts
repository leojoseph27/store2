// Enrich existing products with realistic colors + materials so the advanced
// filters on the Products page have data to filter on.
//
// Run with: bun run scripts/enrich-colors-materials.ts

import { db } from '../src/lib/db'

// Map product name keywords → plausible colors + materials.
// This is intentionally simple — it keys off the product name to decide what
// colors/materials make sense for that item.
function inferColors(name: string): string[] {
  const n = name.toLowerCase()
  const colors: string[] = []
  if (n.includes('silver') || n.includes('steel') || n.includes('stainless')) colors.push('Silver')
  if (n.includes('black')) colors.push('Black')
  if (n.includes('white')) colors.push('White')
  if (n.includes('red')) colors.push('Red')
  if (n.includes('wood') || n.includes('wooden')) colors.push('Brown')
  if (n.includes('ceramic') || n.includes('cream')) colors.push('Cream')
  if (colors.length === 0) {
    // Default: give every product at least one plausible color based on category.
    if (n.includes('basket') || n.includes('trolley') || n.includes('shelf')) colors.push('Black', 'Red')
    else if (n.includes('freezer') || n.includes('chiller') || n.includes('cooler')) colors.push('White', 'Silver')
    else if (n.includes('rack') || n.includes('pallet') || n.includes('trolley') && n.includes('platform')) colors.push('Silver', 'Black')
    else colors.push('Silver')
  }
  return Array.from(new Set(colors)).slice(0, 3)
}

function inferMaterials(name: string): string[] {
  const n = name.toLowerCase()
  const mats: string[] = []
  if (n.includes('stainless') || n.includes('steel')) mats.push('Steel')
  if (n.includes('wood') || n.includes('wooden')) mats.push('Wood')
  if (n.includes('plastic') || n.includes('basket') || n.includes('container')) mats.push('Plastic')
  if (n.includes('glass')) mats.push('Glass')
  if (n.includes('aluminium') || n.includes('aluminum')) mats.push('Aluminium')
  if (n.includes('ceramic')) mats.push('Ceramic')
  if (n.includes('fabric') || n.includes('cloth')) mats.push('Fabric')
  if (mats.length === 0) {
    if (n.includes('freezer') || n.includes('chiller') || n.includes('cooler') || n.includes('maker')) mats.push('Steel', 'Plastic')
    else if (n.includes('rack') || n.includes('shelv') || n.includes('pallet') || n.includes('mezzanine') || n.includes('decking')) mats.push('Steel')
    else if (n.includes('trolley') || n.includes('counter') || n.includes('scale') || n.includes('conveyor')) mats.push('Steel', 'Plastic')
    else mats.push('Steel')
  }
  return Array.from(new Set(mats)).slice(0, 3)
}

async function main() {
  const products = await db.product.findMany({ select: { id: true, productName: true } })
  console.log(`Enriching ${products.length} products with colors + materials...`)

  let enriched = 0
  for (const p of products) {
    const colors = inferColors(p.productName)
    const materials = inferMaterials(p.productName)

    // Clear existing + create new.
    await db.productColor.deleteMany({ where: { productId: p.id } })
    await db.productMaterial.deleteMany({ where: { productId: p.id } })

    if (colors.length > 0) {
      await db.productColor.createMany({
        data: colors.map((color) => ({ productId: p.id, color })),
      })
    }
    if (materials.length > 0) {
      await db.productMaterial.createMany({
        data: materials.map((material) => ({ productId: p.id, material })),
      })
    }
    enriched++
    if (enriched % 10 === 0) console.log(`  ...${enriched}/${products.length}`)
  }

  // Summary
  const [colorCount, materialCount] = await Promise.all([
    db.productColor.count(),
    db.productMaterial.count(),
  ])
  console.log('')
  console.log(`Enriched ${enriched} products.`)
  console.log(`Total ProductColor rows: ${colorCount}`)
  console.log(`Total ProductMaterial rows: ${materialCount}`)

  // Show distinct values
  const colorGroups = await db.productColor.groupBy({ by: ['color'], _count: { _all: true }, orderBy: { _count: { color: 'desc' } } })
  console.log('Distinct colors:')
  for (const c of colorGroups) console.log(`  ${c.color}: ${c._count._all}`)

  const matGroups = await db.productMaterial.groupBy({ by: ['material'], _count: { _all: true }, orderBy: { _count: { material: 'desc' } } })
  console.log('Distinct materials:')
  for (const m of matGroups) console.log(`  ${m.material}: ${m._count._all}`)

  await db.$disconnect()
}

main().catch((e) => {
  console.error('Enrich failed:', e)
  process.exit(1)
})
