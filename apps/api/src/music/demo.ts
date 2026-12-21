import { sampleSchema, type SampleName } from '@resonate/shared';
import { DirectProvider, rankWeight, type Credential } from './provider';

const catalog: Record<SampleName, { genres: string[]; artists: string[]; tracks: string[] }> = {
  indie: {
    genres: ['Indie rock', 'Dream pop', 'Folk'],
    artists: [
      'Low Lantern',
      'The Paper Coast',
      'June Circuit',
      'Soft Pines',
      'Hollow Cinema',
      'North Window',
      'Static Lilac',
      'Velvet Ferry',
    ],
    tracks: [
      'Borrowed Blue',
      'Night Bus',
      'Houseplants',
      'The Second Exit',
      'Velvet Rain',
      'Sunday Signal',
      'Basement Film',
      'Smoke on Glass',
      'Letters in June',
      'Broken Radio',
      'Pacific Static',
      'Empty Rooms',
      'Bloom Slowly',
      'Paper Satellites',
      'Outro at Dawn',
      'Last Train Home',
    ],
  },
  kpop: {
    genres: ['K-pop', 'Synth-pop', 'Dance pop'],
    artists: [
      'Peach Transit',
      'NEON HEYA',
      'Luna Shift',
      'Dayglow Seven',
      'Orbit Bloom',
      'Pixel Heart',
      'Studio Miso',
      'Gloss Line',
    ],
    tracks: [
      'Laser Lemon',
      'Rose Quartz',
      'Lucky Signal',
      'Arcade Crush',
      'Seoul Afterglow',
      'Bubble Step',
      'Half Past Neon',
      'Gravity Hearts',
      'Midnight Pockets',
      'Velvet Punch',
      'Glass Hearts',
      'Sugar Radar',
      'Blue Station',
      'Tiny Fireworks',
      'Mirrored Moon',
      'Taxi Dance',
    ],
  },
  hiphop: {
    genres: ['Hip-hop', 'Jazz rap', 'Boom bap'],
    artists: [
      'Corner Tape',
      'Milo Verse',
      'Pocket Rhythm',
      'South of Fifth',
      'Park Bench Poets',
      'Side Street Saints',
      'Night Shift Union',
      'Alto Quarter',
    ],
    tracks: [
      'Front Porch',
      'Bodega Receipt',
      'Loose Change',
      'Rooftop Loop',
      'Sax at 2AM',
      'Seven Blocks',
      'Tile Floor',
      'Fresh Press',
      'Twenty Bar Walk',
      'Analog Voice',
      'Corner Store Sky',
      'Side B Gospel',
      'Southbound',
      'Raincheck',
      'Loose Leaf',
      'Backbeat Ledger',
    ],
  },
  classical: {
    genres: ['Modern classical', 'Chamber music', 'Ambient'],
    artists: [
      'Iris Quartet',
      'Tess Vale',
      'Novella Ensemble',
      'Clare Basin',
      'Three Bells',
      'Piano Atlas',
      'The Glass Cello',
      'White Room Ensemble',
    ],
    tracks: [
      'First Light',
      'An Empty Hall',
      'Duet for Rain',
      'Unheld Note',
      'Stone Garden',
      'Ten Steps',
      'Open Score',
      'Reeding Room',
      'Quiet Arch',
      'The Orchard Suite',
      'Waltz for Glass',
      'Courtyard',
      'Winter Concerto',
      'Coda in Blue',
      'Air Between',
      'Northbound Etude',
    ],
  },
  bollywood: {
    genres: ['Bollywood', 'Filmi', 'Indian pop'],
    artists: [
      'Chand Studio',
      'Mitti Orchestra',
      'Sona Raag',
      'Monsoon Chorus',
      'Blue Mehfil',
      'Do Gali',
      'City Jhumka',
      'Nadi Records',
    ],
    tracks: [
      'Saawan Signal',
      'Raat Ki Rail',
      'Dil Ka Shehar',
      'Mitti Ke Rang',
      'Chai on the Roof',
      'Khidki',
      'Pehli Baarish',
      'Gali No. 5',
      'Mehfil at Midnight',
      'Satrangi Saaz',
      'Aankhon Mein June',
      'Dil Dhoondhe',
      'Baarish Wali Shaam',
      'Nadi Se Noor',
      'Hawa Ka Geet',
      'Chand Ka Khat',
    ],
  },
  metal: {
    genres: ['Metal', 'Progressive metal', 'Doom'],
    artists: [
      'Furnace Shore',
      'Iron Comet',
      'Citadel Engine',
      'Rift Burial',
      'Wolf Static',
      'The Ash Hours',
      'Molten Chapter',
      'Obsidian Signal',
    ],
    tracks: [
      'Ten Ton Sky',
      'Relic of Salt',
      'Blistered Orbit',
      'Honey and Iron',
      'The Fallen Gate',
      'Red Crown',
      'Unquiet Earth',
      'Long Black Coil',
      'Furnace Dawn',
      'The Fifth Monolith',
      'Glass Dagger',
      'Carbon Winter',
      'Axe of Tide',
      'Zero Sun',
      'Colossus Sleep',
      'Ember Tongue',
    ],
  },
  electronic: {
    genres: ['Electronic', 'Deep house', 'Minimal techno'],
    artists: [
      'Tape Meridian',
      'Cloud Relay',
      'Midnight Dial',
      'Signal Pool',
      'Dusk Operator',
      'Low Phase',
      'Kinetic Bloom',
      'Night Circuit',
    ],
    tracks: [
      'Soft Voltage',
      'Helix at Dawn',
      'Modulate',
      'After Hours Key',
      'Pale Pulse',
      'Capacitor',
      'Space Between Steps',
      'Zero Crossing',
      'Aerial Grid',
      'Phase Shift',
      'Second Floor Static',
      'Binary Skylight',
      'Night Pier',
      'Drift Channel',
      'Pink Noise',
      'Shore Oscillator',
    ],
  },
  soul: {
    genres: ['Soul', 'Neo-soul', 'Contemporary R&B'],
    artists: [
      'Amber Harbor',
      'Satin Orchard',
      'Golden Avenue',
      'Ruby Pocket',
      'Faye Copper',
      'Evening Rose',
      'Honey Freight',
      'Silk Letters',
    ],
    tracks: [
      'Late Checkout',
      'Warm Receiver',
      'Sunday Citrus',
      'Peachlight',
      'Hold That Note',
      'Back Seat Radio',
      'Gold Thread',
      'Blue Satin',
      'Ten Thousand Mornings',
      'Moon in the Window',
      'Bitter Sugar',
      'Rosewater',
      'A Slow Turn',
      'House Keys',
      'Orchard Lights',
      'Call After Nine',
    ],
  },
};

export class SampleMusicProvider extends DirectProvider {
  constructor(readonly name: 'DEMO' | 'APPLE') {
    super();
  }

  private selection(credential: Credential) {
    const key = sampleSchema.parse(credential.source);
    return { key, ...catalog[key] };
  }

  async fetchTopArtists(credential: Credential) {
    const data = this.selection(credential);
    return data.artists.map((name, index) => ({
      name,
      genres: data.genres.slice(0, (index % 3) + 1),
      weight: rankWeight(index),
      popularity: 25 + ((index * 13) % 72),
    }));
  }

  async fetchTopTracks(credential: Credential) {
    const { tracks, artists } = this.selection(credential);
    return tracks.flatMap((title, index) => {
      const artist = artists[index % artists.length];
      return artist ? [{ title, artist, weight: rankWeight(index) }] : [];
    });
  }

  async fetchLikedTracks(credential: Credential) {
    return (await this.fetchTopTracks(credential)).slice(3, 11);
  }

  async fetchPlaylists(credential: Credential) {
    const { key, genres } = this.selection(credential);
    return [
      {
        id: key + '-rotation',
        title: `${genres[0]} rotation`,
        tracks: (await this.fetchTopTracks(credential)).slice(1, 10),
      },
    ];
  }
}
