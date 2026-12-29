import React, { useState, useEffect, useCallback } from 'react';
import UserProfileModal from '../shared/UserProfileModal';
import NetworkNavAlerts from '../shared/NetworkNavAlerts';

// ============================================================================
// COOPERATIVE GOVERNANCE CONSOLE (REAL POSTGRESQL CRUD — ZERO MOCKS / ZERO PAYMENT)
// - Create cooperatives by picking existing platform users (ROG-15)
// - Consent-based invitations & join requests + role management
// - Maker-checker approval queue for cooperative lots, volume apports, & activities (ROG-16)
// ============================================================================

interface CooperativeIndexProps {
  user: any;
  onLogout: () => void;
  lots: any[];
  onRefresh: () => void;
  onBack?: () => void;
}

type CoopTab = 'lots' | 'members' | 'apports' | 'activities';

const ACTIVITY_LABELS: Record<string, string> = {
  Annonce: 'Annonce',
  Transport_Groupe: 'Transport Groupé',
  Besoin_Intrants: 'Besoin Intrants',
  Reunion: 'Réunion',
};

const CooperativeIndex: React.FC<CooperativeIndexProps> = ({ user, onLogout, lots, onRefresh, onBack }) => {
  const [banner, setBanner] = useState<{ text: string; ok: boolean } | null>(null);

  // Cooperatives lists
  const [myMemberships, setMyMemberships] = useState<any[]>([]);
  const [myInvitations, setMyInvitations] = useState<any[]>([]);
  const [allCoops, setAllCoops] = useState<any[]>([]);
  const [coopSearch, setCoopSearch] = useState('');

  // Selected cooperative detail
  const [selectedCoopId, setSelectedCoopId] = useState<string | null>(null);
  const [detail, setDetail] = useState<any | null>(null);
  const [activeTab, setActiveTab] = useState<CoopTab>('lots');

  // Create cooperative form (picking existing platform users)
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newLocation, setNewLocation] = useState(user?.localite || '');
  const [newFiliere, setNewFiliere] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [existingUsers, setExistingUsers] = useState<any[]>([]);
  const [selectedInitialUsers, setSelectedInitialUsers] = useState<any[]>([]);

  // Invite additional existing user into selected cooperative (autocomplete only)
  const [inviteUserQuery, setInviteUserQuery] = useState('');
  const [inviteUserResults, setInviteUserResults] = useState<any[]>([]);
  const [selectedInviteUser, setSelectedInviteUser] = useState<any | null>(null);
  const [inviteRole, setInviteRole] = useState<'Membre' | 'Gestionnaire' | 'Admin'>('Membre');

  // Submit lot under cooperative (modal matching Producteur publishLotModal)
  const [lotVariete, setLotVariete] = useState('');
  const [lotDateRecolte, setLotDateRecolte] = useState('');
  const [lotQuantite, setLotQuantite] = useState('');
  const [lotUnite, setLotUnite] = useState('Kg');
  const [lotType, setLotType] = useState<'Agricole' | 'Gros' | 'Détail'>('Agricole');
  const [lotPrix, setLotPrix] = useState('');
  const [lotDevise, setLotDevise] = useState<'FCFA' | 'EUR' | 'USD'>('FCFA');
  const [lotDesc, setLotDesc] = useState('');
  const [lotPhotos, setLotPhotos] = useState<string[]>([]);
  const [lotVenteDetail, setLotVenteDetail] = useState(false);
  const [submittingLot, setSubmittingLot] = useState(false);

  // Reject reason inline drafts
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});

  // Declare volume contribution (apport_membre)
  const [apportLotId, setApportLotId] = useState('');
  const [apportQty, setApportQty] = useState('');
  const [apportUnit, setApportUnit] = useState('Kg');
  const [apportNotes, setApportNotes] = useState('');

  // Propose cooperative activity
  const [actType, setActType] = useState<'Annonce' | 'Transport_Groupe' | 'Besoin_Intrants' | 'Reunion'>('Annonce');
  const [actTitle, setActTitle] = useState('');
  const [actDesc, setActDesc] = useState('');
  const [actDate, setActDate] = useState('');

  // TODO(security): Migrate platform-wide Bearer JWT from localStorage to HttpOnly/Secure/SameSite cookies + CSRF tokens.
  const getAuthHeaders = (): HeadersInit => {
    const token = localStorage.getItem('agp_token');
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const notify = useCallback((text: string, ok = true) => {
    setBanner({ text, ok });
    setTimeout(() => {
      setBanner((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  }, []);

  const loadCooperatives = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (coopSearch.trim()) params.set('q', coopSearch.trim());
      const [meRes, allRes] = await Promise.all([
        fetch('/api/cooperatives/me', { headers: getAuthHeaders() }),
        fetch(`/api/cooperatives?${params.toString()}`, { headers: getAuthHeaders() }),
      ]);
      if (meRes.ok) {
        const me = await meRes.json();
        setMyMemberships(me.memberships || []);
        setMyInvitations(me.invitations || []);
        setSelectedCoopId((prev) => prev || me.memberships?.[0]?.id_cooperative || null);
      }
      if (allRes.ok) {
        setAllCoops(await allRes.json());
      }
    } catch {
      notify('Erreur de chargement des coopératives.', false);
    }
  }, [coopSearch, notify]);

  const loadDetail = useCallback(async (coopId: string) => {
    try {
      const res = await fetch(`/api/cooperatives/${coopId}`, { headers: getAuthHeaders() });
      if (!res.ok) return;
      const data = await res.json();
      setDetail(data);
    } catch {
      // silent
    }
  }, []);

  const searchExistingUsers = useCallback(async (query: string, target: 'create' | 'invite') => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      if (target === 'create') setExistingUsers([]);
      else setInviteUserResults([]);
      return;
    }
    try {
      const params = new URLSearchParams({ q: trimmed });
      const res = await fetch(`/api/cooperatives/users-search?${params.toString()}`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) return;
      const list = await res.json();
      if (target === 'create') setExistingUsers(list);
      else setInviteUserResults(list);
    } catch {
      // silent
    }
  }, []);

  useEffect(() => {
    loadCooperatives();
  }, []);

  useEffect(() => {
    if (selectedCoopId) {
      loadDetail(selectedCoopId);
    } else {
      setDetail(null);
    }
  }, [selectedCoopId, loadDetail]);

  const addInitialMember = (u: any) => {
    setSelectedInitialUsers((prev) =>
      prev.some((m) => m.id_utilisateur === u.id_utilisateur) ? prev : [...prev, u]
    );
    setUserSearchQuery('');
    setExistingUsers([]);
  };

  const removeInitialMember = (uid: string) => {
    setSelectedInitialUsers((prev) => prev.filter((m) => m.id_utilisateur !== uid));
  };

  // ==========================================================================
  // ACTIONS
  // ==========================================================================
  const handleCreateCoop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newLocation.trim()) return;
    try {
      const res = await fetch('/api/cooperatives', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          nom_cooperative: newName.trim(),
          localisation_siege: newLocation.trim(),
          filiere_principale: newFiliere.trim() || null,
          description: newDesc.trim() || null,
          initial_member_ids: selectedInitialUsers.map((u) => u.id_utilisateur),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Création impossible');
      notify(
        selectedInitialUsers.length > 0
          ? `Coopérative "${data.nom_cooperative}" créée et ${selectedInitialUsers.length} invitation(s) envoyée(s).`
          : `Coopérative "${data.nom_cooperative}" créée.`
      );
      setShowCreateForm(false);
      setNewName('');
      setNewFiliere('');
      setNewDesc('');
      setSelectedInitialUsers([]);
      setUserSearchQuery('');
      setExistingUsers([]);
      await loadCooperatives();
      setSelectedCoopId(data.id_cooperative);
    } catch (err: any) {
      notify(err.message || 'Erreur lors de la création.', false);
    }
  };

  const handleRespondInvitation = async (coopId: string, action: 'Accepter' | 'Refuser') => {
    try {
      const res = await fetch(`/api/cooperatives/${coopId}/membership/respond`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      notify(action === 'Accepter' ? 'Vous avez rejoint la coopérative.' : 'Invitation refusée.');
      await loadCooperatives();
      if (action === 'Accepter') setSelectedCoopId(coopId);
    } catch (err: any) {
      notify(err.message || 'Action impossible.', false);
    }
  };

  const handleRequestJoin = async (coopId: string) => {
    try {
      const res = await fetch(`/api/cooperatives/${coopId}/request-join`, {
        method: 'POST',
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      notify("Demande d'adhésion envoyée à l'administration.");
      loadCooperatives();
    } catch (err: any) {
      notify(err.message || 'Erreur.', false);
    }
  };

  const handleInviteMember = async (targetUserId: string) => {
    if (!selectedCoopId) return;
    try {
      const res = await fetch(`/api/cooperatives/${selectedCoopId}/invite`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ id_utilisateur: targetUserId, role_coop: inviteRole }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      notify("Invitation envoyée à l'utilisateur (consentement requis — ROG-15).");
      setInviteUserQuery('');
      setInviteUserResults([]);
      setSelectedInviteUser(null);
      loadDetail(selectedCoopId);
    } catch (err: any) {
      notify(err.message || 'Invitation impossible.', false);
    }
  };

  const handleUpdateMember = async (memberId: string, payload: { role_coop?: string; statut_adhesion?: string }) => {
    if (!selectedCoopId) return;
    try {
      const res = await fetch(`/api/cooperatives/${selectedCoopId}/members/${memberId}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      notify('Membre mis à jour.');
      loadDetail(selectedCoopId);
      loadCooperatives();
    } catch (err: any) {
      notify(err.message || 'Modification impossible.', false);
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    if (!selectedCoopId) return;
    try {
      const res = await fetch(`/api/cooperatives/${selectedCoopId}/members/${memberId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      notify('Membre retiré.');
      if (memberId === user.id_utilisateur) {
        setSelectedCoopId(null);
      } else {
        loadDetail(selectedCoopId);
      }
      loadCooperatives();
    } catch (err: any) {
      notify(err.message || 'Suppression impossible.', false);
    }
  };

  const handleLotPhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 5);
    const allowedTypes = new Set(['image/png', 'image/jpeg', 'image/webp']);
    const validFiles = files.filter((f) => allowedTypes.has(f.type) && f.size <= 2 * 1024 * 1024);
    if (validFiles.length !== files.length) {
      notify('Seules les images PNG, JPEG ou WebP de moins de 2 Mo sont acceptées.', false);
    }
    if (validFiles.length === 0) {
      setLotPhotos([]);
      return;
    }
    Promise.all(
      validFiles.map(
        (file) =>
          new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(new Error('Lecture image impossible'));
            reader.readAsDataURL(file);
          })
      )
    )
      .then((urls) => setLotPhotos(urls))
      .catch(() => notify('Impossible de lire les photos sélectionnées.', false));
  };

  const handleSubmitCoopLot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCoopId || !lotVariete.trim() || !lotQuantite || !lotPrix) return;
    setSubmittingLot(true);
    try {
      const res = await fetch(`/api/cooperatives/${selectedCoopId}/lots`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          variete: lotVariete.trim(),
          date_recolte: lotDateRecolte || null,
          quantite_disponible: parseFloat(lotQuantite),
          unite_mesure: lotUnite.trim() || 'Kg',
          prix_unitaire: parseFloat(lotPrix),
          devise: lotDevise,
          type_lot: lotType,
          description: lotDesc.trim() || null,
          vente_au_detail: lotVenteDetail,
          photos: lotPhotos,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      notify(
        data.statut_validation_coop === 'Approuvé'
          ? 'Lot coopératif approuvé et publié sur la marketplace.'
          : "Lot soumis à validation de l'administration coopérative (ROG-16)."
      );
      setLotVariete('');
      setLotDateRecolte('');
      setLotQuantite('');
      setLotUnite('Kg');
      setLotType('Agricole');
      setLotPrix('');
      setLotDesc('');
      setLotPhotos([]);
      setLotVenteDetail(false);
      const modalEl = document.getElementById('publishCoopLotModal');
      const bs = (window as any).bootstrap;
      if (modalEl && bs) {
        const inst = bs.Modal.getInstance(modalEl);
        if (inst) inst.hide();
      }
      loadDetail(selectedCoopId);
      onRefresh();
    } catch (err: any) {
      notify(err.message || 'Soumission impossible.', false);
    } finally {
      setSubmittingLot(false);
    }
  };

  const handleValidateLot = async (lotId: string, action: 'Approuver' | 'Rejeter') => {
    if (!selectedCoopId) return;
    try {
      const res = await fetch(`/api/cooperatives/${selectedCoopId}/lots/${lotId}/validate`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          action,
          motif_rejet: action === 'Rejeter' ? (rejectReasons[lotId] || null) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      notify(action === 'Approuver' ? 'Lot approuvé et diffusé sur le marché.' : 'Lot rejeté.');
      loadDetail(selectedCoopId);
      loadCooperatives();
      onRefresh();
    } catch (err: any) {
      notify(err.message || 'Validation impossible.', false);
    }
  };

  const handleSubmitApport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCoopId || !apportLotId || !apportQty) return;
    try {
      const res = await fetch(`/api/cooperatives/${selectedCoopId}/lots/${apportLotId}/apports`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          quantite_apportee: parseFloat(apportQty),
          unite_mesure: apportUnit.trim() || 'Kg',
          notes: apportNotes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      notify('Apport de volume enregistré.');
      setApportQty('');
      setApportNotes('');
      loadDetail(selectedCoopId);
    } catch (err: any) {
      notify(err.message || 'Erreur.', false);
    }
  };

  const handleValidateApport = async (apportId: string, action: 'Valider' | 'Rejeter') => {
    if (!selectedCoopId) return;
    try {
      const res = await fetch(`/api/cooperatives/${selectedCoopId}/apports/${apportId}/validate`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ action }),
      });
      if (!res.ok) throw new Error('Erreur');
      notify(action === 'Valider' ? 'Apport validé.' : 'Apport rejeté.');
      loadDetail(selectedCoopId);
    } catch {
      notify('Action impossible.', false);
    }
  };

  const handleSubmitActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCoopId || !actTitle.trim() || !actDesc.trim()) return;
    try {
      const res = await fetch(`/api/cooperatives/${selectedCoopId}/activities`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          type_activite: actType,
          titre: actTitle.trim(),
          description: actDesc.trim(),
          date_prevue: actDate || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      notify(
        data.statut_validation === 'Approuvé'
          ? 'Activité publiée.'
          : "Activité soumise à l'approbation de l'administration (ROG-16)."
      );
      setActTitle('');
      setActDesc('');
      setActDate('');
      loadDetail(selectedCoopId);
    } catch (err: any) {
      notify(err.message || 'Erreur.', false);
    }
  };

  const handleValidateActivity = async (activityId: string, action: 'Approuver' | 'Rejeter') => {
    if (!selectedCoopId) return;
    try {
      const res = await fetch(`/api/cooperatives/${selectedCoopId}/activities/${activityId}/validate`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          action,
          motif_rejet: action === 'Rejeter' ? (rejectReasons[activityId] || null) : null,
        }),
      });
      if (!res.ok) throw new Error('Erreur');
      notify(action === 'Approuver' ? 'Activité approuvée.' : 'Activité rejetée.');
      loadDetail(selectedCoopId);
    } catch {
      notify('Action impossible.', false);
    }
  };

  const isManager = Boolean(detail?.is_manager);
  const isActiveMember = detail?.mon_adhesion?.statut_adhesion === 'Actif' || user?.is_admin === true;
  const isProducer = user?.type_acteur === 'Agriculteur' || user?.type_acteur === 'Producteur';

  const pendingLotsCount = (detail?.lots || []).filter((l: any) => l.statut_validation_coop === 'En attente').length;
  const pendingJoinCount = (detail?.members || []).filter((m: any) => m.statut_adhesion === 'Demande').length;
  const pendingApportsCount = (detail?.apports || []).filter((a: any) => a.statut_validation === 'En attente').length;
  const pendingActivitiesCount = (detail?.activities || []).filter((a: any) => a.statut_validation === 'En attente').length;

  return (
    <div className="min-vh-100 bg-light">
      {/* NAVBAR */}
      <nav className="navbar navbar-expand-lg navbar-dark fixed-top">
        <div className="container-fluid px-4">
          {onBack && (
            <button type="button" className="btn btn-outline-light btn-sm me-3" onClick={onBack}>
              <i className="bi bi-arrow-left me-1"></i> Tableau de bord
            </button>
          )}
          <span className="navbar-brand fw-semibold d-flex align-items-center mb-0">
            <i className="bi bi-diagram-3 me-2"></i>
            AgriPartners — Coopératives
          </span>

          <div className="d-flex align-items-center ms-auto">
            <a href="/network" className="btn btn-light btn-sm me-3 d-flex align-items-center">
              <i className="bi bi-people-fill me-1"></i> Réseau B2B
            </a>

            <NetworkNavAlerts />

            <div
              className="text-white me-3 d-flex align-items-center"
              style={{ cursor: 'pointer' }}
              data-bs-toggle="modal"
              data-bs-target="#userProfileModal"
            >
              <i className="bi bi-person-circle fs-5 me-2"></i>
              <span className="fw-medium small">{user.prenom} {user.nom}</span>
            </div>

            <button type="button" onClick={onLogout} className="btn btn-outline-light btn-sm">
              <i className="bi bi-box-arrow-right me-1"></i> Déconnexion
            </button>
          </div>
        </div>
      </nav>

      {/* MAIN CONTENT */}
      <div className="container-fluid px-lg-5" style={{ paddingTop: '86px', paddingBottom: '50px', maxWidth: '1400px' }}>
        {banner && (
          <div className={`alert ${banner.ok ? 'alert-success' : 'alert-danger'} d-flex justify-content-between align-items-center`}>
            <span>{banner.text}</span>
            <button type="button" className="btn-close" onClick={() => setBanner(null)} aria-label="Fermer"></button>
          </div>
        )}

        {/* PENDING INVITATIONS BANNER */}
        {myInvitations.length > 0 && (
          <div className="card mb-4 border-start border-4" style={{ borderLeftColor: '#1b4332' }}>
            <div className="card-body">
              <h6 className="fw-bold mb-3">
                <i className="bi bi-envelope-check text-success me-2"></i>
                Invitations coopératives en attente ({myInvitations.length})
              </h6>
              <div className="row g-2">
                {myInvitations.map((inv) => (
                  <div className="col-md-6" key={inv.id_cooperative}>
                    <div className="border rounded p-3 bg-light d-flex justify-content-between align-items-center">
                      <div className="small">
                        <strong>{inv.nom_cooperative}</strong>
                        <span className="badge bg-light text-dark border ms-2">Rôle : {inv.role_coop}</span>
                        <div className="text-muted">
                          {inv.localisation_siege}
                          {inv.inviteur ? ` • Invité par ${inv.inviteur.prenom} ${inv.inviteur.nom}` : ''}
                        </div>
                      </div>
                      <div className="d-flex gap-2">
                        <button
                          type="button"
                          className="btn btn-sm btn-success"
                          onClick={() => handleRespondInvitation(inv.id_cooperative, 'Accepter')}
                        >
                          Accepter
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-secondary"
                          onClick={() => handleRespondInvitation(inv.id_cooperative, 'Refuser')}
                        >
                          Refuser
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="row g-4">
          {/* LEFT SIDEBAR: MY COOPERATIVES & DIRECTORY */}
          <div className="col-lg-4">
            <div className="card mb-3">
              <div className="card-body">
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <h6 className="fw-bold mb-0">Mes Coopératives ({myMemberships.length})</h6>
                  <button
                    type="button"
                    className="btn btn-sm btn-success"
                    onClick={() => setShowCreateForm((v) => !v)}
                  >
                    <i className="bi bi-plus-lg me-1"></i> Nouvelle
                  </button>
                </div>

                {/* CREATE COOPERATIVE FORM (PICK EXISTING PLATFORM USERS) */}
                {showCreateForm && (
                  <form onSubmit={handleCreateCoop} className="border rounded p-3 mb-3 bg-light">
                    <h6 className="fw-bold small mb-2">Créer une coopérative</h6>
                    <div className="mb-2">
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="Nom légal de la coopérative *"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        required
                      />
                    </div>
                    <div className="row g-2 mb-2">
                      <div className="col-6">
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          placeholder="Siège / Ville *"
                          value={newLocation}
                          onChange={(e) => setNewLocation(e.target.value)}
                          required
                        />
                      </div>
                      <div className="col-6">
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          placeholder="Filière (ex: Cacao)"
                          value={newFiliere}
                          onChange={(e) => setNewFiliere(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="mb-2">
                      <textarea
                        className="form-control form-control-sm"
                        rows={2}
                        placeholder="Présentation de la coopérative..."
                        value={newDesc}
                        onChange={(e) => setNewDesc(e.target.value)}
                      />
                    </div>

                    {/* Pick initial members via autocomplete search (ROG-15) */}
                    <div className="mb-2 position-relative">
                      <label className="form-label small fw-bold mb-1">
                        Inviter des utilisateurs existants ({selectedInitialUsers.length})
                      </label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="Tapez un nom ou pseudo (2 car. min)..."
                        value={userSearchQuery}
                        onChange={(e) => {
                          setUserSearchQuery(e.target.value);
                          searchExistingUsers(e.target.value, 'create');
                        }}
                      />
                      {userSearchQuery.trim().length >= 2 && (
                        <div className="list-group position-absolute w-100 shadow-sm mt-1" style={{ zIndex: 50, maxHeight: '160px', overflowY: 'auto' }}>
                          {existingUsers.length === 0 ? (
                            <div className="list-group-item small text-muted py-1">Aucun utilisateur correspondant.</div>
                          ) : (
                            existingUsers.map((u) => (
                              <button
                                type="button"
                                key={u.id_utilisateur}
                                className="list-group-item list-group-item-action py-1 px-2 small d-flex justify-content-between align-items-center"
                                onClick={() => addInitialMember(u)}
                              >
                                <span><strong>{u.prenom} {u.nom}</strong> <span className="text-muted">(@{u.nom_utilisateur})</span></span>
                                <span className="badge bg-light text-dark border">{u.type_acteur}</span>
                              </button>
                            ))
                          )}
                        </div>
                      )}
                      {selectedInitialUsers.length > 0 && (
                        <div className="d-flex flex-wrap gap-1 mt-2">
                          {selectedInitialUsers.map((u) => (
                            <span key={u.id_utilisateur} className="badge bg-success-subtle d-inline-flex align-items-center gap-1 py-1 px-2">
                              {u.prenom} {u.nom}
                              <button
                                type="button"
                                className="btn-close"
                                style={{ fontSize: '0.55rem' }}
                                aria-label="Retirer"
                                onClick={() => removeInitialMember(u.id_utilisateur)}
                              ></button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <button type="submit" className="btn btn-sm btn-success w-100">
                      Créer & Envoyer les invitations
                    </button>
                  </form>
                )}

                {myMemberships.length === 0 ? (
                  <p className="small text-muted mb-0">
                    Vous n'êtes encore membre actif d'aucune coopérative. Créez-en une ou demandez à rejoindre ci-dessous.
                  </p>
                ) : (
                  <div className="d-flex flex-column gap-2">
                    {myMemberships.map((m) => {
                      const totalPending =
                        (m.pending_admin?.lots || 0) +
                        (m.pending_admin?.apports || 0) +
                        (m.pending_admin?.activities || 0) +
                        (m.pending_admin?.joinRequests || 0);
                      return (
                        <div
                          key={m.id_cooperative}
                          className={`border rounded p-3 ${selectedCoopId === m.id_cooperative ? 'border-success bg-success-subtle' : 'bg-white'}`}
                          style={{ cursor: 'pointer' }}
                          onClick={() => setSelectedCoopId(m.id_cooperative)}
                        >
                          <div className="d-flex justify-content-between align-items-start">
                            <strong className="small">{m.nom_cooperative}</strong>
                            <span className="badge bg-dark text-white">{m.role_coop}</span>
                          </div>
                          <div className="small text-muted">
                            {m.localisation_siege}{m.filiere_principale ? ` • ${m.filiere_principale}` : ''}
                          </div>
                          <div className="small text-muted mt-1 d-flex justify-content-between">
                            <span>{m.membres_actifs} membre(s) • {m.lots_approuves} lot(s)</span>
                            {totalPending > 0 && <span className="badge bg-warning">{totalPending} à valider</span>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* DIRECTORY OF ALL COOPERATIVES TO DISCOVER / REQUEST JOIN */}
            <div className="card">
              <div className="card-body">
                <h6 className="fw-bold mb-2">Annuaire des Coopératives</h6>
                <form
                  className="d-flex gap-2 mb-3"
                  onSubmit={(e) => { e.preventDefault(); loadCooperatives(); }}
                >
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    placeholder="Rechercher par nom, filière, ville..."
                    value={coopSearch}
                    onChange={(e) => setCoopSearch(e.target.value)}
                  />
                  <button type="submit" className="btn btn-sm btn-outline-secondary">
                    <i className="bi bi-search"></i>
                  </button>
                </form>

                {allCoops.length === 0 ? (
                  <p className="small text-muted mb-0">Aucune coopérative enregistrée.</p>
                ) : (
                  <div className="d-flex flex-column gap-2">
                    {allCoops.map((c) => (
                      <div key={c.id_cooperative} className="border rounded p-2 d-flex justify-content-between align-items-center bg-white">
                        <div
                          className="small overflow-hidden me-2"
                          style={{ cursor: 'pointer' }}
                          onClick={() => setSelectedCoopId(c.id_cooperative)}
                        >
                          <div className="fw-semibold text-truncate">{c.nom_cooperative}</div>
                          <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                            {c.localisation_siege} • {c.membres_actifs} membre(s)
                          </div>
                        </div>
                        {c.mon_adhesion?.statut_adhesion === 'Actif' ? (
                          <span className="badge bg-success-subtle">Membre</span>
                        ) : c.mon_adhesion?.statut_adhesion === 'Demande' ? (
                          <span className="badge bg-warning">Demandé</span>
                        ) : c.mon_adhesion?.statut_adhesion === 'Invité' ? (
                          <button
                            type="button"
                            className="btn btn-sm btn-success"
                            onClick={() => handleRespondInvitation(c.id_cooperative, 'Accepter')}
                          >
                            Accepter
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-success"
                            onClick={() => handleRequestJoin(c.id_cooperative)}
                          >
                            Demander
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* RIGHT WORKSPACE: SELECTED COOPERATIVE GOVERNANCE */}
          <div className="col-lg-8">
            {!detail ? (
              <div className="card p-5 text-center text-muted">
                <i className="bi bi-diagram-3 fs-1 mb-2"></i>
                <p className="mb-0">
                  Sélectionnez une coopérative à gauche ou créez-en une nouvelle en invitant des utilisateurs existants de la plateforme.
                </p>
              </div>
            ) : (
              <div className="card">
                {/* Header */}
                <div className="card-header bg-white py-3 border-bottom">
                  <div className="d-flex flex-wrap justify-content-between align-items-start gap-2">
                    <div>
                      <h5 className="fw-bold mb-1">{detail.cooperative.nom_cooperative}</h5>
                      <div className="small text-muted">
                        <i className="bi bi-geo-alt me-1"></i>{detail.cooperative.localisation_siege}
                        {detail.cooperative.filiere_principale && (
                          <span className="badge bg-light text-dark border ms-2">{detail.cooperative.filiere_principale}</span>
                        )}
                        {detail.mon_adhesion && (
                          <span className="badge bg-success-subtle ms-2">
                            Mon rôle : {detail.mon_adhesion.role_coop} ({detail.mon_adhesion.statut_adhesion})
                          </span>
                        )}
                      </div>
                      {detail.cooperative.description && (
                        <p className="small text-secondary mt-2 mb-0">{detail.cooperative.description}</p>
                      )}
                    </div>
                    {isActiveMember && (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger"
                        onClick={() => handleRemoveMember(user.id_utilisateur)}
                      >
                        Quitter
                      </button>
                    )}
                  </div>

                  {/* Governance Tabs */}
                  <div className="d-flex flex-wrap gap-2 mt-3 pt-2 border-top">
                    <button
                      type="button"
                      className={`btn btn-sm ${activeTab === 'lots' ? 'btn-success' : 'btn-outline-secondary'}`}
                      onClick={() => setActiveTab('lots')}
                    >
                      Lots & Publications ({detail.lots.length})
                      {isManager && pendingLotsCount > 0 && <span className="badge bg-warning ms-1">{pendingLotsCount}</span>}
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${activeTab === 'members' ? 'btn-success' : 'btn-outline-secondary'}`}
                      onClick={() => setActiveTab('members')}
                    >
                      Membres ({detail.members.length})
                      {isManager && pendingJoinCount > 0 && <span className="badge bg-warning ms-1">{pendingJoinCount}</span>}
                    </button>
                    {isActiveMember && (
                      <>
                        <button
                          type="button"
                          className={`btn btn-sm ${activeTab === 'apports' ? 'btn-success' : 'btn-outline-secondary'}`}
                          onClick={() => setActiveTab('apports')}
                        >
                          Apports de Volumes ({detail.apports.length})
                          {isManager && pendingApportsCount > 0 && <span className="badge bg-warning ms-1">{pendingApportsCount}</span>}
                        </button>
                        <button
                          type="button"
                          className={`btn btn-sm ${activeTab === 'activities' ? 'btn-success' : 'btn-outline-secondary'}`}
                          onClick={() => setActiveTab('activities')}
                        >
                          Activités ({detail.activities.length})
                          {isManager && pendingActivitiesCount > 0 && <span className="badge bg-warning ms-1">{pendingActivitiesCount}</span>}
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="card-body">
                  {/* ======================================================== */}
                  {/* TAB: LOTS & VALIDATION (ROG-16)                          */}
                  {/* ======================================================== */}
                  {activeTab === 'lots' && (
                    <div>
                      {isActiveMember && (
                        <div className="d-flex flex-wrap justify-content-between align-items-center border rounded p-3 mb-3 bg-light gap-2">
                          <div className="small text-muted">
                            {isProducer ? (
                              isManager
                                ? 'En tant que Producteur & Administrateur, vos lots sont publiés immédiatement sur la marketplace.'
                                : "En tant que Producteur, les lots que vous soumettez sont validés par l'administration coopérative avant diffusion (ROG-16)."
                            ) : (
                              <>
                                <i className="bi bi-info-circle me-1"></i>
                                La publication de lots dans la coopérative est réservée aux membres ayant un profil <strong>Producteur (Agriculteur)</strong>.
                              </>
                            )}
                          </div>
                          {isProducer && (
                            <button
                              type="button"
                              className="btn btn-sm btn-success px-3"
                              data-bs-toggle="modal"
                              data-bs-target="#publishCoopLotModal"
                            >
                              <i className="bi bi-plus-lg me-1"></i> Publier une offre (Lot)
                            </button>
                          )}
                        </div>
                      )}

                      {detail.lots.length === 0 ? (
                        <p className="small text-muted text-center py-4 mb-0">Aucun lot dans cette coopérative.</p>
                      ) : (
                        detail.lots.map((lot: any) => (
                          <div key={lot.id_lot} className="border rounded p-3 mb-2">
                            <div className="d-flex justify-content-between align-items-start">
                              <div>
                                <strong>{lot.variete}</strong>
                                <span
                                  className={`badge ms-2 ${
                                    lot.statut_validation_coop === 'Approuvé'
                                      ? 'bg-success text-white'
                                      : lot.statut_validation_coop === 'Rejeté'
                                        ? 'bg-danger text-white'
                                        : 'bg-warning'
                                  }`}
                                >
                                  {lot.statut_validation_coop || 'Approuvé'}
                                </span>
                                <div className="small text-muted mt-1">
                                  {lot.quantite_disponible} {lot.unite_mesure} • {Number(lot.prix_unitaire).toLocaleString()} {lot.devise}/{lot.unite_mesure} • Proposé par {lot.proprietaire?.prenom} {lot.proprietaire?.nom}
                                </div>
                                {lot.description && <div className="small text-secondary mt-1">{lot.description}</div>}
                                {lot.motif_rejet_coop && (
                                  <div className="small text-danger mt-1">Motif de rejet : {lot.motif_rejet_coop}</div>
                                )}
                              </div>
                            </div>

                            {isManager && lot.statut_validation_coop === 'En attente' && (
                              <div className="d-flex flex-wrap gap-2 mt-3 pt-2 border-top align-items-center">
                                <button
                                  type="button"
                                  className="btn btn-sm btn-success"
                                  onClick={() => handleValidateLot(lot.id_lot, 'Approuver')}
                                >
                                  <i className="bi bi-check-lg me-1"></i> Approuver & Publier
                                </button>
                                <input
                                  type="text"
                                  className="form-control form-control-sm"
                                  style={{ maxWidth: '260px' }}
                                  placeholder="Motif en cas de rejet..."
                                  value={rejectReasons[lot.id_lot] || ''}
                                  onChange={(e) => setRejectReasons((prev) => ({ ...prev, [lot.id_lot]: e.target.value }))}
                                />
                                <button
                                  type="button"
                                  className="btn btn-sm btn-outline-danger"
                                  onClick={() => handleValidateLot(lot.id_lot, 'Rejeter')}
                                >
                                  Rejeter
                                </button>
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {/* ======================================================== */}
                  {/* TAB: MEMBERS MANAGEMENT (ROG-15)                         */}
                  {/* ======================================================== */}
                  {activeTab === 'members' && (
                    <div>
                      {isManager && (
                        <div className="d-flex flex-wrap justify-content-between align-items-center border rounded p-3 mb-3 bg-light gap-2">
                          <span className="fw-semibold small text-dark">
                            <i className="bi bi-person-plus me-1 text-success"></i>
                            Inviter un utilisateur existant
                          </span>

                          <div className="d-flex flex-wrap align-items-center gap-2 ms-auto">
                            <div className="position-relative" style={{ minWidth: '250px' }}>
                              <input
                                type="text"
                                className="form-control form-control-sm"
                                placeholder="Tapez un nom ou pseudo (2 car. min)..."
                                value={inviteUserQuery}
                                onChange={(e) => {
                                  setInviteUserQuery(e.target.value);
                                  setSelectedInviteUser(null);
                                  searchExistingUsers(e.target.value, 'invite');
                                }}
                                autoComplete="off"
                              />
                              {inviteUserQuery.trim().length >= 2 && !selectedInviteUser && (
                                <div
                                  className="list-group position-absolute w-100 shadow mt-1"
                                  style={{ zIndex: 100, maxHeight: '220px', overflowY: 'auto' }}
                                >
                                  {inviteUserResults.length === 0 ? (
                                    <div className="list-group-item small text-muted py-2">
                                      Aucun utilisateur trouvé pour « {inviteUserQuery.trim()} ».
                                    </div>
                                  ) : (
                                    inviteUserResults.map((u) => {
                                      const already = detail.members.find((m: any) => m.id_utilisateur === u.id_utilisateur);
                                      return (
                                        <button
                                          type="button"
                                          key={u.id_utilisateur}
                                          disabled={Boolean(already)}
                                          className="list-group-item list-group-item-action py-2 px-2 small d-flex justify-content-between align-items-center"
                                          onClick={() => {
                                            setSelectedInviteUser(u);
                                            setInviteUserQuery(`${u.prenom} ${u.nom} (@${u.nom_utilisateur})`);
                                            setInviteUserResults([]);
                                          }}
                                        >
                                          <div className="text-start">
                                            <strong>{u.prenom} {u.nom}</strong>{' '}
                                            <span className="text-muted">@{u.nom_utilisateur}</span>
                                            <div className="text-muted" style={{ fontSize: '0.72rem' }}>
                                              {u.type_acteur}{u.localite ? ` • ${u.localite}` : ''}
                                            </div>
                                          </div>
                                          {already ? (
                                            <span className="badge bg-light text-dark border">{already.statut_adhesion}</span>
                                          ) : (
                                            <span className="badge bg-success-subtle">Choisir</span>
                                          )}
                                        </button>
                                      );
                                    })
                                  )}
                                </div>
                              )}
                            </div>

                            <select
                              className="form-select form-select-sm"
                              style={{ width: '140px' }}
                              value={inviteRole}
                              onChange={(e) => setInviteRole(e.target.value as any)}
                            >
                              <option value="Membre">Membre</option>
                              <option value="Gestionnaire">Gestionnaire</option>
                              {detail.mon_adhesion?.role_coop === 'Admin' && (
                                <option value="Admin">Admin</option>
                              )}
                            </select>

                            <button
                              type="button"
                              className="btn btn-sm btn-success px-3"
                              disabled={!selectedInviteUser}
                              onClick={() => {
                                if (selectedInviteUser) handleInviteMember(selectedInviteUser.id_utilisateur);
                              }}
                            >
                              Inviter
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="table-responsive">
                        <table className="table table-sm align-middle">
                          <thead className="table-light">
                            <tr>
                              <th>Utilisateur</th>
                              <th>Profil</th>
                              <th>Rôle Coop</th>
                              <th>Statut</th>
                              {isManager && <th className="text-end">Actions</th>}
                            </tr>
                          </thead>
                          <tbody>
                            {detail.members.map((m: any) => (
                              <tr key={m.id_utilisateur}>
                                <td>
                                  <div className="fw-semibold small">{m.utilisateur?.prenom} {m.utilisateur?.nom}</div>
                                  <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                                    @{m.utilisateur?.nom_utilisateur} • {m.utilisateur?.localite || '—'}
                                  </div>
                                </td>
                                <td className="small">{m.utilisateur?.type_acteur}</td>
                                <td>
                                  {isManager && m.statut_adhesion === 'Actif' ? (
                                    <select
                                      className="form-select form-select-sm"
                                      style={{ width: '130px' }}
                                      value={m.role_coop}
                                      onChange={(e) => handleUpdateMember(m.id_utilisateur, { role_coop: e.target.value })}
                                    >
                                      <option value="Membre">Membre</option>
                                      <option value="Gestionnaire">Gestionnaire</option>
                                      <option value="Admin">Admin</option>
                                    </select>
                                  ) : (
                                    <span className="badge bg-light text-dark border">{m.role_coop}</span>
                                  )}
                                </td>
                                <td>
                                  <span
                                    className={`badge ${
                                      m.statut_adhesion === 'Actif'
                                        ? 'bg-success text-white'
                                        : m.statut_adhesion === 'Suspendu' || m.statut_adhesion === 'Refusé'
                                          ? 'bg-danger text-white'
                                          : 'bg-warning'
                                    }`}
                                  >
                                    {m.statut_adhesion}
                                  </span>
                                </td>
                                {isManager && (
                                  <td className="text-end">
                                    <div className="d-inline-flex gap-1">
                                      {m.statut_adhesion === 'Demande' && (
                                        <>
                                          <button
                                            type="button"
                                            className="btn btn-sm btn-success py-0 px-2"
                                            onClick={() => handleUpdateMember(m.id_utilisateur, { statut_adhesion: 'Actif' })}
                                          >
                                            Accepter
                                          </button>
                                          <button
                                            type="button"
                                            className="btn btn-sm btn-outline-danger py-0 px-2"
                                            onClick={() => handleUpdateMember(m.id_utilisateur, { statut_adhesion: 'Refusé' })}
                                          >
                                            Refuser
                                          </button>
                                        </>
                                      )}
                                      {m.statut_adhesion === 'Actif' && m.id_utilisateur !== user.id_utilisateur && (
                                        <button
                                          type="button"
                                          className="btn btn-sm btn-outline-secondary py-0 px-2"
                                          onClick={() => handleUpdateMember(m.id_utilisateur, { statut_adhesion: 'Suspendu' })}
                                        >
                                          Suspendre
                                        </button>
                                      )}
                                      {m.statut_adhesion === 'Suspendu' && (
                                        <button
                                          type="button"
                                          className="btn btn-sm btn-outline-success py-0 px-2"
                                          onClick={() => handleUpdateMember(m.id_utilisateur, { statut_adhesion: 'Actif' })}
                                        >
                                          Réactiver
                                        </button>
                                      )}
                                      {m.id_utilisateur !== user.id_utilisateur && (
                                        <button
                                          type="button"
                                          className="btn btn-sm btn-outline-danger py-0 px-2"
                                          onClick={() => handleRemoveMember(m.id_utilisateur)}
                                          title="Retirer"
                                        >
                                          <i className="bi bi-trash"></i>
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* ======================================================== */}
                  {/* TAB: APPORTS DE VOLUMES (ZERO PAYMENT TRACEABILITY)      */}
                  {/* ======================================================== */}
                  {activeTab === 'apports' && isActiveMember && (
                    <div>
                      <form onSubmit={handleSubmitApport} className="border rounded p-3 mb-4 bg-light">
                        <h6 className="fw-bold small mb-2">Déclarer un apport quantitatif sur un lot coopératif</h6>
                        <div className="row g-2">
                          <div className="col-md-4">
                            <select
                              className="form-select form-select-sm"
                              value={apportLotId}
                              onChange={(e) => setApportLotId(e.target.value)}
                              required
                            >
                              <option value="">Choisir un lot...</option>
                              {detail.lots.map((l: any) => (
                                <option key={l.id_lot} value={l.id_lot}>
                                  {l.variete} ({l.quantite_disponible} {l.unite_mesure})
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="col-md-2">
                            <input
                              type="number"
                              step="0.01"
                              className="form-control form-control-sm"
                              placeholder="Quantité *"
                              value={apportQty}
                              onChange={(e) => setApportQty(e.target.value)}
                              required
                            />
                          </div>
                          <div className="col-md-2">
                            <input
                              type="text"
                              className="form-control form-control-sm"
                              placeholder="Unité"
                              value={apportUnit}
                              onChange={(e) => setApportUnit(e.target.value)}
                            />
                          </div>
                          <div className="col-md-2">
                            <input
                              type="text"
                              className="form-control form-control-sm"
                              placeholder="Note..."
                              value={apportNotes}
                              onChange={(e) => setApportNotes(e.target.value)}
                            />
                          </div>
                          <div className="col-md-2 d-grid">
                            <button type="submit" className="btn btn-sm btn-success">Déclarer</button>
                          </div>
                        </div>
                      </form>

                      {detail.apports.length === 0 ? (
                        <p className="small text-muted text-center py-4 mb-0">Aucun apport déclaré.</p>
                      ) : (
                        detail.apports.map((a: any) => (
                          <div key={a.id_apport} className="border rounded p-3 mb-2 d-flex justify-content-between align-items-center">
                            <div className="small">
                              <strong>{a.membre?.prenom} {a.membre?.nom}</strong> — <strong>{a.quantite_apportee} {a.unite_mesure}</strong> sur <em>{a.lot?.variete}</em>
                              <span
                                className={`badge ms-2 ${
                                  a.statut_validation === 'Validé'
                                    ? 'bg-success text-white'
                                    : a.statut_validation === 'Rejeté'
                                      ? 'bg-danger text-white'
                                      : 'bg-warning'
                                }`}
                              >
                                {a.statut_validation}
                              </span>
                              {a.notes && <div className="text-muted">{a.notes}</div>}
                            </div>
                            {isManager && a.statut_validation === 'En attente' && (
                              <div className="d-flex gap-1">
                                <button
                                  type="button"
                                  className="btn btn-sm btn-success py-0 px-2"
                                  onClick={() => handleValidateApport(a.id_apport, 'Valider')}
                                >
                                  Valider
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-sm btn-outline-danger py-0 px-2"
                                  onClick={() => handleValidateApport(a.id_apport, 'Rejeter')}
                                >
                                  Rejeter
                                </button>
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {/* ======================================================== */}
                  {/* TAB: COOPERATIVE ACTIVITIES & APPROVAL (ROG-16)          */}
                  {/* ======================================================== */}
                  {activeTab === 'activities' && isActiveMember && (
                    <div>
                      <form onSubmit={handleSubmitActivity} className="border rounded p-3 mb-4 bg-light">
                        <h6 className="fw-bold small mb-2">
                          {isManager ? 'Publier une activité coopérative' : "Proposer une activité à l'administration (ROG-16)"}
                        </h6>
                        <div className="row g-2 mb-2">
                          <div className="col-md-3">
                            <select
                              className="form-select form-select-sm"
                              value={actType}
                              onChange={(e) => setActType(e.target.value as any)}
                            >
                              <option value="Annonce">Annonce</option>
                              <option value="Transport_Groupe">Transport Groupé</option>
                              <option value="Besoin_Intrants">Besoin Intrants</option>
                              <option value="Reunion">Réunion</option>
                            </select>
                          </div>
                          <div className="col-md-5">
                            <input
                              type="text"
                              className="form-control form-control-sm"
                              placeholder="Titre de l'activité *"
                              value={actTitle}
                              onChange={(e) => setActTitle(e.target.value)}
                              required
                            />
                          </div>
                          <div className="col-md-4">
                            <input
                              type="datetime-local"
                              className="form-control form-control-sm"
                              value={actDate}
                              onChange={(e) => setActDate(e.target.value)}
                            />
                          </div>
                        </div>
                        <div className="d-flex gap-2">
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            placeholder="Description détaillée..."
                            value={actDesc}
                            onChange={(e) => setActDesc(e.target.value)}
                            required
                          />
                          <button type="submit" className="btn btn-sm btn-success px-4 text-nowrap">Proposer</button>
                        </div>
                      </form>

                      {detail.activities.length === 0 ? (
                        <p className="small text-muted text-center py-4 mb-0">Aucune activité enregistrée.</p>
                      ) : (
                        detail.activities.map((act: any) => (
                          <div key={act.id_activite} className="border rounded p-3 mb-2">
                            <div className="d-flex justify-content-between align-items-start">
                              <div>
                                <span className="badge bg-light text-dark border me-2">
                                  {ACTIVITY_LABELS[act.type_activite] || act.type_activite}
                                </span>
                                <strong>{act.titre}</strong>
                                <span
                                  className={`badge ms-2 ${
                                    act.statut_validation === 'Approuvé'
                                      ? 'bg-success text-white'
                                      : act.statut_validation === 'Rejeté'
                                        ? 'bg-danger text-white'
                                        : 'bg-warning'
                                  }`}
                                >
                                  {act.statut_validation}
                                </span>
                                <div className="small text-muted mt-1">
                                  Par {act.auteur?.prenom} {act.auteur?.nom}
                                  {act.date_prevue ? ` • Prévue le ${new Date(act.date_prevue).toLocaleString('fr-FR')}` : ''}
                                </div>
                                <p className="small text-secondary mt-1 mb-0">{act.description}</p>
                                {act.motif_rejet && <div className="small text-danger mt-1">Motif : {act.motif_rejet}</div>}
                              </div>
                            </div>

                            {isManager && act.statut_validation === 'En attente' && (
                              <div className="d-flex flex-wrap gap-2 mt-2 pt-2 border-top align-items-center">
                                <button
                                  type="button"
                                  className="btn btn-sm btn-success"
                                  onClick={() => handleValidateActivity(act.id_activite, 'Approuver')}
                                >
                                  Approuver
                                </button>
                                <input
                                  type="text"
                                  className="form-control form-control-sm"
                                  style={{ maxWidth: '240px' }}
                                  placeholder="Motif de rejet..."
                                  value={rejectReasons[act.id_activite] || ''}
                                  onChange={(e) => setRejectReasons((prev) => ({ ...prev, [act.id_activite]: e.target.value }))}
                                />
                                <button
                                  type="button"
                                  className="btn btn-sm btn-outline-danger"
                                  onClick={() => handleValidateActivity(act.id_activite, 'Rejeter')}
                                >
                                  Rejeter
                                </button>
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Publish Cooperative Lot Modal (matches Producteur publishLotModal) */}
      <div className="modal fade" id="publishCoopLotModal" tabIndex={-1} aria-labelledby="publishCoopLotModalLabel" aria-hidden="true">
        <div className="modal-dialog modal-lg modal-dialog-centered">
          <div className="modal-content border-0 shadow">
            <div className="modal-header bg-success text-white border-0">
              <h5 className="modal-title fw-semibold" id="publishCoopLotModalLabel">
                <i className="bi bi-basket-fill me-2"></i>
                Publier une nouvelle offre (Lot){detail?.cooperative?.nom_cooperative ? ` — ${detail.cooperative.nom_cooperative}` : ''}
              </h5>
              <button type="button" className="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="Fermer"></button>
            </div>
            <div className="modal-body p-4">
              <form onSubmit={handleSubmitCoopLot}>
                <div className="row g-3">
                  <div className="col-md-8">
                    <label className="form-label fw-medium">Nom de la Culture / Variété <span className="text-danger">*</span></label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="ex: Tomates, Cacao Grade 1..."
                      value={lotVariete}
                      onChange={(e) => setLotVariete(e.target.value)}
                      required
                    />
                  </div>
                  <div className="col-md-4">
                    <label className="form-label fw-medium">Date de récolte</label>
                    <input
                      type="date"
                      className="form-control"
                      value={lotDateRecolte}
                      onChange={(e) => setLotDateRecolte(e.target.value)}
                    />
                  </div>

                  <div className="col-md-4">
                    <label className="form-label fw-medium">Quantité disponible <span className="text-danger">*</span></label>
                    <input
                      type="number"
                      step="0.01"
                      className="form-control"
                      placeholder="0"
                      value={lotQuantite}
                      onChange={(e) => setLotQuantite(e.target.value)}
                      required
                    />
                  </div>
                  <div className="col-md-4">
                    <label className="form-label fw-medium">Unité de mesure <span className="text-danger">*</span></label>
                    <select className="form-select" value={lotUnite} onChange={(e) => setLotUnite(e.target.value)} required>
                      <option value="Kg">Kilogrammes (Kg)</option>
                      <option value="Tonnes">Tonnes (t)</option>
                      <option value="Sacs">Sacs</option>
                      <option value="Cagettes">Cagettes</option>
                    </select>
                  </div>
                  <div className="col-md-4">
                    <label className="form-label fw-medium">Type de lot <span className="text-danger">*</span></label>
                    <select className="form-select" value={lotType} onChange={(e) => setLotType(e.target.value as any)} required>
                      <option value="Agricole">Agricole (Standard)</option>
                      <option value="Gros">Lot de Gros</option>
                      <option value="Détail">Vente au détail</option>
                    </select>
                  </div>

                  <div className="col-md-6">
                    <label className="form-label fw-medium">Prix unitaire indicatif <span className="text-danger">*</span></label>
                    <div className="input-group">
                      <input
                        type="number"
                        step="0.01"
                        className="form-control"
                        placeholder="Prix"
                        value={lotPrix}
                        onChange={(e) => setLotPrix(e.target.value)}
                        required
                      />
                      <select
                        className="form-select"
                        style={{ maxWidth: '120px' }}
                        value={lotDevise}
                        onChange={(e) => setLotDevise(e.target.value as any)}
                        required
                      >
                        <option value="FCFA">FCFA</option>
                        <option value="EUR">EUR</option>
                        <option value="USD">USD</option>
                      </select>
                    </div>
                  </div>
                  <div className="col-md-6">
                    <label className="form-label fw-medium">Photos du produit (optionnel)</label>
                    <input
                      type="file"
                      className="form-control"
                      accept="image/png,image/jpeg,image/webp"
                      multiple
                      onChange={handleLotPhotoChange}
                    />
                    {lotPhotos.length > 0 && (
                      <div className="form-text">{lotPhotos.length} photo(s) sélectionnée(s)</div>
                    )}
                  </div>

                  <div className="col-12">
                    <label className="form-label fw-medium">Description et spécifications</label>
                    <textarea
                      className="form-control"
                      rows={3}
                      placeholder="Détails sur la qualité, la méthode de culture, etc."
                      value={lotDesc}
                      onChange={(e) => setLotDesc(e.target.value)}
                    ></textarea>
                  </div>

                  <div className="col-12 mt-3">
                    <div className="form-check form-switch">
                      <input
                        className="form-check-input"
                        type="checkbox"
                        id="coopVenteDetailCheck"
                        checked={lotVenteDetail}
                        onChange={(e) => setLotVenteDetail(e.target.checked)}
                      />
                      <label className="form-check-label fw-medium text-success" htmlFor="coopVenteDetailCheck">
                        Autoriser la vente directe au détail (B2C)
                      </label>
                      <div className="form-text">Si cochée, les consommateurs finaux pourront voir et commander ce produit une fois approuvé (ROG-11).</div>
                    </div>
                  </div>

                  {!isManager && (
                    <div className="col-12">
                      <div className="alert alert-light border small mb-0">
                        <i className="bi bi-shield-check text-success me-2"></i>
                        Ce lot sera soumis à l'approbation de l'administration de la coopérative avant d'apparaître sur la marketplace (ROG-16).
                      </div>
                    </div>
                  )}
                </div>

                <div className="modal-footer px-0 pb-0 mt-4 border-0">
                  <button type="button" className="btn btn-outline-secondary" data-bs-dismiss="modal">Annuler</button>
                  <button type="submit" className="btn btn-success px-4" disabled={submittingLot}>
                    <i className="bi bi-send-fill me-2"></i>
                    {submittingLot ? 'Envoi...' : isManager ? "Diffuser l'offre" : 'Soumettre pour validation'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>

      <UserProfileModal user={user} lots={lots} />
    </div>
  );
};

export default CooperativeIndex;
