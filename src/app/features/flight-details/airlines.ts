export interface Airline {
  name: string;
  /** IATA designator, shown to help travelers match their itinerary. */
  code: string;
}

/**
 * Common carriers serving U.S. vacation destinations. Static on purpose: no paid airline API is
 * needed, and travelers can always type an airline that is not listed.
 */
export const AIRLINES: readonly Airline[] = [
  { name: 'Aer Lingus', code: 'EI' },
  { name: 'Aeroméxico', code: 'AM' },
  { name: 'Air Canada', code: 'AC' },
  { name: 'Air France', code: 'AF' },
  { name: 'Air India', code: 'AI' },
  { name: 'Air New Zealand', code: 'NZ' },
  { name: 'Alaska Airlines', code: 'AS' },
  { name: 'All Nippon Airways', code: 'NH' },
  { name: 'Allegiant Air', code: 'G4' },
  { name: 'American Airlines', code: 'AA' },
  { name: 'Avelo Airlines', code: 'XP' },
  { name: 'Avianca', code: 'AV' },
  { name: 'Bahamasair', code: 'UP' },
  { name: 'Breeze Airways', code: 'MX' },
  { name: 'British Airways', code: 'BA' },
  { name: 'Caribbean Airlines', code: 'BW' },
  { name: 'Cathay Pacific', code: 'CX' },
  { name: 'Cayman Airways', code: 'KX' },
  { name: 'Condor', code: 'DE' },
  { name: 'Copa Airlines', code: 'CM' },
  { name: 'Delta Air Lines', code: 'DL' },
  { name: 'Edelweiss Air', code: 'WK' },
  { name: 'Emirates', code: 'EK' },
  { name: 'Etihad Airways', code: 'EY' },
  { name: 'Frontier Airlines', code: 'F9' },
  { name: 'Hawaiian Airlines', code: 'HA' },
  { name: 'Iberia', code: 'IB' },
  { name: 'Icelandair', code: 'FI' },
  { name: 'Japan Airlines', code: 'JL' },
  { name: 'JetBlue', code: 'B6' },
  { name: 'KLM Royal Dutch Airlines', code: 'KL' },
  { name: 'Korean Air', code: 'KE' },
  { name: 'LATAM Airlines', code: 'LA' },
  { name: 'Lufthansa', code: 'LH' },
  { name: 'Porter Airlines', code: 'PD' },
  { name: 'Qantas', code: 'QF' },
  { name: 'Qatar Airways', code: 'QR' },
  { name: 'Singapore Airlines', code: 'SQ' },
  { name: 'Southwest Airlines', code: 'WN' },
  { name: 'Spirit Airlines', code: 'NK' },
  { name: 'Sun Country Airlines', code: 'SY' },
  { name: 'Swiss International Air Lines', code: 'LX' },
  { name: 'TAP Air Portugal', code: 'TP' },
  { name: 'Turkish Airlines', code: 'TK' },
  { name: 'United Airlines', code: 'UA' },
  { name: 'Virgin Atlantic', code: 'VS' },
  { name: 'Viva Aerobus', code: 'VB' },
  { name: 'Volaris', code: 'Y4' },
  { name: 'WestJet', code: 'WS' },
];

const fold = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/**
 * Finds airlines by name or IATA code, ignoring case and accents. Ranking: exact code, name
 * prefix, word prefix, then substring — so "de" suggests Delta before "Condor".
 */
export function searchAirlines(
  query: string,
  limit?: number,
  airlines: readonly Airline[] = AIRLINES,
): Airline[] {
  const term = fold(query);
  if (!term) return airlines.slice(0, limit);

  const rank = (airline: Airline): number => {
    const name = fold(airline.name);
    if (fold(airline.code) === term) return 0;
    if (name.startsWith(term)) return 1;
    if (name.split(/\s+/).some((word) => word.startsWith(term))) return 2;
    if (name.includes(term)) return 3;
    return -1;
  };

  return airlines
    .map((airline) => ({ airline, score: rank(airline) }))
    .filter(({ score }) => score >= 0)
    .sort((a, b) => a.score - b.score || a.airline.name.localeCompare(b.airline.name))
    .slice(0, limit)
    .map(({ airline }) => airline);
}

/** Returns the canonical airline name when the text exactly matches a listed airline name. */
export function canonicalAirlineName(
  value: string,
  airlines: readonly Airline[] = AIRLINES,
): string | null {
  const term = fold(value);
  return airlines.find((airline) => fold(airline.name) === term)?.name ?? null;
}
