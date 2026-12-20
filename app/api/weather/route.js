// Le nom de la variable dans Vercel est OPENWEATHERMAP_API_KEY : on accepte les deux.
const WEATHER_KEY = process.env.OPENWEATHERMAP_API_KEY || process.env.OPENWEATHER_API_KEY

export async function GET(request) {
  if (!WEATHER_KEY) return Response.json({ error: 'Clé météo manquante' }, { status: 503 });
  const { searchParams } = new URL(request.url);
  const city = (searchParams.get('city') || '').trim().slice(0, 80);
  if (!city) return Response.json({ error: 'Ville manquante' }, { status: 400 });
  const res = await fetch(
    `https://api.openweathermap.org/data/2.5/forecast?q=${encodeURIComponent(city)}&appid=${WEATHER_KEY}&units=metric&lang=fr&cnt=7`
  );
  const data = await res.json();
  return Response.json(data, { status: res.ok ? 200 : res.status });
}
