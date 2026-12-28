import { useState, useEffect } from 'react';

interface BlogUser {
  prenom: string;
  nom: string;
  type_acteur: string;
}

export default function BlogIndex({ user, onLogout }: { user?: BlogUser | null; onLogout?: () => void }) {
  const [articles, setArticles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    fetch('/api/articles')
      .then(res => res.json())
      .then(data => {
        setArticles(Array.isArray(data) ? data : []);
        setLoading(false);
      })
      .catch(err => {
        console.error('Error fetching articles:', err);
        setLoading(false);
      });
  }, []);

  const stripHtml = (html: string) => {
    const doc = new DOMParser().parseFromString(html || '', 'text/html');
    return doc.body.textContent || '';
  };

  const filteredArticles = articles.filter(a => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      a.titre?.toLowerCase().includes(term) ||
      stripHtml(a.contenu)?.toLowerCase().includes(term) ||
      `${a.auteur?.prenom} ${a.auteur?.nom}`.toLowerCase().includes(term)
    );
  });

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
          <a className="navbar-brand fw-bold d-flex align-items-center" href="/">
            <i className="bi bi-journal-text me-2"></i>
            AgriPartners - Blog
          </a>

          {/* Search bar */}
          <div className="d-none d-md-flex mx-auto" style={{ maxWidth: '380px', flex: 1 }}>
            <div className="input-group input-group-sm">
              <span className="input-group-text bg-white border-end-0 border-0 rounded-start-pill" style={{ paddingLeft: '14px' }}>
                <i className="bi bi-search text-muted"></i>
              </span>
              <input
                type="text"
                className="form-control border-start-0 border-0 rounded-end-pill"
                placeholder="Rechercher un article..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{ boxShadow: 'none' }}
              />
            </div>
          </div>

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

      {/* =================== SEARCH MOBILE =================== */}
      <div className="d-md-none px-3" style={{ marginTop: '70px', paddingTop: '10px' }}>
        <div className="input-group input-group-sm">
          <span className="input-group-text bg-white border-end-0 rounded-start-pill" style={{ paddingLeft: '14px' }}>
            <i className="bi bi-search text-muted"></i>
          </span>
          <input
            type="text"
            className="form-control border-start-0 rounded-end-pill"
            placeholder="Rechercher un article..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{ boxShadow: 'none' }}
          />
        </div>
      </div>

      <div className="container" style={{ marginTop: '100px', paddingBottom: '50px' }}>
        <div className="text-center mb-5">
          <h1 className="fw-bold text-success display-5">Conseils d'Experts & Actualités</h1>
          <p className="text-muted fs-5">Découvrez les meilleures pratiques agronomiques partagées par nos experts certifiés.</p>
        </div>

        {loading ? (
          <div className="text-center my-5">
            <div className="spinner-border text-success" role="status">
              <span className="visually-hidden">Chargement...</span>
            </div>
          </div>
        ) : filteredArticles.length === 0 ? (
          <div className="text-center my-5 py-5 bg-white rounded-4 shadow-sm">
            <i className="bi bi-journal-x text-muted" style={{ fontSize: '4rem' }}></i>
            <h4 className="mt-3 text-muted">
              {searchTerm.trim() ? `Aucun résultat pour "${searchTerm}"` : 'Aucun article publié pour le moment.'}
            </h4>
            {searchTerm.trim() && (
              <button className="btn btn-outline-success mt-3 rounded-pill px-4" onClick={() => setSearchTerm('')}>
                <i className="bi bi-x-circle me-2"></i>Effacer la recherche
              </button>
            )}
          </div>
        ) : (
          <div className="row g-4">
            {filteredArticles.map((article: any) => (
              <div className="col-md-6 col-lg-4" key={article.id_article}>
                <div className="card h-100 border-0 shadow-sm rounded-4 overflow-hidden" style={{ transition: 'transform 0.2s', cursor: 'pointer' }} onClick={() => window.location.href = `/blog/${article.id_article}`}>
                  {article.image_couverture && (
                    <div style={{ height: '180px', background: `url(${article.image_couverture}) center/cover` }}></div>
                  )}
                  <div className="card-body p-4">
                    <h5 className="card-title fw-bold text-dark mb-3" style={{ minHeight: '48px' }}>
                      {article.titre}
                    </h5>
                    <p className="card-text text-muted mb-4" style={{ display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                      {stripHtml(article.contenu)}
                    </p>
                    <div className="d-flex justify-content-between align-items-center mt-auto border-top pt-3">
                      <div className="d-flex align-items-center">
                        <div className="bg-success text-white rounded-circle d-flex align-items-center justify-content-center me-2" style={{ width: '32px', height: '32px', fontSize: '0.8rem', fontWeight: 'bold' }}>
                          {article.auteur?.prenom?.[0]}{article.auteur?.nom?.[0]}
                        </div>
                        <div>
                          <p className="mb-0 text-dark fw-medium" style={{ fontSize: '0.85rem' }}>{article.auteur?.prenom} {article.auteur?.nom}</p>
                          <p className="mb-0 text-muted" style={{ fontSize: '0.75rem' }}>{article.auteur?.type_acteur || 'Expert'}</p>
                        </div>
                      </div>
                      <span className="text-muted" style={{ fontSize: '0.75rem' }}>
                        {new Date(article.date_publication).toLocaleDateString('fr-FR')}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
