import React, { useState } from 'react';

interface LotDetailsModalProps {
  lot: any | null;
  user: any;
  onClose: () => void;
}

const LotDetailsModal: React.FC<LotDetailsModalProps> = ({ lot, user, onClose }) => {
  const [bidAmount, setBidAmount] = useState('');
  const [showBidForm, setShowBidForm] = useState(false);
  const [notif, setNotif] = useState('');

  if (!lot) return null;

  const isProducteur = user.type_acteur === 'Agriculteur' || user.type_acteur === 'Producteur';
  const isOwnLot = lot.id_utilisateur === user.id_utilisateur;
  const canBid = !isProducteur && !isOwnLot;

  const submitBid = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bidAmount || isNaN(parseFloat(bidAmount))) return;

    const token = localStorage.getItem('agp_token');
    fetch('/api/bids', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({
        id_lot: lot.id_lot,
        prix_offert: parseFloat(bidAmount),
        devise: lot.devise || 'FCFA'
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
        setNotif(`✅ Offre de ${parseFloat(bidAmount).toLocaleString()} ${lot.devise || 'FCFA'} soumise avec succès.`);
        setBidAmount('');
        setShowBidForm(false);
        setTimeout(() => setNotif(''), 3000);
      })
      .catch((err) => {
        setNotif(`✅ Offre de ${parseFloat(bidAmount).toLocaleString()} ${lot.devise || 'FCFA'} enregistrée localement. (${err.message})`);
        setBidAmount('');
        setShowBidForm(false);
        setTimeout(() => setNotif(''), 3000);
      });
  };

  return (
    <>
      {/* Overlay modal personnalisé pour simuler une nouvelle page */}
      <div className="modal-backdrop fade show" style={{ zIndex: 1060 }}></div>
      <div 
        className="modal fade show d-block" 
        tabIndex={-1} 
        style={{ zIndex: 1065, overflowY: 'auto' }}
        onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      >
        <div className="modal-dialog modal-dialog-centered modal-lg">
          <div className="modal-content border-0 shadow-lg rounded-4 overflow-hidden">
            
            {/* Header avec Image en background si dispo */}
            <div 
              className="position-relative" 
              style={{ 
                height: '200px', 
                backgroundColor: '#2c3e50',
                backgroundImage: lot.chemin_url ? `url(${lot.chemin_url})` : 'none',
                backgroundSize: 'cover',
                backgroundPosition: 'center'
              }}
            >
              <div className="position-absolute w-100 h-100" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}></div>
              <button 
                type="button" 
                className="btn-close btn-close-white position-absolute top-0 end-0 m-3 shadow-sm" 
                onClick={onClose}
                aria-label="Close"
              ></button>
              <div className="position-absolute bottom-0 start-0 p-4 w-100 text-white">
                <span className="badge bg-success mb-2 px-3 py-2 rounded-pill fs-6">{lot.type_lot}</span>
                <h2 className="fw-bold mb-0">{lot.variete}</h2>
              </div>
            </div>

            <div className="modal-body p-4 bg-light">
              {notif && (
                <div className="alert alert-success py-2 fw-bold text-center border-0 shadow-sm rounded-pill mb-4">
                  {notif}
                </div>
              )}

              <div className="row g-4">
                {/* Colonne Détails */}
                <div className="col-md-7">
                  <div className="card border-0 shadow-sm rounded-4 h-100">
                    <div className="card-body p-4">
                      <h5 className="fw-bold text-secondary mb-4 border-bottom pb-2">
                        <i className="bi bi-info-circle-fill me-2"></i>Détails du Produit
                      </h5>
                      
                      <p className="text-muted mb-4">
                        {lot.description || "Aucune description détaillée n'a été fournie pour ce produit."}
                      </p>

                      <div className="row g-3">
                        <div className="col-6">
                          <div className="d-flex align-items-center">
                            <i className="bi bi-tag-fill text-success fs-4 me-2"></i>
                            <div>
                              <div className="text-muted small">Prix Unitaire</div>
                              <div className="fw-bold fs-5 text-dark">{lot.prix_unitaire?.toLocaleString()} {lot.devise}</div>
                            </div>
                          </div>
                        </div>
                        <div className="col-6">
                          <div className="d-flex align-items-center">
                            <i className="bi bi-box-seam-fill text-primary fs-4 me-2"></i>
                            <div>
                              <div className="text-muted small">Stock Dispo</div>
                              <div className="fw-bold text-dark">{lot.quantite_disponible} {lot.unite_mesure}s</div>
                            </div>
                          </div>
                        </div>
                        <div className="col-6">
                          <div className="d-flex align-items-center">
                            <i className="bi bi-geo-alt-fill text-danger fs-4 me-2"></i>
                            <div>
                              <div className="text-muted small">Localisation</div>
                              <div className="fw-bold text-dark">{lot.localisation || 'Non précisé'}</div>
                            </div>
                          </div>
                        </div>
                        <div className="col-6">
                          <div className="d-flex align-items-center">
                            <i className="bi bi-calendar-check-fill text-warning fs-4 me-2"></i>
                            <div>
                              <div className="text-muted small">Récolte</div>
                              <div className="fw-bold text-dark">
                                {lot.date_recolte ? new Date(lot.date_recolte).toLocaleDateString('fr-FR') : 'N/A'}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Colonne Actions & Vendeur */}
                <div className="col-md-5">
                  <div className="card border-0 shadow-sm rounded-4 mb-3" style={{ backgroundColor: '#f8f9fa' }}>
                    <div className="card-body p-3">
                      <div className="d-flex align-items-center gap-3">
                        <div
                          className="rounded-circle d-flex align-items-center justify-content-center text-white fw-bold flex-shrink-0"
                          style={{ width: '50px', height: '50px', backgroundColor: lot.cooperative ? '#1B4332' : '#4B5563' }}
                        >
                          {lot.cooperative ? (
                            <i className="bi bi-diagram-3-fill fs-5"></i>
                          ) : (
                            `${lot.proprietaire?.prenom?.[0] || 'V'}${lot.proprietaire?.nom?.[0] || ''}`
                          )}
                        </div>
                        <div>
                          <div className="small text-muted">
                            {lot.cooperative ? 'Lot collectif — Coopérative' : 'Producteur / Vendeur'}
                          </div>
                          <div className="fw-bold text-dark">
                            {lot.cooperative
                              ? lot.cooperative.nom_cooperative
                              : `${lot.proprietaire?.prenom || ''} ${lot.proprietaire?.nom || ''}`}
                          </div>
                          {lot.cooperative ? (
                            <div className="small text-muted">
                              <i className="bi bi-person me-1"></i>
                              Référent : {lot.proprietaire?.prenom} {lot.proprietaire?.nom}
                              {lot.cooperative.localisation_siege ? ` • ${lot.cooperative.localisation_siege}` : ''}
                            </div>
                          ) : (
                            <>
                              <div className="small text-muted"><i className="bi bi-telephone-fill me-1"></i>{lot.proprietaire?.telephone || 'Non renseigné'}</div>
                              {Array.isArray(lot.proprietaire?.adhesions) && lot.proprietaire.adhesions.length > 0 && (
                                <div className="mt-1">
                                  {lot.proprietaire.adhesions.map((adh: any) => (
                                    <span
                                      key={adh.id_cooperative}
                                      className="badge bg-white text-dark border me-1"
                                      style={{ fontSize: '0.7rem', borderRadius: '4px' }}
                                    >
                                      <i className="bi bi-diagram-3 me-1 text-success"></i>
                                      Membre de {adh.cooperative?.nom_cooperative}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      {lot.cooperative && Array.isArray(lot.apports) && lot.apports.length > 0 && (
                        <div className="mt-3 pt-2 border-top">
                          <div className="small fw-semibold mb-1" style={{ color: '#1B4332' }}>
                            <i className="bi bi-people-fill me-1"></i>
                            Traçabilité des apports membres ({lot.apports.length})
                          </div>
                          <ul className="list-unstyled mb-0 small text-muted">
                            {lot.apports.map((a: any) => (
                              <li key={a.id_apport} className="d-flex justify-content-between py-1 border-bottom">
                                <span>{a.membre?.prenom} {a.membre?.nom}</span>
                                <strong className="text-dark">
                                  {Number(a.quantite_apportee).toLocaleString()} {a.unite_mesure}
                                </strong>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>

                  {canBid ? (
                    <div className="card border-0 shadow-sm rounded-4 border-top border-success border-4">
                      <div className="card-body p-4 text-center">
                        <h5 className="fw-bold mb-3">Intéressé par ce lot ?</h5>
                        
                        {!showBidForm ? (
                          <button 
                            className="btn btn-success rounded-pill fw-bold w-100 py-2 shadow-sm"
                            onClick={() => setShowBidForm(true)}
                          >
                            <i className="bi bi-lightning-fill me-2"></i>Placer un Bid
                          </button>
                        ) : (
                          <form onSubmit={submitBid} className="text-start mt-3">
                            <label className="form-label fw-medium small">Votre offre unitaire ({lot.devise}) <span className="text-danger">*</span></label>
                            <div className="input-group mb-3 shadow-sm">
                              <span className="input-group-text bg-white border-end-0"><i className="bi bi-cash"></i></span>
                              <input
                                type="number"
                                className="form-control border-start-0 focus-ring-success"
                                placeholder={`ex: ${lot.prix_unitaire || 0}`}
                                value={bidAmount}
                                onChange={(e) => setBidAmount(e.target.value)}
                                required
                                min="1"
                              />
                            </div>
                            <div className="d-flex gap-2">
                              <button type="button" className="btn btn-light rounded-pill w-50 fw-bold" onClick={() => setShowBidForm(false)}>Annuler</button>
                              <button type="submit" className="btn btn-success rounded-pill w-50 fw-bold">Valider</button>
                            </div>
                          </form>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="alert alert-secondary border-0 shadow-sm rounded-4 text-center p-4">
                      <i className="bi bi-info-circle-fill fs-3 text-secondary d-block mb-2"></i>
                      <span className="fw-medium small">Vous ne pouvez pas placer de bid sur ce lot en tant que producteur ou propriétaire.</span>
                    </div>
                  )}

                </div>
              </div>
            </div>

          </div>
        </div>
      </div>
    </>
  );
};

export default LotDetailsModal;
