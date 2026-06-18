import { db } from '../src/lib/db'

// Seeds the default Supplier records used by the PIM procurement module.
// Run with: `bun run scripts/seed-suppliers.ts`
//
// Idempotent: existing suppliers with the same name are updated in place
// rather than recreated, so re-running the script is safe.

interface SupplierSeed {
  name: string
  contactPerson: string
  phone: string
  email: string
  website?: string
  address?: string
  country: string
  notes?: string
}

const SUPPLIERS: SupplierSeed[] = [
  {
    name: 'Al Jazeera Trading Co',
    contactPerson: 'Ahmed Hassan',
    phone: '+965 2222 3333',
    email: 'info@aljazeera-trading.com',
    website: 'https://www.aljazeera-trading.com',
    address: 'Block 4, Shuwaikh Industrial Area, Kuwait City, Kuwait',
    country: 'Kuwait',
    notes: 'Preferred local distributor for kitchenware. Net-30 payment terms.',
  },
  {
    name: 'Global Kitchen Supplies',
    contactPerson: 'John Smith',
    phone: '+86 755 1234 5678',
    email: 'sales@globalkitchen.cn',
    website: 'https://www.globalkitchen.cn',
    address: 'Building 18, Bao\u2019an District, Shenzhen, Guangdong, China',
    country: 'China',
    notes: 'Direct importer of stainless steel cookware. MOQ 500 pcs per SKU.',
  },
  {
    name: 'Euro Housewares Ltd',
    contactPerson: 'Marie Dubois',
    phone: '+33 1 4234 5678',
    email: 'contact@eurohousewares.fr',
    website: 'https://www.eurohousewares.fr',
    address: '24 Rue du Commerce, 75015 Paris, France',
    country: 'France',
    notes: 'Premium European housewares. Lead time 6\u20138 weeks.',
  },
]

async function main() {
  console.log('Seeding suppliers…')
  let created = 0
  let updated = 0

  for (const s of SUPPLIERS) {
    const existing = await db.supplier.findUnique({ where: { name: s.name } })
    if (existing) {
      await db.supplier.update({
        where: { id: existing.id },
        data: {
          contactPerson: s.contactPerson,
          phone: s.phone,
          email: s.email,
          website: s.website ?? null,
          address: s.address ?? null,
          country: s.country,
          notes: s.notes ?? null,
          isActive: true,
        },
      })
      updated++
    } else {
      await db.supplier.create({
        data: {
          name: s.name,
          contactPerson: s.contactPerson,
          phone: s.phone,
          email: s.email,
          website: s.website ?? null,
          address: s.address ?? null,
          country: s.country,
          notes: s.notes ?? null,
          isActive: true,
        },
      })
      created++
    }
  }

  const total = await db.supplier.count()
  console.log(`Done. ${created} created, ${updated} updated. ${total} supplier(s) in DB.`)
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(async () => {
    await db.$disconnect()
  })
