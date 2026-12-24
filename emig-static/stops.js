// Station board logic: which running trains call at a stop, and when.
(function (root) {
  const DAY = 86400;
  const SLACK = 2 * 3600;
  const DEPARTED_WINDOW = 30 * 60;

  function fold(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  function stoptimesOf(entry) {
    const trip = entry && entry.emma && entry.emma.trip;
    return (trip && Array.isArray(trip.stoptimes)) ? trip.stoptimes : [];
  }

  function budapestNowSec(date) {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Budapest', hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit'
    }).formatToParts(date || new Date());
    const get = type => Number(parts.find(p => p.type === type).value);
    return get('hour') * 3600 + get('minute') * 60 + get('second');
  }

  // Stop times count from the trip's service day, so after midnight a trip
  // that started yesterday is still running on times above 24:00. Before
  // midnight, a trip about to start tomorrow already shows up as 00:18.
  function nowForTrip(stoptimes, nowSec) {
    const first = stoptimes[0].scheduledDeparture;
    const last = stoptimes[stoptimes.length - 1].realtimeArrival;
    if (nowSec < first - SLACK && nowSec + DAY <= last + SLACK) return nowSec + DAY;
    if (nowSec > last + SLACK && nowSec - DAY >= first - SLACK) return nowSec - DAY;
    return nowSec;
  }

  function stopBoard(entries, name, nowSec) {
    const board = { upcoming: [], departed: [], lat: null, lon: null };
    for (const entry of entries) {
      const stoptimes = stoptimesOf(entry);
      stoptimes.forEach((s, i) => {
        if (!s.stop || s.stop.name !== name) return;
        if (board.lat == null && s.stop.lat != null && s.stop.lon != null) {
          board.lat = s.stop.lat;
          board.lon = s.stop.lon;
        }
        const starts = i === 0;
        const ends = i === stoptimes.length - 1;
        const now = nowForTrip(stoptimes, nowSec);
        const expected = starts ? s.realtimeDeparture : s.realtimeArrival;
        const leaves = ends ? s.realtimeArrival : s.realtimeDeparture;
        const row = {
          key: entry.key,
          trip: entry.emma.trip,
          scheduled: starts ? s.scheduledDeparture : s.scheduledArrival,
          expected: expected,
          delayMin: Math.round(((starts ? s.departureDelay : s.arrivalDelay) || 0) / 60),
          track: s.stop.platformCode || '',
          role: starts ? 'start' : ends ? 'end' : '',
          atStation: !starts && !ends && expected <= now && leaves >= now,
          wait: expected - now,
          sinceLeft: now - leaves
        };
        if (row.sinceLeft <= 0) board.upcoming.push(row);
        else if (row.sinceLeft <= DEPARTED_WINDOW) board.departed.push(row);
      });
    }
    board.upcoming.sort((a, b) => a.wait - b.wait);
    board.departed.sort((a, b) => a.sinceLeft - b.sinceLeft);
    return board;
  }

  function stopNames(entries, query, limit) {
    const q = fold(query).trim();
    const names = new Set();
    for (const entry of entries) {
      for (const s of stoptimesOf(entry)) {
        if (s.stop && s.stop.name && !names.has(s.stop.name) && fold(s.stop.name).includes(q)) names.add(s.stop.name);
      }
    }
    const rank = n => fold(n).startsWith(q) ? 0 : 1;
    return [...names].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, 'hu')).slice(0, limit);
  }

  const KINDS = { villamos: ['TRAM', 'TRAMTRAIN'], tram: ['TRAM', 'TRAMTRAIN'], hev: ['SUBURBAN_RAILWAY'] };

  function routeOf(entry) {
    return (entry && entry.emma && entry.emma.trip && entry.emma.trip.route) || {};
  }

  // Trams keep the line in shortName. For HÉV and tram-trains that is only an
  // icon ('<span ...>&#440;</span>') and the line ('H5') is in longName.
  function lineOf(entry) {
    const route = routeOf(entry);
    const short = String(route.shortName || '').replace(/<[^>]*>|&#?\w+;/g, '').trim();
    const long = String(route.longName || '').trim();
    return short || (/^[A-Z]{0,2}\d+[A-Z]?$/i.test(long) ? long : '');
  }

  // Vehicles on the line a query names: '6', '6-os villamos', 'tram 6', 'H5', 'HÉV'.
  function lineMatches(entries, query) {
    const words = fold(query).split(/\s+/).filter(Boolean);
    const kind = words.find(w => Object.hasOwn(KINDS, w));
    const rest = words.filter(w => w !== kind).map(w => w.replace(/-?(os|as|es)$/, ''));
    if (rest.length > 1 || (!rest.length && !kind)) return [];
    return entries.filter(function (entry) {
      if (kind && !KINDS[kind].includes(routeOf(entry).mode)) return false;
      const line = fold(lineOf(entry));
      return rest.length ? line !== '' && line === rest[0] : true;
    });
  }

  const api = { stopBoard, stopNames, lineOf, lineMatches, fold, budapestNowSec };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Stops = api;
})(typeof window !== 'undefined' ? window : globalThis);
