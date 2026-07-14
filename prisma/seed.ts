// Demo user for local dev — `npx prisma db seed` (also runs automatically
// after `prisma migrate dev` since it's registered below).
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const user = await prisma.user.upsert({
    where: { id: 'demo-user' },
    update: {},
    create: {
      id: 'demo-user',
      name: 'Demo User',
      email: 'demo@example.com',
    },
  });
  console.log(`Seeded user: ${user.name} (${user.id})`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
