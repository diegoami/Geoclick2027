import mapIndex from '../../../data/maps/index.json';
import { riverMapIndex } from './riverMaps';

export const mapTargetIndex = [...mapIndex, ...riverMapIndex];
