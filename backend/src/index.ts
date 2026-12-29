import express from 'express';
import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import cors from 'cors';
import dotenv from 'dotenv';
import { PrismaClient, Prisma } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { registerNetworkRoutes } from './network';
import { registerCooperativeRoutes } from './cooperatives';

dotenv.config();

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

// Configuration de l'adaptateur PostgreSQL pour Prisma 7 (anti-erreur P1012)
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });
const PORT = process.env.PORT || 5000;

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// ============================================================================
// HEALTH & STATUS ENDPOINT
// ============================================================================
app.get('/api/status', async (_req, res) => {
  try {
    // Basic test of PostgreSQL connection using a simple raw query
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      status: 'OK',
      message: 'AgriPartners API is online and fully operational',
      timestamp: new Date(),
      database: 'Connected (PostgreSQL)',
      environment: process.env.NODE_ENV || 'development'
    });
  } catch (error) {
    res.status(500).json({
      status: 'ERROR',
      message: 'AgriPartners API is online but Database connection failed',
      timestamp: new Date(),
      database: 'Disconnected',
      error: error instanceof Error ? error.message : String(error)
    });
  }
});

// ============================================================================
// AUTHENTICATION ENDPOINTS (POSTGRES PERSISTENCE)
// ============================================================================
const JWT_SECRET: string = (() => {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET environment variable is required');
  }
  return process.env.JWT_SECRET;
})();

app.post('/api/auth/register', async (req, res) => {
  try {
    const { nom, prenom, nom_utilisateur, email, telephone, mot_de_passe, type_acteur, localite } = req.body;

    if (!nom || !prenom || !nom_utilisateur || !email || !telephone || !mot_de_passe || !type_acteur) {
      return res.status(400).json({ error: 'Tous les champs obligatoires doivent être renseignés.' });
    }

    // Rule 3: A cooperative is an organization made of member users, not a standalone user role
    if (String(type_acteur).trim() === 'Coopérative') {
      return res.status(400).json({
        error: "Une coopérative est une organisation regroupant des membres : inscrivez-vous avec votre profil individuel (ex. Agriculteur, Grossiste) puis créez ou rejoignez une coopérative dans l'espace Coopératives."
      });
    }

    // Hasher le mot de passe
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(mot_de_passe, salt);

    // Créer l'utilisateur en base PostgreSQL
    const newUser = await prisma.utilisateur.create({
      data: {
        nom,
        prenom,
        nom_utilisateur,
        email,
        telephone,
        mot_de_passe: hashedPassword,
        type_acteur,
        localite: localite || 'Yaoundé',
        solde_portefeuille: 0.0,
        statut_compte: 'Complet'
      }
    });

    // Signer le Token JWT
    const token = jwt.sign(
      { id_utilisateur: newUser.id_utilisateur, type_acteur: newUser.type_acteur, is_admin: newUser.is_admin },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    return res.status(201).json({
      token,
      user: {
        id_utilisateur: newUser.id_utilisateur,
        nom: newUser.nom,
        prenom: newUser.prenom,
        nom_utilisateur: newUser.nom_utilisateur,
        email: newUser.email,
        telephone: newUser.telephone,
        type_acteur: newUser.type_acteur,
        is_admin: newUser.is_admin,
        localite: newUser.localite,
        solde_portefeuille: newUser.solde_portefeuille
      }
    });
  } catch (error: any) {
    console.error('Error during registration:', error);
    // Gérer les contraintes d'unicité
    if (error.code === 'P2002') {
      const target = error.meta?.target?.[0] || 'champ';
      const duplicateValue = req.body[target] || 'cette donnée';
      return res.status(400).json({ error: `La valeur saisie pour le ${target} (en doublon : ${duplicateValue}) est déjà utilisée par un autre compte.` });
    }
    return res.status(500).json({ error: 'Erreur lors de l\'enregistrement de l\'utilisateur.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { emailOrUsername, mot_de_passe } = req.body;

    if (!emailOrUsername || !mot_de_passe) {
      return res.status(400).json({ error: 'Veuillez saisir votre identifiant (email/username) et mot de passe.' });
    }

    // Rechercher l'utilisateur dans PostgreSQL
    const user = await prisma.utilisateur.findFirst({
      where: {
        OR: [
          { email: emailOrUsername },
          { nom_utilisateur: emailOrUsername }
        ]
      }
    });

    if (!user) {
      return res.status(404).json({ error: 'Identifiants invalides (utilisateur non trouvé).' });
    }

    // Vérifier le mot de passe
    const isMatch = await bcrypt.compare(mot_de_passe, user.mot_de_passe);
    if (!isMatch) {
      return res.status(400).json({ error: 'Identifiants invalides (mot de passe incorrect).' });
    }

    // Signer le Token JWT
    const token = jwt.sign(
      { id_utilisateur: user.id_utilisateur, type_acteur: user.type_acteur, is_admin: user.is_admin },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    return res.json({
      token,
      user: {
        id_utilisateur: user.id_utilisateur,
        nom: user.nom,
        prenom: user.prenom,
        nom_utilisateur: user.nom_utilisateur,
        email: user.email,
        telephone: user.telephone,
        type_acteur: user.type_acteur,
        is_admin: user.is_admin,
        localite: user.localite,
        solde_portefeuille: user.solde_portefeuille
      }
    });
  } catch (error) {
    console.error('Error during login:', error);
    return res.status(500).json({ error: 'Erreur lors de la connexion.' });
  }
});

app.get('/api/auth/me', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Accès refusé. Token manquant.' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET) as { id_utilisateur: string };

    const user = await prisma.utilisateur.findUnique({
      where: { id_utilisateur: decoded.id_utilisateur }
    });

    if (!user) {
      return res.status(404).json({ error: 'Utilisateur non trouvé.' });
    }

    return res.json({
      id_utilisateur: user.id_utilisateur,
      nom: user.nom,
      prenom: user.prenom,
      nom_utilisateur: user.nom_utilisateur,
      email: user.email,
      telephone: user.telephone,
      type_acteur: user.type_acteur,
      is_admin: user.is_admin,
      localite: user.localite,
      bio_professionnelle: user.bio_professionnelle,
      specialites: user.specialites,
      visible_annuaire: user.visible_annuaire,
      solde_portefeuille: user.solde_portefeuille
    });
  } catch (error) {
    return res.status(401).json({ error: 'Token invalide ou expiré.' });
  }
});

// ============================================================================
// LOTS ENDPOINTS (POSTGRES PERSISTENCE)
// ============================================================================
app.get('/api/lots', async (req, res) => {
  try {
    const lots = await prisma.lotProduit.findMany({
      where: {
        statut_lot: 'Disponible',
        OR: [
          { id_cooperative: null },
          { statut_validation_coop: 'Approuvé' }
        ]
      },
      include: {
        photos: true,
        cooperative: {
          select: { id_cooperative: true, nom_cooperative: true, localisation_siege: true }
        },
        apports: {
          where: { statut_validation: 'Validé' },
          include: {
            membre: {
              select: { id_utilisateur: true, prenom: true, nom: true, localite: true }
            }
          },
          orderBy: { date_apport: 'asc' }
        },
        proprietaire: {
          select: {
            id_utilisateur: true,
            nom: true,
            prenom: true,
            nom_utilisateur: true,
            email: true,
            telephone: true,
            type_acteur: true,
            localite: true,
            adhesions: {
              where: { statut_adhesion: 'Actif' },
              include: {
                cooperative: {
                  select: { id_cooperative: true, nom_cooperative: true }
                }
              }
            }
          }
        },
        bids: {
          include: {
            acheteur: {
              select: {
                nom: true,
                prenom: true,
                telephone: true,
                type_acteur: true
              }
            }
          }
        }
      },
      orderBy: {
        date_recolte: 'desc'
      }
    });

    // Map database fields to front-end camelCase expected names or leave as-is if frontend maps them.
    // Let's return the structured DB response that mapped directly.
    return res.json(lots);
  } catch (error) {
    console.error('Error fetching lots:', error);
    return res.status(500).json({ error: 'Erreur lors de la récupération des lots.' });
  }
});

app.post('/api/lots', async (req, res) => {
  try {
    const { variete, date_recolte, quantite_disponible, unite_mesure, prix_unitaire, devise, type_lot, description, vente_au_detail, photos } = req.body;

    const authHeader = req.headers.authorization;
    let userId = req.body.id_utilisateur;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      try {
        const decoded = jwt.verify(token, JWT_SECRET) as { id_utilisateur: string };
        userId = decoded.id_utilisateur;
      } catch (err) {
        // Ignore
      }
    }

    if (!userId) {
      return res.status(401).json({ error: 'Accès refusé. Authentification requise pour publier un lot.' });
    }

    // Rule 3: Prevent legacy Coopérative accounts from publishing orphaned standalone lots (id_cooperative = NULL)
    const publisher = await prisma.utilisateur.findUnique({
      where: { id_utilisateur: userId },
      select: { type_acteur: true }
    });
    if (publisher?.type_acteur === 'Coopérative') {
      return res.status(403).json({
        error: "Un compte Coopérative ne peut pas publier un lot isolé. Utilisez l'espace Coopératives (/cooperatives) pour publier et valider des lots collectifs."
      });
    }

    if (!variete || !quantite_disponible || !prix_unitaire || !unite_mesure || !devise || !type_lot) {
      return res.status(400).json({ error: 'Tous les champs obligatoires doivent être renseignés.' });
    }

    const qr_code_unique = `AGP-QR-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    const newLot = await prisma.lotProduit.create({
      data: {
        id_utilisateur: userId,
        variete,
        date_recolte: date_recolte ? new Date(date_recolte) : null,
        quantite_disponible: parseFloat(quantite_disponible),
        unite_mesure,
        prix_unitaire: parseFloat(prix_unitaire),
        devise,
        type_lot,
        description: description || '',
        vente_au_detail: vente_au_detail === true || vente_au_detail === 'true',
        qr_code_unique,
        localisation_stock_latitude: 4.051056,
        localisation_stock_longitude: 9.767868,
        photos: photos && Array.isArray(photos) ? {
          create: photos.map((url: string) => ({ chemin_url: url }))
        } : undefined
      },
      include: {
        photos: true
      }
    });

    return res.status(201).json(newLot);
  } catch (error) {
    console.error('Error creating lot:', error);
    return res.status(500).json({ error: 'Erreur lors de la publication du lot.' });
  }
});

app.put('/api/lots/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { variete, date_recolte, quantite_disponible, unite_mesure, prix_unitaire, devise, type_lot, description, vente_au_detail, photos } = req.body;

    const authHeader = req.headers.authorization;
    let userId: string | null = null;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      try {
        const decoded = jwt.verify(token, JWT_SECRET) as { id_utilisateur: string };
        userId = decoded.id_utilisateur;
      } catch (err) {
        // Ignore
      }
    }

    const existingLot = await prisma.lotProduit.findUnique({
      where: { id_lot: id }
    });

    if (!existingLot) {
      return res.status(404).json({ error: 'Lot introuvable.' });
    }

    if (userId && existingLot.id_utilisateur !== userId) {
      return res.status(403).json({ error: 'Accès refusé. Vous n\'êtes pas le propriétaire de ce lot.' });
    }

    if (photos && Array.isArray(photos)) {
      await prisma.photoProduit.deleteMany({
        where: { id_lot: id }
      });
    }

    const updatedLot = await prisma.lotProduit.update({
      where: { id_lot: id },
      data: {
        variete,
        date_recolte: date_recolte ? new Date(date_recolte) : null,
        quantite_disponible: quantite_disponible !== undefined ? parseFloat(quantite_disponible) : undefined,
        unite_mesure,
        prix_unitaire: prix_unitaire !== undefined ? parseFloat(prix_unitaire) : undefined,
        devise,
        type_lot,
        description: description || '',
        vente_au_detail: vente_au_detail === true || vente_au_detail === 'true',
        photos: photos && Array.isArray(photos) ? {
          create: photos.map((url: string) => ({ chemin_url: url }))
        } : undefined
      },
      include: {
        photos: true
      }
    });

    return res.json(updatedLot);
  } catch (error) {
    console.error('Error updating lot:', error);
    return res.status(500).json({ error: 'Erreur lors de la modification du lot.' });
  }
});

app.delete('/api/lots/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const authHeader = req.headers.authorization;
    let userId: string | null = null;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      try {
        const decoded = jwt.verify(token, JWT_SECRET) as { id_utilisateur: string };
        userId = decoded.id_utilisateur;
      } catch (err) {
        // Ignore
      }
    }

    const existingLot = await prisma.lotProduit.findUnique({
      where: { id_lot: id }
    });

    if (!existingLot) {
      return res.status(404).json({ error: 'Lot introuvable.' });
    }

    if (userId && existingLot.id_utilisateur !== userId) {
      return res.status(403).json({ error: 'Accès refusé. Vous n\'êtes pas le propriétaire de ce lot.' });
    }

    await prisma.lotProduit.delete({
      where: { id_lot: id }
    });

    return res.json({ message: 'Lot supprimé avec succès.' });
  } catch (error) {
    console.error('Error deleting lot:', error);
    return res.status(500).json({ error: 'Erreur lors de la suppression du lot.' });
  }
});

// ============================================================================
// BIDS (Offres d'achat)
// ============================================================================
const authenticateToken = (req: any, res: any, next: any) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Accès refusé. Token manquant.' });
  try {
    const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] }) as { id_utilisateur: string, type_acteur: string, is_admin: boolean };
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(403).json({ error: 'Token invalide ou expiré.' });
  }
};

async function getCoopManagerIds(cooperativeId: string | null | undefined): Promise<string[]> {
  if (!cooperativeId) return [];
  const managers = await prisma.adherer.findMany({
    where: {
      id_cooperative: cooperativeId,
      statut_adhesion: 'Actif',
      role_coop: { in: ['Admin', 'Gestionnaire'] }
    },
    select: { id_utilisateur: true }
  });
  return managers.map((m) => m.id_utilisateur);
}

async function canManageLot(
  userId: string,
  lot: { id_utilisateur: string; id_cooperative?: string | null },
  isAdminFlag?: boolean
): Promise<boolean> {
  if (isAdminFlag === true || lot.id_utilisateur === userId) return true;
  if (!lot.id_cooperative) return false;
  const membership = await prisma.adherer.findUnique({
    where: { id_utilisateur_id_cooperative: { id_utilisateur: userId, id_cooperative: lot.id_cooperative } },
    select: { statut_adhesion: true, role_coop: true }
  });
  return (
    membership?.statut_adhesion === 'Actif' &&
    (membership.role_coop === 'Admin' || membership.role_coop === 'Gestionnaire')
  );
}

app.post('/api/bids', authenticateToken, async (req, res) => {
  try {
    const { id_lot, prix_offert, quantite_proposee, devise } = req.body;
    const userId = (req as any).user.id_utilisateur;

    if (!id_lot || !prix_offert) {
      return res.status(400).json({ error: 'id_lot et prix_offert sont requis.' });
    }

    const lot = await prisma.lotProduit.findUnique({
      where: { id_lot },
      include: { cooperative: { select: { nom_cooperative: true } } }
    });

    if (!lot) {
      return res.status(404).json({ error: 'Lot introuvable.' });
    }

    const qty = quantite_proposee ? parseFloat(String(quantite_proposee)) : parseFloat(String(lot.quantite_disponible));
    if (qty <= 0 || qty > parseFloat(String(lot.quantite_disponible))) {
      return res.status(400).json({ error: `La quantité doit être entre 1 et ${lot.quantite_disponible}.` });
    }

    const newBid = await prisma.bid.create({
      data: {
        id_lot,
        id_acheteur: userId,
        quantite_proposee: qty,
        prix_unitaire_propose: prix_offert,
        devise: devise || lot.devise || 'FCFA',
        statut_bid: 'En attente'
      }
    });

    await prisma.lotProduit.update({
      where: { id_lot },
      data: { nombre_bids_ouverts: { increment: 1 } }
    });

    // Notify seller AND cooperative bureau managers (if pooled cooperative lot)
    const coopManagerIds = await getCoopManagerIds(lot.id_cooperative);
    const sellerTargets = Array.from(new Set([lot.id_utilisateur, ...coopManagerIds])).filter((uid) => uid !== userId);
    if (sellerTargets.length > 0) {
      const buyer = await prisma.utilisateur.findUnique({
        where: { id_utilisateur: userId },
        select: { prenom: true, nom: true }
      });
      const buyerName = buyer ? `${buyer.prenom} ${buyer.nom}` : 'Un acheteur';
      const coopSuffix = lot.cooperative ? ` (Lot collectif ${lot.cooperative.nom_cooperative})` : '';
      await Promise.all(
        sellerTargets.map((targetId) =>
          createAndPushNotification({
            id_utilisateur: targetId,
            titre: lot.cooperative ? 'Nouvelle offre — Lot coopératif' : 'Nouvelle offre reçue (Bid)',
            message: `${buyerName} propose ${prix_offert} ${devise || lot.devise || 'FCFA'} (${qty} ${lot.unite_mesure}) pour ${lot.variete}${coopSuffix}.`,
            type: 'BID_NEW',
            lien_redirection: `/?bid=${newBid.id_bid}`,
            wsPayload: { id_bid: newBid.id_bid }
          })
        )
      );
    }

    return res.status(201).json(newBid);
  } catch (error) {
    console.error('Error creating bid:', error);
    return res.status(500).json({ error: 'Erreur lors de la création de l\'offre.' });
  }
});

// Récupérer les offres soumises par l'acheteur connecté (Mes Offres)
app.get('/api/bids/my', authenticateToken, async (req, res) => {
  try {
    const userId = (req as any).user.id_utilisateur;
    const bids = await prisma.bid.findMany({
      where: { id_acheteur: userId },
      include: {
        lot: {
          include: {
            proprietaire: {
              select: { nom: true, prenom: true, type_acteur: true, telephone: true, localite: true }
            },
            photos: { select: { chemin_url: true }, take: 1 }
          }
        },
        messages: {
          include: {
            expediteur: {
              select: { nom: true, prenom: true, type_acteur: true }
            }
          },
          orderBy: { date_envoi: 'asc' }
        }
      },
      orderBy: { date_creation: 'desc' }
    });
    return res.json(bids);
  } catch (error) {
    console.error('Error fetching my bids:', error);
    return res.status(500).json({ error: 'Erreur lors de la récupération de vos offres.' });
  }
});

// Récupérer un Bid spécifique (ROG-09: acheteur ou propriétaire du lot uniquement)
app.get('/api/bids/:id', authenticateToken, async (req, res) => {
  try {
    const bidId = String(req.params.id);
    if (!UUID_REGEX_GLOBAL.test(bidId)) return res.status(400).json({ error: 'ID bid invalide.' });
    const userId = (req as any).user.id_utilisateur;

    const bid = await prisma.bid.findUnique({
      where: { id_bid: bidId },
      include: {
        acheteur: { select: { id_utilisateur: true, nom: true, prenom: true, type_acteur: true, localite: true } },
        lot: {
          include: {
            proprietaire: { select: { id_utilisateur: true, nom: true, prenom: true, type_acteur: true, localite: true } },
            photos: { select: { chemin_url: true }, take: 1 }
          }
        },
        messages: {
          include: { expediteur: { select: { id_utilisateur: true, nom: true, prenom: true, type_acteur: true } } },
          orderBy: { date_envoi: 'asc' }
        }
      }
    });

    if (!bid) return res.status(404).json({ error: 'Bid introuvable.' });
    const canManage = await canManageLot(userId, bid.lot, (req as any).user.is_admin);
    if (bid.id_acheteur !== userId && !canManage) {
      return res.status(403).json({ error: 'Accès non autorisé à cette négociation (ROG-09).' });
    }

    // Mark notifications for this bid conversation as read
    await prisma.notification.updateMany({
      where: { id_utilisateur: userId, lien_redirection: `/?bid=${bidId}`, lue: false },
      data: { lue: true }
    });

    return res.json(bid);
  } catch (error) {
    console.error('Error fetching single bid:', error);
    return res.status(500).json({ error: 'Erreur lors de la récupération du bid.' });
  }
});

// Récupérer les messages d'un Bid (ROG-09)
app.get('/api/bids/:id/messages', authenticateToken, async (req, res) => {
  try {
    const bidId = String(req.params.id);
    if (!UUID_REGEX_GLOBAL.test(bidId)) return res.status(400).json({ error: 'ID bid invalide.' });
    const userId = (req as any).user.id_utilisateur;

    const bid = await prisma.bid.findUnique({
      where: { id_bid: bidId },
      include: { lot: { select: { id_utilisateur: true, id_cooperative: true } } }
    });
    if (!bid) return res.status(404).json({ error: 'Bid introuvable.' });
    const canManage = await canManageLot(userId, bid.lot, (req as any).user.is_admin);
    if (bid.id_acheteur !== userId && !canManage) {
      return res.status(403).json({ error: 'Accès refusé à cette conversation (ROG-09).' });
    }

    const messages = await prisma.messageTchat.findMany({
      where: { id_bid: bidId },
      include: {
        expediteur: {
          select: { id_utilisateur: true, nom: true, prenom: true, type_acteur: true }
        }
      },
      orderBy: { date_envoi: 'asc' }
    });

    // Mark unread notifications for this bid as read when viewing the conversation
    await prisma.notification.updateMany({
      where: { id_utilisateur: userId, lien_redirection: `/?bid=${bidId}`, lue: false },
      data: { lue: true }
    });

    return res.json(messages);
  } catch (error) {
    return res.status(500).json({ error: 'Erreur lors de la récupération des messages.' });
  }
});

// Envoyer un message dans un Bid (ROG-09 + notification persistante + WebSocket temps réel)
app.post('/api/bids/:id/messages', authenticateToken, async (req, res) => {
  try {
    const bidId = String(req.params.id);
    if (!UUID_REGEX_GLOBAL.test(bidId)) return res.status(400).json({ error: 'ID bid invalide.' });
    const contenu_texte = typeof req.body?.contenu_texte === 'string' ? req.body.contenu_texte.trim() : '';
    const userId = (req as any).user.id_utilisateur;
    if (!contenu_texte || contenu_texte.length > 2000) {
      return res.status(400).json({ error: 'Contenu invalide (1 à 2000 caractères).' });
    }

    const bid = await prisma.bid.findUnique({
      where: { id_bid: bidId },
      include: { lot: { select: { id_utilisateur: true, id_cooperative: true, variete: true } } }
    });
    if (!bid) return res.status(404).json({ error: 'Bid introuvable.' });
    const canManage = await canManageLot(userId, bid.lot, (req as any).user.is_admin);
    if (bid.id_acheteur !== userId && !canManage) {
      return res.status(403).json({ error: 'Accès refusé à cette négociation (ROG-09).' });
    }

    const message = await prisma.messageTchat.create({
      data: {
        id_bid: bidId,
        id_expediteur: userId,
        contenu_texte
      },
      include: {
        expediteur: {
          select: { id_utilisateur: true, nom: true, prenom: true, type_acteur: true }
        }
      }
    });

    // Notify the other party (or coop bureau managers on pooled lots) via persistent notification + real-time WS
    const senderName = `${message.expediteur.prenom} ${message.expediteur.nom}`;
    const preview = contenu_texte.length > 90 ? `${contenu_texte.slice(0, 90)}…` : contenu_texte;
    const recipientIds =
      userId === bid.id_acheteur
        ? Array.from(new Set([bid.lot.id_utilisateur, ...(await getCoopManagerIds(bid.lot.id_cooperative))])).filter(
          (uid) => uid !== userId
        )
        : [bid.id_acheteur];

    await Promise.all(
      recipientIds.map((rid) =>
        createAndPushNotification({
          id_utilisateur: rid,
          titre: `Négociation — ${bid.lot.variete}`,
          message: `${senderName} : ${preview}`,
          type: 'BID_MESSAGE',
          lien_redirection: `/?bid=${bidId}`,
          wsPayload: { id_bid: bidId, message }
        })
      )
    );
    // Also sync sender's other open tabs
    notifyUser(userId, {
      type: 'BID_MESSAGE',
      id_bid: bidId,
      message
    });

    return res.status(201).json(message);
  } catch (error) {
    console.error('Error sending bid message:', error);
    return res.status(500).json({ error: "Erreur lors de l'envoi du message." });
  }
});

// ============================================================================
// NOTIFICATIONS PERSISTANTES (HISTORIQUE & CONVERSATIONS ACTIONNABLES)
// ============================================================================
app.get('/api/notifications', authenticateToken, async (req, res) => {
  try {
    const userId = (req as any).user.id_utilisateur;
    const rawLimit = parseInt(String(req.query.limit || '50'), 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 200) : 50;
    const onlyUnread = req.query.only_unread === 'true';
    const category = typeof req.query.category === 'string' ? req.query.category : 'all';

    const where: any = { id_utilisateur: userId };
    if (onlyUnread) where.lue = false;
    if (category === 'bids') {
      where.type = { in: ['BID_NEW', 'BID_MESSAGE', 'BID_STATUS'] };
    } else if (category === 'transport') {
      where.type = { in: ['TRANSPORT_NEW', 'TRANSPORT_CANDIDATURE', 'TRANSPORT_ASSIGNED', 'TRANSPORT_DELIVERED'] };
    } else if (category === 'commandes') {
      where.type = { in: ['COMMANDE_CONFIRM', 'COMMANDE_CLOSED', 'COMMANDE_INCIDENT', 'EVALUATION_NEW'] };
    } else if (category === 'reseau') {
      where.type = { in: ['CONNECTION_INVITE', 'CONNECTION_UPDATED', 'COOP_INVITE', 'COOP_MEMBER_UPDATED', 'COOP_LOT_VALIDATED'] };
    }

    const [notifications, unread_count, total_count] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { date_creation: 'desc' },
        take: limit
      }),
      prisma.notification.count({
        where: { id_utilisateur: userId, lue: false }
      }),
      prisma.notification.count({
        where: { id_utilisateur: userId }
      })
    ]);

    return res.json({ notifications, unread_count, total_count });
  } catch (error) {
    console.error('Error fetching notifications:', error);
    return res.status(500).json({ error: 'Erreur lors du chargement des notifications.' });
  }
});

app.put('/api/notifications/read-all', authenticateToken, async (req, res) => {
  try {
    const userId = (req as any).user.id_utilisateur;
    await prisma.notification.updateMany({
      where: { id_utilisateur: userId, lue: false },
      data: { lue: true }
    });
    return res.json({ message: 'Notifications marquées comme lues.' });
  } catch (error) {
    return res.status(500).json({ error: 'Erreur.' });
  }
});

app.put('/api/notifications/:id/read', authenticateToken, async (req, res) => {
  try {
    const notifId = String(req.params.id);
    if (!UUID_REGEX_GLOBAL.test(notifId)) return res.status(400).json({ error: 'ID invalide.' });
    const userId = (req as any).user.id_utilisateur;
    const existing = await prisma.notification.findUnique({ where: { id_notification: notifId } });
    if (!existing || existing.id_utilisateur !== userId) {
      return res.status(404).json({ error: 'Notification introuvable.' });
    }
    const updated = await prisma.notification.update({
      where: { id_notification: notifId },
      data: { lue: true }
    });
    return res.json(updated);
  } catch (error) {
    return res.status(500).json({ error: 'Erreur.' });
  }
});

// Accepter ou Refuser un Bid
app.put('/api/bids/:id/status', authenticateToken, async (req, res) => {
  try {
    const bidId = req.params.id;
    const { statut_bid } = req.body; // 'Accepté' ou 'Refusé'

    // Validate input: only allow expected statuses
    const ALLOWED_STATUSES = ['Accepté', 'Refusé'];
    if (!ALLOWED_STATUSES.includes(statut_bid)) {
      return res.status(400).json({ error: 'Statut invalide. Valeurs acceptées: Accepté, Refusé' });
    }

    // UUID validation
    const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!UUID_REGEX.test(bidId)) {
      return res.status(400).json({ error: 'ID du bid invalide.' });
    }

    // Fetch the bid with its lot info for ownership check
    const bid = await prisma.bid.findUnique({
      where: { id_bid: bidId },
      include: { lot: true }
    });

    if (!bid) {
      return res.status(404).json({ error: 'Bid introuvable.' });
    }

    // Security: lot owner or active Admin/Gestionnaire of the lot's cooperative can accept/refuse bids
    const canManage = await canManageLot((req as any).user.id_utilisateur, bid.lot, (req as any).user.is_admin);
    if (!canManage) {
      return res.status(403).json({ error: 'Seul le propriétaire du lot ou le bureau de sa coopérative peut gérer les bids.' });
    }

    // Prevent re-processing already resolved bids
    if (bid.statut_bid !== 'En attente') {
      return res.status(400).json({ error: `Ce bid est déjà "${bid.statut_bid}".` });
    }

    if (statut_bid === 'Accepté') {
      // OP-20: Use a Prisma transaction to ensure atomicity
      const result = await prisma.$transaction(async (tx) => {
        // 1. Update the bid status to "Accepté"
        const updatedBid = await tx.bid.update({
          where: { id_bid: bidId },
          data: { statut_bid: 'Accepté' }
        });

        // 2. Deduct the negotiated quantity from the lot's available stock
        const newQuantity = bid.lot.quantite_disponible.sub(bid.quantite_proposee);
        const finalQuantity = newQuantity.lessThan(0) ? new Prisma.Decimal(0) : newQuantity;

        // 3. Determine new lot status: "Réservé" if stock is depleted, else keep "Disponible"
        const newLotStatus = finalQuantity.equals(0) ? 'Réservé' : bid.lot.statut_lot;

        await tx.lotProduit.update({
          where: { id_lot: bid.id_lot },
          data: {
            quantite_disponible: finalQuantity,
            statut_lot: newLotStatus,
            nombre_bids_ouverts: { decrement: 1 }
          }
        });

        // 4. Cascade: expire all other "En attente" bids whose requested quantity exceeds remaining stock
        const incompatibleBids = await tx.bid.findMany({
          where: {
            id_lot: bid.id_lot,
            id_bid: { not: bidId },
            statut_bid: 'En attente',
            quantite_proposee: { gt: finalQuantity }
          }
        });

        if (incompatibleBids.length > 0) {
          await tx.bid.updateMany({
            where: {
              id_bid: { in: incompatibleBids.map(b => b.id_bid) }
            },
            data: { statut_bid: 'Expiré' }
          });

          // Decrement nombre_bids_ouverts for each expired bid
          await tx.lotProduit.update({
            where: { id_lot: bid.id_lot },
            data: {
              nombre_bids_ouverts: { decrement: incompatibleBids.length }
            }
          });
        }

        // 5. Auto-generate a Commande + Composer (OP-07 linked from OP-20)
        const montantTotal = bid.prix_unitaire_propose.mul(bid.quantite_proposee);
        const commande = await tx.commande.create({
          data: {
            id_utilisateur: bid.id_acheteur,
            montant_total: montantTotal,
            devise: bid.devise,
            statut_commande: 'Initiée'
          }
        });

        await tx.composer.create({
          data: {
            id_commande: commande.id_commande,
            id_lot: bid.id_lot,
            quantite_commandee: bid.quantite_proposee,
            prix_unitaire_facture: bid.prix_unitaire_propose
          }
        });

        return { bid: updatedBid, commande, expiredCount: incompatibleBids.length };
      });

      const acceptNotif = await prisma.notification.create({
        data: {
          id_utilisateur: bid.id_acheteur,
          titre: `Offre acceptée — ${bid.lot.variete}`,
          message: `Votre offre a été acceptée ! Commande #${result.commande.id_commande.substring(0, 8)} créée.`,
          type: 'BID_STATUS',
          lien_redirection: `/?bid=${bidId}`
        }
      });
      notifyUser(bid.id_acheteur, { type: 'BID_STATUS', id_bid: bidId, statut_bid: 'Accepté', notification: acceptNotif });

      return res.json({
        bid: result.bid,
        commande: result.commande,
        message: `Bid accepté. Commande #${result.commande.id_commande.substring(0, 8)} créée. ${result.expiredCount} bid(s) concurrent(s) expiré(s).`
      });

    } else {
      // statut_bid === 'Refusé'
      const updatedBid = await prisma.bid.update({
        where: { id_bid: bidId },
        data: { statut_bid: 'Refusé' }
      });

      const refuseNotif = await prisma.notification.create({
        data: {
          id_utilisateur: bid.id_acheteur,
          titre: `Offre refusée — ${bid.lot.variete}`,
          message: `Votre offre sur ${bid.lot.variete} a été refusée par le vendeur.`,
          type: 'BID_STATUS',
          lien_redirection: `/?bid=${bidId}`
        }
      });
      notifyUser(bid.id_acheteur, { type: 'BID_STATUS', id_bid: bidId, statut_bid: 'Refusé', notification: refuseNotif });

      // Decrement open bid counter
      await prisma.lotProduit.update({
        where: { id_lot: bid.id_lot },
        data: {
          nombre_bids_ouverts: { decrement: 1 }
        }
      });

      return res.json({ bid: updatedBid, message: 'Bid refusé.' });
    }

  } catch (error) {
    console.error('Bid status update error:', error);
    return res.status(500).json({ error: 'Erreur lors de la mise à jour du statut du bid.' });
  }
});

// ============================================================================
// COMMANDES (OP-07 / OP-08 : Suivi et Double Confirmation)
// ============================================================================
const UUID_REGEX_GLOBAL = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// GET /api/commandes/me — Mes commandes (en tant qu'acheteur ou vendeur)
app.get('/api/commandes/me', authenticateToken, async (req, res) => {
  try {
    const userId = (req as any).user.id_utilisateur;

    // Commandes where I am the buyer
    const commandesAcheteur = await prisma.commande.findMany({
      where: { id_utilisateur: userId },
      include: {
        transaction: true,
        evaluations: {
          select: { id_auteur: true, id_cible: true, note: true }
        },
        compositions: {
          include: {
            lot: {
              include: {
                proprietaire: { select: { id_utilisateur: true, nom: true, prenom: true, telephone: true, localite: true, type_acteur: true } },
                photos: { take: 1, select: { chemin_url: true } }
              }
            }
          }
        },
        trajet: {
          include: {
            vehicule: {
              include: {
                proprietaire: { select: { id_utilisateur: true, nom: true, prenom: true, telephone: true, localite: true } }
              }
            },
            candidatures: {
              include: {
                vehicule: {
                  include: {
                    proprietaire: { select: { id_utilisateur: true, nom: true, prenom: true, telephone: true, localite: true } }
                  }
                }
              },
              orderBy: { date_soumission: 'asc' as const }
            }
          }
        }
      },
      orderBy: { date_creation: 'desc' }
    });

    // Commandes on my lots OR pooled lots of cooperatives I administer/manage
    const managedCoopRows = await prisma.adherer.findMany({
      where: {
        id_utilisateur: userId,
        statut_adhesion: 'Actif',
        role_coop: { in: ['Admin', 'Gestionnaire'] }
      },
      select: { id_cooperative: true }
    });
    const managedCoopIds = managedCoopRows.map((r) => r.id_cooperative);

    const commandesVendeur = await prisma.commande.findMany({
      where: {
        compositions: {
          some: {
            lot: {
              OR: [
                { id_utilisateur: userId },
                ...(managedCoopIds.length > 0 ? [{ id_cooperative: { in: managedCoopIds } }] : [])
              ]
            }
          }
        }
      },
      include: {
        transaction: true,
        evaluations: {
          select: { id_auteur: true, id_cible: true, note: true }
        },
        acheteur: { select: { id_utilisateur: true, nom: true, prenom: true, telephone: true, localite: true, type_acteur: true } },
        compositions: {
          include: {
            lot: {
              include: {
                photos: { take: 1, select: { chemin_url: true } }
              }
            }
          }
        },
        trajet: {
          include: {
            vehicule: {
              include: {
                proprietaire: { select: { id_utilisateur: true, nom: true, prenom: true, telephone: true, localite: true } }
              }
            },
            candidatures: {
              include: {
                vehicule: {
                  include: {
                    proprietaire: { select: { id_utilisateur: true, nom: true, prenom: true, telephone: true, localite: true } }
                  }
                }
              },
              orderBy: { date_soumission: 'asc' as const }
            }
          }
        }
      },
      orderBy: { date_creation: 'desc' }
    });

    return res.json({
      en_tant_qu_acheteur: commandesAcheteur,
      en_tant_que_vendeur: commandesVendeur
    });
  } catch (error) {
    console.error('Fetch commandes error:', error);
    return res.status(500).json({ error: 'Erreur lors de la récupération des commandes.' });
  }
});

// PUT /api/commandes/:id/confirm-vendeur — Vendeur confirme remise / livraison physique (OP-08)
app.put('/api/commandes/:id/confirm-vendeur', authenticateToken, async (req, res) => {
  try {
    const commandeId = String(req.params.id);
    if (!UUID_REGEX_GLOBAL.test(commandeId)) {
      return res.status(400).json({ error: 'ID commande invalide.' });
    }

    const userId = (req as any).user.id_utilisateur;

    // Check that the user owns the lot in this commande
    const commande = await prisma.commande.findUnique({
      where: { id_commande: commandeId },
      include: {
        acheteur: { select: { id_utilisateur: true, prenom: true, nom: true } },
        compositions: {
          include: {
            lot: {
              include: {
                proprietaire: { select: { id_utilisateur: true, prenom: true, nom: true } }
              }
            }
          }
        },
        trajet: {
          include: {
            vehicule: { select: { id_utilisateur: true } }
          }
        }
      }
    });

    if (!commande) return res.status(404).json({ error: 'Commande introuvable.' });

    const isVendeur = (
      await Promise.all(
        commande.compositions.map((c: any) => canManageLot(userId, c.lot, (req as any).user.is_admin))
      )
    ).some(Boolean);
    if (!isVendeur) {
      return res.status(403).json({ error: 'Seul le vendeur du lot ou le bureau de sa coopérative peut confirmer la remise.' });
    }

    if (commande.statut_commande === 'Clôturée' || commande.statut_commande === 'Livrée & Payée') {
      return res.status(400).json({ error: 'Cette commande est déjà clôturée.' });
    }

    let transaction = await prisma.transaction.findUnique({
      where: { id_commande: commandeId }
    });

    let closedNow = false;
    if (!transaction) {
      transaction = await prisma.transaction.create({
        data: {
          id_commande: commandeId,
          mode_paiement: 'Hors-ligne',
          montant_declare: commande.montant_total,
          devise: commande.devise,
          statut_confirmation: 'Confirmé par le vendeur'
        }
      });
    } else if (transaction.statut_confirmation === 'Confirmé par l\'acheteur') {
      // Both parties confirmed — close the order (OP-08 RS-08.1)
      closedNow = true;
      transaction = await prisma.transaction.update({
        where: { id_commande: commandeId },
        data: {
          statut_confirmation: 'Doublement confirmé',
          date_confirmation_effective: new Date()
        }
      });
      await prisma.commande.update({
        where: { id_commande: commandeId },
        data: { statut_commande: 'Clôturée' }
      });
      for (const comp of commande.compositions) {
        await prisma.lotProduit.update({
          where: { id_lot: (comp as any).id_lot },
          data: { statut_lot: 'Vendu' }
        });
      }
    } else {
      transaction = await prisma.transaction.update({
        where: { id_commande: commandeId },
        data: { statut_confirmation: 'Confirmé par le vendeur' }
      });
    }

    const lotLabel = commande.compositions[0]?.lot?.variete || 'votre commande';
    const vendorName = commande.compositions[0]?.lot?.proprietaire
      ? `${commande.compositions[0].lot.proprietaire.prenom} ${commande.compositions[0].lot.proprietaire.nom}`
      : 'Le producteur';
    const link = `/?commande=${commandeId}`;
    const transporterId = commande.trajet?.vehicule?.id_utilisateur;

    if (closedNow) {
      const notifyTargets = Array.from(
        new Set([userId, commande.id_utilisateur, ...(transporterId ? [transporterId] : [])])
      );
      await Promise.all(
        notifyTargets.map((targetId) =>
          createAndPushNotification({
            id_utilisateur: targetId,
            titre: 'Commande livrée et clôturée',
            message: `La livraison de ${lotLabel} est doublement confirmée et clôturée. Vous pouvez désormais noter vos partenaires.`,
            type: 'COMMANDE_CLOSED',
            lien_redirection: link,
            wsPayload: { id_commande: commandeId, statut_commande: 'Clôturée' }
          })
        )
      );
    } else {
      await Promise.all([
        createAndPushNotification({
          id_utilisateur: commande.id_utilisateur,
          titre: 'Remise confirmée par le producteur',
          message: `${vendorName} a confirmé la remise/livraison de ${lotLabel}. Confirmez votre réception pour clôturer la commande.`,
          type: 'COMMANDE_CONFIRM',
          lien_redirection: link,
          wsPayload: { id_commande: commandeId }
        }),
        createAndPushNotification({
          id_utilisateur: userId,
          titre: 'Confirmation de remise enregistrée',
          message: `Votre confirmation de remise pour ${lotLabel} est enregistrée. En attente de la confirmation de réception par l'acheteur.`,
          type: 'COMMANDE_CONFIRM',
          lien_redirection: link,
          wsPayload: { id_commande: commandeId }
        })
      ]);
    }

    return res.json({
      transaction,
      statut_commande: closedNow ? 'Clôturée' : commande.statut_commande,
      message: closedNow
        ? 'Commande livrée et clôturée avec succès ! Vous pouvez maintenant noter vos partenaires.'
        : 'Confirmation de remise enregistrée. En attente de la confirmation de réception par l\'acheteur.'
    });
  } catch (error) {
    console.error('Confirm vendeur error:', error);
    return res.status(500).json({ error: 'Erreur de confirmation.' });
  }
});

// PUT /api/commandes/:id/confirm-acheteur — Acheteur confirme réception physique (OP-08)
app.put('/api/commandes/:id/confirm-acheteur', authenticateToken, async (req, res) => {
  try {
    const commandeId = String(req.params.id);
    if (!UUID_REGEX_GLOBAL.test(commandeId)) {
      return res.status(400).json({ error: 'ID commande invalide.' });
    }

    const userId = (req as any).user.id_utilisateur;

    const commande = await prisma.commande.findUnique({
      where: { id_commande: commandeId },
      include: {
        acheteur: { select: { id_utilisateur: true, prenom: true, nom: true } },
        compositions: {
          include: {
            lot: { select: { id_lot: true, id_utilisateur: true, id_cooperative: true, variete: true } }
          }
        },
        trajet: {
          include: {
            vehicule: { select: { id_utilisateur: true } }
          }
        }
      }
    });

    if (!commande) return res.status(404).json({ error: 'Commande introuvable.' });

    // Security: only the buyer (commande owner) can confirm reception
    if (commande.id_utilisateur !== userId) {
      return res.status(403).json({ error: 'Seul l\'acheteur peut confirmer la réception.' });
    }

    if (commande.statut_commande === 'Clôturée' || commande.statut_commande === 'Livrée & Payée') {
      return res.status(400).json({ error: 'Cette commande est déjà clôturée.' });
    }

    let transaction = await prisma.transaction.findUnique({
      where: { id_commande: commandeId }
    });

    let closedNow = false;
    if (!transaction) {
      transaction = await prisma.transaction.create({
        data: {
          id_commande: commandeId,
          mode_paiement: 'Hors-ligne',
          montant_declare: commande.montant_total,
          devise: commande.devise,
          statut_confirmation: 'Confirmé par l\'acheteur'
        }
      });
    } else if (transaction.statut_confirmation === 'Confirmé par le vendeur') {
      // Both parties confirmed — close the order (OP-08 RS-08.1)
      closedNow = true;
      transaction = await prisma.transaction.update({
        where: { id_commande: commandeId },
        data: {
          statut_confirmation: 'Doublement confirmé',
          date_confirmation_effective: new Date()
        }
      });
      await prisma.commande.update({
        where: { id_commande: commandeId },
        data: { statut_commande: 'Clôturée' }
      });
      for (const comp of commande.compositions) {
        await prisma.lotProduit.update({
          where: { id_lot: (comp as any).id_lot },
          data: { statut_lot: 'Vendu' }
        });
      }
    } else {
      transaction = await prisma.transaction.update({
        where: { id_commande: commandeId },
        data: { statut_confirmation: 'Confirmé par l\'acheteur' }
      });
    }

    const lotLabel = commande.compositions[0]?.lot?.variete || 'votre commande';
    const buyerName = commande.acheteur ? `${commande.acheteur.prenom} ${commande.acheteur.nom}` : "L'acheteur";
    const link = `/?commande=${commandeId}`;
    const producerIds = Array.from(new Set(commande.compositions.map((c) => c.lot.id_utilisateur)));
    const transporterId = commande.trajet?.vehicule?.id_utilisateur;

    if (closedNow) {
      const notifyTargets = Array.from(
        new Set([...producerIds, userId, ...(transporterId ? [transporterId] : [])])
      );
      await Promise.all(
        notifyTargets.map((targetId) =>
          createAndPushNotification({
            id_utilisateur: targetId,
            titre: 'Commande livrée et clôturée',
            message: `La réception de ${lotLabel} est doublement confirmée et clôturée. Vous pouvez désormais noter vos partenaires.`,
            type: 'COMMANDE_CLOSED',
            lien_redirection: link,
            wsPayload: { id_commande: commandeId, statut_commande: 'Clôturée' }
          })
        )
      );
    } else {
      await Promise.all([
        ...producerIds
          .filter((pid) => pid !== userId)
          .map((pid) =>
            createAndPushNotification({
              id_utilisateur: pid,
              titre: 'Réception confirmée par l\'acheteur',
              message: `${buyerName} a confirmé la réception de ${lotLabel}. Confirmez la remise de votre côté pour clôturer la commande.`,
              type: 'COMMANDE_CONFIRM',
              lien_redirection: link,
              wsPayload: { id_commande: commandeId }
            })
          ),
        createAndPushNotification({
          id_utilisateur: userId,
          titre: 'Réception enregistrée',
          message: `Votre confirmation de réception pour ${lotLabel} est enregistrée. En attente de la confirmation du producteur.`,
          type: 'COMMANDE_CONFIRM',
          lien_redirection: link,
          wsPayload: { id_commande: commandeId }
        })
      ]);
    }

    return res.json({
      transaction,
      statut_commande: closedNow ? 'Clôturée' : commande.statut_commande,
      message: closedNow
        ? 'Commande livrée et clôturée avec succès ! Vous pouvez noter le producteur et le transporteur.'
        : 'Confirmation de réception enregistrée. En attente de la confirmation du producteur.'
    });
  } catch (error) {
    console.error('Confirm acheteur error:', error);
    return res.status(500).json({ error: 'Erreur de confirmation.' });
  }
});

// PUT /api/commandes/:id/incident — Signaler un incident de livraison / non-conformité (OP-08 RS-08.2)
app.put('/api/commandes/:id/incident', authenticateToken, async (req, res) => {
  try {
    const commandeId = String(req.params.id);
    if (!UUID_REGEX_GLOBAL.test(commandeId)) {
      return res.status(400).json({ error: 'ID commande invalide.' });
    }
    const motif = typeof req.body?.motif === 'string' ? req.body.motif.trim() : '';
    if (motif.length < 5 || motif.length > 1000) {
      return res.status(400).json({ error: 'Veuillez décrire l\'incident (5 à 1000 caractères).' });
    }

    const userId = (req as any).user.id_utilisateur;
    const commande = await prisma.commande.findUnique({
      where: { id_commande: commandeId },
      include: {
        acheteur: { select: { id_utilisateur: true, prenom: true, nom: true } },
        compositions: {
          include: {
            lot: { select: { id_lot: true, id_utilisateur: true, id_cooperative: true, variete: true } }
          }
        },
        trajet: {
          include: {
            vehicule: { select: { id_utilisateur: true } }
          }
        }
      }
    });

    if (!commande) return res.status(404).json({ error: 'Commande introuvable.' });

    const producerIds = Array.from(new Set(commande.compositions.map((c) => c.lot.id_utilisateur)));
    const isBuyer = commande.id_utilisateur === userId;
    const isProducer = (
      await Promise.all(
        commande.compositions.map((c: any) => canManageLot(userId, c.lot, (req as any).user.is_admin))
      )
    ).some(Boolean);
    if (!isBuyer && !isProducer) {
      return res.status(403).json({ error: 'Seuls les acteurs de la commande peuvent signaler un incident.' });
    }

    if (commande.statut_commande === 'Clôturée' || commande.statut_commande === 'Livrée & Payée') {
      return res.status(400).json({ error: 'Impossible de signaler un incident sur une commande déjà clôturée.' });
    }

    const updatedCommande = await prisma.commande.update({
      where: { id_commande: commandeId },
      data: { statut_commande: 'En litige' }
    });

    await prisma.transaction.upsert({
      where: { id_commande: commandeId },
      create: {
        id_commande: commandeId,
        mode_paiement: 'Hors-ligne',
        montant_declare: commande.montant_total,
        devise: commande.devise,
        statut_confirmation: 'En litige'
      },
      update: {
        statut_confirmation: 'En litige'
      }
    });

    const reporter = await prisma.utilisateur.findUnique({
      where: { id_utilisateur: userId },
      select: { prenom: true, nom: true }
    });
    const reporterName = reporter ? `${reporter.prenom} ${reporter.nom}` : 'Un partenaire';
    const lotLabel = commande.compositions[0]?.lot?.variete || 'la commande';
    const link = `/?commande=${commandeId}`;
    const transporterId = commande.trajet?.vehicule?.id_utilisateur;
    const targets = Array.from(
      new Set([...producerIds, commande.id_utilisateur, ...(transporterId ? [transporterId] : [])])
    );

    const preview = motif.length > 160 ? `${motif.slice(0, 160)}…` : motif;
    await Promise.all(
      targets.map((targetId) =>
        createAndPushNotification({
          id_utilisateur: targetId,
          titre: 'Incident signalé sur une livraison',
          message: `${reporterName} a signalé un incident sur ${lotLabel} : « ${preview} »`,
          type: 'COMMANDE_INCIDENT',
          lien_redirection: link,
          wsPayload: { id_commande: commandeId, statut_commande: 'En litige' }
        })
      )
    );

    return res.json({
      commande: updatedCommande,
      message: 'Incident enregistré et notifié aux partenaires concernés.'
    });
  } catch (error) {
    console.error('Report incident error:', error);
    return res.status(500).json({ error: 'Erreur lors du signalement de l\'incident.' });
  }
});

// ============================================================================
// ÉVALUATIONS UTILISATEURS (OP-17 / RS-08.3 : Notation triangulaire 1-5 étoiles)
// ============================================================================

// POST /api/evaluations/utilisateur — Soumettre une note sur un utilisateur
app.post('/api/evaluations/utilisateur', authenticateToken, async (req, res) => {
  try {
    const userId = (req as any).user.id_utilisateur;
    const { id_cible, id_commande, note, commentaire } = req.body;

    // Validate inputs
    if (!id_cible || !UUID_REGEX_GLOBAL.test(id_cible)) {
      return res.status(400).json({ error: 'ID cible invalide.' });
    }
    if (id_commande && !UUID_REGEX_GLOBAL.test(id_commande)) {
      return res.status(400).json({ error: 'ID commande invalide.' });
    }

    const noteInt = parseInt(note, 10);
    if (isNaN(noteInt) || noteInt < 1 || noteInt > 5) {
      return res.status(400).json({ error: 'La note doit être un entier entre 1 et 5.' });
    }

    // Prevent self-rating
    if (userId === id_cible) {
      return res.status(400).json({ error: 'Vous ne pouvez pas vous noter vous-même.' });
    }

    // ROG-06: Verify closed order participation & prevent duplicate rating per (author, target, order)
    if (id_commande) {
      const commande = await prisma.commande.findUnique({
        where: { id_commande },
        include: {
          compositions: { include: { lot: { select: { id_utilisateur: true, variete: true } } } },
          trajet: { include: { vehicule: { select: { id_utilisateur: true } } } }
        }
      });
      if (!commande) {
        return res.status(404).json({ error: 'Commande introuvable.' });
      }
      if (commande.statut_commande !== 'Clôturée' && commande.statut_commande !== 'Livrée & Payée') {
        return res.status(400).json({ error: 'La commande doit être clôturée avant de pouvoir noter un partenaire.' });
      }
      const participants = new Set<string>([
        commande.id_utilisateur,
        ...commande.compositions.map((c) => c.lot.id_utilisateur),
        ...(commande.trajet?.vehicule?.id_utilisateur ? [commande.trajet.vehicule.id_utilisateur] : [])
      ]);
      if (!participants.has(userId) || !participants.has(id_cible)) {
        return res.status(403).json({ error: 'Seuls les participants de cette commande peuvent se noter mutuellement (ROG-06).' });
      }
      const existingEval = await prisma.evaluationUtilisateur.findFirst({
        where: { id_auteur: userId, id_cible, id_commande }
      });
      if (existingEval) {
        return res.status(409).json({ error: 'Vous avez déjà noté ce partenaire pour cette commande.' });
      }
    }

    // Sanitize comment (max 500 chars)
    const safeComment = commentaire ? String(commentaire).trim().substring(0, 500) : null;

    const evaluation = await prisma.evaluationUtilisateur.create({
      data: {
        id_auteur: userId,
        id_cible: id_cible,
        id_commande: id_commande || null,
        note: noteInt,
        commentaire: safeComment
      }
    });

    const author = await prisma.utilisateur.findUnique({
      where: { id_utilisateur: userId },
      select: { prenom: true, nom: true }
    });
    const authorName = author ? `${author.prenom} ${author.nom}` : 'Un partenaire';
    await createAndPushNotification({
      id_utilisateur: id_cible,
      titre: 'Nouvelle évaluation reçue',
      message: `${authorName} vous a attribué ${noteInt}/5 étoile(s)${safeComment ? ` : « ${safeComment.slice(0, 80)} »` : '.'}`,
      type: 'EVALUATION_NEW',
      lien_redirection: id_commande ? `/?commande=${id_commande}` : '/',
      wsPayload: { id_commande: id_commande || null, note: noteInt }
    });

    return res.status(201).json(evaluation);
  } catch (error) {
    console.error('Create evaluation error:', error);
    return res.status(500).json({ error: 'Erreur lors de la soumission de l\'évaluation.' });
  }
});

// GET /api/evaluations/utilisateur/:id — Récupérer la note moyenne d'un utilisateur
app.get('/api/evaluations/utilisateur/:id', async (req, res) => {
  try {
    const targetId = req.params.id;
    if (!UUID_REGEX_GLOBAL.test(targetId)) {
      return res.status(400).json({ error: 'ID utilisateur invalide.' });
    }

    const evaluations = await prisma.evaluationUtilisateur.findMany({
      where: { id_cible: targetId },
      include: {
        auteur: { select: { nom: true, prenom: true, type_acteur: true } }
      },
      orderBy: { date_evaluation: 'desc' }
    });

    const totalNotes = evaluations.reduce((sum: number, e: any) => sum + e.note, 0);
    const moyenne = evaluations.length > 0 ? totalNotes / evaluations.length : 0;

    return res.json({
      moyenne: Math.round(moyenne * 10) / 10,
      total: evaluations.length,
      evaluations
    });
  } catch (error) {
    console.error('Fetch evaluations error:', error);
    return res.status(500).json({ error: 'Erreur lors de la récupération des évaluations.' });
  }
});

// ============================================================================
// ENTREPÔTS / MAGASINIER — CRUD + STOCKAGE (OP-Magasinier)
// ============================================================================

// GET /api/entrepots/me — Récupérer mes entrepôts avec stocks
app.get('/api/entrepots/me', authenticateToken, async (req, res) => {
  try {
    const userId = (req as any).user.id_utilisateur;
    const entrepots = await prisma.entrepot.findMany({
      where: { id_utilisateur: userId },
      include: {
        lots: {
          include: {
            lot: {
              include: {
                proprietaire: { select: { nom: true, prenom: true, telephone: true } },
                photos: { take: 1, select: { chemin_url: true } }
              }
            }
          }
        }
      }
    });
    return res.json(entrepots);
  } catch (error) {
    console.error('Fetch entrepots error:', error);
    return res.status(500).json({ error: 'Erreur lors de la récupération des entrepôts.' });
  }
});

// POST /api/entrepots — Créer un entrepôt
app.post('/api/entrepots', authenticateToken, async (req, res) => {
  try {
    const userId = (req as any).user.id_utilisateur;
    const { nom_entrepot, capacite_volume_total, adresse, localisation_latitude, localisation_longitude } = req.body;

    if (!nom_entrepot || typeof nom_entrepot !== 'string' || nom_entrepot.trim().length < 2) {
      return res.status(400).json({ error: 'Nom d\'entrepôt invalide (min 2 caractères).' });
    }
    const capacite = parseFloat(capacite_volume_total);
    if (isNaN(capacite) || capacite <= 0) {
      return res.status(400).json({ error: 'Capacité invalide.' });
    }
    const lat = parseFloat(localisation_latitude) || 3.848;
    const lng = parseFloat(localisation_longitude) || 11.502;
    const safeAdresse = typeof adresse === 'string' ? adresse.trim().substring(0, 255) : 'Non renseignée';

    const entrepot = await prisma.entrepot.create({
      data: {
        id_utilisateur: userId,
        nom_entrepot: nom_entrepot.trim().substring(0, 150),
        capacite_volume_total: capacite,
        capacite_volume_disponible: capacite,
        adresse: safeAdresse,
        localisation_latitude: lat,
        localisation_longitude: lng
      }
    });

    return res.status(201).json(entrepot);
  } catch (error) {
    console.error('Create entrepot error:', error);
    return res.status(500).json({ error: 'Erreur lors de la création de l\'entrepôt.' });
  }
});

// PUT /api/entrepots/:id — Modifier un entrepôt
app.put('/api/entrepots/:id', authenticateToken, async (req, res) => {
  try {
    const entrepotId = req.params.id;
    if (!UUID_REGEX_GLOBAL.test(entrepotId)) {
      return res.status(400).json({ error: 'ID entrepôt invalide.' });
    }
    const userId = (req as any).user.id_utilisateur;

    const existing = await prisma.entrepot.findUnique({ where: { id_entrepot: entrepotId } });
    if (!existing) return res.status(404).json({ error: 'Entrepôt introuvable.' });
    if (existing.id_utilisateur !== userId) {
      return res.status(403).json({ error: 'Vous n\'êtes pas propriétaire de cet entrepôt.' });
    }

    const { nom_entrepot, capacite_volume_total, adresse } = req.body;
    const updateData: any = {};
    if (nom_entrepot) updateData.nom_entrepot = String(nom_entrepot).trim().substring(0, 150);
    if (capacite_volume_total) {
      const cap = parseFloat(capacite_volume_total);
      if (!isNaN(cap) && cap > 0) updateData.capacite_volume_total = cap;
    }
    if (adresse) updateData.adresse = String(adresse).trim().substring(0, 255);

    const updated = await prisma.entrepot.update({
      where: { id_entrepot: entrepotId },
      data: updateData
    });

    return res.json(updated);
  } catch (error) {
    console.error('Update entrepot error:', error);
    return res.status(500).json({ error: 'Erreur lors de la mise à jour de l\'entrepôt.' });
  }
});

// DELETE /api/entrepots/:id — Supprimer un entrepôt
app.delete('/api/entrepots/:id', authenticateToken, async (req, res) => {
  try {
    const entrepotId = req.params.id;
    if (!UUID_REGEX_GLOBAL.test(entrepotId)) {
      return res.status(400).json({ error: 'ID entrepôt invalide.' });
    }
    const userId = (req as any).user.id_utilisateur;

    const existing = await prisma.entrepot.findUnique({ where: { id_entrepot: entrepotId } });
    if (!existing) return res.status(404).json({ error: 'Entrepôt introuvable.' });
    if (existing.id_utilisateur !== userId) {
      return res.status(403).json({ error: 'Vous n\'êtes pas propriétaire de cet entrepôt.' });
    }

    await prisma.entrepot.delete({ where: { id_entrepot: entrepotId } });
    return res.json({ message: 'Entrepôt supprimé.' });
  } catch (error) {
    console.error('Delete entrepot error:', error);
    return res.status(500).json({ error: 'Erreur lors de la suppression de l\'entrepôt.' });
  }
});

// POST /api/entrepots/:id/stocker — Stocker un lot dans un entrepôt
app.post('/api/entrepots/:id/stocker', authenticateToken, async (req, res) => {
  try {
    const entrepotId = req.params.id;
    if (!UUID_REGEX_GLOBAL.test(entrepotId)) {
      return res.status(400).json({ error: 'ID entrepôt invalide.' });
    }
    const userId = (req as any).user.id_utilisateur;
    const { id_lot, quantite_stockee_kg } = req.body;

    if (!id_lot || !UUID_REGEX_GLOBAL.test(id_lot)) {
      return res.status(400).json({ error: 'ID lot invalide.' });
    }
    const qty = parseInt(quantite_stockee_kg, 10);
    if (isNaN(qty) || qty <= 0) {
      return res.status(400).json({ error: 'Quantité invalide (doit être > 0).' });
    }

    // Check ownership
    const entrepot = await prisma.entrepot.findUnique({ where: { id_entrepot: entrepotId } });
    if (!entrepot) return res.status(404).json({ error: 'Entrepôt introuvable.' });
    if (entrepot.id_utilisateur !== userId) {
      return res.status(403).json({ error: 'Vous n\'êtes pas propriétaire de cet entrepôt.' });
    }

    // Check capacity
    const volumeDisponible = Number(entrepot.capacite_volume_disponible);
    if (qty > volumeDisponible) {
      return res.status(400).json({ error: `Capacité insuffisante. Disponible: ${volumeDisponible} kg.` });
    }

    // Create stock entry and update capacity
    const stock = await prisma.stocker.create({
      data: {
        id_entrepot: entrepotId,
        id_lot: id_lot,
        quantite_stockee_kg: qty
      }
    });

    await prisma.entrepot.update({
      where: { id_entrepot: entrepotId },
      data: { capacite_volume_disponible: volumeDisponible - qty }
    });

    return res.status(201).json({ stock, message: `${qty} kg stockés avec succès.` });
  } catch (error: any) {
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'Ce lot est déjà stocké dans cet entrepôt.' });
    }
    console.error('Stocker lot error:', error);
    return res.status(500).json({ error: 'Erreur lors du stockage.' });
  }
});

// PUT /api/entrepots/:entrepotId/lots/:lotId/sortie — Sortir un lot
app.put('/api/entrepots/:entrepotId/lots/:lotId/sortie', authenticateToken, async (req, res) => {
  try {
    const { entrepotId, lotId } = req.params;
    if (!UUID_REGEX_GLOBAL.test(entrepotId) || !UUID_REGEX_GLOBAL.test(lotId)) {
      return res.status(400).json({ error: 'IDs invalides.' });
    }
    const userId = (req as any).user.id_utilisateur;

    const entrepot = await prisma.entrepot.findUnique({ where: { id_entrepot: entrepotId } });
    if (!entrepot) return res.status(404).json({ error: 'Entrepôt introuvable.' });
    if (entrepot.id_utilisateur !== userId) {
      return res.status(403).json({ error: 'Non autorisé.' });
    }

    const stock = await prisma.stocker.findUnique({
      where: { id_entrepot_id_lot: { id_entrepot: entrepotId, id_lot: lotId } }
    });
    if (!stock) return res.status(404).json({ error: 'Lot non trouvé dans cet entrepôt.' });
    if (stock.date_sortie) return res.status(400).json({ error: 'Ce lot a déjà été sorti.' });

    // Mark as released
    await prisma.stocker.update({
      where: { id_entrepot_id_lot: { id_entrepot: entrepotId, id_lot: lotId } },
      data: { date_sortie: new Date() }
    });

    // Restore capacity
    await prisma.entrepot.update({
      where: { id_entrepot: entrepotId },
      data: {
        capacite_volume_disponible: Number(entrepot.capacite_volume_disponible) + stock.quantite_stockee_kg
      }
    });

    return res.json({ message: 'Lot sorti de l\'entrepôt. Capacité restaurée.' });
  } catch (error) {
    console.error('Sortie lot error:', error);
    return res.status(500).json({ error: 'Erreur lors de la sortie du lot.' });
  }
});

// ============================================================================
// ARTICLES BLOG (Experts uniquement)
// ============================================================================
app.get('/api/articles', async (req, res) => {
  try {
    const articles = await prisma.articleBlog.findMany({
      where: { statut_article: 'Publié' },
      include: {
        auteur: {
          select: { nom: true, prenom: true, type_acteur: true, nom_utilisateur: true }
        }
      },
      orderBy: { date_publication: 'desc' }
    });
    return res.json(articles);
  } catch (error) {
    console.error('Error fetching articles:', error);
    return res.status(500).json({ error: 'Erreur lors de la récupération des articles.' });
  }
});

app.get('/api/articles/me', authenticateToken, async (req, res) => {
  try {
    const userId = (req as any).user.id_utilisateur;
    const articles = await prisma.articleBlog.findMany({
      where: { id_utilisateur: userId },
      orderBy: { date_publication: 'desc' }
    });
    return res.json(articles);
  } catch (error) {
    return res.status(500).json({ error: 'Erreur lors de la récupération de vos articles.' });
  }
});

app.get('/api/articles/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const article = await prisma.articleBlog.findUnique({
      where: { id_article: id },
      include: {
        auteur: {
          select: { nom: true, prenom: true, type_acteur: true, nom_utilisateur: true }
        }
      }
    });

    if (!article) {
      return res.status(404).json({ error: 'Article introuvable.' });
    }

    // Only return if published, unless we want to allow drafts to be previewed. 
    // To be safe and public, ensure it's published.
    if (article.statut_article !== 'Publié') {
      return res.status(403).json({ error: 'Cet article n\'est pas public.' });
    }

    return res.json(article);
  } catch (error) {
    console.error('Error fetching article:', error);
    return res.status(500).json({ error: 'Erreur lors de la récupération de l\'article.' });
  }
});

app.post('/api/articles', authenticateToken, async (req, res) => {
  try {
    const { titre, contenu, statut_article, image_couverture } = req.body;
    const user = (req as any).user;

    if (user.type_acteur !== 'Expert') {
      return res.status(403).json({ error: 'Accès refusé. Seuls les experts peuvent créer des articles.' });
    }

    if (!titre || !contenu) {
      return res.status(400).json({ error: 'Le titre et le contenu sont obligatoires.' });
    }

    const newArticle = await prisma.articleBlog.create({
      data: {
        id_utilisateur: user.id_utilisateur,
        titre: String(titre),
        contenu: String(contenu),
        image_couverture: image_couverture ? String(image_couverture) : null,
        statut_article: statut_article === 'Publié' ? 'Publié' : 'Brouillon'
      }
    });

    return res.status(201).json(newArticle);
  } catch (error) {
    console.error('Error creating article:', error);
    return res.status(500).json({ error: 'Erreur lors de la création de l\'article.' });
  }
});

app.put('/api/articles/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { titre, contenu, statut_article, image_couverture } = req.body;
    const user = (req as any).user;

    const article = await prisma.articleBlog.findUnique({ where: { id_article: id } });
    if (!article) return res.status(404).json({ error: 'Article introuvable.' });
    if (article.id_utilisateur !== user.id_utilisateur) return res.status(403).json({ error: 'Accès refusé.' });

    const updated = await prisma.articleBlog.update({
      where: { id_article: id },
      data: {
        titre: titre ? String(titre) : article.titre,
        contenu: contenu ? String(contenu) : article.contenu,
        image_couverture: image_couverture !== undefined ? (image_couverture ? String(image_couverture) : null) : article.image_couverture,
        statut_article: statut_article === 'Publié' ? 'Publié' : 'Brouillon'
      }
    });

    return res.json(updated);
  } catch (error) {
    console.error('Error updating article:', error);
    return res.status(500).json({ error: 'Erreur lors de la mise à jour.' });
  }
});

app.delete('/api/articles/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const user = (req as any).user;

    const article = await prisma.articleBlog.findUnique({ where: { id_article: id } });

    if (!article) {
      return res.status(404).json({ error: 'Article introuvable.' });
    }

    if (article.id_utilisateur !== user.id_utilisateur) {
      return res.status(403).json({ error: 'Accès refusé. Vous n\'êtes pas l\'auteur de cet article.' });
    }

    await prisma.articleBlog.delete({ where: { id_article: id } });

    return res.json({ message: 'Article supprimé avec succès.' });
  } catch (error) {
    console.error('Error deleting article:', error);
    return res.status(500).json({ error: 'Erreur lors de la suppression de l\'article.' });
  }
});

// ============================================================================
// COMMENTAIRES ARTICLES (Utilisateurs connectés uniquement)
// ============================================================================
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

app.get('/api/articles/:id/commentaires', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) return res.status(400).json({ error: 'ID article invalide.' });

    const commentaires = await prisma.commentaireArticle.findMany({
      where: { id_article: id },
      include: {
        auteur: {
          select: { nom: true, prenom: true, type_acteur: true, nom_utilisateur: true }
        }
      },
      orderBy: { date_commentaire: 'desc' }
    });
    return res.json(commentaires);
  } catch (error) {
    console.error('Error fetching comments:', error);
    return res.status(500).json({ error: 'Erreur lors de la récupération des commentaires.' });
  }
});

app.post('/api/articles/:id/commentaires', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) return res.status(400).json({ error: 'ID article invalide.' });

    const { contenu } = req.body;
    const user = (req as any).user;

    if (!contenu || typeof contenu !== 'string' || contenu.trim().length === 0) {
      return res.status(400).json({ error: 'Le contenu du commentaire est obligatoire.' });
    }

    const sanitizedContent = String(contenu).trim().substring(0, 1000);

    // Verify article exists and is published
    const article = await prisma.articleBlog.findUnique({ where: { id_article: id } });
    if (!article || article.statut_article !== 'Publié') {
      return res.status(404).json({ error: 'Article introuvable ou non publié.' });
    }

    const commentaire = await prisma.commentaireArticle.create({
      data: {
        id_article: id,
        id_utilisateur: user.id_utilisateur,
        contenu: sanitizedContent
      },
      include: {
        auteur: {
          select: { nom: true, prenom: true, type_acteur: true, nom_utilisateur: true }
        }
      }
    });

    return res.status(201).json(commentaire);
  } catch (error) {
    console.error('Error creating comment:', error);
    return res.status(500).json({ error: 'Erreur lors de la création du commentaire.' });
  }
});

app.delete('/api/articles/:id/commentaires/:commentId', authenticateToken, async (req, res) => {
  try {
    const { id, commentId } = req.params;
    if (!UUID_REGEX.test(id) || !UUID_REGEX.test(commentId)) {
      return res.status(400).json({ error: 'ID invalide.' });
    }

    const user = (req as any).user;
    const commentaire = await prisma.commentaireArticle.findUnique({
      where: { id_commentaire: commentId }
    });

    if (!commentaire) return res.status(404).json({ error: 'Commentaire introuvable.' });
    if (commentaire.id_utilisateur !== user.id_utilisateur) {
      return res.status(403).json({ error: 'Vous ne pouvez supprimer que vos propres commentaires.' });
    }

    await prisma.commentaireArticle.delete({ where: { id_commentaire: commentId } });
    return res.json({ message: 'Commentaire supprimé.' });
  } catch (error) {
    console.error('Error deleting comment:', error);
    return res.status(500).json({ error: 'Erreur lors de la suppression du commentaire.' });
  }
});

// ============================================================================
// LIKES / UNLIKES ARTICLES
// ============================================================================
app.get('/api/articles/:id/likes', async (req, res) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) return res.status(400).json({ error: 'ID article invalide.' });

    const likes = await prisma.evaluationArticle.count({
      where: { id_article: id, note: 1 }
    });
    const unlikes = await prisma.evaluationArticle.count({
      where: { id_article: id, note: -1 }
    });

    // Check if the current user has voted (optional auth)
    let userVote: number | null = null;
    const authHeader = req.headers['authorization'];
    const token = authHeader && (authHeader as string).split(' ')[1];
    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET) as { id_utilisateur: string };
        const existing = await prisma.evaluationArticle.findUnique({
          where: {
            id_utilisateur_id_article: {
              id_utilisateur: decoded.id_utilisateur,
              id_article: id
            }
          }
        });
        if (existing) userVote = existing.note;
      } catch (_) {
        // Token invalide, pas grave — on retourne juste les compteurs
      }
    }

    return res.json({ likes, unlikes, userVote });
  } catch (error) {
    console.error('Error fetching likes:', error);
    return res.status(500).json({ error: 'Erreur lors de la récupération des likes.' });
  }
});

app.post('/api/articles/:id/like', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) return res.status(400).json({ error: 'ID article invalide.' });

    const user = (req as any).user;
    const noteValue = 1;

    // Check if user already voted
    const existing = await prisma.evaluationArticle.findUnique({
      where: {
        id_utilisateur_id_article: {
          id_utilisateur: user.id_utilisateur,
          id_article: id
        }
      }
    });

    if (existing) {
      if (existing.note === noteValue) {
        // Already liked → remove the like
        await prisma.evaluationArticle.delete({
          where: { id_evaluation_article: existing.id_evaluation_article }
        });
        return res.json({ action: 'removed', message: 'Like retiré.' });
      } else {
        // Was unlike → switch to like
        await prisma.evaluationArticle.update({
          where: { id_evaluation_article: existing.id_evaluation_article },
          data: { note: noteValue }
        });
        return res.json({ action: 'switched', message: 'Vote changé en like.' });
      }
    }

    // New vote
    await prisma.evaluationArticle.create({
      data: {
        id_utilisateur: user.id_utilisateur,
        id_article: id,
        note: noteValue
      }
    });

    return res.status(201).json({ action: 'created', message: 'Article liké.' });
  } catch (error) {
    console.error('Error toggling like:', error);
    return res.status(500).json({ error: 'Erreur lors du like.' });
  }
});

app.post('/api/articles/:id/unlike', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    if (!UUID_REGEX.test(id)) return res.status(400).json({ error: 'ID article invalide.' });

    const user = (req as any).user;
    const noteValue = -1;

    // Check if user already voted
    const existing = await prisma.evaluationArticle.findUnique({
      where: {
        id_utilisateur_id_article: {
          id_utilisateur: user.id_utilisateur,
          id_article: id
        }
      }
    });

    if (existing) {
      if (existing.note === noteValue) {
        // Already unliked → remove the unlike
        await prisma.evaluationArticle.delete({
          where: { id_evaluation_article: existing.id_evaluation_article }
        });
        return res.json({ action: 'removed', message: 'Unlike retiré.' });
      } else {
        // Was like → switch to unlike
        await prisma.evaluationArticle.update({
          where: { id_evaluation_article: existing.id_evaluation_article },
          data: { note: noteValue }
        });
        return res.json({ action: 'switched', message: 'Vote changé en unlike.' });
      }
    }

    // New vote
    await prisma.evaluationArticle.create({
      data: {
        id_utilisateur: user.id_utilisateur,
        id_article: id,
        note: noteValue
      }
    });

    return res.status(201).json({ action: 'created', message: 'Article unliké.' });
  } catch (error) {
    console.error('Error toggling unlike:', error);
    return res.status(500).json({ error: 'Erreur lors du unlike.' });
  }
});

// ============================================================================
// WEBSOCKET UPGRADE LOGIC (TCHAT AND EVENTS)
// ============================================================================
server.on('upgrade', (request, socket, head) => {
  const { pathname } = new URL(request.url || '', `http://${request.headers.host}`);

  if (pathname === '/ws') {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  } else {
    socket.destroy();
  }
});

// Authenticated WebSocket registry by userId for real-time AgriNetwork DM delivery
const userSockets = new Map<string, Set<WebSocket>>();

const notifyUser = (userId: string, event: Record<string, unknown>) => {
  const sockets = userSockets.get(userId);
  if (!sockets || sockets.size === 0) return;
  const serialized = JSON.stringify(event);
  for (const sock of sockets) {
    if (sock.readyState === WebSocket.OPEN) {
      sock.send(serialized);
    }
  }
};

wss.on('connection', (ws: WebSocket) => {
  let authenticatedUserId: string | null = null;

  ws.on('message', (message: string) => {
    try {
      const data = JSON.parse(String(message));

      // Authenticate WebSocket session via JSON payload (never token in URL)
      if (data?.type === 'AUTH' && typeof data.token === 'string') {
        try {
          const decoded = jwt.verify(data.token, JWT_SECRET, { algorithms: ['HS256'] }) as { id_utilisateur: string };
          authenticatedUserId = decoded.id_utilisateur;
          if (!userSockets.has(authenticatedUserId)) {
            userSockets.set(authenticatedUserId, new Set());
          }
          userSockets.get(authenticatedUserId)!.add(ws);
          ws.send(JSON.stringify({ type: 'AUTH_OK' }));
        } catch {
          ws.send(JSON.stringify({ type: 'AUTH_ERROR', message: 'Token invalide.' }));
          ws.close();
        }
        return;
      }

      ws.send(JSON.stringify({
        type: 'ACK',
        payload: 'Message received by AgriPartners central WebSocket server',
      }));
    } catch {
      ws.send(JSON.stringify({ type: 'ERROR', message: 'Invalid JSON payload' }));
    }
  });

  ws.on('close', () => {
    if (authenticatedUserId) {
      const set = userSockets.get(authenticatedUserId);
      if (set) {
        set.delete(ws);
        if (set.size === 0) userSockets.delete(authenticatedUserId);
      }
    }
  });
});

// Mount AgriNetwork B2B Networking Routes (ULT-06)
registerNetworkRoutes(app, { prisma, authenticateToken, notifyUser });

// Mount Cooperative Governance Routes (ULT-07 — ROG-15, ROG-16)
registerCooperativeRoutes(app, { prisma, authenticateToken, notifyUser });

// ============================================================================
// DATABASE AUTO-SEEDER
// ============================================================================
async function seedDatabaseIfEmpty() {
  try {
    const lotCount = await prisma.lotProduit.count();
    if (lotCount === 0) {
      console.log('🌱 Database has 0 lots. Seeding initial demo lot for cedric...');

      const cedric = await prisma.utilisateur.findFirst({ where: { nom_utilisateur: 'cedric' } });

      if (cedric) {
        // Créer uniquement le lot de démonstration pour l'utilisateur cedric
        const lot1 = await prisma.lotProduit.create({
          data: {
            id_utilisateur: cedric.id_utilisateur,
            variete: 'Manioc Blanc (Tubercules)',
            quantite_disponible: 450.00,
            unite_mesure: 'sac',
            prix_unitaire: 8000.00,
            devise: 'FCFA',
            type_lot: 'Agricole',
            description: 'Manioc de première qualité, fraîchement récolté dans la coopérative de Foumbot. Excellent pour la transformation en manioc râpé ou farine.',
            vente_au_detail: false,
            qr_code_unique: 'AGP-QR-MANIOC-101',
            localisation_stock_latitude: 5.5083,
            localisation_stock_longitude: 10.6275,
            photos: {
              create: [
                { chemin_url: 'https://images.unsplash.com/photo-1590005354167-6da97870c913?auto=format&fit=crop&q=80&w=400' }
              ]
            }
          }
        });
        console.log('✅ Seeded lot:', lot1.variete);
      } else {
        console.log('⚠️ Could not seed: utilisateur cedric non trouvé en base.');
      }
    }
  } catch (err) {
    console.error('❌ Error during seeding:', err);
  }
}

// ============================================================================
// VÉHICULES — CRUD Transporteur (OP-03 flotte de véhicules)
// ============================================================================

// GET /api/vehicules/me — Récupérer mes véhicules
app.get('/api/vehicules/me', authenticateToken, async (req: any, res: any) => {
  try {
    const userId = req.user.id_utilisateur;
    const vehicules = await prisma.vehicule.findMany({
      where: { id_utilisateur: userId },
      orderBy: { immatriculation: 'asc' }
    });
    return res.json(vehicules);
  } catch (error) {
    console.error('Fetch vehicules error:', error);
    return res.status(500).json({ error: 'Erreur lors de la récupération des véhicules.' });
  }
});

// POST /api/vehicules — Enregistrer un véhicule
app.post('/api/vehicules', authenticateToken, async (req: any, res: any) => {
  try {
    const userId = req.user.id_utilisateur;
    const { immatriculation, type_vehicule, capacite_poids, capacite_volume, localite_vehicule, presence_capteur_iot } = req.body;

    // Input validation
    if (!immatriculation || typeof immatriculation !== 'string' || immatriculation.trim().length < 2) {
      return res.status(400).json({ error: 'Immatriculation invalide (min 2 caractères).' });
    }
    if (!type_vehicule || typeof type_vehicule !== 'string' || type_vehicule.trim().length < 2) {
      return res.status(400).json({ error: 'Type de véhicule invalide.' });
    }
    const poids = parseInt(capacite_poids, 10);
    if (isNaN(poids) || poids <= 0) {
      return res.status(400).json({ error: 'Capacité poids invalide (doit être > 0 kg).' });
    }
    const volume = parseFloat(capacite_volume) || 0;

    const vehicule = await prisma.vehicule.create({
      data: {
        id_utilisateur: userId,
        immatriculation: String(immatriculation).trim().substring(0, 30),
        type_vehicule: String(type_vehicule).trim().substring(0, 50),
        capacite_poids: poids,
        capacite_volume: volume > 0 ? volume : 0,
        localite_vehicule: typeof localite_vehicule === 'string' ? localite_vehicule.trim().substring(0, 100) : 'Non renseignée',
        presence_capteur_iot: presence_capteur_iot === true || presence_capteur_iot === 'true',
        disponible: true
      }
    });

    return res.status(201).json(vehicule);
  } catch (error: any) {
    if (error?.code === 'P2002') {
      return res.status(409).json({ error: 'Un véhicule avec cette immatriculation existe déjà.' });
    }
    console.error('Create vehicule error:', error);
    return res.status(500).json({ error: 'Erreur lors de l\'enregistrement du véhicule.' });
  }
});

// DELETE /api/vehicules/:id — Supprimer un véhicule
app.delete('/api/vehicules/:id', authenticateToken, async (req: any, res: any) => {
  try {
    const vehiculeId = req.params.id;
    if (!UUID_REGEX_GLOBAL.test(vehiculeId)) return res.status(400).json({ error: 'ID véhicule invalide.' });
    const userId = req.user.id_utilisateur;

    const existing = await prisma.vehicule.findUnique({ where: { id_vehicule: vehiculeId } });
    if (!existing) return res.status(404).json({ error: 'Véhicule introuvable.' });
    if (existing.id_utilisateur !== userId) {
      return res.status(403).json({ error: 'Vous n\'êtes pas propriétaire de ce véhicule.' });
    }

    await prisma.vehicule.delete({ where: { id_vehicule: vehiculeId } });
    return res.json({ message: 'Véhicule supprimé.' });
  } catch (error) {
    console.error('Delete vehicule error:', error);
    return res.status(500).json({ error: 'Erreur lors de la suppression du véhicule.' });
  }
});

// ============================================================================
// TRAJETS TRANSPORT — OP-09 / OP-10 (Logistique Producteur ↔ Acheteur ↔ Transporteur)
// ============================================================================

async function createAndPushNotification(params: {
  id_utilisateur: string;
  titre: string;
  message: string;
  type: string;
  lien_redirection: string;
  wsPayload?: Record<string, unknown>;
}) {
  const notif = await prisma.notification.create({
    data: {
      id_utilisateur: params.id_utilisateur,
      titre: params.titre.substring(0, 100),
      message: params.message,
      type: params.type.substring(0, 50),
      lien_redirection: params.lien_redirection.substring(0, 255)
    }
  });
  notifyUser(params.id_utilisateur, {
    type: params.type,
    ...(params.wsPayload || {}),
    notification: notif
  });
  return notif;
}

// POST /api/trajets — Créer une demande de transport pour une commande (Acheteur uniquement)
app.post('/api/trajets', authenticateToken, async (req: any, res: any) => {
  try {
    const userId = req.user.id_utilisateur;
    const { id_commande, lieu_chargement, lieu_livraison, date_depart_prevue, devise } = req.body;

    // UUID validation
    if (!id_commande || !UUID_REGEX_GLOBAL.test(id_commande)) {
      return res.status(400).json({ error: 'ID commande invalide.' });
    }

    // Input validation
    if (!lieu_chargement || typeof lieu_chargement !== 'string' || lieu_chargement.trim().length < 2) {
      return res.status(400).json({ error: 'Lieu de chargement invalide.' });
    }
    if (!lieu_livraison || typeof lieu_livraison !== 'string' || lieu_livraison.trim().length < 2) {
      return res.status(400).json({ error: 'Lieu de livraison invalide.' });
    }
    if (!date_depart_prevue) {
      return res.status(400).json({ error: 'Date de départ prévue requise.' });
    }

    // Verify commande exists and user is the buyer (ROG-10 ownership)
    const commande = await prisma.commande.findUnique({
      where: { id_commande },
      include: {
        trajet: true,
        acheteur: { select: { prenom: true, nom: true } },
        compositions: {
          include: {
            lot: { select: { id_utilisateur: true, variete: true } }
          }
        }
      }
    });

    if (!commande) return res.status(404).json({ error: 'Commande introuvable.' });
    if (commande.id_utilisateur !== userId) {
      return res.status(403).json({ error: 'Seul l\'acheteur de la commande peut créer une offre de transport.' });
    }

    // 1:1 constraint — only one trajet per commande
    if (commande.trajet) {
      return res.status(409).json({ error: 'Un trajet de transport existe déjà pour cette commande.' });
    }

    const trajet = await prisma.trajetTransport.create({
      data: {
        id_commande,
        lieu_chargement: String(lieu_chargement).trim().substring(0, 255),
        lieu_livraison: String(lieu_livraison).trim().substring(0, 255),
        date_depart_prevue: new Date(date_depart_prevue),
        devise: typeof devise === 'string' ? devise.trim().substring(0, 5) : 'FCFA',
        statut_transport: "En attente d'offre"
      }
    });

    // Persistent clickable notifications + real-time WS to producers, buyer, and transporters
    const lotLabel = commande.compositions[0]?.lot?.variete || 'votre lot';
    const buyerName = commande.acheteur ? `${commande.acheteur.prenom} ${commande.acheteur.nom}` : "L'acheteur";
    const link = `/?trajet=${trajet.id_trajet}`;
    const producerIds = Array.from(new Set(commande.compositions.map((c) => c.lot.id_utilisateur)));

    await Promise.all([
      ...producerIds.map((producerId) =>
        createAndPushNotification({
          id_utilisateur: producerId,
          titre: 'Offre de transport lancée',
          message: `${buyerName} a publié une demande de transport pour ${lotLabel} (${trajet.lieu_chargement} → ${trajet.lieu_livraison}).`,
          type: 'TRANSPORT_NEW',
          lien_redirection: link,
          wsPayload: { id_trajet: trajet.id_trajet, id_commande }
        })
      ),
      createAndPushNotification({
        id_utilisateur: userId,
        titre: 'Offre de transport publiée',
        message: `Votre demande de transport pour ${lotLabel} (${trajet.lieu_chargement} → ${trajet.lieu_livraison}) est ouverte aux transporteurs.`,
        type: 'TRANSPORT_NEW',
        lien_redirection: link,
        wsPayload: { id_trajet: trajet.id_trajet, id_commande }
      })
    ]);

    const transporters = await prisma.utilisateur.findMany({
      where: {
        type_acteur: 'Transporteur',
        id_utilisateur: { notIn: [userId, ...producerIds] }
      },
      select: { id_utilisateur: true },
      take: 50
    });
    if (transporters.length > 0) {
      await Promise.all(
        transporters.map((tr) =>
          createAndPushNotification({
            id_utilisateur: tr.id_utilisateur,
            titre: 'Nouvelle demande de transport',
            message: `Trajet disponible pour ${lotLabel} : ${trajet.lieu_chargement} → ${trajet.lieu_livraison}.`,
            type: 'TRANSPORT_NEW',
            lien_redirection: link,
            wsPayload: { id_trajet: trajet.id_trajet, id_commande }
          })
        )
      );
    }

    return res.status(201).json(trajet);
  } catch (error) {
    console.error('Create trajet error:', error);
    return res.status(500).json({ error: 'Erreur lors de la création du trajet.' });
  }
});

// GET /api/trajets/disponibles — Lister les trajets ouverts (pour Transporteurs)
app.get('/api/trajets/disponibles', authenticateToken, async (req: any, res: any) => {
  try {
    const trajets = await prisma.trajetTransport.findMany({
      where: { statut_transport: "En attente d'offre" },
      include: {
        commande: {
          include: {
            acheteur: { select: { nom: true, prenom: true, localite: true, type_acteur: true } },
            compositions: {
              include: {
                lot: {
                  include: {
                    proprietaire: { select: { nom: true, prenom: true, localite: true } },
                    photos: { take: 1, select: { chemin_url: true } }
                  }
                }
              }
            }
          }
        },
        candidatures: {
          select: { id_vehicule: true }
        }
      },
      orderBy: { date_depart_prevue: 'asc' }
    });

    return res.json(trajets);
  } catch (error) {
    console.error('Fetch trajets disponibles error:', error);
    return res.status(500).json({ error: 'Erreur lors de la récupération des trajets.' });
  }
});

// POST /api/trajets/:id/candidatures — Soumettre une candidature transport (OP-09)
app.post('/api/trajets/:id/candidatures', authenticateToken, async (req: any, res: any) => {
  try {
    const trajetId = req.params.id;
    if (!UUID_REGEX_GLOBAL.test(trajetId)) return res.status(400).json({ error: 'ID trajet invalide.' });

    const userId = req.user.id_utilisateur;
    const { id_vehicule, tarif_propose, devise } = req.body;

    // Validate vehicle ID
    if (!id_vehicule || !UUID_REGEX_GLOBAL.test(id_vehicule)) {
      return res.status(400).json({ error: 'ID véhicule invalide.' });
    }

    // Validate tarif
    const tarif = parseFloat(tarif_propose);
    if (isNaN(tarif) || tarif <= 0) {
      return res.status(400).json({ error: 'Tarif invalide (doit être > 0).' });
    }

    // Check trajet exists and is open
    const trajet = await prisma.trajetTransport.findUnique({
      where: { id_trajet: trajetId },
      include: {
        commande: {
          include: {
            compositions: {
              include: {
                lot: { select: { id_utilisateur: true, variete: true } }
              }
            }
          }
        }
      }
    });

    if (!trajet) return res.status(404).json({ error: 'Trajet introuvable.' });
    if (trajet.statut_transport !== "En attente d'offre") {
      return res.status(400).json({ error: 'Ce trajet n\'accepte plus de candidatures.' });
    }

    // Verify vehicle ownership (ROG-10)
    const vehicule = await prisma.vehicule.findUnique({
      where: { id_vehicule }
    });

    if (!vehicule) return res.status(404).json({ error: 'Véhicule introuvable.' });
    if (vehicule.id_utilisateur !== userId) {
      return res.status(403).json({ error: 'Ce véhicule ne vous appartient pas.' });
    }

    // Check for duplicate candidature (same trajet + same vehicule)
    const existing = await prisma.candidatureTransport.findUnique({
      where: { id_trajet_id_vehicule: { id_trajet: trajetId, id_vehicule } }
    });
    if (existing) {
      return res.status(409).json({ error: 'Vous avez déjà soumis une candidature avec ce véhicule pour ce trajet.' });
    }

    const candidatureDevise = typeof devise === 'string' ? devise.trim().substring(0, 5) : 'FCFA';
    const candidature = await prisma.candidatureTransport.create({
      data: {
        id_trajet: trajetId,
        id_vehicule,
        tarif_propose: tarif,
        devise: candidatureDevise,
        statut_candidature: 'En attente'
      },
      include: {
        vehicule: {
          include: {
            proprietaire: { select: { nom: true, prenom: true, telephone: true, localite: true } }
          }
        }
      }
    });

    // Notify BOTH sides (Producers, Buyer, AND Transporter) with clickable link to the transport offer
    const transporterName = candidature.vehicule.proprietaire
      ? `${candidature.vehicule.proprietaire.prenom} ${candidature.vehicule.proprietaire.nom}`
      : 'Un transporteur';
    const lotLabel = trajet.commande.compositions[0]?.lot?.variete || 'votre commande';
    const routeLabel = `${trajet.lieu_chargement} → ${trajet.lieu_livraison}`;
    const link = `/?trajet=${trajetId}`;
    const producerIds = Array.from(new Set(trajet.commande.compositions.map((c) => c.lot.id_utilisateur)));

    const notifTasks: Promise<any>[] = [];
    for (const producerId of producerIds) {
      if (producerId === userId) continue;
      notifTasks.push(
        createAndPushNotification({
          id_utilisateur: producerId,
          titre: 'Nouvelle offre de transporteur',
          message: `${transporterName} (${vehicule.type_vehicule}) propose ${tarif.toLocaleString()} ${candidatureDevise} pour ${lotLabel} (${routeLabel}).`,
          type: 'TRANSPORT_CANDIDATURE',
          lien_redirection: link,
          wsPayload: { id_trajet: trajetId, id_vehicule }
        })
      );
    }
    if (trajet.commande.id_utilisateur !== userId && !producerIds.includes(trajet.commande.id_utilisateur)) {
      notifTasks.push(
        createAndPushNotification({
          id_utilisateur: trajet.commande.id_utilisateur,
          titre: 'Nouvelle candidature transport',
          message: `${transporterName} (${vehicule.type_vehicule}) propose ${tarif.toLocaleString()} ${candidatureDevise} pour ${lotLabel} (${routeLabel}).`,
          type: 'TRANSPORT_CANDIDATURE',
          lien_redirection: link,
          wsPayload: { id_trajet: trajetId, id_vehicule }
        })
      );
    }
    // Confirmation notification to the transporter side as well (both sides notified with offer link)
    notifTasks.push(
      createAndPushNotification({
        id_utilisateur: userId,
        titre: 'Candidature transport envoyée',
        message: `Votre offre de ${tarif.toLocaleString()} ${candidatureDevise} pour ${lotLabel} (${routeLabel}) a été transmise au producteur et à l'acheteur.`,
        type: 'TRANSPORT_CANDIDATURE',
        lien_redirection: link,
        wsPayload: { id_trajet: trajetId, id_vehicule }
      })
    );
    await Promise.all(notifTasks);

    return res.status(201).json(candidature);
  } catch (error) {
    console.error('Create candidature error:', error);
    return res.status(500).json({ error: 'Erreur lors de la soumission de la candidature.' });
  }
});

// GET /api/trajets/:id/candidatures — Voir les candidatures d'un trajet (Acheteur ou Producteur concerné)
app.get('/api/trajets/:id/candidatures', authenticateToken, async (req: any, res: any) => {
  try {
    const trajetId = req.params.id;
    if (!UUID_REGEX_GLOBAL.test(trajetId)) return res.status(400).json({ error: 'ID trajet invalide.' });
    const userId = req.user.id_utilisateur;

    const trajet = await prisma.trajetTransport.findUnique({
      where: { id_trajet: trajetId },
      include: {
        commande: {
          include: {
            compositions: { include: { lot: { select: { id_utilisateur: true } } } }
          }
        }
      }
    });
    if (!trajet) return res.status(404).json({ error: 'Trajet introuvable.' });

    const isBuyer = trajet.commande.id_utilisateur === userId;
    const isProducer = trajet.commande.compositions.some((c) => c.lot.id_utilisateur === userId);
    if (!isBuyer && !isProducer && req.user.is_admin !== true) {
      return res.status(403).json({ error: 'Accès non autorisé aux candidatures de ce trajet.' });
    }

    const candidatures = await prisma.candidatureTransport.findMany({
      where: { id_trajet: trajetId },
      include: {
        vehicule: {
          include: {
            proprietaire: { select: { id_utilisateur: true, nom: true, prenom: true, telephone: true, localite: true, type_acteur: true } }
          }
        }
      },
      orderBy: { date_soumission: 'asc' }
    });

    return res.json(candidatures);
  } catch (error) {
    console.error('Fetch candidatures error:', error);
    return res.status(500).json({ error: 'Erreur lors de la récupération des candidatures.' });
  }
});

// PUT /api/trajets/:id/assign — Affecter un transporteur (OP-10)
app.put('/api/trajets/:id/assign', authenticateToken, async (req: any, res: any) => {
  try {
    const trajetId = req.params.id;
    if (!UUID_REGEX_GLOBAL.test(trajetId)) return res.status(400).json({ error: 'ID trajet invalide.' });

    const userId = req.user.id_utilisateur;
    const { id_vehicule } = req.body;

    if (!id_vehicule || !UUID_REGEX_GLOBAL.test(id_vehicule)) {
      return res.status(400).json({ error: 'ID véhicule invalide.' });
    }

    // Fetch trajet with commande, producers, and candidatures for ownership check & notifications
    const trajet = await prisma.trajetTransport.findUnique({
      where: { id_trajet: trajetId },
      include: {
        commande: {
          include: {
            compositions: {
              include: {
                lot: { select: { id_utilisateur: true, variete: true } }
              }
            }
          }
        },
        candidatures: {
          include: {
            vehicule: {
              include: {
                proprietaire: { select: { id_utilisateur: true, prenom: true, nom: true } }
              }
            }
          }
        }
      }
    });

    if (!trajet) return res.status(404).json({ error: 'Trajet introuvable.' });

    // Only the buyer who created the commande can assign (OP-10)
    if (trajet.commande.id_utilisateur !== userId) {
      return res.status(403).json({ error: 'Seul l\'acheteur peut affecter un transporteur.' });
    }

    if (trajet.statut_transport !== "En attente d'offre") {
      return res.status(400).json({ error: 'Ce trajet a déjà été affecté.' });
    }

    // Find the candidature for the chosen vehicle
    const candidature = trajet.candidatures.find((c) => c.id_vehicule === id_vehicule);
    if (!candidature) {
      return res.status(404).json({ error: 'Aucune candidature trouvée pour ce véhicule.' });
    }

    // Atomic transaction: assign vehicle, accept candidature, refuse others
    const result = await prisma.$transaction(async (tx) => {
      // 1. Update trajet — assign vehicle and change status
      const updatedTrajet = await tx.trajetTransport.update({
        where: { id_trajet: trajetId },
        data: {
          id_vehicule,
          tarif_transport: candidature.tarif_propose,
          statut_transport: 'Affecté'
        }
      });

      // 2. Accept the chosen candidature
      await tx.candidatureTransport.update({
        where: { id_trajet_id_vehicule: { id_trajet: trajetId, id_vehicule } },
        data: { statut_candidature: 'Acceptée' }
      });

      // 3. Refuse all other candidatures for this trajet
      await tx.candidatureTransport.updateMany({
        where: {
          id_trajet: trajetId,
          id_vehicule: { not: id_vehicule },
          statut_candidature: 'En attente'
        },
        data: { statut_candidature: 'Refusée' }
      });

      // 4. Mark vehicle as unavailable
      await tx.vehicule.update({
        where: { id_vehicule },
        data: { disponible: false }
      });

      return updatedTrajet;
    });

    // Notify ALL sides (Assigned Transporter, Producers, Buyer, and Refused Transporters) with clickable offer link
    const assignedTransporterId = candidature.vehicule.id_utilisateur;
    const transporterName = candidature.vehicule.proprietaire
      ? `${candidature.vehicule.proprietaire.prenom} ${candidature.vehicule.proprietaire.nom}`
      : 'Un transporteur';
    const lotLabel = trajet.commande.compositions[0]?.lot?.variete || 'la commande';
    const routeLabel = `${trajet.lieu_chargement} → ${trajet.lieu_livraison}`;
    const link = `/?trajet=${trajetId}`;
    const producerIds = Array.from(new Set(trajet.commande.compositions.map((c) => c.lot.id_utilisateur)));

    const assignNotifs: Promise<any>[] = [
      createAndPushNotification({
        id_utilisateur: assignedTransporterId,
        titre: 'Mission de transport confirmée',
        message: `Votre offre (${Number(candidature.tarif_propose).toLocaleString()} ${candidature.devise}) pour ${lotLabel} (${routeLabel}) a été retenue !`,
        type: 'TRANSPORT_ASSIGNED',
        lien_redirection: link,
        wsPayload: { id_trajet: trajetId, statut_transport: 'Affecté' }
      }),
      ...producerIds
        .filter((pid) => pid !== assignedTransporterId)
        .map((pid) =>
          createAndPushNotification({
            id_utilisateur: pid,
            titre: 'Transporteur affecté à votre lot',
            message: `${transporterName} (${candidature.vehicule.type_vehicule} — ${candidature.vehicule.immatriculation}) assurera le transport de ${lotLabel} (${routeLabel}).`,
            type: 'TRANSPORT_ASSIGNED',
            lien_redirection: link,
            wsPayload: { id_trajet: trajetId, statut_transport: 'Affecté' }
          })
        )
    ];

    if (!producerIds.includes(userId) && userId !== assignedTransporterId) {
      assignNotifs.push(
        createAndPushNotification({
          id_utilisateur: userId,
          titre: 'Transporteur affecté',
          message: `${transporterName} (${candidature.vehicule.type_vehicule}) a été affecté au trajet ${routeLabel} pour ${lotLabel}.`,
          type: 'TRANSPORT_ASSIGNED',
          lien_redirection: link,
          wsPayload: { id_trajet: trajetId, statut_transport: 'Affecté' }
        })
      );
    }

    const refusedTransporterIds = Array.from(
      new Set(
        trajet.candidatures
          .filter((c) => c.id_vehicule !== id_vehicule && c.statut_candidature === 'En attente')
          .map((c) => c.vehicule.id_utilisateur)
          .filter((tid) => tid !== assignedTransporterId)
      )
    );
    for (const refusedId of refusedTransporterIds) {
      assignNotifs.push(
        createAndPushNotification({
          id_utilisateur: refusedId,
          titre: 'Candidature transport non retenue',
          message: `Un autre transporteur a été sélectionné pour le trajet ${routeLabel} (${lotLabel}).`,
          type: 'TRANSPORT_ASSIGNED',
          lien_redirection: link,
          wsPayload: { id_trajet: trajetId, statut_transport: 'Affecté' }
        })
      );
    }

    await Promise.all(assignNotifs);

    return res.json({ trajet: result, message: 'Transporteur affecté avec succès.' });
  } catch (error) {
    console.error('Assign trajet error:', error);
    return res.status(500).json({ error: 'Erreur lors de l\'affectation du transporteur.' });
  }
});

// GET /api/trajets/mes-candidatures — Mes candidatures en tant que Transporteur
app.get('/api/trajets/mes-candidatures', authenticateToken, async (req: any, res: any) => {
  try {
    const userId = req.user.id_utilisateur;

    // Find all candidatures for vehicles owned by this user
    const candidatures = await prisma.candidatureTransport.findMany({
      where: {
        vehicule: { id_utilisateur: userId }
      },
      include: {
        vehicule: true,
        trajet: {
          include: {
            commande: {
              include: {
                acheteur: { select: { nom: true, prenom: true, localite: true, type_acteur: true } },
                compositions: {
                  include: {
                    lot: {
                      include: {
                        proprietaire: { select: { nom: true, prenom: true, localite: true } },
                        photos: { take: 1, select: { chemin_url: true } }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      },
      orderBy: { date_soumission: 'desc' }
    });

    return res.json(candidatures);
  } catch (error) {
    console.error('Fetch mes candidatures error:', error);
    return res.status(500).json({ error: 'Erreur lors de la récupération de vos candidatures.' });
  }
});

// GET /api/trajets/mes-courses — Mes trajets assignés (en tant que Transporteur)
app.get('/api/trajets/mes-courses', authenticateToken, async (req: any, res: any) => {
  try {
    const userId = req.user.id_utilisateur;

    const trajets = await prisma.trajetTransport.findMany({
      where: {
        vehicule: { id_utilisateur: userId }
      },
      include: {
        vehicule: true,
        candidatures: {
          where: { statut_candidature: 'Acceptée' },
          select: { date_soumission: true },
          take: 1
        },
        commande: {
          include: {
            evaluations: {
              select: { id_auteur: true, id_cible: true, note: true }
            },
            acheteur: { select: { id_utilisateur: true, nom: true, prenom: true, telephone: true, localite: true, type_acteur: true } },
            compositions: {
              include: {
                lot: {
                  include: {
                    proprietaire: { select: { id_utilisateur: true, nom: true, prenom: true, telephone: true, localite: true } },
                    photos: { take: 1, select: { chemin_url: true } }
                  }
                }
              }
            }
          }
        }
      }
    });

    // Tri par ordre d'arrivée (le plus récent en tête de liste)
    const getArrivalTs = (t: any) => {
      const candTs = t.candidatures?.[0]?.date_soumission ? new Date(t.candidatures[0].date_soumission).getTime() : 0;
      const cmdTs = t.commande?.date_creation ? new Date(t.commande.date_creation).getTime() : 0;
      return Math.max(candTs, cmdTs);
    };

    const sortedTrajets = trajets
      .map((t) => ({
        ...t,
        date_arrivee: t.candidatures?.[0]?.date_soumission || t.commande?.date_creation || t.date_depart_prevue
      }))
      .sort((a, b) => getArrivalTs(b) - getArrivalTs(a));

    return res.json(sortedTrajets);
  } catch (error) {
    console.error('Fetch mes courses error:', error);
    return res.status(500).json({ error: 'Erreur lors de la récupération de vos courses.' });
  }
});

// PUT /api/trajets/:id/livraison — Marquer un trajet comme livré
app.put('/api/trajets/:id/livraison', authenticateToken, async (req: any, res: any) => {
  try {
    const trajetId = req.params.id;
    if (!UUID_REGEX_GLOBAL.test(trajetId)) {
      return res.status(400).json({ error: 'ID trajet invalide.' });
    }
    const userId = req.user.id_utilisateur;

    // Vérifier que le trajet appartient à un véhicule de ce transporteur
    const trajet = await prisma.trajetTransport.findUnique({
      where: { id_trajet: trajetId },
      include: {
        vehicule: {
          include: {
            proprietaire: { select: { prenom: true, nom: true } }
          }
        },
        commande: {
          include: {
            compositions: {
              include: {
                lot: { select: { id_utilisateur: true, variete: true } }
              }
            }
          }
        }
      }
    });

    if (!trajet) {
      return res.status(404).json({ error: 'Trajet non trouvé.' });
    }

    if (trajet.vehicule?.id_utilisateur !== userId) {
      return res.status(403).json({ error: 'Non autorisé à modifier ce trajet.' });
    }

    if (trajet.statut_transport === 'Livré') {
      return res.status(400).json({ error: 'Le trajet est déjà livré.' });
    }

    // Mettre à jour le trajet
    await prisma.trajetTransport.update({
      where: { id_trajet: trajetId },
      data: {
        statut_transport: 'Livré',
        date_livraison_effective: new Date()
      }
    });

    // Rendre le véhicule disponible
    if (trajet.id_vehicule) {
      await prisma.vehicule.update({
        where: { id_vehicule: trajet.id_vehicule },
        data: { disponible: true }
      });
    }

    // Notify BOTH sides (Producers, Buyer, AND Transporter) with clickable link to the transport offer
    const transporterName = trajet.vehicule?.proprietaire
      ? `${trajet.vehicule.proprietaire.prenom} ${trajet.vehicule.proprietaire.nom}`
      : 'Le transporteur';
    const lotLabel = trajet.commande.compositions[0]?.lot?.variete || 'votre lot';
    const routeLabel = `${trajet.lieu_chargement} → ${trajet.lieu_livraison}`;
    const link = `/?trajet=${trajetId}`;
    const producerIds = Array.from(new Set(trajet.commande.compositions.map((c) => c.lot.id_utilisateur)));

    const deliveryNotifs: Promise<any>[] = [
      ...producerIds
        .filter((pid) => pid !== userId)
        .map((pid) =>
          createAndPushNotification({
            id_utilisateur: pid,
            titre: 'Livraison confirmée par le transporteur',
            message: `${transporterName} a confirmé la livraison de ${lotLabel} (${routeLabel}).`,
            type: 'TRANSPORT_DELIVERED',
            lien_redirection: link,
            wsPayload: { id_trajet: trajetId, statut_transport: 'Livré' }
          })
        ),
      createAndPushNotification({
        id_utilisateur: userId,
        titre: 'Livraison enregistrée',
        message: `La livraison de ${lotLabel} (${routeLabel}) a été confirmée. Votre véhicule est de nouveau disponible.`,
        type: 'TRANSPORT_DELIVERED',
        lien_redirection: link,
        wsPayload: { id_trajet: trajetId, statut_transport: 'Livré' }
      })
    ];

    if (trajet.commande.id_utilisateur !== userId && !producerIds.includes(trajet.commande.id_utilisateur)) {
      deliveryNotifs.push(
        createAndPushNotification({
          id_utilisateur: trajet.commande.id_utilisateur,
          titre: 'Commande livrée par le transporteur',
          message: `${transporterName} a marqué la livraison de ${lotLabel} (${routeLabel}) comme effectuée.`,
          type: 'TRANSPORT_DELIVERED',
          lien_redirection: link,
          wsPayload: { id_trajet: trajetId, statut_transport: 'Livré' }
        })
      );
    }

    await Promise.all(deliveryNotifs);

    return res.json({ message: 'Livraison confirmée avec succès. Véhicule libéré.' });
  } catch (error) {
    console.error('Confirm livraison error:', error);
    return res.status(500).json({ error: 'Erreur lors de la confirmation de la livraison.' });
  }
});

// GET /api/trajets/:id — Consulter le détail d'une offre de transport (Participant autorisé uniquement)
app.get('/api/trajets/:id', authenticateToken, async (req: any, res: any) => {
  try {
    const trajetId = String(req.params.id);
    if (!UUID_REGEX_GLOBAL.test(trajetId)) {
      return res.status(400).json({ error: 'ID trajet invalide.' });
    }
    const userId = req.user.id_utilisateur;
    const userRole = req.user.type_acteur;

    const trajet = await prisma.trajetTransport.findUnique({
      where: { id_trajet: trajetId },
      include: {
        vehicule: {
          include: {
            proprietaire: { select: { id_utilisateur: true, nom: true, prenom: true, telephone: true, localite: true } }
          }
        },
        commande: {
          include: {
            acheteur: { select: { id_utilisateur: true, nom: true, prenom: true, telephone: true, localite: true, type_acteur: true } },
            compositions: {
              include: {
                lot: {
                  include: {
                    proprietaire: { select: { id_utilisateur: true, nom: true, prenom: true, telephone: true, localite: true } },
                    photos: { take: 1, select: { chemin_url: true } }
                  }
                }
              }
            }
          }
        },
        candidatures: {
          include: {
            vehicule: {
              include: {
                proprietaire: { select: { id_utilisateur: true, nom: true, prenom: true, telephone: true, localite: true } }
              }
            }
          },
          orderBy: { date_soumission: 'asc' }
        }
      }
    });

    if (!trajet) return res.status(404).json({ error: 'Offre de transport introuvable.' });

    const isBuyer = trajet.commande.id_utilisateur === userId;
    const isProducer = trajet.commande.compositions.some((c) => c.lot.id_utilisateur === userId);
    const isAssignedTransporter = trajet.vehicule?.id_utilisateur === userId;
    const hasApplied = trajet.candidatures.some((c) => c.vehicule.id_utilisateur === userId);
    const isOpenForTransporter = userRole === 'Transporteur' && trajet.statut_transport === "En attente d'offre";

    if (!isBuyer && !isProducer && !isAssignedTransporter && !hasApplied && !isOpenForTransporter && req.user.is_admin !== true) {
      return res.status(403).json({ error: 'Accès non autorisé à cette offre de transport.' });
    }

    // Mark unread notifications for this transport offer as read for the viewing user
    await prisma.notification.updateMany({
      where: { id_utilisateur: userId, lien_redirection: `/?trajet=${trajetId}`, lue: false },
      data: { lue: true }
    });

    // Privacy: transporters only see their own candidatures (buyers/producers/admins see all candidatures)
    const responseTrajet =
      isBuyer || isProducer || req.user.is_admin === true
        ? trajet
        : {
          ...trajet,
          candidatures: trajet.candidatures.filter((c) => c.vehicule.id_utilisateur === userId)
        };

    return res.json(responseTrajet);
  } catch (error) {
    console.error('Fetch trajet detail error:', error);
    return res.status(500).json({ error: 'Erreur lors de la récupération de l\'offre de transport.' });
  }
});

// ============================================================================
// ADMIN PANEL — Gestion Utilisateurs, Lots, Articles
// ============================================================================

// Middleware: only admin users (is_admin field)
const isAdmin = (req: any, res: any, next: any) => {
  const user = (req as any).user;
  if (!user) return res.status(401).json({ error: 'Non authentifié.' });
  // Allow only users with is_admin = true
  if (user.is_admin === true) {
    return next();
  }
  return res.status(403).json({ error: 'Accès réservé aux administrateurs.' });
};

// GET /api/admin/users — Liste tous les utilisateurs
app.get('/api/admin/users', authenticateToken, isAdmin, async (_req: any, res: any) => {
  try {
    const users = await prisma.utilisateur.findMany({
      select: {
        id_utilisateur: true, nom: true, prenom: true, nom_utilisateur: true,
        email: true, telephone: true, type_acteur: true, statut_compte: true,
        localite: true, solde_portefeuille: true, date_inscription: true,
        _count: { select: { lots: true, commandes: true, articles: true, bids: true } }
      },
      orderBy: { date_inscription: 'desc' }
    });
    return res.json(users);
  } catch (error) {
    console.error('Admin fetch users error:', error);
    return res.status(500).json({ error: 'Erreur.' });
  }
});

// PUT /api/admin/users/:id — Modifier un utilisateur
app.put('/api/admin/users/:id', authenticateToken, isAdmin, async (req: any, res: any) => {
  try {
    const userId = req.params.id;
    if (!UUID_REGEX_GLOBAL.test(userId)) return res.status(400).json({ error: 'ID invalide.' });

    const { nom, prenom, email, telephone, type_acteur, statut_compte, localite } = req.body;
    const updateData: any = {};
    if (nom) updateData.nom = String(nom).trim().substring(0, 100);
    if (prenom) updateData.prenom = String(prenom).trim().substring(0, 100);
    if (email) updateData.email = String(email).trim().substring(0, 150);
    if (telephone) updateData.telephone = String(telephone).trim().substring(0, 20);
    if (type_acteur) updateData.type_acteur = String(type_acteur).trim();
    if (statut_compte) updateData.statut_compte = String(statut_compte).trim();
    if (localite) updateData.localite = String(localite).trim().substring(0, 100);

    const updated = await prisma.utilisateur.update({
      where: { id_utilisateur: userId },
      data: updateData
    });
    return res.json(updated);
  } catch (error) {
    console.error('Admin update user error:', error);
    return res.status(500).json({ error: 'Erreur de mise à jour.' });
  }
});

// DELETE /api/admin/users/:id — Supprimer un utilisateur
app.delete('/api/admin/users/:id', authenticateToken, isAdmin, async (req: any, res: any) => {
  try {
    const userId = req.params.id;
    if (!UUID_REGEX_GLOBAL.test(userId)) return res.status(400).json({ error: 'ID invalide.' });
    await prisma.utilisateur.delete({ where: { id_utilisateur: userId } });
    return res.json({ message: 'Utilisateur supprimé.' });
  } catch (error) {
    console.error('Admin delete user error:', error);
    return res.status(500).json({ error: 'Erreur de suppression.' });
  }
});

// GET /api/admin/lots — Liste tous les lots
app.get('/api/admin/lots', authenticateToken, isAdmin, async (_req: any, res: any) => {
  try {
    const lots = await prisma.lotProduit.findMany({
      include: {
        proprietaire: { select: { nom: true, prenom: true, nom_utilisateur: true, type_acteur: true } },
        photos: { take: 1, select: { chemin_url: true } }
      },
      orderBy: { date_recolte: 'desc' }
    });
    return res.json(lots);
  } catch (error) {
    console.error('Admin fetch lots error:', error);
    return res.status(500).json({ error: 'Erreur.' });
  }
});

// DELETE /api/admin/lots/:id — Supprimer un lot
app.delete('/api/admin/lots/:id', authenticateToken, isAdmin, async (req: any, res: any) => {
  try {
    const lotId = req.params.id;
    if (!UUID_REGEX_GLOBAL.test(lotId)) return res.status(400).json({ error: 'ID invalide.' });
    await prisma.lotProduit.delete({ where: { id_lot: lotId } });
    return res.json({ message: 'Lot supprimé.' });
  } catch (error) {
    console.error('Admin delete lot error:', error);
    return res.status(500).json({ error: 'Erreur de suppression.' });
  }
});

// GET /api/admin/articles — Liste tous les articles
app.get('/api/admin/articles', authenticateToken, isAdmin, async (_req: any, res: any) => {
  try {
    const articles = await prisma.articleBlog.findMany({
      include: {
        auteur: { select: { nom: true, prenom: true, nom_utilisateur: true, type_acteur: true } }
      },
      orderBy: { date_publication: 'desc' }
    });
    return res.json(articles);
  } catch (error) {
    console.error('Admin fetch articles error:', error);
    return res.status(500).json({ error: 'Erreur.' });
  }
});

// DELETE /api/admin/articles/:id — Supprimer un article
app.delete('/api/admin/articles/:id', authenticateToken, isAdmin, async (req: any, res: any) => {
  try {
    const articleId = req.params.id;
    if (!UUID_REGEX_GLOBAL.test(articleId)) return res.status(400).json({ error: 'ID invalide.' });
    await prisma.articleBlog.delete({ where: { id_article: articleId } });
    return res.json({ message: 'Article supprimé.' });
  } catch (error) {
    console.error('Admin delete article error:', error);
    return res.status(500).json({ error: 'Erreur de suppression.' });
  }
});

// GET /api/admin/commandes — Liste toutes les commandes
app.get('/api/admin/commandes', authenticateToken, isAdmin, async (_req: any, res: any) => {
  try {
    const commandes = await prisma.commande.findMany({
      include: {
        acheteur: { select: { nom: true, prenom: true, nom_utilisateur: true, type_acteur: true } },
        compositions: {
          include: { lot: { select: { variete: true, categorie_produit: true } } }
        },
        transaction: true
      },
      orderBy: { date_creation: 'desc' }
    });
    return res.json(commandes);
  } catch (error) {
    console.error('Admin fetch commandes error:', error);
    return res.status(500).json({ error: 'Erreur.' });
  }
});

// PUT /api/admin/commandes/:id — Modifier le statut d'une commande
app.put('/api/admin/commandes/:id', authenticateToken, isAdmin, async (req: any, res: any) => {
  try {
    const cmdId = req.params.id;
    if (!UUID_REGEX_GLOBAL.test(cmdId)) return res.status(400).json({ error: 'ID invalide.' });
    const { statut_commande } = req.body;
    const updateData: any = {};
    if (statut_commande) updateData.statut_commande = String(statut_commande).trim();
    const updated = await prisma.commande.update({ where: { id_commande: cmdId }, data: updateData });
    return res.json(updated);
  } catch (error) {
    console.error('Admin update commande error:', error);
    return res.status(500).json({ error: 'Erreur de mise à jour.' });
  }
});

// DELETE /api/admin/commandes/:id — Supprimer une commande
app.delete('/api/admin/commandes/:id', authenticateToken, isAdmin, async (req: any, res: any) => {
  try {
    const cmdId = req.params.id;
    if (!UUID_REGEX_GLOBAL.test(cmdId)) return res.status(400).json({ error: 'ID invalide.' });
    await prisma.commande.delete({ where: { id_commande: cmdId } });
    return res.json({ message: 'Commande supprimée.' });
  } catch (error) {
    console.error('Admin delete commande error:', error);
    return res.status(500).json({ error: 'Erreur de suppression.' });
  }
});

// ============================================================================
// RUN SERVER
// ============================================================================
server.listen(PORT, async () => {
  console.log(`================================================================`);
  console.log(`🌾 AGRIPARTNERS BACKEND API RUNNING ON PORT ${PORT}`);
  console.log(`🔌 WEBSOCKET ENDPOINT ACTIVE AT ws://localhost:${PORT}/ws`);
  console.log(`================================================================`);
  await seedDatabaseIfEmpty();
});
