import { SceneDifficulty, SceneId } from '../types';

export interface AdventureChapter {
  chapter: number;
  sceneId: SceneId;
  realmName: string;
  title: string;
  difficulty: SceneDifficulty;
  relicName: string;
  relicHex: string;
  estimatedMinutes: string;
  storyOpening: string;
  storyCompletion: string;
  /** Position in percent coordinates (0..100) on the winding expedition cartography map */
  mapCoords: { x: number; y: number };
}

export const ADVENTURE_META = {
  title: 'The Prism Compass Chronicle',
  subtitle:
    'Restore six lost pigments across dawn harbors, desert sands, sky citadels, sunken arches, and aurora peaks to reawaken the World Atlas.',
};

export const ADVENTURE_CHAPTERS: AdventureChapter[] = [
  {
    chapter: 1,
    sceneId: 'adv-ch1-harbor',
    realmName: 'The Dawn Coast',
    title: 'Whispering Lantern Harbor',
    difficulty: 'Easy',
    relicName: 'Harbor Lantern Amber',
    relicHex: '#E09F3E',
    estimatedMinutes: '6 min',
    storyOpening:
      'Before the Great Eclipse drained color from the atlas, every voyage began beneath the lanterns of Whispering Harbor. Bring back the warm glow along the quay and the lighthouse will point you across the dunes.',
    storyCompletion:
      'The beacon ignites in golden amber, sweeping away the morning fog. Beneath the headland bell, a brass compass needle swings unmistakably toward the eastern sands.',
    mapCoords: { x: 11, y: 69 },
  },
  {
    chapter: 2,
    sceneId: 'adv-ch2-oasis',
    realmName: 'The Amber Sands',
    title: 'Sunlit Caravan Oasis',
    difficulty: 'Medium',
    relicName: 'Oasis Aquamarine',
    relicHex: '#2FA6A6',
    estimatedMinutes: '9 min',
    storyOpening:
      'Following the compass needle past endless dunes, you discover a quiet caravan sanctuary whose reflecting pools have gone pale. Awaken the turquoise water and silk market canopies to earn the merchants’ map.',
    storyCompletion:
      'Ripples of aquamarine bloom beneath both sandstone bridges. Grateful travelers unroll a cedar scroll marking a hidden waterfall valley high above the clouds.',
    mapCoords: { x: 28, y: 31 },
  },
  {
    chapter: 3,
    sceneId: 'adv-ch3-bamboo',
    realmName: 'The Cloud Highlands',
    title: 'Jade Bamboo Mist Valley',
    difficulty: 'Medium',
    relicName: 'Jade Mist Viridian',
    relicHex: '#2A7F62',
    estimatedMinutes: '11 min',
    storyOpening:
      'A winding stone stair climbs through drifting morning fog into a quiet valley of bamboo and koi terraces. Restore the vermilion bridge and emerald groves to rouse the sleeping pagoda chime.',
    storyCompletion:
      'A single warm bell rings out over the waterfall, parting the clouds above the peak. There—suspended in sunset gold—waits the soaring Clockwork Observatory.',
    mapCoords: { x: 46, y: 67 },
  },
  {
    chapter: 4,
    sceneId: 'adv-ch4-observatory',
    realmName: 'The Sunward Spire',
    title: 'Clockwork Sky Observatory',
    difficulty: 'Challenging',
    relicName: 'Celestial Brass Gold',
    relicHex: '#D99B26',
    estimatedMinutes: '14 min',
    storyOpening:
      'Aboard gentle currents above the cloud sea floats a grand glasshouse citadel built to chart forgotten stars. Repaint the giant brass astrolabe and sapphire domes to align the celestial beam.',
    storyCompletion:
      'The great golden rings turn once more, casting a crisp sapphire ray straight down into the open sea—illuminating an ancient cathedral submerged beneath the waves.',
    mapCoords: { x: 63, y: 27 },
  },
  {
    chapter: 5,
    sceneId: 'adv-ch5-cathedral',
    realmName: 'The Deep Nave',
    title: 'Sunken Coral Cathedral',
    difficulty: 'Hard',
    relicName: 'Sea-Glass Sapphire',
    relicHex: '#2B629E',
    estimatedMinutes: '17 min',
    storyOpening:
      'Descending through sun-pierced sapphire currents, you glide beneath coral-draped gothic arches toward a vast stained sea-glass rose window. Restore its luminous panes to summon the final light.',
    storyCompletion:
      'Every shard of sea glass blazes to life, painting dancing reflections across the pearl aisle. A graceful manta ray guides your ascent toward the frozen northern horizon.',
    mapCoords: { x: 78, y: 65 },
  },
  {
    chapter: 6,
    sceneId: 'adv-ch6-aurora',
    realmName: 'The Crown of Light',
    title: 'Sovereign Aurora Citadel',
    difficulty: 'Master',
    relicName: 'Aurora Prism Crown',
    relicHex: '#4ECDC4',
    estimatedMinutes: '22 min',
    storyOpening:
      'At the farthest edge of the atlas rises a crystalline citadel mirrored in glacial glass. With all five pigments gathered in your compass, crown the sky with emerald, rose, and violet aurora light.',
    storyCompletion:
      'The aurora unfurls across the entire night sky, spilling living color down every spire and across every ocean. The Prism Compass rests complete—the World Atlas is awake once more.',
    mapCoords: { x: 90, y: 31 },
  },
];
