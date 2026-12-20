/** Every room template in data/rooms/*.json, parsed + validated at load. Add a file to add a template. */
import { parseRoom, type RoomTemplate } from '../../world/roomTemplate';

const FILES = import.meta.glob('../../data/rooms/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;

export const ROOMS: Record<string, RoomTemplate> = {};
for (const [path, raw] of Object.entries(FILES)) {
  const t = parseRoom(raw, `rooms/${path.split('/').pop()}`);
  if (ROOMS[t.id]) throw new Error(`Duplicate room template id "${t.id}" (${path})`);
  ROOMS[t.id] = t;
}
