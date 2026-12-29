import React from 'react';
import AcheteurPage from '../shared/AcheteurPage';
import type { RoleConfig } from '../shared/AcheteurPage';

const config: RoleConfig = {
  brandColor: '#1b4332',
  label: 'Grossiste',
  icon: 'bi-building',
  badge: 'GSS',
  onlyRetail: false,
  marketplaceTitle: 'Marketplace B2B — Tous les Lots Disponibles',
  emptyMessage: 'Aucun lot agricole n\'est actuellement disponible sur la marketplace.',
  bidButtonLabel: 'Soumettre une offre d\'achat',
};

interface Props {
  user: any;
  onLogout: () => void;
  lots: any[];
  onRefresh: () => void;
}

const GrossisteIndex: React.FC<Props> = (props) => (
  <AcheteurPage user={props.user} onLogout={props.onLogout} lots={props.lots} onRefresh={props.onRefresh} config={config} />
);

export default GrossisteIndex;
