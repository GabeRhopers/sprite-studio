/* Central Sprite Studio: one entry per game. Adding a game = adding an entry here,
   a frameworks/<id>.json file and (optionally) starter drawings in seeds/<id>/.
   key: browser storage name. It matches the game's own studio, so on the same web address
   (gaberhopers.github.io) the game sees the drawings right away. */
// cartoonSize: the canvas of a new drawing in Cartoon Studio (cartoon.html).
window.STUDIO_GAMES = {
  ce: {
    name: 'Creature Evolution',
    key: 'spritestudio',
    size: [48, 24], cartoonSize: [480, 320],
    poses: ['idle', 'move', 'attack', 'damage', 'celebrate'],
    tryPoses: ['idle', 'move'],
    markers: true, jaws: true, newSkin: true,
    home: 'croc-adult',
    play: 'https://gaberhopers.github.io/creature-evolution/',
    liveTry: { host: 'gaberhopers.github.io', url: '/creature-evolution/?try={id}&pose={pose}' },
    seeds: { 'croc-hatchling': 5, 'croc-juvenile': 3, 'croc-adult': 3,
  'fish-blue_tang': 3, 'fish-reef_snapper': 3, 'fish-red_grouper': 3, 'fish-grey_shark': 3,
  'mosa-hatchling': 5, 'mosa-juvenile': 3, 'mosa-adult': 3,
  'white_shark-hatchling': 5, 'white_shark-juvenile': 3, 'white_shark-adult': 3,
  'fang-hatchling': 6, 'fang-juvenile': 4, 'fang-adult': 4,
  'elder_croc-hatchling': 6, 'elder_croc-juvenile': 4, 'elder_croc-adult': 4,
  'spino-hatchling': 6, 'spino-juvenile': 6, 'spino-adult': 6,
  'raptor-hatchling': 5, 'raptor-juvenile': 3, 'raptor-adult': 3,
  'crab-checkpoint': 3, 'fish-lionfish': 3, 'fish-moray_eel': 3, 'fish-barracuda': 3,
  'fish-archerfish': 3, 'fish-polar_cod': 3, 'fish-anglerfish': 3, 'fish-bull_shark': 3, 'fish-leopard_seal': 3,
  'fish-great_white': 3, 'fish-sperm_whale': 3,
  'beast-box_jelly': 3, 'beast-sea_snake': 3, 'beast-giant_octopus': 3, 'beast-giant_squid': 3, 'beast-orca': 3,
  'fish-lanternfish': 3, 'fish-viperfish': 3, 'beast-gulper_eel': 3, 'beast-vampire_squid': 3, 'beast-electric_eel': 3,
  'fish-flying_fish': 3, 'fish-sargassum_fish': 3, 'fish-mahi_mahi': 3, 'fish-yellowfin_tuna': 3, 'fish-sailfish': 3, 'beast-green_turtle': 3, 'beast-man_o_war': 3,
  'beast-fisher_ape': 3, 'fish-garibaldi': 3, 'fish-sheephead': 3, 'beast-sea_urchin': 3, 'beast-sea_otter': 3, 'beast-sea_lion': 3 },
    stamps: ['2026-11-21T08:45:00.000Z', '2026-11-21T09:30:00.000Z', '2026-11-21T11:30:00.000Z', '2026-11-21T12:00:00.000Z'],
  },
  jv: {
    name: 'JurassicVania',
    key: 'zmstudio',
    size: [32, 32], cartoonSize: [480, 288],
    poses: ['idle', 'run', 'jump', 'fall', 'bite', 'claw', 'hurt', 'dash'],
    tryPoses: ['idle', 'run'],
    markers: true,
    home: 'raptor',
    play: 'https://claude.ai/artifact/EW2M9oD2BoGG2jh1PCcceN',
    seeds: { 'raptor': 1 },
    stamps: ['2026-12-01T12:00:00.000Z'],
  },
  sb: {
    name: "Season's Battle",
    key: 'sbstudio',
    size: [16, 16], cartoonSize: [256, 256],
    poses: ['card'],
    tryPoses: ['card'],
    markers: false,
    seeds: {}, stamps: [],
  },
  gm: {
    // Rhopers Game Maker (GabeRhopers/CODEX). Poses are the game's character states; a painted hero is 48x48
    // and up to 4 frames a state. The game reads the exported sheet with "Import from Sprite Studio".
    name: 'Rhopers Game Maker',
    key: 'gmstudio',
    size: [48, 48], cartoonSize: [480, 480],
    poses: ['idle', 'walk', 'jump', 'swim', 'cast', 'win', 'lose'],
    tryPoses: ['idle', 'walk'],
    markers: false,
    seeds: {}, stamps: [],
  },
  as: {
    // Ashes (Godot 4.7 + MetSys metroidvania). Same hero as the game's art/hero_px: 48x42, feet on the bottom row,
    // anchor (24, 42). Frame names match the game's hero.json, except jump/fall: the game calls them jump_up/jump_fall.
    name: 'Ashes',
    key: 'asstudio',
    size: [48, 42], cartoonSize: [438, 387],
    // R22: the ledge hang and climb, the wall slide, the landing and the dash (Ashes v0.9.6 to v0.9.8).
    // R29 (Ashes v0.13.0): up and down slashes and the turn; the starter "Ash" is the game's own hero, all 52 frames.
    poses: ['idle', 'run', 'jump', 'fall', 'attack', 'attack_up', 'attack_down', 'hurt', 'cheer', 'die', 'hang', 'climb',
      'wall', 'land', 'dash', 'turn'],
    tryPoses: ['idle', 'run'],
    slots: 8,          // frames per pose (the run has 8)
    // R30: Use in game copies the drawing; Ashes takes it back in Settings (works on an iPad, no files).
    play: 'https://claude.ai/artifact/8S69fe7VzRUb3Z63Azdykn',
    pasteInto: 'Settings, Paste Ash from the studio',
    markers: false,
    seeds: { 'ash': 1 }, stamps: ['2026-12-17T12:00:00.000Z'],
  },
  my: {
    name: 'My own sprites',
    key: 'mystudio',
    size: [48, 32], cartoonSize: [512, 512],
    poses: ['idle', 'move', 'attack', 'hurt'],
    tryPoses: [],
    markers: false,
    seeds: {}, stamps: [],
  },
};
