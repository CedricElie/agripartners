import React, { useState, useEffect, useRef } from 'react';

interface GlobalSearchBarProps {
  lots: any[];
  onResultClick: (lot: any) => void;
}

const GlobalSearchBar: React.FC<GlobalSearchBarProps> = ({ lots, onResultClick }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  // Filtre en temps réel
  useEffect(() => {
    if (searchTerm.trim() === '') {
      setResults([]);
      setIsOpen(false);
      return;
    }
    
    const term = searchTerm.toLowerCase();
    const filtered = lots.filter(lot => 
      (lot.variete && lot.variete.toLowerCase().includes(term))
    ).slice(0, 8); // Limiter à 8 résultats

    setResults(filtered);
    setIsOpen(true);
  }, [searchTerm, lots]);

  // Fermer le dropdown en cliquant à l'extérieur
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [wrapperRef]);

  const handleResultClick = (lot: any) => {
    setIsOpen(false);
    setSearchTerm('');
    onResultClick(lot);
  };

  return (
    <div ref={wrapperRef} className="position-relative mx-auto" style={{ width: '100%', maxWidth: '400px' }}>
      <div className="input-group input-group-sm">
        <span className="input-group-text bg-white border-end-0 rounded-start-pill text-muted">
          <i className="bi bi-search"></i>
        </span>
        <input 
          type="text" 
          className="form-control border-start-0 rounded-end-pill shadow-none" 
          placeholder="Rechercher un produit, variété, région..." 
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          onFocus={() => { if (results.length > 0) setIsOpen(true); }}
        />
      </div>

      {/* Autocompletion Dropdown */}
      {isOpen && results.length > 0 && (
        <ul className="list-group position-absolute w-100 shadow-lg mt-1" style={{ zIndex: 1050, maxHeight: '300px', overflowY: 'auto', borderRadius: '12px' }}>
          {results.map((lot, idx) => (
            <li 
              key={idx} 
              className="list-group-item list-group-item-action d-flex justify-content-between align-items-center"
              style={{ cursor: 'pointer', border: 'none', borderBottom: '1px solid #f1f3f5' }}
              onClick={() => handleResultClick(lot)}
            >
              <div>
                <div className="fw-bold text-dark" style={{ fontSize: '0.85rem' }}>{lot.variete}</div>
                <div className="text-muted" style={{ fontSize: '0.7rem' }}>
                  <i className="bi bi-geo-alt me-1"></i>{lot.localisation} • {lot.quantite_disponible} {lot.unite_mesure}
                </div>
              </div>
              <span className="badge bg-success rounded-pill" style={{ fontSize: '0.7rem' }}>
                {Number(lot.prix_unitaire).toLocaleString()} {lot.devise}
              </span>
            </li>
          ))}
        </ul>
      )}

      {isOpen && searchTerm.trim() !== '' && results.length === 0 && (
        <div className="position-absolute w-100 shadow-lg mt-1 bg-white p-3 text-center text-muted rounded-4" style={{ zIndex: 1050, fontSize: '0.8rem' }}>
          Aucun produit trouvé pour "{searchTerm}"
        </div>
      )}
    </div>
  );
};

export default GlobalSearchBar;
