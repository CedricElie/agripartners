import React from 'react';
import AcheteurPage from '../shared/AcheteurPage';
import type { RoleConfig } from '../shared/AcheteurPage';

// Le Transformateur (Magasinier dans le modèle) voit tous les lots agricoles
// pour son sourcing industriel en circuit court
const config: RoleConfig = {
  brandColor: '#7c3aed',
  label: 'Transformateur',
  icon: 'bi-gear-wide-connected',
  badge: 'Processor',
  onlyRetail: false,
  marketplaceTitle: 'Sourcing Industriel — Matières Premières Agricoles',
  emptyMessage: 'Aucune matière première agricole disponible pour l\'instant.',
  bidButtonLabel: 'Lancer un appel d\'offre',
};

interface Props {
  user: any;
  onLogout: () => void;
  lots: any[];
  onRefresh: () => void;
}

const TransformateurIndex: React.FC<Props> = (props) => (
  <AcheteurPage user={props.user} onLogout={props.onLogout} lots={props.lots} config={config} />
);

export default TransformateurIndex;
