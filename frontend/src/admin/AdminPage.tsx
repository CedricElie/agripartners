import React, { useState, useEffect } from 'react';

interface AdminPageProps {
  user: any;
  onLogout: () => void;
  onBack: () => void;
}

type Tab = 'users' | 'lots' | 'commandes' | 'articles';

const AdminPage: React.FC<AdminPageProps> = ({ user, onLogout, onBack }) => {
  const [activeTab, setActiveTab] = useState<Tab>('users');
  const [users, setUsers] = useState<any[]>([]);
  const [lots, setLots] = useState<any[]>([]);
  const [commandes, setCommandes] = useState<any[]>([]);
  const [articles, setArticles] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [notification, setNotification] = useState<{ msg: string; ok: boolean } | null>(null);
  const [editingUser, setEditingUser] = useState<any | null>(null);
  const [editingCmd, setEditingCmd] = useState<any | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const token = localStorage.getItem('agp_token');
  const authHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };

  const showNotif = (msg: string, ok = true) => {
    setNotification({ msg, ok });
    setTimeout(() => setNotification(null), 4000);
  };

  // =====================================================================
  // DATA FETCHERS
  // =====================================================================
  const fetchUsers = () => {
    setLoading(true);
    fetch('/api/admin/users', { headers: authHeaders })
      .then(r => r.ok ? r.json() : Promise.reject(r))
      .then(d => { setUsers(d); setLoading(false); })
      .catch(() => { showNotif('❌ Erreur chargement utilisateurs', false); setLoading(false); });
  };
  const fetchLots = () => {
    setLoading(true);
    fetch('/api/admin/lots', { headers: authHeaders })
      .then(r => r.ok ? r.json() : Promise.reject(r))
      .then(d => { setLots(d); setLoading(false); })
      .catch(() => { showNotif('❌ Erreur chargement lots', false); setLoading(false); });
  };
  const fetchCommandes = () => {
    setLoading(true);
    fetch('/api/admin/commandes', { headers: authHeaders })
      .then(r => r.ok ? r.json() : Promise.reject(r))
      .then(d => { setCommandes(d); setLoading(false); })
      .catch(() => { showNotif('❌ Erreur chargement commandes', false); setLoading(false); });
  };
  const fetchArticles = () => {
    setLoading(true);
    fetch('/api/admin/articles', { headers: authHeaders })
      .then(r => r.ok ? r.json() : Promise.reject(r))
      .then(d => { setArticles(d); setLoading(false); })
      .catch(() => { showNotif('❌ Erreur chargement articles', false); setLoading(false); });
  };

  const fetchForTab = (tab: Tab) => {
    setSearchTerm('');
    setFilterType('');
    if (tab === 'users') fetchUsers();
    else if (tab === 'lots') fetchLots();
    else if (tab === 'commandes') fetchCommandes();
    else fetchArticles();
  };

  useEffect(() => { fetchUsers(); }, []);

  // =====================================================================
  // CRUD HANDLERS
  // =====================================================================
  const deleteUser = (id: string, name: string) => {
    if (!confirm(`Supprimer l'utilisateur "${name}" ? Irréversible.`)) return;
    fetch(`/api/admin/users/${id}`, { method: 'DELETE', headers: authHeaders })
      .then(r => r.ok ? r.json() : r.json().then(d => Promise.reject(d)))
      .then(() => { showNotif('🗑️ Utilisateur supprimé.'); fetchUsers(); })
      .catch((e: any) => showNotif(`❌ ${e?.error || 'Erreur'}`, false));
  };
  const deactivateUser = (u: any) => {
    const newStatus = u.statut_compte === 'Actif' ? 'Suspendu' : 'Actif';
    if (!confirm(`${newStatus === 'Suspendu' ? 'Désactiver' : 'Réactiver'} "${u.prenom} ${u.nom}" ?`)) return;
    fetch(`/api/admin/users/${u.id_utilisateur}`, {
      method: 'PUT', headers: authHeaders, body: JSON.stringify({ statut_compte: newStatus })
    })
      .then(r => r.ok ? r.json() : r.json().then(d => Promise.reject(d)))
      .then(() => { showNotif(`✅ Compte ${newStatus === 'Suspendu' ? 'désactivé' : 'réactivé'}.`); fetchUsers(); })
      .catch((e: any) => showNotif(`❌ ${e?.error || 'Erreur'}`, false));
  };
  const saveUser = () => {
    if (!editingUser) return;
    fetch(`/api/admin/users/${editingUser.id_utilisateur}`, {
      method: 'PUT', headers: authHeaders,
      body: JSON.stringify({
        nom: editingUser.nom, prenom: editingUser.prenom, email: editingUser.email,
        telephone: editingUser.telephone, type_acteur: editingUser.type_acteur,
        statut_compte: editingUser.statut_compte, localite: editingUser.localite || ''
      })
    })
      .then(r => r.ok ? r.json() : r.json().then(d => Promise.reject(d)))
      .then(() => { showNotif('✅ Utilisateur mis à jour.'); setEditingUser(null); fetchUsers(); })
      .catch((e: any) => showNotif(`❌ ${e?.error || 'Erreur'}`, false));
  };

  const deleteLot = (id: string, v: string) => {
    if (!confirm(`Supprimer le lot "${v}" ?`)) return;
    fetch(`/api/admin/lots/${id}`, { method: 'DELETE', headers: authHeaders })
      .then(r => r.ok ? r.json() : r.json().then(d => Promise.reject(d)))
      .then(() => { showNotif('🗑️ Lot supprimé.'); fetchLots(); })
      .catch((e: any) => showNotif(`❌ ${e?.error || 'Erreur'}`, false));
  };

  const deleteCommande = (id: string) => {
    if (!confirm('Supprimer cette commande ?')) return;
    fetch(`/api/admin/commandes/${id}`, { method: 'DELETE', headers: authHeaders })
      .then(r => r.ok ? r.json() : r.json().then(d => Promise.reject(d)))
      .then(() => { showNotif('🗑️ Commande supprimée.'); fetchCommandes(); })
      .catch((e: any) => showNotif(`❌ ${e?.error || 'Erreur'}`, false));
  };
  const saveCommande = () => {
    if (!editingCmd) return;
    fetch(`/api/admin/commandes/${editingCmd.id_commande}`, {
      method: 'PUT', headers: authHeaders,
      body: JSON.stringify({ statut_commande: editingCmd.statut_commande })
    })
      .then(r => r.ok ? r.json() : r.json().then(d => Promise.reject(d)))
      .then(() => { showNotif('✅ Commande mise à jour.'); setEditingCmd(null); fetchCommandes(); })
      .catch((e: any) => showNotif(`❌ ${e?.error || 'Erreur'}`, false));
  };

  const deleteArticle = (id: string, t: string) => {
    if (!confirm(`Supprimer l'article "${t}" ?`)) return;
    fetch(`/api/admin/articles/${id}`, { method: 'DELETE', headers: authHeaders })
      .then(r => r.ok ? r.json() : r.json().then(d => Promise.reject(d)))
      .then(() => { showNotif('🗑️ Article supprimé.'); fetchArticles(); })
      .catch((e: any) => showNotif(`❌ ${e?.error || 'Erreur'}`, false));
  };

  // =====================================================================
  // FILTERS
  // =====================================================================
  const actorTypes = [...new Set(users.map(u => u.type_acteur))].sort();
  const filteredUsers = users.filter(u => {
    const m = !searchTerm || `${u.nom} ${u.prenom} ${u.nom_utilisateur} ${u.email}`.toLowerCase().includes(searchTerm.toLowerCase());
    const t = !filterType || u.type_acteur === filterType;
    return m && t;
  });
  const filteredLots = lots.filter(l => !searchTerm || `${l.variete} ${l.categorie_produit} ${l.proprietaire?.nom}`.toLowerCase().includes(searchTerm.toLowerCase()));
  const filteredCommandes = commandes.filter(c => !searchTerm || `${c.acheteur?.nom} ${c.acheteur?.prenom} ${c.statut_commande}`.toLowerCase().includes(searchTerm.toLowerCase()));
  const filteredArticles = articles.filter(a => !searchTerm || `${a.titre} ${a.auteur?.nom}`.toLowerCase().includes(searchTerm.toLowerCase()));

  const currentCount = activeTab === 'users' ? filteredUsers.length : activeTab === 'lots' ? filteredLots.length : activeTab === 'commandes' ? filteredCommandes.length : filteredArticles.length;
  const totalCount = activeTab === 'users' ? users.length : activeTab === 'lots' ? lots.length : activeTab === 'commandes' ? commandes.length : articles.length;

  const typeColors: Record<string, string> = {
    'Agriculteur': '#16a34a', 'Grossiste': '#2563eb', 'Détaillant': '#dc2626',
    'Magasinier': '#d97706', 'Transformateur': '#7c3aed', 'Transporteur': '#0d9488',
    'Consommateur': '#0891b2', 'Expert': '#ca8a04', 'Coopérative': '#9333ea',
    'Boutique': '#e11d48', 'Banque': '#475569', 'Prestataire': '#64748b',
    'Propriétaire': '#1e40af', 'Enthousiaste': '#a855f7'
  };

  // =====================================================================
  // MENU CONFIG
  // =====================================================================
  const menuItems: { key: Tab; icon: string; label: string; count: number; color: string }[] = [
    { key: 'users', icon: 'bi-people-fill', label: 'Utilisateurs', count: users.length, color: '#6366f1' },
    { key: 'lots', icon: 'bi-box-seam-fill', label: 'Produits / Lots', count: lots.length, color: '#10b981' },
    { key: 'commandes', icon: 'bi-cart-fill', label: 'Commandes', count: commandes.length, color: '#f59e0b' },
    { key: 'articles', icon: 'bi-journal-richtext', label: 'Articles Blog', count: articles.length, color: '#ec4899' },
  ];

  const activeMenu = menuItems.find(m => m.key === activeTab)!;

  // =====================================================================
  // RENDER
  // =====================================================================
  return (
    <div style={{ display: 'flex', minHeight: '100vh', fontFamily: "'Inter', sans-serif", backgroundColor: '#f1f5f9' }}>

      {/* ================ SIDEBAR ================ */}
      <aside style={{
        width: sidebarCollapsed ? '70px' : '260px',
        backgroundColor: '#0f172a',
        color: '#e2e8f0',
        display: 'flex', flexDirection: 'column',
        transition: 'width 0.3s ease',
        position: 'fixed', top: 0, left: 0, bottom: 0, zIndex: 100,
        overflow: 'hidden'
      }}>
        {/* Header */}
        <div style={{ padding: sidebarCollapsed ? '20px 10px' : '24px 20px', borderBottom: '1px solid #1e293b', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          {!sidebarCollapsed && (
            <div>
              <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <i className="bi bi-shield-lock-fill" style={{ color: '#6366f1' }}></i>
                Admin Panel
              </div>
              <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '4px' }}>AgriPartners</div>
            </div>
          )}
          <button onClick={() => setSidebarCollapsed(!sidebarCollapsed)} style={{
            background: 'none', border: 'none', color: '#94a3b8', fontSize: '1.2rem', cursor: 'pointer', padding: '4px'
          }}>
            <i className={`bi ${sidebarCollapsed ? 'bi-chevron-right' : 'bi-chevron-left'}`}></i>
          </button>
        </div>

        {/* Menu Items */}
        <nav style={{ flex: 1, padding: '12px 8px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {menuItems.map(item => {
            const isActive = activeTab === item.key;
            return (
              <button key={item.key} onClick={() => { setActiveTab(item.key); fetchForTab(item.key); }}
                style={{
                  display: 'flex', alignItems: 'center', gap: sidebarCollapsed ? '0' : '12px',
                  justifyContent: sidebarCollapsed ? 'center' : 'flex-start',
                  padding: sidebarCollapsed ? '14px' : '12px 16px',
                  borderRadius: '10px', border: 'none', cursor: 'pointer', width: '100%',
                  backgroundColor: isActive ? `${item.color}20` : 'transparent',
                  color: isActive ? item.color : '#94a3b8',
                  fontWeight: isActive ? 700 : 500, fontSize: '0.9rem',
                  transition: 'all 0.2s ease',
                  position: 'relative'
                }}
                onMouseEnter={e => { if (!isActive) (e.target as any).style.backgroundColor = '#1e293b'; }}
                onMouseLeave={e => { if (!isActive) (e.target as any).style.backgroundColor = 'transparent'; }}
                title={sidebarCollapsed ? item.label : ''}
              >
                {isActive && <div style={{ position: 'absolute', left: 0, top: '50%', transform: 'translateY(-50%)', width: '3px', height: '24px', backgroundColor: item.color, borderRadius: '0 3px 3px 0' }}></div>}
                <i className={`bi ${item.icon}`} style={{ fontSize: '1.15rem' }}></i>
                {!sidebarCollapsed && <span>{item.label}</span>}
                {!sidebarCollapsed && item.count > 0 && (
                  <span style={{ marginLeft: 'auto', backgroundColor: isActive ? item.color : '#334155', color: '#fff', fontSize: '0.7rem', padding: '2px 8px', borderRadius: '20px', fontWeight: 600 }}>
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Footer */}
        <div style={{ padding: sidebarCollapsed ? '12px 8px' : '16px 16px', borderTop: '1px solid #1e293b' }}>
          {!sidebarCollapsed && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
              <div style={{ width: '36px', height: '36px', borderRadius: '10px', backgroundColor: '#6366f120', color: '#6366f1', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.8rem' }}>
                {user.prenom?.[0]}{user.nom?.[0]}
              </div>
              <div>
                <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#fff' }}>{user.prenom} {user.nom}</div>
                <div style={{ fontSize: '0.65rem', color: '#64748b' }}>Super Administrateur</div>
              </div>
            </div>
          )}
          <div style={{ display: 'flex', gap: '6px' }}>
            <button onClick={onBack} style={{
              flex: 1, padding: '8px', borderRadius: '8px', border: 'none',
              backgroundColor: '#1e293b', color: '#94a3b8', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 500
            }} title="Retour">
              <i className="bi bi-arrow-left me-1"></i>{!sidebarCollapsed && 'Retour'}
            </button>
            <button onClick={onLogout} style={{
              flex: 1, padding: '8px', borderRadius: '8px', border: 'none',
              backgroundColor: '#7f1d1d', color: '#fca5a5', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 500
            }} title="Déconnexion">
              <i className="bi bi-box-arrow-right me-1"></i>{!sidebarCollapsed && 'Quitter'}
            </button>
          </div>
        </div>
      </aside>

      {/* ================ MAIN CONTENT ================ */}
      <main style={{ flex: 1, marginLeft: sidebarCollapsed ? '70px' : '260px', transition: 'margin-left 0.3s ease', padding: '24px 32px' }}>

        {/* NOTIFICATION */}
        {notification && (
          <div className={`alert ${notification.ok ? 'alert-success' : 'alert-danger'} shadow-lg rounded-4`}
            style={{ position: 'fixed', top: '20px', right: '20px', zIndex: 9999, minWidth: '300px' }}>
            {notification.msg}
          </div>
        )}

        {/* PAGE HEADER */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
          <div>
            <h4 style={{ margin: 0, fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '10px' }}>
              <i className={`bi ${activeMenu.icon}`} style={{ color: activeMenu.color }}></i>
              {activeMenu.label}
            </h4>
            <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: '#64748b' }}>
              Gestion complète — modification, suppression, désactivation
            </p>
          </div>
          <button onClick={() => fetchForTab(activeTab)} className="btn btn-sm rounded-pill px-3" style={{ backgroundColor: `${activeMenu.color}15`, color: activeMenu.color, fontWeight: 600, border: `1px solid ${activeMenu.color}30` }}>
            <i className="bi bi-arrow-clockwise me-1"></i>Actualiser
          </button>
        </div>

        {/* SEARCH BAR */}
        <div style={{ display: 'flex', gap: '12px', marginBottom: '20px', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: 1, maxWidth: '400px' }}>
            <i className="bi bi-search" style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}></i>
            <input type="text" placeholder="Rechercher..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)}
              style={{ width: '100%', padding: '10px 14px 10px 40px', borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '0.9rem', outline: 'none', backgroundColor: '#fff' }} />
          </div>
          {activeTab === 'users' && (
            <select value={filterType} onChange={e => setFilterType(e.target.value)}
              style={{ padding: '10px 14px', borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '0.85rem', backgroundColor: '#fff', minWidth: '170px' }}>
              <option value="">Tous les types</option>
              {actorTypes.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          )}
          <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
            <i className="bi bi-funnel me-1"></i>{currentCount} / {totalCount}
          </div>
        </div>

        {/* LOADING */}
        {loading && (
          <div style={{ textAlign: 'center', padding: '60px 0' }}>
            <div className="spinner-border" style={{ color: activeMenu.color }} role="status"></div>
            <p style={{ color: '#94a3b8', marginTop: '12px' }}>Chargement...</p>
          </div>
        )}

        {/* ============================================================== */}
        {/* USERS TABLE                                                     */}
        {/* ============================================================== */}
        {activeTab === 'users' && !loading && (
          <div className="card border-0 shadow-sm rounded-4 overflow-hidden">
            <div className="table-responsive">
              <table className="table table-hover mb-0 align-middle" style={{ fontSize: '0.88rem' }}>
                <thead style={{ backgroundColor: '#0f172a', color: '#e2e8f0' }}>
                  <tr>
                    <th className="px-3" style={{ width: '22%' }}>Utilisateur</th>
                    <th>Email / Tél</th>
                    <th>Type</th>
                    <th>Statut</th>
                    <th>Activité</th>
                    <th>Inscription</th>
                    <th className="text-center" style={{ width: '180px' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u: any) => (
                    <tr key={u.id_utilisateur}>
                      <td className="px-3">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <div style={{ width: '38px', height: '38px', borderRadius: '10px', backgroundColor: `${typeColors[u.type_acteur] || '#6b7280'}15`, color: typeColors[u.type_acteur] || '#6b7280', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.75rem' }}>
                            {u.prenom?.[0]}{u.nom?.[0]}
                          </div>
                          <div>
                            <div style={{ fontWeight: 600 }}>{u.prenom} {u.nom}</div>
                            <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>@{u.nom_utilisateur}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div style={{ fontSize: '0.82rem' }}>{u.email}</div>
                        <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>{u.telephone}</div>
                      </td>
                      <td><span className="badge rounded-pill" style={{ backgroundColor: typeColors[u.type_acteur] || '#6b7280' }}>{u.type_acteur}</span></td>
                      <td>
                        <span className={`badge rounded-pill ${u.statut_compte === 'Actif' ? 'bg-success' : u.statut_compte === 'Incomplet' ? 'bg-warning text-dark' : u.statut_compte === 'Suspendu' ? 'bg-danger' : 'bg-secondary'}`}>
                          {u.statut_compte}
                        </span>
                      </td>
                      <td>
                        <span className="badge bg-light text-dark me-1" style={{ fontSize: '0.7rem' }}>{u._count?.lots || 0} lots</span>
                        <span className="badge bg-light text-dark" style={{ fontSize: '0.7rem' }}>{u._count?.bids || 0} bids</span>
                      </td>
                      <td style={{ fontSize: '0.82rem', color: '#64748b' }}>{new Date(u.date_inscription).toLocaleDateString('fr-FR')}</td>
                      <td className="text-center">
                        <div style={{ display: 'flex', gap: '4px', justifyContent: 'center' }}>
                          <button className="btn btn-sm rounded-pill px-2" style={{ backgroundColor: '#6366f115', color: '#6366f1', border: '1px solid #6366f130' }} title="Modifier" onClick={() => setEditingUser({ ...u })}>
                            <i className="bi bi-pencil"></i>
                          </button>
                          <button className="btn btn-sm rounded-pill px-2" style={{ backgroundColor: u.statut_compte === 'Actif' ? '#f59e0b15' : '#10b98115', color: u.statut_compte === 'Actif' ? '#f59e0b' : '#10b981', border: `1px solid ${u.statut_compte === 'Actif' ? '#f59e0b30' : '#10b98130'}` }} title={u.statut_compte === 'Actif' ? 'Désactiver' : 'Réactiver'} onClick={() => deactivateUser(u)}>
                            <i className={`bi ${u.statut_compte === 'Actif' ? 'bi-pause-circle' : 'bi-play-circle'}`}></i>
                          </button>
                          <button className="btn btn-sm rounded-pill px-2" style={{ backgroundColor: '#ef444415', color: '#ef4444', border: '1px solid #ef444430' }} title="Supprimer" onClick={() => deleteUser(u.id_utilisateur, `${u.prenom} ${u.nom}`)}>
                            <i className="bi bi-trash"></i>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filteredUsers.length === 0 && <div style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}><i className="bi bi-inbox" style={{ fontSize: '2rem' }}></i><p>Aucun utilisateur trouvé</p></div>}
          </div>
        )}

        {/* ============================================================== */}
        {/* LOTS TABLE                                                      */}
        {/* ============================================================== */}
        {activeTab === 'lots' && !loading && (
          <div className="card border-0 shadow-sm rounded-4 overflow-hidden">
            <div className="table-responsive">
              <table className="table table-hover mb-0 align-middle" style={{ fontSize: '0.88rem' }}>
                <thead style={{ backgroundColor: '#064e3b', color: '#d1fae5' }}>
                  <tr>
                    <th className="px-3">Produit</th>
                    <th>Variété</th>
                    <th>Quantité</th>
                    <th>Prix</th>
                    <th>Propriétaire</th>
                    <th>Statut</th>
                    <th>Récolte</th>
                    <th className="text-center" style={{ width: '120px' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLots.map((l: any) => {
                    const photo = l.photos?.[0]?.chemin_url;
                    return (
                      <tr key={l.id_lot}>
                        <td className="px-3">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            {photo ? <img src={photo} alt="" style={{ width: '38px', height: '38px', borderRadius: '8px', objectFit: 'cover' }} /> : <div style={{ width: '38px', height: '38px', borderRadius: '8px', backgroundColor: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><i className="bi bi-image text-muted"></i></div>}
                            <span style={{ fontWeight: 600 }}>{l.categorie_produit}</span>
                          </div>
                        </td>
                        <td style={{ fontWeight: 600 }}>{l.variete}</td>
                        <td>{Number(l.quantite_disponible).toLocaleString()} {l.unite_mesure}</td>
                        <td style={{ fontWeight: 600, color: '#10b981' }}>{Number(l.prix_unitaire).toLocaleString()} {l.devise}</td>
                        <td style={{ fontSize: '0.82rem' }}>{l.proprietaire?.prenom} {l.proprietaire?.nom}</td>
                        <td><span className={`badge rounded-pill ${l.statut_lot === 'Disponible' ? 'bg-success' : l.statut_lot === 'Vendu' ? 'bg-primary' : 'bg-secondary'}`}>{l.statut_lot}</span></td>
                        <td style={{ fontSize: '0.82rem', color: '#64748b' }}>{l.date_recolte ? new Date(l.date_recolte).toLocaleDateString('fr-FR') : '—'}</td>
                        <td className="text-center">
                          <button className="btn btn-sm rounded-pill px-2" style={{ backgroundColor: '#ef444415', color: '#ef4444', border: '1px solid #ef444430' }} onClick={() => deleteLot(l.id_lot, l.variete)}>
                            <i className="bi bi-trash"></i>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {filteredLots.length === 0 && <div style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}><i className="bi bi-inbox" style={{ fontSize: '2rem' }}></i><p>Aucun lot trouvé</p></div>}
          </div>
        )}

        {/* ============================================================== */}
        {/* COMMANDES TABLE                                                 */}
        {/* ============================================================== */}
        {activeTab === 'commandes' && !loading && (
          <div className="card border-0 shadow-sm rounded-4 overflow-hidden">
            <div className="table-responsive">
              <table className="table table-hover mb-0 align-middle" style={{ fontSize: '0.88rem' }}>
                <thead style={{ backgroundColor: '#78350f', color: '#fef3c7' }}>
                  <tr>
                    <th className="px-3">ID Commande</th>
                    <th>Acheteur</th>
                    <th>Produits</th>
                    <th>Montant</th>
                    <th>Statut</th>
                    <th>Transaction</th>
                    <th>Date</th>
                    <th className="text-center" style={{ width: '150px' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCommandes.map((c: any) => {
                    const statusColor = c.statut_commande === 'Livrée & Payée' ? 'bg-success' : c.statut_commande === 'Initiée' ? 'bg-info' : c.statut_commande === 'Annulée' ? 'bg-danger' : 'bg-warning text-dark';
                    return (
                      <tr key={c.id_commande}>
                        <td className="px-3" style={{ fontFamily: 'monospace', fontSize: '0.75rem', color: '#64748b' }}>{c.id_commande.substring(0, 8)}...</td>
                        <td>
                          <div style={{ fontWeight: 600 }}>{c.acheteur?.prenom} {c.acheteur?.nom}</div>
                          <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>{c.acheteur?.type_acteur}</div>
                        </td>
                        <td>
                          {(c.compositions || []).map((comp: any, i: number) => (
                            <span key={i} className="badge bg-light text-dark me-1" style={{ fontSize: '0.7rem' }}>
                              {comp.lot?.variete || '?'} ({Number(comp.quantite_commandee)} u.)
                            </span>
                          ))}
                        </td>
                        <td style={{ fontWeight: 700, color: '#f59e0b' }}>{Number(c.montant_total).toLocaleString()} {c.devise}</td>
                        <td><span className={`badge rounded-pill ${statusColor}`}>{c.statut_commande}</span></td>
                        <td>
                          {c.transaction ? (
                            <span className={`badge rounded-pill ${c.transaction.statut_transaction === 'Complété' ? 'bg-success' : 'bg-secondary'}`}>{c.transaction.statut_transaction}</span>
                          ) : <span className="text-muted" style={{ fontSize: '0.75rem' }}>—</span>}
                        </td>
                        <td style={{ fontSize: '0.82rem', color: '#64748b' }}>{new Date(c.date_creation).toLocaleDateString('fr-FR')}</td>
                        <td className="text-center">
                          <div style={{ display: 'flex', gap: '4px', justifyContent: 'center' }}>
                            <button className="btn btn-sm rounded-pill px-2" style={{ backgroundColor: '#6366f115', color: '#6366f1', border: '1px solid #6366f130' }} title="Modifier statut" onClick={() => setEditingCmd({ ...c })}>
                              <i className="bi bi-pencil"></i>
                            </button>
                            <button className="btn btn-sm rounded-pill px-2" style={{ backgroundColor: '#ef444415', color: '#ef4444', border: '1px solid #ef444430' }} title="Supprimer" onClick={() => deleteCommande(c.id_commande)}>
                              <i className="bi bi-trash"></i>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {filteredCommandes.length === 0 && <div style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}><i className="bi bi-inbox" style={{ fontSize: '2rem' }}></i><p>Aucune commande trouvée</p></div>}
          </div>
        )}

        {/* ============================================================== */}
        {/* ARTICLES TABLE                                                  */}
        {/* ============================================================== */}
        {activeTab === 'articles' && !loading && (
          <div className="card border-0 shadow-sm rounded-4 overflow-hidden">
            <div className="table-responsive">
              <table className="table table-hover mb-0 align-middle" style={{ fontSize: '0.88rem' }}>
                <thead style={{ backgroundColor: '#831843', color: '#fce7f3' }}>
                  <tr>
                    <th className="px-3">Titre</th>
                    <th>Auteur</th>
                    <th>Catégorie</th>
                    <th>Statut</th>
                    <th>Publication</th>
                    <th className="text-center" style={{ width: '120px' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredArticles.map((a: any) => (
                    <tr key={a.id_article}>
                      <td className="px-3" style={{ fontWeight: 600, maxWidth: '280px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.titre}</td>
                      <td>
                        <div style={{ fontWeight: 500 }}>{a.auteur?.prenom} {a.auteur?.nom}</div>
                        <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>{a.auteur?.type_acteur}</div>
                      </td>
                      <td><span className="badge bg-light text-dark">{a.categorie || '—'}</span></td>
                      <td><span className={`badge rounded-pill ${a.statut_article === 'Publié' ? 'bg-success' : 'bg-warning text-dark'}`}>{a.statut_article}</span></td>
                      <td style={{ fontSize: '0.82rem', color: '#64748b' }}>{a.date_publication ? new Date(a.date_publication).toLocaleDateString('fr-FR') : '—'}</td>
                      <td className="text-center">
                        <button className="btn btn-sm rounded-pill px-2" style={{ backgroundColor: '#ef444415', color: '#ef4444', border: '1px solid #ef444430' }} onClick={() => deleteArticle(a.id_article, a.titre)}>
                          <i className="bi bi-trash"></i>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filteredArticles.length === 0 && <div style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}><i className="bi bi-inbox" style={{ fontSize: '2rem' }}></i><p>Aucun article trouvé</p></div>}
          </div>
        )}
      </main>

      {/* ================ EDIT USER MODAL ================ */}
      {editingUser && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ backgroundColor: '#fff', borderRadius: '20px', maxWidth: '650px', width: '90%', boxShadow: '0 20px 60px rgba(0,0,0,0.3)', overflow: 'hidden' }}>
            <div style={{ backgroundColor: '#0f172a', padding: '20px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h5 style={{ margin: 0, color: '#fff', fontWeight: 700 }}><i className="bi bi-pencil-square me-2" style={{ color: '#6366f1' }}></i>Modifier l'utilisateur</h5>
              <button onClick={() => setEditingUser(null)} style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '1.3rem', cursor: 'pointer' }}><i className="bi bi-x-lg"></i></button>
            </div>
            <div style={{ padding: '24px' }}>
              <div className="row g-3">
                <div className="col-6"><label className="form-label fw-bold small">Prénom</label><input className="form-control rounded-3" value={editingUser.prenom} onChange={e => setEditingUser({ ...editingUser, prenom: e.target.value })} /></div>
                <div className="col-6"><label className="form-label fw-bold small">Nom</label><input className="form-control rounded-3" value={editingUser.nom} onChange={e => setEditingUser({ ...editingUser, nom: e.target.value })} /></div>
                <div className="col-6"><label className="form-label fw-bold small">Email</label><input className="form-control rounded-3" value={editingUser.email} onChange={e => setEditingUser({ ...editingUser, email: e.target.value })} /></div>
                <div className="col-6"><label className="form-label fw-bold small">Téléphone</label><input className="form-control rounded-3" value={editingUser.telephone} onChange={e => setEditingUser({ ...editingUser, telephone: e.target.value })} /></div>
                <div className="col-4">
                  <label className="form-label fw-bold small">Type</label>
                  <select className="form-select rounded-3" value={editingUser.type_acteur} onChange={e => setEditingUser({ ...editingUser, type_acteur: e.target.value })}>
                    {['Agriculteur','Coopérative','Grossiste','Détaillant','Magasinier','Transformateur','Consommateur','Transporteur','Expert','Boutique','Banque','Prestataire','Propriétaire','Enthousiaste'].map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div className="col-4">
                  <label className="form-label fw-bold small">Statut</label>
                  <select className="form-select rounded-3" value={editingUser.statut_compte} onChange={e => setEditingUser({ ...editingUser, statut_compte: e.target.value })}>
                    {['Actif','Incomplet','Suspendu','Banni'].map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div className="col-4"><label className="form-label fw-bold small">Localité</label><input className="form-control rounded-3" value={editingUser.localite || ''} onChange={e => setEditingUser({ ...editingUser, localite: e.target.value })} /></div>
              </div>
            </div>
            <div style={{ padding: '16px 24px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button className="btn btn-outline-secondary rounded-pill" onClick={() => setEditingUser(null)}>Annuler</button>
              <button className="btn rounded-pill px-4 fw-bold text-white" style={{ backgroundColor: '#6366f1' }} onClick={saveUser}><i className="bi bi-check-lg me-2"></i>Enregistrer</button>
            </div>
          </div>
        </div>
      )}

      {/* ================ EDIT COMMANDE MODAL ================ */}
      {editingCmd && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ backgroundColor: '#fff', borderRadius: '20px', maxWidth: '450px', width: '90%', boxShadow: '0 20px 60px rgba(0,0,0,0.3)', overflow: 'hidden' }}>
            <div style={{ backgroundColor: '#78350f', padding: '20px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h5 style={{ margin: 0, color: '#fff', fontWeight: 700 }}><i className="bi bi-pencil-square me-2" style={{ color: '#fbbf24' }}></i>Modifier la commande</h5>
              <button onClick={() => setEditingCmd(null)} style={{ background: 'none', border: 'none', color: '#fde68a', fontSize: '1.3rem', cursor: 'pointer' }}><i className="bi bi-x-lg"></i></button>
            </div>
            <div style={{ padding: '24px' }}>
              <div className="mb-3">
                <div className="small text-muted mb-1">Acheteur : <strong>{editingCmd.acheteur?.prenom} {editingCmd.acheteur?.nom}</strong></div>
                <div className="small text-muted mb-3">Montant : <strong style={{ color: '#f59e0b' }}>{Number(editingCmd.montant_total).toLocaleString()} {editingCmd.devise}</strong></div>
                <label className="form-label fw-bold">Statut de la commande</label>
                <select className="form-select rounded-3" value={editingCmd.statut_commande} onChange={e => setEditingCmd({ ...editingCmd, statut_commande: e.target.value })}>
                  {['Initiée','En cours','Confirmé par le vendeur','Confirmé par l\'acheteur','Livrée & Payée','Annulée'].map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>
            <div style={{ padding: '16px 24px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button className="btn btn-outline-secondary rounded-pill" onClick={() => setEditingCmd(null)}>Annuler</button>
              <button className="btn rounded-pill px-4 fw-bold text-white" style={{ backgroundColor: '#f59e0b' }} onClick={saveCommande}><i className="bi bi-check-lg me-2"></i>Enregistrer</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPage;
