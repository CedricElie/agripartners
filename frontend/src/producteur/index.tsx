import React, { useState, useEffect } from 'react';
import UserProfileModal from '../shared/UserProfileModal';
import GlobalSearchBar from '../shared/GlobalSearchBar';
import LotDetailsModal from '../shared/LotDetailsModal';

interface ProducteurIndexProps {
  user: any;
  onLogout: () => void;
  lots: any[];
  onLotPublished: () => void;
  onAdmin?: () => void;
}

const ProducteurIndex: React.FC<ProducteurIndexProps> = ({ user, onLogout, lots, onLotPublished, onAdmin }) => {
  // Active tab
  const [activeTab, setActiveTab] = useState<'lots' | 'commandes'>('lots');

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
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [newChatMessage, setNewChatMessage] = useState('');

  // Commandes states
  const [commandesVendeur, setCommandesVendeur] = useState<any[]>([]);
  const [commandesAcheteur, setCommandesAcheteur] = useState<any[]>([]);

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

  useEffect(() => {
    fetchCommandes();
  }, []);

  // Confirm vendeur (paiement reçu)
  const confirmVendeur = (commandeId: string) => {
    if (!confirm('Confirmez-vous avoir reçu le paiement et livré les produits ?')) return;
    fetch(`/api/commandes/${commandeId}/confirm-vendeur`, {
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
        alert(`✅ ${data.message || 'Confirmation enregistrée.'}`);
        fetchCommandes();
        onLotPublished();
      })
      .catch((err) => {
        alert('❌ Erreur : ' + err.message);
      });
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
      new bs.Modal(el).show();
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
      .then(res => {
        if (!res.ok) throw new Error('Erreur');
        return res.json();
      })
      .then(() => {
        const el = document.getElementById('ratingModal');
        if (el) {
          const bs = (window as any).bootstrap;
          const inst = bs.Modal.getInstance(el);
          if (inst) inst.hide();
        }
        setRatingTarget(null);
      })
      .catch(() => {/* silent */});
  };

  const openBidChat = (bid: any) => {
    setSelectedBid(bid);
    setChatMessages([]);
    setNewChatMessage('');
    fetch(`/api/bids/${bid.id_bid}/messages`, {
      headers: { Authorization: `Bearer ${localStorage.getItem('agp_token')}` }
    })
      .then(res => res.json())
      .then(data => setChatMessages(data))
      .catch(console.error);
    const modalEl = document.getElementById('bidChatModal');
    if (modalEl) {
      const bs = (window as any).bootstrap;
      const modal = new bs.Modal(modalEl);
      modal.show();
    }
  };

  const sendChatMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChatMessage.trim() || !selectedBid) return;
    fetch(`/api/bids/${selectedBid.id_bid}/messages`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        Authorization: `Bearer ${localStorage.getItem('agp_token')}`
      },
      body: JSON.stringify({ contenu_texte: newChatMessage })
    })
      .then(res => res.json())
      .then(data => {
        setChatMessages([...chatMessages, data]);
        setNewChatMessage('');
      })
      .catch(console.error);
  };

  const updateBidStatus = (status: string) => {
    if (!selectedBid) return;
    if (!confirm(`Êtes-vous sûr de vouloir ${status === 'Accepté' ? 'ACCEPTER' : 'REFUSER'} cette offre ?`)) return;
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
        alert(`✅ ${data.message || 'Offre ' + status.toLowerCase() + ' avec succès !'}`);
        onLotPublished();
        const bs = (window as any).bootstrap;
        const modalEl = document.getElementById('bidChatModal');
        if (modalEl) {
          const inst = bs.Modal.getInstance(modalEl);
          if (inst) inst.hide();
        }
      })
      .catch((err) => {
        console.error('Bid status update error:', err);
        alert('❌ Erreur : ' + err.message);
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
      <nav className="navbar navbar-expand-lg navbar-dark fixed-top shadow-sm" style={{ backgroundColor: '#10b981' }}>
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
            {/* Messages & Notifications */}
            <div className="text-white me-4 fs-5" style={{ cursor: 'pointer' }}>
              <i className="bi bi-envelope-fill me-3 position-relative">
                <span className="position-absolute top-0 start-100 translate-middle p-1 bg-danger border border-light rounded-circle">
                  <span className="visually-hidden">New alerts</span>
                </span>
              </i>
              <i className="bi bi-bell-fill position-relative">
                <span className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger" style={{ fontSize: '0.6rem' }}>
                  3
                  <span className="visually-hidden">unread messages</span>
                </span>
              </i>
            </div>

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
                          <h5 className="card-title fw-bold mb-0">{lot.variete}</h5>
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
                                    <button className="btn btn-sm btn-outline-warning rounded-pill py-0" onClick={() => openBidChat(bid)}>Négocier</button>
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
            <h4 className="fw-bold mb-4 text-dark"><i className="bi bi-receipt text-success me-2"></i>Commandes sur mes lots (Vendeur)</h4>
            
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
                  const statusColor = cmd.statut_commande === 'Livrée & Payée' ? 'bg-success' 
                    : cmd.statut_commande === 'Initiée' ? 'bg-warning text-dark' 
                    : 'bg-secondary';
                  return (
                    <div className="col-md-6 col-lg-4 mb-4" key={`cv-${idx}`}>
                      <div className="card border-0 shadow-sm rounded-4 h-100 overflow-hidden">
                        {photo && <img src={photo} className="card-img-top" alt="" style={{ height: '140px', objectFit: 'cover' }} />}
                        <div className="card-body">
                          <div className="d-flex justify-content-between align-items-start mb-2">
                            <h6 className="fw-bold mb-0">{lot?.variete || 'Lot'}</h6>
                            <span className={`badge ${statusColor} rounded-pill`}>{cmd.statut_commande}</span>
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
                        </div>
                        <div className="card-footer bg-white border-0 p-3 pt-0">
                          {cmd.statut_commande === 'Initiée' && (
                            <button className="btn btn-success btn-sm w-100 rounded-pill fw-bold" onClick={() => confirmVendeur(cmd.id_commande)}>
                              <i className="bi bi-check-circle me-1"></i> Confirmer paiement reçu
                            </button>
                          )}
                          {cmd.statut_commande === 'Livrée & Payée' && (
                            <button className="btn btn-outline-warning btn-sm w-100 rounded-pill fw-bold" onClick={() => openRatingModal(cmd.acheteur, cmd.id_commande)}>
                              <i className="bi bi-star-fill me-1"></i> Noter l'acheteur
                            </button>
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
        <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable">
          <div className="modal-content border-0 shadow">
            <div className="modal-header bg-warning border-0">
              <h5 className="modal-title fw-bold text-dark" id="bidChatModalLabel">
                <i className="bi bi-chat-dots-fill me-2"></i>
                Négociation avec {selectedBid?.acheteur?.prenom}
              </h5>
              <button type="button" className="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div className="modal-body p-3" style={{ height: '350px', backgroundColor: '#f8f9fa' }}>
              <div className="text-center mb-3">
                <span className="badge bg-success fs-6">Offre proposée : {selectedBid ? Number(selectedBid.prix_unitaire_propose).toLocaleString() : ''} {selectedBid?.devise}</span>
              </div>
              {chatMessages.length === 0 ? (
                <div className="text-center text-muted mt-5">Aucun message pour le moment.</div>
              ) : (
                chatMessages.map((msg: any, idx: number) => {
                  const isMe = msg.id_expediteur === user.id_utilisateur;
                  return (
                    <div key={idx} className={`mb-3 d-flex ${isMe ? 'justify-content-end' : 'justify-content-start'}`}>
                      <div className={`p-2 rounded-3 shadow-sm ${isMe ? 'bg-success text-white' : 'bg-white border'}`} style={{ maxWidth: '80%' }}>
                        <div style={{ fontSize: '0.85em', opacity: 0.8, marginBottom: '2px' }}>{isMe ? 'Vous' : msg.expediteur?.prenom}</div>
                        <div>{msg.contenu_texte}</div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
            {selectedBid && selectedBid.statut_bid === 'En attente' && (
              <div className="modal-footer d-flex flex-column p-0 border-0">
                <div className="w-100 p-2 border-top bg-white">
                  <form onSubmit={sendChatMessage} className="d-flex">
                    <input type="text" className="form-control me-2 rounded-pill" placeholder="Écrivez un message..." value={newChatMessage} onChange={(e) => setNewChatMessage(e.target.value)} />
                    <button type="submit" className="btn btn-warning rounded-circle"><i className="bi bi-send-fill text-dark"></i></button>
                  </form>
                </div>
                <div className="w-100 p-2 bg-light d-flex justify-content-between align-items-center">
                  <button className="btn btn-danger btn-sm rounded-pill fw-bold" onClick={() => updateBidStatus('Refusé')}><i className="bi bi-x-circle me-1"></i> Refuser l'offre</button>
                  <button className="btn btn-success btn-sm rounded-pill fw-bold" onClick={() => updateBidStatus('Accepté')}><i className="bi bi-check-circle me-1"></i> Accepter l'offre</button>
                </div>
              </div>
            )}
            {selectedBid && selectedBid.statut_bid !== 'En attente' && (
              <div className="modal-footer justify-content-center border-top">
                <div className="alert alert-secondary w-100 text-center mb-0 p-2 fw-bold">
                  Cette offre a été {selectedBid.statut_bid.toLowerCase()}.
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
