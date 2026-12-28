import React, { useState, useEffect, useRef } from 'react';
import type { FormEvent } from 'react';
import UserProfileModal from '../shared/UserProfileModal';
import GlobalSearchBar from '../shared/GlobalSearchBar';
import LotDetailsModal from '../shared/LotDetailsModal';
import NetworkNavAlerts from '../shared/NetworkNavAlerts';

interface Article {
  id_article: string;
  titre: string;
  contenu: string;
  image_couverture?: string | null;
  statut_article: string;
  date_publication: string;
  auteur?: {
    nom: string;
    prenom: string;
    type_acteur: string;
    nom_utilisateur: string;
  } | null;
}

export default function ExpertIndex({ user, onLogout }: any) {
  const [articles, setArticles] = useState<Article[]>([]);
  const [platformArticles, setPlatformArticles] = useState<Article[]>([]);
  const [titre, setTitre] = useState('');
  const [contenu, setContenu] = useState('');
  const [imageCouverture, setImageCouverture] = useState<string>('');
  const [statut, setStatut] = useState('Brouillon');
  const [showEditor, setShowEditor] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [previewMode, setPreviewMode] = useState(false);
  const [saveStatus, setSaveStatus] = useState('');
  const initialLoadRef = useRef(true);
  const editorRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [searchResultLot, setSearchResultLot] = useState<any | null>(null);

  const getExcerpt = (htmlString: string, maxLength: number = 100) => {
    if (!htmlString) return '';
    // Strip tags using a regex to prevent execution of script tags or arbitrary code
    const text = htmlString.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    if (text.length <= maxLength) return text;
    return text.substring(0, maxLength) + '...';
  };

  const fetchArticles = () => {
    const token = localStorage.getItem('agp_token');
    fetch('/api/articles/me', {
      headers: { 'Authorization': `Bearer ${token}` }
    })
      .then(res => res.json())
      .then(data => setArticles(Array.isArray(data) ? data : []))
      .catch(err => console.error('Error fetching articles:', err));
  };

  const fetchPlatformArticles = () => {
    fetch('/api/articles')
      .then(res => res.json())
      .then(data => setPlatformArticles(Array.isArray(data) ? data : []))
      .catch(err => console.error('Error fetching platform articles:', err));
  };

  useEffect(() => {
    fetchArticles();
    fetchPlatformArticles();
  }, []);

  // Auto-save mechanism
  useEffect(() => {
    if (!showEditor || (!titre && !contenu)) return;
    if (initialLoadRef.current) {
      initialLoadRef.current = false;
      return;
    }
    const timer = setTimeout(async () => {
      setSaveStatus('Enregistrement automatique...');
      const token = localStorage.getItem('agp_token');
      const url = editingId ? `/api/articles/${editingId}` : '/api/articles';
      const method = editingId ? 'PUT' : 'POST';
      try {
        const res = await fetch(url, {
          method,
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({ titre: titre || 'Sans titre', contenu, statut_article: statut, image_couverture: imageCouverture })
        });
        if (res.ok) {
          const data = await res.json();
          if (!editingId) setEditingId(data.id_article);
          setSaveStatus('Brouillon enregistré');
          setTimeout(() => setSaveStatus(''), 3000);
          fetchArticles();
          fetchPlatformArticles();
        }
      } catch (err) {
        setSaveStatus('Erreur de sauvegarde');
      }
    }, 2500);

    return () => clearTimeout(timer);
  }, [titre, contenu, imageCouverture, statut]);

  useEffect(() => {
    if (editorRef.current && showEditor && !previewMode) {
      if (editorRef.current.innerHTML !== contenu) {
        editorRef.current.innerHTML = contenu;
      }
    }
  }, [showEditor, previewMode, editingId]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!titre || !contenu) {
      setError('Veuillez remplir le titre et le contenu.');
      return;
    }

    setLoading(true);
    setError('');
    const token = localStorage.getItem('agp_token');
    const url = editingId ? `/api/articles/${editingId}` : '/api/articles';
    const method = editingId ? 'PUT' : 'POST';

    try {
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ titre, contenu, statut_article: statut, image_couverture: imageCouverture })
      });

      if (!res.ok) {
        let errMsg = 'Erreur lors de la sauvegarde de l\'article.';
        try {
          const errData = await res.json();
          errMsg = errData.error || errMsg;
        } catch (_) {
          errMsg = `Erreur serveur (${res.status}) : ${res.statusText || 'Réponse non valide'}`;
        }
        throw new Error(errMsg);
      }
      cancelEdit();
      fetchArticles();
      fetchPlatformArticles();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (article: Article) => {
    initialLoadRef.current = true;
    setTitre(article.titre);
    setContenu(article.contenu);
    setImageCouverture(article.image_couverture || '');
    setStatut(article.statut_article);
    setEditingId(article.id_article);
    setShowEditor(true);
    setPreviewMode(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Voulez-vous vraiment supprimer cet article ?')) return;
    const token = localStorage.getItem('agp_token');
    try {
      const res = await fetch(`/api/articles/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Erreur de suppression');
      fetchArticles();
      fetchPlatformArticles();
    } catch (err) {
      alert('Erreur lors de la suppression.');
    }
  };

  const handleToggleDraft = async (article: Article) => {
    const newStatus = article.statut_article === 'Publié' ? 'Brouillon' : 'Publié';
    const token = localStorage.getItem('agp_token');
    try {
      const res = await fetch(`/api/articles/${article.id_article}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ statut_article: newStatus })
      });
      if (!res.ok) throw new Error('Erreur lors du changement de statut');
      fetchArticles();
      fetchPlatformArticles();
    } catch (err) {
      alert('Erreur lors de la modification.');
    }
  };

  const handleImageUpload = (e: any) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (upload) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const targetWidth = 1200;
          const targetHeight = 350;
          canvas.width = targetWidth;
          canvas.height = targetHeight;
          const ctx = canvas.getContext('2d');

          if (ctx) {
            ctx.fillStyle = '#f8f9fa';
            ctx.fillRect(0, 0, targetWidth, targetHeight);

            const aspectRatio = img.width / img.height;
            const targetRatio = targetWidth / targetHeight;
            let drawWidth = img.width;
            let drawHeight = img.height;
            let offsetX = 0;
            let offsetY = 0;

            if (aspectRatio > targetRatio) {
              drawHeight = targetHeight;
              drawWidth = img.width * (targetHeight / img.height);
              offsetX = (targetWidth - drawWidth) / 2;
            } else {
              drawWidth = targetWidth;
              drawHeight = img.height * (targetWidth / img.width);
              offsetY = (targetHeight - drawHeight) / 2;
            }

            ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight);
            setImageCouverture(canvas.toDataURL('image/jpeg', 0.85));
          }
        };
        img.src = upload.target?.result as string;
      };
      reader.readAsDataURL(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (upload) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let targetWidth = img.width;
          let targetHeight = img.height;
          const MAX_WIDTH = 800;

          if (targetWidth > MAX_WIDTH) {
            targetHeight = targetHeight * (MAX_WIDTH / targetWidth);
            targetWidth = MAX_WIDTH;
          }

          canvas.width = targetWidth;
          canvas.height = targetHeight;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
            const base64 = canvas.toDataURL('image/jpeg', 0.85);
            // Wrapper with resize:both and pointer-events:none on image to enable mouse stretching
            const imgHtml = `<span style="display:inline-block; width:${targetWidth}px; height:${targetHeight}px; resize:both; overflow:hidden; border: 1px dashed #999; padding: 2px; line-height: 0; max-width: 100%;"><img src="${base64}" style="width:100%; height:100%; display:block; object-fit:contain; pointer-events:none;" /></span>&nbsp;`;
            document.execCommand('insertHTML', false, imgHtml);
            if (editorRef.current) setContenu(editorRef.current.innerHTML);
          }
        };
        img.src = upload.target?.result as string;
      };
      reader.readAsDataURL(file);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
  };

  const handleToolbarImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (upload) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let targetWidth = img.width;
          let targetHeight = img.height;
          const MAX_WIDTH = 600;

          if (targetWidth > MAX_WIDTH) {
            targetHeight = targetHeight * (MAX_WIDTH / targetWidth);
            targetWidth = MAX_WIDTH;
          }

          canvas.width = targetWidth;
          canvas.height = targetHeight;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
            const base64 = canvas.toDataURL('image/jpeg', 0.85);
            const imgHtml = `<span style="display:inline-block; width:${targetWidth}px; height:${targetHeight}px; resize:both; overflow:hidden; border: 1px dashed #999; padding: 2px; line-height: 0; max-width: 100%;"><img src="${base64}" style="width:100%; height:100%; display:block; object-fit:contain; pointer-events:none;" /></span>&nbsp;`;

            if (editorRef.current) {
              editorRef.current.focus();
              document.execCommand('insertHTML', false, imgHtml);
              setContenu(editorRef.current.innerHTML);
            }
          }
        };
        img.src = upload.target?.result as string;
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  const cancelEdit = () => {
    setTitre('');
    setContenu('');
    setImageCouverture('');
    setStatut('Brouillon');
    setEditingId(null);
    setShowEditor(false);
    setPreviewMode(false);
    setSaveStatus('');
  };

  const drafts = articles.filter(a => a.statut_article === 'Brouillon');
  const myPublished = articles.filter(a => a.statut_article === 'Publié');

  return (
    <div className="producteur-module min-vh-100 bg-light">
      <nav className="navbar navbar-expand-lg navbar-dark fixed-top shadow-sm" style={{ backgroundColor: '#1b4332' }}>
        <div className="container-fluid px-4">
          <a className="navbar-brand fw-bold d-flex align-items-center" href="#">
            <i className="bi bi-journal-text me-2"></i>
            AgriPartners - Centre d'Expertise
          </a>

          {/* BARRE DE RECHERCHE CENTRALE */}
          <div className="mx-auto d-none d-md-block" style={{ flex: 1, maxWidth: '400px' }}>
            <GlobalSearchBar 
              lots={[]} 
              onResultClick={(lot: any) => setSearchResultLot(lot)} 
            />
          </div>

          <div className="d-flex align-items-center ms-auto">
            <a
              href="/network"
              className="btn btn-light text-success btn-sm fw-bold rounded-pill px-3 me-3 d-flex align-items-center"
            >
              <i className="bi bi-people-fill me-1"></i>
              Réseau B2B
            </a>

            <NetworkNavAlerts />

            {/* Profil Utilisateur */}
            <div 
              className="text-white me-4 d-flex align-items-center"
              style={{ cursor: 'pointer' }}
              data-bs-toggle="modal" 
              data-bs-target="#userProfileModal"
            >
              <i className="bi bi-person-circle fs-4 me-2"></i>
              <span className="fw-medium">{user.prenom} {user.nom}</span>
              <span className="badge bg-light text-success ms-2">EXP</span>
            </div>
            <button className="btn btn-outline-light btn-sm fw-bold rounded-pill px-3" onClick={onLogout}>
              <i className="bi bi-box-arrow-right me-1"></i> Quitter
            </button>
          </div>
        </div>
      </nav>

      <div className="container-fluid px-lg-5" style={{ marginTop: '90px', maxWidth: '1400px' }}>
        <div className="row p-4">
          <div className="col-12 mb-4 d-flex justify-content-between align-items-center">
            <div>
              <p className="text-muted mb-0 fs-5">
                Bienvenue sur votre espace d'expertise, <strong>{user.prenom}</strong>.
              </p>
            </div>
          </div>

          <div className="col-12">
            {error && <div className="alert alert-warning">⚠️ {error}</div>}
          </div>

          {!showEditor ? (
            <div className="col-12">
              <div className="row g-4">
                {/* ZONE CENTRALE : BROUILLONS & ARTICLES EN COURS */}
                <div className="col-lg-8">
                  <div className="d-flex justify-content-between align-items-center mb-4">
                    <h4 className="fw-bold m-0 text-dark">
                      <i className="bi bi-journal-richtext text-success me-2"></i>
                      Brouillons & Modifications en cours
                    </h4>
                    {drafts.length > 0 && (
                      <button className="btn btn-success fw-bold shadow-sm rounded-pill px-4" onClick={() => setShowEditor(true)}>
                        <i className="bi bi-pen-fill me-2"></i> Rédiger Article
                      </button>
                    )}
                  </div>

                  {drafts.length === 0 ? (
                    <div className="card border-0 shadow-sm rounded-4 p-5 text-center bg-white">
                      <div className="mb-4">
                        <div className="d-inline-flex align-items-center justify-content-center bg-light text-success rounded-circle" style={{ width: '80px', height: '80px' }}>
                          <i className="bi bi-journal-plus fs-1"></i>
                        </div>
                      </div>
                      <h4 className="fw-bold text-dark mb-2">Aucun brouillon en cours</h4>
                      <p className="text-muted mb-4 mx-auto" style={{ maxWidth: '450px' }}>
                        Vous n'avez pas de brouillons ou d'articles en cours de modification pour le moment. Prêt à partager vos conseils et expertises ?
                      </p>
                      <button
                        className="btn btn-success btn-lg fw-bold shadow-sm rounded-pill px-5 py-3 mx-auto"
                        onClick={() => setShowEditor(true)}
                      >
                        <i className="bi bi-pen-fill me-2"></i> Rédiger Article
                      </button>
                    </div>
                  ) : (
                    <div className="row">
                      {drafts.map(article => (
                        <div className="col-12 mb-4" key={article.id_article}>
                          <div className="card shadow-sm border-0 rounded-4 overflow-hidden bg-white">
                            <div className="row g-0">
                              {article.image_couverture && (
                                <div className="col-md-4" style={{ background: `url(${article.image_couverture}) center/cover`, minHeight: '150px' }}></div>
                              )}
                              <div className={article.image_couverture ? "col-md-8" : "col-12"}>
                                <div className="card-body p-4">
                                  <div className="d-flex justify-content-between align-items-start mb-2">
                                    <h5 className="card-title fw-bold mb-0 text-success">{article.titre}</h5>
                                    <span className="badge bg-secondary">
                                      {article.statut_article}
                                    </span>
                                  </div>
                                  <p className="text-muted small mb-2">
                                    Dernière modification : {new Date(article.date_publication).toLocaleDateString('fr-FR')}
                                  </p>
                                  <p className="text-muted small mb-3">
                                    {getExcerpt(article.contenu, 140)}
                                  </p>
                                  <div className="d-flex gap-2 mt-3">
                                    <button className="btn btn-outline-primary btn-sm rounded-pill px-3" onClick={() => handleEdit(article)}>
                                      <i className="bi bi-pencil-square me-1"></i> Modifier
                                    </button>
                                    <button className="btn btn-outline-success btn-sm rounded-pill px-3" onClick={() => handleToggleDraft(article)}>
                                      <i className="bi bi-globe me-1"></i> Publier
                                    </button>
                                    <button className="btn btn-outline-danger btn-sm rounded-pill px-3" onClick={() => handleDelete(article.id_article)}>
                                      <i className="bi bi-trash me-1"></i> Supprimer
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* ZONE DE DROITE : MES PUBLICATIONS ET DERNIERES PUBLICATIONS PLATEFORME */}
                <div className="col-lg-4">
                  {/* MES ARTICLES PUBLIES */}
                  <div className="card shadow-sm border-0 rounded-4 overflow-hidden bg-white mb-4">
                    <div className="card-header bg-white border-0 pt-4 pb-0 px-4">
                      <h5 className="fw-bold text-dark m-0">
                        <i className="bi bi-person-check text-success me-2"></i>
                        Mes Articles Publiés ({myPublished.length})
                      </h5>
                    </div>
                    <div className="card-body p-4">
                      {myPublished.length === 0 ? (
                        <div className="text-center py-4">
                          <p className="text-muted mb-0 small">Vous n'avez pas encore d'article publié.</p>
                        </div>
                      ) : (
                        <div className="d-flex flex-column gap-3">
                          {myPublished.map((article, idx) => (
                            <div key={article.id_article} className={`d-flex align-items-center gap-3 pb-3 ${idx < myPublished.length - 1 ? 'border-bottom' : ''}`}>
                              {article.image_couverture ? (
                                <img
                                  src={article.image_couverture}
                                  alt={article.titre}
                                  className="rounded shadow-sm flex-shrink-0"
                                  style={{ width: '55px', height: '55px', objectFit: 'cover' }}
                                />
                              ) : (
                                <div className="d-flex align-items-center justify-content-center bg-light text-secondary rounded shadow-sm flex-shrink-0" style={{ width: '55px', height: '55px' }}>
                                  <i className="bi bi-image fs-4"></i>
                                </div>
                              )}
                              <div className="flex-grow-1" style={{ minWidth: 0, overflow: 'hidden' }}>
                                <h6 className="fw-bold text-dark mb-1" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={article.titre}>{article.titre}</h6>
                                <div className="d-flex align-items-center justify-content-between">
                                  <span className="text-muted small" style={{ fontSize: '0.75rem' }}>
                                    <i className="bi bi-calendar3 me-1"></i>
                                    {new Date(article.date_publication).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}
                                  </span>
                                  <div className="d-flex gap-2">
                                    <button
                                      className="btn btn-link text-primary p-0"
                                      title="Modifier"
                                      onClick={() => handleEdit(article)}
                                      style={{ textDecoration: 'none' }}
                                    >
                                      <i className="bi bi-pencil-square"></i>
                                    </button>
                                    <button
                                      className="btn btn-link text-warning p-0"
                                      title="Mettre en Brouillon"
                                      onClick={() => handleToggleDraft(article)}
                                      style={{ textDecoration: 'none' }}
                                    >
                                      <i className="bi bi-archive-fill"></i>
                                    </button>
                                    <button
                                      className="btn btn-link text-danger p-0"
                                      title="Supprimer"
                                      onClick={() => handleDelete(article.id_article)}
                                      style={{ textDecoration: 'none' }}
                                    >
                                      <i className="bi bi-trash-fill"></i>
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* DERNIERES PUBLICATIONS SUR LA PLATEFORME */}
                  <div className="card shadow-sm border-0 rounded-4 overflow-hidden bg-white">
                    <div className="card-header bg-white border-0 pt-4 pb-0 px-4">
                      <h5 className="fw-bold text-dark m-0">
                        <i className="bi bi-newspaper text-success me-2"></i>
                        Publications Récentes Réseau
                      </h5>
                    </div>
                    <div className="card-body p-4">
                      {platformArticles.length === 0 ? (
                        <div className="text-center py-4">
                          <p className="text-muted mb-0 small">Aucune publication sur la plateforme.</p>
                        </div>
                      ) : (
                        <div className="d-flex flex-column gap-3">
                          {platformArticles.slice(0, 5).map((article, idx) => (
                            <a
                              key={article.id_article}
                              href={`/blog/${article.id_article}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`d-flex align-items-center gap-3 p-2 rounded-3 text-decoration-none transition-all ${idx < Math.min(platformArticles.length, 5) - 1 ? 'border-bottom pb-3 mb-2' : ''}`}
                              style={{
                                color: 'inherit',
                                transition: 'background-color 0.2s ease',
                              }}
                              onMouseEnter={(e) => {
                                e.currentTarget.style.backgroundColor = '#f8f9fa';
                                const titleEl = e.currentTarget.querySelector('.article-title');
                                if (titleEl) (titleEl as HTMLElement).style.color = '#1b4332';
                              }}
                              onMouseLeave={(e) => {
                                e.currentTarget.style.backgroundColor = 'transparent';
                                const titleEl = e.currentTarget.querySelector('.article-title');
                                if (titleEl) (titleEl as HTMLElement).style.color = '';
                              }}
                            >
                              {article.image_couverture ? (
                                <img
                                  src={article.image_couverture}
                                  alt={article.titre}
                                  className="rounded shadow-sm flex-shrink-0"
                                  style={{ width: '55px', height: '55px', objectFit: 'cover' }}
                                />
                              ) : (
                                <div className="d-flex align-items-center justify-content-center bg-light text-secondary rounded shadow-sm flex-shrink-0" style={{ width: '55px', height: '55px' }}>
                                  <i className="bi bi-image fs-4"></i>
                                </div>
                              )}
                              <div className="flex-grow-1" style={{ minWidth: 0, overflow: 'hidden' }}>
                                <h6 className="fw-bold text-dark mb-1 article-title" title={article.titre} style={{ transition: 'color 0.2s ease', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {article.titre}
                                </h6>
                                <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                                  <div className="d-flex align-items-center gap-2 flex-wrap">
                                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '55%' }}>
                                      <i className="bi bi-person me-1"></i>
                                      {article.auteur ? `${article.auteur.prenom} ${article.auteur.nom.charAt(0)}.` : 'Expert'}
                                    </span>
                                    <span className="flex-shrink-0">
                                      <i className="bi bi-calendar3 me-1"></i>
                                      {new Date(article.date_publication).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="col-12">
              <div className="card shadow-sm border-0 rounded-4 bg-white">
                <div className="card-header bg-white border-0 pt-4 pb-0 px-4 d-flex justify-content-between align-items-center">
                  <h5 className="fw-bold text-dark m-0">
                    <i className="bi bi-pen-fill text-success me-2"></i>
                    {editingId ? 'Modifier l\'Article' : 'Nouveau Conseil Agronomique'}
                  </h5>
                  {saveStatus && <span className="text-muted small"><i className="bi bi-cloud-check text-success me-1"></i>{saveStatus}</span>}
                </div>
                <div className="card-body p-4">
                  <div className="mb-3 d-flex gap-2">
                    <button className={`btn btn-sm rounded-pill ${!previewMode ? 'btn-success' : 'btn-outline-secondary'}`} onClick={() => setPreviewMode(false)}>
                      Édition
                    </button>
                    <button className={`btn btn-sm rounded-pill ${previewMode ? 'btn-success' : 'btn-outline-secondary'}`} onClick={() => setPreviewMode(true)}>
                      Prévisualisation
                    </button>
                  </div>

                  {previewMode ? (
                    <div className="p-4 bg-light rounded-4 border">
                      {imageCouverture && (
                        <div className="mb-4 text-center">
                          <img src={imageCouverture} alt="Couverture" className="img-fluid rounded shadow-sm" style={{ maxHeight: '300px' }} />
                        </div>
                      )}
                      <h1 className="fw-bold mb-4">{titre || 'Titre de l\'article'}</h1>
                      {/* TODO(security): HTML content is rendered using dangerouslySetInnerHTML. It should be sanitized using DOMPurify when inputs are saved/loaded to prevent XSS. */}
                      <div className="article-content" dangerouslySetInnerHTML={{ __html: contenu || '<p>Aucun contenu</p>' }} />
                    </div>
                  ) : (
                    <form onSubmit={handleSubmit}>
                      <div className="mb-3">
                        <label className="form-label fw-medium">Titre de l'article <span className="text-danger">*</span></label>
                        <input type="text" className="form-control" value={titre} onChange={(e) => setTitre(e.target.value)} required />
                      </div>

                      <div className="mb-3">
                        <label className="form-label fw-medium">Image de couverture <small className="text-muted">(Recommandé : 1200x350 pixels)</small></label>
                        <input type="file" className="form-control" accept="image/*" onChange={handleImageUpload} />
                        {imageCouverture && (
                          <div className="mt-2 text-center bg-light p-2 rounded">
                            <img src={imageCouverture} alt="Aperçu" className="img-fluid rounded shadow-sm" style={{ maxHeight: '150px' }} />
                          </div>
                        )}
                      </div>

                      <div className="mb-3">
                        <label className="form-label fw-medium">Contenu / Corps de l'article <span className="text-danger">*</span></label>
                        <div className="border rounded bg-white">
                          <div className="bg-light p-2 border-bottom d-flex gap-2 flex-wrap align-items-center">
                            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => document.execCommand('bold', false, '')} title="Gras"><i className="bi bi-type-bold"></i></button>
                            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => document.execCommand('italic', false, '')} title="Italique"><i className="bi bi-type-italic"></i></button>
                            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => document.execCommand('underline', false, '')} title="Souligné"><i className="bi bi-type-underline"></i></button>

                            <div className="vr mx-1"></div>

                            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => document.execCommand('justifyLeft', false, '')} title="Aligner à gauche"><i className="bi bi-text-left"></i></button>
                            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => document.execCommand('justifyCenter', false, '')} title="Centrer"><i className="bi bi-text-center"></i></button>
                            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => document.execCommand('justifyRight', false, '')} title="Aligner à droite"><i className="bi bi-text-right"></i></button>

                            <div className="vr mx-1"></div>

                            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => document.execCommand('insertUnorderedList', false, '')} title="Liste à puces"><i className="bi bi-list-ul"></i></button>
                            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => document.execCommand('insertOrderedList', false, '')} title="Liste numérotée"><i className="bi bi-list-ol"></i></button>

                            <div className="vr mx-1"></div>

                            <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => {
                              const url = prompt('Entrez l\'URL du lien:');
                              if (url) document.execCommand('createLink', false, url);
                            }} title="Insérer un lien"><i className="bi bi-link"></i></button>

                            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => fileInputRef.current?.click()} title="Insérer une image"><i className="bi bi-image"></i></button>

                            <div className="vr mx-1"></div>

                            <input
                              type="color"
                              className="form-control form-control-color form-control-sm"
                              title="Couleur du texte"
                              onChange={(e) => document.execCommand('foreColor', false, e.target.value)}
                            />

                            <button type="button" className="btn btn-outline-secondary btn-sm ms-auto" onClick={() => document.execCommand('removeFormat', false, '')} title="Effacer le formatage"><i className="bi bi-eraser"></i></button>
                          </div>
                          <input
                            type="file"
                            ref={fileInputRef}
                            style={{ display: 'none' }}
                            accept="image/*"
                            onChange={handleToolbarImageUpload}
                          />
                          <div
                            ref={editorRef}
                            className="form-control border-0 editor-content"
                            style={{ minHeight: '400px', overflowY: 'auto' }}
                            contentEditable
                            suppressContentEditableWarning
                            onInput={(e) => setContenu(e.currentTarget.innerHTML)}
                            onDrop={handleDrop}
                            onDragOver={handleDragOver}
                          />
                        </div>
                      </div>




                      <div className="d-grid gap-2 d-md-flex justify-content-md-end">
                        <button type="button" className="btn btn-light px-4 rounded-pill" onClick={cancelEdit}>Annuler</button>
                        <button type="button" className="btn btn-outline-secondary fw-bold px-4 rounded-pill" disabled={loading}
                          onClick={(e) => { setStatut('Brouillon'); setTimeout(() => { const form = (e.target as HTMLElement).closest('form'); if (form) form.requestSubmit(); }, 0); }}>
                          {loading ? 'Enregistrement...' : <><i className="bi bi-journal me-1"></i> Enregistrer Brouillon</>}
                        </button>
                        <button type="button" className="btn btn-success fw-bold px-4 rounded-pill shadow-sm" disabled={loading}
                          onClick={(e) => { setStatut('Publié'); setTimeout(() => { const form = (e.target as HTMLElement).closest('form'); if (form) form.requestSubmit(); }, 0); }}>
                          {loading ? 'Publication...' : <><i className="bi bi-globe me-1"></i> Publier</>}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* MODALS PARTAGÉS */}
      <UserProfileModal user={user} lots={[]} />
      <LotDetailsModal lot={searchResultLot} user={user} onClose={() => setSearchResultLot(null)} />
    </div>
  );
}
