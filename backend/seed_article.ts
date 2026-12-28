import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    let user = await prisma.utilisateur.findFirst({
      where: {
        nom_utilisateur: 'cedric'
      }
    });

    if (!user) {
       user = await prisma.utilisateur.findFirst();
    }

    if (!user) {
      console.log('Aucun utilisateur trouvé en base !');
      return;
    }

    // Update the user to have the name Cedric Elie and role Expert to match the article
    await prisma.utilisateur.update({
      where: { id_utilisateur: user.id_utilisateur },
      data: {
        nom: 'Elie',
        prenom: 'Cedric',
        type_acteur: 'Expert'
      }
    });

    const article = await prisma.articleBlog.create({
      data: {
        id_utilisateur: user.id_utilisateur,
        titre: 'Bienvenue sur AgriPartners : La Révolution Agricole Connectée',
        contenu: `AgriPartners est bien plus qu'une simple plateforme ; c'est un écosystème conçu pour transformer le paysage agricole en connectant directement tous les acteurs de la chaîne de valeur.

De l'agriculteur au consommateur final, en passant par les coopératives, les grossistes, et les experts agronomes, AgriPartners facilite les échanges, garantit la transparence des prix et assure la qualité des produits.

Comment ça marche ?
1. Producteurs : Vous publiez vos lots de récolte directement sur notre plateforme. Plus besoin d'intermédiaires qui rognent sur vos marges. Vous fixez votre prix, et vous avez accès à un marché bien plus vaste.
2. Acheteurs (Grossistes, Transformateurs, Détaillants) : Vous avez une visibilité en temps réel sur les stocks disponibles dans votre région. Vous pouvez faire des offres d'achat (Bids) et planifier vos approvisionnements en toute sérénité.
3. Experts Agronomes : Notre rôle est de garantir la qualité. Nous auditons les lots agricoles, les certifions "Premium Label", et rédigeons des articles pour partager les meilleures pratiques agronomiques.

L'objectif ultime d'AgriPartners est de bâtir une communauté de confiance où chaque acteur est valorisé équitablement. Rejoignez-nous pour construire ensemble l'agriculture de demain !`,
        statut_article: 'Publié'
      }
    });

    console.log('✅ Article créé avec succès ! ID:', article.id_article);
  } catch (error) {
    console.error('Erreur :', error);
  } finally {
    await prisma.$disconnect();
    process.exit(0);
  }
}

main();
