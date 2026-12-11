// Turns raw OCR text from a flyer into calendar fields:
// title, date, start/end time, venue, address and lineup.
// Plain rules (regular expressions), no network calls. Every field stays editable in the app.

const MONTHS = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5,
  jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9,
  oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};
const MONTH_RE = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const WEEKDAY_RE = '(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)(?:day|nesday|sday|urday|rsday)?';

const VENUE_WORDS = /\b(club|lounge|bar|room|hall|theat(?:er|re)|studios?|warehouse|rooftop|terrace|social|garden|ballroom|arena|cafe|caf[ée]|pub|tavern|brewery|gallery|venue|loft|basement|cellar|beach|park|hotel|kitchen|bistro|grill|cantina|deck|pavilion|amphitheat(?:er|re))\b/i;
const ADDRESS_RE = /\b\d{1,5}\s+(?:[nsew]\.?\s+|n\.?[ew]\.?\s+|s\.?[ew]\.?\s+)?[a-z0-9.' ]{1,30}?\b(st|street|ave|avenue|blvd|boulevard|rd|road|dr|drive|way|ln|lane|pl|place|ct|court|hwy|highway|pkwy|parkway|ter|terrace|cir|circle|sq|square)\b\.?(?:[ ,]+[a-z .]{2,25})?/i;
const NOISE_WORDS = /\b(tickets?|tix|rsvp|presents?|free|entry|admission|cover|info|www|https?|\.com|\.net|\.co\b|doors?|ladies|drinks?|specials?|guest ?list|tables?|bottles?|vip|call|text|dress ?code|ages?|21\+|18\+|sold ?out|limited|available|link in bio|follow|sponsored|powered by|hosted by|music by|sounds? by|featuring|feat\.?|ft\.?|lineup|line up|all night|til late|till late|until late|early bird|advance|door|reservations?|booking|bookings|inquiries|parking|valet)\b/i;

export function normalizeOcr(text) {
  return (text || '')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    // OCR often reads 0 as O and 1 as l or I next to other digits: "1O PM", "l1:30"
    .replace(/(\d)[Oo](?=\d|\s*[ap]\.?m\b|\b)/gi, '$10')
    .replace(/\b[Oo](\d)/g, '0$1')
    .replace(/(\d)[lI|](?=\d)/g, '$11')
    .replace(/\b[lI|](\d)/g, '1$1')
    .replace(/[ \t]+/g, ' ');
}

// OCR often turns the digits in bold times into look-alike letters: "11PM" -> "TIPM",
// "10PM" -> "LOPM", "5AM" -> "SAM". On a line that holds nothing but times, map them back.
const LOOKALIKE = { T: '1', I: '1', l: '1', '|': '1', L: '1', i: '1', O: '0', o: '0', D: '0', Q: '0', S: '5', s: '5', B: '8', Z: '2', z: '2', G: '6' };
const TIME_TOKEN = /([TIlLi|OoDQSsBZzG\d]{1,2})((?::|\.)[\dOo]{2})?\s?([AaPp]\.?[Mm]\.?)(?![a-z])/g;
function fixTimeLine(line) {
  const leftover = line.replace(TIME_TOKEN, '').replace(/\b(?:to|til+|until|doors?|and)\b|[-–—&|@:.,()\s]/gi, '');
  if (leftover.length > 0 || !/[ap]\.?m/i.test(line)) return line;
  return line.replace(TIME_TOKEN, (m, h, min, mer) =>
    h.replace(/./g, c => LOOKALIKE[c] || c) + (min ? min.replace(/[Oo]/g, '0') : '') + mer);
}

function cleanLines(text) {
  return text.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
}

function letterRatio(s) {
  const letters = (s.match(/[a-z]/gi) || []).length;
  const visible = s.replace(/\s/g, '').length || 1;
  return letters / visible;
}

function pad(n) { return String(n).padStart(2, '0'); }

function inferYear(month, day, explicitYear, ref) {
  if (explicitYear) {
    let y = parseInt(explicitYear, 10);
    if (y < 100) y += 2000;
    return y;
  }
  // No year on the flyer: take the next occurrence of that date, allowing for
  // flyers from the last couple of months (recent past events).
  let y = ref.getFullYear();
  const candidate = new Date(y, month - 1, day);
  const sixtyDaysAgo = new Date(ref.getTime() - 60 * 86400000);
  if (candidate < sixtyDaysAgo) y += 1;
  return y;
}

function validDate(y, m, d) {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  return dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function findDate(text, ref = new Date()) {
  const found = [];
  const monthDay = new RegExp(`\\b${MONTH_RE}\\.?\\s*(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s*('?\\d{4}|'\\d{2}))?`, 'gi');
  const dayMonth = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:of\\s+)?${MONTH_RE}\\b\\.?(?:,?\\s*(\\d{4}))?`, 'gi');
  const numeric = /\b(\d{1,2})[\/.\-](\d{1,2})(?:[\/.\-](\d{4}|\d{2}))?\b(?!\s*(?:a\.?m|p\.?m|am|pm|[ap]\b|:))/gi;
  let m;
  while ((m = monthDay.exec(text))) {
    const month = MONTHS[m[1].toLowerCase()];
    const day = parseInt(m[2], 10);
    const yr = m[3] ? m[3].replace("'", '') : null;
    found.push({ month, day, yr, index: m.index, raw: m[0], score: 3 });
  }
  while ((m = dayMonth.exec(text))) {
    const month = MONTHS[m[2].toLowerCase()];
    const day = parseInt(m[1], 10);
    found.push({ month, day, yr: m[3] || null, index: m.index, raw: m[0], score: 3 });
  }
  while ((m = numeric.exec(text))) {
    // US order (month/day), as flyers in the US use.
    const month = parseInt(m[1], 10);
    const day = parseInt(m[2], 10);
    found.push({ month, day, yr: m[3] || null, index: m.index, raw: m[0], score: 1 });
  }
  const valid = found
    .map(f => ({ ...f, year: inferYear(f.month, f.day, f.yr, ref) }))
    .filter(f => validDate(f.year, f.month, f.day));
  if (!valid.length) return null;
  // A weekday right before the date ("FRI DEC 18") makes it more likely to be the event date.
  for (const f of valid) {
    const before = text.slice(Math.max(0, f.index - 12), f.index);
    if (new RegExp(`${WEEKDAY_RE}\\.?,?\\s*$`, 'i').test(before)) f.score += 1;
  }
  valid.sort((a, b) => b.score - a.score || a.index - b.index);
  const best = valid[0];
  return { iso: `${best.year}-${pad(best.month)}-${pad(best.day)}`, raw: best.raw.trim() };
}

function to24(h, min, mer) {
  h = parseInt(h, 10);
  min = min ? parseInt(min, 10) : 0;
  if (h > 23 || min > 59) return null;
  if (mer) {
    const pm = /^p/i.test(mer);
    if (h > 12 || h === 0) return null;
    if (pm && h !== 12) h += 12;
    if (!pm && h === 12) h = 0;
  }
  return `${pad(h)}:${pad(min)}`;
}

export function findTimes(text) {
  const MER = '(a\\.?m\\.?|p\\.?m\\.?|am|pm|a|p)';
  // Ranges: "10PM-4AM", "10-4AM", "9:30 pm to 2 am", "10PM - LATE"
  const range = new RegExp(`\\b(\\d{1,2})(?:[:.](\\d{2}))?\\s*${MER}?\\s*(?:-|to|til+|until)\\s*(\\d{1,2})(?:[:.](\\d{2}))?\\s*${MER}(?![a-z])`, 'gi');
  let m = range.exec(text);
  if (m) {
    let startMer = m[3];
    const endMer = m[6];
    if (!startMer) {
      const sh = parseInt(m[1], 10), eh = parseInt(m[4], 10);
      // "10-4AM" at a club means 10 PM to 4 AM.
      startMer = /^a/i.test(endMer) && sh > eh ? 'pm' : endMer;
    }
    const start = to24(m[1], m[2], startMer);
    const end = to24(m[4], m[5], endMer);
    if (start) return { start, end, raw: m[0].trim() };
  }
  const single = new RegExp(`\\b(\\d{1,2})(?:[:.](\\d{2}))?\\s*${MER}(?![a-z])`, 'gi');
  const singles = [];
  while ((m = single.exec(text))) {
    const t = to24(m[1], m[2], m[3]);
    if (t) singles.push({ t, index: m.index, raw: m[0].trim() });
  }
  // 24-hour times: "22:00", "22h00"
  const h24 = /\b([01]?\d|2[0-3])[:h]([0-5]\d)\b(?!\s*(?:a\.?m|p\.?m|am|pm))/gi;
  while ((m = h24.exec(text))) singles.push({ t: `${pad(m[1])}:${m[2]}`, index: m.index, raw: m[0] });
  if (!singles.length) return null;
  singles.sort((a, b) => a.index - b.index);
  // Prefer a time on a "doors" line, otherwise the first time printed.
  const doors = singles.find(s => /doors?[^\n]{0,12}$/i.test(text.slice(Math.max(0, s.index - 14), s.index)));
  const start = (doors || singles[0]);
  const later = singles.find(s => s.index > start.index && s.t !== start.t);
  return { start: start.t, end: later ? later.t : null, raw: start.raw };
}

function looksLikeDateOrTime(line) {
  return new RegExp(`\\b${MONTH_RE}\\b|\\b${WEEKDAY_RE}\\b|\\d{1,2}\\s*(?:a\\.?m|p\\.?m|am|pm)\\b|\\d{1,2}[\\/.]\\d{1,2}|\\d{1,2}:\\d{2}`, 'i').test(line);
}

export function findVenue(lines) {
  let venue = null, address = null;
  for (const line of lines) {
    if (!address) {
      const a = line.match(ADDRESS_RE);
      if (a) address = a[0].replace(/[\s,]+$/, '').trim();
    }
  }
  // 1. "@ The Grove Room" or "AT THE GROVE ROOM" or "Venue: ..."
  for (const line of lines) {
    if (/\b(rsvp|tickets?|tix|www|follow|ig|instagram|info|dm)\b|\.(com|net|org|co|io)\b/i.test(line)) continue;
    const m = line.match(/(?:^|\s)@\s+(.{3,50})$/) || line.match(/^(?:live\s+)?(?:at|venue\s*[:\-]?|location\s*[:\-]?)\s+(.{3,50})$/i);
    if (m) { venue = m[1]; break; }
  }
  // 2. A line with a venue word that is not a date, time or ticket line.
  // The first line is usually the event name ("DARK ROOM SESSIONS"), so check it last.
  if (!venue) {
    for (const line of [...lines.slice(1), lines[0] || '']) {
      if (VENUE_WORDS.test(line) && !looksLikeDateOrTime(line) && !ADDRESS_RE.test(line) &&
          !/\b(tickets?|rsvp|www|\.com|presents?)\b/i.test(line) && letterRatio(line) > 0.5 && line.length <= 45) {
        venue = line; break;
      }
    }
  }
  if (venue) venue = venue.replace(/^[^a-z0-9]+|[^a-z0-9'!)]+$/gi, '').trim();
  return { venue: venue || null, address: address || null };
}

function titleCase(s) {
  if (s !== s.toUpperCase()) return s;
  return s.toLowerCase().replace(/(^|[\s\-\/(])([a-z])/g, (_, p, c) => p + c.toUpperCase())
    .replace(/\bDj\b/g, 'DJ').replace(/\bB2b\b/g, 'b2b').replace(/\bMc\b/g, 'MC')
    .replace(/\b(Nw|Ne|Sw|Se)\b/g, m => m.toUpperCase());
}

export function parseFlyer(rawText, ref = new Date()) {
  const text = normalizeOcr(rawText).split('\n').map(fixTimeLine).join('\n');
  const lines = cleanLines(text);
  const date = findDate(text, ref);
  const times = findTimes(text);
  const { venue, address } = findVenue(lines);

  const used = new Set();
  const isUsed = l => (venue && l.includes(venue)) || (address && l.includes(address));

  // Title: the line after "presents", else the first strong text line.
  let title = null;
  const presentsIdx = lines.findIndex(l => /\bpresents?\b/i.test(l));
  if (presentsIdx >= 0) {
    const sameLine = lines[presentsIdx].replace(/^.*?\bpresents?\b[:\s]*/i, '').trim();
    title = sameLine.length >= 3 ? sameLine : (lines[presentsIdx + 1] || null);
  }
  const candidate = l => l.length >= 3 && l.length <= 40 && letterRatio(l) > 0.75 &&
    !looksLikeDateOrTime(l) && !NOISE_WORDS.test(l) && !isUsed(l) && !/^@\S/.test(l);
  if (!title) title = lines.find(candidate) || null;
  if (title) used.add(title);

  // Lineup: short name-like lines that are not anything else.
  // "feat. A + B" / "lineup: A / B" lines are lineup lines once the label is removed.
  const lineup = [];
  for (const raw of lines) {
    const line = raw.replace(/^(?:feat\.?|ft\.?|featuring|with|w\/|lineup|line up|music by|sounds by)\s*:?\s+/i, '');
    if (used.has(line) || !candidate(line)) continue;
    const parts = line.split(/\s*(?:[\/•|,+&]|\sx\s|\s(?:and|AND)\s)\s*/).filter(Boolean);
    if (parts.some(p => p.split(/\s+/).length > 4)) continue; // sentences, not names
    for (const part of parts) {
      const name = part.replace(/^[^a-z0-9]+|[^a-z0-9)!.]+$/gi, '').trim();
      if (name.length >= 2 && letterRatio(name) > 0.7 && !lineup.includes(name)) lineup.push(name);
    }
    if (lineup.length >= 8) break;
  }

  return {
    title: title ? titleCase(title.replace(/^[^a-z0-9]+|[^a-z0-9!)]+$/gi, '')) : null,
    date: date ? date.iso : null,
    dateRaw: date ? date.raw : null,
    start: times ? times.start : null,
    end: times ? times.end : null,
    venue: venue ? titleCase(venue) : null,
    address: address ? titleCase(address) : null,
    lineup: lineup.map(titleCase),
    text,
  };
}

// Used by the evaluation on the "How it works" page.
export function normalizeName(s) {
  return (s || '').toLowerCase().replace(/^the\s+/, '').replace(/[^a-z0-9]/g, '');
}
export function venueMatches(expected, got) {
  const e = normalizeName(expected), g = normalizeName(got);
  if (!e || !g) return false;
  return e === g || g.includes(e) || (e.includes(g) && g.length >= 4);
}
