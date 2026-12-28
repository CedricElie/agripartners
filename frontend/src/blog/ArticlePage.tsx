import { useState, useEffect } from 'react';

interface Commentaire {
  id_commentaire: string;
  contenu: string;
  date_commentaire: string;
  auteur: {
    nom: string;
    prenom: string;
    type_acteur: string;
    nom_utilisateur: string;
  };
  id_utilisateur: string;
}

interface LikesData {
  likes: number;
  unlikes: number;
  userVote: number | null;
}

interface BlogUser {
  prenom: string;
  nom: string;
  type_acteur: string;
}

export default function ArticlePage({ user, onLogout }: { user?: BlogUser | null; onLogout?: () => void }) {
  const [article, setArticle] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Likes state
  const [likesData, setLikesData] = useState<LikesData>({ likes: 0, unlikes: 0, userVote: null });
  const [likeLoading, setLikeLoading] = useState(false);

  // Comments state
  const [commentaires, setCommentaires] = useState<Commentaire[]>([]);
  const [newComment, setNewComment] = useState('');
  const [commentLoading, setCommentLoading] = useState(false);
  const [commentError, setCommentError] = useState('');

  const token = localStorage.getItem('agp_token');
  const isLoggedIn = !!token;

  // Decode user ID from token for comment ownership check
  const getCurrentUserId = (): string | null => {
    if (!token) return null;
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      return payload.id_utilisateur || null;
    } catch {
      return null;
    }
  };

  const articleId = (() => {
    const pathParts = window.location.pathname.split('/');
    return pathParts[pathParts.length - 1];
  })();

  // Fetch article
  useEffect(() => {
    if (!articleId || articleId === 'blog') {
      setError('Article introuvable.');
      setLoading(false);
      return;
    }

    fetch(`/api/articles/${articleId}`)
      .then(res => {
        if (!res.ok) throw new Error('Article introuvable ou non public.');
        return res.json();
      })
      .then(data => {
        setArticle(data);
        setLoading(false);
      })
      .catch(err => {
        console.error('Error fetching article:', err);
        setError(err.message);
        setLoading(false);
      });
  }, []);

  // Fetch likes
  const fetchLikes = () => {
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    fetch(`/api/articles/${articleId}/likes`, { headers })
      .then(res => res.json())
      .then(data => setLikesData(data))
      .catch(err => console.error('Error fetching likes:', err));
  };

  // Fetch comments
  const fetchComments = () => {
    if (!token) return;
    fetch(`/api/articles/${articleId}/commentaires`, {
      headers: { 'Authorization': `Bearer ${token}` }
    })
      .then(res => res.json())
      .then(data => setCommentaires(Array.isArray(data) ? data : []))
      .catch(err => console.error('Error fetching comments:', err));
  };

  useEffect(() => {
    if (articleId && articleId !== 'blog') {
      fetchLikes();
      fetchComments();
    }
  }, []);

  // Handle like/unlike
  const handleVote = async (type: 'like' | 'unlike') => {
    if (!isLoggedIn) {
      alert('Veuillez vous connecter pour voter.');
      return;
    }
    setLikeLoading(true);
    try {
      await fetch(`/api/articles/${articleId}/${type}`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      fetchLikes();
    } catch (err) {
      console.error('Error voting:', err);
    } finally {
      setLikeLoading(false);
    }
  };

  // Handle comment submission
  const handleSubmitComment = async () => {
    if (!newComment.trim()) return;
    setCommentLoading(true);
    setCommentError('');
    try {
      const res = await fetch(`/api/articles/${articleId}/commentaires`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ contenu: newComment.trim() })
      });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Erreur lors de la publication.');
      }
      setNewComment('');
      fetchComments();
    } catch (err: any) {
      setCommentError(err.message);
    } finally {
      setCommentLoading(false);
    }
  };

  // Handle comment deletion
  const handleDeleteComment = async (commentId: string) => {
    if (!window.confirm('Supprimer ce commentaire ?')) return;
    try {
      await fetch(`/api/articles/${articleId}/commentaires/${commentId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      fetchComments();
    } catch (err) {
      console.error('Error deleting comment:', err);
    }
  };

  const currentUserId = getCurrentUserId();

  const initials = user ? `${user.prenom?.[0] || ''}${user.nom?.[0] || ''}` : '';

  const handleLogoutClick = () => {
    if (onLogout) {
      onLogout();
      window.location.href = '/';
    }
  };

  return (
    <div className="min-vh-100 bg-light">
      {/* =================== NAVBAR UNIFIÉE =================== */}
      <nav className="navbar navbar-expand-lg navbar-dark fixed-top shadow-sm" style={{ backgroundColor: '#10b981' }}>
        <div className="container-fluid px-4">
          <a className="navbar-brand fw-bold d-flex align-items-center" href="/blog">
            <i className="bi bi-arrow-left me-2"></i>
            Retour au Blog
          </a>

          <span className="navbar-text text-white fw-medium d-none d-md-inline mx-auto" style={{ fontSize: '1.1rem' }}>
            🌾 AgriPartners
          </span>

          {/* Right side: profile + logout OR login link */}
          <div className="d-flex align-items-center ms-auto gap-2">
            {user ? (
              <>
                <div className="text-white d-flex align-items-center me-2" style={{ cursor: 'pointer' }}>
                  <div
                    className="d-flex align-items-center justify-content-center rounded-circle text-success fw-bold me-2"
                    style={{ width: '34px', height: '34px', backgroundColor: 'white', fontSize: '0.85rem' }}
                  >
                    {initials}
                  </div>
                  <span className="fw-medium d-none d-lg-inline">{user.prenom} {user.nom}</span>
                </div>
                <button className="btn btn-outline-light btn-sm d-flex align-items-center" onClick={handleLogoutClick}>
                  <i className="bi bi-box-arrow-right me-1"></i>
                  <span className="d-none d-lg-inline">Déconnexion</span>
                </button>
              </>
            ) : (
              <a href="/" className="btn btn-outline-light btn-sm d-flex align-items-center">
                <i className="bi bi-box-arrow-in-right me-1"></i>
                Se Connecter
              </a>
            )}
          </div>
        </div>
      </nav>

      <div className="container" style={{ marginTop: '100px', paddingBottom: '80px', maxWidth: '800px' }}>
        {loading ? (
          <div className="text-center my-5">
            <div className="spinner-border text-success" role="status">
              <span className="visually-hidden">Chargement...</span>
            </div>
          </div>
        ) : error || !article ? (
          <div className="text-center my-5 py-5 bg-white rounded-4 shadow-sm">
            <i className="bi bi-exclamation-triangle text-danger" style={{ fontSize: '4rem' }}></i>
            <h4 className="mt-3 text-dark">{error || 'Article introuvable'}</h4>
            <a href="/blog" className="btn btn-outline-success mt-3 rounded-pill px-4">Retour au Blog</a>
          </div>
        ) : (
          <>
            <div className="card border-0 shadow-sm rounded-4 overflow-hidden bg-white">
              {/* Header Image */}
              <div 
                style={{
                  height: '350px',
                  backgroundImage: `url(${article.image_couverture || 'https://images.unsplash.com/photo-1595974482597-4b8da8879bc5?auto=format&fit=crop&q=80&w=2000'})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                  position: 'relative'
                }}
              >
                <div style={{
                  position: 'absolute',
                  top: 0, left: 0, right: 0, bottom: 0,
                  background: 'linear-gradient(to top, rgba(0,0,0,0.8), rgba(0,0,0,0.1))'
                }}></div>
              </div>

              <div className="card-header bg-white border-bottom-0 pt-5 pb-0 px-4 px-md-5" style={{ marginTop: '-80px', position: 'relative', zIndex: 10 }}>
                <div className="bg-white p-4 rounded-4 shadow-sm mb-4">
                  <h1 className="fw-bold text-dark display-6 mb-4">{article.titre}</h1>
                  
                  <div className="d-flex align-items-center">
                    <div className="bg-success text-white rounded-circle d-flex align-items-center justify-content-center me-3 shadow-sm" style={{ width: '56px', height: '56px', fontSize: '1.4rem', fontWeight: 'bold' }}>
                      {article.auteur?.prenom?.[0]}{article.auteur?.nom?.[0]}
                    </div>
                    <div>
                      <h5 className="mb-0 text-dark fw-bold">{article.auteur?.prenom} {article.auteur?.nom}</h5>
                      <p className="mb-0 text-muted">{article.auteur?.type_acteur || 'Expert Agronome'}</p>
                    </div>
                    <div className="ms-auto text-end">
                      <span className="badge bg-success text-white px-3 py-2 rounded-pill shadow-sm" style={{ fontSize: '0.85rem' }}>
                        <i className="bi bi-calendar-event me-2"></i>
                        {new Date(article.date_publication).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
              
              <div className="card-body px-4 px-md-5 pb-5 pt-3">
                <hr className="mb-5 text-muted" />
                
                {/* TODO(security): HTML content is rendered using dangerouslySetInnerHTML. It should be sanitized using DOMPurify when inputs are saved/loaded to prevent XSS. */}
                <div 
                  className="article-content text-dark" 
                  style={{ fontSize: '1.1rem', lineHeight: '1.8' }}
                  dangerouslySetInnerHTML={{ __html: article.contenu }}
                />
              </div>

              {/* ============================== LIKES / UNLIKES ============================== */}
              <div className="card-body px-4 px-md-5 pb-4 pt-0">
                <hr className="mb-4 text-muted" />
                <div className="d-flex align-items-center justify-content-center gap-4">
                  <button 
                    className={`btn d-flex align-items-center gap-2 px-4 py-2 rounded-pill fw-bold shadow-sm ${likesData.userVote === 1 ? 'btn-success' : 'btn-outline-success'}`}
                    onClick={() => handleVote('like')}
                    disabled={likeLoading}
                    style={{ transition: 'all 0.3s ease', fontSize: '1rem' }}
                  >
                    <i className={`bi ${likesData.userVote === 1 ? 'bi-hand-thumbs-up-fill' : 'bi-hand-thumbs-up'}`} style={{ fontSize: '1.3rem' }}></i>
                    <span>{likesData.likes}</span>
                  </button>

                  <button 
                    className={`btn d-flex align-items-center gap-2 px-4 py-2 rounded-pill fw-bold shadow-sm ${likesData.userVote === -1 ? 'btn-danger' : 'btn-outline-danger'}`}
                    onClick={() => handleVote('unlike')}
                    disabled={likeLoading}
                    style={{ transition: 'all 0.3s ease', fontSize: '1rem' }}
                  >
                    <i className={`bi ${likesData.userVote === -1 ? 'bi-hand-thumbs-down-fill' : 'bi-hand-thumbs-down'}`} style={{ fontSize: '1.3rem' }}></i>
                    <span>{likesData.unlikes}</span>
                  </button>
                </div>
              </div>

              {/* CTA for non-logged in */}
              {!isLoggedIn && (
                <div className="card-footer bg-light border-0 p-4 text-center">
                  <p className="text-muted mb-3">Cet article vous a été utile ? N'hésitez pas à rejoindre notre réseau pour échanger directement avec nos experts !</p>
                  <a href="/" className="btn btn-success rounded-pill px-4 fw-bold shadow-sm">
                    S'inscrire sur AgriPartners
                  </a>
                </div>
              )}
            </div>

            {/* ============================== COMMENTAIRES ============================== */}
            <div className="card border-0 shadow-sm rounded-4 overflow-hidden bg-white mt-4">
              <div className="card-header bg-white border-0 pt-4 pb-0 px-4 px-md-5">
                <h4 className="fw-bold text-dark m-0">
                  <i className="bi bi-chat-dots text-success me-2"></i>
                  Commentaires {isLoggedIn && commentaires.length > 0 && <span className="badge bg-success ms-2 rounded-pill">{commentaires.length}</span>}
                </h4>
              </div>

              <div className="card-body px-4 px-md-5 pb-4 pt-3">
                {!isLoggedIn ? (
                  /* Non-logged in: invitation to connect */
                  <div className="text-center py-4">
                    <div className="d-inline-flex align-items-center justify-content-center bg-light text-success rounded-circle mb-3" style={{ width: '64px', height: '64px' }}>
                      <i className="bi bi-lock fs-2"></i>
                    </div>
                    <p className="text-muted mb-3">Connectez-vous pour voir et publier des commentaires.</p>
                    <a href="/" className="btn btn-outline-success rounded-pill px-4 fw-bold">
                      <i className="bi bi-box-arrow-in-right me-2"></i>Se Connecter
                    </a>
                  </div>
                ) : (
                  <>
                    {/* Comment input */}
                    <div className="mb-4 p-3 bg-light rounded-4 border">
                      <textarea
                        className="form-control border-0 bg-transparent"
                        placeholder="Partagez votre avis sur cet article..."
                        value={newComment}
                        onChange={(e) => setNewComment(e.target.value)}
                        rows={3}
                        maxLength={1000}
                        style={{ resize: 'none' }}
                      />
                      {commentError && <div className="text-danger small mt-2">{commentError}</div>}
                      <div className="d-flex justify-content-between align-items-center mt-2">
                        <small className="text-muted">{newComment.length}/1000</small>
                        <button 
                          className="btn btn-success btn-sm rounded-pill px-4 fw-bold shadow-sm"
                          onClick={handleSubmitComment}
                          disabled={commentLoading || !newComment.trim()}
                        >
                          {commentLoading ? (
                            <><span className="spinner-border spinner-border-sm me-2" role="status"></span>Publication...</>
                          ) : (
                            <><i className="bi bi-send me-2"></i>Publier</>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Comments list */}
                    {commentaires.length === 0 ? (
                      <div className="text-center py-4">
                        <i className="bi bi-chat-square-text text-muted" style={{ fontSize: '2.5rem' }}></i>
                        <p className="text-muted mt-2 mb-0">Aucun commentaire pour le moment. Soyez le premier à réagir !</p>
                      </div>
                    ) : (
                      <div className="d-flex flex-column gap-3">
                        {commentaires.map((c) => (
                          <div key={c.id_commentaire} className="d-flex gap-3 p-3 rounded-3 border bg-white" style={{ transition: 'box-shadow 0.2s ease' }}>
                            {/* Avatar */}
                            <div 
                              className="d-flex align-items-center justify-content-center rounded-circle text-white fw-bold flex-shrink-0 shadow-sm"
                              style={{ 
                                width: '42px', height: '42px', fontSize: '0.9rem',
                                background: 'linear-gradient(135deg, #10b981, #059669)'
                              }}
                            >
                              {c.auteur?.prenom?.[0]}{c.auteur?.nom?.[0]}
                            </div>
                            
                            {/* Content */}
                            <div className="flex-grow-1" style={{ minWidth: 0 }}>
                              <div className="d-flex justify-content-between align-items-start">
                                <div>
                                  <span className="fw-bold text-dark">{c.auteur?.prenom} {c.auteur?.nom}</span>
                                  <span className="badge bg-light text-muted ms-2" style={{ fontSize: '0.7rem' }}>{c.auteur?.type_acteur}</span>
                                </div>
                                <div className="d-flex align-items-center gap-2">
                                  <small className="text-muted" style={{ fontSize: '0.75rem' }}>
                                    <i className="bi bi-clock me-1"></i>
                                    {new Date(c.date_commentaire).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}
                                    {' '}
                                    {new Date(c.date_commentaire).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                                  </small>
                                  {c.id_utilisateur === currentUserId && (
                                    <button 
                                      className="btn btn-link text-danger p-0" 
                                      onClick={() => handleDeleteComment(c.id_commentaire)}
                                      title="Supprimer"
                                      style={{ textDecoration: 'none', fontSize: '0.85rem' }}
                                    >
                                      <i className="bi bi-trash"></i>
                                    </button>
                                  )}
                                </div>
                              </div>
                              {/* Render comment as plain text for security — no dangerouslySetInnerHTML */}
                              <p className="text-dark mb-0 mt-1" style={{ fontSize: '0.95rem', lineHeight: '1.5', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                                {c.contenu}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
