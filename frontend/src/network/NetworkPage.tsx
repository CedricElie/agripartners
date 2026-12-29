import React, { useState, useEffect, useCallback, useRef } from 'react';

// ============================================================================
// AGRINETWORK — RÉSEAU PROFESSIONNEL B2B (ALL 5 PILLARS)
// 1. Connexions Partenaires (ROG-01)   2. Abonnements & Veille
// 3. Annuaire B2B Opt-In (ROG-13)      4. Messagerie Directe (ROG-12)
// 5. Communautés & Forums (ROG-14)
// ============================================================================

interface NetworkPageProps {
  user: any;
  onLogout: () => void;
  onBack: () => void;
  onProfileUpdated?: (updatedFields: any) => void;
}

type NetworkTab = 'directory' | 'partners' | 'messages' | 'follows' | 'communities';

const ACTOR_ROLES = [
  'Agriculteur',
  'Coopérative',
  'Grossiste',
  'Détaillant',
  'Transformateur',
  'Transporteur',
  'Magasinier',
  'Expert',
  'Consommateur',
  'Boutique',
  'Prestataire',
  'Propriétaire',
];

const POST_TYPE_META: Record<string, { label: string; badgeClass: string; icon: string }> = {
  Discussion: { label: 'Discussion', badgeClass: 'bg-light text-dark border', icon: 'bi-chat-left-text' },
  Question: { label: 'Question / Conseil', badgeClass: 'bg-light text-dark border', icon: 'bi-question-circle' },
  Besoin_Groupe: { label: 'Besoin Groupé', badgeClass: 'bg-warning', icon: 'bi-box-seam' },
  Alerte_Marche: { label: 'Alerte Marché', badgeClass: 'bg-dark text-white', icon: 'bi-graph-up-arrow' },
  Reponse: { label: 'Réponse', badgeClass: 'bg-light text-dark border', icon: 'bi-reply' },
};

const ALLOWED_TABS: NetworkTab[] = ['directory', 'partners', 'messages', 'follows', 'communities'];
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const getInitialTab = (): NetworkTab => {
  const param = new URLSearchParams(window.location.search).get('tab') as NetworkTab | null;
  return param && ALLOWED_TABS.includes(param) ? param : 'directory';
};

const getInitialConnId = (): string | null => {
  const param = new URLSearchParams(window.location.search).get('conn');
  return param && UUID_PATTERN.test(param) ? param : null;
};

const NetworkPage: React.FC<NetworkPageProps> = ({ user, onLogout, onBack, onProfileUpdated }) => {
  const [activeTab, setActiveTab] = useState<NetworkTab>(getInitialTab);
  const initialConnIdRef = useRef<string | null>(getInitialConnId());
  const [banner, setBanner] = useState<{ text: string; ok: boolean } | null>(null);

  // Pillar 3: Directory & own network profile
  const [dirQuery, setDirQuery] = useState('');
  const [dirRole, setDirRole] = useState('');
  const [dirLocalite, setDirLocalite] = useState('');
  const [dirMinRating, setDirMinRating] = useState('0');
  const [directoryItems, setDirectoryItems] = useState<any[]>([]);
  const [directoryTotal, setDirectoryTotal] = useState(0);
  const [dirLoading, setDirLoading] = useState(false);

  const [showProfileEditor, setShowProfileEditor] = useState(false);
  const [myBio, setMyBio] = useState(user?.bio_professionnelle || '');
  const [mySpecialites, setMySpecialites] = useState(user?.specialites || '');
  const [myLocalite, setMyLocalite] = useState(user?.localite || '');
  const [myVisible, setMyVisible] = useState<boolean>(user?.visible_annuaire !== false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Invitation drawer state (no native prompt())
  const [inviteTarget, setInviteTarget] = useState<any | null>(null);
  const [inviteMessage, setInviteMessage] = useState('');

  // Pillar 1: Connections
  const [connections, setConnections] = useState<{
    accepted: any[];
    incoming_pending: any[];
    outgoing_pending: any[];
    blocked: any[];
  }>({ accepted: [], incoming_pending: [], outgoing_pending: [], blocked: [] });

  // Pillar 4: Direct Messages
  const [selectedConn, setSelectedConn] = useState<any | null>(null);
  const [directMessages, setDirectMessages] = useState<any[]>([]);
  const [dmInput, setDmInput] = useState('');
  const [sendingDm, setSendingDm] = useState(false);
  const selectedConnRef = useRef<any | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Pillar 2: Follows & Veille
  const [follows, setFollows] = useState<any[]>([]);
  const [veilleFeed, setVeilleFeed] = useState<{ lots: any[]; articles: any[] }>({ lots: [], articles: [] });
  const [cooperatives, setCooperatives] = useState<any[]>([]);
  const [newFiliere, setNewFiliere] = useState('');
  const [newFiliereRegion, setNewFiliereRegion] = useState('');
  const [selectedCoopId, setSelectedCoopId] = useState('');

  // Pillar 5: Communities & Forums
  const [communities, setCommunities] = useState<any[]>([]);
  const [commSearch, setCommSearch] = useState('');
  const [selectedComm, setSelectedComm] = useState<any | null>(null);
  const [commPosts, setCommPosts] = useState<any[]>([]);
  const [commPostTypeFilter, setCommPostTypeFilter] = useState('');
  const [showCreateComm, setShowCreateComm] = useState(false);
  const [newCommName, setNewCommName] = useState('');
  const [newCommFiliere, setNewCommFiliere] = useState('');
  const [newCommRegion, setNewCommRegion] = useState('');
  const [newCommDesc, setNewCommDesc] = useState('');
  const [newCommAccess, setNewCommAccess] = useState<'Publique' | 'Sur_Invitation'>('Publique');

  const [newPostType, setNewPostType] = useState<'Discussion' | 'Question' | 'Besoin_Groupe' | 'Alerte_Marche'>('Discussion');
  const [newPostTitle, setNewPostTitle] = useState('');
  const [newPostContent, setNewPostContent] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [inviteMemberId, setInviteMemberId] = useState('');

  useEffect(() => {
    selectedConnRef.current = selectedConn;
  }, [selectedConn]);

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

  // ==========================================================================
  // DATA LOADERS
  // ==========================================================================
  const loadDirectory = useCallback(async () => {
    setDirLoading(true);
    try {
      const params = new URLSearchParams();
      if (dirQuery.trim()) params.set('q', dirQuery.trim());
      if (dirRole) params.set('type_acteur', dirRole);
      if (dirLocalite.trim()) params.set('localite', dirLocalite.trim());
      if (dirMinRating && Number(dirMinRating) > 0) params.set('min_rating', dirMinRating);
      params.set('limit', '30');

      const res = await fetch(`/api/network/directory?${params.toString()}`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error('Erreur annuaire');
      const data = await res.json();
      setDirectoryItems(data.items || []);
      setDirectoryTotal(data.total || 0);
    } catch {
      notify("Impossible de charger l'annuaire B2B.", false);
    } finally {
      setDirLoading(false);
    }
  }, [dirQuery, dirRole, dirLocalite, dirMinRating, notify]);

  const loadConnections = useCallback(async () => {
    try {
      const res = await fetch('/api/network/connections', { headers: getAuthHeaders() });
      if (!res.ok) return;
      const data = await res.json();
      setConnections({
        accepted: data.accepted || [],
        incoming_pending: data.incoming_pending || [],
        outgoing_pending: data.outgoing_pending || [],
        blocked: data.blocked || [],
      });
    } catch {
      // silent background refresh
    }
  }, []);

  const loadFollows = useCallback(async () => {
    try {
      const [followsRes, coopsRes] = await Promise.all([
        fetch('/api/network/follows', { headers: getAuthHeaders() }),
        fetch('/api/network/cooperatives', { headers: getAuthHeaders() }),
      ]);
      if (followsRes.ok) {
        const data = await followsRes.json();
        setFollows(data.follows || []);
        setVeilleFeed(data.feed || { lots: [], articles: [] });
      }
      if (coopsRes.ok) {
        setCooperatives(await coopsRes.json());
      }
    } catch {
      // silent
    }
  }, []);

  const loadCommunities = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (commSearch.trim()) params.set('q', commSearch.trim());
      const res = await fetch(`/api/network/communities?${params.toString()}`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) return;
      const list = await res.json();
      setCommunities(list);
      setSelectedComm((prev: any) => {
        if (!prev) return null;
        return list.find((c: any) => c.id_communaute === prev.id_communaute) || prev;
      });
    } catch {
      // silent
    }
  }, [commSearch]);

  const loadDirectMessages = useCallback(async (connId: string) => {
    try {
      const res = await fetch(`/api/network/connections/${connId}/messages`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) return;
      const msgs = await res.json();
      setDirectMessages(msgs);
      loadConnections(); // refresh unread badges
    } catch {
      // silent
    }
  }, [loadConnections]);

  const loadCommunityPosts = useCallback(async (commId: string, typeFilter = '') => {
    try {
      const params = new URLSearchParams();
      if (typeFilter) params.set('type', typeFilter);
      const res = await fetch(`/api/network/communities/${commId}/posts?${params.toString()}`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) {
        setCommPosts([]);
        return;
      }
      setCommPosts(await res.json());
    } catch {
      setCommPosts([]);
    }
  }, []);

  useEffect(() => {
    loadDirectory();
    loadConnections();
    loadFollows();
    loadCommunities();
  }, []);

  // Auto-open specific direct chat when deep-linked via /network?tab=messages&conn=<id>
  useEffect(() => {
    if (!initialConnIdRef.current || connections.accepted.length === 0) return;
    const match = connections.accepted.find((c) => c.id_connexion === initialConnIdRef.current);
    if (match) {
      initialConnIdRef.current = null;
      setSelectedConn(match);
      loadDirectMessages(match.id_connexion);
    }
  }, [connections.accepted, loadDirectMessages]);

  // Real-time WebSocket subscription (auth via JSON payload, never URL query)
  useEffect(() => {
    const token = localStorage.getItem('agp_token');
    if (!token) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'AUTH', token }));
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'DIRECT_MESSAGE' && data.message) {
          if (selectedConnRef.current?.id_connexion === data.id_connexion) {
            setDirectMessages((prev) => {
              if (prev.some((m) => m.id_message_direct === data.message.id_message_direct)) return prev;
              return [...prev, data.message];
            });
          } else {
            loadConnections();
          }
        } else if (data.type === 'CONNECTION_INVITE' || data.type === 'CONNECTION_UPDATED') {
          loadConnections();
          loadDirectory();
        }
      } catch {
        // ignore malformed frames
      }
    };

    return () => {
      ws.close();
    };
  }, [loadConnections, loadDirectory]);

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [directMessages]);

  // ==========================================================================
  // ACTIONS
  // ==========================================================================
  const handleSaveNetworkProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch('/api/network/profile', {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          bio_professionnelle: myBio,
          specialites: mySpecialites,
          localite: myLocalite,
          visible_annuaire: myVisible,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      notify('Profil annuaire B2B mis à jour.');
      setShowProfileEditor(false);
      if (onProfileUpdated) onProfileUpdated(data);
    } catch (err: any) {
      notify(err.message || 'Erreur lors de la sauvegarde.', false);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteTarget) return;
    try {
      const res = await fetch('/api/network/connections', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          id_destinataire: inviteTarget.id_utilisateur,
          message_invitation: inviteMessage.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur d'invitation");
      notify(`Invitation envoyée à ${inviteTarget.prenom} ${inviteTarget.nom}.`);
      setInviteTarget(null);
      setInviteMessage('');
      loadDirectory();
      loadConnections();
    } catch (err: any) {
      notify(err.message || "Erreur d'envoi.", false);
    }
  };

  const handleRespondConnection = async (connId: string, action: 'Accepter' | 'Refuser' | 'Bloquer') => {
    try {
      const res = await fetch(`/api/network/connections/${connId}/respond`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      notify(
        action === 'Accepter'
          ? 'Connexion acceptée ! Coordonnées et messagerie directe déverrouillées.'
          : action === 'Refuser'
            ? 'Invitation refusée.'
            : 'Utilisateur bloqué.'
      );
      if (action === 'Bloquer' && selectedConn?.id_connexion === connId) {
        setSelectedConn(null);
        setDirectMessages([]);
      }
      loadConnections();
      loadDirectory();
    } catch (err: any) {
      notify(err.message || 'Action impossible.', false);
    }
  };

  const handleDeleteConnection = async (connId: string) => {
    try {
      const res = await fetch(`/api/network/connections/${connId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      notify('Connexion retirée.');
      if (selectedConn?.id_connexion === connId) {
        setSelectedConn(null);
        setDirectMessages([]);
      }
      loadConnections();
      loadDirectory();
    } catch (err: any) {
      notify(err.message || 'Suppression impossible.', false);
    }
  };

  const handleToggleFollowUser = async (actor: any) => {
    try {
      if (actor.abonnement_id) {
        const res = await fetch(`/api/network/follows/${actor.abonnement_id}`, {
          method: 'DELETE',
          headers: getAuthHeaders(),
        });
        if (!res.ok) throw new Error('Erreur');
        notify(`Vous ne suivez plus ${actor.prenom} ${actor.nom}.`);
      } else {
        const res = await fetch('/api/network/follows', {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({
            type_cible: 'Utilisateur',
            id_cible_utilisateur: actor.id_utilisateur,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur');
        notify(`Vous suivez désormais ${actor.prenom} ${actor.nom}.`);
      }
      loadDirectory();
      loadFollows();
    } catch (err: any) {
      notify(err.message || 'Erreur abonnement.', false);
    }
  };

  const handleFollowFiliere = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFiliere.trim()) return;
    try {
      const res = await fetch('/api/network/follows', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          type_cible: 'Filiere',
          filiere_culture: newFiliere.trim(),
          region_cible: newFiliereRegion.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      notify(`Veille activée pour la filière ${newFiliere.trim()}.`);
      setNewFiliere('');
      setNewFiliereRegion('');
      loadFollows();
    } catch (err: any) {
      notify(err.message || 'Erreur abonnement filière.', false);
    }
  };

  const handleFollowCooperative = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCoopId) return;
    try {
      const res = await fetch('/api/network/follows', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          type_cible: 'Cooperative',
          id_cible_cooperative: selectedCoopId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      notify('Coopérative suivie.');
      setSelectedCoopId('');
      loadFollows();
    } catch (err: any) {
      notify(err.message || 'Erreur abonnement coopérative.', false);
    }
  };

  const handleRemoveFollow = async (followId: string) => {
    try {
      const res = await fetch(`/api/network/follows/${followId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error('Erreur');
      notify('Abonnement retiré.');
      loadFollows();
      loadDirectory();
    } catch {
      notify('Impossible de retirer cet abonnement.', false);
    }
  };

  const handleOpenChatWithPartner = (conn: any) => {
    setSelectedConn(conn);
    setActiveTab('messages');
    loadDirectMessages(conn.id_connexion);
  };

  const handleSendDirectMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConn || !dmInput.trim() || sendingDm) return;
    setSendingDm(true);
    try {
      const res = await fetch(`/api/network/connections/${selectedConn.id_connexion}/messages`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ contenu_texte: dmInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur envoi');
      setDirectMessages((prev) => [...prev, data]);
      setDmInput('');
    } catch (err: any) {
      notify(err.message || "Erreur lors de l'envoi du message.", false);
    } finally {
      setSendingDm(false);
    }
  };

  const handleCreateCommunity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommName.trim() || !newCommFiliere.trim()) return;
    try {
      const res = await fetch('/api/network/communities', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          nom_communaute: newCommName.trim(),
          filiere_theme: newCommFiliere.trim(),
          region: newCommRegion.trim() || null,
          description: newCommDesc.trim() || null,
          type_acces: newCommAccess,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      notify(`Communauté "${data.nom_communaute}" créée.`);
      setShowCreateComm(false);
      setNewCommName('');
      setNewCommFiliere('');
      setNewCommRegion('');
      setNewCommDesc('');
      setNewCommAccess('Publique');
      loadCommunities();
    } catch (err: any) {
      notify(err.message || 'Création impossible.', false);
    }
  };

  const handleJoinCommunity = async (commId: string) => {
    try {
      const res = await fetch(`/api/network/communities/${commId}/join`, {
        method: 'POST',
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      notify('Vous avez rejoint la communauté !');
      await loadCommunities();
      if (selectedComm?.id_communaute === commId) {
        loadCommunityPosts(commId, commPostTypeFilter);
      }
    } catch (err: any) {
      notify(err.message || 'Adhésion impossible.', false);
    }
  };

  const handleLeaveCommunity = async (commId: string) => {
    try {
      const res = await fetch(`/api/network/communities/${commId}/leave`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      notify('Vous avez quitté la communauté.');
      loadCommunities();
    } catch (err: any) {
      notify(err.message || 'Action impossible.', false);
    }
  };

  const handleInviteToCommunity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedComm || !inviteMemberId) return;
    try {
      const res = await fetch(`/api/network/communities/${selectedComm.id_communaute}/invite`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ id_utilisateur: inviteMemberId, role_membre: 'Membre' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      notify('Partenaire ajouté à la communauté.');
      setInviteMemberId('');
      loadCommunities();
    } catch (err: any) {
      notify(err.message || 'Invitation impossible.', false);
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedComm || !newPostContent.trim()) return;
    try {
      const res = await fetch(`/api/network/communities/${selectedComm.id_communaute}/posts`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          type_publication: newPostType,
          titre: newPostTitle.trim() || null,
          contenu: newPostContent.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      notify('Publication ajoutée à la communauté.');
      setNewPostTitle('');
      setNewPostContent('');
      loadCommunityPosts(selectedComm.id_communaute, commPostTypeFilter);
      loadCommunities();
    } catch (err: any) {
      notify(err.message || 'Publication impossible.', false);
    }
  };

  const handleReplyPost = async (parentId: string) => {
    if (!selectedComm) return;
    const text = (replyDrafts[parentId] || '').trim();
    if (!text) return;
    try {
      const res = await fetch(`/api/network/communities/${selectedComm.id_communaute}/posts`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          type_publication: 'Reponse',
          contenu: text,
          id_publication_parent: parentId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      setReplyDrafts((prev) => ({ ...prev, [parentId]: '' }));
      loadCommunityPosts(selectedComm.id_communaute, commPostTypeFilter);
    } catch (err: any) {
      notify(err.message || 'Réponse impossible.', false);
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!selectedComm) return;
    try {
      const res = await fetch(`/api/network/communities/${selectedComm.id_communaute}/posts/${postId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur');
      notify('Publication supprimée.');
      loadCommunityPosts(selectedComm.id_communaute, commPostTypeFilter);
      loadCommunities();
    } catch (err: any) {
      notify(err.message || 'Suppression refusée.', false);
    }
  };

  const totalUnreadDms = connections.accepted.reduce((acc, c) => acc + (c.non_lus || 0), 0);
  const incomingCount = connections.incoming_pending.length;

  return (
    <div className="min-vh-100 bg-light">
      {/* TOP NAVBAR */}
      <nav className="navbar navbar-expand-lg navbar-dark fixed-top shadow-sm" style={{ backgroundColor: '#1b4332' }}>
        <div className="container-fluid px-4">
          <button
            type="button"
            className="btn btn-outline-light btn-sm me-3"
            onClick={onBack}
          >
            <i className="bi bi-arrow-left me-1"></i> Tableau de bord
          </button>

          <span className="navbar-brand fw-semibold d-flex align-items-center mb-0">
            <i className="bi bi-people-fill me-2 fs-5"></i>
            AgriNetwork — Réseau B2B
          </span>

          <div className="d-flex align-items-center ms-auto gap-3">
            <a href="/cooperatives" className="btn btn-light btn-sm d-flex align-items-center">
              <i className="bi bi-diagram-3 me-1"></i> Coopératives
            </a>
            <span className="text-white small d-none d-md-inline">
              <i className="bi bi-person-circle me-1"></i>
              <strong>{user.prenom} {user.nom}</strong>
              <span className="badge bg-light text-dark ms-2">{user.type_acteur}</span>
            </span>
            <button
              type="button"
              className="btn btn-outline-light btn-sm rounded-pill px-3"
              onClick={onLogout}
            >
              <i className="bi bi-box-arrow-right me-1"></i> Déconnexion
            </button>
          </div>
        </div>
      </nav>

      {/* MAIN CONTAINER */}
      <div className="container-fluid px-lg-5" style={{ paddingTop: '88px', paddingBottom: '50px', maxWidth: '1400px' }}>
        {banner && (
          <div className={`alert ${banner.ok ? 'alert-success' : 'alert-danger'} rounded-4 shadow-sm d-flex justify-content-between align-items-center`}>
            <span>{banner.text}</span>
            <button type="button" className="btn-close" onClick={() => setBanner(null)} aria-label="Fermer"></button>
          </div>
        )}

        {/* TAB BAR */}
        <div className="card border-0 shadow-sm rounded-4 mb-4">
          <div className="card-body py-2 px-3 d-flex flex-wrap gap-2 align-items-center">
            <button
              type="button"
              className={`btn btn-sm rounded-pill px-3 fw-semibold ${activeTab === 'directory' ? 'btn-success' : 'btn-outline-secondary'}`}
              onClick={() => { setActiveTab('directory'); loadDirectory(); }}
            >
              <i className="bi bi-search me-1"></i> Annuaire B2B ({directoryTotal})
            </button>
            <button
              type="button"
              className={`btn btn-sm rounded-pill px-3 fw-semibold ${activeTab === 'partners' ? 'btn-success' : 'btn-outline-secondary'}`}
              onClick={() => { setActiveTab('partners'); loadConnections(); }}
            >
              <i className="bi bi-person-check-fill me-1"></i> Mes Partenaires ({connections.accepted.length})
              {incomingCount > 0 && <span className="badge bg-danger ms-1">{incomingCount}</span>}
            </button>
            <button
              type="button"
              className={`btn btn-sm rounded-pill px-3 fw-semibold ${activeTab === 'messages' ? 'btn-success' : 'btn-outline-secondary'}`}
              onClick={() => { setActiveTab('messages'); loadConnections(); }}
            >
              <i className="bi bi-chat-dots-fill me-1"></i> Messagerie Directe
              {totalUnreadDms > 0 && <span className="badge bg-danger ms-1">{totalUnreadDms}</span>}
            </button>
            <button
              type="button"
              className={`btn btn-sm rounded-pill px-3 fw-semibold ${activeTab === 'follows' ? 'btn-success' : 'btn-outline-secondary'}`}
              onClick={() => { setActiveTab('follows'); loadFollows(); }}
            >
              <i className="bi bi-bell-fill me-1"></i> Abonnements & Veille ({follows.length})
            </button>
            <button
              type="button"
              className={`btn btn-sm rounded-pill px-3 fw-semibold ${activeTab === 'communities' ? 'btn-success' : 'btn-outline-secondary'}`}
              onClick={() => { setActiveTab('communities'); loadCommunities(); }}
            >
              <i className="bi bi-globe2 me-1"></i> Communautés & Forums ({communities.length})
            </button>

            <button
              type="button"
              className="btn btn-sm btn-outline-primary rounded-pill ms-auto"
              onClick={() => setShowProfileEditor((v) => !v)}
            >
              <i className="bi bi-sliders me-1"></i> Mon Profil Annuaire
            </button>
          </div>
        </div>

        {/* COLLAPSIBLE OWN DIRECTORY PROFILE SETTINGS (ROG-13) */}
        {showProfileEditor && (
          <div className="card border-0 shadow-sm rounded-4 mb-4 border-start border-4 border-success">
            <div className="card-body">
              <h5 className="fw-bold mb-3">
                <i className="bi bi-person-vcard text-success me-2"></i>
                Paramètres de visibilité dans l'Annuaire B2B (ROG-13)
              </h5>
              <form onSubmit={handleSaveNetworkProfile} className="row g-3">
                <div className="col-md-4">
                  <label className="form-label small fw-bold">Localité / Région</label>
                  <input
                    type="text"
                    className="form-control"
                    value={myLocalite}
                    onChange={(e) => setMyLocalite(e.target.value)}
                    placeholder="ex: Yaoundé, Douala, Bafoussam"
                  />
                </div>
                <div className="col-md-8">
                  <label className="form-label small fw-bold">Spécialités (cultures / services)</label>
                  <input
                    type="text"
                    className="form-control"
                    value={mySpecialites}
                    onChange={(e) => setMySpecialites(e.target.value)}
                    placeholder="ex: Manioc, Plantain, Transport Frigorifique, Conseil Agronomique"
                  />
                </div>
                <div className="col-12">
                  <label className="form-label small fw-bold">Présentation professionnelle</label>
                  <textarea
                    className="form-control"
                    rows={2}
                    value={myBio}
                    onChange={(e) => setMyBio(e.target.value)}
                    placeholder="Présentez votre activité, vos capacités ou vos besoins réguliers..."
                  />
                </div>
                <div className="col-12 d-flex justify-content-between align-items-center">
                  <div className="form-check form-switch">
                    <input
                      className="form-check-input"
                      type="checkbox"
                      id="visibleAnnuaireSwitch"
                      checked={myVisible}
                      onChange={(e) => setMyVisible(e.target.checked)}
                    />
                    <label className="form-check-label small" htmlFor="visibleAnnuaireSwitch">
                      Rendre mon profil découvrable dans l'Annuaire B2B (téléphone et email restent masqués jusqu'à connexion acceptée)
                    </label>
                  </div>
                  <button type="submit" className="btn btn-success rounded-pill px-4" disabled={savingProfile}>
                    {savingProfile ? 'Enregistrement...' : 'Enregistrer'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 1: ANNUAIRE B2B (PILLAR 3)                                   */}
        {/* ================================================================ */}
        {activeTab === 'directory' && (
          <div>
            {/* Filters */}
            <div className="card border-0 shadow-sm rounded-4 mb-4">
              <div className="card-body">
                <form
                  className="row g-2 align-items-end"
                  onSubmit={(e) => { e.preventDefault(); loadDirectory(); }}
                >
                  <div className="col-md-4">
                    <label className="form-label small fw-bold mb-1">Recherche</label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="Nom, spécialité, mot-clé..."
                      value={dirQuery}
                      onChange={(e) => setDirQuery(e.target.value)}
                    />
                  </div>
                  <div className="col-md-3">
                    <label className="form-label small fw-bold mb-1">Rôle / Acteur</label>
                    <select className="form-select" value={dirRole} onChange={(e) => setDirRole(e.target.value)}>
                      <option value="">Tous les rôles</option>
                      {ACTOR_ROLES.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-2">
                    <label className="form-label small fw-bold mb-1">Localité</label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="ex: Yaoundé"
                      value={dirLocalite}
                      onChange={(e) => setDirLocalite(e.target.value)}
                    />
                  </div>
                  <div className="col-md-2">
                    <label className="form-label small fw-bold mb-1">Note min.</label>
                    <select className="form-select" value={dirMinRating} onChange={(e) => setDirMinRating(e.target.value)}>
                      <option value="0">Toutes notes</option>
                      <option value="3">3+ étoiles</option>
                      <option value="4">4+ étoiles</option>
                      <option value="4.5">4.5+ étoiles</option>
                    </select>
                  </div>
                  <div className="col-md-1 d-grid">
                    <button type="submit" className="btn btn-success">
                      <i className="bi bi-search"></i>
                    </button>
                  </div>
                </form>
              </div>
            </div>

            {/* Inline Invitation Composer */}
            {inviteTarget && (
              <div className="card border-0 shadow rounded-4 mb-4 border-start border-4 border-primary">
                <div className="card-body">
                  <h6 className="fw-bold">
                    <i className="bi bi-person-plus-fill text-primary me-2"></i>
                    Inviter {inviteTarget.prenom} {inviteTarget.nom} ({inviteTarget.type_acteur}) dans vos partenaires
                  </h6>
                  <form onSubmit={handleSendInvite} className="d-flex flex-column flex-md-row gap-2 mt-2">
                    <input
                      type="text"
                      className="form-control"
                      maxLength={300}
                      placeholder="Message d'invitation optionnel (ex: Bonjour, je produis du manioc à Mbalmayo...)"
                      value={inviteMessage}
                      onChange={(e) => setInviteMessage(e.target.value)}
                    />
                    <button type="submit" className="btn btn-primary px-4 text-nowrap">Envoyer</button>
                    <button type="button" className="btn btn-outline-secondary" onClick={() => setInviteTarget(null)}>Annuler</button>
                  </form>
                </div>
              </div>
            )}

            {/* Directory Results */}
            {dirLoading ? (
              <div className="text-center py-5 text-muted">Chargement de l'annuaire...</div>
            ) : directoryItems.length === 0 ? (
              <div className="card border-0 shadow-sm rounded-4 p-5 text-center text-muted">
                <i className="bi bi-people fs-1 mb-2"></i>
                <p className="mb-0">Aucun acteur trouvé avec ces critères.</p>
              </div>
            ) : (
              <div className="row g-3">
                {directoryItems.map((actor) => (
                  <div className="col-md-6 col-lg-4" key={actor.id_utilisateur}>
                    <div className="card h-100 border-0 shadow-sm rounded-4">
                      <div className="card-body d-flex flex-column">
                        <div className="d-flex align-items-center mb-2">
                          <div
                            className="rounded-circle bg-success text-white fw-bold d-flex align-items-center justify-content-center me-3 flex-shrink-0"
                            style={{ width: '46px', height: '46px' }}
                          >
                            {(actor.prenom?.[0] || '')}{(actor.nom?.[0] || '')}
                          </div>
                          <div className="overflow-hidden">
                            <h6 className="fw-bold mb-0 text-truncate">{actor.prenom} {actor.nom}</h6>
                            <small className="text-muted">@{actor.nom_utilisateur}</small>
                          </div>
                          <span className="badge bg-success-subtle text-success ms-auto">{actor.type_acteur}</span>
                        </div>

                        <div className="small text-muted mb-2 d-flex flex-wrap gap-3">
                          <span><i className="bi bi-geo-alt me-1"></i>{actor.localite || 'Non renseignée'}</span>
                          <span>
                            <i className="bi bi-star-fill text-warning me-1"></i>
                            {actor.nombre_avis > 0 ? `${actor.note_moyenne}/5 (${actor.nombre_avis})` : 'Nouveau'}
                          </span>
                        </div>

                        {actor.specialites && (
                          <div className="small mb-2">
                            <span className="badge bg-light text-dark border">{actor.specialites}</span>
                          </div>
                        )}

                        {actor.bio_professionnelle && (
                          <p className="small text-secondary mb-2">{actor.bio_professionnelle}</p>
                        )}

                        <div className="small text-muted mb-3 d-flex gap-3">
                          <span><i className="bi bi-box-seam me-1"></i>{actor.stats?.lots || 0} lots</span>
                          <span><i className="bi bi-journal-text me-1"></i>{actor.stats?.articles || 0} articles</span>
                          {actor.stats?.vehicules > 0 && (
                            <span><i className="bi bi-truck me-1"></i>{actor.stats.vehicules} véhicules</span>
                          )}
                        </div>

                        <div className="mt-auto d-flex gap-2">
                          {actor.connexion?.statut === 'Acceptee' ? (
                            <button
                              type="button"
                              className="btn btn-sm btn-success rounded-pill flex-grow-1"
                              onClick={() => {
                                const found = connections.accepted.find((c) => c.id_connexion === actor.connexion.id_connexion);
                                if (found) handleOpenChatWithPartner(found);
                                else setActiveTab('partners');
                              }}
                            >
                              <i className="bi bi-chat-dots me-1"></i> Message
                            </button>
                          ) : actor.connexion?.statut === 'En attente' ? (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-secondary rounded-pill flex-grow-1"
                              onClick={() => setActiveTab('partners')}
                            >
                              <i className="bi bi-hourglass-split me-1"></i>
                              {actor.connexion.direction === 'sent' ? 'Invitation envoyée' : 'Répondre'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-success rounded-pill flex-grow-1"
                              onClick={() => { setInviteTarget(actor); setInviteMessage(''); }}
                            >
                              <i className="bi bi-person-plus me-1"></i> Se connecter
                            </button>
                          )}

                          <button
                            type="button"
                            className={`btn btn-sm ${actor.abonnement_id ? 'btn-dark' : 'btn-outline-secondary'}`}
                            onClick={() => handleToggleFollowUser(actor)}
                          >
                            <i className={`bi ${actor.abonnement_id ? 'bi-bell-fill' : 'bi-bell'} me-1`}></i>
                            {actor.abonnement_id ? 'Suivi' : 'Suivre'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 2: MES PARTENAIRES (PILLAR 1 — ROG-01)                       */}
        {/* ================================================================ */}
        {activeTab === 'partners' && (
          <div className="row g-4">
            {/* Incoming invitations */}
            <div className="col-lg-6">
              <div className="card border-0 shadow-sm rounded-4 h-100">
                <div className="card-header bg-white border-0 pt-3">
                  <h5 className="fw-bold mb-0">
                    <i className="bi bi-envelope-open-heart text-primary me-2"></i>
                    Invitations reçues ({connections.incoming_pending.length})
                  </h5>
                </div>
                <div className="card-body">
                  {connections.incoming_pending.length === 0 ? (
                    <p className="text-muted small mb-0">Aucune invitation en attente.</p>
                  ) : (
                    connections.incoming_pending.map((item) => (
                      <div key={item.id_connexion} className="border rounded-3 p-3 mb-2 bg-light">
                        <div className="d-flex justify-content-between align-items-start">
                          <div>
                            <strong>{item.partenaire.prenom} {item.partenaire.nom}</strong>
                            <span className="badge bg-secondary ms-2">{item.partenaire.type_acteur}</span>
                            <div className="small text-muted">{item.partenaire.localite || 'Localité non renseignée'}</div>
                            {item.message_invitation && (
                              <div className="small fst-italic mt-1">« {item.message_invitation} »</div>
                            )}
                          </div>
                        </div>
                        <div className="d-flex gap-2 mt-2">
                          <button
                            type="button"
                            className="btn btn-sm btn-success rounded-pill px-3"
                            onClick={() => handleRespondConnection(item.id_connexion, 'Accepter')}
                          >
                            <i className="bi bi-check-lg me-1"></i> Accepter
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary rounded-pill px-3"
                            onClick={() => handleRespondConnection(item.id_connexion, 'Refuser')}
                          >
                            Refuser
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger rounded-pill px-3 ms-auto"
                            onClick={() => handleRespondConnection(item.id_connexion, 'Bloquer')}
                          >
                            Bloquer
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Outgoing invitations */}
            <div className="col-lg-6">
              <div className="card border-0 shadow-sm rounded-4 h-100">
                <div className="card-header bg-white border-0 pt-3">
                  <h5 className="fw-bold mb-0">
                    <i className="bi bi-send text-secondary me-2"></i>
                    Invitations envoyées ({connections.outgoing_pending.length})
                  </h5>
                </div>
                <div className="card-body">
                  {connections.outgoing_pending.length === 0 ? (
                    <p className="text-muted small mb-0">Aucune invitation envoyée en attente.</p>
                  ) : (
                    connections.outgoing_pending.map((item) => (
                      <div key={item.id_connexion} className="border rounded-3 p-3 mb-2 d-flex justify-content-between align-items-center">
                        <div>
                          <strong>{item.partenaire.prenom} {item.partenaire.nom}</strong>
                          <span className="badge bg-light text-dark border ms-2">{item.partenaire.type_acteur}</span>
                          <div className="small text-muted">{item.partenaire.localite || '—'}</div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger rounded-pill"
                          onClick={() => handleDeleteConnection(item.id_connexion)}
                        >
                          Annuler
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Accepted partners with unlocked PII (ROG-01) */}
            <div className="col-12">
              <div className="card border-0 shadow-sm rounded-4">
                <div className="card-header bg-white border-0 pt-3">
                  <h5 className="fw-bold mb-0">
                    <i className="bi bi-people-fill text-success me-2"></i>
                    Partenaires de Confiance ({connections.accepted.length})
                  </h5>
                  <small className="text-muted">Coordonnées déverrouillées par consentement mutuel (ROG-01)</small>
                </div>
                <div className="card-body">
                  {connections.accepted.length === 0 ? (
                    <p className="text-muted small mb-0">
                      Vous n'avez pas encore de partenaires connectés. Explorez l'Annuaire B2B pour inviter des producteurs, transporteurs ou acheteurs.
                    </p>
                  ) : (
                    <div className="row g-3">
                      {connections.accepted.map((item) => (
                        <div className="col-md-6 col-lg-4" key={item.id_connexion}>
                          <div className="border rounded-4 p-3 h-100 d-flex flex-column">
                            <div className="d-flex justify-content-between align-items-start mb-2">
                              <div>
                                <h6 className="fw-bold mb-0">{item.partenaire.prenom} {item.partenaire.nom}</h6>
                                <span className="badge bg-success-subtle text-success">{item.partenaire.type_acteur}</span>
                              </div>
                              {item.non_lus > 0 && (
                                <span className="badge bg-danger rounded-pill">{item.non_lus} non lu(s)</span>
                              )}
                            </div>
                            <div className="small text-muted mb-3">
                              <div><i className="bi bi-geo-alt me-1"></i>{item.partenaire.localite || '—'}</div>
                              <div><i className="bi bi-telephone me-1"></i>{item.partenaire.telephone}</div>
                              <div><i className="bi bi-envelope me-1"></i>{item.partenaire.email}</div>
                            </div>
                            <div className="mt-auto d-flex gap-2">
                              <button
                                type="button"
                                className="btn btn-sm btn-success rounded-pill flex-grow-1"
                                onClick={() => handleOpenChatWithPartner(item)}
                              >
                                <i className="bi bi-chat-dots-fill me-1"></i> Message direct
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-secondary rounded-pill"
                                onClick={() => handleDeleteConnection(item.id_connexion)}
                                title="Retirer ce partenaire"
                              >
                                <i className="bi bi-person-dash"></i>
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-danger rounded-pill"
                                onClick={() => handleRespondConnection(item.id_connexion, 'Bloquer')}
                                title="Bloquer"
                              >
                                <i className="bi bi-slash-circle"></i>
                              </button>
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
        )}

        {/* ================================================================ */}
        {/* TAB 3: MESSAGERIE DIRECTE (PILLAR 4 — ROG-12)                    */}
        {/* ================================================================ */}
        {activeTab === 'messages' && (
          <div className="row g-3">
            <div className="col-md-4">
              <div className="card border-0 shadow-sm rounded-4 h-100">
                <div className="card-header bg-white border-0 pt-3">
                  <h6 className="fw-bold mb-0"><i className="bi bi-chat-left-dots text-success me-2"></i>Conversations Partenaires</h6>
                </div>
                <div className="list-group list-group-flush">
                  {connections.accepted.length === 0 ? (
                    <div className="p-3 text-muted small">
                      Acceptez une connexion partenaire pour démarrer une discussion directe (ROG-12).
                    </div>
                  ) : (
                    connections.accepted.map((conn) => (
                      <button
                        type="button"
                        key={conn.id_connexion}
                        className={`list-group-item list-group-item-action d-flex justify-content-between align-items-center ${selectedConn?.id_connexion === conn.id_connexion ? 'active bg-success border-success' : ''}`}
                        onClick={() => { setSelectedConn(conn); loadDirectMessages(conn.id_connexion); }}
                      >
                        <div className="text-start">
                          <div className="fw-semibold">{conn.partenaire.prenom} {conn.partenaire.nom}</div>
                          <small className={selectedConn?.id_connexion === conn.id_connexion ? 'text-white-50' : 'text-muted'}>
                            {conn.partenaire.type_acteur} • {conn.partenaire.localite || '—'}
                          </small>
                        </div>
                        {conn.non_lus > 0 && <span className="badge bg-danger rounded-pill">{conn.non_lus}</span>}
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="col-md-8">
              <div className="card border-0 shadow-sm rounded-4 d-flex flex-column" style={{ minHeight: '500px' }}>
                {!selectedConn ? (
                  <div className="card-body d-flex flex-column align-items-center justify-content-center text-muted">
                    <i className="bi bi-chat-dots fs-1 mb-2"></i>
                    <p>Sélectionnez un partenaire à gauche pour ouvrir la messagerie directe.</p>
                  </div>
                ) : (
                  <>
                    <div className="card-header bg-white border-bottom py-3 d-flex justify-content-between align-items-center">
                      <div>
                        <h6 className="fw-bold mb-0">{selectedConn.partenaire.prenom} {selectedConn.partenaire.nom}</h6>
                        <small className="text-muted">
                          {selectedConn.partenaire.type_acteur} • {selectedConn.partenaire.telephone}
                        </small>
                      </div>
                      <span className="badge bg-success-subtle text-success">
                        <i className="bi bi-shield-check me-1"></i> Canal Partenaire (ROG-12)
                      </span>
                    </div>

                    <div className="card-body flex-grow-1 overflow-auto" style={{ maxHeight: '380px' }}>
                      {directMessages.length === 0 ? (
                        <div className="text-center text-muted small py-5">
                          Aucun message pour l'instant. Démarrez la conversation !
                        </div>
                      ) : (
                        directMessages.map((m) => {
                          const mine = m.id_expediteur === user.id_utilisateur;
                          return (
                            <div key={m.id_message_direct} className={`d-flex mb-2 ${mine ? 'justify-content-end' : 'justify-content-start'}`}>
                              <div
                                className={`p-2 px-3 rounded-4 ${mine ? 'bg-success text-white' : 'bg-light text-dark border'}`}
                                style={{ maxWidth: '75%' }}
                              >
                                <div className="small">{m.contenu_texte}</div>
                                <div className={`text-end ${mine ? 'text-white-50' : 'text-muted'}`} style={{ fontSize: '0.7rem' }}>
                                  {new Date(m.date_envoi).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                      <div ref={messagesEndRef} />
                    </div>

                    <div className="card-footer bg-white border-top">
                      <form onSubmit={handleSendDirectMessage} className="d-flex gap-2">
                        <input
                          type="text"
                          className="form-control rounded-pill"
                          maxLength={2000}
                          placeholder="Écrire un message direct..."
                          value={dmInput}
                          onChange={(e) => setDmInput(e.target.value)}
                        />
                        <button type="submit" className="btn btn-success rounded-pill px-4" disabled={sendingDm || !dmInput.trim()}>
                          <i className="bi bi-send-fill"></i>
                        </button>
                      </form>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 4: ABONNEMENTS & VEILLE (PILLAR 2)                           */}
        {/* ================================================================ */}
        {activeTab === 'follows' && (
          <div className="row g-4">
            <div className="col-lg-5">
              <div className="card border-0 shadow-sm rounded-4 mb-3">
                <div className="card-body">
                  <h6 className="fw-bold mb-3"><i className="bi bi-plus-circle text-success me-2"></i>Suivre une Filière / Région</h6>
                  <form onSubmit={handleFollowFiliere} className="row g-2">
                    <div className="col-6">
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="Filière (ex: Manioc, Tomate)"
                        value={newFiliere}
                        onChange={(e) => setNewFiliere(e.target.value)}
                        required
                      />
                    </div>
                    <div className="col-6">
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="Région (optionnel)"
                        value={newFiliereRegion}
                        onChange={(e) => setNewFiliereRegion(e.target.value)}
                      />
                    </div>
                    <div className="col-12 d-grid">
                      <button type="submit" className="btn btn-sm btn-success rounded-pill">Activer cette veille</button>
                    </div>
                  </form>
                </div>
              </div>

              {cooperatives.length > 0 && (
                <div className="card border-0 shadow-sm rounded-4 mb-3">
                  <div className="card-body">
                    <h6 className="fw-bold mb-3"><i className="bi bi-diagram-3 text-success me-2"></i>Suivre une Coopérative</h6>
                    <form onSubmit={handleFollowCooperative} className="d-flex gap-2">
                      <select
                        className="form-select form-select-sm"
                        value={selectedCoopId}
                        onChange={(e) => setSelectedCoopId(e.target.value)}
                        required
                      >
                        <option value="">Choisir une coopérative...</option>
                        {cooperatives.map((c) => (
                          <option key={c.id_cooperative} value={c.id_cooperative}>
                            {c.nom_cooperative} ({c.localisation_siege})
                          </option>
                        ))}
                      </select>
                      <button type="submit" className="btn btn-sm btn-outline-success rounded-pill px-3">Suivre</button>
                    </form>
                  </div>
                </div>
              )}

              <div className="card border-0 shadow-sm rounded-4">
                <div className="card-header bg-white border-0 pt-3">
                  <h6 className="fw-bold mb-0">Mes Abonnements Actifs ({follows.length})</h6>
                </div>
                <div className="card-body">
                  {follows.length === 0 ? (
                    <p className="text-muted small mb-0">Aucun abonnement actif. Suivez des producteurs depuis l'Annuaire ou ajoutez une filière ci-dessus.</p>
                  ) : (
                    follows.map((f) => (
                      <div key={f.id_abonnement} className="d-flex justify-content-between align-items-center border-bottom py-2">
                        <div className="small">
                          {f.type_cible === 'Utilisateur' && f.cibleUtilisateur && (
                            <>
                              <span className="badge bg-success-subtle me-2">Acteur</span>
                              <strong>{f.cibleUtilisateur.prenom} {f.cibleUtilisateur.nom}</strong> ({f.cibleUtilisateur.type_acteur})
                            </>
                          )}
                          {f.type_cible === 'Cooperative' && f.cibleCooperative && (
                            <>
                              <span className="badge bg-light text-dark border me-2">Coopérative</span>
                              <strong>{f.cibleCooperative.nom_cooperative}</strong>
                            </>
                          )}
                          {f.type_cible === 'Filiere' && (
                            <>
                              <span className="badge bg-warning me-2">Filière</span>
                              <strong>{f.filiere_culture}</strong>
                              {f.region_cible && <span className="text-muted"> • {f.region_cible}</span>}
                            </>
                          )}
                        </div>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger rounded-pill py-0 px-2"
                          onClick={() => handleRemoveFollow(f.id_abonnement)}
                        >
                          <i className="bi bi-x"></i>
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Personalized Veille Feed */}
            <div className="col-lg-7">
              <div className="card border-0 shadow-sm rounded-4 mb-3">
                <div className="card-header bg-white border-0 pt-3">
                  <h6 className="fw-bold mb-0"><i className="bi bi-basket2-fill text-success me-2"></i>Lots correspondant à vos abonnements</h6>
                </div>
                <div className="card-body">
                  {veilleFeed.lots.length === 0 ? (
                    <p className="text-muted small mb-0">Aucun lot disponible ne correspond encore à vos abonnements.</p>
                  ) : (
                    veilleFeed.lots.map((lot) => (
                      <div key={lot.id_lot} className="border rounded-3 p-3 mb-2 d-flex justify-content-between align-items-center">
                        <div>
                          <strong>{lot.variete}</strong>
                          <span className="badge bg-light text-dark border ms-2">{lot.type_lot}</span>
                          <div className="small text-muted">
                            {lot.quantite_disponible} {lot.unite_mesure} • {lot.proprietaire?.prenom} {lot.proprietaire?.nom} ({lot.proprietaire?.localite || '—'})
                          </div>
                        </div>
                        <span className="fw-bold text-success">
                          {Number(lot.prix_unitaire).toLocaleString()} {lot.devise}/{lot.unite_mesure}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="card border-0 shadow-sm rounded-4">
                <div className="card-header bg-white border-0 pt-3">
                  <h6 className="fw-bold mb-0"><i className="bi bi-journal-richtext text-success me-2"></i>Articles techniques suivis</h6>
                </div>
                <div className="card-body">
                  {veilleFeed.articles.length === 0 ? (
                    <p className="text-muted small mb-0">Aucun article correspondant à vos abonnements.</p>
                  ) : (
                    veilleFeed.articles.map((art) => (
                      <div key={art.id_article} className="border-bottom py-2 d-flex justify-content-between align-items-center">
                        <div>
                          <a href={`/blog/${art.id_article}`} className="fw-semibold text-decoration-none text-dark">{art.titre}</a>
                          <div className="small text-muted">
                            Par {art.auteur?.prenom} {art.auteur?.nom} • {new Date(art.date_publication).toLocaleDateString('fr-FR')}
                          </div>
                        </div>
                        <a href={`/blog/${art.id_article}`} className="btn btn-sm btn-outline-success rounded-pill">Lire</a>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 5: COMMUNAUTÉS & FORUMS (PILLAR 5 — ROG-14)                  */}
        {/* ================================================================ */}
        {activeTab === 'communities' && (
          <div className="row g-4">
            {/* Left column: Community list & create form */}
            <div className="col-lg-4">
              <div className="card border-0 shadow-sm rounded-4 mb-3">
                <div className="card-body">
                  <div className="d-flex justify-content-between align-items-center mb-3">
                    <h6 className="fw-bold mb-0">Communautés ({communities.length})</h6>
                    <button
                      type="button"
                      className="btn btn-sm btn-success rounded-pill"
                      onClick={() => setShowCreateComm((v) => !v)}
                    >
                      <i className="bi bi-plus-lg me-1"></i> Créer
                    </button>
                  </div>

                  <form
                    className="d-flex gap-2 mb-3"
                    onSubmit={(e) => { e.preventDefault(); loadCommunities(); }}
                  >
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="Rechercher une filière, région..."
                      value={commSearch}
                      onChange={(e) => setCommSearch(e.target.value)}
                    />
                    <button type="submit" className="btn btn-sm btn-outline-secondary">
                      <i className="bi bi-search"></i>
                    </button>
                  </form>

                  {showCreateComm && (
                    <form onSubmit={handleCreateCommunity} className="border rounded-3 p-3 mb-3 bg-light">
                      <div className="mb-2">
                        <input
                          type="text"
                          className="form-control form-control-sm"
                          placeholder="Nom (ex: Filière Manioc Centre)"
                          value={newCommName}
                          onChange={(e) => setNewCommName(e.target.value)}
                          required
                        />
                      </div>
                      <div className="row g-2 mb-2">
                        <div className="col-6">
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            placeholder="Filière / Thème"
                            value={newCommFiliere}
                            onChange={(e) => setNewCommFiliere(e.target.value)}
                            required
                          />
                        </div>
                        <div className="col-6">
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            placeholder="Région (optionnel)"
                            value={newCommRegion}
                            onChange={(e) => setNewCommRegion(e.target.value)}
                          />
                        </div>
                      </div>
                      <div className="mb-2">
                        <textarea
                          className="form-control form-control-sm"
                          rows={2}
                          placeholder="Description..."
                          value={newCommDesc}
                          onChange={(e) => setNewCommDesc(e.target.value)}
                        />
                      </div>
                      <div className="mb-2">
                        <select
                          className="form-select form-select-sm"
                          value={newCommAccess}
                          onChange={(e) => setNewCommAccess(e.target.value as 'Publique' | 'Sur_Invitation')}
                        >
                          <option value="Publique">Publique (ouverte à tous)</option>
                          <option value="Sur_Invitation">Sur invitation uniquement (ROG-14)</option>
                        </select>
                      </div>
                      <button type="submit" className="btn btn-sm btn-success w-100 rounded-pill">Créer la communauté</button>
                    </form>
                  )}

                  <div className="d-flex flex-column gap-2">
                    {communities.length === 0 ? (
                      <p className="text-muted small mb-0">Aucune communauté créée pour le moment. Soyez le premier !</p>
                    ) : (
                      communities.map((comm) => (
                        <div
                          key={comm.id_communaute}
                          className={`border rounded-3 p-3 ${selectedComm?.id_communaute === comm.id_communaute ? 'border-success bg-success-subtle' : 'bg-white'}`}
                          style={{ cursor: 'pointer' }}
                          onClick={() => {
                            setSelectedComm(comm);
                            setCommPostTypeFilter('');
                            loadCommunityPosts(comm.id_communaute, '');
                          }}
                        >
                          <div className="d-flex justify-content-between align-items-start">
                            <strong className="small">{comm.nom_communaute}</strong>
                            {comm.type_acces === 'Sur_Invitation' && (
                              <span className="badge bg-dark" title="Sur invitation"><i className="bi bi-lock-fill"></i></span>
                            )}
                          </div>
                          <div className="small text-muted">
                            {comm.filiere_theme}{comm.region ? ` • ${comm.region}` : ''}
                          </div>
                          <div className="small text-muted mt-1 d-flex justify-content-between">
                            <span>{comm.nombre_membres} membre(s) • {comm.nombre_publications} post(s)</span>
                            {comm.est_membre && <span className="badge bg-success">{comm.mon_role}</span>}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Right column: Selected community feed */}
            <div className="col-lg-8">
              {!selectedComm ? (
                <div className="card border-0 shadow-sm rounded-4 p-5 text-center text-muted">
                  <i className="bi bi-globe2 fs-1 mb-2"></i>
                  <p className="mb-0">Sélectionnez une communauté à gauche pour consulter ses discussions, Q&A et besoins groupés.</p>
                </div>
              ) : (
                <div className="card border-0 shadow-sm rounded-4">
                  <div className="card-header bg-white border-bottom py-3">
                    <div className="d-flex flex-wrap justify-content-between align-items-start gap-2">
                      <div>
                        <h5 className="fw-bold mb-1">{selectedComm.nom_communaute}</h5>
                        <div className="small text-muted">
                          <span className="badge bg-success-subtle text-success me-2">{selectedComm.filiere_theme}</span>
                          {selectedComm.region && <span className="me-2"><i className="bi bi-geo-alt me-1"></i>{selectedComm.region}</span>}
                          <span>{selectedComm.nombre_membres} membre(s)</span>
                        </div>
                        {selectedComm.description && <p className="small text-secondary mt-2 mb-0">{selectedComm.description}</p>}
                      </div>
                      <div>
                        {selectedComm.est_membre ? (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger rounded-pill"
                            onClick={() => handleLeaveCommunity(selectedComm.id_communaute)}
                          >
                            Quitter
                          </button>
                        ) : selectedComm.type_acces === 'Publique' ? (
                          <button
                            type="button"
                            className="btn btn-sm btn-success rounded-pill px-3"
                            onClick={() => handleJoinCommunity(selectedComm.id_communaute)}
                          >
                            <i className="bi bi-plus-circle me-1"></i> Rejoindre
                          </button>
                        ) : (
                          <span className="badge bg-dark">Sur invitation uniquement (ROG-14)</span>
                        )}
                      </div>
                    </div>

                    {/* Admin/Moderator invite partner bar */}
                    {(selectedComm.mon_role === 'Admin' || selectedComm.mon_role === 'Moderateur') && connections.accepted.length > 0 && (
                      <form onSubmit={handleInviteToCommunity} className="d-flex gap-2 mt-3 pt-2 border-top">
                        <select
                          className="form-select form-select-sm"
                          value={inviteMemberId}
                          onChange={(e) => setInviteMemberId(e.target.value)}
                        >
                          <option value="">Inviter un de vos partenaires dans cette communauté...</option>
                          {connections.accepted.map((c) => (
                            <option key={c.partenaire.id_utilisateur} value={c.partenaire.id_utilisateur}>
                              {c.partenaire.prenom} {c.partenaire.nom} ({c.partenaire.type_acteur})
                            </option>
                          ))}
                        </select>
                        <button type="submit" className="btn btn-sm btn-outline-primary rounded-pill px-3 text-nowrap" disabled={!inviteMemberId}>
                          Ajouter membre
                        </button>
                      </form>
                    )}
                  </div>

                  <div className="card-body">
                    {/* New post form (members only) */}
                    {selectedComm.est_membre && (
                      <form onSubmit={handleCreatePost} className="border rounded-4 p-3 mb-4 bg-light">
                        <div className="row g-2 mb-2">
                          <div className="col-md-4">
                            <select
                              className="form-select form-select-sm"
                              value={newPostType}
                              onChange={(e) => setNewPostType(e.target.value as any)}
                            >
                              <option value="Discussion">💬 Discussion</option>
                              <option value="Question">❓ Question / Conseil</option>
                              <option value="Besoin_Groupe">📦 Besoin Groupé (Intrants / Transport)</option>
                              <option value="Alerte_Marche">📈 Alerte Marché / Prix</option>
                            </select>
                          </div>
                          <div className="col-md-8">
                            <input
                              type="text"
                              className="form-control form-control-sm"
                              placeholder="Titre de la publication..."
                              value={newPostTitle}
                              onChange={(e) => setNewPostTitle(e.target.value)}
                            />
                          </div>
                        </div>
                        <textarea
                          className="form-control form-control-sm mb-2"
                          rows={2}
                          placeholder="Partagez une question, un besoin groupé ou une information de terrain..."
                          value={newPostContent}
                          onChange={(e) => setNewPostContent(e.target.value)}
                          required
                        />
                        <div className="text-end">
                          <button type="submit" className="btn btn-sm btn-success rounded-pill px-4">Publier</button>
                        </div>
                      </form>
                    )}

                    {/* Filter posts by type */}
                    <div className="d-flex flex-wrap gap-2 mb-3">
                      {['', 'Discussion', 'Question', 'Besoin_Groupe', 'Alerte_Marche'].map((t) => (
                        <button
                          key={t || 'all'}
                          type="button"
                          className={`btn btn-sm rounded-pill ${commPostTypeFilter === t ? 'btn-dark' : 'btn-outline-secondary'}`}
                          onClick={() => {
                            setCommPostTypeFilter(t);
                            loadCommunityPosts(selectedComm.id_communaute, t);
                          }}
                        >
                          {t ? POST_TYPE_META[t]?.label : 'Tout'}
                        </button>
                      ))}
                    </div>

                    {/* Posts list */}
                    {commPosts.length === 0 ? (
                      <p className="text-muted small text-center py-4 mb-0">
                        {selectedComm.type_acces === 'Sur_Invitation' && !selectedComm.est_membre
                          ? 'Rejoignez cette communauté sur invitation pour consulter ses publications.'
                          : 'Aucune publication pour le moment.'}
                      </p>
                    ) : (
                      commPosts.map((post) => {
                        const meta = POST_TYPE_META[post.type_publication] || POST_TYPE_META.Discussion;
                        const canDelete =
                          post.id_auteur === user.id_utilisateur ||
                          user.is_admin === true ||
                          selectedComm.mon_role === 'Admin' ||
                          selectedComm.mon_role === 'Moderateur';

                        return (
                          <div key={post.id_publication} className="border rounded-4 p-3 mb-3">
                            <div className="d-flex justify-content-between align-items-start mb-1">
                              <div>
                                <span className={`badge ${meta.badgeClass} me-2`}>
                                  <i className={`bi ${meta.icon} me-1`}></i>{meta.label}
                                </span>
                                <strong className="small">{post.auteur?.prenom} {post.auteur?.nom}</strong>
                                <span className="text-muted small ms-1">({post.auteur?.type_acteur})</span>
                              </div>
                              <div className="d-flex align-items-center gap-2">
                                <small className="text-muted">{new Date(post.date_publication).toLocaleDateString('fr-FR')}</small>
                                {canDelete && (
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-link text-danger p-0"
                                    onClick={() => handleDeletePost(post.id_publication)}
                                    title="Supprimer"
                                  >
                                    <i className="bi bi-trash"></i>
                                  </button>
                                )}
                              </div>
                            </div>

                            {post.titre && <h6 className="fw-bold mt-2 mb-1">{post.titre}</h6>}
                            <p className="small mb-2" style={{ whiteSpace: 'pre-wrap' }}>{post.contenu}</p>

                            {/* Threaded replies */}
                            {post.reponses && post.reponses.length > 0 && (
                              <div className="ps-3 border-start border-2 mt-2">
                                {post.reponses.map((rep: any) => (
                                  <div key={rep.id_publication} className="bg-light rounded-3 p-2 mb-2 small">
                                    <div className="d-flex justify-content-between">
                                      <strong>{rep.auteur?.prenom} {rep.auteur?.nom} <span className="fw-normal text-muted">({rep.auteur?.type_acteur})</span></strong>
                                      <span className="text-muted" style={{ fontSize: '0.72rem' }}>
                                        {new Date(rep.date_publication).toLocaleDateString('fr-FR')}
                                      </span>
                                    </div>
                                    <div className="mt-1">{rep.contenu}</div>
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Inline reply composer */}
                            {selectedComm.est_membre && (
                              <div className="d-flex gap-2 mt-2">
                                <input
                                  type="text"
                                  className="form-control form-control-sm rounded-pill"
                                  placeholder="Répondre à cette publication..."
                                  value={replyDrafts[post.id_publication] || ''}
                                  onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [post.id_publication]: e.target.value }))}
                                />
                                <button
                                  type="button"
                                  className="btn btn-sm btn-outline-success rounded-pill px-3"
                                  onClick={() => handleReplyPost(post.id_publication)}
                                >
                                  Répondre
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default NetworkPage;
