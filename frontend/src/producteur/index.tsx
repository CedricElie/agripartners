import React, { useState, useEffect, useRef } from 'react';
import UserProfileModal from '../shared/UserProfileModal';
import GlobalSearchBar from '../shared/GlobalSearchBar';
import LotDetailsModal from '../shared/LotDetailsModal';
import NetworkNavAlerts from '../shared/NetworkNavAlerts';
import TrajetDetailsModal from '../shared/TrajetDetailsModal';

interface ProducteurIndexProps {
  user: any;
  onLogout: () => void;
  lots: any[];
  onLotPublished: () => void;
  onAdmin?: () => void;
}

const ProducteurIndex: React.FC<ProducteurIndexProps> = ({ user, onLogout, lots, onLotPublished, onAdmin }) => {
  // Active tab
  const [activeTab, setActiveTab] = useState<'lots' | 'commandes' | 'notifications'>('lots');

  // Notification history states (persisted in PostgreSQL public.notification)
  const [notifHistory, setNotifHistory] = useState<any[]>([]);
  const [notifUnreadCount, setNotifUnreadCount] = useState(0);
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread' | 'bids' | 'transport' | 'commandes' | 'reseau'>('all');
  const [notifLoading, setNotifLoading] = useState(false);

  // Create Lot states
  const [variete, setVariete] = useState('');
  const [dateRecolte, setDateRecolte] = useState('');
  const [quantite, setQuantite] = useState('');
  const [uniteMesure, setUniteMesure] = useState('Kg');
  const [prixUnitaire, setPrixUnitaire] = useState('');
  const [devise, setDevise] = useState('FCFA');
  const [typeLot, setTypeLot] = useState('Agricole');
  const [description, setDescription] = useState('');
  const [photoDataUrls, setPhotoDataUrls] = useState<string[]>([]);
  const [venteAuDetail, setVenteAuDetail] = useState(false);

  // Edit Lot states
  const [editingLot, setEditingLot] = useState<any>(null);
  const [searchResultLot, setSearchResultLot] = useState<any | null>(null);
  const [editVariete, setEditVariete] = useState('');
  const [editDateRecolte, setEditDateRecolte] = useState('');
  const [editQuantite, setEditQuantite] = useState('');
  const [editUniteMesure, setEditUniteMesure] = useState('Kg');
  const [editPrixUnitaire, setEditPrixUnitaire] = useState('');
  const [editDevise, setEditDevise] = useState('FCFA');
  const [editTypeLot, setEditTypeLot] = useState('Agricole');
  const [editDescription, setEditDescription] = useState('');
  const [editPhotoDataUrls, setEditPhotoDataUrls] = useState<string[]>([]);
  const [editVenteAuDetail, setEditVenteAuDetail] = useState(false);

  const [selectedBid, setSelectedBid] = useState<any>(null);
  const [selectedTrajet, setSelectedTrajet] = useState<any | null>(null);
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [newChatMessage, setNewChatMessage] = useState('');
  const [pendingBidDecision, setPendingBidDecision] = useState<'Accepté' | 'Refusé' | null>(null);
  const [acceptConfirmed, setAcceptConfirmed] = useState(false);
  const [bidActionLoading, setBidActionLoading] = useState(false);
  const [bidActionFeedback, setBidActionFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const selectedBidRef = useRef<any>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    selectedBidRef.current = selectedBid;
  }, [selectedBid]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  // Commandes states
  const [commandesVendeur, setCommandesVendeur] = useState<any[]>([]);
  const [commandesAcheteur, setCommandesAcheteur] = useState<any[]>([]);
  const [highlightedCommandeId, setHighlightedCommandeId] = useState<string | null>(null);
  const [confirmingVendorId, setConfirmingVendorId] = useState<string | null>(null);
  const [commandeFeedback, setCommandeFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [incidentCmd, setIncidentCmd] = useState<any | null>(null);
  const [incidentMotif, setIncidentMotif] = useState('');
  const [incidentSubmitting, setIncidentSubmitting] = useState(false);

  // Rating modal states
  const [ratingTarget, setRatingTarget] = useState<any>(null);
  const [ratingNote, setRatingNote] = useState(5);
  const [ratingComment, setRatingComment] = useState('');
  const [ratingCommandeId, setRatingCommandeId] = useState<string | null>(null);

  // Fetch commandes
  const fetchCommandes = () => {
    fetch('/api/commandes/me', {
      headers: { Authorization: `Bearer ${localStorage.getItem('agp_token')}` }
    })
      .then(res => res.json())
      .then(data => {
        setCommandesVendeur(data.en_tant_que_vendeur || []);
        setCommandesAcheteur(data.en_tant_qu_acheteur || []);
      })
      .catch(() => {/* silent */});
  };

  // Fetch notification history (PostgreSQL public.notification)
  const fetchNotificationHistory = () => {
    const token = localStorage.getItem('agp_token');
    if (!token) return;
    setNotifLoading(true);
    fetch('/api/notifications?limit=100', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => (res.ok ? res.json() : { notifications: [], unread_count: 0 }))
      .then((data) => {
        setNotifHistory(Array.isArray(data.notifications) ? data.notifications : []);
        setNotifUnreadCount(typeof data.unread_count === 'number' ? data.unread_count : 0);
      })
      .catch(() => {})
      .finally(() => setNotifLoading(false));
  };

  const markNotifRead = (notifId: string) => {
    const token = localStorage.getItem('agp_token');
    if (!token) return;
    fetch(`/api/notifications/${encodeURIComponent(notifId)}/read`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => {
        if (res.ok) {
          setNotifHistory((prev) => prev.map((n) => (n.id_notification === notifId ? { ...n, lue: true } : n)));
          setNotifUnreadCount((c) => Math.max(0, c - 1));
        }
      })
      .catch(() => {});
  };

  const markAllNotifsRead = () => {
    const token = localStorage.getItem('agp_token');
    if (!token) return;
    fetch('/api/notifications/read-all', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => {
        if (res.ok) {
          setNotifHistory((prev) => prev.map((n) => ({ ...n, lue: true })));
          setNotifUnreadCount(0);
        }
      })
      .catch(() => {});
  };

  const openNotificationTarget = (notif: any) => {
    if (!notif.lue) markNotifRead(notif.id_notification);
    const target = notif.lien_redirection || '/';
    if (target.startsWith('/?bid=')) {
      window.dispatchEvent(new CustomEvent('agp:open-bid', { detail: { id_bid: target.slice('/?bid='.length) } }));
      return;
    }
    if (target.startsWith('/?trajet=')) {
      window.dispatchEvent(new CustomEvent('agp:open-trajet', { detail: { id_trajet: target.slice('/?trajet='.length) } }));
      return;
    }
    if (target.startsWith('/?commande=')) {
      window.dispatchEvent(new CustomEvent('agp:open-commande', { detail: { id_commande: target.slice('/?commande='.length) } }));
      return;
    }
    if (target && target !== '/') {
      window.location.href = target;
    }
  };

  useEffect(() => {
    fetchCommandes();
    fetchNotificationHistory();
  }, []);

  // Confirm vendeur (remise / livraison physique — OP-08)
  const confirmVendeur = (commandeId: string) => {
    setCommandeFeedback(null);
    fetch(`/api/commandes/${encodeURIComponent(commandeId)}/confirm-vendeur`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${localStorage.getItem('agp_token')}`
      }
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur serveur');
        return data;
      })
      .then((data) => {
        setConfirmingVendorId(null);
        setCommandeFeedback({
          type: 'success',
          message: data.message || 'Confirmation de remise enregistrée.'
        });
        fetchCommandes();
        onLotPublished();
      })
      .catch((err) => {
        setCommandeFeedback({
          type: 'error',
          message: err.message || 'Erreur lors de la confirmation.'
        });
      });
  };

  // Signaler un incident de livraison (OP-08 RS-08.2)
  const submitIncident = (e: React.FormEvent) => {
    e.preventDefault();
    if (!incidentCmd || incidentMotif.trim().length < 5 || incidentSubmitting) return;
    setIncidentSubmitting(true);
    setCommandeFeedback(null);
    fetch(`/api/commandes/${encodeURIComponent(incidentCmd.id_commande)}/incident`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${localStorage.getItem('agp_token')}`
      },
      body: JSON.stringify({ motif: incidentMotif.trim() })
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur serveur');
        return data;
      })
      .then((data) => {
        setIncidentCmd(null);
        setIncidentMotif('');
        setCommandeFeedback({
          type: 'success',
          message: data.message || 'Incident enregistré et notifié aux partenaires.'
        });
        fetchCommandes();
      })
      .catch((err) => {
        setCommandeFeedback({
          type: 'error',
          message: err.message || "Erreur lors du signalement de l'incident."
        });
      })
      .finally(() => setIncidentSubmitting(false));
  };

  // Open rating modal
  const openRatingModal = (targetUser: any, commandeId: string) => {
    setRatingTarget(targetUser);
    setRatingCommandeId(commandeId);
    setRatingNote(5);
    setRatingComment('');
    const el = document.getElementById('ratingModal');
    if (el) {
      const bs = (window as any).bootstrap;
      bs.Modal.getOrCreateInstance(el).show();
    }
  };

  // Submit rating
  const submitRating = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ratingTarget) return;
    fetch('/api/evaluations/utilisateur', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${localStorage.getItem('agp_token')}`
      },
      body: JSON.stringify({
        id_cible: ratingTarget.id_utilisateur || ratingTarget.id,
        id_commande: ratingCommandeId,
        note: ratingNote,
        commentaire: ratingComment
      })
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur');
        return data;
      })
      .then(() => {
        const el = document.getElementById('ratingModal');
        if (el) {
          const bs = (window as any).bootstrap;
          const inst = bs.Modal.getInstance(el);
          if (inst) inst.hide();
        }
        setRatingTarget(null);
        setCommandeFeedback({ type: 'success', message: 'Merci pour votre évaluation !' });
        fetchCommandes();
      })
      .catch((err) => {
        setCommandeFeedback({ type: 'error', message: err.message || "Erreur lors de l'envoi de la note." });
      });
  };

  const openBidChat = (bid: any) => {
    setSelectedBid(bid);
    selectedBidRef.current = bid;
    setChatMessages(bid.messages || []);
    setNewChatMessage('');
    setPendingBidDecision(null);
    setAcceptConfirmed(false);
    setBidActionLoading(false);
    setBidActionFeedback(null);
    fetch(`/api/bids/${bid.id_bid}/messages`, {
      headers: { Authorization: `Bearer ${localStorage.getItem('agp_token')}` }
    })
      .then(res => (res.ok ? res.json() : []))
      .then(data => {
        if (Array.isArray(data)) setChatMessages(data);
      })
      .catch(() => {});
    const modalEl = document.getElementById('bidChatModal');
    if (modalEl) {
      const bs = (window as any).bootstrap;
      const modal = bs.Modal.getOrCreateInstance(modalEl);
      modal.show();
    }
  };

  // Real-time WebSocket sync for bid messages & new bids (zero page refresh)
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
          if (selectedBidRef.current?.id_bid === data.id_bid) {
            setChatMessages((prev) => {
              if (prev.some((m) => m.id_message === data.message.id_message)) return prev;
              return [...prev, data.message];
            });
          }
        } else if (data.type === 'BID_NEW' || data.type === 'BID_STATUS') {
          onLotPublished();
          fetchNotificationHistory();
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
          fetchNotificationHistory();
        } else if (
          data.type === 'CONNECTION_INVITE' ||
          data.type === 'CONNECTION_UPDATED' ||
          data.type === 'COOP_INVITE' ||
          data.type === 'COOP_MEMBER_UPDATED' ||
          data.type === 'COOP_LOT_VALIDATED'
        ) {
          fetchNotificationHistory();
        }
        if (data.type === 'BID_MESSAGE') {
          fetchNotificationHistory();
        }
      } catch {
        // ignore malformed frames
      }
    };
    return () => ws.close();
  }, [onLotPublished]);

  // Lightweight fallback sync while bid modal is open + clear selectedBid when modal closes
  useEffect(() => {
    if (!selectedBid) return;
    const bidId = selectedBid.id_bid;
    const timer = setInterval(() => {
      fetch(`/api/bids/${bidId}/messages`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('agp_token')}` }
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((msgs) => {
          if (Array.isArray(msgs)) setChatMessages(msgs);
        })
        .catch(() => {});
    }, 3000);

    const modalEl = document.getElementById('bidChatModal');
    const onHidden = () => {
      setSelectedBid(null);
      setPendingBidDecision(null);
      setAcceptConfirmed(false);
      setBidActionFeedback(null);
    };
    modalEl?.addEventListener('hidden.bs.modal', onHidden);
    return () => {
      clearInterval(timer);
      modalEl?.removeEventListener('hidden.bs.modal', onHidden);
    };
  }, [selectedBid]);

  // Deep-link / clickable notification handler: open bid conversation by ID
  useEffect(() => {
    const openByBidId = (bidId: string) => {
      if (!/^[0-9a-f-]{36}$/i.test(bidId)) return;
      fetch(`/api/bids/${encodeURIComponent(bidId)}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('agp_token')}` }
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((bid) => {
          if (bid && bid.id_bid) openBidChat(bid);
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

  const openTrajetById = (trajetId: string) => {
    if (!/^[0-9a-f-]{36}$/i.test(trajetId)) return;
    fetch(`/api/trajets/${encodeURIComponent(trajetId)}`, {
      headers: { Authorization: `Bearer ${localStorage.getItem('agp_token')}` }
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

  // Deep-link / clickable notification handler: switch to Mes Commandes & highlight order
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

  const sendChatMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChatMessage.trim() || !selectedBid) return;
    fetch(`/api/bids/${selectedBid.id_bid}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${localStorage.getItem('agp_token')}`
      },
      body: JSON.stringify({ contenu_texte: newChatMessage.trim() })
    })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (!data) return;
        setChatMessages((prev) => {
          if (prev.some((m) => m.id_message === data.id_message)) return prev;
          return [...prev, data];
        });
        setNewChatMessage('');
      })
      .catch(() => {});
  };

  const updateBidStatus = (status: 'Accepté' | 'Refusé') => {
    if (!selectedBid || bidActionLoading) return;
    if (status === 'Accepté' && !acceptConfirmed) return;
    setBidActionLoading(true);
    setBidActionFeedback(null);
    fetch(`/api/bids/${selectedBid.id_bid}/status`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${localStorage.getItem('agp_token')}`
      },
      body: JSON.stringify({ statut_bid: status })
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur serveur');
        return data;
      })
      .then((data) => {
        setSelectedBid((prev: any) => (prev ? { ...prev, statut_bid: status } : prev));
        setPendingBidDecision(null);
        setAcceptConfirmed(false);
        setBidActionFeedback({
          type: 'success',
          message: data.message || `Offre ${status.toLowerCase()} avec succès.`
        });
        onLotPublished();
      })
      .catch((err) => {
        setBidActionFeedback({
          type: 'error',
          message: err.message || 'Impossible de mettre à jour le statut de l’offre.'
        });
      })
      .finally(() => {
        setBidActionLoading(false);
      });
  };

  // Compresser une image via un canvas (max 800px, qualité 0.7)
  const compressImage = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const reader = new FileReader();
      reader.onload = (ev) => {
        img.onload = () => {
          const MAX_W = 800;
          const MAX_H = 600;
          let w = img.width, h = img.height;
          if (w > MAX_W) { h = h * MAX_W / w; w = MAX_W; }
          if (h > MAX_H) { w = w * MAX_H / h; h = MAX_H; }
          const canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) return reject('Canvas error');
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.7));
        };
        img.onerror = reject;
        img.src = ev.target?.result as string;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      try {
        const compressed = await Promise.all(Array.from(files).map((f: File) => compressImage(f)));
        setPhotoDataUrls(compressed);
      } catch (err) {
        console.error('Image compression error:', err);
        setPhotoDataUrls([]);
      }
    } else {
      setPhotoDataUrls([]);
    }
  };

  const handleEditFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files) {
      const urls: string[] = [];
      Array.from(files).forEach((file: any) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string') {
            urls.push(reader.result);
            if (urls.length === files.length) {
              setEditPhotoDataUrls(urls);
            }
          }
        };
        reader.readAsDataURL(file);
      });
    } else {
      setEditPhotoDataUrls([]);
    }
  };

  const startEditing = (lot: any) => {
    setEditingLot(lot);
    setEditVariete(lot.variete || '');
    // Prisma peut retourner date_recolte comme objet Date ou comme chaîne ISO.
    // On passe systématiquement par new Date() pour obtenir le format yyyy-MM-dd
    // attendu par l'input HTML de type "date".
    setEditDateRecolte(lot.date_recolte ? new Date(lot.date_recolte).toISOString().substring(0, 10) : '');
    setEditQuantite(lot.quantite_disponible ? lot.quantite_disponible.toString() : '');
    setEditUniteMesure(lot.unite_mesure || 'Kg');
    setEditPrixUnitaire(lot.prix_unitaire ? lot.prix_unitaire.toString() : '');
    setEditDevise(lot.devise || 'FCFA');
    setEditTypeLot(lot.type_lot || 'Agricole');
    setEditDescription(lot.description || '');
    setEditVenteAuDetail(lot.vente_au_detail || false);
    setEditPhotoDataUrls([]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const payload = {
      id_utilisateur: user.id_utilisateur,
      variete,
      date_recolte: dateRecolte || null,
      quantite_disponible: parseFloat(quantite),
      unite_mesure: uniteMesure,
      prix_unitaire: parseFloat(prixUnitaire),
      devise,
      type_lot: typeLot,
      description: description || '',
      vente_au_detail: venteAuDetail,
      photos: photoDataUrls
    };

    fetch('/api/lots', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('agp_token')}`
      },
      body: JSON.stringify(payload)
    })
    .then(async (res) => {
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Erreur lors de la publication du lot');
      }
      return res.json();
    })
    .then(() => {
      setVariete('');
      setDateRecolte('');
      setQuantite('');
      setPrixUnitaire('');
      setDescription('');
      setPhotoDataUrls([]);
      setVenteAuDetail(false);
      onLotPublished();

      // Fermer le modal
      const modalElement = document.getElementById('publishLotModal');
      if (modalElement) {
        const bs = (window as any).bootstrap;
        if (bs) {
          const inst = bs.Modal.getInstance(modalElement);
          if (inst) inst.hide();
        }
      }
      alert('✅ Lot publié avec succès !');
    })
    .catch(err => {
      console.error('Submit lot error:', err);
      alert('❌ Erreur lors de la publication : ' + err.message);
    });
  };

  const handleUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLot) return;

    const payload = {
      variete: editVariete,
      date_recolte: editDateRecolte || null,
      quantite_disponible: parseFloat(editQuantite),
      unite_mesure: editUniteMesure,
      prix_unitaire: parseFloat(editPrixUnitaire),
      devise: editDevise,
      type_lot: editTypeLot,
      description: editDescription || '',
      vente_au_detail: editVenteAuDetail,
      photos: editPhotoDataUrls.length > 0 ? editPhotoDataUrls : undefined
    };

    fetch(`/api/lots/${editingLot.id_lot}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('agp_token')}`
      },
      body: JSON.stringify(payload)
    })
    .then(res => {
      if (!res.ok) throw new Error('Erreur lors de la mise à jour du lot');
      return res.json();
    })
    .then(() => {
      onLotPublished();
      setEditingLot(null);
      
      // Close the modal via Bootstrap utility
      const modalElement = document.getElementById('manageLotModal');
      if (modalElement) {
        const bootstrap = (window as any).bootstrap;
        if (bootstrap) {
          const modalInstance = bootstrap.Modal.getInstance(modalElement);
          if (modalInstance) modalInstance.hide();
        }
      }
    })
    .catch(err => {
      console.error('Update lot error:', err);
      alert('Erreur lors de la modification : ' + err.message);
    });
  };

  const handleDelete = () => {
    if (!editingLot) return;
    if (!confirm('Êtes-vous sûr de vouloir supprimer cette offre définitivement ?')) return;

    fetch(`/api/lots/${editingLot.id_lot}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('agp_token')}`
      }
    })
    .then(res => {
      if (!res.ok) throw new Error('Erreur lors de la suppression');
      return res.json();
    })
    .then(() => {
      onLotPublished();
      setEditingLot(null);

      // Close the modal via Bootstrap utility
      const modalElement = document.getElementById('manageLotModal');
      if (modalElement) {
        const bootstrap = (window as any).bootstrap;
        if (bootstrap) {
          const modalInstance = bootstrap.Modal.getInstance(modalElement);
          if (modalInstance) modalInstance.hide();
        }
      }
    })
    .catch(err => {
      console.error('Delete lot error:', err);
      alert('Erreur lors de la suppression : ' + err.message);
    });
  };

  return (
    <div className="producteur-module min-vh-100 bg-light">
      {/* Navbar Horizontale Fixée en Haut */}
      <nav className="navbar navbar-expand-lg navbar-dark fixed-top shadow-sm" style={{ backgroundColor: '#1b4332' }}>
        <div className="container-fluid px-4">
          <a className="navbar-brand fw-bold" href="#">
            <i className="bi bi-tree-fill me-2"></i>
            AgriPartners - Producteur
          </a>
            {/* BARRE DE RECHERCHE CENTRALE */}
            <div className="mx-auto" style={{ flex: 1, maxWidth: '400px' }}>
              <GlobalSearchBar 
                lots={lots.filter((l: any) => l.statut_lot !== 'Archivé')} 
                onResultClick={(lot) => setSearchResultLot(lot)} 
              />
            </div>

          <div className="d-flex align-items-center ms-auto">
            {/* Coopératives & Réseau B2B Links */}
            <a
              href="/cooperatives"
              className="btn btn-light btn-sm fw-semibold px-3 me-2 d-flex align-items-center"
            >
              <i className="bi bi-diagram-3 me-1"></i>
              Coopératives
            </a>
            <a
              href="/network"
              className="btn btn-light text-success btn-sm fw-bold rounded-pill px-3 me-3 d-flex align-items-center"
            >
              <i className="bi bi-people-fill me-1"></i>
              Réseau B2B
            </a>

            {/* Actionable Messages & Notifications */}
            <NetworkNavAlerts
              onViewHistory={() => {
                setActiveTab('notifications');
                fetchNotificationHistory();
              }}
            />

            {/* User Name & Profile */}
            <div 
              className="text-white me-4 d-flex align-items-center"
              style={{ cursor: 'pointer' }}
              data-bs-toggle="modal" 
              data-bs-target="#userProfileModal"
            >
              <i className="bi bi-person-circle fs-4 me-2"></i>
              <span className="fw-medium text-decoration-underline-hover">{user.prenom} {user.nom}</span>
            </div>

            {/* Logout Button */}
            {onAdmin && (
              <button 
                className="btn btn-outline-warning btn-sm d-flex align-items-center me-2 rounded-pill" 
                onClick={onAdmin}
              >
                <i className="bi bi-shield-lock-fill me-1"></i>
                Admin
              </button>
            )}
            <button 
              className="btn btn-outline-light btn-sm d-flex align-items-center" 
              onClick={onLogout}
            >
              <i className="bi bi-box-arrow-right me-2"></i>
              Déconnexion
            </button>
          </div>
        </div>
      </nav>

      {/* Main Content Area */}
      <div className="container-fluid" style={{ marginTop: '90px' }}>
        <div className="row p-4">
          <div className="col-12 mb-4">
            <div className="d-flex justify-content-between align-items-center">
              <p className="text-muted mb-0 fs-5">
                Bienvenue sur votre espace de production, <strong>{user.prenom}</strong>. 
              </p>
              <button className="btn btn-success fw-bold px-4 shadow-sm" data-bs-toggle="modal" data-bs-target="#publishLotModal">
                <i className="bi bi-plus-circle me-2"></i>
                Publier une offre
              </button>
            </div>
          </div>

          {/* Tab Navigation */}
          <div className="col-12 mb-4">
            <ul className="nav nav-pills gap-2">
              <li className="nav-item">
                <button className={`nav-link ${activeTab === 'lots' ? 'active bg-success' : 'text-success'}`} onClick={() => setActiveTab('lots')}>
                  <i className="bi bi-box-seam me-2"></i>Mes Lots
                </button>
              </li>
              <li className="nav-item position-relative">
                <button className={`nav-link ${activeTab === 'commandes' ? 'active bg-success' : 'text-success'}`} onClick={() => { setActiveTab('commandes'); fetchCommandes(); }}>
                  <i className="bi bi-receipt me-2"></i>Mes Commandes
                  {commandesVendeur.filter((c: any) => c.statut_commande === 'Initiée').length > 0 && (
                    <span className="badge bg-danger ms-2 rounded-pill">{commandesVendeur.filter((c: any) => c.statut_commande === 'Initiée').length}</span>
                  )}
                </button>
              </li>
              <li className="nav-item position-relative">
                <button
                  className={`nav-link ${activeTab === 'notifications' ? 'active bg-success' : 'text-success'}`}
                  onClick={() => { setActiveTab('notifications'); fetchNotificationHistory(); }}
                >
                  <i className="bi bi-clock-history me-2"></i>Historique Notifications
                  {notifUnreadCount > 0 && (
                    <span className="badge bg-danger ms-2 rounded-pill">{notifUnreadCount}</span>
                  )}
                </button>
              </li>
            </ul>
          </div>

          {/* TAB: Mes Lots (existing content) */}
          {activeTab === 'lots' && (<>
          
          {/* Left Column: My Published Lots */}
          <div className="col-md-8">
            <h4 className="fw-bold mb-4 text-dark"><i className="bi bi-box-seam text-success me-2"></i>Mes produits publiés</h4>
            <div className="row">
              {lots.filter((lot: any) => lot.id_utilisateur === user.id_utilisateur).length === 0 ? (
                <div className="col-12">
                  <div className="card border-0 shadow-sm rounded-4 p-5 text-center bg-white">
                    <div className="mb-3">
                      <i className="bi bi-inbox text-success d-inline-block" style={{ fontSize: '3rem' }}></i>
                    </div>
                    <h5 className="fw-bold text-dark">Aucune offre publiée</h5>
                    <p className="text-muted mx-auto" style={{ maxWidth: '400px' }}>
                      Vous n'avez pas encore mis en vente vos récoltes. Publiez votre premier lot de produits dès maintenant !
                    </p>
                    <button className="btn btn-success fw-bold rounded-pill px-4 mt-2" data-bs-toggle="modal" data-bs-target="#publishLotModal">
                      <i className="bi bi-plus-circle me-2"></i>Publier mon premier lot
                    </button>
                  </div>
                </div>
              ) : (
                lots.filter((lot: any) => lot.id_utilisateur === user.id_utilisateur).map((lot: any, idx: number) => (
                  <div className="col-md-6 mb-4" key={`my-${idx}`}>
                    <div className="card shadow-sm border-0 h-100 rounded-4 overflow-hidden">
                      <img src={lot.chemin_url} className="card-img-top" alt={lot.variete} style={{ height: '200px', objectFit: 'cover' }} />
                      <div className="card-body">
                        <div className="d-flex justify-content-between align-items-start mb-2">
                          <div>
                            <h5 className="card-title fw-bold mb-1">{lot.variete}</h5>
                            {lot.cooperative ? (
                              <span className="badge text-white" style={{ backgroundColor: '#1B4332', fontSize: '0.68rem', borderRadius: '4px' }}>
                                <i className="bi bi-diagram-3-fill me-1"></i>Lot collectif — {lot.cooperative.nom_cooperative}
                              </span>
                            ) : (
                              <span className="badge bg-light text-muted border" style={{ fontSize: '0.68rem', borderRadius: '4px' }}>
                                Offre individuelle
                              </span>
                            )}
                          </div>
                          <span className="badge bg-success">{lot.statut_lot || 'Disponible'}</span>
                        </div>
                        <h6 className="text-success fw-bold">{lot.prix_unitaire.toLocaleString()} {lot.devise} / {lot.unite_mesure}</h6>
                        <p className="card-text text-muted small mt-3">{lot.description}</p>
                        <hr />
                        <div className="d-flex justify-content-between align-items-center text-muted small">
                          <span><i className="bi bi-box me-1"></i> {lot.quantite_disponible} {lot.unite_mesure}s</span>
                          <span><i className="bi bi-geo-alt me-1"></i> {lot.localisation}</span>
                        </div>
                        {lot.bids && lot.bids.filter((b: any) => b.statut_bid === 'En attente').length > 0 && (
                          <div className="mt-3 p-2 bg-light rounded small border border-warning">
                            <strong className="text-warning"><i className="bi bi-bell-fill me-1"></i> {lot.bids.filter((b: any) => b.statut_bid === 'En attente').length} Offre(s) en cours !</strong>
                            <ul className="list-unstyled mb-0 mt-2">
                              {lot.bids.map((bid: any, bIdx: number) => (
                                <li key={bIdx} className="mb-1 pb-1 border-bottom border-white d-flex justify-content-between align-items-center">
                                  <span>De: <strong>{bid.acheteur?.prenom} {bid.acheteur?.nom}</strong> <br/><span className="text-muted" style={{fontSize: '0.8em'}}>{bid.acheteur?.type_acteur} - {bid.acheteur?.telephone}</span></span>
                                  <div className="text-end">
                                    <span className="fw-bold text-success d-block mb-1">{Number(bid.prix_unitaire_propose).toLocaleString()} {bid.devise}</span>
                                    <span className="badge bg-secondary mb-1">{bid.statut_bid}</span><br/>
                                    <button type="button" className="btn btn-sm btn-outline-warning py-0" style={{ borderRadius: '5px' }} onClick={() => openBidChat({ ...bid, lot: { variete: lot.variete, unite_mesure: lot.unite_mesure } })}>Négocier</button>
                                  </div>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                      <div className="card-footer bg-white border-0 p-3 pt-0">
                        <button className="btn btn-outline-success w-100 rounded-pill btn-sm" data-bs-toggle="modal" data-bs-target="#manageLotModal" onClick={() => startEditing(lot)}>Gérer le lot</button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Right Column: Other Users' Lots */}
          <div className="col-md-4">
            <h5 className="fw-bold mb-4 text-muted"><i className="bi bi-globe-americas me-2"></i>Annonces de la coopérative</h5>
            <div className="d-flex flex-column gap-3">
              {lots.filter((lot: any) => lot.id_utilisateur !== user.id_utilisateur && lot.statut_lot !== 'Archivé').length === 0 ? (
                <div className="card shadow-sm border-0 rounded-4 p-4 text-center bg-white text-muted">
                  <i className="bi bi-chat-left-dots fs-3 mb-2 d-block"></i>
                  <span className="small">Aucune autre annonce disponible.</span>
                </div>
              ) : (
                lots.filter((lot: any) => lot.id_utilisateur !== user.id_utilisateur && lot.statut_lot !== 'Archivé').map((lot: any, idx: number) => (
                  <div className="card shadow-sm border-0 rounded-4 overflow-hidden bg-white mb-3" key={`other-${idx}`}>
                    <div className="position-relative">
                      <img src={lot.chemin_url} className="w-100" alt={lot.variete} style={{ height: '140px', objectFit: 'cover' }} />
                      <span className="position-absolute top-0 end-0 bg-success text-white px-3 py-1 m-2 rounded-pill small fw-bold shadow-sm">
                        {lot.type_lot}
                      </span>
                    </div>
                    <div className="card-body p-3">
                      <h6 className="card-title fw-bold text-success mb-1" style={{ fontSize: '1.1rem' }}>{lot.variete}</h6>
                      <h5 className="fw-extrabold text-success mb-2" style={{ fontSize: '1.25rem' }}>
                        {lot.prix_unitaire.toLocaleString()} {lot.devise} <span className="small text-muted fw-normal">/ {lot.unite_mesure}</span>
                      </h5>

                      <div className="d-flex justify-content-between align-items-center mb-3 text-muted small border-bottom pb-2">
                        <span><i className="bi bi-box-seam me-1"></i> {lot.quantite_disponible} {lot.unite_mesure}s</span>
                        <span><i className="bi bi-calendar2-check me-1"></i> Récolte : {lot.date_recolte ? new Date(lot.date_recolte).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : 'N/A'}</span>
                      </div>

                      {/* Publisher Details */}
                      <div className="bg-light rounded-3 p-2 mb-2">
                        <div className="d-flex align-items-center gap-2 mb-1">
                          <i className="bi bi-person-badge-fill text-success fs-5"></i>
                          <div>
                            <span className="fw-bold d-block text-dark small">{lot.proprietaire ? `${lot.proprietaire.prenom} ${lot.proprietaire.nom}` : 'Coopérateur'}</span>
                            <span className="text-muted d-block" style={{ fontSize: '0.7rem' }}>Rôle : {lot.proprietaire?.type_acteur || 'Producteur'}</span>
                          </div>
                        </div>
                        <div className="d-flex justify-content-between align-items-center text-muted" style={{ fontSize: '0.75rem' }}>
                          <span><i className="bi bi-telephone-fill me-1 text-success"></i> {lot.proprietaire?.telephone || 'N/A'}</span>
                          <span><i className="bi bi-geo-alt-fill me-1 text-success"></i> {lot.proprietaire?.localite || 'Yaoundé'}</span>
                        </div>
                      </div>

                      {/* Bids en cours sur ce lot coopératif */}
                      {lot.bids && lot.bids.filter((b: any) => b.statut_bid === 'En attente').length > 0 && (
                        <div className="text-center mt-2 mb-1">
                          <span className="badge bg-warning text-dark px-2 py-1 rounded-pill shadow-sm" style={{ fontSize: '0.7rem' }}>
                            <i className="bi bi-fire me-1 text-danger"></i>
                            {lot.bids.filter((b: any) => b.statut_bid === 'En attente').length} offre(s) en cours
                          </span>
                        </div>
                      )}

                      {/* Date de publication */}
                      <div className="d-flex justify-content-between align-items-center text-muted mt-2" style={{ fontSize: '0.7rem' }}>
                        <span><i className="bi bi-clock me-1"></i> Publié le : {lot.date_recolte ? new Date(new Date(lot.date_recolte).getTime() - 12*60*60*1000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Aujourd\'hui'}</span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </>)}

          {/* TAB: Mes Commandes */}
          {activeTab === 'commandes' && (
          <div className="col-12">
            <h4 className="fw-bold mb-3 text-dark"><i className="bi bi-receipt text-success me-2"></i>Commandes sur mes lots (Vendeur)</h4>

            {commandeFeedback && (
              <div
                className={`alert ${commandeFeedback.type === 'success' ? 'alert-success' : 'alert-danger'} alert-dismissible fade show small fw-semibold mb-3`}
                style={{ borderRadius: '6px' }}
              >
                {commandeFeedback.message}
                <button type="button" className="btn-close" onClick={() => setCommandeFeedback(null)}></button>
              </div>
            )}
            
            {commandesVendeur.length === 0 ? (
              <div className="card border-0 shadow-sm rounded-4 p-5 text-center bg-white">
                <i className="bi bi-inbox text-success d-block mb-3" style={{ fontSize: '3rem' }}></i>
                <h5 className="fw-bold">Aucune commande reçue</h5>
                <p className="text-muted">Vos commandes apparaîtront ici lorsque des acheteurs accepteront vos offres.</p>
              </div>
            ) : (
              <div className="row">
                {commandesVendeur.map((cmd: any, idx: number) => {
                  const lot = cmd.compositions?.[0]?.lot;
                  const photo = lot?.photos?.[0]?.chemin_url;
                  const isClosed = cmd.statut_commande === 'Clôturée' || cmd.statut_commande === 'Livrée & Payée';
                  const vendorAlreadyConfirmed = cmd.transaction?.statut_confirmation === 'Confirmé par le vendeur';
                  const buyerAlreadyConfirmed = cmd.transaction?.statut_confirmation === "Confirmé par l'acheteur";
                  const statusLabel = isClosed
                    ? 'Livrée & Clôturée'
                    : cmd.statut_commande === 'En litige'
                      ? 'Incident signalé'
                      : cmd.statut_commande;
                  const statusBg = isClosed
                    ? '#1B4332'
                    : cmd.statut_commande === 'En litige'
                      ? '#991B1B'
                      : '#A16207';
                  const transporterOwner = cmd.trajet?.vehicule?.proprietaire;
                  const myEvals = Array.isArray(cmd.evaluations)
                    ? cmd.evaluations.filter((ev: any) => ev.id_auteur === user.id_utilisateur)
                    : [];
                  const ratedBuyer = cmd.acheteur && myEvals.some((ev: any) => ev.id_cible === cmd.acheteur.id_utilisateur);
                  const ratedTransporter = transporterOwner && myEvals.some((ev: any) => ev.id_cible === transporterOwner.id_utilisateur);
                  const isHighlighted = highlightedCommandeId === cmd.id_commande;
                  return (
                    <div className="col-md-6 col-lg-4 mb-4" key={`cv-${cmd.id_commande || idx}`}>
                      <div
                        className="card shadow-sm h-100 overflow-hidden"
                        style={{
                          borderRadius: '8px',
                          border: isHighlighted ? '2px solid #A16207' : '1px solid #E5E7EB'
                        }}
                      >
                        {photo && <img src={photo} className="card-img-top" alt="" style={{ height: '140px', objectFit: 'cover' }} />}
                        <div className="card-body">
                          <div className="d-flex justify-content-between align-items-start mb-2">
                            <h6 className="fw-bold mb-0">{lot?.variete || 'Lot'}</h6>
                            <span className="badge text-white" style={{ backgroundColor: statusBg, borderRadius: '5px' }}>{statusLabel}</span>
                          </div>
                          <div className="small text-muted mb-2">
                            <i className="bi bi-person me-1"></i>
                            Acheteur : <strong>{cmd.acheteur?.prenom} {cmd.acheteur?.nom}</strong>
                            <br />
                            <i className="bi bi-telephone me-1"></i> {cmd.acheteur?.telephone || 'N/A'}
                            <span className="ms-2 badge bg-light text-dark">{cmd.acheteur?.type_acteur}</span>
                          </div>
                          <div className="fw-bold text-success mb-2">
                            {Number(cmd.montant_total).toLocaleString()} {cmd.devise}
                          </div>
                          <div className="small text-muted">
                            <i className="bi bi-calendar me-1"></i>
                            {new Date(cmd.date_creation).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </div>

                          {cmd.trajet && (
                            <div
                              className="mt-3 p-2 border small"
                              style={{
                                borderRadius: '6px',
                                backgroundColor: '#F5F6F4',
                                borderColor: cmd.trajet.statut_transport === 'Livré' ? '#1B4332' : '#A16207'
                              }}
                            >
                              <div className="d-flex justify-content-between align-items-center fw-semibold mb-1">
                                <span>
                                  <i className="bi bi-truck me-1" style={{ color: '#1B4332' }}></i>
                                  Transport : {cmd.trajet.statut_transport}
                                </span>
                                {cmd.trajet.candidatures?.length > 0 && cmd.trajet.statut_transport === "En attente d'offre" && (
                                  <span className="badge text-white" style={{ backgroundColor: '#A16207', borderRadius: '4px' }}>
                                    {cmd.trajet.candidatures.length} offre(s)
                                  </span>
                                )}
                              </div>
                              <div className="text-muted">
                                {cmd.trajet.lieu_chargement} → {cmd.trajet.lieu_livraison}
                              </div>
                              {cmd.trajet.vehicule?.proprietaire && (
                                <div className="text-muted mt-1">
                                  Transporteur : <strong>{cmd.trajet.vehicule.proprietaire.prenom} {cmd.trajet.vehicule.proprietaire.nom}</strong>
                                </div>
                              )}
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-dark w-100 mt-2 fw-semibold"
                                style={{ borderRadius: '5px' }}
                                onClick={() => openTrajetById(cmd.trajet.id_trajet)}
                              >
                                <i className="bi bi-eye me-1"></i>Voir l'offre de transport
                              </button>
                            </div>
                          )}
                        </div>
                        <div className="card-footer bg-white border-0 p-3 pt-0 d-flex flex-column gap-2">
                          {cmd.statut_commande === 'Initiée' && vendorAlreadyConfirmed && (
                            <div className="alert alert-light border py-2 px-2 mb-0 small text-center" style={{ borderRadius: '5px' }}>
                              <i className="bi bi-hourglass-split text-warning me-1"></i>
                              Remise confirmée — en attente de la réception par l'acheteur.
                            </div>
                          )}
                          {cmd.statut_commande === 'Initiée' && buyerAlreadyConfirmed && (
                            <div className="small fw-semibold px-2 py-1 text-center" style={{ backgroundColor: '#FEF3C7', color: '#92400E', borderRadius: '5px' }}>
                              <i className="bi bi-info-circle me-1"></i>L'acheteur a confirmé la réception — confirmez la remise pour clôturer.
                            </div>
                          )}
                          {cmd.statut_commande === 'Initiée' && !vendorAlreadyConfirmed && (
                            confirmingVendorId === cmd.id_commande ? (
                              <div className="p-2 border" style={{ borderRadius: '6px', backgroundColor: '#F5F6F4', borderColor: '#1B4332' }}>
                                <div className="small fw-semibold mb-2" style={{ color: '#1F2937' }}>
                                  Confirmer la remise / livraison physique des produits ?
                                </div>
                                <div className="d-flex gap-2">
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-light border flex-fill fw-semibold"
                                    style={{ borderRadius: '5px' }}
                                    onClick={() => setConfirmingVendorId(null)}
                                  >
                                    Annuler
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-sm text-white flex-fill fw-semibold"
                                    style={{ backgroundColor: '#1B4332', borderRadius: '5px' }}
                                    onClick={() => confirmVendeur(cmd.id_commande)}
                                  >
                                    Confirmer
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                className="btn btn-sm w-100 text-white fw-semibold"
                                style={{ backgroundColor: '#1B4332', borderRadius: '5px' }}
                                onClick={() => setConfirmingVendorId(cmd.id_commande)}
                              >
                                <i className="bi bi-check-circle me-1"></i>Confirmer la remise / livraison
                              </button>
                            )
                          )}
                          {!isClosed && cmd.statut_commande !== 'En litige' && (
                            <button
                              type="button"
                              className="btn btn-outline-danger btn-sm w-100 fw-semibold"
                              style={{ borderRadius: '5px' }}
                              onClick={() => {
                                setIncidentCmd(cmd);
                                setIncidentMotif('');
                              }}
                            >
                              <i className="bi bi-exclamation-triangle me-1"></i>Signaler un incident
                            </button>
                          )}
                          {isClosed && cmd.acheteur && (
                            ratedBuyer ? (
                              <div className="small text-center text-muted fw-semibold py-1 border" style={{ borderRadius: '5px', backgroundColor: '#F5F6F4' }}>
                                <i className="bi bi-check2-circle text-success me-1"></i>Acheteur déjà noté
                              </div>
                            ) : (
                              <button
                                type="button"
                                className="btn btn-outline-warning btn-sm w-100 fw-semibold"
                                style={{ borderRadius: '5px' }}
                                onClick={() => openRatingModal(cmd.acheteur, cmd.id_commande)}
                              >
                                <i className="bi bi-star-fill me-1"></i>Noter l'acheteur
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
                                onClick={() => openRatingModal(transporterOwner, cmd.id_commande)}
                              >
                                <i className="bi bi-truck me-1"></i>Noter le transporteur
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Commandes en tant qu'acheteur */}
            {commandesAcheteur.length > 0 && (
              <>
                <h4 className="fw-bold mb-4 mt-5 text-dark"><i className="bi bi-cart-check text-success me-2"></i>Mes achats</h4>
                <div className="row">
                  {commandesAcheteur.map((cmd: any, idx: number) => {
                    const lot = cmd.compositions?.[0]?.lot;
                    const photo = lot?.photos?.[0]?.chemin_url;
                    const vendeur = lot?.proprietaire;
                    const statusColor = cmd.statut_commande === 'Livrée & Payée' ? 'bg-success' 
                      : cmd.statut_commande === 'Initiée' ? 'bg-warning text-dark' 
                      : 'bg-secondary';
                    return (
                      <div className="col-md-6 col-lg-4 mb-4" key={`ca-${idx}`}>
                        <div className="card border-0 shadow-sm rounded-4 h-100 overflow-hidden">
                          {photo && <img src={photo} className="card-img-top" alt="" style={{ height: '140px', objectFit: 'cover' }} />}
                          <div className="card-body">
                            <div className="d-flex justify-content-between align-items-start mb-2">
                              <h6 className="fw-bold mb-0">{lot?.variete || 'Lot'}</h6>
                              <span className={`badge ${statusColor} rounded-pill`}>{cmd.statut_commande}</span>
                            </div>
                            <div className="small text-muted mb-2">
                              <i className="bi bi-person me-1"></i>
                              Vendeur : <strong>{vendeur?.prenom} {vendeur?.nom}</strong>
                            </div>
                            <div className="fw-bold text-success mb-2">
                              {Number(cmd.montant_total).toLocaleString()} {cmd.devise}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
          )}

          {/* TAB: Historique des Notifications */}
          {activeTab === 'notifications' && (
            <div className="col-12">
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                <div>
                  <h4 className="fw-bold mb-0" style={{ color: '#1F2937' }}>
                    <i className="bi bi-clock-history me-2" style={{ color: '#1B4332' }}></i>
                    Historique des notifications
                  </h4>
                  <small className="text-muted">
                    Toutes vos alertes persistées (négociations, offres de transport, commandes, avis, réseau et coopératives)
                  </small>
                </div>
                <div className="d-flex gap-2">
                  <button
                    type="button"
                    className="btn btn-light btn-sm border fw-semibold"
                    style={{ borderRadius: '5px' }}
                    onClick={fetchNotificationHistory}
                    disabled={notifLoading}
                  >
                    <i className="bi bi-arrow-clockwise me-1"></i>Actualiser
                  </button>
                  {notifUnreadCount > 0 && (
                    <button
                      type="button"
                      className="btn btn-sm text-white fw-semibold"
                      style={{ backgroundColor: '#1B4332', borderRadius: '5px' }}
                      onClick={markAllNotifsRead}
                    >
                      <i className="bi bi-check2-all me-1"></i>Tout marquer comme lu ({notifUnreadCount})
                    </button>
                  )}
                </div>
              </div>

              {/* Filter Bar */}
              <div className="d-flex flex-wrap gap-2 mb-3">
                {[
                  { key: 'all', label: `Toutes (${notifHistory.length})` },
                  { key: 'unread', label: `Non lues (${notifUnreadCount})` },
                  { key: 'bids', label: 'Négociations (Bids)' },
                  { key: 'transport', label: 'Transport' },
                  { key: 'commandes', label: 'Commandes & Avis' },
                  { key: 'reseau', label: 'Réseau & Coopératives' },
                ].map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    className={`btn btn-sm fw-semibold ${notifFilter === f.key ? 'text-white' : 'btn-white border text-dark bg-white'}`}
                    style={{
                      borderRadius: '5px',
                      ...(notifFilter === f.key ? { backgroundColor: '#1B4332' } : {}),
                    }}
                    onClick={() => setNotifFilter(f.key as any)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {(() => {
                const filteredNotifs = notifHistory.filter((n) => {
                  if (notifFilter === 'unread') return !n.lue;
                  if (notifFilter === 'bids') return ['BID_NEW', 'BID_MESSAGE', 'BID_STATUS'].includes(n.type);
                  if (notifFilter === 'transport') return typeof n.type === 'string' && n.type.startsWith('TRANSPORT_');
                  if (notifFilter === 'commandes') return ['COMMANDE_CONFIRM', 'COMMANDE_CLOSED', 'COMMANDE_INCIDENT', 'EVALUATION_NEW'].includes(n.type);
                  if (notifFilter === 'reseau') return ['CONNECTION_INVITE', 'CONNECTION_UPDATED', 'COOP_INVITE', 'COOP_MEMBER_UPDATED', 'COOP_LOT_VALIDATED'].includes(n.type);
                  return true;
                });

                if (filteredNotifs.length === 0) {
                  return (
                    <div className="card border shadow-sm p-5 text-center bg-white" style={{ borderRadius: '8px' }}>
                      <i className="bi bi-bell-slash text-muted d-block mb-3" style={{ fontSize: '2.5rem' }}></i>
                      <h6 className="fw-bold mb-1" style={{ color: '#1F2937' }}>Aucune notification dans cette catégorie</h6>
                      <p className="text-muted small mb-0">
                        Toutes les nouvelles alertes reçues seront automatiquement conservées ici.
                      </p>
                    </div>
                  );
                }

                return (
                  <div className="card border shadow-sm bg-white overflow-hidden" style={{ borderRadius: '8px' }}>
                    <div className="list-group list-group-flush">
                      {filteredNotifs.map((n) => {
                        const isTransport = typeof n.type === 'string' && n.type.startsWith('TRANSPORT_');
                        const isCommande = typeof n.type === 'string' && n.type.startsWith('COMMANDE_');
                        const isIncident = n.type === 'COMMANDE_INCIDENT';
                        const isEval = n.type === 'EVALUATION_NEW';
                        const isCoop = typeof n.type === 'string' && n.type.startsWith('COOP_');
                        const isConn = typeof n.type === 'string' && n.type.startsWith('CONNECTION_');
                        const iconClass = isIncident
                          ? 'bi-exclamation-triangle-fill text-danger'
                          : isTransport
                            ? 'bi-truck'
                            : isCommande
                              ? 'bi-box-seam'
                              : isEval
                                ? 'bi-star-fill'
                                : isCoop
                                  ? 'bi-diagram-3'
                                  : isConn
                                    ? 'bi-people-fill'
                                    : 'bi-chat-left-text-fill';
                        const iconColor = isIncident ? '#991B1B' : isEval ? '#A16207' : '#1B4332';
                        const actionLabel = isTransport
                          ? "Voir l'offre"
                          : isCommande || isEval
                            ? 'Voir la commande'
                            : isCoop
                              ? 'Coopérative'
                              : isConn
                                ? 'Réseau'
                                : 'Ouvrir';

                        return (
                          <div
                            key={n.id_notification}
                            className="list-group-item p-3 d-flex flex-wrap justify-content-between align-items-center gap-3"
                            style={{
                              backgroundColor: n.lue ? '#FFFFFF' : '#F5F6F4',
                              borderLeft: n.lue ? '4px solid transparent' : '4px solid #1B4332',
                            }}
                          >
                            <div className="d-flex align-items-start gap-3" style={{ flex: '1 1 320px' }}>
                              <div
                                className="d-flex align-items-center justify-content-center flex-shrink-0"
                                style={{
                                  width: '38px',
                                  height: '38px',
                                  borderRadius: '6px',
                                  backgroundColor: '#F5F6F4',
                                  border: '1px solid #E5E7EB',
                                  color: iconColor,
                                }}
                              >
                                <i className={`bi ${iconClass} fs-5`}></i>
                              </div>
                              <div>
                                <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                                  <span className="fw-bold" style={{ color: '#1F2937' }}>{n.titre}</span>
                                  <span
                                    className={`badge ${n.lue ? 'bg-light text-muted border' : 'text-white'}`}
                                    style={{
                                      borderRadius: '4px',
                                      fontSize: '0.7rem',
                                      ...(n.lue ? {} : { backgroundColor: '#1B4332' }),
                                    }}
                                  >
                                    {n.lue ? 'Lu' : 'Nouveau'}
                                  </span>
                                  <small className="text-muted">
                                    <i className="bi bi-clock me-1"></i>
                                    {new Date(n.date_creation).toLocaleDateString('fr-FR', {
                                      day: '2-digit',
                                      month: 'short',
                                      year: 'numeric',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </small>
                                </div>
                                <div className="small text-muted">{n.message}</div>
                              </div>
                            </div>

                            <div className="d-flex align-items-center gap-2">
                              {!n.lue && (
                                <button
                                  type="button"
                                  className="btn btn-light btn-sm border fw-semibold"
                                  style={{ borderRadius: '5px' }}
                                  onClick={() => markNotifRead(n.id_notification)}
                                >
                                  Marquer lu
                                </button>
                              )}
                              {n.lien_redirection && (
                                <button
                                  type="button"
                                  className="btn btn-sm text-white fw-semibold"
                                  style={{ backgroundColor: isIncident ? '#991B1B' : '#1B4332', borderRadius: '5px' }}
                                  onClick={() => openNotificationTarget(n)}
                                >
                                  {actionLabel} <i className="bi bi-arrow-right ms-1"></i>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

        </div>
      </div>
      {/* Publish Lot Modal */}
      <div className="modal fade" id="publishLotModal" tabIndex={-1} aria-labelledby="publishLotModalLabel" aria-hidden="true">
        <div className="modal-dialog modal-lg modal-dialog-centered">
          <div className="modal-content border-0 shadow">
            <div className="modal-header bg-success text-white border-0">
              <h5 className="modal-title fw-bold" id="publishLotModalLabel">
                <i className="bi bi-basket-fill me-2"></i>
                Publier une nouvelle offre (Lot)
              </h5>
              <button type="button" className="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div className="modal-body p-4">
              <form onSubmit={handleSubmit}>
                <div className="row g-3">
                  <div className="col-md-8">
                    <label className="form-label fw-medium">Nom de la Culture / Variété <span className="text-danger">*</span></label>
                    <input type="text" className="form-control" placeholder="ex: Tomates, Cacao Grade 1..." value={variete} onChange={(e) => setVariete(e.target.value)} required />
                  </div>
                  <div className="col-md-4">
                    <label className="form-label fw-medium">Date de récolte</label>
                    <input type="date" className="form-control" value={dateRecolte} onChange={(e) => setDateRecolte(e.target.value)} />
                  </div>

                  <div className="col-md-4">
                    <label className="form-label fw-medium">Quantité disponible <span className="text-danger">*</span></label>
                    <input type="number" className="form-control" placeholder="0" value={quantite} onChange={(e) => setQuantite(e.target.value)} required />
                  </div>
                  <div className="col-md-4">
                    <label className="form-label fw-medium">Unité de mesure <span className="text-danger">*</span></label>
                    <select className="form-select" value={uniteMesure} onChange={(e) => setUniteMesure(e.target.value)} required>
                      <option value="Kg">Kilogrammes (Kg)</option>
                      <option value="Tonnes">Tonnes (t)</option>
                      <option value="Sacs">Sacs</option>
                      <option value="Cagettes">Cagettes</option>
                    </select>
                  </div>
                  <div className="col-md-4">
                    <label className="form-label fw-medium">Type de lot <span className="text-danger">*</span></label>
                    <select className="form-select" value={typeLot} onChange={(e) => setTypeLot(e.target.value)} required>
                      <option value="Agricole">Agricole (Standard)</option>
                      <option value="Gros">Lot de Gros</option>
                      <option value="Détail">Vente au détail</option>
                    </select>
                  </div>

                  <div className="col-md-6">
                    <label className="form-label fw-medium">Prix unitaire <span className="text-danger">*</span></label>
                    <div className="input-group">
                      <input type="number" className="form-control" placeholder="Prix" value={prixUnitaire} onChange={(e) => setPrixUnitaire(e.target.value)} required />
                      <select className="form-select" style={{maxWidth: '120px'}} value={devise} onChange={(e) => setDevise(e.target.value)} required>
                        <option value="FCFA">FCFA</option>
                        <option value="EUR">EUR</option>
                        <option value="USD">USD</option>
                      </select>
                    </div>
                  </div>
                  <div className="col-md-6">
                    <label className="form-label fw-medium">Photos du produit (optionnel)</label>
                    <input type="file" className="form-control" accept="image/*" multiple onChange={handleFileChange} />
                  </div>

                  <div className="col-12">
                    <label className="form-label fw-medium">Description et spécifications</label>
                    <textarea className="form-control" rows={3} placeholder="Détails sur la qualité, la méthode de culture, etc." value={description} onChange={(e) => setDescription(e.target.value)}></textarea>
                  </div>

                  <div className="col-12 mt-4">
                    <div className="form-check form-switch">
                      <input className="form-check-input" type="checkbox" id="venteDetailCheck" checked={venteAuDetail} onChange={(e) => setVenteAuDetail(e.target.checked)} />
                      <label className="form-check-label fw-medium text-success" htmlFor="venteDetailCheck">
                        Autoriser la vente directe au détail (B2C)
                      </label>
                      <div className="form-text">Si cochée, les consommateurs finaux pourront voir et acheter ce produit (Règle ROG-11).</div>
                    </div>
                  </div>
                </div>
                <div className="modal-footer px-0 pb-0 mt-4 border-0">
                  <button type="button" className="btn btn-light" data-bs-dismiss="modal">Annuler</button>
                  <button type="submit" className="btn btn-success fw-bold px-4 shadow-sm" data-bs-dismiss="modal">
                    <i className="bi bi-send-fill me-2"></i>
                    Diffuser l'offre
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>

      {/* Manage/Edit Lot Modal */}
      <div className="modal fade" id="manageLotModal" tabIndex={-1} aria-labelledby="manageLotModalLabel" aria-hidden="true">
        <div className="modal-dialog modal-lg modal-dialog-centered">
          <div className="modal-content border-0 shadow">
            <div className="modal-header bg-success text-white border-0">
              <h5 className="modal-title fw-bold" id="manageLotModalLabel">
                <i className="bi bi-gear-fill me-2"></i>
                Gérer le lot : {editVariete}
              </h5>
              <button type="button" className="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div className="modal-body p-4">
              <form onSubmit={handleUpdate}>
                <div className="row g-3">
                  <div className="col-md-8">
                    <label className="form-label fw-medium">Nom de la Culture / Variété <span className="text-danger">*</span></label>
                    <input type="text" className="form-control" placeholder="ex: Tomates..." value={editVariete} onChange={(e) => setEditVariete(e.target.value)} required />
                  </div>
                  <div className="col-md-4">
                    <label className="form-label fw-medium">Date de récolte</label>
                    <input type="date" className="form-control" value={editDateRecolte} onChange={(e) => setEditDateRecolte(e.target.value)} />
                  </div>

                  <div className="col-md-4">
                    <label className="form-label fw-medium">Quantité disponible <span className="text-danger">*</span></label>
                    <input type="number" className="form-control" placeholder="0" value={editQuantite} onChange={(e) => setEditQuantite(e.target.value)} required />
                  </div>
                  <div className="col-md-4">
                    <label className="form-label fw-medium">Unité de mesure <span className="text-danger">*</span></label>
                    <select className="form-select" value={editUniteMesure} onChange={(e) => setEditUniteMesure(e.target.value)} required>
                      <option value="Kg">Kilogrammes (Kg)</option>
                      <option value="Tonnes">Tonnes (t)</option>
                      <option value="Sacs">Sacs</option>
                      <option value="Cagettes">Cagettes</option>
                    </select>
                  </div>
                  <div className="col-md-4">
                    <label className="form-label fw-medium">Type de lot <span className="text-danger">*</span></label>
                    <select className="form-select" value={editTypeLot} onChange={(e) => setEditTypeLot(e.target.value)} required>
                      <option value="Agricole">Agricole (Standard)</option>
                      <option value="Gros">Lot de Gros</option>
                      <option value="Détail">Vente au détail</option>
                    </select>
                  </div>

                  <div className="col-md-6">
                    <label className="form-label fw-medium">Prix unitaire <span className="text-danger">*</span></label>
                    <div className="input-group">
                      <input type="number" className="form-control" placeholder="Prix" value={editPrixUnitaire} onChange={(e) => setEditPrixUnitaire(e.target.value)} required />
                      <select className="form-select" style={{maxWidth: '120px'}} value={editDevise} onChange={(e) => setEditDevise(e.target.value)} required>
                        <option value="FCFA">FCFA</option>
                        <option value="EUR">EUR</option>
                        <option value="USD">USD</option>
                      </select>
                    </div>
                  </div>
                  <div className="col-md-6">
                    <label className="form-label fw-medium">Remplacer les photos (optionnel)</label>
                    <input type="file" className="form-control" accept="image/*" multiple onChange={handleEditFileChange} />
                  </div>

                  <div className="col-12">
                    <label className="form-label fw-medium">Description et spécifications</label>
                    <textarea className="form-control" rows={3} placeholder="Détails sur la qualité, la méthode de culture, etc." value={editDescription} onChange={(e) => setEditDescription(e.target.value)}></textarea>
                  </div>

                  <div className="col-12 mt-4">
                    <div className="form-check form-switch">
                      <input className="form-check-input" type="checkbox" id="editVenteDetailCheck" checked={editVenteAuDetail} onChange={(e) => setEditVenteAuDetail(e.target.checked)} />
                      <label className="form-check-label fw-medium text-success" htmlFor="editVenteDetailCheck">
                        Autoriser la vente directe au détail (B2C)
                      </label>
                      <div className="form-text">Si cochée, les consommateurs finaux pourront voir et acheter ce produit (Règle ROG-11).</div>
                    </div>
                  </div>
                </div>
                <div className="modal-footer px-0 pb-0 mt-4 border-0 d-flex justify-content-between">
                  <button type="button" className="btn btn-danger fw-bold" onClick={handleDelete}>
                    <i className="bi bi-trash-fill me-2"></i>
                    Supprimer l'annonce
                  </button>
                  <div>
                    <button type="button" className="btn btn-light me-2" data-bs-dismiss="modal">Annuler</button>
                    <button type="submit" className="btn btn-success fw-bold px-4 shadow-sm">
                      <i className="bi bi-check-circle-fill me-2"></i>
                      Enregistrer les modifications
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>

      {/* Bid Chat Modal */}
      <div className="modal fade" id="bidChatModal" tabIndex={-1} aria-labelledby="bidChatModalLabel" aria-hidden="true">
        <div className="modal-dialog modal-dialog-centered modal-lg">
          <div className="modal-content border-0 shadow" style={{ borderRadius: '8px', overflow: 'hidden' }}>
            <div className="modal-header border-0 text-white" style={{ backgroundColor: '#1B4332' }}>
              <div>
                <h5 className="modal-title fw-bold mb-0" id="bidChatModalLabel">
                  <i className="bi bi-chat-dots-fill me-2"></i>
                  Négociation avec {selectedBid?.acheteur?.prenom} {selectedBid?.acheteur?.nom || ''}
                </h5>
                {selectedBid?.lot?.variete && (
                  <small style={{ opacity: 0.85 }}>Lot : {selectedBid.lot.variete}</small>
                )}
              </div>
              <button type="button" className="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>

            {/* Dedicated Offer Summary & Decision Zone — physically separated at the TOP, far from the message Send button */}
            {selectedBid && (
              <div className="p-3 border-bottom" style={{ backgroundColor: '#F5F6F4' }}>
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
                  <div>
                    <div className="small text-muted text-uppercase fw-semibold" style={{ fontSize: '0.72rem', letterSpacing: '0.04em' }}>
                      Offre en cours
                    </div>
                    <div className="fw-bold" style={{ color: '#1F2937', fontSize: '1.02rem' }}>
                      {Number(selectedBid.prix_unitaire_propose).toLocaleString()} {selectedBid.devise}
                      {selectedBid.quantite_proposee ? (
                        <span className="fw-normal text-muted ms-2" style={{ fontSize: '0.9rem' }}>
                          × {Number(selectedBid.quantite_proposee).toLocaleString()} {selectedBid.lot?.unite_mesure || 'unités'}
                          {' '}(Total : {(Number(selectedBid.prix_unitaire_propose) * Number(selectedBid.quantite_proposee)).toLocaleString()} {selectedBid.devise})
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {selectedBid.statut_bid === 'En attente' && !pendingBidDecision && (
                    <div className="d-flex align-items-center gap-2">
                      <button
                        type="button"
                        className="btn btn-outline-danger btn-sm fw-semibold"
                        style={{ borderRadius: '5px' }}
                        onClick={() => {
                          setPendingBidDecision('Refusé');
                          setAcceptConfirmed(false);
                          setBidActionFeedback(null);
                        }}
                      >
                        <i className="bi bi-x-circle me-1"></i>Refuser l'offre
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm fw-semibold text-white"
                        style={{ backgroundColor: '#1B4332', borderRadius: '5px' }}
                        onClick={() => {
                          setPendingBidDecision('Accepté');
                          setAcceptConfirmed(false);
                          setBidActionFeedback(null);
                        }}
                      >
                        <i className="bi bi-check-circle me-1"></i>Accepter l'offre…
                      </button>
                    </div>
                  )}

                  {selectedBid.statut_bid !== 'En attente' && (
                    <span
                      className="badge px-3 py-2"
                      style={{
                        borderRadius: '5px',
                        backgroundColor: selectedBid.statut_bid === 'Accepté' ? '#1B4332' : '#6B7280'
                      }}
                    >
                      Offre {selectedBid.statut_bid.toLowerCase()}
                    </span>
                  )}
                </div>

                {/* Explicit 2-step confirmation panel to eliminate accidental acceptance/rejection */}
                {selectedBid.statut_bid === 'En attente' && pendingBidDecision && (
                  <div
                    className="mt-3 p-3 bg-white"
                    style={{
                      borderRadius: '6px',
                      border: `1.5px solid ${pendingBidDecision === 'Accepté' ? '#A16207' : '#B91C1C'}`
                    }}
                  >
                    <div className="fw-bold mb-1" style={{ color: pendingBidDecision === 'Accepté' ? '#A16207' : '#B91C1C', fontSize: '0.92rem' }}>
                      <i className={`bi ${pendingBidDecision === 'Accepté' ? 'bi-exclamation-triangle-fill' : 'bi-x-octagon-fill'} me-2`}></i>
                      {pendingBidDecision === 'Accepté'
                        ? "Confirmation requise avant d'accepter l'offre"
                        : "Confirmation requise avant de refuser l'offre"}
                    </div>
                    <p className="small text-muted mb-2">
                      {pendingBidDecision === 'Accepté'
                        ? `Vous êtes sur le point d'accepter l'offre de ${selectedBid.acheteur?.prenom || "l'acheteur"} à ${Number(selectedBid.prix_unitaire_propose).toLocaleString()} ${selectedBid.devise}${selectedBid.quantite_proposee ? ` pour ${Number(selectedBid.quantite_proposee).toLocaleString()} ${selectedBid.lot?.unite_mesure || 'unités'}` : ''}. Cette action est irréversible : la quantité sera déduite du lot et la négociation sera clôturée.`
                        : `Vous êtes sur le point de refuser définitivement cette offre de ${selectedBid.acheteur?.prenom || "l'acheteur"}. Cette action clôturera la négociation.`}
                    </p>

                    {pendingBidDecision === 'Accepté' && (
                      <div className="form-check mb-3">
                        <input
                          className="form-check-input"
                          type="checkbox"
                          id="confirmAcceptBidCheck"
                          checked={acceptConfirmed}
                          onChange={(e) => setAcceptConfirmed(e.target.checked)}
                          disabled={bidActionLoading}
                        />
                        <label className="form-check-label small fw-semibold" htmlFor="confirmAcceptBidCheck" style={{ color: '#1F2937' }}>
                          Je confirme vouloir accepter définitivement cette offre aux conditions indiquées ci-dessus.
                        </label>
                      </div>
                    )}

                    <div className="d-flex justify-content-end gap-2">
                      <button
                        type="button"
                        className="btn btn-light btn-sm border fw-semibold"
                        style={{ borderRadius: '5px' }}
                        disabled={bidActionLoading}
                        onClick={() => {
                          setPendingBidDecision(null);
                          setAcceptConfirmed(false);
                        }}
                      >
                        Annuler
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm fw-semibold ${pendingBidDecision === 'Accepté' ? 'text-white' : 'btn-danger'}`}
                        style={{
                          borderRadius: '5px',
                          ...(pendingBidDecision === 'Accepté' ? { backgroundColor: '#1B4332' } : {})
                        }}
                        disabled={bidActionLoading || (pendingBidDecision === 'Accepté' && !acceptConfirmed)}
                        onClick={() => updateBidStatus(pendingBidDecision)}
                      >
                        {bidActionLoading ? (
                          <>
                            <span className="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true"></span>
                            Traitement…
                          </>
                        ) : pendingBidDecision === 'Accepté' ? (
                          <>
                            <i className="bi bi-check2-circle me-1"></i>Confirmer l'acceptation
                          </>
                        ) : (
                          <>
                            <i className="bi bi-x-circle me-1"></i>Confirmer le refus
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {bidActionFeedback && (
                  <div
                    className={`alert ${bidActionFeedback.type === 'success' ? 'alert-success' : 'alert-danger'} py-2 px-3 mt-2 mb-0 small fw-medium`}
                    style={{ borderRadius: '5px' }}
                  >
                    {bidActionFeedback.message}
                  </div>
                )}
              </div>
            )}

            {/* Chat Messages Body */}
            <div className="modal-body p-3" style={{ height: '320px', overflowY: 'auto', backgroundColor: '#FFFFFF' }}>
              {chatMessages.length === 0 ? (
                <div className="text-center text-muted mt-5">Aucun message pour le moment.</div>
              ) : (
                chatMessages.map((msg: any, idx: number) => {
                  const isMe = msg.id_expediteur === user.id_utilisateur;
                  return (
                    <div key={msg.id_message || idx} className={`mb-3 d-flex ${isMe ? 'justify-content-end' : 'justify-content-start'}`}>
                      <div
                        className="p-2 px-3 shadow-sm"
                        style={{
                          maxWidth: '80%',
                          borderRadius: '8px',
                          backgroundColor: isMe ? '#1B4332' : '#F5F6F4',
                          color: isMe ? '#FFFFFF' : '#1F2937',
                          border: isMe ? 'none' : '1px solid #E5E7EB'
                        }}
                      >
                        <div style={{ fontSize: '0.78rem', opacity: 0.8, marginBottom: '2px' }}>
                          {isMe ? 'Vous' : msg.expediteur?.prenom}
                        </div>
                        <div style={{ whiteSpace: 'pre-wrap' }}>{msg.contenu_texte}</div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Bottom Footer — ONLY the chat message composer (no offer-decision buttons here) */}
            {selectedBid && selectedBid.statut_bid === 'En attente' && (
              <div className="modal-footer p-3 border-top" style={{ backgroundColor: '#F5F6F4' }}>
                <form onSubmit={sendChatMessage} className="d-flex w-100 gap-2">
                  <input
                    type="text"
                    className="form-control"
                    style={{ borderRadius: '5px' }}
                    placeholder="Écrivez un message de négociation…"
                    value={newChatMessage}
                    onChange={(e) => setNewChatMessage(e.target.value)}
                  />
                  <button
                    type="submit"
                    className="btn fw-semibold text-white px-3 d-flex align-items-center gap-1"
                    style={{ backgroundColor: '#1B4332', borderRadius: '5px' }}
                    disabled={!newChatMessage.trim()}
                  >
                    <i className="bi bi-send-fill"></i>
                    <span>Envoyer</span>
                  </button>
                </form>
              </div>
            )}
            {selectedBid && selectedBid.statut_bid !== 'En attente' && (
              <div className="modal-footer justify-content-center border-top" style={{ backgroundColor: '#F5F6F4' }}>
                <div className="text-muted small fw-semibold mb-0">
                  Cette négociation est clôturée (offre {selectedBid.statut_bid.toLowerCase()}).
                </div>
              </div>
            )}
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
                  <i className="bi bi-exclamation-triangle-fill me-2"></i>Signaler un incident sur la commande
                </h5>
                <button type="button" className="btn-close btn-close-white" disabled={incidentSubmitting} onClick={() => setIncidentCmd(null)}></button>
              </div>
              <form onSubmit={submitIncident}>
                <div className="modal-body p-4">
                  <div className="p-2 px-3 mb-3 small" style={{ backgroundColor: '#F5F6F4', borderRadius: '6px' }}>
                    <strong>{incidentCmd.compositions?.[0]?.lot?.variete || 'Commande'}</strong> — {Number(incidentCmd.montant_total).toLocaleString()} {incidentCmd.devise}
                  </div>
                  <label className="form-label fw-semibold small">
                    Décrivez l'incident constaté <span className="text-danger">*</span>
                  </label>
                  <textarea
                    className="form-control"
                    style={{ borderRadius: '5px' }}
                    rows={4}
                    minLength={5}
                    maxLength={1000}
                    required
                    placeholder="Ex : Retard d'enlèvement, problème de conformité lors de la remise…"
                    value={incidentMotif}
                    onChange={(e) => setIncidentMotif(e.target.value)}
                  />
                  <div className="form-text">
                    L'acheteur et le transporteur (le cas échéant) seront immédiatement notifiés.
                  </div>
                </div>
                <div className="modal-footer border-top" style={{ backgroundColor: '#F5F6F4' }}>
                  <button type="button" className="btn btn-light btn-sm border fw-semibold" style={{ borderRadius: '5px' }} disabled={incidentSubmitting} onClick={() => setIncidentCmd(null)}>
                    Annuler
                  </button>
                  <button type="submit" className="btn btn-danger btn-sm fw-semibold" style={{ borderRadius: '5px' }} disabled={incidentSubmitting || incidentMotif.trim().length < 5}>
                    {incidentSubmitting ? 'Envoi…' : 'Envoyer le signalement'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* MODAL NOTATION (OP-17) */}
      <div className="modal fade" id="ratingModal" tabIndex={-1} aria-labelledby="ratingModalLabel" aria-hidden="true">
        <div className="modal-dialog modal-dialog-centered">
          <div className="modal-content border-0 shadow">
            <div className="modal-header bg-warning border-0">
              <h5 className="modal-title fw-bold text-dark" id="ratingModalLabel">
                <i className="bi bi-star-fill me-2"></i>
                Évaluer {ratingTarget?.prenom} {ratingTarget?.nom}
              </h5>
              <button type="button" className="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div className="modal-body p-4 text-center">
              <form onSubmit={submitRating}>
                <p className="text-muted mb-3">Comment évaluez-vous cette transaction ?</p>
                
                {/* Star Rating */}
                <div className="mb-4">
                  {[1, 2, 3, 4, 5].map(star => (
                    <i 
                      key={star}
                      className={`bi ${star <= ratingNote ? 'bi-star-fill text-warning' : 'bi-star text-muted'} mx-1`}
                      style={{ fontSize: '2.5rem', cursor: 'pointer', transition: 'transform 0.15s' }}
                      onClick={() => setRatingNote(star)}
                      onMouseEnter={(e) => (e.currentTarget.style.transform = 'scale(1.2)')}
                      onMouseLeave={(e) => (e.currentTarget.style.transform = 'scale(1)')}
                    ></i>
                  ))}
                  <div className="text-muted small mt-2">{ratingNote} / 5 étoiles</div>
                </div>

                {/* Comment */}
                <div className="mb-3 text-start">
                  <label className="form-label fw-medium">Commentaire (optionnel)</label>
                  <textarea 
                    className="form-control" 
                    rows={3} 
                    placeholder="Partagez votre expérience..." 
                    value={ratingComment} 
                    onChange={(e) => setRatingComment(e.target.value)}
                    maxLength={500}
                  ></textarea>
                </div>

                <div className="d-flex justify-content-end gap-2">
                  <button type="button" className="btn btn-light" data-bs-dismiss="modal">Annuler</button>
                  <button type="submit" className="btn btn-warning fw-bold px-4">
                    <i className="bi bi-send-fill me-2"></i>Envoyer
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProducteurIndex;
