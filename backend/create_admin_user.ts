import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';

dotenv.config();

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    // Check if admin user already exists
    let adminUser = await prisma.utilisateur.findFirst({
      where: {
        nom_utilisateur: 'admin'
      }
    });

    if (adminUser) {
      console.log('✓ Admin user already exists');
      console.log(`  Username: ${adminUser.nom_utilisateur}`);
      console.log(`  Email: ${adminUser.email}`);
      console.log(`  Is Admin: ${adminUser.is_admin}`);
      
      if (!adminUser.is_admin) {
        // Update to set as admin if not already
        await prisma.utilisateur.update({
          where: { id_utilisateur: adminUser.id_utilisateur },
          data: { is_admin: true }
        });
        console.log('  ✓ Updated to admin status');
      }
    } else {
      // Hash the default password
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash('admin123', salt);

      // Create admin user
      adminUser = await prisma.utilisateur.create({
        data: {
          nom: 'Administrateur',
          prenom: 'System',
          nom_utilisateur: 'admin',
          email: 'admin@agripartners.com',
          telephone: '+237699000000',
          mot_de_passe: hashedPassword,
          type_acteur: 'Administrateur',
          localite: 'Yaoundé',
          statut_compte: 'Complet',
          is_admin: true,
          solde_portefeuille: 0.0
        }
      });

      console.log('✓ Admin user created successfully!');
      console.log(`  Username: ${adminUser.nom_utilisateur}`);
      console.log(`  Email: ${adminUser.email}`);
      console.log(`  Temporary Password: admin123`);
      console.log('  ⚠️  IMPORTANT: Change this password after first login!');
    }

    console.log('\n✓ Admin user setup complete!');
  } catch (error) {
    console.error('Error creating admin user:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
    process.exit(0);
  }
}

main();
