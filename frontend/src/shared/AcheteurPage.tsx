import React, { useState, useEffect, useRef } from 'react';
import UserProfileModal from './UserProfileModal';
import GlobalSearchBar from './GlobalSearchBar';
import LotDetailsModal from './LotDetailsModal';
import NetworkNavAlerts from './NetworkNavAlerts';
import TrajetDetailsModal from './TrajetDetailsModal';

// ============================================================================
// TYPES
// ============================================================================
export interface RoleConfig {
  /** Couleur principale de la marque pour ce rôle */
  brandColor: string;
  /** Libellé affiché dans la navbar */
  label: string;
  /** Icône Bootstrap Icons (ex: "bi-shop-window") */
  icon: string;
  /** Badge court affiché à côté du nom (ex: "GSS") */
  badge: string;
  /** Si vrai, seuls les lots avec vente_au_detail=true sont affichés */
  onlyRetail: boolean;
  /** Titre de la section marketplace */
  marketplaceTitle: string;
  /** Message vide si aucun lot */
  emptyMessage: string;
  /** Libellé du bouton d'action sur chaque carte */
  bidButtonLabel: string;
}

interface AcheteurPageProps {
  user: any;
  onLogout: () => void;
  lots: any[];
  onRefresh?: () => void;
  config: RoleConfig;
}

// ============================================================================
// COMPOSANT
// ============================================================================
const AcheteurPage: React.FC<AcheteurPageProps> = ({ user, onLogout, lots, onRefresh, config }) => {
  const [biddingLot, setBiddingLot] = useState<any | null>(null);
  const [bidAmount, setBidAmount] = useState('');
  const [bidQuantity, setBidQuantity] = useState('');
  const [searchResultLot, setSearchResultLot] = useState<any | null>(null);
  const [selectedTrajet, setSelectedTrajet] = useState<any | null>(null);
  const [notification, setNotification] = useState<{ msg: string; ok: boolean } | null>(null);

  // Mes Offres (bids soumises par l'acheteur)
  const [myBids, setMyBids] = useState<any[]>([]);
  const [activeChatBid, setActiveChatBid] = useState<any | null>(null);
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [activeTab, setActiveTab] = useState<'marketplace' | 'mesbids' | 'commandes'>('marketplace');
  const activeChatBidRef = useRef<any | null>(null);

  useEffect(() => {
    activeChatBidRef.current = activeChatBid;
  }, [activeChatBid]);

  // Mes Commandes (OP-07/OP-08)
  const [mesCommandes, setMesCommandes] = useState<any[]>([]);
  const [highlightedCommandeId, setHighlightedCommandeId] = useState<string | null>(null);
  const [confirmingReceptionId, setConfirmingReceptionId] = useState<string | null>(null);

  // Incident modal (OP-08 RS-08.2)
  const [incidentCmd, setIncidentCmd] = useState<any | null>(null);
  const [incidentMotif, setIncidentMotif] = useState('');
  const [incidentSubmitting, setIncidentSubmitting] = useState(false);

  // Republish received lot for B2C retail (Détaillant / Grossiste)
  const [retailCmd, setRetailCmd] = useState<any | null>(null);
  const [retailForm, setRetailForm] = useState({
    variete: '',
    quantite_disponible: '',
    unite_mesure: 'Kg',
    prix_unitaire: '',
    devise: 'FCFA',
    description: '',
    photoUrl: ''
  });
  const [retailSubmitting, setRetailSubmitting] = useState(false);

  // Notation (OP-08 RS-08.3)
  const [ratingTarget, setRatingTarget] = useState<any | null>(null);
  const [ratingCommandeId, setRatingCommandeId] = useState('');
  const [ratingNote, setRatingNote] = useState(5);
  const [ratingComment, setRatingComment] = useState('');

  // Transport (OP-09 / OP-10)
  const [transportCmd, setTransportCmd] = useState<any | null>(null);
  const [transportLieu, setTransportLieu] = useState({ chargement: '', livraison: '' });
  const [transportDate, setTransportDate] = useState('');
  const [candidaturesTrajet, setCandidaturesTrajet] = useState<any[]>([]);
  const [candidaturesTrajetId, setCandidaturesTrajetId] = useState('');

  // Filtre les lots selon le rôle
  const availableLots = lots.filter((lot: any) => {
    if (lot.statut_lot === 'Archivé') return false;
    if (config.onlyRetail && !lot.vente_au_detail) return false;
    return true;
  });

  const showNotif = (msg: string, ok = true) => {
    setNotification({ msg, ok });
    setTimeout(() => setNotification(null), 5000);
  };

  // Récupérer mes bids depuis l'API
  const fetchMyBids = () => {
    const token = localStorage.getItem('agp_token');
    if (!token) return;
    fetch('/api/bids/my', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(res => res.ok ? res.json() : [])
      .then(data => setMyBids(data))
      .catch(() => setMyBids([]));
  };

  useEffect(() => {
    fetchMyBids();
    const interval = setInterval(fetchMyBids, 15000); // Polling toutes les 15s
    return () => clearInterval(interval);
  }, []);

  // Ouvrir le chat d'un bid
  const openChat = (bid: any) => {
    setActiveChatBid(bid);
    activeChatBidRef.current = bid;
    setChatMessages(bid.messages || []);
    const token = localStorage.getItem('agp_token');
    if (token) {
      fetch(`/api/bids/${bid.id_bid}/messages`, {
        headers: { Authorization: `Bearer ${token}` }
      })
        .then(res => (res.ok ? res.json() : []))
        .then(data => {
          if (Array.isArray(data)) setChatMessages(data);
        })
        .catch(() => {});
    }
  };

  // Real-time WebSocket sync for bid chat & status updates (zero page refresh)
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
        if (data.type === 'BID_MESSAGE' && data.message) {
          if (activeChatBidRef.current?.id_bid === data.id_bid) {
            setChatMessages((prev) => {
              if (prev.some((m) => m.id_message === data.message.id_message)) return prev;
              return [...prev, data.message];
            });
          }
          fetchMyBids();
        } else if (data.type === 'BID_STATUS') {
          fetchMyBids();
          if (activeChatBidRef.current?.id_bid === data.id_bid && data.statut_bid) {
            setActiveChatBid((prev: any) => (prev ? { ...prev, statut_bid: data.statut_bid } : prev));
          }
        } else if (
          data.type === 'TRANSPORT_NEW' ||
          data.type === 'TRANSPORT_CANDIDATURE' ||
          data.type === 'TRANSPORT_ASSIGNED' ||
          data.type === 'TRANSPORT_DELIVERED' ||
          data.type === 'COMMANDE_CONFIRM' ||
          data.type === 'COMMANDE_CLOSED' ||
          data.type === 'COMMANDE_INCIDENT' ||
          data.type === 'EVALUATION_NEW'
        ) {
          fetchCommandes();
        }
      } catch {
        // ignore malformed frames
      }
    };
    return () => ws.close();
  }, []);

  // Lightweight 3s fallback sync while activeChatBid is open
  useEffect(() => {
    if (!activeChatBid) return;
    const bidId = activeChatBid.id_bid;
    const timer = setInterval(() => {
      const token = localStorage.getItem('agp_token');
      if (!token) return;
      fetch(`/api/bids/${bidId}/messages`, {
        headers: { Authorization: `Bearer ${token}` }
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((msgs) => {
          if (Array.isArray(msgs)) setChatMessages(msgs);
        })
        .catch(() => {});
    }, 3000);
    return () => clearInterval(timer);
  }, [activeChatBid]);

  // Deep-link / clickable notification handler: switch to Mes Offres & open that bid chat
  useEffect(() => {
    const openByBidId = (bidId: string) => {
      if (!/^[0-9a-f-]{36}$/i.test(bidId)) return;
      const token = localStorage.getItem('agp_token');
      if (!token) return;
      fetch(`/api/bids/${encodeURIComponent(bidId)}`, {
        headers: { Authorization: `Bearer ${token}` }
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((bid) => {
          if (bid && bid.id_bid) {
            setActiveTab('mesbids');
            openChat(bid);
            fetchMyBids();
          }
        })
        .catch(() => {});
    };

    const urlBid = new URLSearchParams(window.location.search).get('bid');
    if (urlBid) {
      openByBidId(urlBid);
      window.history.replaceState({}, '', window.location.pathname);
    }

    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      if (detail?.id_bid) openByBidId(detail.id_bid);
    };
    window.addEventListener('agp:open-bid', handler);
    return () => window.removeEventListener('agp:open-bid', handler);
  }, []);

  // Deep-link / clickable notification handler: switch to Mes Commandes & open transport offer details
  useEffect(() => {
    const openByTrajetId = (trajetId: string) => {
      if (!/^[0-9a-f-]{36}$/i.test(trajetId)) return;
      const token = localStorage.getItem('agp_token');
      if (!token) return;
      fetch(`/api/trajets/${encodeURIComponent(trajetId)}`, {
        headers: { Authorization: `Bearer ${token}` }
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((trajet) => {
          if (trajet && trajet.id_trajet) {
            setActiveTab('commandes');
            setSelectedTrajet(trajet);
            fetchCommandes();
          }
        })
        .catch(() => {});
    };

    const urlTrajet = new URLSearchParams(window.location.search).get('trajet');
    if (urlTrajet) {
      openByTrajetId(urlTrajet);
      window.history.replaceState({}, '', window.location.pathname);
    }

    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      if (detail?.id_trajet) openByTrajetId(detail.id_trajet);
    };
    window.addEventListener('agp:open-trajet', handler);
    return () => window.removeEventListener('agp:open-trajet', handler);
  }, []);

  // Deep-link / clickable notification handler: switch to Mes Commandes & highlight that order
  useEffect(() => {
    const openByCommandeId = (commandeId: string) => {
      if (!/^[0-9a-f-]{36}$/i.test(commandeId)) return;
      setActiveTab('commandes');
      setHighlightedCommandeId(commandeId);
      fetchCommandes();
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

  // Envoyer un message chat dans un bid
  const sendChatMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChatBid || !chatInput.trim()) return;
    const token = localStorage.getItem('agp_token');
    fetch(`/api/bids/${activeChatBid.id_bid}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ contenu_texte: chatInput.trim() })
    })
      .then(res => (res.ok ? res.json() : null))
      .then(msg => {
        if (msg) {
          setChatMessages(prev => {
            if (prev.some((m) => m.id_message === msg.id_message)) return prev;
            return [...prev, msg];
          });
          setChatInput('');
        }
      })
      .catch(() => {});
  };

  // ============================================================================
  // COMMANDES (OP-07 / OP-08)
  // ============================================================================

  const fetchCommandes = () => {
    const token = localStorage.getItem('agp_token');
    if (!token) return;
    fetch('/api/commandes/me', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then(res => res.ok ? res.json() : { en_tant_qu_acheteur: [] })
      .then(data => {
        setMesCommandes(data.en_tant_qu_acheteur || []);
      })
      .catch(() => setMesCommandes([]));
  };

  // OP-08: Double Confirmation — Acheteur confirme la réception physique (sans gestion financière)
  const confirmAcheteur = (commandeId: string) => {
    const token = localStorage.getItem('agp_token');
    fetch(`/api/commandes/${encodeURIComponent(commandeId)}/confirm-acheteur`, {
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
        setConfirmingReceptionId(null);
        showNotif(data.message || 'Confirmation de réception enregistrée.');
        fetchCommandes();
      })
      .catch(err => showNotif(err.message || 'Erreur lors de la confirmation.', false));
  };

  // OP-08 RS-08.2: Signaler un incident de livraison / non-conformité
  const submitIncident = (e: React.FormEvent) => {
    e.preventDefault();
    if (!incidentCmd || incidentMotif.trim().length < 5 || incidentSubmitting) return;
    setIncidentSubmitting(true);
    const token = localStorage.getItem('agp_token');
    fetch(`/api/commandes/${encodeURIComponent(incidentCmd.id_commande)}/incident`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ motif: incidentMotif.trim() })
    })
      .then(async res => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur');
        return data;
      })
      .then(data => {
        showNotif(data.message || 'Incident enregistré et notifié aux partenaires.');
        setIncidentCmd(null);
        setIncidentMotif('');
        fetchCommandes();
      })
      .catch(err => showNotif(err.message || 'Erreur lors du signalement.', false))
      .finally(() => setIncidentSubmitting(false));
  };

  // Remise en vente au détail (B2C) depuis une commande clôturée
  const openRetailPublishModal = (cmd: any) => {
    const comp = cmd.compositions?.[0];
    const lot = comp?.lot;
    const vendeur = lot?.proprietaire;
    const photoUrl = lot?.photos?.[0]?.chemin_url || '';
    const dateStr = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
    setRetailCmd(cmd);
    setRetailForm({
      variete: lot?.variete || '',
      quantite_disponible: comp ? String(Number(comp.quantite_commandee)) : '',
      unite_mesure: lot?.unite_mesure || 'Kg',
      prix_unitaire: comp ? String(Number(comp.prix_unitaire_facture)) : '',
      devise: cmd.devise || 'FCFA',
      description: `Produit réceptionné le ${dateStr}${vendeur ? ` — Origine : ${vendeur.prenom} ${vendeur.nom}${vendeur.localite ? ` (${vendeur.localite})` : ''}` : ''}. Disponible en vente au détail.`,
      photoUrl
    });
  };

  const submitRetailPublish = (e: React.FormEvent) => {
    e.preventDefault();
    if (!retailCmd || retailSubmitting) return;
    setRetailSubmitting(true);
    const token = localStorage.getItem('agp_token');
    fetch('/api/lots', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({
        variete: retailForm.variete.trim(),
        quantite_disponible: parseFloat(retailForm.quantite_disponible),
        unite_mesure: retailForm.unite_mesure,
        prix_unitaire: parseFloat(retailForm.prix_unitaire),
        devise: retailForm.devise,
        type_lot: 'Détail',
        vente_au_detail: true,
        description: retailForm.description.trim(),
        photos: retailForm.photoUrl ? [retailForm.photoUrl] : []
      })
    })
      .then(async res => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur lors de la publication');
        return data;
      })
      .then(() => {
        showNotif('Offre publiée en vente au détail (B2C) avec succès ! Les consommateurs finaux peuvent désormais la consulter.');
        setRetailCmd(null);
        if (onRefresh) onRefresh();
      })
      .catch(err => showNotif(err.message || 'Impossible de publier en vente au détail.', false))
      .finally(() => setRetailSubmitting(false));
  };

  // Rating modal helpers (OP-08 RS-08.3 — Producteur & Transporteur)
  const openRatingModal = (targetUser: any, commandeId: string, roleLabel?: string) => {
    setRatingTarget({ ...targetUser, roleLabel: roleLabel || targetUser.type_acteur });
    setRatingCommandeId(commandeId);
    setRatingNote(5);
    setRatingComment('');
    const bs = (window as any).bootstrap;
    const el = document.getElementById('acheteurRatingModal');
    if (el) bs.Modal.getOrCreateInstance(el).show();
  };

  const submitRating = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ratingTarget) return;
    const token = localStorage.getItem('agp_token');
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
      .then(async res => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur');
        return data;
      })
      .then(() => {
        showNotif('Merci pour votre évaluation !');
        const bs = (window as any).bootstrap;
        const el = document.getElementById('acheteurRatingModal');
        if (el) { const inst = bs.Modal.getInstance(el); if (inst) inst.hide(); }
        setRatingTarget(null);
        fetchCommandes();
      })
      .catch(err => showNotif(err.message || 'Erreur lors de la notation.', false));
  };

  // ============================================================================
  // TRANSPORT (OP-09 : Créer offre de transport / OP-10 : Affecter transporteur)
  // ============================================================================

  const openTransportModal = (cmd: any) => {
    const comp = cmd.compositions?.[0];
    const vendeur = comp?.lot?.proprietaire;
    setTransportCmd(cmd);
    setTransportLieu({
      chargement: vendeur?.localite || '',
      livraison: user.localite || ''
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
        showNotif('🚚 Offre de transport publiée ! Les transporteurs peuvent maintenant soumettre leurs candidatures.');
        closeModal('transportOfferModal');
        setTransportCmd(null);
        fetchCommandes();
      })
      .catch(err => showNotif(`❌ ${err.message}`, false));
  };

  const openCandidatures = (trajetId: string) => {
    setCandidaturesTrajetId(trajetId);
    const token = localStorage.getItem('agp_token');
    if (!token) return;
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
        showNotif('✅ Transporteur affecté avec succès !');
        closeModal('candidaturesModal');
        fetchCommandes();
      })
      .catch(err => showNotif(`❌ ${err.message}`, false));
  };

  const openBidModal = (lot: any) => {
    setBiddingLot(lot);
    setBidAmount('');
    setBidQuantity(String(lot.quantite_disponible || ''));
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

  const submitBid = (e: React.FormEvent) => {
    e.preventDefault();
    if (!biddingLot || !bidAmount || parseFloat(bidAmount) <= 0) {
      showNotif('⚠️ Veuillez saisir un montant valide.', false);
      return;
    }
    const qty = parseFloat(bidQuantity);
    if (!qty || qty <= 0 || qty > (biddingLot.quantite_disponible || 0)) {
      showNotif(`⚠️ La quantité doit être entre 1 et ${biddingLot.quantite_disponible} ${biddingLot.unite_mesure}s.`, false);
      return;
    }

    const token = localStorage.getItem('agp_token');
    fetch('/api/bids', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({
        id_lot: biddingLot.id_lot,
        prix_offert: parseFloat(bidAmount),
        quantite_proposee: qty,
        devise: biddingLot.devise || 'FCFA'
      })
    })
      .then(async (res) => {
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || 'Erreur lors de la soumission.');
        }
        return res.json();
      })
      .then(() => {
        showNotif(
          `✅ Offre de ${qty} ${biddingLot.unite_mesure}s à ${parseFloat(bidAmount).toLocaleString()} ${biddingLot.devise || 'FCFA'} soumise sur "${biddingLot.variete}". Le producteur a été notifié.`
        );
        closeModal('acheteurBidModal');
        setBidAmount('');
        setBidQuantity('');
        setBiddingLot(null);
        fetchMyBids();
        setActiveTab('mesbids');
      })
      .catch((err) => {
        showNotif(`⚠️ ${err.message}`, false);
      });
  };

  const regionCount = [...new Set(
    availableLots.map((l: any) => l.proprietaire?.localite).filter(Boolean)
  )].length;

  return (
    <div className="min-vh-100 bg-light">

      {/* ------------------------------------------------------------------ */}
      {/* NAVBAR                                                              */}
      {/* ------------------------------------------------------------------ */}
      <nav
        className="navbar navbar-expand-lg navbar-dark fixed-top shadow-sm"
        style={{ backgroundColor: config.brandColor }}
      >
        <div className="container-fluid px-4">
          <a className="navbar-brand fw-bold" href="#">
            <i className={`bi ${config.icon} me-2`}></i>
            AgriPartners — {config.label}
          </a>

          {/* BARRE DE RECHERCHE CENTRALE */}
          <div className="mx-auto" style={{ flex: 1, maxWidth: '500px' }}>
            <GlobalSearchBar lots={availableLots} onResultClick={(lot) => setSearchResultLot(lot)} />
          </div>

          <div className="d-flex align-items-center ms-auto gap-3">
            {/* Réseau B2B */}
            <a
              href="/network"
              className="btn btn-light text-dark btn-sm fw-bold rounded-pill px-3 d-flex align-items-center"
            >
              <i className="bi bi-people-fill text-success me-1"></i>
              Réseau B2B
            </a>

            {/* Messages & Notifications actionnables */}
            <NetworkNavAlerts />

            {/* Nom utilisateur */}
            <div 
              className="text-white d-flex align-items-center" 
              style={{ cursor: 'pointer' }}
              data-bs-toggle="modal" 
              data-bs-target="#userProfileModal"
            >
              <i className="bi bi-person-circle fs-4 me-2"></i>
              <span className="fw-medium text-decoration-underline-hover">{user.prenom} {user.nom}</span>
              <span
                className="badge ms-2"
                style={{ backgroundColor: 'rgba(255,255,255,0.25)', fontSize: '0.65rem' }}
              >{config.badge}</span>
            </div>

            {/* Déconnexion */}
            <button
              className="btn btn-outline-light btn-sm d-flex align-items-center"
              onClick={onLogout}
            >
              <i className="bi bi-box-arrow-right me-2"></i>Déconnexion
            </button>
          </div>
        </div>
      </nav>

      {/* ------------------------------------------------------------------ */}
      {/* NOTIFICATION FLOTTANTE                                              */}
      {/* ------------------------------------------------------------------ */}
      {notification && (
        <div
          className={`alert ${notification.ok ? 'alert-success' : 'alert-warning'} alert-dismissible shadow`}
          style={{
            position: 'fixed', top: '75px', left: '50%',
            transform: 'translateX(-50%)', zIndex: 9999,
            minWidth: '360px', maxWidth: '680px', borderRadius: '12px'
          }}
        >
          {notification.msg}
          <button type="button" className="btn-close" onClick={() => setNotification(null)}></button>
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* CONTENU PRINCIPAL                                                   */}
      {/* ------------------------------------------------------------------ */}
      <div className="container-fluid" style={{ marginTop: '90px' }}>
        <div className="row p-4">

          {/* En-tête avec onglets */}
          <div className="col-12 mb-4">
            <div className="d-flex justify-content-between align-items-center flex-wrap gap-3">
              <div>
                <ul className="nav nav-pills" role="tablist">
                  <li className="nav-item">
                    <button
                      className={`nav-link fw-bold ${activeTab === 'marketplace' ? 'active' : ''}`}
                      style={activeTab === 'marketplace' ? { backgroundColor: config.brandColor } : {}}
                      onClick={() => setActiveTab('marketplace')}
                    >
                      <i className="bi bi-grid-3x3-gap-fill me-2"></i>
                      {config.marketplaceTitle}
                      <span className="badge bg-white ms-2" style={{ color: config.brandColor }}>{availableLots.length}</span>
                    </button>
                  </li>
                  <li className="nav-item ms-2">
                    <button
                      className={`nav-link fw-bold ${activeTab === 'mesbids' ? 'active' : ''}`}
                      style={activeTab === 'mesbids' ? { backgroundColor: config.brandColor } : {}}
                      onClick={() => { setActiveTab('mesbids'); fetchMyBids(); }}
                    >
                      <i className="bi bi-receipt-cutoff me-2"></i>
                      Mes Offres
                      {myBids.filter((b: any) => b.statut_bid === 'En attente').length > 0 && (
                        <span className="badge bg-warning text-dark ms-2">
                          {myBids.filter((b: any) => b.statut_bid === 'En attente').length}
                        </span>
                      )}
                    </button>
                  </li>
                  <li className="nav-item ms-2">
                    <button
                      className={`nav-link fw-bold ${activeTab === 'commandes' ? 'active' : ''}`}
                      style={activeTab === 'commandes' ? { backgroundColor: config.brandColor } : {}}
                      onClick={() => { setActiveTab('commandes'); fetchCommandes(); }}
                    >
                      <i className="bi bi-receipt me-2"></i>
                      Commandes
                      {mesCommandes.filter((c: any) => c.statut_commande === 'Initiée').length > 0 && (
                        <span className="badge bg-danger ms-2">
                          {mesCommandes.filter((c: any) => c.statut_commande === 'Initiée').length}
                        </span>
                      )}
                    </button>
                  </li>
                </ul>
              </div>

              {/* Portefeuille */}
              <div
                className="card border-0 shadow-sm px-4 py-2"
                style={{ borderRadius: '14px', borderLeft: `4px solid ${config.brandColor}` }}
              >
                <div className="text-muted" style={{ fontSize: '0.7rem' }}>💰 Portefeuille</div>
                <div className="fw-bold" style={{ color: config.brandColor }}>
                  {(user.solde_portefeuille || 0).toLocaleString()} FCFA
                </div>
              </div>
            </div>
          </div>

          {/* ================================================================ */}
          {/* TAB: MARKETPLACE                                                 */}
          {/* ================================================================ */}
          {activeTab === 'marketplace' && (
            <>
              {/* ---- COLONNE GAUCHE : Marketplace ---- */}
              <div className="col-md-8">
                {availableLots.length === 0 ? (
                  <div className="card border-0 shadow-sm rounded-4 p-5 text-center bg-white">
                    <i className="bi bi-basket d-block mb-3" style={{ fontSize: '3rem', color: config.brandColor }}></i>
                    <h5 className="fw-bold text-dark">Aucune offre disponible</h5>
                    <p className="text-muted mx-auto" style={{ maxWidth: '400px' }}>{config.emptyMessage}</p>
                  </div>
                ) : (
                  <div className="row">
                {availableLots.map((lot: any, idx: number) => (
                  <div className="col-md-6 mb-4" key={`lot-${lot.id_lot || idx}`}>
                    <div className="card shadow-sm border-0 h-100 rounded-4 overflow-hidden">

                      {/* Image */}
                      <div className="position-relative">
                        <img
                          src={lot.chemin_url}
                          className="card-img-top"
                          alt={lot.variete}
                          style={{ height: '180px', objectFit: 'cover' }}
                        />
                        <span
                          className="position-absolute top-0 end-0 m-2 badge rounded-pill text-white shadow-sm"
                          style={{ backgroundColor: config.brandColor }}
                        >{lot.type_lot}</span>
                        {lot.premium && (
                          <span className="position-absolute top-0 start-0 m-2 badge bg-warning text-dark">
                            <i className="bi bi-award-fill me-1"></i>Premium
                          </span>
                        )}
                        {lot.vente_au_detail && (
                          <span className="position-absolute bottom-0 start-0 m-2 badge bg-info text-dark">
                            <i className="bi bi-tag-fill me-1"></i>Vente au détail
                          </span>
                        )}
                      </div>

                      {/* Corps */}
                      <div className="card-body">
                        <div className="d-flex justify-content-between align-items-start mb-1">
                          <h5 className="card-title fw-bold mb-0 fs-6">{lot.variete}</h5>
                          <span className="badge bg-success ms-1">Disponible</span>
                        </div>

                        <h5 className="fw-bold mb-2" style={{ color: config.brandColor }}>
                          {lot.prix_unitaire?.toLocaleString()} {lot.devise}
                          <span className="text-muted fw-normal fs-6"> / {lot.unite_mesure}</span>
                        </h5>

                        <p
                          className="text-muted mb-2"
                          style={{
                            fontSize: '0.8rem',
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden'
                          }}
                        >{lot.description}</p>

                        <hr className="my-2" />

                        <div className="d-flex justify-content-between text-muted small mb-2">
                          <span><i className="bi bi-box me-1"></i>{lot.quantite_disponible} {lot.unite_mesure}s</span>
                          <span><i className="bi bi-geo-alt me-1"></i>{lot.localisation}</span>
                        </div>

                        {/* Vendeur : Offre collective Coopérative vs Offre individuelle Producteur */}
                        {lot.cooperative ? (
                          <div
                            className="p-2 small"
                            style={{
                              borderRadius: '6px',
                              backgroundColor: '#F5F6F4',
                              borderLeft: '3px solid #1B4332'
                            }}
                          >
                            <div className="d-flex justify-content-between align-items-center">
                              <strong style={{ color: '#1B4332' }}>
                                <i className="bi bi-diagram-3-fill me-1"></i>
                                {lot.cooperative.nom_cooperative}
                              </strong>
                              <span className="badge text-white" style={{ backgroundColor: '#1B4332', fontSize: '0.65rem', borderRadius: '4px' }}>
                                Lot collectif
                              </span>
                            </div>
                            <span className="text-muted d-block mt-1" style={{ fontSize: '0.72rem' }}>
                              {lot.apports && lot.apports.length > 0 ? (
                                <>
                                  <i className="bi bi-people-fill me-1"></i>
                                  {lot.apports.length} producteur(s) contributeur(s) validé(s)
                                </>
                              ) : (
                                <>
                                  <i className="bi bi-person-check me-1"></i>
                                  Publié via {lot.proprietaire?.prenom} {lot.proprietaire?.nom}
                                </>
                              )}
                              {lot.cooperative.localisation_siege ? ` • ${lot.cooperative.localisation_siege}` : ''}
                            </span>
                          </div>
                        ) : lot.proprietaire ? (
                          <div className="bg-light rounded-3 p-2 small">
                            <div className="d-flex flex-wrap justify-content-between align-items-center gap-1">
                              <span>
                                <i
                                  className="bi bi-person-badge-fill me-1"
                                  style={{ color: config.brandColor }}
                                ></i>
                                <strong>{lot.proprietaire.prenom} {lot.proprietaire.nom}</strong>
                              </span>
                              {Array.isArray(lot.proprietaire.adhesions) && lot.proprietaire.adhesions.length > 0 && (
                                <span
                                  className="badge border text-dark bg-white"
                                  style={{ fontSize: '0.66rem', borderRadius: '4px' }}
                                  title="Producteur individuel membre d'une coopérative"
                                >
                                  <i className="bi bi-diagram-3 me-1 text-success"></i>
                                  Membre de {lot.proprietaire.adhesions[0]?.cooperative?.nom_cooperative}
                                </span>
                              )}
                            </div>
                            <span className="text-muted ms-1 d-block" style={{ fontSize: '0.7rem' }}>
                              <i className="bi bi-telephone me-1"></i>{lot.proprietaire.telephone || 'N/A'}
                              &nbsp;•&nbsp;
                              <i className="bi bi-geo-alt me-1"></i>{lot.proprietaire.localite || 'N/A'}
                            </span>
                          </div>
                        ) : null}
                      </div>

                      {/* Compteur de Bids en cours */}
                      {lot.bids && lot.bids.filter((b: any) => b.statut_bid === 'En attente').length > 0 && (
                        <div className="text-center mb-3">
                          <span className="badge bg-warning text-dark px-3 py-2 rounded-pill shadow-sm" style={{ fontSize: '0.75rem' }}>
                            <i className="bi bi-fire me-1 text-danger"></i>
                            {lot.bids.filter((b: any) => b.statut_bid === 'En attente').length} offre(s) d'achat en cours
                          </span>
                        </div>
                      )}

                      {/* Pied de carte */}
                      <div className="card-footer bg-white border-0 p-3 pt-0">
                        <button
                          className="btn w-100 btn-sm fw-bold rounded-pill"
                          style={{ backgroundColor: config.brandColor, color: '#fff', border: 'none' }}
                          data-bs-toggle="modal"
                          data-bs-target="#acheteurBidModal"
                          onClick={() => openBidModal(lot)}
                        >
                          <i className="bi bi-lightning-fill me-2"></i>
                          {config.bidButtonLabel}
                        </button>
                      </div>

                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ---- COLONNE DROITE : Profil + Stats ---- */}
          <div className="col-md-4">
            <div className="card border-0 shadow-sm rounded-4 mb-4 overflow-hidden">
              <div className="card-header border-0 text-white py-3" style={{ backgroundColor: config.brandColor }}>
                <h6 className="fw-bold mb-0"><i className="bi bi-person-fill me-2"></i>Mon Profil</h6>
              </div>
              <div className="card-body">
                <div className="d-flex align-items-center mb-3">
                  <div className="rounded-circle d-flex align-items-center justify-content-center text-white fw-bold me-3 flex-shrink-0" style={{ width: '52px', height: '52px', backgroundColor: config.brandColor, fontSize: '1.1rem' }}>
                    {user.prenom?.[0]}{user.nom?.[0]}
                  </div>
                  <div>
                    <div className="fw-bold text-dark">{user.prenom} {user.nom}</div>
                    <div className="text-muted small">@{user.nom_utilisateur}</div>
                    <span className="badge mt-1" style={{ backgroundColor: config.brandColor, fontSize: '0.65rem' }}>{config.label}</span>
                  </div>
                </div>
                <hr />
                <div className="small text-muted">
                  <div className="mb-1"><i className="bi bi-envelope me-2"></i>{user.email}</div>
                  <div className="mb-1"><i className="bi bi-telephone me-2"></i>{user.telephone}</div>
                  <div><i className="bi bi-geo-alt me-2"></i>{user.localite}</div>
                </div>
              </div>
            </div>

            <div className="card border-0 shadow-sm rounded-4 mb-4">
              <div className="card-header bg-white border-0 pt-3 pb-1">
                <h6 className="fw-bold text-dark"><i className="bi bi-bar-chart-fill me-2" style={{ color: config.brandColor }}></i>Aperçu du Marché</h6>
              </div>
              <div className="card-body">
                <div className="row g-3 text-center">
                  <div className="col-6"><div className="bg-light rounded-3 p-3"><div className="fw-bold fs-3" style={{ color: config.brandColor }}>{availableLots.length}</div><div className="text-muted small">Lots actifs</div></div></div>
                  <div className="col-6"><div className="bg-light rounded-3 p-3"><div className="fw-bold fs-3" style={{ color: config.brandColor }}>{regionCount}</div><div className="text-muted small">Régions</div></div></div>
                  <div className="col-6"><div className="bg-light rounded-3 p-3"><div className="fw-bold fs-3" style={{ color: config.brandColor }}>{myBids.length}</div><div className="text-muted small">Mes offres</div></div></div>
                  <div className="col-6"><div className="bg-light rounded-3 p-3"><div className="fw-bold fs-3" style={{ color: config.brandColor }}>{myBids.filter((b: any) => b.statut_bid === 'Accepté').length}</div><div className="text-muted small">Acceptées</div></div></div>
                </div>
              </div>
            </div>
          </div>
            </>
          )}

          {/* ================================================================ */}
          {/* TAB: MES OFFRES                                                  */}
          {/* ================================================================ */}
          {activeTab === 'mesbids' && (
            <div className="col-12">
              <div className="row">
                {/* Colonne gauche : liste des bids */}
                <div className={activeChatBid ? 'col-md-5' : 'col-md-12'}>
                  {myBids.length === 0 ? (
                    <div className="card border-0 shadow-sm rounded-4 p-5 text-center bg-white">
                      <i className="bi bi-inbox d-block mb-3" style={{ fontSize: '3rem', color: config.brandColor }}></i>
                      <h5 className="fw-bold text-dark">Aucune offre soumise</h5>
                      <p className="text-muted">Rendez-vous sur la marketplace pour soumettre votre première offre d'achat.</p>
                      <button className="btn rounded-pill fw-bold px-4" style={{ backgroundColor: config.brandColor, color: '#fff' }} onClick={() => setActiveTab('marketplace')}>
                        <i className="bi bi-grid-3x3-gap-fill me-2"></i>Voir la marketplace
                      </button>
                    </div>
                  ) : (
                    <div className="d-flex flex-column gap-3">
                      {myBids.map((bid: any) => {
                        const statusColors: Record<string, string> = { 'En attente': '#a16207', 'Accepté': '#1b4332', 'Refusé': '#991b1b', 'Expiré': '#52606d' };
                        const statusIcons: Record<string, string> = { 'En attente': 'bi-hourglass-split', 'Accepté': 'bi-check-circle-fill', 'Refusé': 'bi-x-circle-fill', 'Expiré': 'bi-clock-history' };
                        return (
                          <div
                            key={bid.id_bid}
                            className={`card border-0 shadow-sm rounded-4 overflow-hidden ${activeChatBid?.id_bid === bid.id_bid ? 'border border-2' : ''}`}
                            style={activeChatBid?.id_bid === bid.id_bid ? { borderColor: config.brandColor + ' !important' } : {}}
                          >
                            <div className="card-body p-3">
                              <div className="d-flex justify-content-between align-items-start mb-2">
                                <div className="d-flex align-items-center gap-2">
                                  <img
                                    src={bid.lot?.photos?.[0]?.chemin_url || 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect fill="%2310b981" width="40" height="40" rx="8"/><text x="50%" y="55%" text-anchor="middle" fill="white" font-size="16">🌾</text></svg>'}
                                    alt={bid.lot?.variete}
                                    className="rounded-3"
                                    style={{ width: '50px', height: '50px', objectFit: 'cover' }}
                                  />
                                  <div>
                                    <strong className="d-block">{bid.lot?.variete || 'Lot'}</strong>
                                    <span className="text-muted" style={{ fontSize: '0.75rem' }}>
                                      <i className="bi bi-person me-1"></i>
                                      {bid.lot?.proprietaire?.prenom} {bid.lot?.proprietaire?.nom}
                                    </span>
                                  </div>
                                </div>
                                <span className="badge rounded-pill px-3 py-2" style={{ backgroundColor: statusColors[bid.statut_bid] || '#6b7280', color: '#fff' }}>
                                  <i className={`bi ${statusIcons[bid.statut_bid] || 'bi-question-circle'} me-1`}></i>
                                  {bid.statut_bid}
                                </span>
                              </div>

                              <div className="d-flex justify-content-between text-muted small mb-2">
                                <span><i className="bi bi-tag me-1"></i>{Number(bid.prix_unitaire_propose).toLocaleString()} {bid.devise}/{bid.lot?.unite_mesure}</span>
                                <span><i className="bi bi-box me-1"></i>{Number(bid.quantite_proposee)} {bid.lot?.unite_mesure}s</span>
                              </div>
                              <div className="text-muted" style={{ fontSize: '0.7rem' }}>
                                <i className="bi bi-clock me-1"></i>
                                Soumis le {new Date(bid.date_creation).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                {bid.messages && bid.messages.length > 0 && (
                                  <span className="ms-2"><i className="bi bi-chat-dots me-1"></i>{bid.messages.length} msg</span>
                                )}
                              </div>

                              <button
                                className="btn btn-sm btn-outline-secondary rounded-pill mt-2 w-100"
                                onClick={() => openChat(bid)}
                              >
                                <i className="bi bi-chat-left-text me-1"></i>
                                {bid.statut_bid === 'Accepté' ? 'Voir la commande' : 'Négocier / Voir les messages'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Colonne droite : Chat de négociation */}
                {activeChatBid && (
                  <div className="col-md-7">
                    <div className="card border-0 shadow-sm rounded-4 overflow-hidden" style={{ height: '600px' }}>
                      {/* Header du chat */}
                      <div className="card-header border-0 text-white py-3 d-flex justify-content-between align-items-center" style={{ backgroundColor: config.brandColor }}>
                        <div>
                          <h6 className="fw-bold mb-0">
                            <i className="bi bi-chat-left-dots-fill me-2"></i>
                            Négociation — {activeChatBid.lot?.variete}
                          </h6>
                          <small className="opacity-75">
                            Avec {activeChatBid.lot?.proprietaire?.prenom} {activeChatBid.lot?.proprietaire?.nom}
                            &nbsp;• Statut: {activeChatBid.statut_bid}
                          </small>
                        </div>
                        <button className="btn btn-sm btn-outline-light rounded-pill" onClick={() => setActiveChatBid(null)}>
                          <i className="bi bi-x-lg"></i>
                        </button>
                      </div>

                      {/* Résumé du bid */}
                      <div className="bg-light p-2 border-bottom small d-flex justify-content-between">
                        <span><i className="bi bi-tag me-1"></i>Prix proposé: <strong>{Number(activeChatBid.prix_unitaire_propose).toLocaleString()} {activeChatBid.devise}</strong></span>
                        <span><i className="bi bi-box me-1"></i>Quantité: <strong>{Number(activeChatBid.quantite_proposee)} {activeChatBid.lot?.unite_mesure}s</strong></span>
                        <span className="badge" style={{ backgroundColor: activeChatBid.statut_bid === 'Accepté' ? '#1b4332' : activeChatBid.statut_bid === 'Refusé' ? '#991b1b' : '#a16207', color: '#fff' }}>
                          {activeChatBid.statut_bid}
                        </span>
                      </div>

                      {/* Messages */}
                      <div className="card-body overflow-auto p-3" style={{ flexGrow: 1, height: '400px' }}>
                        {chatMessages.length === 0 ? (
                          <div className="text-center text-muted py-5">
                            <i className="bi bi-chat-square-text d-block mb-2" style={{ fontSize: '2rem' }}></i>
                            <p>Aucun message. Envoyez le premier pour négocier avec le producteur.</p>
                          </div>
                        ) : (
                          chatMessages.map((msg: any, idx: number) => {
                            const isMe = msg.id_expediteur === user.id_utilisateur;
                            return (
                              <div key={idx} className={`d-flex mb-2 ${isMe ? 'justify-content-end' : 'justify-content-start'}`}>
                                <div
                                  className="rounded-3 p-2 px-3 shadow-sm"
                                  style={{
                                    maxWidth: '75%',
                                    backgroundColor: isMe ? config.brandColor : '#f3f4f6',
                                    color: isMe ? '#fff' : '#1f2937'
                                  }}
                                >
                                  <div style={{ fontSize: '0.7rem', opacity: 0.8 }}>
                                    {isMe ? 'Moi' : `${msg.expediteur?.prenom} ${msg.expediteur?.nom}`}
                                  </div>
                                  <div style={{ fontSize: '0.85rem' }}>{msg.contenu_texte}</div>
                                  <div style={{ fontSize: '0.6rem', opacity: 0.6, textAlign: 'right' }}>
                                    {new Date(msg.date_envoi).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                                  </div>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>

                      {/* Input message */}
                      {activeChatBid.statut_bid === 'En attente' && (
                        <div className="card-footer bg-white border-top p-2">
                          <form onSubmit={sendChatMessage} className="d-flex gap-2">
                            <input
                              type="text"
                              className="form-control form-control-sm rounded-pill"
                              placeholder="Votre message..."
                              value={chatInput}
                              onChange={(e) => setChatInput(e.target.value)}
                            />
                            <button type="submit" className="btn btn-sm rounded-pill px-3" style={{ backgroundColor: config.brandColor, color: '#fff' }}>
                              <i className="bi bi-send-fill"></i>
                            </button>
                          </form>
                        </div>
                      )}
                      {activeChatBid.statut_bid !== 'En attente' && (
                        <div className="card-footer bg-light border-top p-3 text-center text-muted small">
                          <i className={`bi ${activeChatBid.statut_bid === 'Accepté' ? 'bi-check-circle-fill text-success' : 'bi-x-circle-fill text-danger'} me-2`}></i>
                          Cette offre a été <strong>{activeChatBid.statut_bid === 'Accepté' ? 'acceptée' : 'refusée'}</strong> par le producteur.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB: MES COMMANDES (OP-07 / OP-08)                              */}
          {/* ================================================================ */}
          {activeTab === 'commandes' && (
            <div className="col-12">
              <h4 className="fw-bold mb-4 text-dark">
                <i className="bi bi-receipt me-2" style={{ color: config.brandColor }}></i>Mes Commandes (Bon de Commande)
              </h4>

              {mesCommandes.length === 0 ? (
                <div className="card border-0 shadow-sm rounded-4 p-5 text-center bg-white">
                  <i className="bi bi-inbox d-block mb-3" style={{ fontSize: '3rem', color: config.brandColor }}></i>
                  <h5 className="fw-bold text-dark">Aucune commande</h5>
                  <p className="text-muted">Vos commandes apparaîtront ici une fois qu'un producteur aura accepté votre offre d'achat.</p>
                </div>
              ) : (
                <div className="row">
                  {mesCommandes.map((cmd: any, idx: number) => {
                    const comp = cmd.compositions?.[0];
                    const lot = comp?.lot;
                    const vendeur = lot?.proprietaire;
                    const photo = lot?.photos?.[0]?.chemin_url;
                    const statusMap: Record<string, { color: string; icon: string; label: string }> = {
                      'Initiée': { color: '#A16207', icon: 'bi-hourglass-split', label: 'En attente de confirmation' },
                      'Confirmée': { color: '#1F2937', icon: 'bi-check2-circle', label: 'Confirmée' },
                      'Livrée & Payée': { color: '#1B4332', icon: 'bi-check-circle-fill', label: 'Livrée & Clôturée' },
                      'Clôturée': { color: '#1B4332', icon: 'bi-check-circle-fill', label: 'Livrée & Clôturée' },
                      'En litige': { color: '#991B1B', icon: 'bi-exclamation-triangle-fill', label: 'Incident signalé' }
                    };
                    const st = statusMap[cmd.statut_commande] || { color: '#6b7280', icon: 'bi-question-circle', label: cmd.statut_commande };
                    const isClosed = cmd.statut_commande === 'Clôturée' || cmd.statut_commande === 'Livrée & Payée';
                    const buyerAlreadyConfirmed = cmd.transaction?.statut_confirmation === "Confirmé par l'acheteur";
                    const vendorAlreadyConfirmed = cmd.transaction?.statut_confirmation === 'Confirmé par le vendeur';
                    const transporterOwner = cmd.trajet?.vehicule?.proprietaire;
                    const myEvals = Array.isArray(cmd.evaluations)
                      ? cmd.evaluations.filter((ev: any) => ev.id_auteur === user.id_utilisateur)
                      : [];
                    const ratedVendor = vendeur && myEvals.some((ev: any) => ev.id_cible === vendeur.id_utilisateur);
                    const ratedTransporter = transporterOwner && myEvals.some((ev: any) => ev.id_cible === transporterOwner.id_utilisateur);
                    const canRepublishRetail = isClosed && (user.type_acteur === 'Détaillant' || user.type_acteur === 'Grossiste');
                    const isHighlighted = highlightedCommandeId === cmd.id_commande;
                    return (
                      <div className="col-md-6 col-lg-4 mb-4" key={`cmd-${cmd.id_commande || idx}`}>
                        <div
                          className="card shadow-sm h-100 overflow-hidden"
                          style={{
                            borderRadius: '8px',
                            border: isHighlighted ? '2px solid #A16207' : '1px solid #E5E7EB'
                          }}
                        >
                          {photo && <img src={photo} className="card-img-top" alt="" style={{ height: '140px', objectFit: 'cover' }} />}
                          <div className="card-body">
                            {/* Header: Variete + Status */}
                            <div className="d-flex justify-content-between align-items-start mb-2">
                              <h6 className="fw-bold mb-0">{lot?.variete || 'Lot'}</h6>
                              <span className="badge rounded-pill px-3 py-2" style={{ backgroundColor: st.color, color: '#fff' }}>
                                <i className={`bi ${st.icon} me-1`}></i>{st.label}
                              </span>
                            </div>

                            {/* Bon de Commande: Quantité + Prix */}
                            <div className="bg-light rounded-3 p-2 mb-2">
                              <div className="d-flex justify-content-between small">
                                <span><i className="bi bi-box me-1"></i>Quantité: <strong>{comp ? Number(comp.quantite_commandee) : '?'} {lot?.unite_mesure}s</strong></span>
                                <span><i className="bi bi-tag me-1"></i>PU: <strong>{comp ? Number(comp.prix_unitaire_facture).toLocaleString() : '?'} {cmd.devise}</strong></span>
                              </div>
                              <div className="fw-bold mt-1" style={{ color: config.brandColor }}>
                                💰 Total: {Number(cmd.montant_total).toLocaleString()} {cmd.devise}
                              </div>
                            </div>

                            {/* RS-07.3: Bon de Mise en Relation (coordonnées producteur) */}
                            <div className="border rounded-3 p-2 mb-2">
                              <div className="small fw-bold mb-1"><i className="bi bi-person-lines-fill me-1" style={{ color: config.brandColor }}></i>Vendeur (Contact)</div>
                              <div className="small text-muted">
                                <div><i className="bi bi-person me-1"></i>{vendeur?.prenom} {vendeur?.nom} <span className="badge bg-light text-dark ms-1">{vendeur?.type_acteur}</span></div>
                                <div><i className="bi bi-telephone me-1"></i><strong>{vendeur?.telephone || 'N/A'}</strong></div>
                                <div><i className="bi bi-geo-alt me-1"></i>{vendeur?.localite || 'N/A'}</div>
                              </div>
                            </div>

                            {/* Date */}
                            <div className="small text-muted">
                              <i className="bi bi-calendar me-1"></i>
                              Commande du {new Date(cmd.date_creation).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}
                            </div>
                          </div>

                          {/* Transport Status Section */}
                          {cmd.trajet && (
                            <div className="border rounded-3 p-2 mb-2" style={{ borderColor: cmd.trajet.statut_transport === 'Affecté' ? '#1b4332' : '#a16207', borderWidth: '1px' }}>
                              <div className="small fw-bold mb-1">
                                <i className="bi bi-truck me-1" style={{ color: cmd.trajet.statut_transport === 'Affecté' ? '#1b4332' : '#a16207' }}></i>
                                Transport : <span style={{ color: cmd.trajet.statut_transport === 'Affecté' ? '#1b4332' : '#a16207' }}>{cmd.trajet.statut_transport}</span>
                              </div>
                              <div className="small text-muted">
                                <div><i className="bi bi-geo-alt me-1"></i>{cmd.trajet.lieu_chargement} → {cmd.trajet.lieu_livraison}</div>
                                <div><i className="bi bi-calendar me-1"></i>Départ prévu : {new Date(cmd.trajet.date_depart_prevue).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}</div>
                                {cmd.trajet.statut_transport === 'Affecté' && cmd.trajet.vehicule?.proprietaire && (
                                  <div className="mt-1 p-1 bg-success bg-opacity-10 rounded">
                                    <i className="bi bi-person-check me-1 text-success"></i>
                                    <strong>{cmd.trajet.vehicule.proprietaire.prenom} {cmd.trajet.vehicule.proprietaire.nom}</strong>
                                    <span className="ms-1">— {cmd.trajet.vehicule.type_vehicule} ({cmd.trajet.vehicule.immatriculation})</span>
                                    <br /><i className="bi bi-telephone me-1"></i>{cmd.trajet.vehicule.proprietaire.telephone}
                                    <br /><i className="bi bi-cash me-1"></i>Tarif : <strong>{Number(cmd.trajet.tarif_transport).toLocaleString()} {cmd.trajet.devise}</strong>
                                  </div>
                                )}
                              </div>
                              {cmd.trajet.statut_transport === "En attente d'offre" && cmd.trajet.candidatures?.length > 0 && (
                                <button className="btn btn-sm btn-outline-primary w-100 rounded-pill fw-bold mt-2" onClick={() => openCandidatures(cmd.trajet.id_trajet)}>
                                  <i className="bi bi-people me-1"></i>{cmd.trajet.candidatures.length} candidature(s) — Voir et affecter
                                </button>
                              )}
                              {cmd.trajet.statut_transport === "En attente d'offre" && (!cmd.trajet.candidatures || cmd.trajet.candidatures.length === 0) && (
                                <div className="text-muted small mt-1 text-center fst-italic">
                                  <i className="bi bi-hourglass-split me-1"></i>En attente de candidatures des transporteurs...
                                </div>
                              )}
                            </div>
                          )}

                          {/* Footer: Action Buttons */}
                          <div className="card-footer bg-white border-0 p-3 pt-0">
                            <div className="d-flex flex-column gap-2">
                              {cmd.statut_commande === 'Initiée' && buyerAlreadyConfirmed && (
                                <div className="alert alert-light border py-2 px-2 mb-0 small text-center" style={{ borderRadius: '5px' }}>
                                  <i className="bi bi-hourglass-split text-warning me-1"></i>
                                  Réception confirmée — en attente de la confirmation du producteur.
                                </div>
                              )}
                              {cmd.statut_commande === 'Initiée' && vendorAlreadyConfirmed && (
                                <div className="small fw-semibold px-2 py-1 text-center" style={{ backgroundColor: '#FEF3C7', color: '#92400E', borderRadius: '5px' }}>
                                  <i className="bi bi-info-circle me-1"></i>Le producteur a confirmé la remise — confirmez votre réception.
                                </div>
                              )}
                              {cmd.statut_commande === 'Initiée' && !buyerAlreadyConfirmed && (
                                confirmingReceptionId === cmd.id_commande ? (
                                  <div className="p-2 border" style={{ borderRadius: '6px', backgroundColor: '#F5F6F4', borderColor: '#1B4332' }}>
                                    <div className="small fw-semibold mb-2" style={{ color: '#1F2937' }}>
                                      Confirmer la réception physique des produits ?
                                    </div>
                                    <div className="d-flex gap-2">
                                      <button
                                        type="button"
                                        className="btn btn-sm btn-light border flex-fill fw-semibold"
                                        style={{ borderRadius: '5px' }}
                                        onClick={() => setConfirmingReceptionId(null)}
                                      >
                                        Annuler
                                      </button>
                                      <button
                                        type="button"
                                        className="btn btn-sm text-white flex-fill fw-semibold"
                                        style={{ backgroundColor: '#1B4332', borderRadius: '5px' }}
                                        onClick={() => confirmAcheteur(cmd.id_commande)}
                                      >
                                        Confirmer
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    className="btn btn-sm w-100 fw-semibold"
                                    style={{ backgroundColor: config.brandColor, color: '#fff', borderRadius: '5px' }}
                                    onClick={() => setConfirmingReceptionId(cmd.id_commande)}
                                  >
                                    <i className="bi bi-check-circle me-1"></i>Confirmer la réception
                                  </button>
                                )
                              )}
                              {!cmd.trajet && !isClosed && (
                                <button
                                  type="button"
                                  className="btn btn-sm w-100 fw-semibold btn-outline-dark"
                                  style={{ borderRadius: '5px' }}
                                  onClick={() => openTransportModal(cmd)}
                                >
                                  <i className="bi bi-truck me-1"></i>Lancer une offre de transport
                                </button>
                              )}
                              {!isClosed && cmd.statut_commande !== 'En litige' && (
                                <button
                                  type="button"
                                  className="btn btn-sm w-100 fw-semibold btn-outline-danger"
                                  style={{ borderRadius: '5px' }}
                                  onClick={() => {
                                    setIncidentCmd(cmd);
                                    setIncidentMotif('');
                                  }}
                                >
                                  <i className="bi bi-exclamation-triangle me-1"></i>Signaler un incident
                                </button>
                              )}
                              {isClosed && vendeur && (
                                ratedVendor ? (
                                  <div className="small text-center text-muted fw-semibold py-1 border" style={{ borderRadius: '5px', backgroundColor: '#F5F6F4' }}>
                                    <i className="bi bi-check2-circle text-success me-1"></i>Producteur déjà noté
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    className="btn btn-outline-warning btn-sm w-100 fw-semibold"
                                    style={{ borderRadius: '5px' }}
                                    onClick={() => openRatingModal(vendeur, cmd.id_commande, 'Producteur')}
                                  >
                                    <i className="bi bi-star-fill me-1"></i>Noter le producteur
                                  </button>
                                )
                              )}
                              {isClosed && transporterOwner && (
                                ratedTransporter ? (
                                  <div className="small text-center text-muted fw-semibold py-1 border" style={{ borderRadius: '5px', backgroundColor: '#F5F6F4' }}>
                                    <i className="bi bi-check2-circle text-success me-1"></i>Transporteur déjà noté
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    className="btn btn-outline-dark btn-sm w-100 fw-semibold"
                                    style={{ borderRadius: '5px' }}
                                    onClick={() => openRatingModal(transporterOwner, cmd.id_commande, 'Transporteur')}
                                  >
                                    <i className="bi bi-truck me-1"></i>Noter le transporteur
                                  </button>
                                )
                              )}
                              {canRepublishRetail && (
                                <button
                                  type="button"
                                  className="btn btn-sm w-100 text-white fw-semibold"
                                  style={{ backgroundColor: '#1B4332', borderRadius: '5px' }}
                                  onClick={() => openRetailPublishModal(cmd)}
                                >
                                  <i className="bi bi-shop-window me-1"></i>Publier en vente au détail (B2C)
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
          )}

        </div>
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* MODAL : Soumettre une offre d'achat (Bid)                           */}
      {/* ------------------------------------------------------------------ */}
      <div
        className="modal fade"
        id="acheteurBidModal"
        tabIndex={-1}
        aria-labelledby="acheteurBidModalLabel"
        aria-hidden="true"
      >
        <div className="modal-dialog modal-dialog-centered">
          <div className="modal-content border-0 shadow rounded-4">
            <div
              className="modal-header border-0 text-white"
              style={{ backgroundColor: config.brandColor }}
            >
              <h5 className="modal-title fw-bold" id="acheteurBidModalLabel">
                <i className="bi bi-lightning-fill me-2"></i>
                Soumettre une offre d'achat
              </h5>
              <button
                type="button"
                className="btn-close btn-close-white"
                data-bs-dismiss="modal"
                aria-label="Fermer"
              ></button>
            </div>

            {biddingLot && (
              <div className="modal-body p-4">
                {/* Récapitulatif du lot */}
                <div className="bg-light rounded-3 p-3 mb-4">
                  <div className="fw-bold text-dark fs-6 mb-1">{biddingLot.variete}</div>
                  <div className="text-muted small mb-1">
                    <i className="bi bi-tag me-1"></i>Prix demandé :&nbsp;
                    <strong style={{ color: config.brandColor }}>
                      {biddingLot.prix_unitaire?.toLocaleString()} {biddingLot.devise} / {biddingLot.unite_mesure}
                    </strong>
                  </div>
                  <div className="text-muted small">
                    <i className="bi bi-box me-1"></i>Stock disponible : {biddingLot.quantite_disponible} {biddingLot.unite_mesure}s
                  </div>
                  {biddingLot.proprietaire && (
                    <div className="text-muted small mt-1">
                      <i className="bi bi-person me-1"></i>
                      {biddingLot.proprietaire.prenom} {biddingLot.proprietaire.nom} — {biddingLot.proprietaire.localite}
                    </div>
                  )}
                </div>

                {/* Formulaire offre */}
                <form onSubmit={submitBid}>
                  <div className="mb-3">
                    <label className="form-label fw-medium">
                      Quantité souhaitée ({biddingLot.unite_mesure}s) <span className="text-danger">*</span>
                    </label>
                    <div className="input-group">
                      <input
                        type="number"
                        className="form-control"
                        placeholder={`max: ${biddingLot.quantite_disponible}`}
                        value={bidQuantity}
                        onChange={(e) => setBidQuantity(e.target.value)}
                        min="1"
                        max={biddingLot.quantite_disponible}
                        required
                      />
                      <span className="input-group-text fw-medium">
                        {biddingLot.unite_mesure}s
                      </span>
                    </div>
                    <div className="form-text">
                      Stock disponible : <strong>{biddingLot.quantite_disponible}</strong> {biddingLot.unite_mesure}s
                    </div>
                  </div>
                  <div className="mb-3">
                    <label className="form-label fw-medium">
                      Prix unitaire proposé ({biddingLot.devise || 'FCFA'}/{biddingLot.unite_mesure}) <span className="text-danger">*</span>
                    </label>
                    <div className="input-group">
                      <input
                        type="number"
                        className="form-control"
                        placeholder={`ex: ${biddingLot.prix_unitaire || 0}`}
                        value={bidAmount}
                        onChange={(e) => setBidAmount(e.target.value)}
                        min="1"
                        required
                      />
                      <span className="input-group-text fw-medium">
                        {biddingLot.devise || 'FCFA'}
                      </span>
                    </div>
                    <div className="form-text">
                      Prix demandé par le producteur : <strong>{biddingLot.prix_unitaire?.toLocaleString()}</strong> {biddingLot.devise}/{biddingLot.unite_mesure}
                    </div>
                  </div>

                  <div className="d-flex justify-content-end gap-2 mt-4">
                    <button
                      type="button"
                      className="btn btn-light"
                      data-bs-dismiss="modal"
                    >Annuler</button>
                    <button
                      type="submit"
                      className="btn fw-bold px-4"
                      style={{ backgroundColor: config.brandColor, color: '#fff', border: 'none' }}
                    >
                      <i className="bi bi-send-fill me-2"></i>Envoyer l'offre
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* MODAL NOTATION (OP-08 RS-08.3) */}
      <div className="modal fade" id="acheteurRatingModal" tabIndex={-1} aria-hidden="true">
        <div className="modal-dialog modal-dialog-centered">
          <div className="modal-content border-0 shadow rounded-4">
            <div className="modal-header border-0 text-white" style={{ backgroundColor: config.brandColor }}>
              <h5 className="modal-title fw-bold">
                <i className="bi bi-star-fill me-2"></i>
                Noter {ratingTarget?.roleLabel === 'Transporteur' ? 'le transporteur' : 'le producteur'}
              </h5>
              <button type="button" className="btn-close btn-close-white" data-bs-dismiss="modal"></button>
            </div>
            <form onSubmit={submitRating}>
              <div className="modal-body">
                {ratingTarget && (
                  <div className="text-center mb-3">
                    <div className="fw-bold">{ratingTarget.prenom} {ratingTarget.nom}</div>
                    <div className="text-muted small">{ratingTarget.roleLabel || ratingTarget.type_acteur}</div>
                  </div>
                )}
                <div className="text-center mb-3">
                  <label className="form-label fw-bold">Votre note</label>
                  <div className="d-flex justify-content-center gap-2">
                    {[1, 2, 3, 4, 5].map(n => (
                      <button type="button" key={n} className="btn btn-lg p-1" onClick={() => setRatingNote(n)} style={{ color: n <= ratingNote ? '#f59e0b' : '#d1d5db', fontSize: '2rem', background: 'none', border: 'none' }}>
                        <i className={`bi ${n <= ratingNote ? 'bi-star-fill' : 'bi-star'}`}></i>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mb-3">
                  <label className="form-label fw-bold">Commentaire (optionnel)</label>
                  <textarea className="form-control rounded-3" rows={3} maxLength={500} value={ratingComment} onChange={e => setRatingComment(e.target.value)} placeholder="Partagez votre expérience..."></textarea>
                </div>
              </div>
              <div className="modal-footer border-0">
                <button type="button" className="btn btn-light" data-bs-dismiss="modal">Annuler</button>
                <button type="submit" className="btn fw-bold px-4" style={{ backgroundColor: config.brandColor, color: '#fff' }}>
                  <i className="bi bi-send-fill me-2"></i>Envoyer
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* MODAL: Créer une offre de transport (OP-09) */}
      <div className="modal fade" id="transportOfferModal" tabIndex={-1} aria-hidden="true">
        <div className="modal-dialog modal-dialog-centered">
          <div className="modal-content border-0 shadow rounded-4">
            <div className="modal-header border-0 text-white" style={{ backgroundColor: '#2c3e50' }}>
              <h5 className="modal-title fw-bold"><i className="bi bi-truck me-2"></i>Lancer une offre de transport</h5>
              <button type="button" className="btn-close btn-close-white" data-bs-dismiss="modal"></button>
            </div>
            {transportCmd && (
              <form onSubmit={submitTransportOffer}>
                <div className="modal-body p-4">
                  {/* Commande summary */}
                  <div className="bg-light rounded-3 p-3 mb-4">
                    <div className="fw-bold text-dark fs-6 mb-1">
                      {transportCmd.compositions?.[0]?.lot?.variete || 'Commande'}
                    </div>
                    <div className="text-muted small">
                      <i className="bi bi-receipt me-1"></i>Montant : <strong>{Number(transportCmd.montant_total).toLocaleString()} {transportCmd.devise}</strong>
                    </div>
                    <div className="text-muted small">
                      <i className="bi bi-box me-1"></i>Quantité : <strong>{transportCmd.compositions?.[0] ? Number(transportCmd.compositions[0].quantite_commandee) : '?'} {transportCmd.compositions?.[0]?.lot?.unite_mesure || ''}s</strong>
                    </div>
                  </div>

                  {/* Lieu de chargement */}
                  <div className="mb-3">
                    <label className="form-label fw-medium">
                      <i className="bi bi-geo-alt-fill text-danger me-1"></i>Lieu de chargement <span className="text-danger">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="Ex: Foumbot, Ouest Cameroun"
                      value={transportLieu.chargement}
                      onChange={e => setTransportLieu(prev => ({ ...prev, chargement: e.target.value }))}
                      required
                    />
                    <div className="form-text">Localité du vendeur (pré-rempli)</div>
                  </div>

                  {/* Lieu de livraison */}
                  <div className="mb-3">
                    <label className="form-label fw-medium">
                      <i className="bi bi-geo-alt-fill text-success me-1"></i>Lieu de livraison <span className="text-danger">*</span>
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="Ex: Douala, Littoral"
                      value={transportLieu.livraison}
                      onChange={e => setTransportLieu(prev => ({ ...prev, livraison: e.target.value }))}
                      required
                    />
                    <div className="form-text">Votre localité (pré-rempli)</div>
                  </div>

                  {/* Date de départ */}
                  <div className="mb-3">
                    <label className="form-label fw-medium">
                      <i className="bi bi-calendar-event me-1"></i>Date de départ souhaitée <span className="text-danger">*</span>
                    </label>
                    <input
                      type="date"
                      className="form-control"
                      value={transportDate}
                      onChange={e => setTransportDate(e.target.value)}
                      min={new Date().toISOString().split('T')[0]}
                      required
                    />
                  </div>
                </div>
                <div className="modal-footer border-0">
                  <button type="button" className="btn btn-light" data-bs-dismiss="modal">Annuler</button>
                  <button type="submit" className="btn fw-bold px-4" style={{ backgroundColor: '#2c3e50', color: '#fff' }}>
                    <i className="bi bi-send-fill me-2"></i>Publier l'offre de transport
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* MODAL: Voir les candidatures transport (OP-10) */}
      <div className="modal fade" id="candidaturesModal" tabIndex={-1} aria-hidden="true">
        <div className="modal-dialog modal-dialog-centered modal-lg">
          <div className="modal-content border-0 shadow rounded-4">
            <div className="modal-header border-0 text-white" style={{ backgroundColor: '#2c3e50' }}>
              <h5 className="modal-title fw-bold"><i className="bi bi-people-fill me-2"></i>Candidatures des Transporteurs</h5>
              <button type="button" className="btn-close btn-close-white" data-bs-dismiss="modal"></button>
            </div>
            <div className="modal-body p-4">
              {candidaturesTrajet.length === 0 ? (
                <div className="text-center py-5 text-muted">
                  <i className="bi bi-inbox d-block mb-2" style={{ fontSize: '2.5rem' }}></i>
                  <p className="fw-bold">Aucune candidature reçue pour le moment.</p>
                  <p className="small">Les transporteurs vont bientôt soumettre leurs offres tarifaires.</p>
                </div>
              ) : (
                <div className="d-flex flex-column gap-3">
                  {candidaturesTrajet.map((c: any, idx: number) => {
                    const transporteur = c.vehicule?.proprietaire;
                    const statusColors: Record<string, string> = { 'En attente': '#a16207', 'Acceptée': '#1b4332', 'Refusée': '#991b1b' };
                    return (
                      <div key={idx} className="card border-0 shadow-sm rounded-4">
                        <div className="card-body p-3">
                          <div className="d-flex justify-content-between align-items-start mb-2">
                            <div>
                              <div className="fw-bold">
                                <i className="bi bi-person-fill me-1"></i>
                                {transporteur?.prenom} {transporteur?.nom}
                              </div>
                              <div className="small text-muted">
                                <i className="bi bi-telephone me-1"></i>{transporteur?.telephone || 'N/A'}
                                <span className="ms-2"><i className="bi bi-geo-alt me-1"></i>{transporteur?.localite || 'N/A'}</span>
                              </div>
                            </div>
                            <span className="badge rounded-pill px-3 py-2" style={{ backgroundColor: statusColors[c.statut_candidature] || '#6b7280', color: '#fff' }}>
                              {c.statut_candidature}
                            </span>
                          </div>
                          <div className="bg-light rounded-3 p-2 mb-2">
                            <div className="d-flex justify-content-between small">
                              <span><i className="bi bi-truck me-1"></i>Véhicule : <strong>{c.vehicule?.type_vehicule} — {c.vehicule?.immatriculation}</strong></span>
                              <span><i className="bi bi-speedometer2 me-1"></i>Capacité : <strong>{c.vehicule?.capacite_poids} kg</strong></span>
                            </div>
                            <div className="fw-bold mt-1" style={{ color: '#2c3e50' }}>
                              💰 Tarif proposé : {Number(c.tarif_propose).toLocaleString()} {c.devise}
                            </div>
                          </div>
                          <div className="small text-muted mb-2">
                            <i className="bi bi-clock me-1"></i>Soumis le {new Date(c.date_soumission).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </div>
                          {c.statut_candidature === 'En attente' && (
                            <button
                              className="btn btn-sm btn-success w-100 rounded-pill fw-bold"
                              onClick={() => assignTransporter(candidaturesTrajetId, c.id_vehicule)}
                            >
                              <i className="bi bi-check-circle me-1"></i>Affecter ce transporteur
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* MODAL PROFIL UTILISATEUR */}
      <UserProfileModal user={user} lots={lots} />

      {/* MODAL DETAILS LOT (Recherche) */}
      <LotDetailsModal lot={searchResultLot} user={user} onClose={() => setSearchResultLot(null)} />

      {/* MODAL DETAILS OFFRE TRANSPORT */}
      <TrajetDetailsModal
        trajet={selectedTrajet}
        user={user}
        onClose={() => setSelectedTrajet(null)}
        onAssignTransporter={assignTransporter}
      />

      {/* MODAL SIGNALER UN INCIDENT (OP-08 RS-08.2) */}
      {incidentCmd && (
        <div
          className="modal d-block"
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          style={{ backgroundColor: 'rgba(17, 24, 39, 0.55)', zIndex: 2060 }}
          onClick={(e) => { if (e.target === e.currentTarget && !incidentSubmitting) setIncidentCmd(null); }}
        >
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '8px', overflow: 'hidden' }}>
              <div className="modal-header border-0 text-white" style={{ backgroundColor: '#991B1B' }}>
                <h5 className="modal-title fw-bold mb-0">
                  <i className="bi bi-exclamation-triangle-fill me-2"></i>Signaler un incident de livraison
                </h5>
                <button type="button" className="btn-close btn-close-white" disabled={incidentSubmitting} onClick={() => setIncidentCmd(null)}></button>
              </div>
              <form onSubmit={submitIncident}>
                <div className="modal-body p-4">
                  <div className="p-2 px-3 mb-3 small" style={{ backgroundColor: '#F5F6F4', borderRadius: '6px' }}>
                    <strong>{incidentCmd.compositions?.[0]?.lot?.variete || 'Commande'}</strong> — {Number(incidentCmd.montant_total).toLocaleString()} {incidentCmd.devise}
                  </div>
                  <label className="form-label fw-semibold small">
                    Décrivez le problème constaté (qualité, quantité manquante, retard, avarie…) <span className="text-danger">*</span>
                  </label>
                  <textarea
                    className="form-control"
                    style={{ borderRadius: '5px' }}
                    rows={4}
                    minLength={5}
                    maxLength={1000}
                    required
                    placeholder="Ex : 2 sacs endommagés à la livraison, poids inférieur à la quantité convenue…"
                    value={incidentMotif}
                    onChange={(e) => setIncidentMotif(e.target.value)}
                  />
                  <div className="form-text">
                    Le producteur et le transporteur (le cas échéant) seront immédiatement notifiés.
                  </div>
                </div>
                <div className="modal-footer border-top" style={{ backgroundColor: '#F5F6F4' }}>
                  <button type="button" className="btn btn-light btn-sm border fw-semibold" style={{ borderRadius: '5px' }} disabled={incidentSubmitting} onClick={() => setIncidentCmd(null)}>
                    Annuler
                  </button>
                  <button type="submit" className="btn btn-danger btn-sm fw-semibold" style={{ borderRadius: '5px' }} disabled={incidentSubmitting || incidentMotif.trim().length < 5}>
                    {incidentSubmitting ? 'Envoi…' : "Envoyer le signalement"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* MODAL PUBLIER EN VENTE AU DÉTAIL (B2C) DEPUIS COMMANDE CLÔTURÉE */}
      {retailCmd && (
        <div
          className="modal d-block"
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          style={{ backgroundColor: 'rgba(17, 24, 39, 0.55)', zIndex: 2060 }}
          onClick={(e) => { if (e.target === e.currentTarget && !retailSubmitting) setRetailCmd(null); }}
        >
          <div className="modal-dialog modal-lg modal-dialog-centered">
            <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '8px', overflow: 'hidden' }}>
              <div className="modal-header border-0 text-white" style={{ backgroundColor: '#1B4332' }}>
                <div>
                  <h5 className="modal-title fw-bold mb-0">
                    <i className="bi bi-shop-window me-2"></i>Publier en vente au détail (B2C)
                  </h5>
                  <small style={{ opacity: 0.85 }}>Mettre ce lot réceptionné à disposition des consommateurs finaux</small>
                </div>
                <button type="button" className="btn-close btn-close-white" disabled={retailSubmitting} onClick={() => setRetailCmd(null)}></button>
              </div>
              <form onSubmit={submitRetailPublish}>
                <div className="modal-body p-4">
                  <div className="row g-3">
                    <div className="col-md-8">
                      <label className="form-label fw-semibold small">Produit / Variété <span className="text-danger">*</span></label>
                      <input
                        type="text"
                        className="form-control"
                        style={{ borderRadius: '5px' }}
                        value={retailForm.variete}
                        onChange={(e) => setRetailForm((prev) => ({ ...prev, variete: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label fw-semibold small">Unité <span className="text-danger">*</span></label>
                      <select
                        className="form-select"
                        style={{ borderRadius: '5px' }}
                        value={retailForm.unite_mesure}
                        onChange={(e) => setRetailForm((prev) => ({ ...prev, unite_mesure: e.target.value }))}
                      >
                        <option value="Kg">Kilogrammes (Kg)</option>
                        <option value="Sacs">Sacs</option>
                        <option value="Cagettes">Cagettes</option>
                        <option value="Tonnes">Tonnes</option>
                      </select>
                    </div>
                    <div className="col-md-6">
                      <label className="form-label fw-semibold small">Quantité mise en vente <span className="text-danger">*</span></label>
                      <input
                        type="number"
                        className="form-control"
                        style={{ borderRadius: '5px' }}
                        min="1"
                        step="any"
                        value={retailForm.quantite_disponible}
                        onChange={(e) => setRetailForm((prev) => ({ ...prev, quantite_disponible: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="col-md-6">
                      <label className="form-label fw-semibold small">Prix unitaire de détail ({retailForm.devise}) <span className="text-danger">*</span></label>
                      <div className="input-group">
                        <input
                          type="number"
                          className="form-control"
                          style={{ borderRadius: '5px 0 0 5px' }}
                          min="1"
                          step="any"
                          value={retailForm.prix_unitaire}
                          onChange={(e) => setRetailForm((prev) => ({ ...prev, prix_unitaire: e.target.value }))}
                          required
                        />
                        <span className="input-group-text fw-semibold">{retailForm.devise}</span>
                      </div>
                    </div>
                    <div className="col-12">
                      <label className="form-label fw-semibold small">Description & traçabilité</label>
                      <textarea
                        className="form-control"
                        style={{ borderRadius: '5px' }}
                        rows={3}
                        value={retailForm.description}
                        onChange={(e) => setRetailForm((prev) => ({ ...prev, description: e.target.value }))}
                      />
                    </div>
                  </div>
                </div>
                <div className="modal-footer border-top" style={{ backgroundColor: '#F5F6F4' }}>
                  <button type="button" className="btn btn-light btn-sm border fw-semibold" style={{ borderRadius: '5px' }} disabled={retailSubmitting} onClick={() => setRetailCmd(null)}>
                    Annuler
                  </button>
                  <button type="submit" className="btn btn-sm text-white fw-semibold px-4" style={{ backgroundColor: '#1B4332', borderRadius: '5px' }} disabled={retailSubmitting}>
                    {retailSubmitting ? 'Publication…' : 'Publier en vente au détail'}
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

export default AcheteurPage;
