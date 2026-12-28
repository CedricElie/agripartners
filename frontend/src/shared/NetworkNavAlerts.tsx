import React, { useState, useEffect, useCallback, useRef } from 'react';

// ============================================================================
// ACTIONABLE NAVBAR ALERTS — ENVELOPE (DIRECT MESSAGES) & BELL (NETWORK INVITES)
// Reads live state from PostgreSQL (/api/network/connections) + WebSocket (/ws)
// ============================================================================

interface NetworkNavAlertsProps {
  /** Optional extra role-specific notification count (e.g. active transport/stocks) */
  extraAlertsCount?: number;
  /** Optional label for extra role-specific alerts */
  extraAlertsLabel?: string;
}

const NetworkNavAlerts: React.FC<NetworkNavAlertsProps> = ({
  extraAlertsCount = 0,
  extraAlertsLabel,
}) => {
  const [openMenu, setOpenMenu] = useState<'none' | 'messages' | 'notifications'>('none');
  const [incoming, setIncoming] = useState<any[]>([]);
  const [accepted, setAccepted] = useState<any[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // TODO(security): Migrate platform-wide Bearer JWT from localStorage to HttpOnly/Secure/SameSite cookies + CSRF tokens.
  const getAuthHeaders = (): HeadersInit => {
    const token = localStorage.getItem('agp_token');
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const fetchAlerts = useCallback(async () => {
    const token = localStorage.getItem('agp_token');
    if (!token) return;
    try {
      const res = await fetch('/api/network/connections', { headers: getAuthHeaders() });
      if (!res.ok) return;
      const data = await res.json();
      setIncoming(Array.isArray(data.incoming_pending) ? data.incoming_pending : []);
      setAccepted(Array.isArray(data.accepted) ? data.accepted : []);
    } catch {
      // silent background refresh
    }
  }, []);

  useEffect(() => {
    fetchAlerts();
    const interval = setInterval(fetchAlerts, 15000);
    return () => clearInterval(interval);
  }, [fetchAlerts]);

  // Real-time WebSocket updates for new invites & direct messages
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
        if (
          data.type === 'CONNECTION_INVITE' ||
          data.type === 'CONNECTION_UPDATED' ||
          data.type === 'DIRECT_MESSAGE'
        ) {
          fetchAlerts();
        }
      } catch {
        // ignore malformed frames
      }
    };

    return () => ws.close();
  }, [fetchAlerts]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpenMenu('none');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleRespond = async (connId: string, action: 'Accepter' | 'Refuser') => {
    setBusyId(connId);
    setFeedback(null);
    try {
      const res = await fetch(`/api/network/connections/${connId}/respond`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ action }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setFeedback(err.error || 'Action impossible.');
        return;
      }
      setFeedback(action === 'Accepter' ? 'Connexion acceptée !' : 'Invitation refusée.');
      await fetchAlerts();
      setTimeout(() => setFeedback(null), 3500);
    } catch {
      setFeedback('Erreur réseau.');
    } finally {
      setBusyId(null);
    }
  };

  const totalUnreadMessages = accepted.reduce((sum, c) => sum + (c.non_lus || 0), 0);
  const unreadThreads = accepted.filter((c) => (c.non_lus || 0) > 0);
  const totalNotifBadge = incoming.length + (extraAlertsCount > 0 ? extraAlertsCount : 0);

  return (
    <div ref={containerRef} className="d-flex align-items-center position-relative me-3 gap-3">
      {/* ACTIONABLE MESSAGE ICON (DIRECT MESSAGES) */}
      <div className="position-relative">
        <button
          type="button"
          className="btn btn-link text-white p-1 fs-5 position-relative text-decoration-none"
          aria-label="Messages directs"
          title="Messagerie directe partenaires"
          onClick={() => setOpenMenu((m) => (m === 'messages' ? 'none' : 'messages'))}
        >
          <i className="bi bi-envelope-fill"></i>
          {totalUnreadMessages > 0 && (
            <span
              className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger"
              style={{ fontSize: '0.6rem' }}
            >
              {totalUnreadMessages > 99 ? '99+' : totalUnreadMessages}
            </span>
          )}
        </button>

        {openMenu === 'messages' && (
          <div
            className="card shadow-lg border-0 rounded-4 position-absolute end-0 mt-2 text-dark"
            style={{ width: '330px', zIndex: 2000 }}
          >
            <div className="card-header bg-white border-bottom d-flex justify-content-between align-items-center py-2 px-3 rounded-top-4">
              <strong className="small">
                <i className="bi bi-chat-dots-fill text-success me-1"></i>
                Messagerie Directe
              </strong>
              {totalUnreadMessages > 0 && (
                <span className="badge bg-danger rounded-pill">{totalUnreadMessages} non lu(s)</span>
              )}
            </div>

            <div className="list-group list-group-flush" style={{ maxHeight: '300px', overflowY: 'auto' }}>
              {accepted.length === 0 ? (
                <div className="p-3 text-center text-muted small">
                  Aucun partenaire connecté pour le moment.
                </div>
              ) : (
                [...unreadThreads, ...accepted.filter((c) => !(c.non_lus > 0))].slice(0, 6).map((conn) => (
                  <a
                    key={conn.id_connexion}
                    href={`/network?tab=messages&conn=${encodeURIComponent(conn.id_connexion)}`}
                    className="list-group-item list-group-item-action py-2 px-3 d-flex justify-content-between align-items-center"
                  >
                    <div className="overflow-hidden me-2">
                      <div className="fw-semibold small text-truncate">
                        {conn.partenaire?.prenom} {conn.partenaire?.nom}
                      </div>
                      <div className="text-muted" style={{ fontSize: '0.72rem' }}>
                        {conn.partenaire?.type_acteur} • {conn.partenaire?.localite || '—'}
                      </div>
                    </div>
                    {conn.non_lus > 0 ? (
                      <span className="badge bg-danger rounded-pill">{conn.non_lus}</span>
                    ) : (
                      <i className="bi bi-chevron-right text-muted small"></i>
                    )}
                  </a>
                ))
              )}
            </div>

            <div className="card-footer bg-light border-top text-center py-2 rounded-bottom-4">
              <a href="/network?tab=messages" className="small fw-bold text-success text-decoration-none">
                Ouvrir toute la messagerie <i className="bi bi-arrow-right ms-1"></i>
              </a>
            </div>
          </div>
        )}
      </div>

      {/* ACTIONABLE NOTIFICATION BELL (NETWORK REQUESTS + ALERTS) */}
      <div className="position-relative">
        <button
          type="button"
          className="btn btn-link text-white p-1 fs-5 position-relative text-decoration-none"
          aria-label="Notifications réseau"
          title="Notifications et demandes de connexion"
          onClick={() => setOpenMenu((m) => (m === 'notifications' ? 'none' : 'notifications'))}
        >
          <i className="bi bi-bell-fill"></i>
          {totalNotifBadge > 0 && (
            <span
              className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger"
              style={{ fontSize: '0.6rem' }}
            >
              {totalNotifBadge > 99 ? '99+' : totalNotifBadge}
            </span>
          )}
        </button>

        {openMenu === 'notifications' && (
          <div
            className="card shadow-lg border-0 rounded-4 position-absolute end-0 mt-2 text-dark"
            style={{ width: '360px', zIndex: 2000 }}
          >
            <div className="card-header bg-white border-bottom d-flex justify-content-between align-items-center py-2 px-3 rounded-top-4">
              <strong className="small">
                <i className="bi bi-bell-fill text-warning me-1"></i>
                Notifications Réseau
              </strong>
              {incoming.length > 0 && (
                <span className="badge bg-primary rounded-pill">{incoming.length} demande(s)</span>
              )}
            </div>

            <div className="p-2" style={{ maxHeight: '340px', overflowY: 'auto' }}>
              {feedback && (
                <div className="alert alert-success py-1 px-2 small mb-2 rounded-3">{feedback}</div>
              )}

              {incoming.length === 0 && unreadThreads.length === 0 && extraAlertsCount === 0 && (
                <div className="p-3 text-center text-muted small">
                  Aucune nouvelle notification.
                </div>
              )}

              {incoming.map((req) => (
                <div key={req.id_connexion} className="border rounded-3 p-2 mb-2 bg-light">
                  <div className="d-flex justify-content-between align-items-start">
                    <div className="small">
                      <strong>{req.partenaire?.prenom} {req.partenaire?.nom}</strong>
                      <span className="badge bg-secondary ms-1" style={{ fontSize: '0.65rem' }}>
                        {req.partenaire?.type_acteur}
                      </span>
                      <div className="text-muted" style={{ fontSize: '0.72rem' }}>
                        Souhaite rejoindre votre réseau ({req.partenaire?.localite || '—'})
                      </div>
                      {req.message_invitation && (
                        <div className="fst-italic text-secondary mt-1" style={{ fontSize: '0.75rem' }}>
                          « {req.message_invitation} »
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="d-flex gap-2 mt-2">
                    <button
                      type="button"
                      className="btn btn-success btn-sm rounded-pill px-3 py-0"
                      disabled={busyId === req.id_connexion}
                      onClick={() => handleRespond(req.id_connexion, 'Accepter')}
                    >
                      <i className="bi bi-check-lg me-1"></i>Accepter
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline-secondary btn-sm rounded-pill px-3 py-0"
                      disabled={busyId === req.id_connexion}
                      onClick={() => handleRespond(req.id_connexion, 'Refuser')}
                    >
                      Refuser
                    </button>
                    <a
                      href="/network?tab=partners"
                      className="btn btn-link btn-sm text-decoration-none ms-auto py-0 px-1"
                      style={{ fontSize: '0.75rem' }}
                    >
                      Voir
                    </a>
                  </div>
                </div>
              ))}

              {unreadThreads.length > 0 && (
                <a
                  href={`/network?tab=messages&conn=${encodeURIComponent(unreadThreads[0].id_connexion)}`}
                  className="d-flex align-items-center justify-content-between border rounded-3 p-2 mb-2 text-decoration-none text-dark bg-white"
                >
                  <span className="small">
                    <i className="bi bi-envelope-exclamation-fill text-success me-2"></i>
                    <strong>{totalUnreadMessages}</strong> message(s) direct(s) non lu(s)
                  </span>
                  <i className="bi bi-arrow-right text-success small"></i>
                </a>
              )}

              {extraAlertsCount > 0 && extraAlertsLabel && (
                <div className="border rounded-3 p-2 mb-1 bg-white small text-muted">
                  <i className="bi bi-info-circle text-primary me-2"></i>
                  {extraAlertsCount} {extraAlertsLabel}
                </div>
              )}
            </div>

            <div className="card-footer bg-light border-top text-center py-2 rounded-bottom-4">
              <a href="/network?tab=partners" className="small fw-bold text-success text-decoration-none">
                Gérer mes partenaires & invitations <i className="bi bi-arrow-right ms-1"></i>
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default NetworkNavAlerts;
