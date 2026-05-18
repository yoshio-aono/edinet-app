const API_KEY = '2d3eed3dab87486fb446fa17592e2d8e';
const BASE_URL = 'https://disclosure.edinet-fsa.go.jp/api/v2/documents.json';
const BATCH_SIZE = 8;

function getWeekdays(days) {
  const dates = [];
  const today = new Date();
  for (let i = 1; dates.length < days; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    if (d.getDay() !== 0 && d.getDay() !== 6) {
      dates.push(d.toISOString().split('T')[0]);
    }
    if (i > days * 2) break; // 無限ループ防止
  }
  return dates;
}

async function fetchDate(date, secCode) {
  const url = `${BASE_URL}?date=${date}&type=2&Subscription-Key=${API_KEY}`;
  const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
  if (!res.ok) return [];
  const data = await res.json();
  if (!data.results) return [];
  return data.results.filter(doc => doc.secCode && doc.secCode.startsWith(secCode));
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const { secCode, days = '30' } = req.query;

  if (!secCode || !/^\d{4}$/.test(secCode)) {
    return res.status(400).json({ error: '4桁の証券コードが必要です' });
  }

  const numDays = Math.min(Math.max(parseInt(days) || 30, 1), 90);
  const dates = getWeekdays(numDays);
  const results = [];

  for (let i = 0; i < dates.length; i += BATCH_SIZE) {
    const batch = dates.slice(i, i + BATCH_SIZE);
    const batchResults = await Promise.all(batch.map(d => fetchDate(d, secCode).catch(() => [])));
    batchResults.forEach(docs => results.push(...docs));
  }

  results.sort((a, b) => (b.submitDateTime || '').localeCompare(a.submitDateTime || ''));

  res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=3600');
  return res.status(200).json({ results, total: results.length });
}
