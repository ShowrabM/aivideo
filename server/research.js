// Europe PMC: ফ্রি, key লাগে না, আসল গবেষণাপত্রের সারাংশ দেয়।
const strip = (s) => (s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
export async function findPapers(queries) {
  const found = new Map();
  let ok = 0;
  for (const q of queries.slice(0, 4)) {
    const u = new URL('https://www.ebi.ac.uk/europepmc/webservices/rest/search');
    u.search = new URLSearchParams({query: `(${q}) AND HAS_ABSTRACT:y`, format: 'json', resultType: 'core', pageSize: '5'});
    try {
      const r = await fetch(u, {signal: AbortSignal.timeout(30000)});
      if (!r.ok) continue;
      ok++;
      for (const x of (await r.json()).resultList?.result || []) {
        const key = x.doi || `${x.source}/${x.id}`;
        if (!found.has(key) && x.abstractText) found.set(key, {
          title: strip(x.title), year: x.pubYear, journal: x.journalInfo?.journal?.title || '',
          url: x.doi ? `https://doi.org/${x.doi}` : `https://europepmc.org/article/${x.source}/${x.id}`, text: strip(x.abstractText).slice(0, 1800),
        });
      }
    } catch { /* একটা খোঁজ ব্যর্থ হলে বাকিগুলো চলবে */ }
  }
  if (!ok) throw new Error('গবেষণার ডেটাবেসে সংযোগ হয়নি। ইন্টারনেট দেখে আবার চেষ্টা দিন।');
  return [...found.values()].slice(0, 12).map((s, i) => ({id: `S${i + 1}`, ...s}));
}
