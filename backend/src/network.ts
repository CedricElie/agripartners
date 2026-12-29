import type { Express, Request, Response, NextFunction } from 'express';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';

// ============================================================================
// AGRINETWORK — MODULE RÉSEAU PROFESSIONNEL B2B (ULT-06)
// Règles appliquées : ROG-01 (PII), ROG-10 (Ownership), ROG-12 (DM Lock),
//                     ROG-13 (Annuaire Opt-In), ROG-14 (Communautés)
// ============================================================================

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Allow-listed public user projection (ROG-01 / ROG-13: zero PII, no password/wallet/GPS)
const PUBLIC_ACTOR_SELECT = {
  id_utilisateur: true,
  nom: true,
  prenom: true,
  nom_utilisateur: true,
  type_acteur: true,
  localite: true,
  bio_professionnelle: true,
  specialites: true,
  date_inscription: true,
} as const;

// Partner projection unlocked ONLY when statut_connexion === 'Acceptee' (ROG-01)
const ACCEPTED_PARTNER_SELECT = {
  ...PUBLIC_ACTOR_SELECT,
  email: true,
  telephone: true,
} as const;

// Zod validation schemas
const updateNetworkProfileSchema = z.object({
  bio_professionnelle: z.string().trim().max(1000).optional().nullable(),
  specialites: z.string().trim().max(255).optional().nullable(),
  visible_annuaire: z.boolean().optional(),
  localite: z.string().trim().min(1).max(100).optional(),
});

const createConnectionSchema = z.object({
  id_destinataire: z.string().regex(UUID_REGEX, 'ID destinataire invalide.'),
  message_invitation: z.string().trim().max(300).optional().nullable(),
});

const respondConnectionSchema = z.object({
  action: z.enum(['Accepter', 'Refuser', 'Bloquer']),
});

const createFollowSchema = z.object({
  type_cible: z.enum(['Utilisateur', 'Cooperative', 'Filiere']),
  id_cible_utilisateur: z.string().regex(UUID_REGEX).optional().nullable(),
  id_cible_cooperative: z.string().regex(UUID_REGEX).optional().nullable(),
  filiere_culture: z.string().trim().min(2).max(100).optional().nullable(),
  region_cible: z.string().trim().max(100).optional().nullable(),
});

const createDirectMessageSchema = z.object({
  contenu_texte: z.string().trim().min(1, 'Message vide.').max(2000, 'Message trop long (2000 caractères max).'),
});

const createCommunitySchema = z.object({
  nom_communaute: z.string().trim().min(3, 'Nom trop court (3 caractères min).').max(150),
  description: z.string().trim().max(1500).optional().nullable(),
  filiere_theme: z.string().trim().min(2).max(100),
  region: z.string().trim().max(100).optional().nullable(),
  type_acces: z.enum(['Publique', 'Sur_Invitation']).optional().default('Publique'),
});

const inviteCommunityMemberSchema = z.object({
  id_utilisateur: z.string().regex(UUID_REGEX, 'ID utilisateur invalide.'),
  role_membre: z.enum(['Membre', 'Moderateur']).optional().default('Membre'),
});

const createCommunityPostSchema = z.object({
  type_publication: z.enum(['Discussion', 'Question', 'Besoin_Groupe', 'Alerte_Marche', 'Reponse']).default('Discussion'),
  titre: z.string().trim().max(200).optional().nullable(),
  contenu: z.string().trim().min(1, 'Le contenu est requis.').max(4000, 'Contenu trop long (4000 caractères max).'),
  id_publication_parent: z.string().regex(UUID_REGEX).optional().nullable(),
});

// Lightweight in-memory sliding-window rate limiter per authenticated user
function createRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction) => {
    const authUser = (req as any).user;
    const key = authUser?.id_utilisateur || req.ip || 'anonymous';
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      return res.status(429).json({ error: 'Trop de requêtes. Veuillez patienter quelques instants.' });
    }
    recent.push(now);
    hits.set(key, recent);
    // Periodic pruning to avoid unbounded memory growth
    if (hits.size > 5000) {
      for (const [k, timestamps] of hits.entries()) {
        if (timestamps.every((ts) => now - ts >= windowMs)) hits.delete(k);
      }
    }
    next();
  };
}

export interface NetworkRouteDeps {
  prisma: PrismaClient;
  authenticateToken: (req: any, res: any, next: any) => any;
  notifyUser: (userId: string, event: Record<string, unknown>) => void;
}

export function registerNetworkRoutes(app: Express, deps: NetworkRouteDeps) {
  const { prisma, authenticateToken, notifyUser } = deps;
  const readLimiter = createRateLimiter(120, 60_000);
  const writeLimiter = createRateLimiter(40, 60_000);

  // Enforce secure headers on all /api/network/* responses
  app.use('/api/network', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });

  // ==========================================================================
  // 0. MON PROFIL ANNUAIRE B2B
  // ==========================================================================
  app.put('/api/network/profile', authenticateToken, writeLimiter, async (req: any, res: Response) => {
    try {
      const parsed = updateNetworkProfileSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Données de profil invalides.' });
      }

      const userId = req.user.id_utilisateur;
      const updated = await prisma.utilisateur.update({
        where: { id_utilisateur: userId },
        data: {
          ...(parsed.data.bio_professionnelle !== undefined ? { bio_professionnelle: parsed.data.bio_professionnelle } : {}),
          ...(parsed.data.specialites !== undefined ? { specialites: parsed.data.specialites } : {}),
          ...(parsed.data.visible_annuaire !== undefined ? { visible_annuaire: parsed.data.visible_annuaire } : {}),
          ...(parsed.data.localite !== undefined ? { localite: parsed.data.localite } : {}),
        },
        select: {
          ...PUBLIC_ACTOR_SELECT,
          visible_annuaire: true,
        },
      });

      return res.json(updated);
    } catch (error) {
      console.error('Network profile update error:', error);
      return res.status(500).json({ error: 'Erreur lors de la mise à jour du profil réseau.' });
    }
  });

  // ==========================================================================
  // 1. PILLAR 3 — ANNUAIRE & DÉCOUVERTE DES ACTEURS (ULT-06.1 / ROG-13)
  // ==========================================================================
  app.get('/api/network/directory', authenticateToken, readLimiter, async (req: any, res: Response) => {
    try {
      const userId = req.user.id_utilisateur;
      const typeActeur = typeof req.query.type_acteur === 'string' ? req.query.type_acteur.trim().slice(0, 40) : '';
      const localite = typeof req.query.localite === 'string' ? req.query.localite.trim().slice(0, 100) : '';
      const specialite = typeof req.query.specialite === 'string' ? req.query.specialite.trim().slice(0, 100) : '';
      const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
      const minRating = req.query.min_rating ? Math.min(5, Math.max(0, Number(req.query.min_rating) || 0)) : 0;
      const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
      const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20));

      const where: any = {
        visible_annuaire: true,
        statut_compte: 'Complet',
        id_utilisateur: { not: userId },
      };

      if (typeActeur) {
        where.type_acteur = typeActeur;
      }
      if (localite) {
        where.localite = { contains: localite, mode: 'insensitive' };
      }
      if (specialite) {
        where.specialites = { contains: specialite, mode: 'insensitive' };
      }
      if (q) {
        where.OR = [
          { nom: { contains: q, mode: 'insensitive' } },
          { prenom: { contains: q, mode: 'insensitive' } },
          { nom_utilisateur: { contains: q, mode: 'insensitive' } },
          { localite: { contains: q, mode: 'insensitive' } },
          { specialites: { contains: q, mode: 'insensitive' } },
          { bio_professionnelle: { contains: q, mode: 'insensitive' } },
        ];
      }

      const [actors, myConnections, myFollows] = await Promise.all([
        prisma.utilisateur.findMany({
          where,
          select: {
            ...PUBLIC_ACTOR_SELECT,
            evaluationsRecues: { select: { note: true } },
            _count: {
              select: {
                lots: true,
                articles: true,
                vehicules: true,
              },
            },
          },
          orderBy: { date_inscription: 'desc' },
          take: 200, // bounded query for safe in-memory rating filter + pagination
        }),
        prisma.connexionPartenaire.findMany({
          where: {
            OR: [{ id_demandeur: userId }, { id_destinataire: userId }],
          },
          select: {
            id_connexion: true,
            id_demandeur: true,
            id_destinataire: true,
            statut_connexion: true,
          },
        }),
        prisma.abonnementReseau.findMany({
          where: { id_abonne: userId, type_cible: 'Utilisateur' },
          select: { id_abonnement: true, id_cible_utilisateur: true },
        }),
      ]);

      const connByUser = new Map<string, { id_connexion: string; statut: string; direction: 'sent' | 'received' }>();
      for (const c of myConnections) {
        const otherId = c.id_demandeur === userId ? c.id_destinataire : c.id_demandeur;
        connByUser.set(otherId, {
          id_connexion: c.id_connexion,
          statut: c.statut_connexion,
          direction: c.id_demandeur === userId ? 'sent' : 'received',
        });
      }

      const followByUser = new Map<string, string>();
      for (const f of myFollows) {
        if (f.id_cible_utilisateur) followByUser.set(f.id_cible_utilisateur, f.id_abonnement);
      }

      const enriched = actors
        .map((actor) => {
          const notes = actor.evaluationsRecues.map((e) => e.note);
          const avgRating = notes.length > 0 ? Number((notes.reduce((a, b) => a + b, 0) / notes.length).toFixed(1)) : 0;
          const conn = connByUser.get(actor.id_utilisateur) || null;
          return {
            id_utilisateur: actor.id_utilisateur,
            nom: actor.nom,
            prenom: actor.prenom,
            nom_utilisateur: actor.nom_utilisateur,
            type_acteur: actor.type_acteur,
            localite: actor.localite,
            bio_professionnelle: actor.bio_professionnelle,
            specialites: actor.specialites,
            date_inscription: actor.date_inscription,
            note_moyenne: avgRating,
            nombre_avis: notes.length,
            stats: actor._count,
            connexion: conn,
            abonnement_id: followByUser.get(actor.id_utilisateur) || null,
          };
        })
        // Hide actors who blocked or were blocked by the caller
        .filter((a) => a.connexion?.statut !== 'Bloquee')
        .filter((a) => a.note_moyenne >= minRating);

      const total = enriched.length;
      const start = (page - 1) * limit;
      const items = enriched.slice(start, start + limit);

      return res.json({ items, total, page, limit });
    } catch (error) {
      console.error('Network directory fetch error:', error);
      return res.status(500).json({ error: "Erreur lors de la consultation de l'annuaire." });
    }
  });

  // List cooperatives for following (Pillar 2 helper)
  app.get('/api/network/cooperatives', authenticateToken, readLimiter, async (_req: any, res: Response) => {
    try {
      const coops = await prisma.cooperative.findMany({
        select: {
          id_cooperative: true,
          nom_cooperative: true,
          description: true,
          localisation_siege: true,
          _count: { select: { adherents: true, abonnes: true } },
        },
        orderBy: { nom_cooperative: 'asc' },
        take: 100,
      });
      return res.json(coops);
    } catch (error) {
      console.error('Network cooperatives fetch error:', error);
      return res.status(500).json({ error: 'Erreur lors de la récupération des coopératives.' });
    }
  });

  // ==========================================================================
  // 2. PILLAR 1 — CONNEXIONS PARTENAIRES (ULT-06.2 / OP-21 / ROG-01)
  // ==========================================================================
  app.get('/api/network/connections', authenticateToken, readLimiter, async (req: any, res: Response) => {
    try {
      const userId = req.user.id_utilisateur;
      const connections = await prisma.connexionPartenaire.findMany({
        where: {
          OR: [{ id_demandeur: userId }, { id_destinataire: userId }],
        },
        include: {
          demandeur: { select: ACCEPTED_PARTNER_SELECT },
          destinataire: { select: ACCEPTED_PARTNER_SELECT },
          messagesDirects: {
            where: { id_destinataire: userId, lu: false },
            select: { id_message_direct: true },
          },
        },
        orderBy: { date_demande: 'desc' },
      });

      const formatPartner = (partner: any, isAccepted: boolean) => {
        if (isAccepted) {
          return partner; // ROG-01: PII unlocked only on mutually accepted connection
        }
        // Strip email and telephone before acceptance or when refused/blocked
        const { email: _e, telephone: _t, ...publicOnly } = partner;
        return publicOnly;
      };

      const accepted: any[] = [];
      const incoming_pending: any[] = [];
      const outgoing_pending: any[] = [];
      const blocked: any[] = [];

      for (const conn of connections) {
        const isSender = conn.id_demandeur === userId;
        const rawOther = isSender ? conn.destinataire : conn.demandeur;
        const isAccepted = conn.statut_connexion === 'Acceptee';
        const item = {
          id_connexion: conn.id_connexion,
          statut_connexion: conn.statut_connexion,
          message_invitation: conn.message_invitation,
          date_demande: conn.date_demande,
          date_reponse: conn.date_reponse,
          direction: isSender ? 'sent' : 'received',
          non_lus: isAccepted ? conn.messagesDirects.length : 0,
          partenaire: formatPartner(rawOther, isAccepted),
        };

        if (conn.statut_connexion === 'Acceptee') {
          accepted.push(item);
        } else if (conn.statut_connexion === 'En attente') {
          if (isSender) outgoing_pending.push(item);
          else incoming_pending.push(item);
        } else if (conn.statut_connexion === 'Bloquee') {
          blocked.push(item);
        }
      }

      return res.json({ accepted, incoming_pending, outgoing_pending, blocked });
    } catch (error) {
      console.error('Network connections fetch error:', error);
      return res.status(500).json({ error: 'Erreur lors de la récupération des connexions.' });
    }
  });

  app.post('/api/network/connections', authenticateToken, writeLimiter, async (req: any, res: Response) => {
    try {
      const parsed = createConnectionSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Données invalides.' });
      }

      const userId = req.user.id_utilisateur;
      const { id_destinataire, message_invitation } = parsed.data;

      if (id_destinataire === userId) {
        return res.status(400).json({ error: 'Vous ne pouvez pas vous envoyer une invitation à vous-même.' });
      }

      const target = await prisma.utilisateur.findUnique({
        where: { id_utilisateur: id_destinataire },
        select: PUBLIC_ACTOR_SELECT,
      });
      if (!target) {
        return res.status(404).json({ error: 'Utilisateur destinataire introuvable.' });
      }

      const existing = await prisma.connexionPartenaire.findFirst({
        where: {
          OR: [
            { id_demandeur: userId, id_destinataire },
            { id_demandeur: id_destinataire, id_destinataire: userId },
          ],
        },
      });

      if (existing) {
        if (existing.statut_connexion === 'Bloquee') {
          return res.status(403).json({ error: 'Connexion impossible avec cet utilisateur.' });
        }
        if (existing.statut_connexion === 'Acceptee') {
          return res.status(409).json({ error: 'Vous êtes déjà partenaires.' });
        }
        if (existing.statut_connexion === 'En attente') {
          return res.status(409).json({ error: 'Une invitation est déjà en attente entre vous.' });
        }
        // If previously refused, re-open cleanly
        const reopened = await prisma.connexionPartenaire.update({
          where: { id_connexion: existing.id_connexion },
          data: {
            id_demandeur: userId,
            id_destinataire,
            statut_connexion: 'En attente',
            message_invitation: message_invitation || null,
            date_demande: new Date(),
            date_reponse: null,
          },
        });
        const sender = await prisma.utilisateur.findUnique({ where: { id_utilisateur: userId }, select: { prenom: true, nom: true, type_acteur: true } });
        await prisma.notification.create({
          data: {
            id_utilisateur: id_destinataire,
            titre: 'Nouvelle demande de connexion réseau',
            message: `${sender ? `${sender.prenom} ${sender.nom} (${sender.type_acteur})` : 'Un partenaire'} souhaite rejoindre votre réseau B2B.`,
            type: 'CONNECTION_INVITE',
            lien_redirection: '/network?tab=partners',
          },
        }).catch(() => {});
        notifyUser(id_destinataire, { type: 'CONNECTION_INVITE', id_connexion: reopened.id_connexion });
        return res.status(201).json(reopened);
      }

      const created = await prisma.connexionPartenaire.create({
        data: {
          id_demandeur: userId,
          id_destinataire,
          message_invitation: message_invitation || null,
          statut_connexion: 'En attente',
        },
      });

      const sender = await prisma.utilisateur.findUnique({ where: { id_utilisateur: userId }, select: { prenom: true, nom: true, type_acteur: true } });
      await prisma.notification.create({
        data: {
          id_utilisateur: id_destinataire,
          titre: 'Nouvelle demande de connexion réseau',
          message: `${sender ? `${sender.prenom} ${sender.nom} (${sender.type_acteur})` : 'Un partenaire'} souhaite rejoindre votre réseau B2B.`,
          type: 'CONNECTION_INVITE',
          lien_redirection: '/network?tab=partners',
        },
      }).catch(() => {});
      notifyUser(id_destinataire, { type: 'CONNECTION_INVITE', id_connexion: created.id_connexion });
      return res.status(201).json(created);
    } catch (error) {
      console.error('Network connection create error:', error);
      return res.status(500).json({ error: "Erreur lors de l'envoi de l'invitation." });
    }
  });

  app.put('/api/network/connections/:id/respond', authenticateToken, writeLimiter, async (req: any, res: Response) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ error: 'ID connexion invalide.' });

      const parsed = respondConnectionSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Action invalide (Accepter, Refuser ou Bloquer).' });
      }

      const userId = req.user.id_utilisateur;
      const conn = await prisma.connexionPartenaire.findUnique({ where: { id_connexion: id } });
      if (!conn) return res.status(404).json({ error: 'Connexion introuvable.' });

      const isParticipant = conn.id_demandeur === userId || conn.id_destinataire === userId;
      if (!isParticipant) {
        return res.status(403).json({ error: 'Accès refusé.' });
      }

      const { action } = parsed.data;
      if (action === 'Accepter' || action === 'Refuser') {
        if (conn.id_destinataire !== userId || conn.statut_connexion !== 'En attente') {
          return res.status(403).json({ error: 'Seul le destinataire peut accepter ou refuser une invitation en attente.' });
        }
      }

      const nextStatus = action === 'Accepter' ? 'Acceptee' : action === 'Refuser' ? 'Refusee' : 'Bloquee';
      const updated = await prisma.connexionPartenaire.update({
        where: { id_connexion: id },
        data: {
          statut_connexion: nextStatus,
          date_reponse: new Date(),
        },
      });

      const otherId = conn.id_demandeur === userId ? conn.id_destinataire : conn.id_demandeur;
      const responder = await prisma.utilisateur.findUnique({ where: { id_utilisateur: userId }, select: { prenom: true, nom: true } });
      await prisma.notification.create({
        data: {
          id_utilisateur: otherId,
          titre: nextStatus === 'Acceptee' ? 'Connexion réseau acceptée' : 'Demande de connexion mise à jour',
          message: `${responder ? `${responder.prenom} ${responder.nom}` : 'Votre partenaire'} a ${nextStatus === 'Acceptee' ? 'accepté votre invitation réseau.' : 'répondu à votre demande de connexion.'}`,
          type: 'CONNECTION_UPDATED',
          lien_redirection: '/network?tab=partners',
        },
      }).catch(() => {});
      notifyUser(otherId, { type: 'CONNECTION_UPDATED', id_connexion: id, statut_connexion: nextStatus });

      return res.json(updated);
    } catch (error) {
      console.error('Network connection respond error:', error);
      return res.status(500).json({ error: 'Erreur lors de la réponse à la connexion.' });
    }
  });

  app.delete('/api/network/connections/:id', authenticateToken, writeLimiter, async (req: any, res: Response) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ error: 'ID connexion invalide.' });

      const userId = req.user.id_utilisateur;
      const conn = await prisma.connexionPartenaire.findUnique({ where: { id_connexion: id } });
      if (!conn) return res.status(404).json({ error: 'Connexion introuvable.' });

      if (conn.id_demandeur !== userId && conn.id_destinataire !== userId) {
        return res.status(403).json({ error: 'Accès refusé.' });
      }
      if (conn.statut_connexion === 'Bloquee') {
        return res.status(403).json({ error: 'Une connexion bloquée ne peut pas être supprimée ainsi.' });
      }

      await prisma.connexionPartenaire.delete({ where: { id_connexion: id } });
      return res.json({ message: 'Connexion supprimée.' });
    } catch (error) {
      console.error('Network connection delete error:', error);
      return res.status(500).json({ error: 'Erreur lors de la suppression de la connexion.' });
    }
  });

  // ==========================================================================
  // 3. PILLAR 2 — ABONNEMENTS & VEILLE CIBLÉE (ULT-06.3 / OP-22)
  // ==========================================================================
  app.get('/api/network/follows', authenticateToken, readLimiter, async (req: any, res: Response) => {
    try {
      const userId = req.user.id_utilisateur;
      const follows = await prisma.abonnementReseau.findMany({
        where: { id_abonne: userId },
        include: {
          cibleUtilisateur: { select: PUBLIC_ACTOR_SELECT },
          cibleCooperative: {
            select: { id_cooperative: true, nom_cooperative: true, localisation_siege: true },
          },
        },
        orderBy: { date_abonnement: 'desc' },
      });

      // Build personalized veille feed from followed users & crop/region sectors
      const followedUserIds = follows
        .filter((f) => f.type_cible === 'Utilisateur' && f.id_cible_utilisateur)
        .map((f) => f.id_cible_utilisateur as string);

      const followedFilieres = follows
        .filter((f) => f.type_cible === 'Filiere' && f.filiere_culture)
        .map((f) => ({ filiere: f.filiere_culture as string, region: f.region_cible }));

      const lotOrConditions: any[] = [];
      if (followedUserIds.length > 0) {
        lotOrConditions.push({ id_utilisateur: { in: followedUserIds } });
      }
      for (const ff of followedFilieres) {
        const cond: any = { variete: { contains: ff.filiere, mode: 'insensitive' } };
        if (ff.region) {
          cond.proprietaire = { localite: { contains: ff.region, mode: 'insensitive' } };
        }
        lotOrConditions.push(cond);
      }

      const articleOrConditions: any[] = [];
      if (followedUserIds.length > 0) {
        articleOrConditions.push({ id_utilisateur: { in: followedUserIds } });
      }
      for (const ff of followedFilieres) {
        articleOrConditions.push({ titre: { contains: ff.filiere, mode: 'insensitive' } });
      }

      const [feedLots, feedArticles] = await Promise.all([
        lotOrConditions.length > 0
          ? prisma.lotProduit.findMany({
              where: { statut_lot: 'Disponible', OR: lotOrConditions },
              select: {
                id_lot: true,
                variete: true,
                quantite_disponible: true,
                unite_mesure: true,
                prix_unitaire: true,
                devise: true,
                type_lot: true,
                date_recolte: true,
                proprietaire: { select: PUBLIC_ACTOR_SELECT },
              },
              orderBy: { date_recolte: 'desc' },
              take: 15,
            })
          : Promise.resolve([]),
        articleOrConditions.length > 0
          ? prisma.articleBlog.findMany({
              where: { statut_article: 'Publié', OR: articleOrConditions },
              select: {
                id_article: true,
                titre: true,
                date_publication: true,
                auteur: { select: PUBLIC_ACTOR_SELECT },
              },
              orderBy: { date_publication: 'desc' },
              take: 10,
            })
          : Promise.resolve([]),
      ]);

      return res.json({ follows, feed: { lots: feedLots, articles: feedArticles } });
    } catch (error) {
      console.error('Network follows fetch error:', error);
      return res.status(500).json({ error: 'Erreur lors de la récupération des abonnements.' });
    }
  });

  app.post('/api/network/follows', authenticateToken, writeLimiter, async (req: any, res: Response) => {
    try {
      const parsed = createFollowSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Paramètres d\'abonnement invalides.' });
      }

      const userId = req.user.id_utilisateur;
      const { type_cible, id_cible_utilisateur, id_cible_cooperative, filiere_culture, region_cible } = parsed.data;

      if (type_cible === 'Utilisateur') {
        if (!id_cible_utilisateur || id_cible_utilisateur === userId) {
          return res.status(400).json({ error: 'Cible utilisateur invalide.' });
        }
        const exists = await prisma.abonnementReseau.findFirst({
          where: { id_abonne: userId, type_cible: 'Utilisateur', id_cible_utilisateur },
        });
        if (exists) return res.status(409).json({ error: 'Vous suivez déjà cet acteur.' });

        const created = await prisma.abonnementReseau.create({
          data: { id_abonne: userId, type_cible: 'Utilisateur', id_cible_utilisateur },
        });
        return res.status(201).json(created);
      }

      if (type_cible === 'Cooperative') {
        if (!id_cible_cooperative) {
          return res.status(400).json({ error: 'ID coopérative requis.' });
        }
        const exists = await prisma.abonnementReseau.findFirst({
          where: { id_abonne: userId, type_cible: 'Cooperative', id_cible_cooperative },
        });
        if (exists) return res.status(409).json({ error: 'Vous suivez déjà cette coopérative.' });

        const created = await prisma.abonnementReseau.create({
          data: { id_abonne: userId, type_cible: 'Cooperative', id_cible_cooperative },
        });
        return res.status(201).json(created);
      }

      // Filiere
      if (!filiere_culture) {
        return res.status(400).json({ error: 'Nom de filière requis (ex: Manioc, Tomate, Cacao).' });
      }
      const normRegion = region_cible ? region_cible.trim() : null;
      const exists = await prisma.abonnementReseau.findFirst({
        where: {
          id_abonne: userId,
          type_cible: 'Filiere',
          filiere_culture: { equals: filiere_culture, mode: 'insensitive' },
          region_cible: normRegion,
        },
      });
      if (exists) return res.status(409).json({ error: 'Vous suivez déjà cette filière.' });

      const created = await prisma.abonnementReseau.create({
        data: {
          id_abonne: userId,
          type_cible: 'Filiere',
          filiere_culture,
          region_cible: normRegion,
        },
      });
      return res.status(201).json(created);
    } catch (error) {
      console.error('Network follow create error:', error);
      return res.status(500).json({ error: "Erreur lors de la création de l'abonnement." });
    }
  });

  app.delete('/api/network/follows/:id', authenticateToken, writeLimiter, async (req: any, res: Response) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ error: 'ID abonnement invalide.' });

      const userId = req.user.id_utilisateur;
      const existing = await prisma.abonnementReseau.findUnique({ where: { id_abonnement: id } });
      if (!existing) return res.status(404).json({ error: 'Abonnement introuvable.' });
      if (existing.id_abonne !== userId) {
        return res.status(403).json({ error: 'Accès refusé (ROG-10).' });
      }

      await prisma.abonnementReseau.delete({ where: { id_abonnement: id } });
      return res.json({ message: 'Abonnement retiré.' });
    } catch (error) {
      console.error('Network follow delete error:', error);
      return res.status(500).json({ error: "Erreur lors de la suppression de l'abonnement." });
    }
  });

  // ==========================================================================
  // 4. PILLAR 4 — MESSAGERIE DIRECTE PARTENAIRES (ULT-06.4 / OP-23 / ROG-12)
  // ==========================================================================
  app.get('/api/network/connections/:id/messages', authenticateToken, readLimiter, async (req: any, res: Response) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ error: 'ID connexion invalide.' });

      const userId = req.user.id_utilisateur;
      const conn = await prisma.connexionPartenaire.findUnique({ where: { id_connexion: id } });
      if (!conn) return res.status(404).json({ error: 'Connexion introuvable.' });

      // ROG-12: Strict Partner-Only DM Lock
      const isParticipant = conn.id_demandeur === userId || conn.id_destinataire === userId;
      if (!isParticipant || conn.statut_connexion !== 'Acceptee') {
        return res.status(403).json({ error: 'Messagerie réservée aux partenaires ayant accepté la connexion (ROG-12).' });
      }

      const messages = await prisma.messageDirect.findMany({
        where: { id_connexion: id },
        include: {
          expediteur: { select: { id_utilisateur: true, nom: true, prenom: true, type_acteur: true } },
        },
        orderBy: { date_envoi: 'asc' },
        take: 200,
      });

      // Mark incoming messages as read
      await prisma.messageDirect.updateMany({
        where: { id_connexion: id, id_destinataire: userId, lu: false },
        data: { lu: true },
      });

      return res.json(messages);
    } catch (error) {
      console.error('Network direct messages fetch error:', error);
      return res.status(500).json({ error: 'Erreur lors du chargement des messages.' });
    }
  });

  app.post('/api/network/connections/:id/messages', authenticateToken, writeLimiter, async (req: any, res: Response) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ error: 'ID connexion invalide.' });

      const parsed = createDirectMessageSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Message invalide.' });
      }

      const userId = req.user.id_utilisateur;
      const conn = await prisma.connexionPartenaire.findUnique({ where: { id_connexion: id } });
      if (!conn) return res.status(404).json({ error: 'Connexion introuvable.' });

      // ROG-12: Strict Partner-Only DM Lock
      const isParticipant = conn.id_demandeur === userId || conn.id_destinataire === userId;
      if (!isParticipant || conn.statut_connexion !== 'Acceptee') {
        return res.status(403).json({ error: 'Messagerie réservée aux partenaires connectés (ROG-12).' });
      }

      const recipientId = conn.id_demandeur === userId ? conn.id_destinataire : conn.id_demandeur;
      const message = await prisma.messageDirect.create({
        data: {
          id_connexion: id,
          id_expediteur: userId,
          id_destinataire: recipientId,
          contenu_texte: parsed.data.contenu_texte,
        },
        include: {
          expediteur: { select: { id_utilisateur: true, nom: true, prenom: true, type_acteur: true } },
        },
      });

      notifyUser(recipientId, {
        type: 'DIRECT_MESSAGE',
        id_connexion: id,
        message,
      });

      return res.status(201).json(message);
    } catch (error) {
      console.error('Network direct message send error:', error);
      return res.status(500).json({ error: "Erreur lors de l'envoi du message." });
    }
  });

  // ==========================================================================
  // 5. PILLAR 5 — COMMUNAUTÉS & FORUMS (ULT-06.5 / OP-24 / ROG-14)
  // ==========================================================================
  app.get('/api/network/communities', authenticateToken, readLimiter, async (req: any, res: Response) => {
    try {
      const userId = req.user.id_utilisateur;
      const filiere = typeof req.query.filiere === 'string' ? req.query.filiere.trim().slice(0, 100) : '';
      const region = typeof req.query.region === 'string' ? req.query.region.trim().slice(0, 100) : '';
      const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';

      const where: any = {};
      if (filiere) where.filiere_theme = { contains: filiere, mode: 'insensitive' };
      if (region) where.region = { contains: region, mode: 'insensitive' };
      if (q) {
        where.OR = [
          { nom_communaute: { contains: q, mode: 'insensitive' } },
          { description: { contains: q, mode: 'insensitive' } },
          { filiere_theme: { contains: q, mode: 'insensitive' } },
        ];
      }

      const communities = await prisma.communaute.findMany({
        where,
        include: {
          createur: { select: PUBLIC_ACTOR_SELECT },
          membres: {
            where: { id_utilisateur: userId },
            select: { role_membre: true, date_adhesion: true },
          },
          _count: { select: { membres: true, publications: true } },
        },
        orderBy: { date_creation: 'desc' },
        take: 100,
      });

      const formatted = communities.map((c) => ({
        id_communaute: c.id_communaute,
        nom_communaute: c.nom_communaute,
        description: c.description,
        filiere_theme: c.filiere_theme,
        region: c.region,
        type_acces: c.type_acces,
        date_creation: c.date_creation,
        createur: c.createur,
        est_membre: c.membres.length > 0,
        mon_role: c.membres[0]?.role_membre || null,
        nombre_membres: c._count.membres,
        nombre_publications: c._count.publications,
      }));

      return res.json(formatted);
    } catch (error) {
      console.error('Network communities fetch error:', error);
      return res.status(500).json({ error: 'Erreur lors du chargement des communautés.' });
    }
  });

  app.post('/api/network/communities', authenticateToken, writeLimiter, async (req: any, res: Response) => {
    try {
      const parsed = createCommunitySchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Données de communauté invalides.' });
      }

      const userId = req.user.id_utilisateur;
      const existing = await prisma.communaute.findUnique({
        where: { nom_communaute: parsed.data.nom_communaute },
      });
      if (existing) {
        return res.status(409).json({ error: 'Une communauté portant ce nom existe déjà.' });
      }

      const created = await prisma.communaute.create({
        data: {
          id_createur: userId,
          nom_communaute: parsed.data.nom_communaute,
          description: parsed.data.description || null,
          filiere_theme: parsed.data.filiere_theme,
          region: parsed.data.region || null,
          type_acces: parsed.data.type_acces,
          membres: {
            create: {
              id_utilisateur: userId,
              role_membre: 'Admin',
            },
          },
        },
      });

      return res.status(201).json(created);
    } catch (error) {
      console.error('Network community create error:', error);
      return res.status(500).json({ error: 'Erreur lors de la création de la communauté.' });
    }
  });

  app.post('/api/network/communities/:id/join', authenticateToken, writeLimiter, async (req: any, res: Response) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ error: 'ID communauté invalide.' });

      const userId = req.user.id_utilisateur;
      const comm = await prisma.communaute.findUnique({ where: { id_communaute: id } });
      if (!comm) return res.status(404).json({ error: 'Communauté introuvable.' });

      if (comm.type_acces === 'Sur_Invitation' && req.user.is_admin !== true) {
        return res.status(403).json({ error: 'Cette communauté est sur invitation uniquement (ROG-14).' });
      }

      await prisma.membreCommunaute.upsert({
        where: { id_communaute_id_utilisateur: { id_communaute: id, id_utilisateur: userId } },
        update: {},
        create: { id_communaute: id, id_utilisateur: userId, role_membre: 'Membre' },
      });

      return res.status(201).json({ message: 'Vous avez rejoint la communauté.' });
    } catch (error) {
      console.error('Network community join error:', error);
      return res.status(500).json({ error: "Erreur lors de l'adhésion à la communauté." });
    }
  });

  app.post('/api/network/communities/:id/invite', authenticateToken, writeLimiter, async (req: any, res: Response) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ error: 'ID communauté invalide.' });

      const parsed = inviteCommunityMemberSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Paramètres d\'invitation invalides.' });
      }

      const userId = req.user.id_utilisateur;
      const callerMembership = await prisma.membreCommunaute.findUnique({
        where: { id_communaute_id_utilisateur: { id_communaute: id, id_utilisateur: userId } },
      });
      const canInvite =
        req.user.is_admin === true ||
        callerMembership?.role_membre === 'Admin' ||
        callerMembership?.role_membre === 'Moderateur';

      if (!canInvite) {
        return res.status(403).json({ error: 'Seuls les administrateurs/modérateurs peuvent inviter des membres (ROG-14).' });
      }

      const member = await prisma.membreCommunaute.upsert({
        where: {
          id_communaute_id_utilisateur: {
            id_communaute: id,
            id_utilisateur: parsed.data.id_utilisateur,
          },
        },
        update: { role_membre: parsed.data.role_membre },
        create: {
          id_communaute: id,
          id_utilisateur: parsed.data.id_utilisateur,
          role_membre: parsed.data.role_membre,
        },
      });

      return res.status(201).json(member);
    } catch (error) {
      console.error('Network community invite error:', error);
      return res.status(500).json({ error: "Erreur lors de l'ajout du membre." });
    }
  });

  app.delete('/api/network/communities/:id/leave', authenticateToken, writeLimiter, async (req: any, res: Response) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ error: 'ID communauté invalide.' });

      const userId = req.user.id_utilisateur;
      const membership = await prisma.membreCommunaute.findUnique({
        where: { id_communaute_id_utilisateur: { id_communaute: id, id_utilisateur: userId } },
      });
      if (!membership) return res.status(404).json({ error: 'Vous n\'êtes pas membre de cette communauté.' });

      if (membership.role_membre === 'Admin') {
        const otherAdmins = await prisma.membreCommunaute.count({
          where: { id_communaute: id, role_membre: 'Admin', id_utilisateur: { not: userId } },
        });
        if (otherAdmins === 0) {
          return res.status(400).json({ error: 'En tant que seul administrateur, vous ne pouvez pas quitter cette communauté.' });
        }
      }

      await prisma.membreCommunaute.delete({
        where: { id_communaute_id_utilisateur: { id_communaute: id, id_utilisateur: userId } },
      });
      return res.json({ message: 'Vous avez quitté la communauté.' });
    } catch (error) {
      console.error('Network community leave error:', error);
      return res.status(500).json({ error: 'Erreur lors du départ de la communauté.' });
    }
  });

  app.get('/api/network/communities/:id/posts', authenticateToken, readLimiter, async (req: any, res: Response) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ error: 'ID communauté invalide.' });

      const userId = req.user.id_utilisateur;
      const comm = await prisma.communaute.findUnique({ where: { id_communaute: id } });
      if (!comm) return res.status(404).json({ error: 'Communauté introuvable.' });

      // ROG-14: Private community read isolation
      const membership = await prisma.membreCommunaute.findUnique({
        where: { id_communaute_id_utilisateur: { id_communaute: id, id_utilisateur: userId } },
      });
      if (comm.type_acces === 'Sur_Invitation' && !membership && req.user.is_admin !== true) {
        return res.status(403).json({ error: 'Accès réservé aux membres de cette communauté privée (ROG-14).' });
      }

      const typeFilter = typeof req.query.type === 'string' ? req.query.type.trim() : '';
      const posts = await prisma.publicationCommunaute.findMany({
        where: {
          id_communaute: id,
          id_publication_parent: null,
          ...(typeFilter ? { type_publication: typeFilter } : {}),
        },
        include: {
          auteur: { select: PUBLIC_ACTOR_SELECT },
          reponses: {
            include: { auteur: { select: PUBLIC_ACTOR_SELECT } },
            orderBy: { date_publication: 'asc' },
          },
        },
        orderBy: { date_publication: 'desc' },
        take: 100,
      });

      return res.json(posts);
    } catch (error) {
      console.error('Network community posts fetch error:', error);
      return res.status(500).json({ error: 'Erreur lors du chargement des publications.' });
    }
  });

  app.post('/api/network/communities/:id/posts', authenticateToken, writeLimiter, async (req: any, res: Response) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ error: 'ID communauté invalide.' });

      const parsed = createCommunityPostSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Publication invalide.' });
      }

      const userId = req.user.id_utilisateur;
      const comm = await prisma.communaute.findUnique({ where: { id_communaute: id } });
      if (!comm) return res.status(404).json({ error: 'Communauté introuvable.' });

      // Must be a member to publish (ROG-14)
      const membership = await prisma.membreCommunaute.findUnique({
        where: { id_communaute_id_utilisateur: { id_communaute: id, id_utilisateur: userId } },
      });
      if (!membership && req.user.is_admin !== true) {
        return res.status(403).json({ error: 'Rejoignez la communauté avant de publier (ROG-14).' });
      }

      const { type_publication, titre, contenu, id_publication_parent } = parsed.data;
      if (id_publication_parent) {
        const parent = await prisma.publicationCommunaute.findUnique({
          where: { id_publication: id_publication_parent },
        });
        if (!parent || parent.id_communaute !== id) {
          return res.status(404).json({ error: 'Publication parente introuvable dans cette communauté.' });
        }
      }

      const created = await prisma.publicationCommunaute.create({
        data: {
          id_communaute: id,
          id_auteur: userId,
          id_publication_parent: id_publication_parent || null,
          type_publication: id_publication_parent ? 'Reponse' : type_publication,
          titre: id_publication_parent ? null : (titre || null),
          contenu,
        },
        include: {
          auteur: { select: PUBLIC_ACTOR_SELECT },
          reponses: true,
        },
      });

      return res.status(201).json(created);
    } catch (error) {
      console.error('Network community post create error:', error);
      return res.status(500).json({ error: 'Erreur lors de la publication.' });
    }
  });

  app.delete('/api/network/communities/:id/posts/:postId', authenticateToken, writeLimiter, async (req: any, res: Response) => {
    try {
      const { id, postId } = req.params;
      if (!UUID_REGEX.test(id) || !UUID_REGEX.test(postId)) {
        return res.status(400).json({ error: 'Identifiant invalide.' });
      }

      const userId = req.user.id_utilisateur;
      const post = await prisma.publicationCommunaute.findUnique({ where: { id_publication: postId } });
      if (!post || post.id_communaute !== id) {
        return res.status(404).json({ error: 'Publication introuvable.' });
      }

      const membership = await prisma.membreCommunaute.findUnique({
        where: { id_communaute_id_utilisateur: { id_communaute: id, id_utilisateur: userId } },
      });
      const canDelete =
        post.id_auteur === userId ||
        req.user.is_admin === true ||
        membership?.role_membre === 'Admin' ||
        membership?.role_membre === 'Moderateur';

      if (!canDelete) {
        return res.status(403).json({ error: 'Suppression non autorisée (ROG-10 / ROG-14).' });
      }

      await prisma.publicationCommunaute.delete({ where: { id_publication: postId } });
      return res.json({ message: 'Publication supprimée.' });
    } catch (error) {
      console.error('Network community post delete error:', error);
      return res.status(500).json({ error: 'Erreur lors de la suppression.' });
    }
  });
}
