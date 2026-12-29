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
  /** Optional callback to open a full-page/tab notification history view */
  onViewHistory?: () => void;
}

const NetworkNavAlerts: React.FC<NetworkNavAlertsProps> = ({
  extraAlertsCount = 0,
  extraAlertsLabel,
  onViewHistory,
}) => {
  const [openMenu, setOpenMenu] = useState<'none' | 'messages' | 'notifications'>('none');
  const [notifFilter, setNotifFilter] = useState<'unread' | 'all'>('unread');
  const [incoming, setIncoming] = useState<any[]>([]);
  const [accepted, setAccepted] = useState<any[]>([]);
  const [coopInvites, setCoopInvites] = useState<any[]>([]);
  const [coopPendingAdminCount, setCoopPendingAdminCount] = useState(0);
  const [appNotifs, setAppNotifs] = useState<any[]>([]);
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
      const [connRes, coopRes, notifRes] = await Promise.all([
        fetch('/api/network/connections', { headers: getAuthHeaders() }),
        fetch('/api/cooperatives/me', { headers: getAuthHeaders() }),
        fetch('/api/notifications', { headers: getAuthHeaders() }),
      ]);
      if (connRes.ok) {
        const data = await connRes.json();
        setIncoming(Array.isArray(data.incoming_pending) ? data.incoming_pending : []);
        setAccepted(Array.isArray(data.accepted) ? data.accepted : []);
      }
      if (coopRes.ok) {
        const cData = await coopRes.json();
        setCoopInvites(Array.isArray(cData.invitations) ? cData.invitations : []);
        const pendingTotal = (cData.memberships || []).reduce((acc: number, m: any) => {
          const p = m.pending_admin || {};
          return acc + (p.lots || 0) + (p.apports || 0) + (p.activities || 0) + (p.joinRequests || 0);
        }, 0);
        setCoopPendingAdminCount(pendingTotal);
      }
      if (notifRes.ok) {
        const nData = await notifRes.json();
        setAppNotifs(Array.isArray(nData.notifications) ? nData.notifications : []);
      }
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
          data.type === 'DIRECT_MESSAGE' ||
          data.type === 'COOP_INVITE' ||
          data.type === 'COOP_JOIN_REQUEST' ||
          data.type === 'COOP_PENDING_APPROVAL' ||
          data.type === 'COOP_MEMBER_UPDATED' ||
          data.type === 'COOP_LOT_VALIDATED' ||
          data.type === 'BID_MESSAGE' ||
          data.type === 'BID_NEW' ||
          data.type === 'BID_STATUS' ||
          data.type === 'TRANSPORT_NEW' ||
          data.type === 'TRANSPORT_CANDIDATURE' ||
          data.type === 'TRANSPORT_ASSIGNED' ||
          data.type === 'TRANSPORT_DELIVERED' ||
          data.type === 'COMMANDE_CONFIRM' ||
          data.type === 'COMMANDE_CLOSED' ||
          data.type === 'COMMANDE_INCIDENT' ||
          data.type === 'EVALUATION_NEW'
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

  const handleRespondCoop = async (coopId: string, action: 'Accepter' | 'Refuser') => {
    setBusyId(coopId);
    setFeedback(null);
    try {
      const res = await fetch(`/api/cooperatives/${coopId}/membership/respond`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ action }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setFeedback(err.error || 'Action impossible.');
        return;
      }
      setFeedback(action === 'Accepter' ? 'Coopérative rejointe !' : 'Invitation refusée.');
      await fetchAlerts();
      setTimeout(() => setFeedback(null), 3500);
    } catch {
      setFeedback('Erreur réseau.');
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenNotification = async (notif: any) => {
    setOpenMenu('none');
    if (!notif.lue) {
      fetch(`/api/notifications/${encodeURIComponent(notif.id_notification)}/read`, {
        method: 'PUT',
        headers: getAuthHeaders(),
      })
        .then(() => fetchAlerts())
        .catch(() => {});
    }
    const target = notif.lien_redirection || '/';
    // If linking to a bid conversation and already on '/', open it immediately without reload
    if (target.startsWith('/?bid=')) {
      const bidId = target.slice('/?bid='.length);
      if (window.location.pathname === '/' || window.location.pathname === '') {
        window.dispatchEvent(new CustomEvent('agp:open-bid', { detail: { id_bid: bidId } }));
        return;
      }
    }
    // If linking to a transport offer and already on '/', open it immediately without reload
    if (target.startsWith('/?trajet=')) {
      const trajetId = target.slice('/?trajet='.length);
      if (window.location.pathname === '/' || window.location.pathname === '') {
        window.dispatchEvent(new CustomEvent('agp:open-trajet', { detail: { id_trajet: trajetId } }));
        return;
      }
    }
    // If linking to an order and already on '/', open it immediately without reload
    if (target.startsWith('/?commande=')) {
      const commandeId = target.slice('/?commande='.length);
      if (window.location.pathname === '/' || window.location.pathname === '') {
        window.dispatchEvent(new CustomEvent('agp:open-commande', { detail: { id_commande: commandeId } }));
        return;
      }
    }
    window.location.href = target;
  };

  const handleMarkAllRead = async () => {
    try {
      const res = await fetch('/api/notifications/read-all', {
        method: 'PUT',
        headers: getAuthHeaders(),
      });
      if (res.ok) {
        await fetchAlerts();
      }
    } catch {
      // silent
    }
  };

  const unreadAppNotifs = appNotifs.filter((n) => !n.lue);
  const displayedAppNotifs = notifFilter === 'all' ? appNotifs.slice(0, 25) : unreadAppNotifs.slice(0, 12);
  const unreadBidMsgNotifs = unreadAppNotifs.filter((n) => n.type === 'BID_MESSAGE');

  const totalUnreadMessages = accepted.reduce((sum, c) => sum + (c.non_lus || 0), 0) + unreadBidMsgNotifs.length;
  const unreadThreads = accepted.filter((c) => (c.non_lus || 0) > 0);
  const totalNotifBadge =
    incoming.length +
    coopInvites.length +
    coopPendingAdminCount +
    unreadAppNotifs.length +
    (extraAlertsCount > 0 ? extraAlertsCount : 0);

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
              {unreadBidMsgNotifs.length > 0 && (
                <>
                  <div className="px-3 py-1 bg-light text-muted fw-bold" style={{ fontSize: '0.7rem', textTransform: 'uppercase' }}>
                    Négociations (Bids)
                  </div>
                  {unreadBidMsgNotifs.slice(0, 5).map((n) => (
                    <button
                      type="button"
                      key={n.id_notification}
                      className="list-group-item list-group-item-action py-2 px-3 d-flex justify-content-between align-items-center text-start"
                      onClick={() => handleOpenNotification(n)}
                    >
                      <div className="overflow-hidden me-2">
                        <div className="fw-semibold small text-truncate">{n.titre}</div>
                        <div className="text-muted text-truncate" style={{ fontSize: '0.72rem' }}>{n.message}</div>
                      </div>
                      <span className="badge bg-success text-white">Ouvrir</span>
                    </button>
                  ))}
                </>
              )}

              {accepted.length === 0 && unreadBidMsgNotifs.length === 0 ? (
                <div className="p-3 text-center text-muted small">
                  Aucun message ou négociation en attente.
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
            <div className="card-header bg-white border-bottom py-2 px-3 rounded-top-4">
              <div className="d-flex justify-content-between align-items-center mb-2">
                <strong className="small">
                  <i className="bi bi-bell-fill text-warning me-1"></i>
                  Notifications
                </strong>
                {unreadAppNotifs.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-link btn-sm p-0 text-success text-decoration-none fw-semibold"
                    style={{ fontSize: '0.72rem' }}
                    onClick={handleMarkAllRead}
                  >
                    Tout marquer lu
                  </button>
                )}
              </div>
              <div className="d-flex gap-1">
                <button
                  type="button"
                  className={`btn btn-sm flex-fill py-0 fw-semibold ${notifFilter === 'unread' ? 'text-white' : 'btn-light border text-dark'}`}
                  style={{ fontSize: '0.73rem', borderRadius: '5px', ...(notifFilter === 'unread' ? { backgroundColor: '#1B4332' } : {}) }}
                  onClick={() => setNotifFilter('unread')}
                >
                  Non lues ({unreadAppNotifs.length})
                </button>
                <button
                  type="button"
                  className={`btn btn-sm flex-fill py-0 fw-semibold ${notifFilter === 'all' ? 'text-white' : 'btn-light border text-dark'}`}
                  style={{ fontSize: '0.73rem', borderRadius: '5px', ...(notifFilter === 'all' ? { backgroundColor: '#1B4332' } : {}) }}
                  onClick={() => setNotifFilter('all')}
                >
                  Historique ({appNotifs.length})
                </button>
              </div>
            </div>

            <div className="p-2" style={{ maxHeight: '340px', overflowY: 'auto' }}>
              {feedback && (
                <div className="alert alert-success py-1 px-2 small mb-2 rounded-3">{feedback}</div>
              )}

              {incoming.length === 0 && coopInvites.length === 0 && coopPendingAdminCount === 0 && displayedAppNotifs.length === 0 && unreadThreads.length === 0 && extraAlertsCount === 0 && (
                <div className="p-3 text-center text-muted small">
                  {notifFilter === 'unread' ? 'Aucune notification non lue.' : 'Aucun historique de notification.'}
                  {notifFilter === 'unread' && appNotifs.length > 0 && (
                    <div className="mt-2">
                      <button
                        type="button"
                        className="btn btn-outline-secondary btn-sm py-0 px-2"
                        style={{ borderRadius: '5px', fontSize: '0.74rem' }}
                        onClick={() => setNotifFilter('all')}
                      >
                        Voir l'historique ({appNotifs.length})
                      </button>
                    </div>
                  )}
                </div>
              )}

              {displayedAppNotifs.map((n) => {
                const isTransport = typeof n.type === 'string' && n.type.startsWith('TRANSPORT_');
                const isCommande = typeof n.type === 'string' && n.type.startsWith('COMMANDE_');
                const isIncident = n.type === 'COMMANDE_INCIDENT';
                const isEval = n.type === 'EVALUATION_NEW';
                const isCoop = typeof n.type === 'string' && n.type.startsWith('COOP_');
                const isConn = typeof n.type === 'string' && n.type.startsWith('CONNECTION_');
                const iconClass = isIncident
                  ? 'bi-exclamation-triangle-fill text-danger'
                  : isTransport
                    ? 'bi-truck text-success'
                    : isCommande
                      ? 'bi-box-seam text-success'
                      : isEval
                        ? 'bi-star-fill text-warning'
                        : isCoop
                          ? 'bi-diagram-3 text-success'
                          : isConn
                            ? 'bi-people-fill text-success'
                            : 'bi-chat-left-text-fill text-success';
                const ctaLabel = isTransport
                  ? "Voir l'offre de transport"
                  : isCommande || isEval
                    ? 'Voir la commande'
                    : isCoop
                      ? 'Voir la coopérative'
                      : isConn
                        ? 'Voir le réseau'
                        : 'Ouvrir la conversation';
                return (
                  <button
                    type="button"
                    key={n.id_notification}
                    className="w-100 text-start border rounded p-2 mb-2 d-flex justify-content-between align-items-start gap-2"
                    style={{
                      cursor: 'pointer',
                      backgroundColor: n.lue ? '#F5F6F4' : '#FFFFFF',
                      borderLeft: n.lue ? undefined : '3px solid #1B4332',
                      opacity: n.lue ? 0.85 : 1,
                    }}
                    onClick={() => handleOpenNotification(n)}
                  >
                    <div className="small overflow-hidden w-100">
                      <div className="d-flex justify-content-between align-items-center gap-1">
                        <div className="fw-semibold text-dark text-truncate">
                          <i className={`bi ${iconClass} me-1`}></i>
                          {n.titre}
                        </div>
                        <span
                          className={`badge ${n.lue ? 'bg-light text-muted border' : 'text-white'}`}
                          style={{
                            fontSize: '0.62rem',
                            borderRadius: '4px',
                            ...(n.lue ? {} : { backgroundColor: '#1B4332' }),
                          }}
                        >
                          {n.lue ? 'Lu' : 'Nouveau'}
                        </span>
                      </div>
                      <div className="text-muted" style={{ fontSize: '0.75rem' }}>{n.message}</div>
                      <div className="d-flex justify-content-between align-items-center mt-1">
                        <span className={`fw-medium ${isIncident ? 'text-danger' : 'text-success'}`} style={{ fontSize: '0.72rem' }}>
                          {ctaLabel} <i className="bi bi-arrow-right"></i>
                        </span>
                        {n.date_creation && (
                          <span className="text-muted" style={{ fontSize: '0.68rem' }}>
                            {new Date(n.date_creation).toLocaleDateString('fr-FR', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}

              {coopInvites.map((inv) => (
                <div key={inv.id_cooperative} className="border rounded p-2 mb-2 bg-light">
                  <div className="small">
                    <strong>{inv.nom_cooperative}</strong>
                    <span className="badge bg-dark text-white ms-1" style={{ fontSize: '0.65rem' }}>Coopérative</span>
                    <div className="text-muted" style={{ fontSize: '0.72rem' }}>
                      Invitation à rejoindre en tant que {inv.role_coop} ({inv.localisation_siege})
                    </div>
                  </div>
                  <div className="d-flex gap-2 mt-2">
                    <button
                      type="button"
                      className="btn btn-success btn-sm py-0 px-2"
                      disabled={busyId === inv.id_cooperative}
                      onClick={() => handleRespondCoop(inv.id_cooperative, 'Accepter')}
                    >
                      Accepter
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline-secondary btn-sm py-0 px-2"
                      disabled={busyId === inv.id_cooperative}
                      onClick={() => handleRespondCoop(inv.id_cooperative, 'Refuser')}
                    >
                      Refuser
                    </button>
                    <a href="/cooperatives" className="btn btn-link btn-sm text-decoration-none ms-auto py-0 px-1" style={{ fontSize: '0.75rem' }}>
                      Voir
                    </a>
                  </div>
                </div>
              ))}

              {coopPendingAdminCount > 0 && (
                <a
                  href="/cooperatives"
                  className="d-flex align-items-center justify-content-between border rounded p-2 mb-2 text-decoration-none text-dark bg-white"
                >
                  <span className="small">
                    <i className="bi bi-diagram-3 text-success me-2"></i>
                    <strong>{coopPendingAdminCount}</strong> validation(s) coopérative(s) en attente
                  </span>
                  <i className="bi bi-arrow-right text-success small"></i>
                </a>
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

            <div className="card-footer bg-light border-top text-center py-2 rounded-bottom-4 d-flex flex-column gap-1">
              {onViewHistory && (
                <button
                  type="button"
                  className="btn btn-link btn-sm p-0 small fw-bold text-dark text-decoration-none"
                  onClick={() => {
                    setOpenMenu('none');
                    onViewHistory();
                  }}
                >
                  <i className="bi bi-clock-history me-1 text-success"></i>
                  Voir tout l'historique des notifications <i className="bi bi-arrow-right ms-1"></i>
                </button>
              )}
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
