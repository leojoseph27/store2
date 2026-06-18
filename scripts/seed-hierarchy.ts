 
import { db } from '../src/lib/db'
import { slugify } from '../src/lib/slug'

// Seeds the default Department → Category hierarchy and assigns every
// existing product to a sensible default category so the hierarchy is
// populated from day one.  Run with: `bun run scripts/seed-hierarchy.ts`

interface DeptSeed {
  name: string
  description: string
  categories: { name: string; description: string }[]
}

const HIERARCHY: DeptSeed[] = [
  {
    name: 'Houseware',
    description: 'Everyday household products including cleaning, home & outdoor, and kitchenware.',
    categories: [
      { name: 'Cleaning Tools', description: 'Mops, brooms, brushes, sponges and cleaning accessories.' },
      { name: 'Home & Outdoor', description: 'Home decor, outdoor living and general household items.' },
      { name: 'Kitchenware', description: 'Cookware, cutlery, bakeware and kitchen utensils.' },
    ],
  },
  {
    name: 'Supermarket Equipment',
    description: 'Equipment for retail and supermarket operations.',
    categories: [
      { name: 'Cooling Appliances', description: 'Commercial fridges, freezers and chillers.' },
      { name: 'Trolleys & Baskets', description: 'Shopping trolleys, hand baskets and utility carts.' },
      { name: 'Shelves & Stands', description: 'Gondola shelving, display stands and racks.' },
      { name: 'Checkout Solutions', description: 'POS counters, checkout counters and queue management.' },
      { name: 'Accessories', description: 'Pricing guns, shelf labels and supermarket accessories.' },
    ],
  },
  {
    name: 'Warehouse Equipment',
    description: 'Material handling and storage equipment for warehouses.',
    categories: [
      { name: 'Trolleys & Baskets', description: 'Platform trolleys, stock-picking carts and baskets.' },
      { name: 'Forklifts & Pallets', description: 'Forklifts, pallet jacks, plastic and wooden pallets.' },
      { name: 'Heavy Duty Racking', description: 'Pallet racking, shelving systems and mezzanine structures.' },
    ],
  },
]

// Map seeded product names → a default category.  Products not listed here
// fall back to Houseware > Kitchenware (since the original seed is all
// kitchenware).  This keeps the hierarchy populated without manual edits.
const PRODUCT_CATEGORY: Record<string, string> = {
  'Stainless Steel Chef Knife 8"': 'Kitchenware',
  'Non-stick Frying Pan 28cm': 'Kitchenware',
  'Borosilicate Glass Measuring Jug 1L': 'Kitchenware',
  'Ceramic Dinner Set 16 Pieces': 'Kitchenware',
  'Commercial Blender 2L': 'Kitchenware',
  'Wooden Cutting Board Set': 'Kitchenware',
  'Stainless Steel Water Bottle 750ml': 'Kitchenware',
  'Silicone Baking Mat Set 3pc': 'Kitchenware',
  'Cast Iron Skillet 10 inch': 'Kitchenware',
  'Digital Kitchen Scale 5kg': 'Kitchenware',
  'Plastic Food Container Set 10pc': 'Kitchenware',
  'Espresso Machine 15 Bar': 'Kitchenware',
}

async function main() {
  console.log('Seeding department → category hierarchy…')
  await db.category.deleteMany()
  await db.department.deleteMany()

  const deptSlugs = new Set<string>()
  for (let di = 0; di < HIERARCHY.length; di++) {
    const d = HIERARCHY[di]
    const dept = await db.department.create({
      data: {
        name: d.name,
        slug: slugify(d.name),
        description: d.description,
        isActive: true,
        sortOrder: di,
      },
    })
    deptSlugs.add(dept.slug)
    const catSlugs = new Set<string>()
    for (let ci = 0; ci < d.categories.length; ci++) {
      const c = d.categories[ci]
      await db.category.create({
        data: {
          departmentId: dept.id,
          name: c.name,
          slug: slugify(c.name),
          description: c.description,
          isActive: true,
          sortOrder: ci,
        },
      })
      catSlugs.add(slugify(c.name))
    }
  }

  // Assign products to Houseware > Kitchenware by default (all seed products
  // are kitchenware).  Operators can re-assign via the editor or bulk move.
  const houseware = await db.department.findUnique({ where: { slug: 'houseware' } })
  const kitchenware = await db.category.findFirst({
    where: { departmentId: houseware!.id, slug: 'kitchenware' },
  })

  const products = await db.product.findMany()
  for (const p of products) {
    const targetCatName = PRODUCT_CATEGORY[p.productName] ?? 'Kitchenware'
    const cat = await db.category.findFirst({
      where: { departmentId: houseware!.id, name: targetCatName },
    })
    await db.product.update({
      where: { id: p.id },
      data: {
        departmentId: houseware!.id,
        categoryId: (cat ?? kitchenware)!.id,
      },
    })
  }

  console.log(`Done. ${HIERARCHY.length} departments, ${HIERARCHY.reduce((a, d) => a + d.categories.length, 0)} categories, ${products.length} products assigned.`)
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(async () => {
    await db.$disconnect()
  })
