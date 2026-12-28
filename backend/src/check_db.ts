import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  const users = await prisma.utilisateur.findMany();
  console.log("Users:", users.map(u => ({ id: u.id_utilisateur, username: u.nom_utilisateur, email: u.email })));
  
  const lots = await prisma.lotProduit.findMany();
  console.log("Lots:", lots);
  
  pool.end();
}

main().catch(err => {
  console.error(err);
  pool.end();
});
