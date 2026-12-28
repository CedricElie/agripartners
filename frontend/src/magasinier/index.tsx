import React, { useState, useEffect } from 'react';
import UserProfileModal from '../shared/UserProfileModal';
import GlobalSearchBar from '../shared/GlobalSearchBar';
import LotDetailsModal from '../shared/LotDetailsModal';
import NetworkNavAlerts from '../shared/NetworkNavAlerts';

interface MagasinierIndexProps {
  user: any;
  onLogout: () => void;
  lots: any[];
  onRefresh: () => void;
}

const MagasinierIndex: React.FC<MagasinierIndexProps> = ({ user, onLogout, lots, onRefresh }) => {
  const [searchResultLot, setSearchResultLot] = useState<any | null>(null);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'entrepots' | 'stocks'>('dashboard');
  const [entrepots, setEntrepots] = useState<any[]>([]);
  const [notification, setNotification] = useState<{ msg: string; ok: boolean } | null>(null);

  // Form state for creating an entrepot
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [formNom, setFormNom] = useState('');
  const [formCapacite, setFormCapacite] = useState('');
  const [formAdresse, setFormAdresse] = useState('');

  const brandColor = '#1b4332'; // Forest Green (Unified Corporate Palette)

  const showNotif = (msg: string, ok = true) => {
    setNotification({ msg, ok });
    setTimeout(() => setNotification(null), 4000);
  };

  // Fetch entrepots
  const fetchEntrepots = () => {
    const token = localStorage.getItem('agp_token');
    if (!token) return;
    fetch('/api/entrepots/me', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(res => res.ok ? res.json() : [])
      .then(data => setEntrepots(Array.isArray(data) ? data : []))
      .catch(() => setEntrepots([]));
  };

  useEffect(() => {
    fetchEntrepots();
  }, []);

  // Create entrepot
  const createEntrepot = (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('agp_token');
    fetch('/api/entrepots', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({
        nom_entrepot: formNom,
        capacite_volume_total: parseFloat(formCapacite),
        adresse: formAdresse,
        localisation_latitude: 3.848 + Math.random() * 0.05,
        localisation_longitude: 11.502 + Math.random() * 0.05
      })
    })
      .then(async res => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur');
        return data;
      })
      .then(() => {
        showNotif('✅ Entrepôt créé avec succès !');
        setShowCreateForm(false);
        setFormNom('');
        setFormCapacite('');
        setFormAdresse('');
        fetchEntrepots();
      })
      .catch(err => showNotif(`❌ ${err.message}`, false));
  };

  // Delete entrepot
  const deleteEntrepot = (id: string) => {
    if (!confirm('Supprimer cet entrepôt et tous ses stocks ?')) return;
    const token = localStorage.getItem('agp_token');
    fetch(`/api/entrepots/${id}`, {
      method: 'DELETE',
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) }
    })
      .then(async res => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur');
        return data;
      })
      .then(() => { showNotif('🗑️ Entrepôt supprimé.'); fetchEntrepots(); })
      .catch(err => showNotif(`❌ ${err.message}`, false));
  };

  // Release a lot from entrepot
  const releaseLot = (entrepotId: string, lotId: string) => {
    if (!confirm('Confirmer la sortie de ce lot ?')) return;
    const token = localStorage.getItem('agp_token');
    fetch(`/api/entrepots/${entrepotId}/lots/${lotId}/sortie`, {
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
      .then(data => { showNotif(`📦 ${data.message}`); fetchEntrepots(); })
      .catch(err => showNotif(`❌ ${err.message}`, false));
  };

  // Store a lot (from available marketplace lots)
  const stockerLot = (entrepotId: string, lot: any) => {
    const qty = prompt(`Quantité à stocker (en kg) pour "${lot.variete}" :`, String(Math.floor(Number(lot.quantite_disponible))));
    if (!qty) return;
    const token = localStorage.getItem('agp_token');
    fetch(`/api/entrepots/${entrepotId}/stocker`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ id_lot: lot.id_lot, quantite_stockee_kg: parseInt(qty) })
    })
      .then(async res => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur');
        return data;
      })
      .then(data => { showNotif(`📥 ${data.message}`); fetchEntrepots(); onRefresh(); })
      .catch(err => showNotif(`❌ ${err.message}`, false));
  };

  // Dashboard stats
  const totalEntrepots = entrepots.length;
  const totalCapacite = entrepots.reduce((sum, e) => sum + Number(e.capacite_volume_total), 0);
  const totalDisponible = entrepots.reduce((sum, e) => sum + Number(e.capacite_volume_disponible), 0);
  const totalOccupe = totalCapacite - totalDisponible;
  const tauxOccupation = totalCapacite > 0 ? Math.round((totalOccupe / totalCapacite) * 100) : 0;
  const allStocks = entrepots.flatMap((e: any) => (e.lots || []).map((s: any) => ({ ...s, entrepot: e })));
  const activeStocks = allStocks.filter((s: any) => !s.date_sortie);

  return (
    <div className="min-vh-100 bg-light" style={{ fontFamily: "'Inter', sans-serif" }}>
      {/* NAVBAR */}
      <nav className="navbar navbar-expand-lg navbar-dark fixed-top shadow-sm" style={{ backgroundColor: '#1b4332' }}>
        <div className="container-fluid px-4">
          <a className="navbar-brand fw-bold d-flex align-items-center" href="#">
            <i className="bi bi-building text-warning fs-3 me-2"></i>
            AgriPartners — Magasinier
          </a>

          <div className="mx-auto" style={{ flex: 1, maxWidth: '400px' }}>
            <GlobalSearchBar lots={lots} onResultClick={(lot) => setSearchResultLot(lot)} />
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
              extraAlertsCount={activeStocks.length}
              extraAlertsLabel="lot(s) actuellement en stock"
            />

            <div className="text-white d-flex align-items-center" style={{ cursor: 'pointer' }} data-bs-toggle="modal" data-bs-target="#userProfileModal">
              <i className="bi bi-person-circle fs-4 me-2"></i>
              <span className="fw-medium">{user.prenom} {user.nom}</span>
              <span className="badge ms-2 rounded-pill" style={{ backgroundColor: brandColor }}>MAG</span>
            </div>

            <button className="btn btn-outline-light btn-sm ms-3 rounded-pill px-3" onClick={onLogout}>
              <i className="bi bi-box-arrow-right me-1"></i>Déconnexion
            </button>
          </div>
        </div>
      </nav>

      {/* NOTIFICATION */}
      {notification && (
        <div className={`alert ${notification.ok ? 'alert-success' : 'alert-danger'} position-fixed shadow-lg rounded-4`}
          style={{ top: '80px', right: '20px', zIndex: 9999, minWidth: '300px' }}>
          {notification.msg}
        </div>
      )}

      {/* MAIN CONTENT */}
      <div className="container-fluid px-4" style={{ paddingTop: '90px' }}>
        <div className="row g-4">

          {/* SIDEBAR NAV */}
          <div className="col-12">
            <div className="d-flex justify-content-between align-items-center mb-4">
              <div>
                <ul className="nav nav-pills">
                  <li className="nav-item">
                    <button className={`nav-link fw-bold ${activeTab === 'dashboard' ? 'active' : ''}`}
                      style={activeTab === 'dashboard' ? { backgroundColor: brandColor } : {}}
                      onClick={() => setActiveTab('dashboard')}>
                      <i className="bi bi-speedometer2 me-2"></i>Dashboard
                    </button>
                  </li>
                  <li className="nav-item ms-2">
                    <button className={`nav-link fw-bold ${activeTab === 'entrepots' ? 'active' : ''}`}
                      style={activeTab === 'entrepots' ? { backgroundColor: brandColor } : {}}
                      onClick={() => { setActiveTab('entrepots'); fetchEntrepots(); }}>
                      <i className="bi bi-building me-2"></i>Mes Entrepôts
                      {totalEntrepots > 0 && <span className="badge bg-light text-dark ms-2">{totalEntrepots}</span>}
                    </button>
                  </li>
                  <li className="nav-item ms-2">
                    <button className={`nav-link fw-bold ${activeTab === 'stocks' ? 'active' : ''}`}
                      style={activeTab === 'stocks' ? { backgroundColor: brandColor } : {}}
                      onClick={() => { setActiveTab('stocks'); fetchEntrepots(); }}>
                      <i className="bi bi-box-seam me-2"></i>Stocks en cours
                      {activeStocks.length > 0 && <span className="badge bg-warning text-dark ms-2">{activeStocks.length}</span>}
                    </button>
                  </li>
                </ul>
              </div>

              <div className="card border-0 shadow-sm px-4 py-2" style={{ borderRadius: '14px', borderLeft: `4px solid ${brandColor}` }}>
                <div className="text-muted" style={{ fontSize: '0.7rem' }}>📦 Taux d'occupation</div>
                <div className="fw-bold" style={{ color: brandColor }}>{tauxOccupation}% ({totalOccupe.toLocaleString()} / {totalCapacite.toLocaleString()} kg)</div>
              </div>
            </div>
          </div>

          {/* ================================================================ */}
          {/* TAB: DASHBOARD                                                   */}
          {/* ================================================================ */}
          {activeTab === 'dashboard' && (
            <div className="col-12">
              <h4 className="fw-bold mb-4"><i className="bi bi-speedometer2 me-2" style={{ color: brandColor }}></i>Tableau de Bord — WMS Light</h4>

              <div className="row g-3 mb-4">
                {[
                  { icon: 'bi-building', label: 'Entrepôts', value: totalEntrepots, color: '#78350f' },
                  { icon: 'bi-box-fill', label: 'Capacité totale', value: `${totalCapacite.toLocaleString()} kg`, color: brandColor },
                  { icon: 'bi-check-circle-fill', label: 'Disponible', value: `${totalDisponible.toLocaleString()} kg`, color: '#1b4332' },
                  { icon: 'bi-pie-chart-fill', label: 'Occupation', value: `${tauxOccupation}%`, color: tauxOccupation > 80 ? '#ef4444' : '#3b82f6' },
                  { icon: 'bi-archive-fill', label: 'Lots stockés', value: activeStocks.length, color: '#1f2937' },
                  { icon: 'bi-arrow-up-right-circle', label: 'Lots sortis', value: allStocks.filter((s: any) => s.date_sortie).length, color: '#6b7280' }
                ].map((stat, i) => (
                  <div className="col-md-4 col-lg-2" key={i}>
                    <div className="card border-0 shadow-sm rounded-4 p-3 text-center h-100">
                      <i className={`bi ${stat.icon} d-block mb-2`} style={{ fontSize: '1.8rem', color: stat.color }}></i>
                      <div className="fw-bold" style={{ fontSize: '1.4rem', color: stat.color }}>{stat.value}</div>
                      <div className="text-muted" style={{ fontSize: '0.75rem' }}>{stat.label}</div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Recent stocks */}
              {activeStocks.length > 0 && (
                <>
                  <h5 className="fw-bold mt-4 mb-3"><i className="bi bi-clock-history me-2"></i>Stocks actifs</h5>
                  <div className="table-responsive">
                    <table className="table table-hover bg-white rounded-4 shadow-sm overflow-hidden">
                      <thead style={{ backgroundColor: '#1f2937', color: '#fff' }}>
                        <tr>
                          <th>Lot (Variété)</th>
                          <th>Propriétaire</th>
                          <th>Entrepôt</th>
                          <th>Quantité</th>
                          <th>Date d'entrée</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeStocks.map((s: any, i: number) => (
                          <tr key={i}>
                            <td className="fw-bold">{s.lot?.variete || 'Lot'}</td>
                            <td>{s.lot?.proprietaire?.prenom} {s.lot?.proprietaire?.nom}</td>
                            <td><span className="badge bg-light text-dark">{s.entrepot?.nom_entrepot}</span></td>
                            <td className="fw-bold" style={{ color: brandColor }}>{s.quantite_stockee_kg} kg</td>
                            <td>{new Date(s.date_entree).toLocaleDateString('fr-FR')}</td>
                            <td>
                              <button className="btn btn-outline-danger btn-sm rounded-pill"
                                onClick={() => releaseLot(s.entrepot.id_entrepot, s.id_lot)}>
                                <i className="bi bi-box-arrow-up me-1"></i>Sortir
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB: MES ENTREPÔTS                                               */}
          {/* ================================================================ */}
          {activeTab === 'entrepots' && (
            <div className="col-12">
              <div className="d-flex justify-content-between align-items-center mb-4">
                <h4 className="fw-bold mb-0"><i className="bi bi-building me-2" style={{ color: brandColor }}></i>Mes Entrepôts</h4>
                <button className="btn fw-bold rounded-pill px-4" style={{ backgroundColor: brandColor, color: '#fff' }}
                  onClick={() => setShowCreateForm(!showCreateForm)}>
                  <i className={`bi ${showCreateForm ? 'bi-x-lg' : 'bi-plus-lg'} me-2`}></i>
                  {showCreateForm ? 'Annuler' : 'Nouvel Entrepôt'}
                </button>
              </div>

              {/* CREATE FORM */}
              {showCreateForm && (
                <div className="card border-0 shadow-sm rounded-4 p-4 mb-4" style={{ borderLeft: `4px solid ${brandColor}` }}>
                  <h5 className="fw-bold mb-3"><i className="bi bi-plus-circle me-2" style={{ color: brandColor }}></i>Créer un entrepôt</h5>
                  <form onSubmit={createEntrepot}>
                    <div className="row g-3">
                      <div className="col-md-4">
                        <label className="form-label fw-bold">Nom de l'entrepôt</label>
                        <input type="text" className="form-control rounded-3" value={formNom} onChange={e => setFormNom(e.target.value)}
                          placeholder="Ex: Entrepôt Central Yaoundé" required minLength={2} maxLength={150} />
                      </div>
                      <div className="col-md-4">
                        <label className="form-label fw-bold">Capacité totale (kg)</label>
                        <input type="number" className="form-control rounded-3" value={formCapacite} onChange={e => setFormCapacite(e.target.value)}
                          placeholder="Ex: 5000" required min={1} />
                      </div>
                      <div className="col-md-4">
                        <label className="form-label fw-bold">Adresse</label>
                        <input type="text" className="form-control rounded-3" value={formAdresse} onChange={e => setFormAdresse(e.target.value)}
                          placeholder="Ex: Zone industrielle Nsam, Yaoundé" maxLength={255} />
                      </div>
                    </div>
                    <button type="submit" className="btn fw-bold rounded-pill px-4 mt-3" style={{ backgroundColor: brandColor, color: '#fff' }}>
                      <i className="bi bi-check-lg me-2"></i>Créer l'entrepôt
                    </button>
                  </form>
                </div>
              )}

              {/* LIST */}
              {entrepots.length === 0 ? (
                <div className="card border-0 shadow-sm rounded-4 p-5 text-center bg-white">
                  <i className="bi bi-building d-block mb-3" style={{ fontSize: '3rem', color: brandColor }}></i>
                  <h5 className="fw-bold">Aucun entrepôt enregistré</h5>
                  <p className="text-muted">Cliquez sur "Nouvel Entrepôt" pour commencer à gérer vos espaces de stockage.</p>
                </div>
              ) : (
                <div className="row g-3">
                  {entrepots.map((e: any) => {
                    const cap = Number(e.capacite_volume_total);
                    const dispo = Number(e.capacite_volume_disponible);
                    const occupe = cap - dispo;
                    const pct = cap > 0 ? Math.round((occupe / cap) * 100) : 0;
                    const barColor = pct > 80 ? '#991b1b' : pct > 50 ? '#a16207' : '#1b4332';
                    const lotsStockes = (e.lots || []).filter((s: any) => !s.date_sortie);
                    return (
                      <div className="col-md-6 col-lg-4" key={e.id_entrepot}>
                        <div className="card border-0 shadow-sm rounded-4 h-100">
                          <div className="card-body">
                            <div className="d-flex justify-content-between align-items-start mb-2">
                              <h5 className="fw-bold mb-0"><i className="bi bi-building me-2" style={{ color: brandColor }}></i>{e.nom_entrepot}</h5>
                              <button className="btn btn-outline-danger btn-sm rounded-pill" onClick={() => deleteEntrepot(e.id_entrepot)}>
                                <i className="bi bi-trash"></i>
                              </button>
                            </div>
                            <div className="small text-muted mb-2"><i className="bi bi-geo-alt me-1"></i>{e.adresse || 'Adresse non renseignée'}</div>

                            {/* Capacity bar */}
                            <div className="mb-2">
                              <div className="d-flex justify-content-between small mb-1">
                                <span>Occupation : <strong>{pct}%</strong></span>
                                <span>{occupe.toLocaleString()} / {cap.toLocaleString()} kg</span>
                              </div>
                              <div className="progress" style={{ height: '8px', borderRadius: '4px' }}>
                                <div className="progress-bar" role="progressbar" style={{ width: `${pct}%`, backgroundColor: barColor, borderRadius: '4px' }}></div>
                              </div>
                            </div>

                            {/* Lots in stock */}
                            {lotsStockes.length > 0 && (
                              <div className="mt-3">
                                <div className="small fw-bold mb-1"><i className="bi bi-box-seam me-1"></i>{lotsStockes.length} lot(s) stocké(s)</div>
                                {lotsStockes.slice(0, 3).map((s: any, idx: number) => (
                                  <div key={idx} className="d-flex justify-content-between align-items-center bg-light rounded-3 p-2 mb-1 small">
                                    <span><strong>{s.lot?.variete || '?'}</strong> — {s.quantite_stockee_kg} kg</span>
                                    <button className="btn btn-outline-warning btn-sm rounded-pill px-2 py-0" style={{ fontSize: '0.7rem' }}
                                      onClick={() => releaseLot(e.id_entrepot, s.id_lot)}>
                                      <i className="bi bi-box-arrow-up me-1"></i>Sortir
                                    </button>
                                  </div>
                                ))}
                                {lotsStockes.length > 3 && <div className="text-muted small">...et {lotsStockes.length - 3} de plus</div>}
                              </div>
                            )}
                          </div>

                          {/* Footer: Store a lot from marketplace */}
                          <div className="card-footer bg-white border-0 p-3 pt-0">
                            {lots.filter((l: any) => l.statut_lot !== 'Archivé' && l.statut_lot !== 'Vendu').length > 0 && dispo > 0 && (
                              <div className="dropdown">
                                <button className="btn btn-sm w-100 rounded-pill fw-bold dropdown-toggle" style={{ backgroundColor: brandColor, color: '#fff' }}
                                  data-bs-toggle="dropdown">
                                  <i className="bi bi-box-arrow-in-down me-1"></i>Stocker un lot
                                </button>
                                <ul className="dropdown-menu shadow rounded-3 w-100" style={{ maxHeight: '200px', overflowY: 'auto' }}>
                                  {lots.filter((l: any) => l.statut_lot !== 'Archivé' && l.statut_lot !== 'Vendu').slice(0, 10).map((lot: any) => (
                                    <li key={lot.id_lot}>
                                      <button className="dropdown-item small" onClick={() => stockerLot(e.id_entrepot, lot)}>
                                        <strong>{lot.variete}</strong> — {Number(lot.quantite_disponible)} {lot.unite_mesure}
                                      </button>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB: STOCKS EN COURS                                             */}
          {/* ================================================================ */}
          {activeTab === 'stocks' && (
            <div className="col-12">
              <h4 className="fw-bold mb-4"><i className="bi bi-box-seam me-2" style={{ color: brandColor }}></i>Inventaire des Stocks</h4>

              {activeStocks.length === 0 ? (
                <div className="card border-0 shadow-sm rounded-4 p-5 text-center bg-white">
                  <i className="bi bi-inbox d-block mb-3" style={{ fontSize: '3rem', color: brandColor }}></i>
                  <h5 className="fw-bold">Aucun stock actif</h5>
                  <p className="text-muted">Allez dans l'onglet "Mes Entrepôts" pour stocker des lots.</p>
                </div>
              ) : (
                <div className="row g-3">
                  {activeStocks.map((s: any, i: number) => {
                    const photo = s.lot?.photos?.[0]?.chemin_url;
                    const daysStored = Math.floor((Date.now() - new Date(s.date_entree).getTime()) / (1000 * 60 * 60 * 24));
                    const alertLevel = daysStored > 30 ? 'danger' : daysStored > 14 ? 'warning' : 'success';
                    return (
                      <div className="col-md-6 col-lg-4" key={i}>
                        <div className="card border-0 shadow-sm rounded-4 h-100 overflow-hidden">
                          {photo && <img src={photo} className="card-img-top" alt="" style={{ height: '120px', objectFit: 'cover' }} />}
                          <div className="card-body">
                            <div className="d-flex justify-content-between align-items-start mb-2">
                              <h6 className="fw-bold mb-0">{s.lot?.variete || 'Lot'}</h6>
                              <span className={`badge bg-${alertLevel} rounded-pill`}>
                                {daysStored}j en stock
                              </span>
                            </div>
                            <div className="small text-muted mb-1">
                              <i className="bi bi-building me-1"></i>Entrepôt: <strong>{s.entrepot?.nom_entrepot}</strong>
                            </div>
                            <div className="small text-muted mb-1">
                              <i className="bi bi-person me-1"></i>Propriétaire: {s.lot?.proprietaire?.prenom} {s.lot?.proprietaire?.nom}
                            </div>
                            <div className="fw-bold mt-2" style={{ color: brandColor }}>
                              📦 {s.quantite_stockee_kg} kg stockés
                            </div>
                            <div className="small text-muted">
                              <i className="bi bi-calendar me-1"></i>Entrée: {new Date(s.date_entree).toLocaleDateString('fr-FR')}
                            </div>
                            {daysStored > 14 && (
                              <div className={`alert alert-${alertLevel} small mt-2 mb-0 py-1 px-2 rounded-3`}>
                                <i className="bi bi-exclamation-triangle me-1"></i>
                                {daysStored > 30 ? 'Alerte : stock ancien (>30j) — vérifier la péremption' : 'Attention : stock en cours depuis >14j'}
                              </div>
                            )}
                          </div>
                          <div className="card-footer bg-white border-0 p-3 pt-0">
                            <button className="btn btn-outline-danger btn-sm w-100 rounded-pill fw-bold"
                              onClick={() => releaseLot(s.entrepot.id_entrepot, s.id_lot)}>
                              <i className="bi bi-box-arrow-up me-1"></i>Sortir de l'entrepôt
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

        </div>
      </div>

      {/* MODALS */}
      <UserProfileModal user={user} lots={lots} />
      <LotDetailsModal lot={searchResultLot} user={user} onClose={() => setSearchResultLot(null)} />
    </div>
  );
};

export default MagasinierIndex;
