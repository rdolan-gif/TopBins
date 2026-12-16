// Where everyone is: each pub you can start at is in a real UK town, and the League Two clubs
// (parodies) sit in their real towns. Scouts come from the clubs near your pub (DESIGN.md section 5).

export interface Place {
  town: string;
  lat: number;
  lon: number;
}

/** The pubs you can pick at the start of a career, each in its own town. The other pubs in your
 * Sunday league are that town's (every town has a Red Lion). */
export const PUB_TOWNS: Record<string, Place> = {
  'Red Lion': { town: 'Stroud', lat: 51.75, lon: -2.22 },
  'Gardeners Arms': { town: 'Norwich', lat: 52.63, lon: 1.3 },
  'Royal Oak': { town: 'Preston', lat: 53.76, lon: -2.7 },
  'White Hart': { town: 'Lincoln', lat: 53.23, lon: -0.54 },
  'Crown & Anchor': { town: 'Southend', lat: 51.54, lon: 0.71 },
  'Kings Head': { town: 'Bedford', lat: 52.14, lon: -0.47 },
  'The Plough': { town: 'Oxford', lat: 51.75, lon: -1.26 },
  'Black Horse': { town: 'Wigan', lat: 53.55, lon: -2.63 },
  'Rose & Crown': { town: 'Sheffield', lat: 53.38, lon: -1.47 },
  'The Swan': { town: 'Brighton', lat: 50.82, lon: -0.14 },
  'The Bell': { town: 'Stoke', lat: 53.0, lon: -2.18 },
  Wheatsheaf: { town: 'York', lat: 53.96, lon: -1.08 },
  'Fox & Hounds': { town: 'Carlisle', lat: 54.89, lon: -2.93 },
  'Queens Head': { town: 'Maidstone', lat: 51.27, lon: 0.52 },
  'Coach & Horses': { town: 'Chester', lat: 53.19, lon: -2.89 },
  'The Railway': { town: 'Cardiff', lat: 51.48, lon: -3.18 },
  'Nags Head': { town: 'Derby', lat: 52.92, lon: -1.48 },
  'The Anchor': { town: 'Liverpool', lat: 53.41, lon: -2.98 },
  'Cricketers Arms': { town: 'Worcester', lat: 52.19, lon: -2.22 },
  'Golden Lion': { town: 'Ipswich', lat: 52.06, lon: 1.15 },
};

/** League Two clubs' home towns. */
export const CLUB_TOWNS: Record<string, Place> = {
  'Accrington Stanley Who?': { town: 'Accrington', lat: 53.75, lon: -2.36 },
  'Barnet Fair': { town: 'Barnet', lat: 51.65, lon: -0.2 },
  'Wheelbarrow AFC': { town: 'Barrow', lat: 54.11, lon: -3.23 },
  'Bristol Rollovers': { town: 'Bristol', lat: 51.45, lon: -2.59 },
  'Bromley Broccoli': { town: 'Bromley', lat: 51.4, lon: 0.01 },
  'Cambridge Untidy': { town: 'Cambridge', lat: 52.21, lon: 0.12 },
  'Cheltenham Twee': { town: 'Cheltenham', lat: 51.9, lon: -2.08 },
  'Chesterfield Spireless': { town: 'Chesterfield', lat: 53.24, lon: -1.42 },
  'Coldchester United': { town: 'Colchester', lat: 51.89, lon: 0.9 },
  'Creepy Crawley Town': { town: 'Crawley', lat: 51.11, lon: -0.19 },
  'Crewe Alexandrama': { town: 'Crewe', lat: 53.1, lon: -2.44 },
  'Fleetwood Mac Town': { town: 'Fleetwood', lat: 53.92, lon: -3.01 },
  Grillingham: { town: 'Gillingham', lat: 51.39, lon: 0.55 },
  'Grimsby Frown': { town: 'Grimsby', lat: 53.57, lon: -0.08 },
  'Harrowgate Town': { town: 'Harrogate', lat: 53.99, lon: -1.54 },
  'MK Cons': { town: 'Milton Keynes', lat: 52.04, lon: -0.76 },
  'Newport Countless': { town: 'Newport', lat: 51.58, lon: -3.0 },
  'Notts Bounty': { town: 'Nottingham', lat: 52.95, lon: -1.15 },
  'Oldham Arthritic': { town: 'Oldham', lat: 53.54, lon: -2.12 },
  'Salford Celebrity': { town: 'Salford', lat: 53.48, lon: -2.29 },
  'Shrewdsbury Town': { town: 'Shrewsbury', lat: 52.71, lon: -2.75 },
  'Swindlin Town': { town: 'Swindon', lat: 51.56, lon: -1.78 },
  'Tranmere Ravers': { town: 'Birkenhead', lat: 53.39, lon: -3.02 },
  Walsalsa: { town: 'Walsall', lat: 52.59, lon: -1.98 },
};

/** Great-circle distance in miles. */
export function miles(a: Place, b: Place) {
  const R = 3959;
  const r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r;
  const dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const pubTown = (pub: string) => PUB_TOWNS[pub]?.town ?? null;

/** The clubs nearest a pub, closest first (only those we know the town of). */
export function nearestClubs(pub: string, clubs: string[], n: number): { club: string; miles: number }[] {
  const at = PUB_TOWNS[pub];
  if (!at) return [];
  return clubs
    .filter((c) => CLUB_TOWNS[c])
    .map((club) => ({ club, miles: Math.round(miles(at, CLUB_TOWNS[club])) }))
    .sort((a, b) => a.miles - b.miles)
    .slice(0, n);
}
