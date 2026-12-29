-- =============================================================================
--                               AGRIPARTNERS (AGP)
--                    MODÈLE PHYSIQUE DES DONNÉES (MPD)
--                    [SGBDR CIBLE : POSTGRESQL 15+]
-- =============================================================================
-- Ce script SQL génère l'intégralité du schéma physique de la base de données.
-- Il intègre :
--  - Les extensions requises (UUID et Fonctions Cryptographiques).
--  - Les 27 tables avec leurs clés (PK/FK) et contraintes d'intégrité (CHECK).
--  - Neutralité financière (ROG-04) : aucun portefeuille, aucune table de paiement
--    (transaction) ni d'assurance — plateforme pure d'information et de matching.
--  - Module Réseau Professionnel B2B (AgriNetwork) & Gouvernance Coopérative
--    (ROG-15/16 : adhésions par consentement, validation des lots & activités, apports).
--  - L'implémentation du Chaînage de Hash Local (PostgreSQL triggers).
--  - L'optimisation des index pour les requêtes à forte fréquence.
-- =============================================================================

-- Activation des extensions pour la génération d'UUIDv4 et les calculs de hash SHA-256
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Nettoyage préalable des tables existantes pour réinstallation propre
DROP TABLE IF EXISTS activite_cooperative CASCADE;
DROP TABLE IF EXISTS apport_membre CASCADE;
DROP TABLE IF EXISTS publication_communaute CASCADE;
DROP TABLE IF EXISTS membre_communaute CASCADE;
DROP TABLE IF EXISTS communaute CASCADE;
DROP TABLE IF EXISTS message_direct CASCADE;
DROP TABLE IF EXISTS abonnement_reseau CASCADE;
DROP TABLE IF EXISTS connexion_partenaire CASCADE;
DROP TABLE IF EXISTS message_tchat CASCADE;
DROP TABLE IF EXISTS bid CASCADE;
DROP TABLE IF EXISTS evaluation_article CASCADE;
DROP TABLE IF EXISTS evaluation_utilisateur CASCADE;
DROP TABLE IF EXISTS tele_consultation CASCADE;
DROP TABLE IF EXISTS article_blog CASCADE;
DROP TABLE IF EXISTS assurance CASCADE;
DROP TABLE IF EXISTS stocker CASCADE;
DROP TABLE IF EXISTS entrepot CASCADE;
DROP TABLE IF EXISTS candidature_transport CASCADE;
DROP TABLE IF EXISTS trajet_transport CASCADE;
DROP TABLE IF EXISTS transaction CASCADE;
DROP TABLE IF EXISTS composer CASCADE;
DROP TABLE IF EXISTS commande CASCADE;
DROP TABLE IF EXISTS certificat CASCADE;
DROP TABLE IF EXISTS photo_produit CASCADE;
DROP TABLE IF EXISTS lot_produit CASCADE;
DROP TABLE IF EXISTS vehicule CASCADE;
DROP TABLE IF EXISTS adherer CASCADE;
DROP TABLE IF EXISTS cooperative CASCADE;
DROP TABLE IF EXISTS utilisateur CASCADE;

-- =============================================================================
-- 1. Table : UTILISATEUR
-- =============================================================================
CREATE TABLE utilisateur (
    id_utilisateur UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    nom VARCHAR(100) NOT NULL,
    prenom VARCHAR(100) NOT NULL,
    nom_utilisateur VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    telephone VARCHAR(20) UNIQUE NOT NULL,
    mot_de_passe VARCHAR(255) NOT NULL,
    type_acteur VARCHAR(30) NOT NULL,
    statut_compte VARCHAR(20) NOT NULL DEFAULT 'Incomplet',
    localite VARCHAR(100) NULL,
    bio_professionnelle TEXT NULL,
    specialites VARCHAR(255) NULL,
    visible_annuaire BOOLEAN NOT NULL DEFAULT TRUE,
    localisation_latitude DECIMAL(9,6) NULL,
    localisation_longitude DECIMAL(9,6) NULL,
    date_inscription TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_type_acteur CHECK (type_acteur IN ('Agriculteur', 'Grossiste', 'Détaillant', 'Transporteur', 'Magasinier', 'Expert')),
    CONSTRAINT chk_statut_compte CHECK (statut_compte IN ('Incomplet', 'Complet'))
);

-- =============================================================================
-- 2. Table : COOPERATIVE
-- =============================================================================
CREATE TABLE cooperative (
    id_cooperative UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_createur UUID NULL REFERENCES utilisateur(id_utilisateur) ON DELETE SET NULL,
    nom_cooperative VARCHAR(150) UNIQUE NOT NULL,
    description TEXT NULL,
    filiere_principale VARCHAR(100) NULL,
    localisation_siege VARCHAR(255) NOT NULL,
    date_creation TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- =============================================================================
-- 3. Table : ADHERER (Table associative N:N Utilisateur <-> Coopérative)
-- =============================================================================
CREATE TABLE adherer (
    id_utilisateur UUID REFERENCES utilisateur(id_utilisateur) ON DELETE CASCADE,
    id_cooperative UUID REFERENCES cooperative(id_cooperative) ON DELETE CASCADE,
    role_coop VARCHAR(20) NOT NULL DEFAULT 'Membre',
    statut_adhesion VARCHAR(20) NOT NULL DEFAULT 'Invité',
    invite_par UUID NULL REFERENCES utilisateur(id_utilisateur) ON DELETE SET NULL,
    date_adhesion DATE NOT NULL DEFAULT CURRENT_DATE,
    date_validation TIMESTAMP NULL,
    PRIMARY KEY (id_utilisateur, id_cooperative),
    CONSTRAINT chk_role_coop CHECK (role_coop IN ('Admin', 'Gestionnaire', 'Membre')),
    CONSTRAINT chk_statut_adhesion CHECK (statut_adhesion IN ('Invité', 'Demande', 'Actif', 'Suspendu', 'Refusé'))
);

-- =============================================================================
-- 4. Table : VEHICULE
-- =============================================================================
CREATE TABLE vehicule (
    id_vehicule UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_utilisateur UUID NOT NULL REFERENCES utilisateur(id_utilisateur) ON DELETE CASCADE,
    immatriculation VARCHAR(30) UNIQUE NOT NULL,
    type_vehicule VARCHAR(50) NOT NULL,
    capacite_poids INT NOT NULL,
    capacite_volume DECIMAL(6,2) NOT NULL,
    localite_vehicule VARCHAR(100) NOT NULL,
    presence_capteur_iot BOOLEAN NOT NULL DEFAULT FALSE,
    disponible BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT chk_capacite_poids CHECK (capacite_poids > 0),
    CONSTRAINT chk_capacite_volume CHECK (capacite_volume > 0.00)
);

-- =============================================================================
-- 5. Table : LOT_PRODUIT
-- =============================================================================
CREATE TABLE lot_produit (
    id_lot UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_utilisateur UUID NOT NULL REFERENCES utilisateur(id_utilisateur) ON DELETE CASCADE,
    id_cooperative UUID NULL REFERENCES cooperative(id_cooperative) ON DELETE SET NULL,
    variete VARCHAR(100) NOT NULL,
    date_recolte DATE NULL,
    quantite_disponible DECIMAL(12,2) NOT NULL,
    unite_mesure VARCHAR(20) NOT NULL,
    prix_unitaire DECIMAL(12,2) NOT NULL,
    devise VARCHAR(5) NOT NULL,
    type_lot VARCHAR(30) NOT NULL,
    statut_lot VARCHAR(20) NOT NULL DEFAULT 'Disponible',
    statut_validation_coop VARCHAR(20) NULL,
    valide_par UUID NULL REFERENCES utilisateur(id_utilisateur) ON DELETE SET NULL,
    date_validation_coop TIMESTAMP NULL,
    motif_rejet_coop VARCHAR(300) NULL,
    description TEXT NULL,
    vente_au_detail BOOLEAN NOT NULL DEFAULT FALSE,
    qr_code_unique VARCHAR(255) UNIQUE NOT NULL,
    nombre_bids_ouverts INT NOT NULL DEFAULT 0,
    localisation_stock_latitude DECIMAL(9,6) NOT NULL,
    localisation_stock_longitude DECIMAL(9,6) NOT NULL,
    CONSTRAINT chk_quantite_disponible CHECK (quantite_disponible >= 0.00),
    CONSTRAINT chk_prix_unitaire CHECK (prix_unitaire > 0.00),
    CONSTRAINT chk_devise CHECK (devise IN ('FCFA', 'EUR', 'USD')),
    CONSTRAINT chk_type_lot CHECK (type_lot IN ('Agricole', 'Gros', 'Détail')),
    CONSTRAINT chk_statut_lot CHECK (statut_lot IN ('En attente', 'Disponible', 'Réservé', 'Vendu', 'Suspendu')),
    CONSTRAINT chk_statut_validation_coop CHECK (statut_validation_coop IS NULL OR statut_validation_coop IN ('En attente', 'Approuvé', 'Rejeté')),
    CONSTRAINT chk_nombre_bids CHECK (nombre_bids_ouverts >= 0)
);

-- =============================================================================
-- 6. Table : PHOTO_PRODUIT
-- =============================================================================
CREATE TABLE photo_produit (
    id_photo UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_lot UUID NOT NULL REFERENCES lot_produit(id_lot) ON DELETE CASCADE,
    chemin_url VARCHAR(512) NOT NULL,
    date_upload TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- =============================================================================
-- 7. Table : CERTIFICAT (Chaînage de Hash Local pour l'anti-falsification)
-- =============================================================================
CREATE TABLE certificat (
    id_certificat UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_lot UUID UNIQUE NOT NULL REFERENCES lot_produit(id_lot) ON DELETE CASCADE,
    id_utilisateur UUID NOT NULL REFERENCES utilisateur(id_utilisateur) ON DELETE RESTRICT,
    hash_courant VARCHAR(64) UNIQUE NOT NULL,
    hash_parent VARCHAR(64) UNIQUE NULL,
    score_qualite DECIMAL(4,2) NOT NULL,
    date_emission TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    date_expiration_estimee DATE NOT NULL,
    CONSTRAINT chk_score_qualite CHECK (score_qualite >= 0.00 AND score_qualite <= 5.00)
);

-- =============================================================================
-- 8. Table : COMMANDE (Accord de mise en relation & réservation, sans paiement)
-- =============================================================================
CREATE TABLE commande (
    id_commande UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_utilisateur UUID NOT NULL REFERENCES utilisateur(id_utilisateur) ON DELETE RESTRICT,
    date_creation TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    statut_commande VARCHAR(30) NOT NULL DEFAULT 'Initiée',
    montant_total DECIMAL(12,2) NOT NULL, -- Estimation indicative convenue (règlement hors-plateforme)
    devise VARCHAR(5) NOT NULL,
    CONSTRAINT chk_statut_commande CHECK (statut_commande IN ('Initiée', 'Confirmée', 'En transit', 'Livrée', 'Incident', 'Clôturée', 'Annulée')),
    CONSTRAINT chk_montant_total CHECK (montant_total >= 0.00),
    CONSTRAINT chk_devise_commande CHECK (devise IN ('FCFA', 'EUR', 'USD'))
);

-- =============================================================================
-- 9. Table : COMPOSER (Table associative N:N Commande <-> Lot)
-- =============================================================================
CREATE TABLE composer (
    id_commande UUID REFERENCES commande(id_commande) ON DELETE CASCADE,
    id_lot UUID REFERENCES lot_produit(id_lot) ON DELETE RESTRICT,
    quantite_commandee DECIMAL(12,2) NOT NULL,
    prix_unitaire_convenu DECIMAL(12,2) NOT NULL,
    PRIMARY KEY (id_commande, id_lot),
    CONSTRAINT chk_quantite_commandee CHECK (quantite_commandee > 0.00),
    CONSTRAINT chk_prix_unitaire_convenu CHECK (prix_unitaire_convenu > 0.00)
);

-- =============================================================================
-- 10. Table : TRAJET_TRANSPORT
-- =============================================================================
CREATE TABLE trajet_transport (
    id_trajet UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_commande UUID UNIQUE NOT NULL REFERENCES commande(id_commande) ON DELETE CASCADE,
    id_vehicule UUID NULL REFERENCES vehicule(id_vehicule) ON DELETE SET NULL,
    lieu_chargement VARCHAR(255) NOT NULL,
    lieu_livraison VARCHAR(255) NOT NULL,
    date_depart_prevue TIMESTAMP NOT NULL,
    date_livraison_effective TIMESTAMP NULL,
    tarif_transport DECIMAL(12,2) NULL,
    devise VARCHAR(5) NOT NULL,
    statut_transport VARCHAR(30) NOT NULL DEFAULT 'En attente d''offre',
    temperature_iot_moyenne DECIMAL(4,2) NULL,
    CONSTRAINT chk_tarif_transport CHECK (tarif_transport IS NULL OR tarif_transport >= 0.00),
    CONSTRAINT chk_devise_transport CHECK (devise IN ('FCFA', 'EUR', 'USD')),
    CONSTRAINT chk_statut_transport CHECK (statut_transport IN ('En attente d''offre', 'Affecté', 'En transit', 'Livré', 'Annulé'))
);

-- =============================================================================
-- 11. Table : CANDIDATURE_TRANSPORT (Table associative N:N Trajet <-> Véhicule)
-- =============================================================================
CREATE TABLE candidature_transport (
    id_trajet UUID REFERENCES trajet_transport(id_trajet) ON DELETE CASCADE,
    id_vehicule UUID REFERENCES vehicule(id_vehicule) ON DELETE CASCADE,
    tarif_propose DECIMAL(12,2) NOT NULL,
    devise VARCHAR(5) NOT NULL,
    date_soumission TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    statut_candidature VARCHAR(20) NOT NULL DEFAULT 'En attente',
    PRIMARY KEY (id_trajet, id_vehicule),
    CONSTRAINT chk_tarif_propose CHECK (tarif_propose > 0.00),
    CONSTRAINT chk_devise_candidature CHECK (devise IN ('FCFA', 'EUR', 'USD')),
    CONSTRAINT chk_statut_candidature CHECK (statut_candidature IN ('En attente', 'Acceptée', 'Refusée'))
);

-- =============================================================================
-- 12. Table : ENTREPOT
-- =============================================================================
CREATE TABLE entrepot (
    id_entrepot UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_utilisateur UUID NOT NULL REFERENCES utilisateur(id_utilisateur) ON DELETE RESTRICT,
    nom_entrepot VARCHAR(150) NOT NULL,
    capacite_volume_total DECIMAL(8,2) NOT NULL,
    capacite_volume_disponible DECIMAL(8,2) NOT NULL,
    adresse VARCHAR(255) NOT NULL,
    localisation_latitude DECIMAL(9,6) NOT NULL,
    localisation_longitude DECIMAL(9,6) NOT NULL,
    CONSTRAINT chk_capacite_volume_total CHECK (capacite_volume_total > 0.00),
    CONSTRAINT chk_capacite_volume_dispo CHECK (capacite_volume_disponible >= 0.00 AND capacite_volume_disponible <= capacite_volume_total)
);

-- =============================================================================
-- 13. Table : STOCKER (Table associative N:N Entrepot <-> Lot)
-- =============================================================================
CREATE TABLE stocker (
    id_entrepot UUID REFERENCES entrepot(id_entrepot) ON DELETE CASCADE,
    id_lot UUID REFERENCES lot_produit(id_lot) ON DELETE RESTRICT,
    quantite_stockee_kg INT NOT NULL,
    date_entree DATE NOT NULL DEFAULT CURRENT_DATE,
    date_sortie DATE NULL,
    PRIMARY KEY (id_entrepot, id_lot),
    CONSTRAINT chk_quantite_stockee CHECK (quantite_stockee_kg > 0)
);

-- =============================================================================
-- 14. Table : ARTICLE_BLOG
-- =============================================================================
CREATE TABLE article_blog (
    id_article UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_utilisateur UUID NOT NULL REFERENCES utilisateur(id_utilisateur) ON DELETE RESTRICT,
    titre VARCHAR(200) NOT NULL,
    contenu TEXT NOT NULL,
    statut_article VARCHAR(20) NOT NULL DEFAULT 'Brouillon',
    date_publication TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_statut_article CHECK (statut_article IN ('Brouillon', 'Publié'))
);

-- =============================================================================
-- 15. Table : TELE_CONSULTATION (Mise en relation sans facturation sur AGP)
-- =============================================================================
CREATE TABLE tele_consultation (
    id_consultation UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_utilisateur_agriculteur UUID NOT NULL REFERENCES utilisateur(id_utilisateur) ON DELETE CASCADE,
    id_utilisateur_expert UUID NOT NULL REFERENCES utilisateur(id_utilisateur) ON DELETE RESTRICT,
    date_heure_prevue TIMESTAMP NOT NULL,
    lien_visioconference VARCHAR(255) NULL,
    statut_consultation VARCHAR(30) NOT NULL DEFAULT 'Planifiée',
    CONSTRAINT chk_statut_consultation CHECK (statut_consultation IN ('Planifiée', 'Confirmée', 'Terminée', 'Annulée'))
);

-- =============================================================================
-- 16. Table : EVALUATION_UTILISATEUR
-- =============================================================================
CREATE TABLE evaluation_utilisateur (
    id_evaluation_utilisateur UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_auteur UUID NOT NULL REFERENCES utilisateur(id_utilisateur) ON DELETE CASCADE,
    id_cible UUID NOT NULL REFERENCES utilisateur(id_utilisateur) ON DELETE CASCADE,
    id_commande UUID NULL REFERENCES commande(id_commande) ON DELETE SET NULL,
    note INT NOT NULL,
    commentaire TEXT NULL,
    date_evaluation TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_note_utilisateur CHECK (note >= 1 AND note <= 5)
);

-- =============================================================================
-- 17. Table : EVALUATION_ARTICLE
-- =============================================================================
CREATE TABLE evaluation_article (
    id_evaluation_article UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_utilisateur UUID NOT NULL REFERENCES utilisateur(id_utilisateur) ON DELETE CASCADE,
    id_article UUID NOT NULL REFERENCES article_blog(id_article) ON DELETE CASCADE,
    note INT NOT NULL,
    commentaire TEXT NULL,
    date_evaluation TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_note_article CHECK (note >= 1 AND note <= 5)
);

-- =============================================================================
-- 18. Table : BID (Système de négociation dynamique)
-- =============================================================================
CREATE TABLE bid (
    id_bid UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_lot UUID NOT NULL REFERENCES lot_produit(id_lot) ON DELETE CASCADE,
    id_acheteur UUID NOT NULL REFERENCES utilisateur(id_utilisateur) ON DELETE CASCADE,
    quantite_proposee DECIMAL(12,2) NOT NULL,
    prix_unitaire_propose DECIMAL(12,2) NOT NULL,
    devise VARCHAR(5) NOT NULL,
    statut_bid VARCHAR(20) NOT NULL DEFAULT 'En attente',
    date_creation TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_quantite_proposee CHECK (quantite_proposee > 0.00),
    CONSTRAINT chk_prix_propose CHECK (prix_unitaire_propose > 0.00),
    CONSTRAINT chk_devise_bid CHECK (devise IN ('FCFA', 'EUR', 'USD')),
    CONSTRAINT chk_statut_bid CHECK (statut_bid IN ('En attente', 'Accepte', 'Refuse', 'Expire'))
);

-- =============================================================================
-- 19. Table : MESSAGE_TCHAT (Messagerie contextuelle fermée)
-- =============================================================================
CREATE TABLE message_tchat (
    id_message UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_bid UUID NOT NULL REFERENCES bid(id_bid) ON DELETE CASCADE,
    id_expediteur UUID NOT NULL REFERENCES utilisateur(id_utilisateur) ON DELETE CASCADE,
    contenu_texte TEXT NOT NULL,
    date_envoi TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- =============================================================================
-- 20. Table : CONNEXION_PARTENAIRE (Réseau B2B - Invitations & Partenariats)
-- =============================================================================
CREATE TABLE connexion_partenaire (
    id_connexion UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_demandeur UUID NOT NULL REFERENCES utilisateur(id_utilisateur) ON DELETE CASCADE,
    id_destinataire UUID NOT NULL REFERENCES utilisateur(id_utilisateur) ON DELETE CASCADE,
    statut_connexion VARCHAR(20) NOT NULL DEFAULT 'En attente',
    message_invitation VARCHAR(300) NULL,
    date_demande TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    date_reponse TIMESTAMP NULL,
    CONSTRAINT chk_connexion_diff_users CHECK (id_demandeur <> id_destinataire),
    CONSTRAINT chk_statut_connexion CHECK (statut_connexion IN ('En attente', 'Acceptee', 'Refusee', 'Bloquee'))
);

-- =============================================================================
-- 21. Table : ABONNEMENT_RESEAU (Suivi Acteur / Coopérative / Filière)
-- =============================================================================
CREATE TABLE abonnement_reseau (
    id_abonnement UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_abonne UUID NOT NULL REFERENCES utilisateur(id_utilisateur) ON DELETE CASCADE,
    type_cible VARCHAR(20) NOT NULL,
    id_cible_utilisateur UUID NULL REFERENCES utilisateur(id_utilisateur) ON DELETE CASCADE,
    id_cible_cooperative UUID NULL REFERENCES cooperative(id_cooperative) ON DELETE CASCADE,
    filiere_culture VARCHAR(100) NULL,
    region_cible VARCHAR(100) NULL,
    date_abonnement TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_type_cible_abonnement CHECK (type_cible IN ('Utilisateur', 'Cooperative', 'Filiere')),
    CONSTRAINT chk_abonnement_cible CHECK (
        (type_cible = 'Utilisateur' AND id_cible_utilisateur IS NOT NULL AND id_cible_utilisateur <> id_abonne AND id_cible_cooperative IS NULL AND filiere_culture IS NULL)
        OR (type_cible = 'Cooperative' AND id_cible_cooperative IS NOT NULL AND id_cible_utilisateur IS NULL AND filiere_culture IS NULL)
        OR (type_cible = 'Filiere' AND filiere_culture IS NOT NULL AND id_cible_utilisateur IS NULL AND id_cible_cooperative IS NULL)
    )
);

-- =============================================================================
-- 22. Table : MESSAGE_DIRECT (Messagerie privée entre partenaires connectés)
-- =============================================================================
CREATE TABLE message_direct (
    id_message_direct UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_connexion UUID NOT NULL REFERENCES connexion_partenaire(id_connexion) ON DELETE CASCADE,
    id_expediteur UUID NOT NULL REFERENCES utilisateur(id_utilisateur) ON DELETE CASCADE,
    id_destinataire UUID NOT NULL REFERENCES utilisateur(id_utilisateur) ON DELETE CASCADE,
    contenu_texte TEXT NOT NULL,
    lu BOOLEAN NOT NULL DEFAULT FALSE,
    date_envoi TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_message_direct_diff_users CHECK (id_expediteur <> id_destinataire)
);

-- =============================================================================
-- 23. Table : COMMUNAUTE (Forums thématiques et régionaux)
-- =============================================================================
CREATE TABLE communaute (
    id_communaute UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_createur UUID NOT NULL REFERENCES utilisateur(id_utilisateur) ON DELETE RESTRICT,
    nom_communaute VARCHAR(150) UNIQUE NOT NULL,
    description TEXT NULL,
    filiere_theme VARCHAR(100) NOT NULL,
    region VARCHAR(100) NULL,
    type_acces VARCHAR(20) NOT NULL DEFAULT 'Publique',
    date_creation TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_type_acces_communaute CHECK (type_acces IN ('Publique', 'Sur_Invitation'))
);

-- =============================================================================
-- 24. Table : MEMBRE_COMMUNAUTE (Table associative N:N Communauté <-> Utilisateur)
-- =============================================================================
CREATE TABLE membre_communaute (
    id_communaute UUID REFERENCES communaute(id_communaute) ON DELETE CASCADE,
    id_utilisateur UUID REFERENCES utilisateur(id_utilisateur) ON DELETE CASCADE,
    role_membre VARCHAR(20) NOT NULL DEFAULT 'Membre',
    date_adhesion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id_communaute, id_utilisateur),
    CONSTRAINT chk_role_membre CHECK (role_membre IN ('Admin', 'Moderateur', 'Membre'))
);

-- =============================================================================
-- 25. Table : PUBLICATION_COMMUNAUTE (Posts, Q&A, Besoins groupés & Réponses)
-- =============================================================================
CREATE TABLE publication_communaute (
    id_publication UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_communaute UUID NOT NULL REFERENCES communaute(id_communaute) ON DELETE CASCADE,
    id_auteur UUID NOT NULL REFERENCES utilisateur(id_utilisateur) ON DELETE CASCADE,
    id_publication_parent UUID NULL REFERENCES publication_communaute(id_publication) ON DELETE CASCADE,
    type_publication VARCHAR(30) NOT NULL DEFAULT 'Discussion',
    titre VARCHAR(200) NULL,
    contenu TEXT NOT NULL,
    date_publication TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_type_publication CHECK (type_publication IN ('Discussion', 'Question', 'Besoin_Groupe', 'Alerte_Marche', 'Reponse'))
);

-- =============================================================================
-- 26. Table : APPORT_MEMBRE (Suivi Quantitatif des Apports Coopératifs)
-- =============================================================================
CREATE TABLE apport_membre (
    id_apport UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_lot UUID NOT NULL REFERENCES lot_produit(id_lot) ON DELETE CASCADE,
    id_cooperative UUID NOT NULL REFERENCES cooperative(id_cooperative) ON DELETE CASCADE,
    id_utilisateur UUID NOT NULL REFERENCES utilisateur(id_utilisateur) ON DELETE CASCADE,
    quantite_apportee DECIMAL(12,2) NOT NULL,
    unite_mesure VARCHAR(20) NOT NULL,
    statut_validation VARCHAR(20) NOT NULL DEFAULT 'En attente',
    valide_par UUID NULL REFERENCES utilisateur(id_utilisateur) ON DELETE SET NULL,
    notes VARCHAR(300) NULL,
    date_apport TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    date_validation TIMESTAMP NULL,
    CONSTRAINT chk_quantite_apportee CHECK (quantite_apportee > 0.00),
    CONSTRAINT chk_statut_apport CHECK (statut_validation IN ('En attente', 'Validé', 'Rejeté'))
);

-- =============================================================================
-- 27. Table : ACTIVITE_COOPERATIVE (Activités Soumises à Validation Admin)
-- =============================================================================
CREATE TABLE activite_cooperative (
    id_activite UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    id_cooperative UUID NOT NULL REFERENCES cooperative(id_cooperative) ON DELETE CASCADE,
    id_auteur UUID NOT NULL REFERENCES utilisateur(id_utilisateur) ON DELETE CASCADE,
    type_activite VARCHAR(30) NOT NULL,
    titre VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    date_prevue TIMESTAMP NULL,
    statut_validation VARCHAR(20) NOT NULL DEFAULT 'En attente',
    valide_par UUID NULL REFERENCES utilisateur(id_utilisateur) ON DELETE SET NULL,
    motif_rejet VARCHAR(300) NULL,
    date_creation TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    date_validation TIMESTAMP NULL,
    CONSTRAINT chk_type_activite CHECK (type_activite IN ('Annonce', 'Transport_Groupe', 'Besoin_Intrants', 'Reunion')),
    CONSTRAINT chk_statut_activite CHECK (statut_validation IN ('En attente', 'Approuvé', 'Rejeté'))
);


-- =============================================================================
--                 LOGIQUE APPLICATIVE INTERNE (TRIGGERS & PROCEDURES)
-- =============================================================================

--------------------------------------------------------------------------------
-- TRIGGER 1 : Calcul automatique du Chaînage de Hash Local (Certificat)
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_chainage_hash_certificat()
RETURNS TRIGGER AS $$
DECLARE
    last_hash VARCHAR(64);
BEGIN
    -- Récupération du hash_courant du dernier certificat chronologique
    SELECT hash_courant INTO last_hash 
    FROM certificat 
    ORDER BY date_emission DESC 
    LIMIT 1;
    
    -- Assignation du hash parent (NULL si premier certificat)
    NEW.hash_parent := last_hash;
    
    -- Calcul cryptographique SHA-256 du certificat courant
    NEW.hash_courant := encode(digest(
        concat(
            NEW.id_certificat::text, 
            NEW.id_lot::text, 
            NEW.score_qualite::text, 
            COALESCE(NEW.hash_parent, 'SEED_AGRIPARTNERS_2026')
        ), 
        'sha256'
    ), 'hex');
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_chainage_hash_certificat
BEFORE INSERT ON certificat
FOR EACH ROW
EXECUTE FUNCTION fn_chainage_hash_certificat();


--------------------------------------------------------------------------------
-- TRIGGER 2 : Synchronisation dynamique du compteur 'nombre_bids_ouverts'
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_update_nombre_bids_ouverts()
RETURNS TRIGGER AS $$
BEGIN
    -- En cas d'insertion d'un bid à l'état 'En attente'
    IF (TG_OP = 'INSERT') THEN
        IF (NEW.statut_bid = 'En attente') THEN
            UPDATE lot_produit 
            SET nombre_bids_ouverts = nombre_bids_ouverts + 1 
            WHERE id_lot = NEW.id_lot;
        END IF;
    
    -- En cas de mise à jour du statut du bid
    ELSIF (TG_OP = 'UPDATE') THEN
        -- Si le bid passe de 'En attente' à un statut clos (Accepte, Refuse, Expire)
        IF (OLD.statut_bid = 'En attente' AND NEW.statut_bid <> 'En attente') THEN
            UPDATE lot_produit 
            SET nombre_bids_ouverts = GREATEST(0, nombre_bids_ouverts - 1) 
            WHERE id_lot = NEW.id_lot;
        -- Si un bid clos repasse (rarely) à l'état 'En attente'
        ELSIF (OLD.statut_bid <> 'En attente' AND NEW.statut_bid = 'En attente') THEN
            UPDATE lot_produit 
            SET nombre_bids_ouverts = nombre_bids_ouverts + 1 
            WHERE id_lot = NEW.id_lot;
        END IF;
        
    -- En cas de suppression du bid
    ELSIF (TG_OP = 'DELETE') THEN
        IF (OLD.statut_bid = 'En attente') THEN
            UPDATE lot_produit 
            SET nombre_bids_ouverts = GREATEST(0, nombre_bids_ouverts - 1) 
            WHERE id_lot = OLD.id_lot;
        END IF;
    END IF;
    
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_update_bids_count
AFTER INSERT OR UPDATE OR DELETE ON bid
FOR EACH ROW
EXECUTE FUNCTION fn_update_nombre_bids_ouverts();


--------------------------------------------------------------------------------
-- PROCÉDURE STOCKÉE : Validation d'un Bid (OP-20) & Mutex de Stock (ROG-08)
--------------------------------------------------------------------------------
CREATE OR REPLACE PROCEDURE pr_accepter_bid(p_id_bid UUID)
AS $$
DECLARE
    v_id_lot UUID;
    v_id_acheteur UUID;
    v_quantite_proposee DECIMAL(12,2);
    v_prix_unitaire DECIMAL(12,2);
    v_devise VARCHAR(5);
    v_stock_actuel DECIMAL(12,2);
    v_nouveau_stock DECIMAL(12,2);
    v_id_commande UUID;
BEGIN
    -- 1. Récupération et vérification de l'existence du Bid
    SELECT id_lot, id_acheteur, quantite_proposee, prix_unitaire_propose, devise
    INTO v_id_lot, v_id_acheteur, v_quantite_proposee, v_prix_unitaire, v_devise
    FROM bid 
    WHERE id_bid = p_id_bid AND statut_bid = 'En attente';
    
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Le bid spécifié n''existe pas ou n''est plus en attente.';
    END IF;
    
    -- 2. VERROU MUTEX (SELECT FOR UPDATE) pour éviter la survente simultanée
    SELECT quantite_disponible INTO v_stock_actuel 
    FROM lot_produit 
    WHERE id_lot = v_id_lot 
    FOR UPDATE;
    
    -- 3. Vérification des stocks physiques
    IF v_stock_actuel < v_quantite_proposee THEN
        RAISE EXCEPTION 'Stock insuffisant pour valider cette offre de bid (Stock disponible: %, Offre: %).', v_stock_actuel, v_quantite_proposee;
    END IF;
    
    -- 4. Déduction logique et physique du stock du lot
    v_nouveau_stock := v_stock_actuel - v_quantite_proposee;
    
    UPDATE lot_produit 
    SET quantite_disponible = v_nouveau_stock,
        statut_lot = CASE WHEN v_nouveau_stock = 0.00 THEN 'Vendu' ELSE 'Disponible' END
    WHERE id_lot = v_id_lot;
    
    -- 5. Passage du Bid sélectionné à 'Accepte'
    UPDATE bid 
    SET statut_bid = 'Accepte' 
    WHERE id_bid = p_id_bid;
    
    -- 6. Génération automatique de la commande liée (Liaison bid -> commande)
    INSERT INTO commande (id_utilisateur, statut_commande, montant_total, devise)
    VALUES (v_id_acheteur, 'Initiée', (v_quantite_proposee * v_prix_unitaire), v_devise)
    RETURNING id_commande INTO v_id_commande;
    
    -- Ajout dans la table de composition
    INSERT INTO composer (id_commande, id_lot, quantite_commandee, prix_unitaire_convenu)
    VALUES (v_id_commande, v_id_lot, v_quantite_proposee, v_prix_unitaire);
    
    -- 7. EXPIRATION EN CASCADE (Anti-survente) : Expiration de tous les autres bids en attente 
    -- devenus incompatibles avec le nouveau stock disponible
    UPDATE bid 
    SET statut_bid = 'Expire' 
    WHERE id_lot = v_id_lot 
      AND id_bid <> p_id_bid 
      AND statut_bid = 'En attente'
      AND quantite_proposee > v_nouveau_stock;
      
    COMMIT;
END;
$$ LANGUAGE plpgsql;


-- =============================================================================
--                    OPTIMISATIONS PHYSIQUES (INDEXATIONS)
-- =============================================================================

-- Authentification & Onboarding (ULT-01)
CREATE INDEX idx_utilisateur_email ON utilisateur(email);
CREATE INDEX idx_utilisateur_telephone ON utilisateur(telephone);
CREATE INDEX idx_utilisateur_username ON utilisateur(nom_utilisateur);

-- Requêtes Marketplace & Compteurs (ULT-02 & ULT-04)
CREATE INDEX idx_lot_statut ON lot_produit(statut_lot);
CREATE INDEX idx_lot_vendeur ON lot_produit(id_utilisateur);
CREATE INDEX idx_lot_bids_ouverts ON lot_produit(nombre_bids_ouverts);
CREATE INDEX idx_photo_produit_lot ON photo_produit(id_lot);

-- Négociation Bids & Messagerie (ULT-04)
CREATE INDEX idx_bid_lot ON bid(id_lot);
CREATE INDEX idx_bid_acheteur ON bid(id_acheteur);
CREATE INDEX idx_bid_statut ON bid(statut_bid);
CREATE INDEX idx_message_tchat_bid ON message_tchat(id_bid);

-- Logistique & IoT (ULT-03)
CREATE INDEX idx_trajet_commande ON trajet_transport(id_commande);
CREATE INDEX idx_candidature_trajet ON candidature_transport(id_trajet);

-- Évaluations (ULT-05)
CREATE INDEX idx_eval_user_cible ON evaluation_utilisateur(id_cible);
CREATE INDEX idx_eval_article_cible ON evaluation_article(id_article);

-- Réseau Professionnel B2B / AgriNetwork (ULT-06)
CREATE INDEX idx_utilisateur_annuaire ON utilisateur(type_acteur, localite, visible_annuaire);
CREATE UNIQUE INDEX uq_connexion_paire ON connexion_partenaire (LEAST(id_demandeur, id_destinataire), GREATEST(id_demandeur, id_destinataire));
CREATE INDEX idx_connexion_destinataire ON connexion_partenaire(id_destinataire, statut_connexion);
CREATE UNIQUE INDEX uq_abonnement_user ON abonnement_reseau(id_abonne, id_cible_utilisateur) WHERE type_cible = 'Utilisateur';
CREATE UNIQUE INDEX uq_abonnement_coop ON abonnement_reseau(id_abonne, id_cible_cooperative) WHERE type_cible = 'Cooperative';
CREATE UNIQUE INDEX uq_abonnement_filiere ON abonnement_reseau(id_abonne, filiere_culture, COALESCE(region_cible, '')) WHERE type_cible = 'Filiere';
CREATE INDEX idx_message_direct_connexion ON message_direct(id_connexion, date_envoi);
CREATE INDEX idx_message_direct_dest_non_lu ON message_direct(id_destinataire, lu);
CREATE INDEX idx_communaute_filiere_region ON communaute(filiere_theme, region);
CREATE INDEX idx_publication_communaute_date ON publication_communaute(id_communaute, date_publication);
CREATE INDEX idx_publication_parent ON publication_communaute(id_publication_parent);
