import { useState, useEffect } from 'react';
import type { FormEvent } from 'react';
import './App.css';
import ProducteurIndex from './producteur';
import GrossisteIndex from './grossiste';
import DetaillantIndex from './detaillant';
import MagasinierIndex from './magasinier';
import TransformateurIndex from './transformateur/index';
import TransporteurIndex from './transporteur/index';
import ConsommateurIndex from './consommateur/index';
import ExpertIndex from './expert/index';
import CooperativeIndex from './cooperative/index';
import BlogIndex from './blog/BlogIndex';
import AdminPage from './admin/AdminPage';
import ArticlePage from './blog/ArticlePage';
import NetworkPage from './network/NetworkPage';
interface Lot {
  id_lot: string;
  id_utilisateur?: string;
  id_cooperative?: string | null;
  cooperative?: { id_cooperative: string; nom_cooperative: string; localisation_siege?: string } | null;
  apports?: Array<{
    id_apport: string;
    quantite_apportee: number | string;
    unite_mesure: string;
    membre?: { id_utilisateur: string; prenom: string; nom: string; localite?: string };
  }>;
  variete: string;
  quantite_disponible: number;
  unite_mesure: string;
  prix_unitaire: number;
  devise: string;
  type_lot: string;
  description: string;
  vente_au_detail: boolean;
  nombre_bids_ouverts: number;
  localisation: string;
  chemin_url: string;
  premium: boolean;
  proprietaire?: any;
  date_recolte?: string;
  statut_lot?: string;
  bids?: any[];
  qr_code_unique?: string;
}

interface ToastMessage {
  id: string;
  title: string;
  message: string;
  isB2C: boolean;
}

interface LoggedUser {
  id_utilisateur: string;
  nom: string;
  prenom: string;
  nom_utilisateur: string;
  email: string;
  telephone: string;
  type_acteur: string;
  is_admin: boolean;
  localite: string;
  solde_portefeuille: number;
}

const landingSlides = [
  {
    image: '/landing/farmer-talking-his-cell-phone-7552731.webp',
    title: 'Négociation Directe pour les Producteurs',
    description: 'Vendez vos récoltes au juste prix en négociant directement avec les acheteurs et éliminez les intermédiaires inutiles.'
  },
  {
    image: '/landing/istockphoto-1092098674-612x612.jpg',
    title: 'Visibilité et Approvisionnement B2B',
    description: 'Accédez à une offre diversifiée et planifiez vos approvisionnements en un clic pour garantir la continuité de vos opérations.'
  },
  {
    image: '/landing/istockphoto-2159789073-612x612.jpg',
    title: 'Garantie de Qualité et Confiance',
    description: 'Renforcez la confiance avec vos clients grâce à une certification rigoureuse et des produits garantis de la ferme à la table.'
  },
  {
    image: '/landing/young-on-the-farm-picture-id150687957.webp',
    title: 'Réseau et Collaboration',
    description: 'Rejoignez une communauté dynamique d\'agriculteurs, transporteurs et commerçants pour développer ensemble l\'agriculture locale.'
  }
];

function App() {
  // Authentication states
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('agp_token'));
  const [user, setUser] = useState<LoggedUser | null>(() => {
    const saved = localStorage.getItem('agp_user');
    return saved ? JSON.parse(saved) : null;
  });

  // Auth card states
  const [isRegistering, setIsRegistering] = useState(false);
  const [emailOrUsername, setEmailOrUsername] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authSuccess, setAuthSuccess] = useState('');

  const [currentSlide, setCurrentSlide] = useState(0);

  useEffect(() => {
    if (user && token) return;
    const interval = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % landingSlides.length);
    }, 5000);
    return () => clearInterval(interval);
  }, [user, token]);

  // Registration inputs
  const [regNom, setRegNom] = useState('');
  const [regPrenom, setRegPrenom] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regActorType, setRegActorType] = useState('Agriculteur'); // Default matching check constraint
  const [regLocalite, setRegLocalite] = useState('Yaoundé');

  // Lots and interactive states
  const [lots, setLots] = useState<Lot[]>([]);
  const [latestArticles, setLatestArticles] = useState<any[]>([]);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Check if user is admin
  const isAdminUser = user && user.is_admin === true;

  // B2B/B2C Bid simulation states
  const [bidAmounts, setBidAmounts] = useState<{ [key: string]: string }>({});

  // Form states (Publishing lot)
  const [variete, setVariete] = useState('');
  const [quantite, setQuantite] = useState('');
  const [unite, setUnite] = useState('régime');
  const [prix, setPrix] = useState('');
  const [devise, setDevise] = useState('FCFA');
  const [description, setDescription] = useState('');
  const [venteAuDetail, setVenteAuDetail] = useState(false);
  const [photoUrl, setPhotoUrl] = useState('');

  // Automatically check authentication token status on load
  useEffect(() => {
    if (token) {
      fetch('/api/auth/me', {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      })
      .then(res => {
        if (!res.ok) throw new Error('Token expiré ou invalide');
        return res.json();
      })
      .then(data => {
        setUser(data);
        localStorage.setItem('agp_user', JSON.stringify(data));
      })
      .catch(() => {
        handleLogout();
      });
    }
  }, [token]);

  const fetchLots = () => {
    fetch('/api/lots')
      .then(res => res.json())
      .then(data => {
        const mappedLots = data.map((lot: any) => ({
          id_lot: lot.id_lot,
          id_utilisateur: lot.id_utilisateur,
          id_cooperative: lot.id_cooperative || null,
          cooperative: lot.cooperative || null,
          apports: Array.isArray(lot.apports) ? lot.apports : [],
          variete: lot.variete,
          quantite_disponible: typeof lot.quantite_disponible === 'string' ? parseFloat(lot.quantite_disponible) : lot.quantite_disponible,
          unite_mesure: lot.unite_mesure,
          prix_unitaire: typeof lot.prix_unitaire === 'string' ? parseFloat(lot.prix_unitaire) : lot.prix_unitaire,
          devise: lot.devise,
          type_lot: lot.type_lot,
          description: lot.description,
          vente_au_detail: lot.vente_au_detail,
          nombre_bids_ouverts: lot.nombre_bids_ouverts,
          localisation: lot.proprietaire ? `${lot.proprietaire.localite || 'Yaoundé'}, Cameroun` : 'Yaoundé, Cameroun',
          chemin_url: lot.photos && lot.photos.length > 0 ? lot.photos[0].chemin_url : 'data:image/svg+xml;utf8,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 400 200\' width=\'400\' height=\'200\' style=\'background:%23ffffff; font-family:-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;\'%3E%3Cg transform=\'translate(80, 70)\'%3E%3Ctext x=\'0\' y=\'50\' font-size=\'48\'%3E🌾%3C/text%3E%3Ctext x=\'65\' y=\'32\' font-weight=\'bold\' font-size=\'28\' fill=\'%2310b981\'%3EAgriPartners%3C/text%3E%3Ctext x=\'65\' y=\'52\' font-size=\'12\' fill=\'%236b7280\' letter-spacing=\'1\'%3EMEMBRE COOPÉRATIVE%3C/text%3E%3C/g%3E%3C/svg%3E',
          premium: lot.premium || false,
          proprietaire: lot.proprietaire,
          date_recolte: lot.date_recolte,
          statut_lot: lot.statut_lot,
          bids: lot.bids || [],
          qr_code_unique: lot.qr_code_unique
        }));
        setLots(mappedLots);
      })
      .catch(err => console.error('Error fetching lots:', err));
  };

  const fetchLatestArticles = () => {
    fetch('/api/articles')
      .then(res => res.json())
      .then(data => {
        setLatestArticles(Array.isArray(data) ? data.slice(0, 5) : []);
      })
      .catch(err => console.error('Error fetching articles:', err));
  };

  useEffect(() => {
    fetchLots();
    fetchLatestArticles();
  }, [token]);

  const addToast = (title: string, message: string, isB2C: boolean = false) => {
    const id = Date.now().toString();
    setToasts((prev) => [...prev, { id, title, message, isB2C }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 7000);
  };

  const handleLogout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('agp_token');
    localStorage.removeItem('agp_user');
    setAuthSuccess('');
    setAuthError('');
  };

  // Submit Login to PostgreSQL via backend API
  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!emailOrUsername || !motDePasse) {
      setAuthError('Veuillez remplir tous les champs.');
      return;
    }
    setLoading(true);
    setAuthError('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emailOrUsername, mot_de_passe: motDePasse })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erreur lors de la connexion.');
      }
      setToken(data.token);
      setUser(data.user);
      localStorage.setItem('agp_token', data.token);
      localStorage.setItem('agp_user', JSON.stringify(data.user));
      addToast('🔓 Connexion réussie !', `Bienvenue de retour, ${data.user.prenom} !`);
    } catch (err: any) {
      setAuthError(err.message || 'Une erreur est survenue.');
    } finally {
      setLoading(false);
    }
  };

  // Submit Registration to PostgreSQL via backend API
  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    if (!regNom || !regPrenom || !regUsername || !regEmail || !regPhone || !motDePasse || !regActorType) {
      setAuthError('Veuillez remplir tous les champs obligatoires.');
      return;
    }
    setLoading(true);
    setAuthError('');
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nom: regNom,
          prenom: regPrenom,
          nom_utilisateur: regUsername,
          email: regEmail,
          telephone: regPhone,
          mot_de_passe: motDePasse,
          type_acteur: regActorType,
          localite: regLocalite
        })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erreur lors de la création du compte.');
      }
      setAuthSuccess('✅ Inscription réussie ! Toutes les données sont valides. Veuillez vous connecter.');
      setIsRegistering(false);
      setEmailOrUsername(regEmail);
      setMotDePasse('');
    } catch (err: any) {
      setAuthError(err.message || 'Une erreur est survenue.');
    } finally {
      setLoading(false);
    }
  };


  // Publish a new crop lot
  const handlePublish = (e: FormEvent) => {
    e.preventDefault();
    if (!variete || !quantite || !prix) {
      alert('Veuillez remplir tous les champs obligatoires.');
      return;
    }

    const newLot: Lot = {
      id_lot: `lot-${Date.now()}`,
      variete,
      quantite_disponible: parseFloat(quantite),
      unite_mesure: unite,
      prix_unitaire: parseFloat(prix),
      devise,
      type_lot: 'Agricole',
      description: description || 'Aucune description fournie par le producteur.',
      vente_au_detail: venteAuDetail,
      nombre_bids_ouverts: 0,
      localisation: `${user?.localite || 'Yaoundé'}, Cameroun`,
      chemin_url: photoUrl || 'https://images.unsplash.com/photo-1595974482597-4b8da8879bc5?auto=format&fit=crop&q=80&w=200',
      premium: false
    };

    setLots((prev) => [newLot, ...prev]);

    // B2B notification toast
    addToast(
      '📢 Annonce B2B Publiée !',
      `Lot de ${quantite} ${unite} de ${variete} disponible. Notifié immédiatement aux Grossistes [GSS], Transformateurs [Processor] et Détaillants [DET] de la région.`
    );

    // B2C notification toast (if checked)
    if (venteAuDetail) {
      setTimeout(() => {
        addToast(
          '🛒 Option Vente au Détail B2C Activée !',
          `Le lot est désormais visible par les Consommateurs [CNS] locaux. Notifications de proximité envoyées (Règle ROG-11) !`,
          true
        );
      }, 1500);
    }

    // Reset form
    setVariete('');
    setQuantite('');
    setPrix('');
    setDescription('');
    setVenteAuDetail(false);
    setPhotoUrl('');
  };

  // Simulate inspector quality audit
  const simulateAudit = (id_lot: string) => {
    setLots((prev) =>
      prev.map((lot) => {
        if (lot.id_lot === id_lot && !lot.premium) {
          addToast(
            '🎖️ Certification Qualité (Anti-Falsification)',
            `Audit de conformité validé par l'Expert ${user?.prenom} ${user?.nom}. Signature cryptographique chaînée et scellée en base locale (ROG-03).`
          );
          return { ...lot, premium: true };
        }
        return lot;
      })
    );
  };

  // Place interactive B2B/B2C bid (enchère)
  const placeBid = (id_lot: string, varieteName: string) => {
    const amount = bidAmounts[id_lot];
    if (!amount || parseFloat(amount) <= 0) {
      alert("Veuillez saisir un montant d'enchère valide.");
      return;
    }
    
    addToast(
      '⚡ Offre d\'Achat Émise (Bid)',
      `Votre offre de ${amount} FCFA sur le lot "${varieteName}" a été enregistrée en file Redis. Notifié à l'agriculteur et scellé (ROG-07).`
    );

    // Increment bid count in list
    setLots(prev =>
      prev.map(lot => {
        if (lot.id_lot === id_lot) {
          return { ...lot, nombre_bids_ouverts: lot.nombre_bids_ouverts + 1 };
        }
        return lot;
      })
    );

    // Clear input
    setBidAmounts(prev => ({ ...prev, [id_lot]: '' }));
  };

  // Handle bid input changes
  const handleBidAmountChange = (id_lot: string, value: string) => {
    setBidAmounts(prev => ({ ...prev, [id_lot]: value }));
  };

  // ==========================================================================
  // RENDER: NATIVE ROUTING FOR PUBLIC BLOG
  // ==========================================================================
  const currentPath = window.location.pathname;
  if (currentPath === '/blog' || currentPath === '/blog/') {
    return <BlogIndex user={user} onLogout={handleLogout} />;
  }
  if (currentPath.startsWith('/blog/')) {
    return <ArticlePage user={user} onLogout={handleLogout} />;
  }
  if ((currentPath === '/admin' || currentPath === '/admin/') && user && isAdminUser) {
    return <AdminPage user={user} onLogout={handleLogout} onBack={() => { window.location.href = '/'; }} />;
  }
  if ((currentPath === '/cooperatives' || currentPath === '/cooperatives/') && user && token) {
    return (
      <CooperativeIndex
        user={user}
        onLogout={handleLogout}
        lots={lots}
        onRefresh={fetchLots}
        onBack={() => { window.location.href = '/'; }}
      />
    );
  }
  if ((currentPath === '/network' || currentPath === '/network/') && user && token) {
    return (
      <NetworkPage
        user={user}
        onLogout={handleLogout}
        onBack={() => { window.location.href = '/'; }}
        onProfileUpdated={(updatedFields) => {
          const merged = { ...user, ...updatedFields };
          setUser(merged);
          localStorage.setItem('agp_user', JSON.stringify(merged));
        }}
      />
    );
  }

  // ==========================================================================
  // RENDER: GUEST AUTHENTICATION PORTAL
  // ==========================================================================
  if (!user || !token) {
    return (
      <div className="auth-portal-container split-layout">
        <div className="auth-portal-left" style={{ position: 'relative' }}>
          {landingSlides.map((slide, idx) => (
             <div 
               key={idx} 
               className={`landing-slide ${idx === currentSlide ? 'active' : ''}`}
               style={{ backgroundImage: `url(${slide.image})` }}
             >
               <div className="landing-slide-overlay">
                 <div className="landing-slide-content">
                   <h2>{slide.title}</h2>
                   <p>{slide.description}</p>
                 </div>
               </div>
             </div>
          ))}
          
          {/* Latest News Ticker */}
          <div style={{
            position: 'absolute',
            bottom: 0, left: 0, right: 0,
            backgroundColor: 'rgba(0,0,0,0.75)',
            backdropFilter: 'blur(8px)',
            color: 'white',
            padding: '24px 30px',
            zIndex: 10,
            display: 'flex',
            alignItems: 'center',
            overflow: 'hidden'
          }}>
            <div style={{ fontWeight: 'bold', color: '#e9f1ec', marginRight: '2.5rem', whiteSpace: 'nowrap', fontSize: '1rem', letterSpacing: '1.5px' }}>
              LA RÉDACTION
            </div>
            <div style={{ flex: 1, overflow: 'hidden' }}>
               {/* @ts-ignore */}
               <marquee scrollamount="5" scrolldelay="0" style={{ display: 'flex' }}>
                  {latestArticles && latestArticles.length > 0 ? latestArticles.map(a => (
                    <div key={a.id_article} style={{ display: 'inline-block', marginRight: '5rem', verticalAlign: 'middle' }}>
                      <a href={`/blog/${a.id_article}`} style={{ color: 'white', textDecoration: 'none', display: 'block', fontSize: '1.1rem', fontWeight: '600', marginBottom: '6px' }}>
                        {a.titre}
                      </a>
                      <div style={{ fontSize: '0.85rem', color: '#bbb' }}>
                        <i className="bi bi-person me-1"></i> {a.auteur?.prenom} {a.auteur?.nom} ({a.auteur?.type_acteur}) &nbsp;&nbsp;|&nbsp;&nbsp; 
                        <i className="bi bi-calendar3 me-1"></i> {new Date(a.date_publication).toLocaleDateString('fr-FR')}
                      </div>
                    </div>
                  )) : <span>Le blog AgriPartners est en ligne ! Retrouvez bientôt les conseils de nos experts.</span>}
               {/* @ts-ignore */}
               </marquee>
            </div>
          </div>
        </div>
        
        <div className="auth-portal-right">
          <div className="auth-card">
            <div className="auth-header-wrapper">
            <div className="auth-logo-brand">
              <img src="/images/agripartners_welcome.png" alt="AgriPartners" className="auth-logo-img" />
            </div>
            <p className="auth-subtitle">Authentification Réseau Agricole</p>
          </div>

          {authError && <div className="auth-error-msg">⚠️ {authError}</div>}
          {authSuccess && <div className="auth-success-msg">✨ {authSuccess}</div>}

          {/* Toggle Tabs */}
          <div className="auth-tabs">
            <button
              className={`auth-tab ${!isRegistering ? 'active' : ''}`}
              onClick={() => { setIsRegistering(false); setAuthError(''); }}
            >
              Connexion
            </button>
            <button
              className={`auth-tab ${isRegistering ? 'active' : ''}`}
              onClick={() => { setIsRegistering(true); setAuthError(''); }}
            >
              Créer Compte
            </button>
          </div>

          {/* Login/Registration Forms */}
          {!isRegistering ? (
            <form onSubmit={handleLogin}>
              <div className="form-group">
                <label>Email ou Nom d'utilisateur</label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="ex: cedric@agripartners.com ou cedric_prd"
                  value={emailOrUsername}
                  onChange={(e) => setEmailOrUsername(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label>Mot de passe</label>
                <input
                  type="password"
                  className="input-field"
                  placeholder="Saisissez votre mot de passe"
                  value={motDePasse}
                  onChange={(e) => setMotDePasse(e.target.value)}
                  required
                />
              </div>

              <button type="submit" className="btn-submit" disabled={loading}>
                {loading ? 'Connexion en cours...' : '🚀 Se Connecter'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div className="form-group">
                  <label>Nom *</label>
                  <input
                    type="text"
                    className="input-field"
                    placeholder="ex: Élie"
                    value={regNom}
                    onChange={(e) => setRegNom(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Prénom *</label>
                  <input
                    type="text"
                    className="input-field"
                    placeholder="ex: Cédric"
                    value={regPrenom}
                    onChange={(e) => setRegPrenom(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Nom d'utilisateur unique *</label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="ex: cedric_prd"
                  value={regUsername}
                  onChange={(e) => setRegUsername(e.target.value)}
                  required
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '0.75rem' }}>
                <div className="form-group">
                  <label>Adresse Email *</label>
                  <input
                    type="email"
                    className="input-field"
                    placeholder="ex: cedric@agripartners.com"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Téléphone *</label>
                  <input
                    type="text"
                    className="input-field"
                    placeholder="ex: +237..."
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Mot de passe *</label>
                <input
                  type="password"
                  className="input-field"
                  placeholder="Min. 4 cars"
                  value={motDePasse}
                  onChange={(e) => setMotDePasse(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label>Profil / Type d'Acteur *</label>
                <select
                  className="input-field"
                  value={regActorType}
                  onChange={(e) => setRegActorType(e.target.value)}
                  required
                >
                  <option value="Agriculteur">Agriculteur / Producteur [PRD]</option>
                  <option value="Grossiste">Grossiste / Acheteur B2B [GSS]</option>
                  <option value="Détaillant">Détaillant / Distributeur [DET]</option>
                  <option value="Magasinier">Magasinier / Entrepositeur [MAG]</option>
                  <option value="Transformateur">Transformateur Agro-Indus [Processor]</option>
                  <option value="Consommateur">Consommateur Final [CNS]</option>
                  <option value="Transporteur">Transporteur Logistique [TRN]</option>
                  <option value="Expert">Expert Agronome / Qualité [EXP]</option>
                  <option value="Boutique">Boutique Intrants Agricoles [SHOP]</option>
                  <option value="Prestataire">Loueur de Matériel / Presta [MECH]</option>
                  <option value="Propriétaire">Vendeur / Loueur de Terres [LAND]</option>
                  <option value="Enthousiaste">Enthousiaste / Débutant [NEW]</option>
                </select>
                <small style={{ display: 'block', marginTop: '4px', color: '#4B5563', fontSize: '0.78rem' }}>
                  Pour créer ou rejoindre une coopérative, inscrivez-vous avec votre profil individuel puis accédez à l'espace Coopératives.
                </small>
              </div>

              <div className="form-group">
                <label>Localité principale</label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="ex: Foumbot, Mbalmayo"
                  value={regLocalite}
                  onChange={(e) => setRegLocalite(e.target.value)}
                />
              </div>

              <button type="submit" className="btn-submit" disabled={loading}>
                {loading ? 'Enregistrement...' : '🌾 S\'inscrire au Réseau'}
              </button>
            </form>
          )}


        </div>
        </div>
      </div>
    );
  }

  // Calculate user initials
  const initials = `${user.prenom?.[0] || ''}${user.nom?.[0] || ''}`.toUpperCase() || 'AP';

  // Customize console title based on actor type
  let consoleTitle = "Console d'Administration Agricole";
  let consoleBadge = "AGRICULTEUR / PRD";
  
  if (user.type_acteur === 'Grossiste') {
    consoleTitle = "Console de Négoce B2B";
    consoleBadge = "GROSSISTE / GSS";
  } else if (user.type_acteur === 'Détaillant') {
    consoleTitle = "Boutique de Distribution Détaillée";
    consoleBadge = "DÉTAILLANT / DET";
  } else if (user.type_acteur === 'Transporteur') {
    consoleTitle = "Superviseur Flotte & Logistique";
    consoleBadge = "TRANSPORTEUR / TRN";
  } else if (user.type_acteur === 'Magasinier') {
    consoleTitle = "Plateforme de Stockage & Entrepôts";
    consoleBadge = "MAGASINIER / MAG";
  } else if (user.type_acteur === 'Transformateur') {
    consoleTitle = "Console de Transformation Agro-Industrielle";
    consoleBadge = "TRANSFORMATEUR / Processor";
  } else if (user.type_acteur === 'Expert') {
    consoleTitle = "Centre d'Audit & Certification Qualité";
    consoleBadge = "EXPERT INSPECTEUR / INS";
  }

  // ==========================================================================
  // RENDER: LOGGED DASHBOARD PORTAL
  // ==========================================================================
  if (user.type_acteur === 'Agriculteur') {
    return <ProducteurIndex user={user} onLogout={handleLogout} lots={lots} onLotPublished={fetchLots} />;
  }
  if (user.type_acteur === 'Grossiste') {
    return <GrossisteIndex user={user} onLogout={handleLogout} lots={lots} onRefresh={fetchLots} />;
  }
  if (user.type_acteur === 'Détaillant') {
    return <DetaillantIndex user={user} onLogout={handleLogout} lots={lots} onRefresh={fetchLots} />;
  }
  if (user.type_acteur === 'Magasinier') {
    return <MagasinierIndex user={user} onLogout={handleLogout} lots={lots} onRefresh={fetchLots} />;
  }
  if (user.type_acteur === 'Transformateur') {
    return <TransformateurIndex user={user} onLogout={handleLogout} lots={lots} onRefresh={fetchLots} />;
  }
  if (user.type_acteur === 'Transporteur') {
    return <TransporteurIndex user={user} onLogout={handleLogout} lots={lots} onRefresh={fetchLots} />;
  }
  if (user.type_acteur === 'Consommateur') {
    return <ConsommateurIndex user={user} onLogout={handleLogout} lots={lots} onRefresh={fetchLots} />;
  }
  if (user.type_acteur === 'Expert') {
    return <ExpertIndex user={user} onLogout={handleLogout} lots={lots} onRefresh={fetchLots} />;
  }
  if (user.type_acteur === 'Coopérative') {
    return <CooperativeIndex user={user} onLogout={handleLogout} lots={lots} onRefresh={fetchLots} />;
  }

  return (
    <div className="app-container">
      {/* SIDEBAR */}
      <aside className="sidebar">
        <div>
          <div className="brand">
            <span className="brand-icon">🌾</span>
            <span className="brand-text">AgriPartners</span>
          </div>

          <ul className="menu-list">
            <li>
              <a href="#" className="menu-item active">
                <span>📊</span> Dashboard
              </a>
            </li>
            <li>
              <a href="#" className="menu-item">
                <span>📦</span> Mes Lots Réseau
              </a>
            </li>
            <li>
              <a href="#" className="menu-item">
                <span>🚛</span> Logistique
              </a>
            </li>
            <li>
              <a href="#" className="menu-item">
                <span>📜</span> Contrats Scellés
              </a>
            </li>
            <li>
              <a href="/network" className="menu-item">
                <span>🤝</span> Réseau B2B
              </a>
            </li>
            <li>
              <a href="#" className="menu-item">
                <span>💬</span> Tchat Coopérative
              </a>
            </li>
          </ul>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div className="user-profile-badge">
            <div className="avatar">{initials}</div>
            <div className="user-info">
              <h4>{user.prenom} {user.nom}</h4>
              <span>{consoleBadge}</span>
            </div>
          </div>
          <button className="logout-btn" onClick={handleLogout}>
            🚪 Déconnexion
          </button>
        </div>
      </aside>

      {/* MAIN CONTAINER */}
      <main className="main-content">
        <header className="header">
          <div className="header-title">
            <h1>{consoleTitle}</h1>
            <p>Connecté sur la VM • Hôte PostgreSQL • Localisation : {user.localite}</p>
          </div>

          <div className="wallet-card">
            <span className="wallet-icon">💰</span>
            <div className="wallet-balance">
              <p style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Portefeuille FinTech (ROG-04)</p>
              <h3>{user.solde_portefeuille || '150 000'} FCFA</h3>
            </div>
          </div>
        </header>

        {user.type_acteur === 'Agriculteur' ? (
        <div className="dashboard-grid">
          {/* LEFT: PRODUCTS LIST FEED */}
          <section className="marketplace-section">
            <h2><span>🛒</span> Annonces Agricoles Actives (Lots)</h2>

            <div className="lots-grid">
              {lots.map((lot) => {
                // If Détaillant or CNS role, and lot is NOT vente_au_detail, hide it or flag it!
                if (user.type_acteur === 'Détaillant' && !lot.vente_au_detail) {
                  return null; // Show only retail lots to retailers
                }

                return (
                  <div className="lot-card" key={lot.id_lot}>
                    <div className="lot-image-wrapper">
                      <img src={lot.chemin_url} alt={lot.variete} className="lot-image" />
                      {lot.premium && <span className="badge-tag">Premium Label</span>}
                      {lot.vente_au_detail && <span className="b2c-badge">Vente au détail</span>}
                    </div>

                    <div className="lot-details">
                      <div className="lot-header">
                        <div className="lot-title">
                          <h3>{lot.variete}</h3>
                          <span className="variety">{lot.type_lot}</span>
                        </div>
                        <div className="lot-price">
                          <span className="price-value">{lot.prix_unitaire.toLocaleString()} {lot.devise}</span>
                          <span className="price-unit"> / {lot.unite_mesure}</span>
                        </div>
                      </div>

                      <p className="lot-description">{lot.description}</p>

                      <div className="lot-meta">
                        <div className="meta-group">
                          <div className="meta-item">
                            <span>📦</span>
                            <span><strong>{lot.quantite_disponible}</strong> {lot.unite_mesure}s dispo.</span>
                          </div>
                          <div className="meta-item">
                            <span>📍</span>
                            <span>{lot.localisation}</span>
                          </div>
                        </div>

                        {/* Custom role interactive buttons */}
                        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                          {/* 1. Expert role can Audit and certify lots */}
                          {user.type_acteur === 'Expert' && !lot.premium && (
                            <button 
                              className="btn-submit" 
                              style={{ 
                                padding: '5px 12px', 
                                fontSize: '0.75rem', 
                                borderRadius: '5px',
                                background: '#a16207',
                                boxShadow: 'none'
                              }}
                              onClick={() => simulateAudit(lot.id_lot)}
                            >
                              🔬 Certifier le Lot (Audit)
                            </button>
                          )}

                          {/* 2. B2B Buyers (Grossiste, Magasinier/Processor, Détaillant) can submit Bid prices */}
                          {(user.type_acteur === 'Grossiste' || user.type_acteur === 'Magasinier' || user.type_acteur === 'Détaillant') && (
                            <div style={{ display: 'flex', gap: '0.25rem', alignItems: 'center' }}>
                              <input
                                type="number"
                                className="input-field"
                                style={{ width: '80px', padding: '5px 8px', fontSize: '0.75rem', borderRadius: '8px' }}
                                placeholder="Offre FCFA"
                                value={bidAmounts[lot.id_lot] || ''}
                                onChange={(e) => handleBidAmountChange(lot.id_lot, e.target.value)}
                              />
                              <button
                                className="btn-submit"
                                style={{ padding: '5px 10px', fontSize: '0.75rem', borderRadius: '8px', width: 'auto' }}
                                onClick={() => placeBid(lot.id_lot, lot.variete)}
                              >
                                ⚡ Bid
                              </button>
                            </div>
                          )}

                          <span className="bid-count">⚡ {lot.nombre_bids_ouverts} bids actifs</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* RIGHT: DYNAMIC COMPONENT PANEL BASED ON ACTOR ROLE */}
          <section className="form-section">
            {user.type_acteur === 'Agriculteur' ? (
              <>
                <h2><span>📝</span> Publier un Lot de Récolte</h2>
                <form className="form-panel" onSubmit={handlePublish}>
                  <div className="form-group">
                    <label>Nom de la Culture / Variété *</label>
                    <input 
                      type="text" 
                      className="input-field" 
                      placeholder="ex: Régimes de Plantains"
                      value={variete}
                      onChange={(e) => setVariete(e.target.value)}
                      required
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                    <div className="form-group">
                      <label>Quantité Disponible *</label>
                      <input 
                        type="number" 
                        className="input-field" 
                        placeholder="ex: 200"
                        value={quantite}
                        onChange={(e) => setQuantite(e.target.value)}
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label>Unité de Conditionnement</label>
                      <input 
                        type="text" 
                        className="input-field" 
                        placeholder="ex: régime, kg, sac"
                        value={unite}
                        onChange={(e) => setUnite(e.target.value)}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '1rem' }}>
                    <div className="form-group">
                      <label>Prix Unitaire de Base *</label>
                      <input 
                        type="number" 
                        className="input-field" 
                        placeholder="ex: 3500"
                        value={prix}
                        onChange={(e) => setPrix(e.target.value)}
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label>Devise Monétaire</label>
                      <select 
                        className="input-field"
                        value={devise}
                        onChange={(e) => setDevise(e.target.value)}
                      >
                        <option value="FCFA">FCFA</option>
                        <option value="EUR">EUR</option>
                        <option value="USD">USD</option>
                      </select>
                    </div>
                  </div>

                  <div className="form-group">
                    <label>Description du Lot & Qualité</label>
                    <textarea 
                      className="textarea-field" 
                      placeholder="Décrivez l'état de votre récolte, la maturité des fruits, la date exacte de coupe..."
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                    />
                  </div>

                  <div className="form-group">
                    <label>URL de la Photo (Optionnel)</label>
                    <input 
                      type="text" 
                      className="input-field" 
                      placeholder="https://images.unsplash.com/... (ou laisser vide)"
                      value={photoUrl}
                      onChange={(e) => setPhotoUrl(e.target.value)}
                    />
                  </div>

                  {/* B2C RETAIL DIRECT SALE CHECKBOX */}
                  <div className="checkbox-group">
                    <input 
                      type="checkbox" 
                      id="vente-detail" 
                      className="checkbox-input"
                      checked={venteAuDetail}
                      onChange={(e) => setVenteAuDetail(e.target.checked)}
                    />
                    <label htmlFor="vente-detail" className="checkbox-label">
                      Autoriser la Vente Directe au Détail B2C
                      <span>Cocher cette case pour notifier et ouvrir ce lot directement aux Consommateurs finaux [CNS] (Règle ROG-11).</span>
                    </label>
                  </div>

                  <button type="submit" className="btn-submit">
                    🚀 Enregistrer & Diffuser le Lot
                  </button>
                </form>
              </>
            ) : (
              <>
                <h2><span>📈</span> Statut & Performance B2B</h2>
                <div className="form-panel" style={{ color: '#e2e8f0', fontSize: '0.85rem', lineHeight: '1.6' }}>
                  <h3 style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-primary)', marginBottom: '1rem', fontWeight: '700' }}>
                    👋 Bonjour, {user.prenom} !
                  </h3>
                  <p style={{ marginBottom: '1rem' }}>
                    En tant que **{user.type_acteur}**, vous avez un rôle central dans l'approvisionnement agro-industriel de la plateforme.
                  </p>
                  
                  <div style={{ background: 'rgba(0,0,0,0.3)', border: '1px solid var(--color-border)', borderRadius: '12px', padding: '1rem', marginBottom: '1.25rem' }}>
                    <h4 style={{ color: 'var(--color-accent)', marginBottom: '0.5rem', fontSize: '0.8rem', textTransform: 'uppercase', fontWeight: '800' }}>
                      📋 Rappel Spécifications MERISE
                    </h4>
                    <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      <li>📌 <strong>Grossiste [GSS]</strong> : Accès complet au catalogue agricole grossiste (B2B).</li>
                      <li>📌 <strong>Détaillant [DET]</strong> : Visualise uniquement les lots marqués "Vente au Détail B2C".</li>
                      <li>📌 <strong>Processor [Magasinier]</strong> : Reçoit les alertes de matières premières fraîches.</li>
                      <li>📌 <strong>Inspecteur [Expert]</strong> : Audite les lots et signe la chaîne de blocs cryptographique.</li>
                    </ul>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', textAlign: 'center' }}>
                    <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '10px', padding: '0.75rem' }}>
                      <span style={{ fontSize: '1.2rem' }}>📦</span>
                      <h4 style={{ fontSize: '0.9rem', color: '#fff', margin: '4px 0 2px' }}>12 Lots</h4>
                      <p style={{ fontSize: '0.65rem', color: 'var(--color-text-muted)' }}>Analysés cette semaine</p>
                    </div>
                    <div style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '10px', padding: '0.75rem' }}>
                      <span style={{ fontSize: '1.2rem' }}>🤝</span>
                      <h4 style={{ fontSize: '0.9rem', color: '#fff', margin: '4px 0 2px' }}>4 Offres</h4>
                      <p style={{ fontSize: '0.65rem', color: 'var(--color-text-muted)' }}>Bids en cours sur Redis</p>
                    </div>
                  </div>
                </div>
              </>
            )}
          </section>
        </div>
        ) : (
          <div className="subsystem-container">
            <h2>{consoleTitle}</h2>
            <p>Bienvenue dans votre sous-système de gestion <b>{user.type_acteur}</b>. Cette interface est optimisée selon votre activité et sera disposée différemment.</p>
            <button className="btn-submit" style={{ marginTop: '1.5rem', width: 'auto', padding: '0.75rem 2rem' }}>
              Accéder au module {user.type_acteur}
            </button>
          </div>
        )}

        {/* TOAST SYSTEM */}
        <div className="notifications-panel">
          {toasts.map((toast) => (
            <div className={`toast ${toast.isB2C ? 'b2c' : ''}`} key={toast.id}>
              <span className="toast-icon">{toast.isB2C ? '🛒' : '🔔'}</span>
              <div className="toast-content">
                <h5>{toast.title}</h5>
                <p>{toast.message}</p>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

export default App;
