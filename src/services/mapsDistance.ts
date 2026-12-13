/**
 * Optional Google Maps Distance Matrix lookup when VITE_GOOGLE_MAPS_API_KEY is configured.
 * Returns road distance in kilometres (rounded to 1 decimal place), or null if unavailable.
 */
export function isMapsDistanceConfigured(): boolean {
  const key = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  return Boolean(key && key.trim().length > 10);
}

export async function fetchGoogleMapsDistanceKm(
  origin: string,
  destination: string
): Promise<number | null> {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  if (!apiKey || !origin.trim() || !destination.trim()) return null;

  try {
    // Use Google Maps Routes API / Distance Matrix via JSON endpoint if CORS allows
    const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'routes.distanceMeters',
      },
      body: JSON.stringify({
        origin: { address: `${origin}, Kolkata, India` },
        destination: { address: `${destination}, Kolkata, India` },
        travelMode: 'DRIVE',
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { routes?: Array<{ distanceMeters?: number }> };
    const meters = data.routes?.[0]?.distanceMeters;
    if (typeof meters === 'number' && meters > 0) {
      return Math.round((meters / 1000) * 10) / 10;
    }
    return null;
  } catch {
    return null;
  }
}
