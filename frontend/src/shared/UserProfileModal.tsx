import React from 'react';

interface UserProfileModalProps {
  user: any;
  lots: any[];
}

const UserProfileModal: React.FC<UserProfileModalProps> = ({ user, lots }) => {
  // Calculer les statistiques
  const isProducteur = user.type_acteur === 'Agriculteur' || user.type_acteur === 'Producteur';
  
  // Stats
  const annoncesPubliees = lots.filter((l: any) => l.id_utilisateur === user.id_utilisateur).length;
  
  const totalBidsSoumis = lots.reduce((acc: number, lot: any) => {
    if (!lot.bids) return acc;
    return acc + lot.bids.filter((b: any) => b.id_acheteur === user.id_utilisateur).length;
  }, 0);

  const bidsEnAttente = lots.reduce((acc: number, lot: any) => {
    if (!lot.bids) return acc;
    return acc + lot.bids.filter((b: any) => b.id_acheteur === user.id_utilisateur && b.statut_bid === 'En attente').length;
  }, 0);

  const bidsAcceptes = lots.reduce((acc: number, lot: any) => {
    if (!lot.bids) return acc;
    return acc + lot.bids.filter((b: any) => b.id_acheteur === user.id_utilisateur && b.statut_bid === 'Accepté').length;
  }, 0);

  return (
    <div className="modal fade" id="userProfileModal" tabIndex={-1} aria-labelledby="userProfileModalLabel" aria-hidden="true">
      <div className="modal-dialog modal-dialog-centered">
        <div className="modal-content border-0 shadow-lg rounded-4">
          <div className="modal-header text-white" style={{ backgroundColor: '#1b4332' }}>
            <h5 className="modal-title fw-bold" id="userProfileModalLabel">
              <i className="bi bi-person-badge-fill me-2"></i>
              Profil Utilisateur
            </h5>
            <button type="button" className="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="Close"></button>
          </div>
          <div className="modal-body p-4">
            <div className="text-center mb-4">
              <div 
                className="rounded-circle d-inline-flex align-items-center justify-content-center text-white fw-bold shadow-sm" 
                style={{ width: '72px', height: '72px', backgroundColor: '#1f2937', fontSize: '1.75rem' }}
              >
                {user.prenom?.[0]}{user.nom?.[0]}
              </div>
              <h4 className="fw-bold mt-3 mb-1 text-dark">{user.prenom} {user.nom}</h4>
              <span className="badge bg-secondary mb-2 px-3 py-2 rounded-pill">Rôle : {user.type_acteur}</span>
            </div>

            <div className="card border-0 bg-light mb-4 rounded-4 shadow-sm">
              <div className="card-body">
                <h6 className="fw-bold text-secondary mb-3"><i className="bi bi-info-circle-fill me-2"></i>Informations Personnelles</h6>
                <div className="row g-3 small">
                  <div className="col-6">
                    <span className="text-muted d-block"><i className="bi bi-person me-1"></i> Nom d'utilisateur</span>
                    <strong className="text-dark">@{user.nom_utilisateur}</strong>
                  </div>
                  <div className="col-6">
                    <span className="text-muted d-block"><i className="bi bi-geo-alt me-1"></i> Localité</span>
                    <strong className="text-dark">{user.localite || 'Non renseigné'}</strong>
                  </div>
                  <div className="col-6">
                    <span className="text-muted d-block"><i className="bi bi-envelope me-1"></i> Email</span>
                    <strong className="text-dark">{user.email || 'Non renseigné'}</strong>
                  </div>
                  <div className="col-6">
                    <span className="text-muted d-block"><i className="bi bi-telephone me-1"></i> Téléphone</span>
                    <strong className="text-dark">{user.telephone || 'Non renseigné'}</strong>
                  </div>
                </div>
              </div>
            </div>

            <div className="card border-0 bg-light mb-0 rounded-4 shadow-sm">
              <div className="card-body">
                <h6 className="fw-bold text-secondary mb-3"><i className="bi bi-bar-chart-fill me-2"></i>Statistiques & Contributions</h6>
                <div className="row text-center g-2">
                  <div className="col-6">
                    <div className="p-3 bg-white rounded-3 shadow-sm border">
                      <div className="fs-3 fw-bold text-success">{user.solde_portefeuille ? Number(user.solde_portefeuille).toLocaleString() : '0'}</div>
                      <div className="small text-muted text-uppercase fw-bold" style={{ fontSize: '0.65rem' }}>Solde (FCFA)</div>
                    </div>
                  </div>

                  {isProducteur ? (
                    <div className="col-6">
                      <div className="p-3 bg-white rounded-3 shadow-sm border">
                        <div className="fs-3 fw-bold text-primary">{annoncesPubliees}</div>
                        <div className="small text-muted text-uppercase fw-bold" style={{ fontSize: '0.65rem' }}>Annonces Publiées</div>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="col-6">
                        <div className="p-3 bg-white rounded-3 shadow-sm border">
                          <div className="fs-3 fw-bold text-primary">{totalBidsSoumis}</div>
                          <div className="small text-muted text-uppercase fw-bold" style={{ fontSize: '0.65rem' }}>Offres Soumises</div>
                        </div>
                      </div>
                      <div className="col-6 mt-2">
                        <div className="p-3 bg-white rounded-3 shadow-sm border">
                          <div className="fs-3 fw-bold text-warning">{bidsEnAttente}</div>
                          <div className="small text-muted text-uppercase fw-bold" style={{ fontSize: '0.65rem' }}>En attente</div>
                        </div>
                      </div>
                      <div className="col-6 mt-2">
                        <div className="p-3 bg-white rounded-3 shadow-sm border">
                          <div className="fs-3 fw-bold text-success">{bidsAcceptes}</div>
                          <div className="small text-muted text-uppercase fw-bold" style={{ fontSize: '0.65rem' }}>Acceptées</div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>

          </div>
          <div className="modal-footer border-0">
            <button type="button" className="btn btn-secondary rounded-pill fw-bold px-4" data-bs-dismiss="modal">Fermer</button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default UserProfileModal;
