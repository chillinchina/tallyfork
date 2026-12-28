import { configurationContract } from './configuration.js';
import { mountOrb } from './orb-drawing.js';
import { paint } from './artwork.js';

export function mountSatinOrb(host, options = {}) {
  return mountOrb(host, options, configurationContract, paint);
}
