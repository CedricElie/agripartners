import React from 'react';
import AcheteurPage from '../shared/AcheteurPage';
import type { RoleConfig } from '../shared/AcheteurPage';

// Le Consommateur final ne voit QUE les lots avec vente_au_detail = true
// (règle ROG-11 de la conception)
const config: RoleConfig = {
  brandColor: '#1b4332',
  label: 'Consommateur',
  icon: 'bi-basket2-fill',
  badge: 'CNS',
  onlyRetail: true,
  marketplaceTitle: 'Marché Local — Produits Frais en Direct Producteur',
  emptyMessage:
    'Aucun produit n\'est disponible en vente directe pour le moment. Les producteurs peuvent activer la vente au détail lors de la publication de leurs récoltes.',
  bidButtonLabel: 'Commander ce produit',
};

interface Props {
  user: any;
  onLogout: () => void;
  lots: any[];
  onRefresh: () => void;
}

const ConsommateurIndex: React.FC<Props> = (props) => (
  <AcheteurPage user={props.user} onLogout={props.onLogout} lots={props.lots} config={config} />
);

export default ConsommateurIndex;
