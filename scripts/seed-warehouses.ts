import { db } from '../src/lib/db'

// Seeds the default Warehouse locations used by the PIM inventory system.
// Run with: `bun run scripts/seed-warehouses.ts`
//
// Idempotent: existing warehouses with the same code are updated in place
// rather than recreated, so re-running the script is safe.

interface WarehouseSeed {
  name: string
  code: string
  address: string
  sortOrder: number
}

const WAREHOUSES: WarehouseSeed[] = [
  {
    name: 'Shuwaikh Showroom',
    code: 'SHOWROOM',
    address: 'Shuwaikh Industrial Area, Kuwait City, Kuwait',
    sortOrder: 0,
  },
  {
    name: 'Shuwaikh Basement',
    code: 'BASEMENT',
    address: 'Shuwaikh Industrial Area, Kuwait City, Kuwait',
    sortOrder: 1,
  },
  {
    name: 'Main Warehouse',
    code: 'MAIN',
    address: 'Shuwaikh Industrial Area, Kuwait City, Kuwait',
    sortOrder: 2,
  },
]

async function main() {
  console.log('Seeding warehouses…')
  let created = 0
  let updated = 0

  for (const w of WAREHOUSES) {
    const existing = await db.warehouse.findUnique({ where: { code: w.code } })
    if (existing) {
      await db.warehouse.update({
        where: { id: existing.id },
        data: {
          name: w.name,
          address: w.address,
          sortOrder: w.sortOrder,
        },
      })
      updated++
    } else {
      await db.warehouse.create({
        data: {
          name: w.name,
          code: w.code,
          address: w.address,
          isActive: true,
          sortOrder: w.sortOrder,
        },
      })
      created++
    }
  }

  const total = await db.warehouse.count()
  console.log(`Done. ${created} created, ${updated} updated. ${total} warehouse(s) in DB.`)
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(async () => {
    await db.$disconnect()
  })
