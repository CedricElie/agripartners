import React from 'react';
import AcheteurPage from '../shared/AcheteurPage';
import type { RoleConfig } from '../shared/AcheteurPage';

// Le Détaillant voit TOUS les lots (pas uniquement vente_au_detail)
// Les lots B2C sont visuellement mis en valeur (badge "Vente au détail" déjà affiché par AcheteurPage)
const config: RoleConfig = {
  brandColor: '#1b4332',
  label: 'Détaillant',
  icon: 'bi-shop',
  badge: 'DET',
  onlyRetail: false,
  marketplaceTitle: 'Marketplace — Lots & Offres de Gros',
  emptyMessage: 'Aucune offre disponible pour le moment. Revenez bientôt !',
  bidButtonLabel: 'Faire une offre d\'achat',
};

interface Props {
  user: any;
  onLogout: () => void;
  lots: any[];
  onRefresh: () => void;
}

const DetaillantIndex: React.FC<Props> = (props) => (
  <AcheteurPage user={props.user} onLogout={props.onLogout} lots={props.lots} onRefresh={props.onRefresh} config={config} />
);

export default DetaillantIndex;
