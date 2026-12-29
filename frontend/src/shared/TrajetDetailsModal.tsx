import React, { useEffect } from 'react';

interface TrajetDetailsModalProps {
  trajet: any | null;
  user: any;
  onClose: () => void;
  onAssignTransporter?: (trajetId: string, vehiculeId: string) => void;
  onOpenCandidature?: (trajet: any) => void;
  onConfirmLivraison?: (trajetId: string) => void;
}

const TrajetDetailsModal: React.FC<TrajetDetailsModalProps> = ({
  trajet,
  user,
  onClose,
  onAssignTransporter,
  onOpenCandidature,
  onConfirmLivraison,
}) => {
  useEffect(() => {
    if (!trajet) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [trajet, onClose]);

  if (!trajet) return null;

  const comp = trajet.commande?.compositions?.[0];
  const lot = comp?.lot;
  const producer = lot?.proprietaire;
  const buyer = trajet.commande?.acheteur;
  const isBuyer = trajet.commande?.id_utilisateur === user?.id_utilisateur;
  const isAssignedTransporter = trajet.vehicule?.id_utilisateur === user?.id_utilisateur;
  const isTransporter = user?.type_acteur === 'Transporteur';

  const statusBg =
    trajet.statut_transport === 'Livré'
      ? '#1B4332'
      : trajet.statut_transport === 'Affecté'
        ? '#1F2937'
        : '#A16207';

  return (
    <div
      className="modal d-block"
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="trajetDetailsModalTitle"
      style={{ backgroundColor: 'rgba(17, 24, 39, 0.55)', zIndex: 2050 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
        <div className="modal-content border-0 shadow-lg" style={{ borderRadius: '8px', overflow: 'hidden' }}>
          <div className="modal-header border-0 text-white" style={{ backgroundColor: '#1B4332' }}>
            <div>
              <h5 className="modal-title fw-bold mb-0" id="trajetDetailsModalTitle">
                <i className="bi bi-truck me-2"></i>
                Offre de Transport — {lot?.variete || 'Commande agricole'}
              </h5>
              <small style={{ opacity: 0.85 }}>
                {trajet.lieu_chargement} → {trajet.lieu_livraison}
              </small>
            </div>
            <button
              type="button"
              className="btn-close btn-close-white"
              aria-label="Fermer"
              onClick={onClose}
            ></button>
          </div>

          <div className="modal-body p-4" style={{ backgroundColor: '#FFFFFF' }}>
            {/* Top summary strip */}
            <div
              className="p-3 mb-4 d-flex flex-wrap justify-content-between align-items-center gap-2"
              style={{ backgroundColor: '#F5F6F4', borderRadius: '8px', border: '1px solid #E5E7EB' }}
            >
              <div>
                <div className="small text-muted text-uppercase fw-semibold" style={{ fontSize: '0.72rem' }}>
                  Itinéraire & Planning
                </div>
                <div className="fw-bold" style={{ color: '#1F2937' }}>
                  <i className="bi bi-geo-alt-fill me-1" style={{ color: '#A16207' }}></i>
                  {trajet.lieu_chargement}
                  <span className="mx-2 text-muted">→</span>
                  <i className="bi bi-geo-alt-fill me-1" style={{ color: '#1B4332' }}></i>
                  {trajet.lieu_livraison}
                </div>
                <div className="small text-muted mt-1">
                  <i className="bi bi-calendar-event me-1"></i>
                  Départ prévu :{' '}
                  <strong>
                    {trajet.date_depart_prevue
                      ? new Date(trajet.date_depart_prevue).toLocaleDateString('fr-FR', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })
                      : '—'}
                  </strong>
                  {trajet.date_livraison_effective && (
                    <span className="ms-3">
                      <i className="bi bi-check-all me-1 text-success"></i>
                      Livré le :{' '}
                      <strong>
                        {new Date(trajet.date_livraison_effective).toLocaleDateString('fr-FR', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </strong>
                    </span>
                  )}
                </div>
              </div>
              <span className="badge px-3 py-2 text-white" style={{ backgroundColor: statusBg, borderRadius: '5px' }}>
                {trajet.statut_transport}
              </span>
            </div>

            {/* Lot + Actors */}
            <div className="row g-3 mb-4">
              <div className="col-md-4">
                <div className="p-3 h-100" style={{ backgroundColor: '#F5F6F4', borderRadius: '8px' }}>
                  <div className="small text-muted fw-semibold mb-1">
                    <i className="bi bi-box-seam me-1"></i>Marchandise
                  </div>
                  <div className="fw-bold" style={{ color: '#1F2937' }}>{lot?.variete || 'Lot agricole'}</div>
                  {comp && (
                    <div className="small text-muted mt-1">
                      Volume : <strong>{Number(comp.quantite_commandee).toLocaleString()} {lot?.unite_mesure || 'unités'}</strong>
                    </div>
                  )}
                  {trajet.commande?.montant_total && (
                    <div className="small text-muted">
                      Commande : <strong>{Number(trajet.commande.montant_total).toLocaleString()} {trajet.commande.devise}</strong>
                    </div>
                  )}
                </div>
              </div>

              <div className="col-md-4">
                <div className="p-3 h-100" style={{ backgroundColor: '#F5F6F4', borderRadius: '8px' }}>
                  <div className="small text-muted fw-semibold mb-1">
                    <i className="bi bi-person-badge me-1"></i>Producteur (Expéditeur)
                  </div>
                  <div className="fw-bold" style={{ color: '#1F2937' }}>
                    {producer ? `${producer.prenom} ${producer.nom}` : '—'}
                  </div>
                  {producer?.localite && <div className="small text-muted">{producer.localite}</div>}
                  {producer?.telephone && (
                    <div className="small text-muted">
                      <i className="bi bi-telephone me-1"></i>{producer.telephone}
                    </div>
                  )}
                </div>
              </div>

              <div className="col-md-4">
                <div className="p-3 h-100" style={{ backgroundColor: '#F5F6F4', borderRadius: '8px' }}>
                  <div className="small text-muted fw-semibold mb-1">
                    <i className="bi bi-bag-check me-1"></i>Acheteur (Destinataire)
                  </div>
                  <div className="fw-bold" style={{ color: '#1F2937' }}>
                    {buyer ? `${buyer.prenom} ${buyer.nom}` : '—'}
                  </div>
                  {buyer?.type_acteur && <div className="small text-muted">{buyer.type_acteur} • {buyer.localite || '—'}</div>}
                  {buyer?.telephone && (
                    <div className="small text-muted">
                      <i className="bi bi-telephone me-1"></i>{buyer.telephone}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Assigned Transporter Info */}
            {trajet.vehicule && (
              <div
                className="p-3 mb-4"
                style={{
                  backgroundColor: '#F5F6F4',
                  borderRadius: '8px',
                  borderLeft: '4px solid #1B4332',
                }}
              >
                <div className="small fw-bold text-uppercase mb-1" style={{ color: '#1B4332', fontSize: '0.75rem' }}>
                  <i className="bi bi-check-circle-fill me-1"></i>Transporteur affecté
                </div>
                <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
                  <div>
                    <div className="fw-bold" style={{ color: '#1F2937' }}>
                      {trajet.vehicule.proprietaire?.prenom} {trajet.vehicule.proprietaire?.nom}
                    </div>
                    <div className="small text-muted">
                      {trajet.vehicule.type_vehicule} ({trajet.vehicule.immatriculation})
                      {trajet.vehicule.proprietaire?.telephone ? ` • ${trajet.vehicule.proprietaire.telephone}` : ''}
                    </div>
                  </div>
                  {trajet.tarif_transport != null && (
                    <div className="fw-bold" style={{ color: '#1B4332', fontSize: '1.05rem' }}>
                      {Number(trajet.tarif_transport).toLocaleString()} {trajet.devise || 'FCFA'}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Candidatures List */}
            <div>
              <h6 className="fw-bold mb-2" style={{ color: '#1F2937' }}>
                <i className="bi bi-list-check me-1"></i>
                Propositions de transport ({trajet.candidatures?.length || 0})
              </h6>
              {!trajet.candidatures || trajet.candidatures.length === 0 ? (
                <div className="text-muted small p-3 text-center" style={{ backgroundColor: '#F5F6F4', borderRadius: '8px' }}>
                  Aucune proposition soumise pour le moment.
                </div>
              ) : (
                <div className="d-flex flex-column gap-2">
                  {trajet.candidatures.map((c: any) => {
                    const cColor =
                      c.statut_candidature === 'Acceptée'
                        ? '#1B4332'
                        : c.statut_candidature === 'Refusée'
                          ? '#6B7280'
                          : '#A16207';
                    return (
                      <div
                        key={c.id_vehicule}
                        className="p-3 border d-flex flex-wrap justify-content-between align-items-center gap-2"
                        style={{ borderRadius: '8px', backgroundColor: '#FFFFFF' }}
                      >
                        <div>
                          <div className="fw-bold small" style={{ color: '#1F2937' }}>
                            {c.vehicule?.proprietaire?.prenom} {c.vehicule?.proprietaire?.nom}
                            <span className="badge text-white ms-2" style={{ backgroundColor: cColor, borderRadius: '4px' }}>
                              {c.statut_candidature}
                            </span>
                          </div>
                          <div className="small text-muted">
                            <i className="bi bi-truck me-1"></i>
                            {c.vehicule?.type_vehicule} — {c.vehicule?.immatriculation}
                            {c.vehicule?.proprietaire?.telephone ? ` • ${c.vehicule.proprietaire.telephone}` : ''}
                          </div>
                        </div>

                        <div className="d-flex align-items-center gap-3">
                          <div className="fw-bold" style={{ color: '#1F2937' }}>
                            {Number(c.tarif_propose).toLocaleString()} {c.devise}
                          </div>
                          {isBuyer &&
                            trajet.statut_transport === "En attente d'offre" &&
                            c.statut_candidature === 'En attente' &&
                            onAssignTransporter && (
                              <button
                                type="button"
                                className="btn btn-sm text-white fw-semibold"
                                style={{ backgroundColor: '#1B4332', borderRadius: '5px' }}
                                onClick={() => {
                                  onAssignTransporter(trajet.id_trajet, c.id_vehicule);
                                  onClose();
                                }}
                              >
                                <i className="bi bi-check-lg me-1"></i>Affecter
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

          <div className="modal-footer border-top d-flex justify-content-between" style={{ backgroundColor: '#F5F6F4' }}>
            <div>
              {isTransporter &&
                trajet.statut_transport === "En attente d'offre" &&
                onOpenCandidature && (
                  <button
                    type="button"
                    className="btn btn-sm text-white fw-semibold"
                    style={{ backgroundColor: '#1B4332', borderRadius: '5px' }}
                    onClick={() => {
                      const current = trajet;
                      onClose();
                      onOpenCandidature(current);
                    }}
                  >
                    <i className="bi bi-send-fill me-1"></i>Soumettre ma candidature
                  </button>
                )}
              {isAssignedTransporter &&
                trajet.statut_transport === 'Affecté' &&
                onConfirmLivraison && (
                  <button
                    type="button"
                    className="btn btn-sm text-white fw-semibold"
                    style={{ backgroundColor: '#1B4332', borderRadius: '5px' }}
                    onClick={() => {
                      const id = trajet.id_trajet;
                      onClose();
                      onConfirmLivraison(id);
                    }}
                  >
                    <i className="bi bi-check-circle-fill me-1"></i>Marquer comme Livré
                  </button>
                )}
            </div>
            <button
              type="button"
              className="btn btn-outline-secondary btn-sm fw-semibold"
              style={{ borderRadius: '5px' }}
              onClick={onClose}
            >
              Fermer
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TrajetDetailsModal;
