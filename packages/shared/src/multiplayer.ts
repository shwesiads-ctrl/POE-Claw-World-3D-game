// Use the same configuration on the client and authoritative replay server.
export const COMPETITIVE_CONFIG = {
  timeLimitSec: 25,
  gripForce: 1,
  gantrySpeed: 0.44,
  cableDamping: 2.4,
};

export const COMPETITIVE_MODES = ['ranked', 'multiplayer_quick', 'friend_challenge', 'tournament'] as const;
