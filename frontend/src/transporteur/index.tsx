import React, { useState, useEffect } from 'react';
import UserProfileModal from '../shared/UserProfileModal';
import GlobalSearchBar from '../shared/GlobalSearchBar';
import LotDetailsModal from '../shared/LotDetailsModal';
import NetworkNavAlerts from '../shared/NetworkNavAlerts';
import TrajetDetailsModal from '../shared/TrajetDetailsModal';

interface TransporteurIndexProps {
  user: any;
  onLogout: () => void;
  lots: any[];
  onRefresh: () => void;
}

const TransporteurIndex: React.FC<TransporteurIndexProps> = ({ user, onLogout, lots }) => {
  const [searchResultLot, setSearchResultLot] = useState<any | null>(null);
  const [selectedTrajet, setSelectedTrajet] = useState<any | null>(null);
  const [highlightedCommandeId, setHighlightedCommandeId] = useState<string | null>(null);
  const [ratingTarget, setRatingTarget] = useState<any | null>(null);
  const [ratingCommandeId, setRatingCommandeId] = useState<string>('');
  const [ratingNote, setRatingNote] = useState(5);
  const [ratingComment, setRatingComment] = useState('');
  const [ratingSubmitting, setRatingSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState<'opportunites' | 'candidatures' | 'courses' | 'vehicules'>('opportunites');
  const [notification, setNotification] = useState<{ msg: string; ok: boolean } | null>(null);

  // Trajets disponibles
  const [trajetsDisponibles, setTrajetsDisponibles] = useState<any[]>([]);
  // Mes candidatures
  const [mesCandidatures, setMesCandidatures] = useState<any[]>([]);
  // Mes véhicules
  const [mesVehicules, setMesVehicules] = useState<any[]>([]);
  // Mes courses
  const [mesCourses, setMesCourses] = useState<any[]>([]);
  // Candidature modal
  const [candidatureTrajet, setCandidatureTrajet] = useState<any | null>(null);
  const [candidatureVehicule, setCandidatureVehicule] = useState('');
  const [candidatureTarif, setCandidatureTarif] = useState('');
  // Ajout véhicule
  const [newVehicule, setNewVehicule] = useState({ immatriculation: '', type_vehicule: '', capacite_poids: '', capacite_volume: '', localite_vehicule: '' });

  const showNotif = (msg: string, ok = true) => {
    setNotification({ msg, ok });
    setTimeout(() => setNotification(null), 5000);
  };

  const getToken = () => localStorage.getItem('agp_token');

  // ============================================================================
  // FETCH DATA
  // ============================================================================

  const fetchTrajets = () => {
    const token = getToken();
    if (!token) return;
    fetch('/api/trajets/disponibles', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(res => res.ok ? res.json() : [])
      .then(data => setTrajetsDisponibles(data))
      .catch(() => setTrajetsDisponibles([]));
  };

  const fetchMesCandidatures = () => {
    const token = getToken();
    if (!token) return;
    fetch('/api/trajets/mes-candidatures', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(res => res.ok ? res.json() : [])
      .then(data => setMesCandidatures(data))
      .catch(() => setMesCandidatures([]));
  };

  const fetchVehicules = () => {
    const token = getToken();
    if (!token) return;
    fetch('/api/vehicules/me', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(res => res.ok ? res.json() : [])
      .then(data => setMesVehicules(data))
      .catch(() => setMesVehicules([]));
  };

  const fetchMesCourses = () => {
    const token = getToken();
    if (!token) return;
    fetch('/api/trajets/mes-courses', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(res => res.ok ? res.json() : [])
      .then(data => setMesCourses(data))
      .catch(() => setMesCourses([]));
  };

  useEffect(() => {
    fetchTrajets();
    fetchMesCandidatures();
    fetchVehicules();
    fetchMesCourses();
    const interval = setInterval(() => {
      fetchTrajets();
      fetchMesCandidatures();
      fetchMesCourses();
    }, 20000);
    return () => clearInterval(interval);
  }, []);

  // Real-time WebSocket updates for transport offers, candidatures, assignments & deliveries
  useEffect(() => {
    const token = getToken();
    if (!token) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'AUTH', token }));
    };
    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (
          data.type === 'TRANSPORT_NEW' ||
          data.type === 'TRANSPORT_CANDIDATURE' ||
          data.type === 'TRANSPORT_ASSIGNED' ||
          data.type === 'TRANSPORT_DELIVERED' ||
          data.type === 'COMMANDE_CONFIRM' ||
          data.type === 'COMMANDE_CLOSED' ||
          data.type === 'COMMANDE_INCIDENT' ||
          data.type === 'EVALUATION_NEW'
        ) {
          fetchTrajets();
          fetchMesCandidatures();
          fetchMesCourses();
          fetchVehicules();
        }
      } catch {
        // ignore malformed frames
      }
    };
    return () => ws.close();
  }, []);

  const openTrajetById = (trajetId: string) => {
    if (!/^[0-9a-f-]{36}$/i.test(trajetId)) return;
    const token = getToken();
    if (!token) return;
    fetch(`/api/trajets/${encodeURIComponent(trajetId)}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((trajet) => {
        if (trajet && trajet.id_trajet) {
          if (trajet.vehicule?.id_utilisateur === user?.id_utilisateur) {
            setActiveTab('courses');
          } else if (Array.isArray(trajet.candidatures) && trajet.candidatures.length > 0) {
            setActiveTab('candidatures');
          } else {
            setActiveTab('opportunites');
          }
          setSelectedTrajet(trajet);
          fetchTrajets();
          fetchMesCandidatures();
          fetchMesCourses();
        }
      })
      .catch(() => {});
  };

  // Deep-link / clickable notification handler: open transport offer by ID
  useEffect(() => {
    const urlTrajet = new URLSearchParams(window.location.search).get('trajet');
    if (urlTrajet) {
      openTrajetById(urlTrajet);
      window.history.replaceState({}, '', window.location.pathname);
    }

    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      if (detail?.id_trajet) openTrajetById(detail.id_trajet);
    };
    window.addEventListener('agp:open-trajet', handler);
    return () => window.removeEventListener('agp:open-trajet', handler);
  }, []);

  // Deep-link / clickable notification handler: switch to Mes Courses for an order
  useEffect(() => {
    const openByCommandeId = (commandeId: string) => {
      if (!/^[0-9a-f-]{36}$/i.test(commandeId)) return;
      setActiveTab('courses');
      setHighlightedCommandeId(commandeId);
      fetchMesCourses();
      setTimeout(() => setHighlightedCommandeId(null), 6000);
    };

    const urlCmd = new URLSearchParams(window.location.search).get('commande');
    if (urlCmd) {
      openByCommandeId(urlCmd);
      window.history.replaceState({}, '', window.location.pathname);
    }

    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      if (detail?.id_commande) openByCommandeId(detail.id_commande);
    };
    window.addEventListener('agp:open-commande', handler);
    return () => window.removeEventListener('agp:open-commande', handler);
  }, []);

  const submitTransportRating = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ratingTarget || ratingSubmitting) return;
    setRatingSubmitting(true);
    const token = getToken();
    fetch('/api/evaluations/utilisateur', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({
        id_cible: ratingTarget.id_utilisateur,
        id_commande: ratingCommandeId || null,
        note: ratingNote,
        commentaire: ratingComment.trim() || null
      })
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur');
        return data;
      })
      .then(() => {
        showNotif('Merci pour votre évaluation !');
        setRatingTarget(null);
        setRatingComment('');
        setRatingNote(5);
        fetchMesCourses();
      })
      .catch((err) => showNotif(err.message || "Erreur lors de l'évaluation.", false))
      .finally(() => setRatingSubmitting(false));
  };

  // ============================================================================
  // CANDIDATURE
  // ============================================================================

  const openCandidatureModal = (trajet: any) => {
    setCandidatureTrajet(trajet);
    setCandidatureVehicule('');
    setCandidatureTarif('');
    const bs = (window as any).bootstrap;
    const el = document.getElementById('submitCandidatureModal');
    if (el) new bs.Modal(el).show();
  };

  const submitCandidature = (e: React.FormEvent) => {
    e.preventDefault();
    if (!candidatureTrajet || !candidatureVehicule) return;
    const token = getToken();
    const trajetId = candidatureTrajet.id_trajet;
    fetch(`/api/trajets/${encodeURIComponent(trajetId)}/candidatures`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({
        id_vehicule: candidatureVehicule,
        tarif_propose: parseFloat(candidatureTarif),
        devise: candidatureTrajet.devise || 'FCFA'
      })
    })
      .then(async res => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur');
        return data;
      })
      .then(() => {
        showNotif('✅ Candidature soumise avec succès ! L\'acheteur sera notifié.');
        closeModal('submitCandidatureModal');
        setCandidatureTrajet(null);
        fetchTrajets();
        fetchMesCandidatures();
        setActiveTab('candidatures');
      })
      .catch(err => showNotif(`❌ ${err.message}`, false));
  };

  const validerLivraison = (trajetId: string) => {
    if (!window.confirm("Confirmez-vous que la livraison a bien été effectuée ? Le véhicule sera libéré.")) return;
    const token = getToken();
    fetch(`/api/trajets/${encodeURIComponent(trajetId)}/livraison`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(async res => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur');
        return data;
      })
      .then(() => {
        showNotif('✅ Livraison validée avec succès ! Votre véhicule est de nouveau disponible.');
        fetchMesCourses();
        fetchVehicules();
      })
      .catch(err => showNotif(`❌ ${err.message}`, false));
  };

  // ============================================================================
  // VÉHICULES
  // ============================================================================

  const submitVehicule = (e: React.FormEvent) => {
    e.preventDefault();
    const token = getToken();
    fetch('/api/vehicules', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({
        ...newVehicule,
        capacite_poids: parseInt(newVehicule.capacite_poids, 10),
        capacite_volume: parseFloat(newVehicule.capacite_volume) || 0
      })
    })
      .then(async res => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur');
        return data;
      })
      .then(() => {
        showNotif('🚛 Véhicule enregistré avec succès !');
        closeModal('addVehiculeModal');
        setNewVehicule({ immatriculation: '', type_vehicule: '', capacite_poids: '', capacite_volume: '', localite_vehicule: '' });
        fetchVehicules();
      })
      .catch(err => showNotif(`❌ ${err.message}`, false));
  };

  const deleteVehicule = (id: string) => {
    const token = getToken();
    fetch(`/api/vehicules/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) }
    })
      .then(async res => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur');
        return data;
      })
      .then(() => {
        showNotif('🗑️ Véhicule supprimé.');
        fetchVehicules();
      })
      .catch(err => showNotif(`❌ ${err.message}`, false));
  };

  const closeModal = (modalId: string) => {
    const el = document.getElementById(modalId);
    if (el) {
      const bs = (window as any).bootstrap;
      if (bs) {
        const inst = bs.Modal.getInstance(el) || new bs.Modal(el);
        inst.hide();
      }
    }
  };

  // Lots non-archivés pour recherche globale
  const availableLots = lots.filter((l: any) => l.statut_lot !== 'Archivé');

  return (
    <div className="min-vh-100 bg-light" style={{ fontFamily: "'Inter', sans-serif" }}>
      {/* NAVBAR */}
      <nav className="navbar navbar-expand-lg navbar-dark fixed-top shadow-sm" style={{ backgroundColor: '#1b4332' }}>
        <div className="container-fluid px-4">
          <a className="navbar-brand fw-bold d-flex align-items-center" href="#">
            <i className="bi bi-truck text-warning fs-3 me-2"></i>
            AgriPartners - Transporteur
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

            <NetworkNavAlerts
              extraAlertsCount={mesCandidatures.filter((c: any) => c.statut_candidature === 'Acceptée').length || 0}
              extraAlertsLabel="candidature(s) de transport acceptée(s)"
            />

            <div 
              className="text-white me-4 d-flex align-items-center"
              style={{ cursor: 'pointer' }}
              data-bs-toggle="modal" 
              data-bs-target="#userProfileModal"
            >
              <i className="bi bi-person-circle fs-4 me-2 text-warning"></i>
              <span className="fw-medium text-decoration-underline-hover">{user.prenom} {user.nom}</span>
              <span className="badge bg-warning text-dark ms-2">TRN</span>
            </div>

            <button onClick={onLogout} className="btn btn-outline-light btn-sm fw-bold rounded-pill px-3">
              <i className="bi bi-box-arrow-right me-1"></i> Quitter
            </button>
          </div>
        </div>
      </nav>

      {/* ESPACE PRINCIPAL */}
      <div className="container" style={{ paddingTop: '100px', paddingBottom: '50px' }}>
        
        {notification && (
          <div
            className={`alert ${notification.ok ? 'alert-success' : 'alert-warning'} alert-dismissible fade show fw-bold shadow-sm rounded-4 border-0`}
            role="alert"
          >
            {notification.msg}
            <button type="button" className="btn-close" onClick={() => setNotification(null)}></button>
          </div>
        )}

        {/* ONGLETS */}
        <ul className="nav nav-pills mb-4 pb-2 border-bottom">
          <li className="nav-item">
            <button 
              className={`nav-link fw-bold rounded-pill px-4 py-2 me-2 ${activeTab === 'opportunites' ? 'bg-primary text-white' : 'text-secondary'}`}
              onClick={() => { setActiveTab('opportunites'); fetchTrajets(); }}
            >
              <i className="bi bi-broadcast me-2"></i>Demandes de Transport ({trajetsDisponibles.length})
            </button>
          </li>
          <li className="nav-item">
            <button 
              className={`nav-link fw-bold rounded-pill px-4 py-2 me-2 ${activeTab === 'candidatures' ? 'bg-success text-white' : 'text-secondary'}`}
              onClick={() => { setActiveTab('candidatures'); fetchMesCandidatures(); }}
            >
              <i className="bi bi-send-check me-2"></i>Mes Candidatures
              {mesCandidatures.filter((c: any) => c.statut_candidature === 'En attente').length > 0 && (
                <span className="badge bg-warning text-dark ms-2">
                  {mesCandidatures.filter((c: any) => c.statut_candidature === 'En attente').length}
                </span>
              )}
            </button>
          </li>
          <li className="nav-item">
            <button 
              className={`nav-link fw-bold rounded-pill px-4 py-2 me-2 ${activeTab === 'courses' ? 'bg-primary text-white' : 'text-secondary'}`}
              onClick={() => { setActiveTab('courses'); fetchMesCourses(); }}
            >
              <i className="bi bi-geo-alt me-2"></i>Mes Courses Actives
              {mesCourses.filter((c: any) => c.statut_transport !== 'Livré').length > 0 && (
                <span className="badge bg-light text-primary ms-2">
                  {mesCourses.filter((c: any) => c.statut_transport !== 'Livré').length}
                </span>
              )}
            </button>
          </li>
          <li className="nav-item">
            <button 
              className={`nav-link fw-bold rounded-pill px-4 py-2 ${activeTab === 'vehicules' ? 'bg-dark text-white' : 'text-secondary'}`}
              onClick={() => { setActiveTab('vehicules'); fetchVehicules(); }}
            >
              <i className="bi bi-truck me-2"></i>Ma Flotte ({mesVehicules.length})
            </button>
          </li>
        </ul>

        {/* ================================================================ */}
        {/* TAB: DEMANDES DE TRANSPORT                                       */}
        {/* ================================================================ */}
        {activeTab === 'opportunites' && (
          <div className="row g-4">
            {trajetsDisponibles.length === 0 ? (
              <div className="col-12 text-center py-5">
                <i className="bi bi-inbox fs-1 text-muted d-block mb-3"></i>
                <p className="text-muted fw-bold">Aucune demande de transport pour le moment.</p>
                <p className="text-muted small">Les acheteurs publieront bientôt des demandes d'acheminement logistique.</p>
              </div>
            ) : (
              trajetsDisponibles.map((trajet: any) => {
                const comp = trajet.commande?.compositions?.[0];
                const lot = comp?.lot;
                const acheteur = trajet.commande?.acheteur;
                const photo = lot?.photos?.[0]?.chemin_url;
                const vendeur = lot?.proprietaire;

                return (
                  <div className="col-md-6 col-lg-4" key={trajet.id_trajet}>
                    <div className="card border-0 shadow-sm rounded-4 h-100 overflow-hidden">
                      {/* Photo */}
                      {photo && (
                        <div className="card-img-top bg-light" style={{ height: '150px', overflow: 'hidden', borderTopLeftRadius: '1rem', borderTopRightRadius: '1rem' }}>
                          <img src={photo} alt={lot?.variete} className="w-100 h-100" style={{ objectFit: 'cover' }} />
                        </div>
                      )}
                      <div className="card-body p-4">
                        {/* Route */}
                        <div className="d-flex align-items-center mb-3">
                          <div className="text-center me-3">
                            <i className="bi bi-geo-alt-fill text-danger d-block" style={{ fontSize: '1.3rem' }}></i>
                            <div style={{ width: '2px', height: '20px', backgroundColor: '#dee2e6', margin: '0 auto' }}></div>
                            <i className="bi bi-geo-alt-fill text-success d-block" style={{ fontSize: '1.3rem' }}></i>
                          </div>
                          <div>
                            <div className="fw-bold small">{trajet.lieu_chargement}</div>
                            <div className="text-muted" style={{ fontSize: '0.7rem' }}>Chargement</div>
                            <div className="fw-bold small mt-1">{trajet.lieu_livraison}</div>
                            <div className="text-muted" style={{ fontSize: '0.7rem' }}>Livraison</div>
                          </div>
                        </div>

                        {/* Lot info */}
                        <div className="bg-light rounded-3 p-2 mb-2">
                          <div className="d-flex justify-content-between small">
                            <span><i className="bi bi-box me-1"></i>Produit : <strong>{lot?.variete || 'N/A'}</strong></span>
                          </div>
                          <div className="d-flex justify-content-between small mt-1">
                            <span><i className="bi bi-speedometer2 me-1"></i>Volume : <strong>{comp ? Number(comp.quantite_commandee) : '?'} {lot?.unite_mesure}s</strong></span>
                            <span className="badge bg-primary rounded-pill px-2">{lot?.type_lot}</span>
                          </div>
                        </div>

                        {/* Acheteur / Demandeur */}
                        <div className="border rounded-3 p-2 mb-2 small">
                          <div className="fw-bold mb-1"><i className="bi bi-person-fill text-primary me-1"></i>Demandeur</div>
                          <div className="text-muted">
                            <div><i className="bi bi-person me-1"></i>{acheteur?.prenom} {acheteur?.nom} <span className="badge bg-light text-dark ms-1">{acheteur?.type_acteur}</span></div>
                            <div><i className="bi bi-geo-alt me-1"></i>{acheteur?.localite || 'N/A'}</div>
                          </div>
                        </div>

                        {/* Expéditeur */}
                        {vendeur && (
                          <div className="border rounded-3 p-2 mb-2 small">
                            <div className="fw-bold mb-1"><i className="bi bi-person-fill text-success me-1"></i>Expéditeur (Vendeur)</div>
                            <div className="text-muted">
                              <div><i className="bi bi-person me-1"></i>{vendeur.prenom} {vendeur.nom}</div>
                              <div><i className="bi bi-geo-alt me-1"></i>{vendeur.localite || 'N/A'}</div>
                            </div>
                          </div>
                        )}

                        {/* Date */}
                        <div className="d-flex justify-content-between small text-muted mb-3">
                          <span><i className="bi bi-calendar me-1"></i>Départ : <strong>{new Date(trajet.date_depart_prevue).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}</strong></span>
                          <span className="badge bg-warning text-dark rounded-pill px-2">
                            <i className="bi bi-people me-1"></i>{trajet.candidatures?.length || 0} offre(s)
                          </span>
                        </div>

                        <button 
                          className="btn btn-primary w-100 fw-bold rounded-pill py-2"
                          onClick={() => openCandidatureModal(trajet)}
                          disabled={mesVehicules.length === 0}
                        >
                          <i className="bi bi-send-fill me-2"></i>
                          {mesVehicules.length === 0 ? 'Enregistrez d\'abord un véhicule' : 'Soumettre ma candidature'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB: MES CANDIDATURES                                           */}
        {/* ================================================================ */}
        {activeTab === 'candidatures' && (
          <div className="row g-4">
            {mesCandidatures.length === 0 ? (
              <div className="col-12 text-center py-5">
                <i className="bi bi-inbox fs-1 text-muted d-block mb-3"></i>
                <p className="text-muted fw-bold">Aucune candidature soumise.</p>
                <p className="text-muted small">Consultez les demandes de transport et soumettez votre première offre !</p>
                <button className="btn btn-primary rounded-pill fw-bold px-4" onClick={() => setActiveTab('opportunites')}>
                  <i className="bi bi-broadcast me-2"></i>Voir les demandes
                </button>
              </div>
            ) : (
              mesCandidatures.map((c: any, idx: number) => {
                const trajet = c.trajet;
                const comp = trajet?.commande?.compositions?.[0];
                const lot = comp?.lot;
                const acheteur = trajet?.commande?.acheteur;
                const statusColors: Record<string, string> = { 'En attente': '#a16207', 'Acceptée': '#1b4332', 'Refusée': '#991b1b' };
                const statusIcons: Record<string, string> = { 'En attente': 'bi-hourglass-split', 'Acceptée': 'bi-check-circle-fill', 'Refusée': 'bi-x-circle-fill' };

                return (
                  <div className="col-md-6" key={idx}>
                    <div className="card border-0 shadow-sm rounded-4 h-100 overflow-hidden">
                      <div className="card-body p-4">
                        {/* Status */}
                        <div className="d-flex justify-content-between align-items-start mb-3">
                          <div>
                            <h6 className="fw-bold mb-1">{lot?.variete || 'Trajet'}</h6>
                            <div className="small text-muted">
                              <i className="bi bi-geo-alt text-danger me-1"></i>{trajet?.lieu_chargement}
                              <span className="mx-1">→</span>
                              <i className="bi bi-geo-alt text-success me-1"></i>{trajet?.lieu_livraison}
                            </div>
                          </div>
                          <span className="badge rounded-pill px-3 py-2" style={{ backgroundColor: statusColors[c.statut_candidature] || '#6b7280', color: '#fff' }}>
                            <i className={`bi ${statusIcons[c.statut_candidature] || 'bi-question-circle'} me-1`}></i>
                            {c.statut_candidature}
                          </span>
                        </div>

                        {/* Details */}
                        <div className="bg-light rounded-3 p-2 mb-2 small">
                          <div className="d-flex justify-content-between">
                            <span><i className="bi bi-truck me-1"></i>Véhicule : <strong>{c.vehicule?.type_vehicule} — {c.vehicule?.immatriculation}</strong></span>
                          </div>
                          <div className="fw-bold mt-1" style={{ color: '#2c3e50' }}>
                            💰 Tarif proposé : {Number(c.tarif_propose).toLocaleString()} {c.devise}
                          </div>
                        </div>

                        <div className="small text-muted">
                          <div><i className="bi bi-person me-1"></i>Demandeur : <strong>{acheteur?.prenom} {acheteur?.nom}</strong> ({acheteur?.type_acteur})</div>
                          <div><i className="bi bi-calendar me-1"></i>Départ prévu : {new Date(trajet?.date_depart_prevue).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
                          <div><i className="bi bi-clock me-1"></i>Soumis le {new Date(c.date_soumission).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</div>
                        </div>

                        {c.statut_candidature === 'Acceptée' && (
                          <div className="mt-3 p-2 bg-success bg-opacity-10 rounded-3 text-center">
                            <i className="bi bi-check-circle-fill text-success me-1"></i>
                            <strong className="text-success">Félicitations ! Votre candidature a été retenue.</strong>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB: MES COURSES ACTIVES                                        */}
        {/* ================================================================ */}
        {activeTab === 'courses' && (
          <div className="row g-4">
            {mesCourses.length === 0 ? (
              <div className="col-12 text-center py-5">
                <i className="bi bi-geo-alt fs-1 text-muted d-block mb-3"></i>
                <p className="text-muted fw-bold">Aucune course assignée pour le moment.</p>
                <p className="text-muted small">Les trajets pour lesquels votre candidature est acceptée apparaîtront ici.</p>
              </div>
            ) : (
              [...mesCourses]
                .sort((a: any, b: any) => {
                  const tsA = new Date(a.date_arrivee || a.candidatures?.[0]?.date_soumission || a.commande?.date_creation || 0).getTime();
                  const tsB = new Date(b.date_arrivee || b.candidatures?.[0]?.date_soumission || b.commande?.date_creation || 0).getTime();
                  return tsB - tsA;
                })
                .map((trajet: any, idx: number) => {
                const comp = trajet?.commande?.compositions?.[0];
                const lot = comp?.lot;
                const acheteur = trajet?.commande?.acheteur;
                const producteur = lot?.proprietaire;
                const isLivre = trajet.statut_transport === 'Livré';
                const cmdStatus = trajet?.commande?.statut_commande;
                const isOrderClosed = cmdStatus === 'Clôturée' || cmdStatus === 'Livrée & Payée';
                const myEvals = Array.isArray(trajet?.commande?.evaluations)
                  ? trajet.commande.evaluations.filter((ev: any) => ev.id_auteur === user.id_utilisateur)
                  : [];
                const ratedBuyer = acheteur && myEvals.some((ev: any) => ev.id_cible === acheteur.id_utilisateur);
                const ratedProducer = producteur && myEvals.some((ev: any) => ev.id_cible === producteur.id_utilisateur);
                const isHighlighted = highlightedCommandeId === trajet.id_commande;

                return (
                  <div className="col-md-6" key={trajet.id_trajet || idx}>
                    <div
                      className="card shadow-sm h-100 overflow-hidden"
                      style={{
                        borderRadius: '8px',
                        border: isHighlighted ? '2px solid #A16207' : '1px solid #E5E7EB'
                      }}
                    >
                      <div className="card-body p-4">
                        {/* Status */}
                        <div className="d-flex justify-content-between align-items-start mb-3">
                          <div>
                            <h6 className="fw-bold mb-1">Livraison : {lot?.variete || 'Produits'}</h6>
                            <div className="small text-muted">
                              <i className="bi bi-geo-alt text-danger me-1"></i>{trajet?.lieu_chargement}
                              <span className="mx-1">→</span>
                              <i className="bi bi-geo-alt text-success me-1"></i>{trajet?.lieu_livraison}
                            </div>
                          </div>
                          <span className={`badge rounded-pill px-3 py-2 ${isLivre ? 'bg-success' : 'bg-primary'}`}>
                            <i className={`bi ${isLivre ? 'bi-check-all' : 'bi-truck'} me-1`}></i>
                            {trajet.statut_transport}
                          </span>
                        </div>

                        {/* Details */}
                        <div className="bg-light rounded-3 p-3 mb-3 small">
                          <div className="mb-2"><i className="bi bi-truck me-1"></i>Véhicule : <strong>{trajet.vehicule?.type_vehicule} — {trajet.vehicule?.immatriculation}</strong></div>
                          <div className="mb-2"><i className="bi bi-person me-1"></i>Acheteur à livrer : <strong>{acheteur?.prenom} {acheteur?.nom}</strong></div>
                          {acheteur?.telephone && <div className="mb-2"><i className="bi bi-telephone me-1"></i>Contact : <strong>{acheteur.telephone}</strong></div>}
                          <div><i className="bi bi-calendar me-1"></i>Départ prévu : <strong>{new Date(trajet?.date_depart_prevue).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}</strong></div>
                        </div>

                        {/* Actions */}
                        {!isLivre ? (
                          <button 
                            className="btn btn-success w-100 fw-bold rounded-pill py-2"
                            onClick={() => validerLivraison(trajet.id_trajet)}
                          >
                            <i className="bi bi-check-circle-fill me-2"></i>Marquer comme Livré
                          </button>
                        ) : (
                          <div className="d-flex flex-column gap-2">
                            <div className="text-center text-success fw-bold p-2 bg-success bg-opacity-10" style={{ borderRadius: '6px' }}>
                              <i className="bi bi-check-all me-2"></i>Livraison confirmée
                              {cmdStatus === 'En litige' && (
                                <span className="badge bg-danger ms-2">Incident signalé</span>
                              )}
                            </div>
                            {isOrderClosed && (
                              <div className="d-flex gap-2">
                                {producteur && (
                                  ratedProducer ? (
                                    <div className="flex-fill small text-center text-muted fw-semibold py-1 border" style={{ borderRadius: '5px', backgroundColor: '#F5F6F4' }}>
                                      <i className="bi bi-check2-circle text-success me-1"></i>Producteur noté
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      className="btn btn-outline-dark btn-sm flex-fill fw-semibold"
                                      style={{ borderRadius: '5px' }}
                                      onClick={() => {
                                        setRatingTarget({ ...producteur, roleLabel: 'Producteur' });
                                        setRatingCommandeId(trajet.id_commande);
                                        setRatingNote(5);
                                        setRatingComment('');
                                      }}
                                    >
                                      <i className="bi bi-star-fill me-1 text-warning"></i>Noter le producteur
                                    </button>
                                  )
                                )}
                                {acheteur && (
                                  ratedBuyer ? (
                                    <div className="flex-fill small text-center text-muted fw-semibold py-1 border" style={{ borderRadius: '5px', backgroundColor: '#F5F6F4' }}>
                                      <i className="bi bi-check2-circle text-success me-1"></i>Acheteur noté
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      className="btn btn-outline-warning btn-sm flex-fill fw-semibold"
                                      style={{ borderRadius: '5px' }}
                                      onClick={() => {
                                        setRatingTarget({ ...acheteur, roleLabel: acheteur.type_acteur || 'Acheteur' });
                                        setRatingCommandeId(trajet.id_commande);
                                        setRatingNote(5);
                                        setRatingComment('');
                                      }}
                                    >
                                      <i className="bi bi-star-fill me-1"></i>Noter l'acheteur
                                    </button>
                                  )
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB: MA FLOTTE DE VÉHICULES                                     */}
        {/* ================================================================ */}
        {activeTab === 'vehicules' && (
          <div>
            <div className="d-flex justify-content-between align-items-center mb-4">
              <h5 className="fw-bold mb-0"><i className="bi bi-truck me-2 text-dark"></i>Ma Flotte de Véhicules</h5>
              <button
                className="btn btn-dark rounded-pill fw-bold px-4"
                data-bs-toggle="modal"
                data-bs-target="#addVehiculeModal"
              >
                <i className="bi bi-plus-circle me-2"></i>Ajouter un véhicule
              </button>
            </div>

            {mesVehicules.length === 0 ? (
              <div className="card border-0 shadow-sm rounded-4 p-5 text-center bg-white">
                <i className="bi bi-truck d-block mb-3" style={{ fontSize: '3rem', color: '#2c3e50' }}></i>
                <h5 className="fw-bold text-dark">Aucun véhicule enregistré</h5>
                <p className="text-muted">Enregistrez votre premier véhicule pour pouvoir soumettre des candidatures de transport.</p>
              </div>
            ) : (
              <div className="row g-4">
                {mesVehicules.map((v: any) => (
                  <div className="col-md-6 col-lg-4" key={v.id_vehicule}>
                    <div className="card border-0 shadow-sm rounded-4 h-100">
                      <div className="card-body p-4">
                        <div className="d-flex justify-content-between align-items-start mb-3">
                          <div>
                            <h6 className="fw-bold mb-0">{v.type_vehicule}</h6>
                            <div className="text-muted small">{v.immatriculation}</div>
                          </div>
                          <span className={`badge rounded-pill px-3 py-2 ${v.disponible ? 'bg-success' : 'bg-warning text-dark'}`}>
                            {v.disponible ? 'Disponible' : 'En mission'}
                          </span>
                        </div>
                        <div className="bg-light rounded-3 p-2 small">
                          <div><i className="bi bi-speedometer2 me-1"></i>Capacité : <strong>{v.capacite_poids} kg</strong></div>
                          <div><i className="bi bi-box me-1"></i>Volume : <strong>{Number(v.capacite_volume)} m³</strong></div>
                          <div><i className="bi bi-geo-alt me-1"></i>Localité : <strong>{v.localite_vehicule}</strong></div>
                          {v.presence_capteur_iot && (
                            <div><i className="bi bi-thermometer-snow me-1 text-info"></i><strong className="text-info">Capteur IoT</strong></div>
                          )}
                        </div>
                        <button
                          className="btn btn-sm btn-outline-danger w-100 rounded-pill fw-bold mt-3"
                          onClick={() => deleteVehicule(v.id_vehicule)}
                        >
                          <i className="bi bi-trash me-1"></i>Supprimer
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      </div>

      {/* ================================================================ */}
      {/* MODAL: Soumettre une candidature transport                       */}
      {/* ================================================================ */}
      <div className="modal fade" id="submitCandidatureModal" tabIndex={-1} aria-hidden="true">
        <div className="modal-dialog modal-dialog-centered">
          <div className="modal-content border-0 shadow rounded-4">
            <div className="modal-header border-0 text-white" style={{ backgroundColor: '#2c3e50' }}>
              <h5 className="modal-title fw-bold"><i className="bi bi-send-fill me-2"></i>Soumettre une candidature</h5>
              <button type="button" className="btn-close btn-close-white" data-bs-dismiss="modal"></button>
            </div>
            {candidatureTrajet && (
              <form onSubmit={submitCandidature}>
                <div className="modal-body p-4">
                  {/* Trajet summary */}
                  <div className="bg-light rounded-3 p-3 mb-4">
                    <div className="fw-bold text-dark mb-1">
                      <i className="bi bi-geo-alt text-danger me-1"></i>{candidatureTrajet.lieu_chargement}
                      <span className="mx-2">→</span>
                      <i className="bi bi-geo-alt text-success me-1"></i>{candidatureTrajet.lieu_livraison}
                    </div>
                    <div className="text-muted small">
                      <i className="bi bi-calendar me-1"></i>Départ : {new Date(candidatureTrajet.date_depart_prevue).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </div>
                    {candidatureTrajet.commande?.compositions?.[0]?.lot && (
                      <div className="text-muted small mt-1">
                        <i className="bi bi-box me-1"></i>Produit : <strong>{candidatureTrajet.commande.compositions[0].lot.variete}</strong>
                        {' — '}{Number(candidatureTrajet.commande.compositions[0].quantite_commandee)} {candidatureTrajet.commande.compositions[0].lot.unite_mesure}s
                      </div>
                    )}
                  </div>

                  {/* Choix véhicule */}
                  <div className="mb-3">
                    <label className="form-label fw-medium">
                      <i className="bi bi-truck me-1"></i>Mon véhicule <span className="text-danger">*</span>
                    </label>
                    <select
                      className="form-select"
                      value={candidatureVehicule}
                      onChange={e => setCandidatureVehicule(e.target.value)}
                      required
                    >
                      <option value="">— Sélectionnez un véhicule —</option>
                      {mesVehicules.filter((v: any) => v.disponible).map((v: any) => (
                        <option key={v.id_vehicule} value={v.id_vehicule}>
                          {v.type_vehicule} — {v.immatriculation} ({v.capacite_poids} kg)
                        </option>
                      ))}
                    </select>
                    {mesVehicules.filter((v: any) => v.disponible).length === 0 && (
                      <div className="form-text text-danger">Aucun véhicule disponible. Enregistrez un véhicule dans l'onglet "Ma Flotte".</div>
                    )}
                  </div>

                  {/* Tarif */}
                  <div className="mb-3">
                    <label className="form-label fw-medium">
                      <i className="bi bi-cash-stack me-1"></i>Tarif proposé ({candidatureTrajet.devise || 'FCFA'}) <span className="text-danger">*</span>
                    </label>
                    <div className="input-group">
                      <input
                        type="number"
                        className="form-control"
                        placeholder="Ex: 25000"
                        value={candidatureTarif}
                        onChange={e => setCandidatureTarif(e.target.value)}
                        min="1"
                        required
                      />
                      <span className="input-group-text fw-medium">{candidatureTrajet.devise || 'FCFA'}</span>
                    </div>
                  </div>
                </div>
                <div className="modal-footer border-0">
                  <button type="button" className="btn btn-light" data-bs-dismiss="modal">Annuler</button>
                  <button type="submit" className="btn btn-primary fw-bold px-4">
                    <i className="bi bi-send-fill me-2"></i>Soumettre
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* ================================================================ */}
      {/* MODAL: Ajouter un véhicule                                       */}
      {/* ================================================================ */}
      <div className="modal fade" id="addVehiculeModal" tabIndex={-1} aria-hidden="true">
        <div className="modal-dialog modal-dialog-centered">
          <div className="modal-content border-0 shadow rounded-4">
            <div className="modal-header border-0 text-white bg-dark">
              <h5 className="modal-title fw-bold"><i className="bi bi-truck me-2"></i>Enregistrer un véhicule</h5>
              <button type="button" className="btn-close btn-close-white" data-bs-dismiss="modal"></button>
            </div>
            <form onSubmit={submitVehicule}>
              <div className="modal-body p-4">
                <div className="mb-3">
                  <label className="form-label fw-medium">Immatriculation <span className="text-danger">*</span></label>
                  <input type="text" className="form-control" placeholder="Ex: LT-1234-AB" value={newVehicule.immatriculation} onChange={e => setNewVehicule(prev => ({ ...prev, immatriculation: e.target.value }))} required />
                </div>
                <div className="mb-3">
                  <label className="form-label fw-medium">Type de véhicule <span className="text-danger">*</span></label>
                  <select className="form-select" value={newVehicule.type_vehicule} onChange={e => setNewVehicule(prev => ({ ...prev, type_vehicule: e.target.value }))} required>
                    <option value="">— Sélectionnez —</option>
                    <option value="Camion 10T">Camion 10T</option>
                    <option value="Camion 20T">Camion 20T</option>
                    <option value="Camion Frigorifique">Camion Frigorifique</option>
                    <option value="Pick-up">Pick-up</option>
                    <option value="Fourgon">Fourgon</option>
                    <option value="Semi-remorque">Semi-remorque</option>
                    <option value="Tricycle">Tricycle</option>
                  </select>
                </div>
                <div className="row g-3 mb-3">
                  <div className="col-6">
                    <label className="form-label fw-medium">Capacité (kg) <span className="text-danger">*</span></label>
                    <input type="number" className="form-control" placeholder="Ex: 5000" value={newVehicule.capacite_poids} onChange={e => setNewVehicule(prev => ({ ...prev, capacite_poids: e.target.value }))} min="1" required />
                  </div>
                  <div className="col-6">
                    <label className="form-label fw-medium">Volume (m³)</label>
                    <input type="number" className="form-control" placeholder="Ex: 12" value={newVehicule.capacite_volume} onChange={e => setNewVehicule(prev => ({ ...prev, capacite_volume: e.target.value }))} min="0" step="0.1" />
                  </div>
                </div>
                <div className="mb-3">
                  <label className="form-label fw-medium">Localité du véhicule</label>
                  <input type="text" className="form-control" placeholder="Ex: Douala" value={newVehicule.localite_vehicule} onChange={e => setNewVehicule(prev => ({ ...prev, localite_vehicule: e.target.value }))} />
                </div>
              </div>
              <div className="modal-footer border-0">
                <button type="button" className="btn btn-light" data-bs-dismiss="modal">Annuler</button>
                <button type="submit" className="btn btn-dark fw-bold px-4">
                  <i className="bi bi-plus-circle me-2"></i>Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* MODALS PARTAGÉS */}
      <UserProfileModal user={user} lots={lots} />
      <LotDetailsModal lot={searchResultLot} user={user} onClose={() => setSearchResultLot(null)} />
      <TrajetDetailsModal
        trajet={selectedTrajet}
        user={user}
        onClose={() => setSelectedTrajet(null)}
        onOpenCandidature={openCandidatureModal}
        onConfirmLivraison={validerLivraison}
      />

      {/* MODAL NOTATION TRIANGULAIRE (OP-08 RS-08.3) */}
      {ratingTarget && (
        <div
          className="modal d-block"
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          style={{ backgroundColor: 'rgba(17, 24, 39, 0.55)', zIndex: 2060 }}
          onClick={(e) => { if (e.target === e.currentTarget && !ratingSubmitting) setRatingTarget(null); }}
        >
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '8px', overflow: 'hidden' }}>
              <div className="modal-header border-0 text-white" style={{ backgroundColor: '#1B4332' }}>
                <h5 className="modal-title fw-bold mb-0">
                  <i className="bi bi-star-fill me-2"></i>Noter {ratingTarget.prenom} {ratingTarget.nom}
                </h5>
                <button type="button" className="btn-close btn-close-white" disabled={ratingSubmitting} onClick={() => setRatingTarget(null)}></button>
              </div>
              <form onSubmit={submitTransportRating}>
                <div className="modal-body p-4 text-center">
                  <div className="text-muted small mb-3">{ratingTarget.roleLabel || ratingTarget.type_acteur}</div>
                  <div className="d-flex justify-content-center gap-2 mb-3">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        type="button"
                        key={n}
                        className="btn p-1"
                        style={{ color: n <= ratingNote ? '#A16207' : '#D1D5DB', fontSize: '2rem', background: 'none', border: 'none' }}
                        onClick={() => setRatingNote(n)}
                      >
                        <i className={`bi ${n <= ratingNote ? 'bi-star-fill' : 'bi-star'}`}></i>
                      </button>
                    ))}
                  </div>
                  <div className="text-start">
                    <label className="form-label small fw-semibold">Commentaire (optionnel)</label>
                    <textarea
                      className="form-control"
                      style={{ borderRadius: '5px' }}
                      rows={3}
                      maxLength={500}
                      placeholder="Qualité de la collaboration, ponctualité au chargement/déchargement…"
                      value={ratingComment}
                      onChange={(e) => setRatingComment(e.target.value)}
                    />
                  </div>
                </div>
                <div className="modal-footer border-top" style={{ backgroundColor: '#F5F6F4' }}>
                  <button type="button" className="btn btn-light btn-sm border fw-semibold" style={{ borderRadius: '5px' }} disabled={ratingSubmitting} onClick={() => setRatingTarget(null)}>
                    Annuler
                  </button>
                  <button type="submit" className="btn btn-sm text-white fw-semibold px-4" style={{ backgroundColor: '#1B4332', borderRadius: '5px' }} disabled={ratingSubmitting}>
                    {ratingSubmitting ? 'Envoi…' : 'Envoyer la note'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
      
    </div>
  );
};

export default TransporteurIndex;
