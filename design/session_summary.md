# 🏁 Rapport Final du Déploiement : AgriPartners

Ce document récapitule l'architecture finale et la configuration réseau mise en place sur la machine virtuelle de développement pour l'application **AgriPartners**.

---

## 🏗️ Architecture Technique & Déploiement

L'application est déployée sur la VM Linux en exploitant à la fois les conteneurs Docker pour les services applicatifs et l'instance PostgreSQL native installée directement sur l'hôte pour la base de données.

```mermaid
graph TD
    Client[Navigateur Client - Hors VM] -- Port 80 (HTTP) --> Nginx[Frontend Nginx Container]
    
    subgraph VM_HOST["Machine Virtuelle (<VM_HOST>)"]
        subgraph Docker_Network["Réseau Docker (Bridge)"]
            Nginx -- Proxy /api/* --> NodeJS[Backend API Container]
            Nginx -- Proxy /ws --> NodeJS
            NodeJS -- Redis URL --> Redis[Redis Cache Container]
        end
        
        NodeJS -- TCP Local --> PostgresHost[PostgreSQL Instance Native]
    end
```

---

## ⚙️ Configuration Réseau & Accès Externe

Pour exposer proprement l'application en dehors de la VM, nous avons mis en place une configuration réseau robuste basée sur un proxy inverse Nginx :

1. **Proxy Inverse Unifié (Port 80)** : 
   - Toutes les requêtes statiques (Vite React), les appels d'API (`/api/*`), et les connexions temps réel WebSockets (`/ws`) transitent par le port **80** exposé par le conteneur Nginx.
   - Cela élimine totalement les blocages CORS et simplifie la configuration de sécurité.
   
2. **PostgreSQL Natif (Hôte VM)** :
   - L'instance native de PostgreSQL a été configurée dans `postgresql.conf` et `pg_hba.conf` pour autoriser les connexions authentifiées depuis le réseau bridge Docker.
   - La base de données `agripartners_db` a été créée pour l'utilisateur applicatif configuré via `.env`.
   - Le modèle logique physique complet (MPD) de **25 tables** (plateforme d'information, de mise en relation et de réseau B2B AgriNetwork sans flux financiers ni paiement), indexations, fonctions, et procédures stockées de certification a été conçu et documenté.
   
3. **Firewalld & Routage NAT (Gotcha CentOS/RHEL 9)** :
   - Le pare-feu local (`firewalld`) a été configuré pour autoriser explicitement le trafic HTTP sur le port **80**.
   - Le routage IP Masquerading (`--add-masquerade`) a été activé de manière permanente dans la zone active de `firewalld` pour permettre à la table d'iptables de Docker de rediriger correctement le trafic entrant vers le réseau bridge interne.

---

## 🌟 Fonctionnalités Implémentées dans le Frontend React (Vite)

L'interface de l'application a été enrichie avec un design haut de gamme noir/vert émeraude, conforme aux critères exigeants de pair-programming, avec une simulation interactive complète des spécifications MERISE :

- **Rôle Agriculteur Actif** : Session simulée pour le producteur **Cédric Élie** ([PRD]).
- **Formulaire de Publication d'Annonce (ULT-02.1)** :
  - Saisie de la variété (ex: *Régimes de Plantains*), de la quantité (ex: *200*), du prix unitaire (ex: *3500 FCFA*), de la description détaillée, et de l'URL de la photo du produit.
  - **Case à cocher "Vente au Détail B2C"** : Si cochée, le lot est instantanément notifié aux consommateurs finaux ([CNS]) via la règle de proximité géographique (Règle d'association `ROG-11`).
- **Flux d'Annonces Interactif** : Présentation premium sous forme de cartes affichant la variété, la quantité disponible, la localisation exacte, la devise, et un badge "Premium" si certifié.
- **Bouton de Certification à la Volée (ROG-03)** : Un inspecteur peut auditer le lot, ce qui génère une clé cryptographique scellée localement (Hash local) et ajoute un badge doré "Premium Label".
- **Flux de Notifications en Temps Réel** : Une zone dédiée affiche en direct les événements du système (ex: notifications B2B envoyées aux Grossistes [GSS], Transformateurs [Processor] et Détaillants [DET], ou bichets reçus sur le lot).

---

## 🚦 Statut du Déploiement

Les services sont tous actifs et opérationnels. La vérification réseau externe depuis l'hôte Mac s'est soldée par un succès retentissant :

```bash
# Vérification du point de terminaison de santé
curl -s http://<VM_HOST>/api/status
```

**Réponse obtenue :**
```json
{
  "status": "OK",
  "message": "AgriPartners API is online and fully operational",
  "timestamp": "2026-05-18T14:22:00.493Z",
  "database": "Connected (PostgreSQL)",
  "environment": "development"
}
```

L'application **AgriPartners** est accessible dans votre navigateur à l'adresse de votre hôte (ex. `http://localhost`).
