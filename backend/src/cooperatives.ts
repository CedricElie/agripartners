import type { Express, Request, Response, NextFunction } from 'express';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import crypto from 'crypto';

// ============================================================================
// COOPERATIVE GOVERNANCE MODULE (ULT-07)
// Règles appliquées :
//   - ROG-15 : Membres = utilisateurs existants uniquement, consentement requis,
//              au moins 1 Admin actif par coopérative.
//   - ROG-16 : Validation éditoriale (Maker-Checker) des lots, apports de
//              volumes et activités soumis par les membres.
//   - ROG-04 : Neutralité financière (zéro paiement / zéro Mobile Money).
// ============================================================================

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PUBLIC_USER_SELECT = {
  id_utilisateur: true,
  nom: true,
  prenom: true,
  nom_utilisateur: true,
  type_acteur: true,
  localite: true,
  specialites: true,
} as const;

const ADMIN_MEMBER_USER_SELECT = {
  ...PUBLIC_USER_SELECT,
  email: true,
  telephone: true,
} as const;

const createCoopSchema = z.object({
  nom_cooperative: z.string().trim().min(3, 'Nom trop court (3 caractères min).').max(150),
  localisation_siege: z.string().trim().min(2, 'Localisation requise.').max(255),
  filiere_principale: z.string().trim().max(100).optional().nullable(),
  description: z.string().trim().max(1500).optional().nullable(),
  initial_member_ids: z.array(z.string().regex(UUID_REGEX)).max(100).optional().default([]),
});

const inviteMemberSchema = z.object({
  id_utilisateur: z.string().regex(UUID_REGEX, 'ID utilisateur invalide.'),
  role_coop: z.enum(['Membre', 'Gestionnaire', 'Admin']).optional().default('Membre'),
});

const respondMembershipSchema = z.object({
  action: z.enum(['Accepter', 'Refuser']),
});

const updateMemberSchema = z.object({
  role_coop: z.enum(['Admin', 'Gestionnaire', 'Membre']).optional(),
  statut_adhesion: z.enum(['Actif', 'Suspendu', 'Refusé']).optional(),
});

const PRODUCER_ACTOR_TYPES = new Set(['Agriculteur', 'Producteur']);
const IMAGE_DATA_URL_REGEX = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;

const createCoopLotSchema = z.object({
  variete: z.string().trim().min(2).max(100),
  date_recolte: z.string().optional().nullable(),
  quantite_disponible: z.number().positive(),
  unite_mesure: z.string().trim().min(1).max(20),
  prix_unitaire: z.number().positive(),
  devise: z.enum(['FCFA', 'EUR', 'USD']).default('FCFA'),
  type_lot: z.enum(['Agricole', 'Gros', 'Détail']).default('Agricole'),
  description: z.string().trim().max(2000).optional().nullable(),
  vente_au_detail: z.boolean().optional().default(false),
  chemin_url: z.string().trim().max(2000).optional().nullable(),
  photos: z.array(z.string().max(3_000_000)).max(5).optional().default([]),
});

const validateDecisionSchema = z.object({
  action: z.enum(['Approuver', 'Rejeter']),
  motif_rejet: z.string().trim().max(300).optional().nullable(),
});

const createApportSchema = z.object({
  quantite_apportee: z.number().positive('Quantité invalide.'),
  unite_mesure: z.string().trim().min(1).max(20),
  notes: z.string().trim().max(300).optional().nullable(),
});

const validateApportSchema = z.object({
  action: z.enum(['Valider', 'Rejeter']),
});

const createActivitySchema = z.object({
  type_activite: z.enum(['Annonce', 'Transport_Groupe', 'Besoin_Intrants', 'Reunion']),
  titre: z.string().trim().min(3).max(200),
  description: z.string().trim().min(3).max(3000),
  date_prevue: z.string().optional().nullable(),
});

function createRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction) => {
    const authUser = (req as any).user;
    const key = authUser?.id_utilisateur || req.ip || 'anonymous';
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      return res.status(429).json({ error: 'Trop de requêtes. Veuillez patienter.' });
    }
    recent.push(now);
    hits.set(key, recent);
    if (hits.size > 5000) {
      for (const [k, timestamps] of hits.entries()) {
        if (timestamps.every((ts) => now - ts >= windowMs)) hits.delete(k);
      }
    }
    next();
  };
}

export interface CooperativeRouteDeps {
  prisma: PrismaClient;
  authenticateToken: (req: any, res: any, next: any) => any;
  notifyUser: (userId: string, event: Record<string, unknown>) => void;
}

export function registerCooperativeRoutes(app: Express, deps: CooperativeRouteDeps) {
  const { prisma, authenticateToken, notifyUser } = deps;
  const readLimiter = createRateLimiter(120, 60_000);
  const writeLimiter = createRateLimiter(40, 60_000);

  app.use('/api/cooperatives', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });

  // Helper: check if caller is an active Admin or Gestionnaire of cooperative
  async function getActiveMembership(coopId: string, userId: string) {
    return prisma.adherer.findUnique({
      where: { id_utilisateur_id_cooperative: { id_utilisateur: userId, id_cooperative: coopId } },
    });
  }

  function isCoopManager(membership: { role_coop: string; statut_adhesion: string } | null, isPlatformAdmin?: boolean) {
    if (isPlatformAdmin === true) return true;
    if (!membership || membership.statut_adhesion !== 'Actif') return false;
    return membership.role_coop === 'Admin' || membership.role_coop === 'Gestionnaire';
  }

  async function notifyCoopAdmins(coopId: string, event: Record<string, unknown>, excludeUserId?: string) {
    const admins = await prisma.adherer.findMany({
      where: {
        id_cooperative: coopId,
        statut_adhesion: 'Actif',
        role_coop: { in: ['Admin', 'Gestionnaire'] },
      },
      select: { id_utilisateur: true },
    });
    for (const a of admins) {
      if (a.id_utilisateur !== excludeUserId) {
        notifyUser(a.id_utilisateur, event);
      }
    }
  }

  // ==========================================================================
  // 1. AUTOCOMPLETE SEARCH FOR EXISTING PLATFORM USERS (ROG-15: min 2 chars, no full dump)
  // ==========================================================================
  app.get('/api/cooperatives/users-search', authenticateToken, readLimiter, async (req: any, res: Response) => {
    try {
      const userId = req.user.id_utilisateur;
      const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
      if (q.length < 2) {
        return res.json([]);
      }
      const users = await prisma.utilisateur.findMany({
        where: {
          id_utilisateur: { not: userId },
          OR: [
            { nom: { contains: q, mode: 'insensitive' } },
            { prenom: { contains: q, mode: 'insensitive' } },
            { nom_utilisateur: { contains: q, mode: 'insensitive' } },
          ],
        },
        select: PUBLIC_USER_SELECT,
        orderBy: [{ prenom: 'asc' }, { nom: 'asc' }],
        take: 10,
      });
      return res.json(users);
    } catch (error) {
      console.error('Coop user search error:', error);
      return res.status(500).json({ error: 'Erreur lors de la recherche des utilisateurs.' });
    }
  });

  // ==========================================================================
  // 2. MY COOPERATIVES & PENDING INVITATIONS (powers navbar bell & console)
  // ==========================================================================
  app.get('/api/cooperatives/me', authenticateToken, readLimiter, async (req: any, res: Response) => {
    try {
      const userId = req.user.id_utilisateur;
      const rows = await prisma.adherer.findMany({
        where: { id_utilisateur: userId },
        include: {
          cooperative: {
            include: {
              _count: {
                select: {
                  adherents: { where: { statut_adhesion: 'Actif' } },
                  lots: { where: { statut_validation_coop: 'Approuvé' } },
                },
              },
            },
          },
          inviteur: { select: PUBLIC_USER_SELECT },
        },
        orderBy: { date_adhesion: 'desc' },
      });

      const memberships: any[] = [];
      const invitations: any[] = [];
      const pending_requests: any[] = [];

      // Collect pending admin review counts for cooperatives where user is Admin/Gestionnaire
      const managedCoopIds = rows
        .filter((r) => r.statut_adhesion === 'Actif' && (r.role_coop === 'Admin' || r.role_coop === 'Gestionnaire'))
        .map((r) => r.id_cooperative);

      const [pendingLots, pendingApports, pendingActivities, pendingJoinReqs] = managedCoopIds.length > 0
        ? await Promise.all([
            prisma.lotProduit.groupBy({
              by: ['id_cooperative'],
              where: { id_cooperative: { in: managedCoopIds }, statut_validation_coop: 'En attente' },
              _count: { id_lot: true },
            }),
            prisma.apportMembre.groupBy({
              by: ['id_cooperative'],
              where: { id_cooperative: { in: managedCoopIds }, statut_validation: 'En attente' },
              _count: { id_apport: true },
            }),
            prisma.activiteCooperative.groupBy({
              by: ['id_cooperative'],
              where: { id_cooperative: { in: managedCoopIds }, statut_validation: 'En attente' },
              _count: { id_activite: true },
            }),
            prisma.adherer.groupBy({
              by: ['id_cooperative'],
              where: { id_cooperative: { in: managedCoopIds }, statut_adhesion: 'Demande' },
              _count: { id_utilisateur: true },
            }),
          ])
        : [[], [], [], []];

      const pendingMap = new Map<string, { lots: number; apports: number; activities: number; joinRequests: number }>();
      const ensure = (cid: string) => {
        if (!pendingMap.has(cid)) pendingMap.set(cid, { lots: 0, apports: 0, activities: 0, joinRequests: 0 });
        return pendingMap.get(cid)!;
      };
      for (const r of pendingLots) if (r.id_cooperative) ensure(r.id_cooperative).lots = r._count.id_lot;
      for (const r of pendingApports) ensure(r.id_cooperative).apports = r._count.id_apport;
      for (const r of pendingActivities) ensure(r.id_cooperative).activities = r._count.id_activite;
      for (const r of pendingJoinReqs) ensure(r.id_cooperative).joinRequests = r._count.id_utilisateur;

      for (const r of rows) {
        const entry = {
          id_cooperative: r.id_cooperative,
          nom_cooperative: r.cooperative.nom_cooperative,
          description: r.cooperative.description,
          filiere_principale: r.cooperative.filiere_principale,
          localisation_siege: r.cooperative.localisation_siege,
          role_coop: r.role_coop,
          statut_adhesion: r.statut_adhesion,
          date_adhesion: r.date_adhesion,
          inviteur: r.inviteur,
          membres_actifs: r.cooperative._count.adherents,
          lots_approuves: r.cooperative._count.lots,
          pending_admin: pendingMap.get(r.id_cooperative) || { lots: 0, apports: 0, activities: 0, joinRequests: 0 },
        };

        if (r.statut_adhesion === 'Actif') memberships.push(entry);
        else if (r.statut_adhesion === 'Invité') invitations.push(entry);
        else if (r.statut_adhesion === 'Demande') pending_requests.push(entry);
      }

      return res.json({ memberships, invitations, pending_requests });
    } catch (error) {
      console.error('Coop /me error:', error);
      return res.status(500).json({ error: 'Erreur lors du chargement de vos coopératives.' });
    }
  });

  // ==========================================================================
  // 3. LIST & CREATE COOPERATIVES (ULT-07.1 / ROG-15)
  // ==========================================================================
  app.get('/api/cooperatives', authenticateToken, readLimiter, async (req: any, res: Response) => {
    try {
      const userId = req.user.id_utilisateur;
      const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
      const where: any = {};
      if (q) {
        where.OR = [
          { nom_cooperative: { contains: q, mode: 'insensitive' } },
          { filiere_principale: { contains: q, mode: 'insensitive' } },
          { localisation_siege: { contains: q, mode: 'insensitive' } },
        ];
      }

      const coops = await prisma.cooperative.findMany({
        where,
        include: {
          createur: { select: PUBLIC_USER_SELECT },
          adherents: {
            where: { id_utilisateur: userId },
            select: { role_coop: true, statut_adhesion: true },
          },
          _count: {
            select: {
              adherents: { where: { statut_adhesion: 'Actif' } },
              lots: { where: { statut_validation_coop: 'Approuvé' } },
            },
          },
        },
        orderBy: { date_creation: 'desc' },
        take: 100,
      });

      const formatted = coops.map((c) => ({
        id_cooperative: c.id_cooperative,
        nom_cooperative: c.nom_cooperative,
        description: c.description,
        filiere_principale: c.filiere_principale,
        localisation_siege: c.localisation_siege,
        date_creation: c.date_creation,
        createur: c.createur,
        membres_actifs: c._count.adherents,
        lots_approuves: c._count.lots,
        mon_adhesion: c.adherents[0] || null,
      }));

      return res.json(formatted);
    } catch (error) {
      console.error('List cooperatives error:', error);
      return res.status(500).json({ error: 'Erreur lors du chargement des coopératives.' });
    }
  });

  app.post('/api/cooperatives', authenticateToken, writeLimiter, async (req: any, res: Response) => {
    try {
      const parsed = createCoopSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Données invalides.' });
      }

      const userId = req.user.id_utilisateur;
      const { nom_cooperative, localisation_siege, filiere_principale, description, initial_member_ids } = parsed.data;

      const existing = await prisma.cooperative.findUnique({ where: { nom_cooperative } });
      if (existing) {
        return res.status(409).json({ error: 'Une coopérative portant ce nom existe déjà.' });
      }

      // ROG-15: Verify every selected initial member actually exists in utilisateur
      const uniqueMemberIds = [...new Set(initial_member_ids.filter((id) => id !== userId))];
      if (uniqueMemberIds.length > 0) {
        const foundUsers = await prisma.utilisateur.findMany({
          where: { id_utilisateur: { in: uniqueMemberIds } },
          select: { id_utilisateur: true },
        });
        if (foundUsers.length !== uniqueMemberIds.length) {
          return res.status(400).json({ error: 'Tous les membres sélectionnés doivent être des utilisateurs existants de la plateforme (ROG-15).' });
        }
      }

      const created = await prisma.cooperative.create({
        data: {
          id_createur: userId,
          nom_cooperative,
          localisation_siege,
          filiere_principale: filiere_principale || null,
          description: description || null,
          adherents: {
            create: [
              {
                id_utilisateur: userId,
                role_coop: 'Admin',
                statut_adhesion: 'Actif',
                date_validation: new Date(),
              },
              ...uniqueMemberIds.map((memberId) => ({
                id_utilisateur: memberId,
                role_coop: 'Membre',
                statut_adhesion: 'Invité', // Consent required (ROG-15)
                invite_par: userId,
              })),
            ],
          },
        },
        include: {
          _count: { select: { adherents: true } },
        },
      });

      // Notify every invited existing user in real time
      for (const memberId of uniqueMemberIds) {
        notifyUser(memberId, {
          type: 'COOP_INVITE',
          id_cooperative: created.id_cooperative,
          nom_cooperative: created.nom_cooperative,
        });
      }

      return res.status(201).json(created);
    } catch (error) {
      console.error('Create cooperative error:', error);
      return res.status(500).json({ error: 'Erreur lors de la création de la coopérative.' });
    }
  });

  // ==========================================================================
  // 4. COOPERATIVE DETAIL VIEW (Members, Lots, Apports, Activities)
  // ==========================================================================
  app.get('/api/cooperatives/:id', authenticateToken, readLimiter, async (req: any, res: Response) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ error: 'ID coopérative invalide.' });

      const userId = req.user.id_utilisateur;
      const coop = await prisma.cooperative.findUnique({
        where: { id_cooperative: id },
        include: { createur: { select: PUBLIC_USER_SELECT } },
      });
      if (!coop) return res.status(404).json({ error: 'Coopérative introuvable.' });

      const myMembership = await getActiveMembership(id, userId);
      const isActiveMember = myMembership?.statut_adhesion === 'Actif' || req.user.is_admin === true;
      const isManager = isCoopManager(myMembership, req.user.is_admin);

      const [members, lots, apports, activities] = await Promise.all([
        prisma.adherer.findMany({
          where: isManager
            ? { id_cooperative: id }
            : { id_cooperative: id, statut_adhesion: 'Actif' },
          include: {
            utilisateur: { select: isManager ? ADMIN_MEMBER_USER_SELECT : PUBLIC_USER_SELECT },
            inviteur: { select: PUBLIC_USER_SELECT },
          },
          orderBy: [{ statut_adhesion: 'asc' }, { role_coop: 'asc' }, { date_adhesion: 'desc' }],
        }),
        prisma.lotProduit.findMany({
          where: isManager
            ? { id_cooperative: id }
            : isActiveMember
              ? { id_cooperative: id, OR: [{ statut_validation_coop: 'Approuvé' }, { id_utilisateur: userId }] }
              : { id_cooperative: id, statut_validation_coop: 'Approuvé' },
          include: {
            proprietaire: { select: PUBLIC_USER_SELECT },
            validateurCoop: { select: PUBLIC_USER_SELECT },
            photos: { take: 1 },
            apports: {
              include: { membre: { select: PUBLIC_USER_SELECT } },
              orderBy: { date_apport: 'desc' },
            },
          },
          orderBy: { date_recolte: 'desc' },
        }),
        isActiveMember
          ? prisma.apportMembre.findMany({
              where: isManager
                ? { id_cooperative: id }
                : { id_cooperative: id, OR: [{ statut_validation: 'Validé' }, { id_utilisateur: userId }] },
              include: {
                membre: { select: PUBLIC_USER_SELECT },
                validateur: { select: PUBLIC_USER_SELECT },
                lot: { select: { id_lot: true, variete: true, unite_mesure: true } },
              },
              orderBy: { date_apport: 'desc' },
            })
          : Promise.resolve([]),
        isActiveMember
          ? prisma.activiteCooperative.findMany({
              where: isManager
                ? { id_cooperative: id }
                : { id_cooperative: id, OR: [{ statut_validation: 'Approuvé' }, { id_auteur: userId }] },
              include: {
                auteur: { select: PUBLIC_USER_SELECT },
                validateur: { select: PUBLIC_USER_SELECT },
              },
              orderBy: { date_creation: 'desc' },
            })
          : Promise.resolve([]),
      ]);

      return res.json({
        cooperative: coop,
        mon_adhesion: myMembership,
        is_manager: isManager,
        members,
        lots,
        apports,
        activities,
      });
    } catch (error) {
      console.error('Get cooperative detail error:', error);
      return res.status(500).json({ error: 'Erreur lors du chargement de la coopérative.' });
    }
  });

  // ==========================================================================
  // 5. MEMBERSHIP GOVERNANCE (Invite, Join Request, Consent, Role/Suspend)
  // ==========================================================================
  app.post('/api/cooperatives/:id/invite', authenticateToken, writeLimiter, async (req: any, res: Response) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ error: 'ID coopérative invalide.' });

      const parsed = inviteMemberSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Paramètres d\'invitation invalides.' });

      const userId = req.user.id_utilisateur;
      const caller = await getActiveMembership(id, userId);
      if (!isCoopManager(caller, req.user.is_admin)) {
        return res.status(403).json({ error: 'Seule l\'administration de la coopérative peut inviter des membres (ROG-15).' });
      }
      if (parsed.data.role_coop === 'Admin' && caller?.role_coop !== 'Admin' && req.user.is_admin !== true) {
        return res.status(403).json({ error: 'Seul un Admin peut inviter un autre Admin.' });
      }

      const targetUser = await prisma.utilisateur.findUnique({
        where: { id_utilisateur: parsed.data.id_utilisateur },
        select: PUBLIC_USER_SELECT,
      });
      if (!targetUser) {
        return res.status(404).json({ error: 'Utilisateur inexistant dans le système (ROG-15).' });
      }

      const existing = await getActiveMembership(id, parsed.data.id_utilisateur);
      if (existing && existing.statut_adhesion === 'Actif') {
        return res.status(409).json({ error: 'Cet utilisateur est déjà membre actif.' });
      }

      const row = await prisma.adherer.upsert({
        where: { id_utilisateur_id_cooperative: { id_utilisateur: parsed.data.id_utilisateur, id_cooperative: id } },
        update: {
          role_coop: parsed.data.role_coop,
          statut_adhesion: 'Invité',
          invite_par: userId,
          date_validation: null,
        },
        create: {
          id_utilisateur: parsed.data.id_utilisateur,
          id_cooperative: id,
          role_coop: parsed.data.role_coop,
          statut_adhesion: 'Invité',
          invite_par: userId,
        },
      });

      const coopInfo = await prisma.cooperative.findUnique({ where: { id_cooperative: id }, select: { nom_cooperative: true } });
      await prisma.notification.create({
        data: {
          id_utilisateur: parsed.data.id_utilisateur,
          titre: 'Invitation coopérative',
          message: `Vous êtes invité à rejoindre ${coopInfo?.nom_cooperative || 'une coopérative'} en tant que ${parsed.data.role_coop}.`,
          type: 'COOP_INVITE',
          lien_redirection: '/cooperatives',
        },
      }).catch(() => {});
      notifyUser(parsed.data.id_utilisateur, { type: 'COOP_INVITE', id_cooperative: id });
      return res.status(201).json(row);
    } catch (error) {
      console.error('Coop invite error:', error);
      return res.status(500).json({ error: "Erreur lors de l'invitation du membre." });
    }
  });

  app.post('/api/cooperatives/:id/request-join', authenticateToken, writeLimiter, async (req: any, res: Response) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ error: 'ID coopérative invalide.' });

      const userId = req.user.id_utilisateur;
      const coop = await prisma.cooperative.findUnique({ where: { id_cooperative: id } });
      if (!coop) return res.status(404).json({ error: 'Coopérative introuvable.' });

      const existing = await getActiveMembership(id, userId);
      if (existing?.statut_adhesion === 'Actif') {
        return res.status(409).json({ error: 'Vous êtes déjà membre de cette coopérative.' });
      }
      if (existing?.statut_adhesion === 'Suspendu') {
        return res.status(403).json({ error: 'Votre adhésion est suspendue par l\'administration.' });
      }

      const row = await prisma.adherer.upsert({
        where: { id_utilisateur_id_cooperative: { id_utilisateur: userId, id_cooperative: id } },
        update: { statut_adhesion: 'Demande', role_coop: 'Membre' },
        create: { id_utilisateur: userId, id_cooperative: id, statut_adhesion: 'Demande', role_coop: 'Membre' },
      });

      await notifyCoopAdmins(id, { type: 'COOP_JOIN_REQUEST', id_cooperative: id }, userId);
      return res.status(201).json(row);
    } catch (error) {
      console.error('Coop request join error:', error);
      return res.status(500).json({ error: 'Erreur lors de la demande d\'adhésion.' });
    }
  });

  // Invited user consents (Accepter / Refuser) to their own invitation (ROG-15)
  app.put('/api/cooperatives/:id/membership/respond', authenticateToken, writeLimiter, async (req: any, res: Response) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ error: 'ID coopérative invalide.' });

      const parsed = respondMembershipSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Action invalide.' });

      const userId = req.user.id_utilisateur;
      const existing = await getActiveMembership(id, userId);
      if (!existing || existing.statut_adhesion !== 'Invité') {
        return res.status(404).json({ error: 'Aucune invitation en attente pour cette coopérative.' });
      }

      const nextStatus = parsed.data.action === 'Accepter' ? 'Actif' : 'Refusé';
      const updated = await prisma.adherer.update({
        where: { id_utilisateur_id_cooperative: { id_utilisateur: userId, id_cooperative: id } },
        data: { statut_adhesion: nextStatus, date_validation: new Date() },
      });

      await notifyCoopAdmins(id, { type: 'COOP_MEMBER_UPDATED', id_cooperative: id, statut_adhesion: nextStatus }, userId);
      return res.json(updated);
    } catch (error) {
      console.error('Coop membership respond error:', error);
      return res.status(500).json({ error: 'Erreur lors de la réponse à l\'invitation.' });
    }
  });

  // Admin approves join request, updates role, or suspends/reactivates member
  app.put('/api/cooperatives/:id/members/:memberId', authenticateToken, writeLimiter, async (req: any, res: Response) => {
    try {
      const { id, memberId } = req.params;
      if (!UUID_REGEX.test(id) || !UUID_REGEX.test(memberId)) {
        return res.status(400).json({ error: 'Identifiant invalide.' });
      }

      const parsed = updateMemberSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Données invalides.' });

      const userId = req.user.id_utilisateur;
      const caller = await getActiveMembership(id, userId);
      if (!isCoopManager(caller, req.user.is_admin)) {
        return res.status(403).json({ error: 'Accès réservé à l\'administration de la coopérative (ROG-15).' });
      }

      const target = await getActiveMembership(id, memberId);
      if (!target) return res.status(404).json({ error: 'Membre introuvable.' });

      // Never allow admin to silently force an 'Invité' user into 'Actif' without their consent (ROG-15)
      if (target.statut_adhesion === 'Invité' && parsed.data.statut_adhesion === 'Actif') {
        return res.status(403).json({ error: 'Un utilisateur invité doit accepter lui-même son invitation (ROG-15).' });
      }

      // Protect last active Admin (ROG-15)
      const removingAdminPower =
        target.role_coop === 'Admin' &&
        target.statut_adhesion === 'Actif' &&
        ((parsed.data.role_coop && parsed.data.role_coop !== 'Admin') ||
          (parsed.data.statut_adhesion && parsed.data.statut_adhesion !== 'Actif'));

      if (removingAdminPower) {
        const otherAdmins = await prisma.adherer.count({
          where: {
            id_cooperative: id,
            role_coop: 'Admin',
            statut_adhesion: 'Actif',
            id_utilisateur: { not: memberId },
          },
        });
        if (otherAdmins === 0) {
          return res.status(400).json({ error: 'Au moins un administrateur actif est requis dans la coopérative (ROG-15).' });
        }
      }

      const updated = await prisma.adherer.update({
        where: { id_utilisateur_id_cooperative: { id_utilisateur: memberId, id_cooperative: id } },
        data: {
          ...(parsed.data.role_coop ? { role_coop: parsed.data.role_coop } : {}),
          ...(parsed.data.statut_adhesion ? { statut_adhesion: parsed.data.statut_adhesion, date_validation: new Date() } : {}),
        },
      });

      const coopInfo = await prisma.cooperative.findUnique({ where: { id_cooperative: id }, select: { nom_cooperative: true } });
      await prisma.notification.create({
        data: {
          id_utilisateur: memberId,
          titre: 'Mise à jour de votre adhésion coopérative',
          message: `Votre statut dans ${coopInfo?.nom_cooperative || 'la coopérative'} est désormais : ${updated.statut_adhesion} (${updated.role_coop}).`,
          type: 'COOP_MEMBER_UPDATED',
          lien_redirection: '/cooperatives',
        },
      }).catch(() => {});
      notifyUser(memberId, { type: 'COOP_MEMBER_UPDATED', id_cooperative: id, statut_adhesion: updated.statut_adhesion });
      return res.json(updated);
    } catch (error) {
      console.error('Coop member update error:', error);
      return res.status(500).json({ error: 'Erreur lors de la mise à jour du membre.' });
    }
  });

  app.delete('/api/cooperatives/:id/members/:memberId', authenticateToken, writeLimiter, async (req: any, res: Response) => {
    try {
      const { id, memberId } = req.params;
      if (!UUID_REGEX.test(id) || !UUID_REGEX.test(memberId)) {
        return res.status(400).json({ error: 'Identifiant invalide.' });
      }

      const userId = req.user.id_utilisateur;
      const caller = await getActiveMembership(id, userId);
      const isSelf = userId === memberId;
      if (!isSelf && !isCoopManager(caller, req.user.is_admin)) {
        return res.status(403).json({ error: 'Action non autorisée.' });
      }

      const target = await getActiveMembership(id, memberId);
      if (!target) return res.status(404).json({ error: 'Adhésion introuvable.' });

      if (target.role_coop === 'Admin' && target.statut_adhesion === 'Actif') {
        const otherAdmins = await prisma.adherer.count({
          where: { id_cooperative: id, role_coop: 'Admin', statut_adhesion: 'Actif', id_utilisateur: { not: memberId } },
        });
        if (otherAdmins === 0) {
          return res.status(400).json({ error: 'Impossible de retirer le dernier administrateur actif (ROG-15).' });
        }
      }

      await prisma.adherer.delete({
        where: { id_utilisateur_id_cooperative: { id_utilisateur: memberId, id_cooperative: id } },
      });
      return res.json({ message: 'Membre retiré de la coopérative.' });
    } catch (error) {
      console.error('Coop member delete error:', error);
      return res.status(500).json({ error: 'Erreur lors du retrait du membre.' });
    }
  });

  // ==========================================================================
  // 6. COOPERATIVE LOTS & MAKER-CHECKER APPROVAL (ULT-07.3 / ROG-16)
  // ==========================================================================
  app.post('/api/cooperatives/:id/lots', authenticateToken, writeLimiter, async (req: any, res: Response) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ error: 'ID coopérative invalide.' });

      const parsed = createCoopLotSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Données de lot invalides.' });
      }

      const userId = req.user.id_utilisateur;
      const [membership, dbUser] = await Promise.all([
        getActiveMembership(id, userId),
        prisma.utilisateur.findUnique({
          where: { id_utilisateur: userId },
          select: { type_acteur: true },
        }),
      ]);

      if (!membership || membership.statut_adhesion !== 'Actif') {
        return res.status(403).json({ error: 'Seuls les membres actifs peuvent publier dans cette coopérative.' });
      }

      // Enforce Producer profile requirement server-side
      if (!dbUser || !PRODUCER_ACTOR_TYPES.has(dbUser.type_acteur)) {
        return res.status(403).json({
          error: 'Seuls les utilisateurs ayant un profil Producteur (Agriculteur) peuvent publier un lot dans une coopérative.',
        });
      }

      // Validate uploaded photo data URLs against strict image MIME allow-list
      const validPhotos: string[] = [];
      for (const p of parsed.data.photos || []) {
        if (IMAGE_DATA_URL_REGEX.test(p)) {
          validPhotos.push(p);
        } else {
          return res.status(400).json({ error: 'Format d\'image non autorisé (PNG, JPEG ou WebP uniquement).' });
        }
      }
      if (validPhotos.length === 0 && parsed.data.chemin_url && /^https?:\/\//i.test(parsed.data.chemin_url)) {
        validPhotos.push(parsed.data.chemin_url);
      }

      const parsedHarvestDate = parsed.data.date_recolte ? new Date(parsed.data.date_recolte) : new Date();
      const harvestDate = Number.isNaN(parsedHarvestDate.getTime()) ? new Date() : parsedHarvestDate;

      const autoApprove = isCoopManager(membership, req.user.is_admin);
      const qr = `AGP-COOP-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;

      const created = await prisma.lotProduit.create({
        data: {
          id_utilisateur: userId,
          id_cooperative: id,
          variete: parsed.data.variete,
          date_recolte: harvestDate,
          quantite_disponible: parsed.data.quantite_disponible,
          unite_mesure: parsed.data.unite_mesure,
          prix_unitaire: parsed.data.prix_unitaire,
          devise: parsed.data.devise,
          type_lot: parsed.data.type_lot,
          statut_lot: autoApprove ? 'Disponible' : 'En attente',
          statut_validation_coop: autoApprove ? 'Approuvé' : 'En attente',
          valide_par: autoApprove ? userId : null,
          date_validation_coop: autoApprove ? new Date() : null,
          description: parsed.data.description || null,
          vente_au_detail: parsed.data.vente_au_detail,
          qr_code_unique: qr,
          localisation_stock_latitude: 3.848,
          localisation_stock_longitude: 11.502,
          ...(validPhotos.length > 0
            ? { photos: { create: validPhotos.map((chemin_url) => ({ chemin_url })) } }
            : {}),
        },
        include: { proprietaire: { select: PUBLIC_USER_SELECT }, photos: true },
      });

      if (!autoApprove) {
        await notifyCoopAdmins(id, { type: 'COOP_PENDING_APPROVAL', id_cooperative: id, id_lot: created.id_lot }, userId);
      }

      return res.status(201).json(created);
    } catch (error) {
      console.error('Create coop lot error:', error);
      return res.status(500).json({ error: 'Erreur lors de la soumission du lot coopératif.' });
    }
  });

  app.put('/api/cooperatives/:id/lots/:lotId/validate', authenticateToken, writeLimiter, async (req: any, res: Response) => {
    try {
      const { id, lotId } = req.params;
      if (!UUID_REGEX.test(id) || !UUID_REGEX.test(lotId)) {
        return res.status(400).json({ error: 'Identifiant invalide.' });
      }

      const parsed = validateDecisionSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Décision invalide.' });

      const userId = req.user.id_utilisateur;
      const caller = await getActiveMembership(id, userId);
      if (!isCoopManager(caller, req.user.is_admin)) {
        return res.status(403).json({ error: 'Seule l\'administration coopérative peut valider les publications (ROG-16).' });
      }

      const lot = await prisma.lotProduit.findUnique({ where: { id_lot: lotId } });
      if (!lot || lot.id_cooperative !== id) {
        return res.status(404).json({ error: 'Lot introuvable dans cette coopérative.' });
      }

      const approved = parsed.data.action === 'Approuver';
      const updated = await prisma.lotProduit.update({
        where: { id_lot: lotId },
        data: {
          statut_validation_coop: approved ? 'Approuvé' : 'Rejeté',
          statut_lot: approved ? 'Disponible' : 'Suspendu',
          valide_par: userId,
          date_validation_coop: new Date(),
          motif_rejet_coop: approved ? null : (parsed.data.motif_rejet || 'Rejeté par l\'administration coopérative'),
        },
      });

      const coopInfo = await prisma.cooperative.findUnique({ where: { id_cooperative: id }, select: { nom_cooperative: true } });
      await prisma.notification.create({
        data: {
          id_utilisateur: lot.id_utilisateur,
          titre: approved ? 'Lot coopératif approuvé' : 'Lot coopératif rejeté',
          message: approved
            ? `Votre lot « ${lot.variete} » a été validé par ${coopInfo?.nom_cooperative || 'la coopérative'} et publié sur la marketplace.`
            : `Votre lot « ${lot.variete} » a été refusé par ${coopInfo?.nom_cooperative || 'la coopérative'} : ${updated.motif_rejet_coop || 'motif non précisé'}.`,
          type: 'COOP_LOT_VALIDATED',
          lien_redirection: '/cooperatives',
        },
      }).catch(() => {});
      notifyUser(lot.id_utilisateur, {
        type: 'COOP_LOT_VALIDATED',
        id_cooperative: id,
        id_lot: lotId,
        statut_validation_coop: updated.statut_validation_coop,
      });

      return res.json(updated);
    } catch (error) {
      console.error('Validate coop lot error:', error);
      return res.status(500).json({ error: 'Erreur lors de la validation du lot.' });
    }
  });

  // ==========================================================================
  // 7. POOLED HARVEST VOLUME CONTRIBUTIONS (ULT-07.4 — APPORT_MEMBRE)
  // ==========================================================================
  app.post('/api/cooperatives/:id/lots/:lotId/apports', authenticateToken, writeLimiter, async (req: any, res: Response) => {
    try {
      const { id, lotId } = req.params;
      if (!UUID_REGEX.test(id) || !UUID_REGEX.test(lotId)) {
        return res.status(400).json({ error: 'Identifiant invalide.' });
      }

      const parsed = createApportSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Données invalides.' });

      const userId = req.user.id_utilisateur;
      const membership = await getActiveMembership(id, userId);
      if (!membership || membership.statut_adhesion !== 'Actif') {
        return res.status(403).json({ error: 'Seuls les membres actifs peuvent déclarer un apport.' });
      }

      const lot = await prisma.lotProduit.findUnique({ where: { id_lot: lotId } });
      if (!lot || lot.id_cooperative !== id) {
        return res.status(404).json({ error: 'Lot introuvable dans cette coopérative.' });
      }

      const autoValidate = isCoopManager(membership, req.user.is_admin);
      const created = await prisma.apportMembre.create({
        data: {
          id_lot: lotId,
          id_cooperative: id,
          id_utilisateur: userId,
          quantite_apportee: parsed.data.quantite_apportee,
          unite_mesure: parsed.data.unite_mesure,
          notes: parsed.data.notes || null,
          statut_validation: autoValidate ? 'Validé' : 'En attente',
          valide_par: autoValidate ? userId : null,
          date_validation: autoValidate ? new Date() : null,
        },
        include: { membre: { select: PUBLIC_USER_SELECT } },
      });

      if (!autoValidate) {
        await notifyCoopAdmins(id, { type: 'COOP_PENDING_APPROVAL', id_cooperative: id, id_apport: created.id_apport }, userId);
      }

      return res.status(201).json(created);
    } catch (error) {
      console.error('Create apport error:', error);
      return res.status(500).json({ error: 'Erreur lors de la déclaration d\'apport.' });
    }
  });

  app.put('/api/cooperatives/:id/apports/:apportId/validate', authenticateToken, writeLimiter, async (req: any, res: Response) => {
    try {
      const { id, apportId } = req.params;
      if (!UUID_REGEX.test(id) || !UUID_REGEX.test(apportId)) {
        return res.status(400).json({ error: 'Identifiant invalide.' });
      }

      const parsed = validateApportSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Décision invalide.' });

      const userId = req.user.id_utilisateur;
      const caller = await getActiveMembership(id, userId);
      if (!isCoopManager(caller, req.user.is_admin)) {
        return res.status(403).json({ error: 'Validation réservée à l\'administration coopérative (ROG-16).' });
      }

      const apport = await prisma.apportMembre.findUnique({ where: { id_apport: apportId } });
      if (!apport || apport.id_cooperative !== id) {
        return res.status(404).json({ error: 'Apport introuvable.' });
      }

      const updated = await prisma.apportMembre.update({
        where: { id_apport: apportId },
        data: {
          statut_validation: parsed.data.action === 'Valider' ? 'Validé' : 'Rejeté',
          valide_par: userId,
          date_validation: new Date(),
        },
      });

      return res.json(updated);
    } catch (error) {
      console.error('Validate apport error:', error);
      return res.status(500).json({ error: 'Erreur lors de la validation de l\'apport.' });
    }
  });

  // ==========================================================================
  // 8. COOPERATIVE ACTIVITIES & APPROVAL (ULT-07.5 — ACTIVITE_COOPERATIVE)
  // ==========================================================================
  app.post('/api/cooperatives/:id/activities', authenticateToken, writeLimiter, async (req: any, res: Response) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ error: 'ID coopérative invalide.' });

      const parsed = createActivitySchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Activité invalide.' });

      const userId = req.user.id_utilisateur;
      const membership = await getActiveMembership(id, userId);
      if (!membership || membership.statut_adhesion !== 'Actif') {
        return res.status(403).json({ error: 'Seuls les membres actifs peuvent proposer une activité.' });
      }

      const autoApprove = isCoopManager(membership, req.user.is_admin);
      const parsedDate = parsed.data.date_prevue ? new Date(parsed.data.date_prevue) : null;
      const validDate = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : null;

      const created = await prisma.activiteCooperative.create({
        data: {
          id_cooperative: id,
          id_auteur: userId,
          type_activite: parsed.data.type_activite,
          titre: parsed.data.titre,
          description: parsed.data.description,
          date_prevue: validDate,
          statut_validation: autoApprove ? 'Approuvé' : 'En attente',
          valide_par: autoApprove ? userId : null,
          date_validation: autoApprove ? new Date() : null,
        },
        include: { auteur: { select: PUBLIC_USER_SELECT } },
      });

      if (!autoApprove) {
        await notifyCoopAdmins(id, { type: 'COOP_PENDING_APPROVAL', id_cooperative: id, id_activite: created.id_activite }, userId);
      }

      return res.status(201).json(created);
    } catch (error) {
      console.error('Create coop activity error:', error);
      return res.status(500).json({ error: 'Erreur lors de la création de l\'activité.' });
    }
  });

  app.put('/api/cooperatives/:id/activities/:activityId/validate', authenticateToken, writeLimiter, async (req: any, res: Response) => {
    try {
      const { id, activityId } = req.params;
      if (!UUID_REGEX.test(id) || !UUID_REGEX.test(activityId)) {
        return res.status(400).json({ error: 'Identifiant invalide.' });
      }

      const parsed = validateDecisionSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ error: 'Décision invalide.' });

      const userId = req.user.id_utilisateur;
      const caller = await getActiveMembership(id, userId);
      if (!isCoopManager(caller, req.user.is_admin)) {
        return res.status(403).json({ error: 'Validation réservée à l\'administration coopérative (ROG-16).' });
      }

      const act = await prisma.activiteCooperative.findUnique({ where: { id_activite: activityId } });
      if (!act || act.id_cooperative !== id) {
        return res.status(404).json({ error: 'Activité introuvable.' });
      }

      const approved = parsed.data.action === 'Approuver';
      const updated = await prisma.activiteCooperative.update({
        where: { id_activite: activityId },
        data: {
          statut_validation: approved ? 'Approuvé' : 'Rejeté',
          valide_par: userId,
          date_validation: new Date(),
          motif_rejet: approved ? null : (parsed.data.motif_rejet || 'Rejeté par l\'administration coopérative'),
        },
      });

      return res.json(updated);
    } catch (error) {
      console.error('Validate coop activity error:', error);
      return res.status(500).json({ error: 'Erreur lors de la validation de l\'activité.' });
    }
  });
}
