import { orbContract } from './orb-contract.js';

export const configurationContract = orbContract({
  id: 'satin-orb',
  title: 'Satin Orb',
  period: 6,
  weight: 86,
  count: ['Pleats', 36, 20, 55],
});
export const { defaults, normalize } = configurationContract;
