import React, { useState, useEffect } from 'react';
import UserProfileModal from '../shared/UserProfileModal';
import GlobalSearchBar from '../shared/GlobalSearchBar';
import LotDetailsModal from '../shared/LotDetailsModal';
import NetworkNavAlerts from '../shared/NetworkNavAlerts';

interface CooperativeIndexProps {
  user: any;
  onLogout: () => void;
  lots: any[];
  onRefresh: () => void;
}

const CooperativeIndex: React.FC<CooperativeIndexProps> = ({ user, onLogout, lots, onRefresh }) => {
  const [searchResultLot, setSearchResultLot] = useState<any | null>(null);
  const [activeTab, setActiveTab] = useState('production');
  const [notification, setNotification] = useState<{ msg: string; ok: boolean } | null>(null);

  // Formulaire Lot
  const [variete, setVariete] = useState('');
  const [quantite, setQuantite] = useState('');
  const [unite, setUnite] = useState('Tonne');
  const [prix, setPrix] = useState('');
  const [devise, setDevise] = useState('FCFA');
  const [description, setDescription] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [venteAuDetail, setVenteAuDetail] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);

  // --- NEGOTIATION (Bids) STATES ---
  const [selectedBid, setSelectedBid] = useState<any>(null);
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [newChatMessage, setNewChatMessage] = useState('');

  // --- COMMANDES STATES ---
  const [commandesVendeur, setCommandesVendeur] = useState<any[]>([]);

  // --- TRANSPORT STATES ---
  const [transportCmd, setTransportCmd] = useState<any | null>(null);
  const [transportLieu, setTransportLieu] = useState({ chargement: '', livraison: '' });
  const [transportDate, setTransportDate] = useState('');
  const [candidaturesTrajet, setCandidaturesTrajet] = useState<any[]>([]);
  const [candidaturesTrajetId, setCandidaturesTrajetId] = useState('');

  // ============================================================================
  // METHODS
  // ============================================================================

  const fetchCommandes = () => {
    const token = localStorage.getItem('agp_token');
    if (!token) return;
    fetch('/api/commandes/me', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(res => res.ok ? res.json() : { en_tant_que_vendeur: [] })
      .then(data => setCommandesVendeur(data.en_tant_que_vendeur || []))
      .catch(() => setCommandesVendeur([]));
  };

  useEffect(() => {
    fetchCommandes();
    const interval = setInterval(fetchCommandes, 15000);
    return () => clearInterval(interval);
  }, []);

  const openBidChat = (bid: any) => {
    setSelectedBid(bid);
    setChatMessages(bid.messages || []);
    setNewChatMessage('');
    const token = localStorage.getItem('agp_token');
    if (token) {
      fetch(`/api/bids/${bid.id_bid}/messages`, {
        headers: { Authorization: `Bearer ${token}` }
      })
        .then(res => res.ok ? res.json() : [])
        .then(data => setChatMessages(data))
        .catch(() => {});
    }
    const bs = (window as any).bootstrap;
    const el = document.getElementById('bidChatModal');
    if (el) new bs.Modal(el).show();
  };

  const sendChatMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChatMessage.trim() || !selectedBid) return;
    const token = localStorage.getItem('agp_token');
    fetch(`/api/bids/${selectedBid.id_bid}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ contenu_texte: newChatMessage })
    })
      .then(res => res.ok ? res.json() : null)
      .then(msg => {
        if (msg) {
          setChatMessages(prev => [...prev, msg]);
          setNewChatMessage('');
        }
      })
      .catch(() => {});
  };

  const updateBidStatus = (status: string) => {
    if (!selectedBid) return;
    if (!confirm(`Confirmez-vous vouloir ${status === 'Accepté' ? 'ACCEPTER' : 'REFUSER'} cette offre ?`)) return;
    const token = localStorage.getItem('agp_token');
    fetch(`/api/bids/${selectedBid.id_bid}/status`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ statut_bid: status })
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur');
        return data;
      })
      .then(() => {
        showNotif(`✅ Offre ${status.toLowerCase()} !`);
        onRefresh();
        fetchCommandes();
        const bs = (window as any).bootstrap;
        const el = document.getElementById('bidChatModal');
        if (el) { const inst = bs.Modal.getInstance(el); if (inst) inst.hide(); }
      })
      .catch((err) => showNotif(`❌ ${err.message}`, false));
  };

  const confirmVendeur = (commandeId: string) => {
    if (!confirm('Confirmez-vous avoir reçu le paiement et validé la livraison ?')) return;
    const token = localStorage.getItem('agp_token');
    fetch(`/api/commandes/${commandeId}/confirm-vendeur`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      }
    })
      .then(async res => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur');
        return data;
      })
      .then(data => {
        showNotif(`✅ ${data.message || 'Confirmation réussie'}`);
        fetchCommandes();
        onRefresh();
      })
      .catch(err => showNotif(`❌ ${err.message}`, false));
  };

  const openTransportModal = (cmd: any) => {
    const comp = cmd.compositions?.[0];
    const vendeur = comp?.lot?.proprietaire;
    setTransportCmd(cmd);
    setTransportLieu({
      chargement: vendeur?.localite || user.localite || '',
      livraison: cmd.acheteur?.localite || ''
    });
    setTransportDate('');
    const bs = (window as any).bootstrap;
    const el = document.getElementById('transportOfferModal');
    if (el) new bs.Modal(el).show();
  };

  const submitTransportOffer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!transportCmd) return;
    const token = localStorage.getItem('agp_token');
    fetch('/api/trajets', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({
        id_commande: transportCmd.id_commande,
        lieu_chargement: transportLieu.chargement,
        lieu_livraison: transportLieu.livraison,
        date_depart_prevue: transportDate,
        devise: transportCmd.devise || 'FCFA'
      })
    })
      .then(async res => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur');
        return data;
      })
      .then(() => {
        showNotif('🚚 Offre de transport diffusée auprès des transporteurs !');
        fetchCommandes();
        const bs = (window as any).bootstrap;
        const el = document.getElementById('transportOfferModal');
        if (el) { const inst = bs.Modal.getInstance(el); if (inst) inst.hide(); }
      })
      .catch(err => showNotif(`❌ ${err.message}`, false));
  };

  const openCandidatures = (trajetId: string) => {
    setCandidaturesTrajetId(trajetId);
    const token = localStorage.getItem('agp_token');
    fetch(`/api/trajets/${encodeURIComponent(trajetId)}/candidatures`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(res => res.ok ? res.json() : [])
      .then(data => {
        setCandidaturesTrajet(data);
        const bs = (window as any).bootstrap;
        const el = document.getElementById('candidaturesModal');
        if (el) new bs.Modal(el).show();
      })
      .catch(() => setCandidaturesTrajet([]));
  };

  const assignTransporter = (trajetId: string, vehiculeId: string) => {
    const token = localStorage.getItem('agp_token');
    fetch(`/api/trajets/${encodeURIComponent(trajetId)}/assign`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ id_vehicule: vehiculeId })
    })
      .then(async res => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur');
        return data;
      })
      .then(() => {
        showNotif('✅ Transporteur assigné avec succès !');
        const bs = (window as any).bootstrap;
        const el = document.getElementById('candidaturesModal');
        if (el) { const inst = bs.Modal.getInstance(el); if (inst) inst.hide(); }
        fetchCommandes();
      })
      .catch(err => showNotif(`❌ ${err.message}`, false));
  };

  // Mocks Data pour UI
  const mockMembres = [
    { id: 1, nom: 'Kamga', prenom: 'Paul', localite: 'Foumbot', hectares: 12, statut: 'Actif', cotisation: 'À jour' },
    { id: 2, nom: 'Ngo', prenom: 'Jeanne', localite: 'Obala', hectares: 5, statut: 'Actif', cotisation: 'En retard' },
    { id: 3, nom: 'Etoundi', prenom: 'Marc', localite: 'Mbalmayo', hectares: 20, statut: 'Actif', cotisation: 'À jour' },
    { id: 4, nom: 'Abena', prenom: 'Lucie', localite: 'Bafoussam', hectares: 8, statut: 'En pause', cotisation: 'À jour' }
  ];

  const mockAppelsOffres = [
    { id: 1, industriel: 'Chococam (Transformateur)', produit: 'Fèves de Cacao (Grade A)', volume: '500 Tonnes', dateLimite: '2026-06-15', statut: 'Ouvert', prixCible: '1800 FCFA/kg' },
    { id: 2, industriel: 'Nestlé', produit: 'Café Robusta', volume: '1000 Tonnes', dateLimite: '2026-07-01', statut: 'Ouvert', prixCible: '1200 FCFA/kg' }
  ];

  const mockContrats = [
    { id: 1, client: 'Agro-Industries SA', produit: 'Maïs Blanc', volumeAnnuel: '2000 Tonnes', echeance: '2028', statut: 'Actif', paiements: 'Sécurisés (Escrow)' }
  ];

  const showNotif = (msg: string, ok = true) => {
    setNotification({ msg, ok });
    setTimeout(() => setNotification(null), 5000);
  };

  const getToken = () => localStorage.getItem('agp_token');

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!variete || !quantite || !prix) {
      showNotif('Veuillez remplir les champs obligatoires.', false);
      return;
    }
    
    setIsSubmitting(true);
    const token = getToken();

    try {
      const res = await fetch('/api/lots', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          variete,
          quantite_disponible: parseFloat(quantite),
          unite_mesure: unite,
          prix_unitaire: parseFloat(prix),
          devise,
          type_lot: 'Agricole',
          description: description || `Lot groupé de la coopérative ${user.nom}`,
          vente_au_detail: venteAuDetail,
          chemin_url: photoUrl
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur lors de la publication');

      showNotif(`✅ Lot de ${quantite} ${unite} de ${variete} publié avec succès ! Les acheteurs sont notifiés.`);
      setVariete('');
      setQuantite('');
      setPrix('');
      setDescription('');
      setPhotoUrl('');
      setVenteAuDetail(false);
      onRefresh();

    } catch (err: any) {
      showNotif(`❌ ${err.message}`, false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const simulateDispatch = () => {
    showNotif('💳 Dispatch Mobile Money initié ! Les fonds seront répartis au prorata des apports des membres.');
  };

  // Filtrer les lots de la coopérative
  const myLots = lots.filter((l: any) => l.id_utilisateur === user.id_utilisateur);
  const availableLots = lots.filter((l: any) => l.statut_lot !== 'Archivé');

  return (
    <div className="min-vh-100 bg-light" style={{ fontFamily: "'Inter', sans-serif" }}>
      {/* NAVBAR */}
      <nav className="navbar navbar-expand-lg navbar-dark fixed-top shadow-sm" style={{ backgroundColor: '#1b4332' }}>
        <div className="container-fluid px-4">
          <a className="navbar-brand fw-bold d-flex align-items-center" href="#">
            <i className="bi bi-diagram-3 text-warning fs-3 me-2"></i>
            AgriPartners - Coopérative Console
          </a>
          
          <div className="mx-auto" style={{ flex: 1, maxWidth: '400px' }}>
            <GlobalSearchBar 
              lots={availableLots} 
              onResultClick={(lot) => setSearchResultLot(lot)} 
            />
          </div>

          <div className="d-flex align-items-center ms-auto">
            <a
              href="/network"
              className="btn btn-warning text-dark btn-sm fw-bold rounded-pill px-3 me-3 d-flex align-items-center"
            >
              <i className="bi bi-people-fill me-1"></i>
              Réseau B2B
            </a>

            <NetworkNavAlerts />

            <div 
              className="text-white me-4 d-flex align-items-center"
              style={{ cursor: 'pointer' }}
              data-bs-toggle="modal" 
              data-bs-target="#userProfileModal"
            >
              <i className="bi bi-person-circle fs-4 me-2 text-warning"></i>
              <span className="fw-medium text-decoration-underline-hover">{user.prenom} {user.nom}</span>
              <span className="badge bg-warning text-dark ms-2 fw-bold">COOP</span>
            </div>

            <button onClick={onLogout} className="btn btn-outline-light btn-sm fw-bold rounded-pill px-3">
              <i className="bi bi-box-arrow-right me-1"></i> Quitter
            </button>
          </div>
        </div>
      </nav>

      {/* ESPACE PRINCIPAL */}
      <div className="container-fluid px-4" style={{ paddingTop: '90px', paddingBottom: '50px' }}>
        
        {notification && (
          <div
            className={`alert ${notification.ok ? 'alert-success' : 'alert-danger'} alert-dismissible fade show fw-bold shadow-sm rounded-4 border-0 mb-4`}
            role="alert"
          >
            {notification.msg}
            <button type="button" className="btn-close" onClick={() => setNotification(null)}></button>
          </div>
        )}

        <div className="row mb-4">
          <div className="col-12">
            <h2 className="fw-bold mb-1" style={{ color: '#4c1d95' }}>Console d'Administration Coopérative</h2>
            <p className="text-muted">Gérez vos membres, vos volumes de production et vos contrats industriels depuis un espace centralisé.</p>
          </div>
        </div>

        {/* STATS CARDS */}
        <div className="row g-4 mb-4">
          <div className="col-md-3">
            <div className="card border-0 shadow-sm rounded-4 h-100" style={{ background: 'linear-gradient(135deg, #f3e8ff 0%, #e9d5ff 100%)' }}>
              <div className="card-body p-4 d-flex align-items-center">
                <div className="bg-white text-purple rounded-circle p-3 me-3 shadow-sm d-flex justify-content-center align-items-center" style={{ width: '60px', height: '60px' }}>
                  <i className="bi bi-people-fill fs-3" style={{ color: '#7e22ce' }}></i>
                </div>
                <div>
                  <h3 className="fw-bold mb-0 text-dark">{mockMembres.length}</h3>
                  <div className="text-muted small fw-bold text-uppercase">Membres Actifs</div>
                </div>
              </div>
            </div>
          </div>
          <div className="col-md-3">
            <div className="card border-0 shadow-sm rounded-4 h-100" style={{ background: 'linear-gradient(135deg, #dcfce7 0%, #bbf7d0 100%)' }}>
              <div className="card-body p-4 d-flex align-items-center">
                <div className="bg-white text-success rounded-circle p-3 me-3 shadow-sm d-flex justify-content-center align-items-center" style={{ width: '60px', height: '60px' }}>
                  <i className="bi bi-box-seam fs-3 text-success"></i>
                </div>
                <div>
                  <h3 className="fw-bold mb-0 text-dark">{myLots.length}</h3>
                  <div className="text-muted small fw-bold text-uppercase">Lots Publiés</div>
                </div>
              </div>
            </div>
          </div>
          <div className="col-md-3">
            <div className="card border-0 shadow-sm rounded-4 h-100" style={{ background: 'linear-gradient(135deg, #ffedd5 0%, #fed7aa 100%)' }}>
              <div className="card-body p-4 d-flex align-items-center">
                <div className="bg-white rounded-circle p-3 me-3 shadow-sm d-flex justify-content-center align-items-center" style={{ width: '60px', height: '60px' }}>
                  <i className="bi bi-file-earmark-text-fill fs-3 text-warning"></i>
                </div>
                <div>
                  <h3 className="fw-bold mb-0 text-dark">{mockContrats.length}</h3>
                  <div className="text-muted small fw-bold text-uppercase">Contrats Pluriannuels</div>
                </div>
              </div>
            </div>
          </div>
          <div className="col-md-3">
            <div className="card border-0 shadow-sm rounded-4 h-100" style={{ background: 'linear-gradient(135deg, #dbeafe 0%, #bfdbfe 100%)' }}>
              <div className="card-body p-4 d-flex align-items-center">
                <div className="bg-white rounded-circle p-3 me-3 shadow-sm d-flex justify-content-center align-items-center" style={{ width: '60px', height: '60px' }}>
                  <i className="bi bi-phone-vibrate-fill fs-3 text-primary"></i>
                </div>
                <div>
                  <h3 className="fw-bold mb-0 text-dark">45.2M</h3>
                  <div className="text-muted small fw-bold text-uppercase">FCFA Distribués (MoMo)</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* TABS */}
        <div className="card border-0 shadow-sm rounded-4 mb-4">
          <div className="card-header bg-white border-bottom-0 pt-3 pb-0 px-4 rounded-top-4">
            <ul className="nav nav-tabs border-bottom-0">
              <li className="nav-item">
                <button 
                  className={`nav-link fw-bold px-4 py-3 border-0 ${activeTab === 'production' ? 'active text-purple border-bottom border-3 border-purple' : 'text-secondary'}`}
                  style={{ borderColor: activeTab === 'production' ? '#7e22ce' : 'transparent', color: activeTab === 'production' ? '#7e22ce' : '' }}
                  onClick={() => setActiveTab('production')}
                >
                  <i className="bi bi-tree me-2"></i>Production & Membres
                </button>
              </li>
              <li className="nav-item">
                <button 
                  className={`nav-link fw-bold px-4 py-3 border-0 ${activeTab === 'b2b' ? 'active text-purple border-bottom border-3 border-purple' : 'text-secondary'}`}
                  style={{ borderColor: activeTab === 'b2b' ? '#7e22ce' : 'transparent', color: activeTab === 'b2b' ? '#7e22ce' : '' }}
                  onClick={() => setActiveTab('b2b')}
                >
                  <i className="bi bi-building me-2"></i>Contrats & Appels d'offres B2B
                </button>
              </li>
              <li className="nav-item">
                <button 
                  className={`nav-link fw-bold px-4 py-3 border-0 ${activeTab === 'finance' ? 'active text-purple border-bottom border-3 border-purple' : 'text-secondary'}`}
                  style={{ borderColor: activeTab === 'finance' ? '#7e22ce' : 'transparent', color: activeTab === 'finance' ? '#7e22ce' : '' }}
                  onClick={() => setActiveTab('finance')}
                >
                  <i className="bi bi-cash-stack me-2"></i>Finance & Dispatch
                </button>
              </li>
              <li className="nav-item">
                <button 
                  className={`nav-link fw-bold px-4 py-3 border-0 ${activeTab === 'commandes' ? 'active text-purple border-bottom border-3 border-purple' : 'text-secondary'}`}
                  style={{ borderColor: activeTab === 'commandes' ? '#7e22ce' : 'transparent', color: activeTab === 'commandes' ? '#7e22ce' : '' }}
                  onClick={() => setActiveTab('commandes')}
                >
                  <i className="bi bi-truck me-2"></i>Commandes & Expéditions
                  {commandesVendeur.filter((c: any) => c.statut_commande === 'Initiée').length > 0 && (
                    <span className="badge bg-danger ms-2 rounded-pill">{commandesVendeur.filter((c: any) => c.statut_commande === 'Initiée').length}</span>
                  )}
                </button>
              </li>
            </ul>
          </div>

          <div className="card-body p-4 bg-light rounded-bottom-4">
            
            {/* TAB: PRODUCTION & MEMBRES */}
            {activeTab === 'production' && (
              <div className="row g-4">
                {/* Formulaire de publication */}
                <div className="col-lg-5">
                  <div className="card border-0 shadow-sm rounded-4 h-100">
                    <div className="card-body p-4">
                      <h5 className="fw-bold mb-4 text-dark"><i className="bi bi-megaphone me-2 text-primary"></i>Publier un Lot Groupé</h5>
                      <form onSubmit={handlePublish}>
                        <div className="mb-3">
                          <label className="form-label fw-medium small">Produit / Variété <span className="text-danger">*</span></label>
                          <input type="text" className="form-control bg-light border-0" placeholder="Ex: Cacao Grade A" value={variete} onChange={e => setVariete(e.target.value)} required />
                        </div>
                        <div className="row g-3 mb-3">
                          <div className="col-sm-6">
                            <label className="form-label fw-medium small">Volume Agrégé <span className="text-danger">*</span></label>
                            <input type="number" className="form-control bg-light border-0" placeholder="Ex: 50" value={quantite} onChange={e => setQuantite(e.target.value)} required />
                          </div>
                          <div className="col-sm-6">
                            <label className="form-label fw-medium small">Unité</label>
                            <input type="text" className="form-control bg-light border-0" value={unite} onChange={e => setUnite(e.target.value)} />
                          </div>
                        </div>
                        <div className="row g-3 mb-3">
                          <div className="col-sm-6">
                            <label className="form-label fw-medium small">Prix Unitaire <span className="text-danger">*</span></label>
                            <input type="number" className="form-control bg-light border-0" placeholder="Ex: 1500" value={prix} onChange={e => setPrix(e.target.value)} required />
                          </div>
                          <div className="col-sm-6">
                            <label className="form-label fw-medium small">Devise</label>
                            <select className="form-select bg-light border-0" value={devise} onChange={e => setDevise(e.target.value)}>
                              <option value="FCFA">FCFA</option>
                              <option value="EUR">EUR</option>
                              <option value="USD">USD</option>
                            </select>
                          </div>
                        </div>
                        <div className="mb-3">
                          <label className="form-label fw-medium small">Description</label>
                          <textarea className="form-control bg-light border-0" rows={2} placeholder="Précisions sur la qualité..." value={description} onChange={e => setDescription(e.target.value)}></textarea>
                        </div>
                        <div className="mb-4">
                          <div className="form-check form-switch">
                            <input className="form-check-input" type="checkbox" id="flexSwitchCheckDefault" checked={venteAuDetail} onChange={e => setVenteAuDetail(e.target.checked)} />
                            <label className="form-check-label small fw-medium" htmlFor="flexSwitchCheckDefault">Autoriser la vente au détail (B2C)</label>
                          </div>
                        </div>
                        <button type="submit" className="btn btn-primary w-100 fw-bold rounded-pill py-2" disabled={isSubmitting}>
                          {isSubmitting ? 'Publication en cours...' : <><i className="bi bi-send me-2"></i>Diffuser l'Offre de la Coopérative</>}
                        </button>
                      </form>
                    </div>
                  </div>
                </div>

                {/* Liste des membres (MOCK) */}
                <div className="col-lg-7">
                  <div className="card border-0 shadow-sm rounded-4 mb-4">
                    <div className="card-body p-4">
                      <div className="d-flex justify-content-between align-items-center mb-4">
                        <h5 className="fw-bold mb-0 text-dark"><i className="bi bi-people me-2 text-success"></i>Gestion des Agriculteurs Membres</h5>
                        <button className="btn btn-sm btn-outline-success rounded-pill fw-bold"><i className="bi bi-person-plus me-1"></i>Inviter</button>
                      </div>
                      <div className="table-responsive">
                        <table className="table table-hover align-middle">
                          <thead className="table-light">
                            <tr>
                              <th className="small text-muted text-uppercase fw-bold">Nom du Membre</th>
                              <th className="small text-muted text-uppercase fw-bold">Localité</th>
                              <th className="small text-muted text-uppercase fw-bold">Surface</th>
                              <th className="small text-muted text-uppercase fw-bold">Statut</th>
                            </tr>
                          </thead>
                          <tbody>
                            {mockMembres.map(m => (
                              <tr key={m.id}>
                                <td>
                                  <div className="fw-bold text-dark">{m.prenom} {m.nom}</div>
                                  <div className="small text-muted">ID: AGRI-{m.id}</div>
                                </td>
                                <td><i className="bi bi-geo-alt text-danger me-1"></i>{m.localite}</td>
                                <td><span className="badge bg-light text-dark border">{m.hectares} ha</span></td>
                                <td>
                                  <span className={`badge rounded-pill ${m.statut === 'Actif' ? 'bg-success' : 'bg-warning text-dark'}`}>
                                    {m.statut}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                  
                  {/* Lots actifs réels */}
                  <div className="card border-0 shadow-sm rounded-4">
                    <div className="card-body p-4">
                      <h5 className="fw-bold mb-3 text-dark"><i className="bi bi-box-seam me-2 text-warning"></i>Offres Groupées Actives</h5>
                      {myLots.length === 0 ? (
                        <p className="text-muted small">Aucun lot publié par la coopérative pour le moment.</p>
                      ) : (
                        <div className="list-group list-group-flush">
                          {myLots.slice(0, 3).map(lot => (
                            <React.Fragment key={lot.id_lot}>
                              <div className="list-group-item px-0 py-3 d-flex justify-content-between align-items-center border-bottom border-light">
                                <div>
                                  <div className="fw-bold text-dark">{lot.variete}</div>
                                  <div className="small text-muted">{lot.quantite_disponible} {lot.unite_mesure}s à {lot.prix_unitaire} {lot.devise}</div>
                                </div>
                                <span className="badge bg-primary rounded-pill px-3 py-2">{lot.bids?.length || 0} Bids B2B</span>
                              </div>
                              
                              {/* Bids en attente sur ce lot */}
                              {lot.bids && lot.bids.filter((b: any) => b.statut_bid === 'En attente').length > 0 && (
                                <div className="list-group-item bg-light border-0 py-2">
                                  <div className="small fw-bold text-warning mb-2"><i className="bi bi-bell-fill me-1"></i> {lot.bids.filter((b: any) => b.statut_bid === 'En attente').length} Offre(s) en attente</div>
                                  {lot.bids.filter((b: any) => b.statut_bid === 'En attente').map((bid: any, bIdx: number) => (
                                    <div key={bIdx} className="d-flex justify-content-between align-items-center mb-2 p-2 bg-white rounded shadow-sm border">
                                      <div>
                                        <span className="fw-bold d-block text-dark" style={{fontSize: '0.85rem'}}>{bid.acheteur?.prenom} {bid.acheteur?.nom}</span>
                                        <span className="text-muted d-block" style={{fontSize: '0.75rem'}}>{bid.acheteur?.type_acteur} - {Number(bid.prix_unitaire_propose).toLocaleString()} {bid.devise}</span>
                                      </div>
                                      <button className="btn btn-sm btn-outline-primary rounded-pill py-0" style={{fontSize: '0.8rem'}} onClick={() => openBidChat(bid)}>Négocier</button>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </React.Fragment>
                          ))}
                      </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB: B2B CONTRATS */}
            {activeTab === 'b2b' && (
              <div className="row g-4">
                <div className="col-lg-6">
                  <div className="card border-0 shadow-sm rounded-4 h-100">
                    <div className="card-body p-4">
                      <h5 className="fw-bold mb-4 text-dark"><i className="bi bi-file-earmark-text me-2 text-primary"></i>Smart Contracts d'Approvisionnement</h5>
                      <p className="text-muted small mb-4">Ces contrats pluriannuels vous assurent un débouché garanti avec les industriels. Les paiements d'avance sont bloqués sur un compte de garantie (Escrow) et débloqués par étapes.</p>
                      
                      {mockContrats.map(c => (
                        <div key={c.id} className="border rounded-4 p-3 mb-3 bg-white">
                          <div className="d-flex justify-content-between align-items-start mb-2">
                            <h6 className="fw-bold text-dark mb-0">{c.client}</h6>
                            <span className="badge bg-success rounded-pill">Contrat Actif</span>
                          </div>
                          <div className="small text-muted mb-2">
                            <div><i className="bi bi-box me-1"></i>{c.produit} — <strong>{c.volumeAnnuel} / an</strong></div>
                            <div><i className="bi bi-calendar-event me-1"></i>Échéance : {c.echeance}</div>
                            <div><i className="bi bi-shield-check me-1 text-success"></i>Fonds : {c.paiements}</div>
                          </div>
                          <button className="btn btn-sm btn-light w-100 fw-bold border text-primary mt-2">Gérer les livraisons</button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                
                <div className="col-lg-6">
                  <div className="card border-0 shadow-sm rounded-4 h-100">
                    <div className="card-body p-4">
                      <h5 className="fw-bold mb-4 text-dark"><i className="bi bi-broadcast-pin me-2 text-danger"></i>Appels d'offres de volume massifs</h5>
                      <p className="text-muted small mb-4">Industriels cherchant de grands volumes. Uniquement accessibles aux coopératives et grands producteurs capables de satisfaire la demande.</p>
                      
                      {mockAppelsOffres.map(a => (
                        <div key={a.id} className="border rounded-4 p-3 mb-3 bg-white border-warning">
                          <div className="d-flex justify-content-between align-items-start mb-2">
                            <h6 className="fw-bold text-dark mb-0">{a.industriel}</h6>
                            <span className="badge bg-warning text-dark rounded-pill">Ouvert</span>
                          </div>
                          <div className="small text-muted mb-3">
                            <div className="mb-1"><strong>Demande :</strong> {a.volume} de {a.produit}</div>
                            <div className="mb-1"><strong>Prix Cible :</strong> {a.prixCible}</div>
                            <div><i className="bi bi-hourglass-split me-1 text-danger"></i>Clôture : {new Date(a.dateLimite).toLocaleDateString('fr-FR')}</div>
                          </div>
                          <button className="btn btn-sm btn-dark w-100 fw-bold rounded-pill">Soumettre une proposition</button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB: FINANCE & DISPATCH */}
            {activeTab === 'finance' && (
              <div className="row justify-content-center">
                <div className="col-lg-8">
                  <div className="card border-0 shadow-sm rounded-4">
                    <div className="card-body p-5">
                      <div className="text-center mb-5">
                        <div className="bg-primary bg-opacity-10 text-primary rounded-circle d-inline-flex justify-content-center align-items-center mb-3" style={{ width: '80px', height: '80px' }}>
                          <i className="bi bi-phone-vibrate fs-1"></i>
                        </div>
                        <h4 className="fw-bold text-dark">Dispatch Mobile Money Centralisé</h4>
                        <p className="text-muted">Répartissez automatiquement et instantanément les gains des ventes de gros sur les comptes Mobile Money (MTN/Orange) de vos agriculteurs membres, au prorata de leurs apports.</p>
                      </div>

                      <div className="bg-white border rounded-4 p-4 mb-4">
                        <div className="d-flex justify-content-between align-items-center mb-3">
                          <span className="fw-bold text-secondary">Solde Coopérative (Ventes récentes)</span>
                          <span className="fs-4 fw-bold text-success">1 250 000 FCFA</span>
                        </div>
                        <hr />
                        <h6 className="fw-bold mb-3 small text-muted text-uppercase">Simulation de Répartition</h6>
                        <div className="d-flex justify-content-between align-items-center mb-2 small">
                          <span>Kamga Paul (40% de l'apport)</span>
                          <span className="fw-bold">500 000 FCFA</span>
                        </div>
                        <div className="d-flex justify-content-between align-items-center mb-2 small">
                          <span>Ngo Jeanne (20% de l'apport)</span>
                          <span className="fw-bold">250 000 FCFA</span>
                        </div>
                        <div className="d-flex justify-content-between align-items-center mb-2 small">
                          <span>Etoundi Marc (40% de l'apport)</span>
                          <span className="fw-bold">500 000 FCFA</span>
                        </div>
                      </div>

                      <button onClick={simulateDispatch} className="btn btn-success w-100 fw-bold py-3 rounded-pill shadow-sm fs-5">
                        <i className="bi bi-send-check-fill me-2"></i>Lancer le Dispatch Mobile Money
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB: COMMANDES & EXPEDITIONS */}
            {activeTab === 'commandes' && (
              <div className="row g-4">
                <div className="col-12">
                  <h4 className="fw-bold mb-4 text-dark"><i className="bi bi-truck text-primary me-2"></i>Expédition de vos Commandes (Vendeur)</h4>
                  
                  {commandesVendeur.length === 0 ? (
                    <div className="card border-0 shadow-sm rounded-4 p-5 text-center bg-white">
                      <i className="bi bi-inbox text-primary d-block mb-3" style={{ fontSize: '3rem' }}></i>
                      <h5 className="fw-bold">Aucune commande à expédier</h5>
                      <p className="text-muted">Vos commandes apparaîtront ici lorsque vous accepterez des offres d'achat.</p>
                    </div>
                  ) : (
                    <div className="row g-4">
                      {commandesVendeur.map((cmd: any, idx: number) => {
                        const lot = cmd.compositions?.[0]?.lot;
                        const statusColor = cmd.statut_commande === 'Livrée & Payée' ? 'bg-success' : cmd.statut_commande === 'Initiée' ? 'bg-warning text-dark' : 'bg-secondary';
                        return (
                          <div className="col-md-6 mb-4" key={`cmd-${idx}`}>
                            <div className="card border-0 shadow-sm rounded-4 h-100">
                              <div className="card-body p-4">
                                <div className="d-flex justify-content-between align-items-start mb-3">
                                  <div>
                                    <h5 className="fw-bold mb-1 text-dark">Commande #{cmd.id_commande.substring(0,8)}</h5>
                                    <span className={`badge ${statusColor} rounded-pill`}>{cmd.statut_commande}</span>
                                  </div>
                                  <h4 className="fw-bold text-success mb-0">{Number(cmd.montant_total).toLocaleString()} {cmd.devise}</h4>
                                </div>
                                <div className="bg-light p-3 rounded-3 mb-3">
                                  <div className="small mb-1"><i className="bi bi-person text-primary me-2"></i>Acheteur: <strong>{cmd.acheteur?.prenom} {cmd.acheteur?.nom}</strong> ({cmd.acheteur?.type_acteur})</div>
                                  <div className="small mb-1"><i className="bi bi-geo-alt text-danger me-2"></i>Destination: <strong>{cmd.acheteur?.localite}</strong></div>
                                  <div className="small"><i className="bi bi-box text-success me-2"></i>Produit: <strong>{lot?.variete || 'Lot'}</strong></div>
                                </div>

                                <div className="d-flex gap-2">
                                  {cmd.statut_commande === 'Initiée' && (
                                    <>
                                      <button className="btn btn-outline-success flex-grow-1 fw-bold rounded-pill" onClick={() => confirmVendeur(cmd.id_commande)}>
                                        <i className="bi bi-check2-circle me-1"></i> Valider Livraison
                                      </button>
                                      <button className="btn btn-primary flex-grow-1 fw-bold rounded-pill" onClick={() => openTransportModal(cmd)}>
                                        <i className="bi bi-truck me-1"></i> Transporteur
                                      </button>
                                    </>
                                  )}
                                  {cmd.trajetTransport && cmd.trajetTransport.length > 0 && (
                                    <button className="btn btn-outline-info w-100 fw-bold rounded-pill mt-2" onClick={() => openCandidatures(cmd.trajetTransport[0].id_trajet)}>
                                      <i className="bi bi-list-check me-1"></i> Voir les candidatures transport ({cmd.trajetTransport[0].candidatures?.length || 0})
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

          </div>
        </div>
      </div>

      {/* MODALS PARTAGÉS */}
      {/* 1. Modal Chat de Négociation */}
      <div className="modal fade" id="bidChatModal" tabIndex={-1} aria-hidden="true">
        <div className="modal-dialog modal-dialog-centered">
          <div className="modal-content border-0 shadow rounded-4">
            <div className="modal-header bg-primary text-white border-0 rounded-top-4">
              <h5 className="modal-title fw-bold"><i className="bi bi-chat-dots-fill me-2"></i>Négociation de l'Offre</h5>
              <button type="button" className="btn-close btn-close-white" data-bs-dismiss="modal"></button>
            </div>
            <div className="modal-body p-4 bg-light">
              {selectedBid && (
                <div className="bg-white p-3 rounded-3 shadow-sm mb-4 border">
                  <div className="fw-bold text-dark mb-1">Offre de {selectedBid.acheteur?.prenom} {selectedBid.acheteur?.nom}</div>
                  <div className="d-flex justify-content-between align-items-center">
                    <span className="text-muted small">Prix proposé :</span>
                    <span className="fs-5 fw-bold text-success">{Number(selectedBid.prix_unitaire_propose).toLocaleString()} {selectedBid.devise} / {selectedBid.lot?.unite_mesure}</span>
                  </div>
                  <div className="d-flex justify-content-between align-items-center mt-1">
                    <span className="text-muted small">Quantité :</span>
                    <span className="fw-bold">{selectedBid.quantite_proposee} {selectedBid.lot?.unite_mesure}s</span>
                  </div>
                </div>
              )}

              <div className="chat-container bg-white border rounded-3 p-3 mb-3 overflow-auto" style={{ height: '250px' }}>
                {chatMessages.map((msg, idx) => {
                  const isMine = msg.id_expediteur === user.id_utilisateur;
                  return (
                    <div key={idx} className={`d-flex flex-column mb-3 ${isMine ? 'align-items-end' : 'align-items-start'}`}>
                      <div className={`px-3 py-2 rounded-4 ${isMine ? 'bg-primary text-white' : 'bg-light text-dark border'}`} style={{ maxWidth: '85%', fontSize: '0.9rem' }}>
                        {msg.contenu_texte}
                      </div>
                      <small className="text-muted mt-1" style={{ fontSize: '0.7rem' }}>
                        {new Date(msg.date_envoi).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                      </small>
                    </div>
                  );
                })}
              </div>

              <form onSubmit={sendChatMessage} className="d-flex gap-2">
                <input type="text" className="form-control bg-white rounded-pill" placeholder="Écrire un message..." value={newChatMessage} onChange={e => setNewChatMessage(e.target.value)} />
                <button type="submit" className="btn btn-primary rounded-circle" style={{ width: '40px', height: '40px', flexShrink: 0 }}><i className="bi bi-send-fill"></i></button>
              </form>
            </div>
            <div className="modal-footer bg-white border-0 rounded-bottom-4 justify-content-between">
              <button type="button" className="btn btn-outline-danger fw-bold rounded-pill px-4" onClick={() => updateBidStatus('Refusé')}>Refuser l'offre</button>
              <button type="button" className="btn btn-success fw-bold rounded-pill px-4" onClick={() => updateBidStatus('Accepté')}>Accepter & Créer Commande</button>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Modal Offre de Transport */}
      <div className="modal fade" id="transportOfferModal" tabIndex={-1} aria-hidden="true">
        <div className="modal-dialog modal-dialog-centered">
          <div className="modal-content border-0 shadow rounded-4">
            <div className="modal-header bg-dark text-white border-0 rounded-top-4">
              <h5 className="modal-title fw-bold"><i className="bi bi-truck me-2 text-warning"></i>Demander un Transporteur</h5>
              <button type="button" className="btn-close btn-close-white" data-bs-dismiss="modal"></button>
            </div>
            <div className="modal-body p-4">
              <form onSubmit={submitTransportOffer}>
                <div className="mb-3">
                  <label className="form-label fw-bold small">Lieu de chargement</label>
                  <input type="text" className="form-control" value={transportLieu.chargement} onChange={e => setTransportLieu({ ...transportLieu, chargement: e.target.value })} required />
                </div>
                <div className="mb-3">
                  <label className="form-label fw-bold small">Lieu de livraison</label>
                  <input type="text" className="form-control" value={transportLieu.livraison} onChange={e => setTransportLieu({ ...transportLieu, livraison: e.target.value })} required />
                </div>
                <div className="mb-4">
                  <label className="form-label fw-bold small">Date de départ prévue</label>
                  <input type="date" className="form-control" value={transportDate} onChange={e => setTransportDate(e.target.value)} required />
                </div>
                <button type="submit" className="btn btn-warning w-100 fw-bold rounded-pill">Diffuser l'offre aux Transporteurs</button>
              </form>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Modal Candidatures Transport */}
      <div className="modal fade" id="candidaturesModal" tabIndex={-1} aria-hidden="true">
        <div className="modal-dialog modal-dialog-centered modal-lg">
          <div className="modal-content border-0 shadow rounded-4">
            <div className="modal-header bg-info text-dark border-0 rounded-top-4">
              <h5 className="modal-title fw-bold"><i className="bi bi-list-check me-2"></i>Candidatures des Transporteurs</h5>
              <button type="button" className="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div className="modal-body p-4 bg-light">
              {candidaturesTrajet.length === 0 ? (
                <div className="text-center text-muted p-4">
                  <i className="bi bi-clock-history fs-1 d-block mb-3"></i>
                  En attente de propositions des transporteurs...
                </div>
              ) : (
                <div className="row g-3">
                  {candidaturesTrajet.map(cand => (
                    <div key={cand.id_candidature} className="col-12">
                      <div className="bg-white border rounded-3 p-3 shadow-sm d-flex justify-content-between align-items-center">
                        <div>
                          <div className="fw-bold mb-1">{cand.vehicule?.transporteur?.prenom} {cand.vehicule?.transporteur?.nom}</div>
                          <div className="small text-muted mb-2">Véhicule : {cand.vehicule?.type_vehicule} ({cand.vehicule?.capacite_max_kg} kg) - Plaque : {cand.vehicule?.immatriculation}</div>
                          <div className="fw-bold text-success fs-5">{Number(cand.prix_propose).toLocaleString()} {cand.devise}</div>
                          {cand.message && <div className="small fst-italic mt-1 bg-light p-2 rounded">"{cand.message}"</div>}
                        </div>
                        <div className="text-end">
                          <span className="badge bg-secondary mb-2 d-block">{cand.statut_candidature}</span>
                          {cand.statut_candidature === 'En attente' && (
                            <button className="btn btn-sm btn-success fw-bold rounded-pill px-3" onClick={() => assignTransporter(candidaturesTrajetId, cand.id_vehicule)}>Confier le transport</button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <UserProfileModal user={user} lots={lots} />
      <LotDetailsModal lot={searchResultLot} user={user} onClose={() => setSearchResultLot(null)} />
    </div>
  );
};

export default CooperativeIndex;
