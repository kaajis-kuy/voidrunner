// Voidrunner — Salvage Run: every tuning number lives here, in one place.
// Units: pixels, seconds. The world is a star map centred on (0, 0); the home
// station sits at the centre and the planets spread out in rings around it.
export const CFG = {
  // Canvas the game draws into (the page fixes the canvas at this size).
  viewWidth: 1280,
  viewHeight: 800,

  // Fixed timestep: the same feel on every frame rate.
  step: 1 / 60,

  // World bounds (half-extents; the camera clamps to these).
  worldHalfWidth: 2200,
  worldHalfHeight: 1700,

  // Ship.
  shipRadius: 14,
  thrustAccel: 170, // px/s^2 at a full tank; lighter (emptier) ships accelerate more
  lightShipBonus: 0.6, // extra accel fraction when the tank is empty
  maxSpeed: 280,
  drag: 0.12, // per second, gentle; drift stays visible
  turnSnap: 10, // how fast the nose follows the thrust direction

  // Resources.
  fuelMax: 100,
  fuelThrustPerSec: 2.0, // full thrust
  fuelIdlePerSec: 0.0,
  oxygenMax: 100,
  oxygenDrainPerSec: 0.35, // ~285 s of air from a full tank
  artifactsToWin: 5,

  // Harvesting: drift close and slow next to a planet to salvage it.
  harvestRadiusPad: 46, // beyond the planet's own radius
  harvestMaxSpeed: 70,
  harvestSeconds: 1.1,

  // Scan.
  scanRange: 520,
  scanCooldownSec: 4,

  // Gravity: a light well around each planet, strong enough to bend a pass.
  gravityStrength: 26000, // accel = strength / dist^2, capped below
  gravityMaxAccel: 55,
  gravityRadius: 380,

  // Collision with a planet: bounce, don't die. A hard hit costs a little fuel.
  bounceRestitution: 0.45,
  hardHitSpeed: 150,
  hardHitFuelCost: 4,

  // Stranded: out of fuel with nowhere to refuel.
  strandedGraceSec: 8,

  // Upgrades sold at the station (alloy is the currency).
  upgrades: [
    { key: '1', id: 'tank', name: 'TANGKI BESAR', desc: '+50 fuel maks', cost: 20 },
    { key: '2', id: 'scan', name: 'SCAN JAUH', desc: '+60% jangkauan scan', cost: 15 },
    { key: '3', id: 'engine', name: 'MESIN HEMAT', desc: '-35% pemakaian fuel', cost: 25 },
  ],

  // Planet harvest yields.
  yields: {
    gas: { fuel: 45 },
    ice: { oxygen: 100 },
    rock: { alloy: 18 },
    lava: { artifact: 1 },
    desert: { alloy: 10 },
    toxic: { alloy: 12 },
    ocean: { oxygen: 40, alloy: 6 },
  },
};

// Planet types: what the map shows, and what each one is worth.
// Colour and shape are the readable signal; the label confirms it.
export const PLANET_TYPES = {
  gas: { label: 'Gas Giant', sub: 'FUEL MELIMPAH', color: '#e8a54b', ring: true },
  ice: { label: 'Es', sub: 'OKSIGEN', color: '#9fd8ff', ring: false },
  rock: { label: 'Berbatu', sub: 'ALLOY', color: '#b08968', ring: false },
  lava: { label: 'Lava', sub: 'ARTEFAK LANGKA', color: '#ff5a2a', ring: false },
  desert: { label: 'Gurun', sub: 'ALLOY', color: '#d9c27a', ring: false },
  toxic: { label: 'Beracun', sub: 'ALLOY', color: '#8fe06a', ring: false },
  ocean: { label: 'Samudra', sub: 'OKSIGEN + ALLOY', color: '#3f8cff', ring: false },
};

// How the rings of the map are stocked. Ring 1 is a gentle start near the
// station; ring 3, far out, holds the lava worlds with the artefacts.
export const RING_PLANETS = [
  ['rock', 'ice', 'gas', 'desert'],
  ['gas', 'ocean', 'rock', 'toxic', 'ice'],
  ['lava', 'lava', 'desert', 'lava', 'lava', 'ocean', 'lava'],
];

// Fictional names for the map (invented, not borrowed from any game).
export const PLANET_NAMES = [
  'Veyra', 'Talos', 'Nyx', 'Korvath', 'Ilyss', 'Durn', 'Sable', 'Ostran',
  'Mirell', 'Keth', 'Zorath', 'Pell', 'Voss', 'Haldor', 'Ryn', 'Obek',
];
