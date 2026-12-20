/** data/interior.json, parsed + validated once at load (shared by the exterior's chimney trip and the interior). */
import { parseInterior } from './interiorConfig';
import interiorJson from '../data/interior.json';

export const INTERIOR = parseInterior(interiorJson);
