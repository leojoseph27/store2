 
import { db } from '../src/lib/db'
import { hashPassword } from '../src/lib/auth'

// Seeds a default super-admin user so the platform is accessible on first run.
// Run with: `bun run scripts/seed-admin.ts`
//
// Credentials:
//   email: admin@pim.local
//   password: Pim@Admin2025!

async function main() {
  const email = 'admin@pim.local'
  const password = 'Pim@Admin2025!'
  const existing = await db.user.findUnique({ where: { email } })
  if (existing) {
    console.log(`Admin user already exists: ${email}`)
    return
  }
  const hash = await hashPassword(password)
  await db.user.create({
    data: {
      firstName: 'System',
      lastName: 'Administrator',
      email,
      phone: null,
      role: 'super-admin',
      passwordHash: hash,
      isActive: true,
    },
  })
  console.log(`Created super-admin user:`)
  console.log(`  email: ${email}`)
  console.log(`  password: ${password}`)
  console.log(`  ⚠️  Change this password immediately after first login.`)
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(async () => {
    await db.$disconnect()
  })
