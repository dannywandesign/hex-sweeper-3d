export const TROLL_COOLDOWN_MS = 10000;

export const TROLL_OPTIONS = [
  {
    id: 'spin',
    icon: '🌪️',
    name: 'Camera Spin',
    desc: 'Spins their 3D camera around the board for 5s.',
    durationSec: 5,
  },
  {
    id: 'flip',
    icon: '🙃',
    name: 'Upside Down',
    desc: 'Flips their view 180° upside down for 6s.',
    durationSec: 6,
  },
  {
    id: 'fog',
    icon: '🌫️',
    name: 'Mystery Fog',
    desc: 'Drops thick glowing mist over their screen for 5s.',
    durationSec: 5,
  },
  {
    id: 'popups',
    icon: '🎈',
    name: 'Pop-Up Spam',
    desc: 'Spawns 5 goofy pop-ups to swat away (auto-clears in 7s).',
    durationSec: 7,
  },
  {
    id: 'disco',
    icon: '🪩',
    name: 'Disco Quake',
    desc: 'Party strobe lights + shaky camera for 5.5s.',
    durationSec: 5.5,
  },
  {
    id: 'slowmo',
    icon: '🐌',
    name: 'Slow-Mo Jumps',
    desc: 'Turns their jumps into floaty slow-motion for 7s.',
    durationSec: 7,
  },
];

export function getTrollById(trollId) {
  return TROLL_OPTIONS.find((t) => t.id === trollId) || null;
}

/**
 * Resolves how a selected troll should be targeted based on the list of OTHER players in the race:
 * - 0 other players -> { mode: 'none' }
 * - 1 other player (2 players total) -> { mode: 'direct', target: opponents[0] }
 * - 2+ other players (3+ players total) -> { mode: 'pick', targets: opponents }
 */
export function resolveTrollTarget(opponents) {
  if (!Array.isArray(opponents) || opponents.length === 0) {
    return { mode: 'none', target: null, targets: [] };
  }
  if (opponents.length === 1) {
    return { mode: 'direct', target: opponents[0], targets: opponents };
  }
  return { mode: 'pick', target: null, targets: opponents };
}

export const TROLL_POPUP_MESSAGES = [
  { title: '⚠ FREE BOMB RADAR?', body: 'Just kidding! Keep clicking carefully.' },
  { title: '👀 PEEK-A-BOO!', body: 'Your rival says hi from across the maze.' },
  { title: '🐝 HONEYCOMB ALERT', body: '100% certified fake bee warning!' },
  { title: '💻 UPDATING HEXAGONS...', body: 'Progress: 99% (never finishing)' },
  { title: '🎉 CONGRATULATIONS!', body: 'You won 0 free bomb flags!' },
];

/**
 * Checks whether EVERY player currently in a multiplayer room has voted to rematch.
 * Works for 2, 3, 4, 5, or 6 players.
 */
export function checkRematchConsensus(allPlayerIds, votedIds) {
  const unique = [...new Set(allPlayerIds || [])].filter(Boolean);
  if (unique.length < 2) {
    return { ready: false, votedCount: 0, totalCount: unique.length };
  }
  const votedSet = votedIds instanceof Set ? votedIds : new Set(votedIds || []);
  let votedCount = 0;
  for (const id of unique) {
    if (votedSet.has(id)) votedCount++;
  }
  return {
    ready: votedCount === unique.length,
    votedCount,
    totalCount: unique.length,
  };
}
