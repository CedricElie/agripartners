import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function run() {
  const htmlContent = `
    <h2>L'Objectif d'AgriPartners</h2>
    <p>La mission principale d'AgriPartners est de connecter tous les acteurs du monde agricole afin de faciliter l'échange d'informations et d'opportunités. En tant qu'outil B2B (Business-to-Business) dédié au secteur agricole, notre plateforme se concentre sur les services apportés aux acteurs, en collectant des données et en les redistribuant sous forme d'informations précieuses.</p>
    
    <h3>La Chaîne de Valeur Agricole</h3>
    <p>AgriPartners intervient à chaque étape de la chaîne de valeur :<br>
    <strong>Agriculteur &gt; Transporteur &gt; Magasinier &gt; Grossiste &gt; Détaillant &gt; Consommateur Final</strong></p>

    <hr>

    <h3>1. Les Agriculteurs</h3>
    <ul>
      <li><strong>Valeur ajoutée :</strong> Accès aux meilleures pratiques agricoles, informations pour améliorer les rendements, et accès direct aux loueurs de terres.</li>
      <li><strong>Connexion :</strong> Mise en relation directe avec les magasiniers, les transporteurs pour l'acheminement des produits, ainsi que les détaillants et consommateurs.</li>
    </ul>

    <h3>2. Les Transporteurs</h3>
    <ul>
      <li><strong>Valeur ajoutée :</strong> Optimisation des trajets et réduction des temps d'inactivité.</li>
      <li><strong>Connexion :</strong> Mise en relation avec tous les acteurs ayant besoin de transporter des marchandises d'un point A à un point B.</li>
    </ul>

    <h3>3. Les Magasiniers</h3>
    <ul>
      <li><strong>Valeur ajoutée :</strong> Visibilité sur l'emplacement et la capacité de stockage de leurs entrepôts.</li>
      <li><strong>Connexion :</strong> Mise en contact avec les agriculteurs, les transporteurs et tous ceux qui nécessitent des services de stockage ou de conditionnement.</li>
    </ul>

    <h3>4. Les Grossistes</h3>
    <ul>
      <li><strong>Valeur ajoutée :</strong> Accès aux tendances du marché, aux prix en temps réel et aux meilleures offres qualitatives et quantitatives.</li>
      <li><strong>Connexion :</strong> Facilitation de l'acquisition via les agriculteurs, du transport via les transporteurs, et de la vente vers les détaillants.</li>
    </ul>

    <h3>5. Les Détaillants</h3>
    <ul>
      <li><strong>Valeur ajoutée :</strong> Possibilité de présenter leurs produits sur un marché plus vaste et accès aux meilleures offres des fournisseurs locaux.</li>
      <li><strong>Connexion :</strong> Lien direct avec les grossistes pour l'approvisionnement, les transporteurs pour la logistique, et les consommateurs pour la vente.</li>
    </ul>

    <h3>6. Les Consommateurs Finaux</h3>
    <ul>
      <li><strong>Valeur ajoutée :</strong> Accès aux meilleures opportunités de produits agricoles et aux tendances du marché.</li>
      <li><strong>Connexion :</strong> Mise en relation directe avec leurs revendeurs favoris.</li>
    </ul>

    <hr>

    <h3>Les Facilitateurs (Enablers)</h3>
    <p>La plateforme soutient également des acteurs clés qui accompagnent la chaîne de valeur :</p>
    <ul>
      <li><strong>Ingénieurs Agronomes :</strong> Offrent des conseils et un suivi de qualité aux agriculteurs.</li>
      <li><strong>Boutiques Agricoles :</strong> Fournissent les intrants (semences, engrais, pesticides) nécessaires à la culture.</li>
      <li><strong>Passionnés :</strong> Trouvent les informations essentielles pour se lancer dans l'agriculture.</li>
      <li><strong>Propriétaires Fonciers :</strong> Proposent des terres à la location ou à la vente pour les exploitants.</li>
    </ul>
    
    <p><em>Rejoignez AgriPartners et participez à la révolution de l'écosystème agricole !</em></p>
  `;

  try {
    const article = await prisma.articleBlog.findFirst({
      where: { titre: { contains: "Bienvenue sur AgriPartners" } }
    });
    
    if (article) {
      await prisma.articleBlog.update({
        where: { id_article: article.id_article },
        data: { contenu: htmlContent }
      });
      console.log("Article mis à jour avec succès !");
    } else {
      console.log("Article introuvable.");
    }
  } catch(e) {
    console.error(e);
  } finally {
    await prisma.$disconnect();
  }
}

run();
