// Builds a standard .ics calendar file (works with Apple Calendar, Google Calendar,
// Outlook) and a Google Calendar "add event" link. Times are written as local
// "floating" times, so the event shows at the flyer's time in the user's own time zone.

function pad(n) { return String(n).padStart(2, '0'); }
function addDays(iso, days) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
}
function addHours(time, hours) {
  const [h, m] = time.split(':').map(Number);
  const total = h * 60 + m + hours * 60;
  return { time: `${pad(Math.floor(total / 60) % 24)}:${pad(total % 60)}`, nextDay: total >= 1440 };
}
const compactDate = iso => iso.replace(/-/g, '');
const compactDateTime = (iso, t) => `${compactDate(iso)}T${t.replace(':', '')}00`;

export function eventTimes(ev) {
  if (!ev.date) return null;
  if (!ev.start) return { allDay: true, start: compactDate(ev.date), end: compactDate(addDays(ev.date, 1)) };
  let endDate = ev.date;
  let endTime = ev.end;
  if (!endTime) {
    const r = addHours(ev.start, 4); // no end printed: assume a 4-hour night
    endTime = r.time;
    if (r.nextDay) endDate = addDays(ev.date, 1);
  } else if (endTime <= ev.start) {
    endDate = addDays(ev.date, 1); // "10PM-4AM" ends the next morning
  }
  return { allDay: false, start: compactDateTime(ev.date, ev.start), end: compactDateTime(endDate, endTime) };
}

function esc(s) {
  return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}
function fold(line) {
  const out = [];
  while (line.length > 74) { out.push(line.slice(0, 74)); line = ' ' + line.slice(74); }
  out.push(line);
  return out.join('\r\n');
}
export function describe(ev) {
  const parts = [];
  if (ev.lineup && ev.lineup.length) parts.push(`Lineup: ${ev.lineup.join(', ')}`);
  parts.push('Added with Flyer2Calendar');
  return parts.join('\n');
}
export function locationOf(ev) {
  return [ev.venue, ev.address].filter(Boolean).join(', ');
}

export function buildIcs(ev) {
  const t = eventTimes(ev);
  if (!t) throw new Error('A date is needed to make a calendar event.');
  const now = new Date();
  const stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
  const uid = `${Date.now()}-${Math.random().toString(36).slice(2)}@flyer2calendar`;
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Flyer2Calendar//EN', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT', `UID:${uid}`, `DTSTAMP:${stamp}`,
    t.allDay ? `DTSTART;VALUE=DATE:${t.start}` : `DTSTART:${t.start}`,
    t.allDay ? `DTEND;VALUE=DATE:${t.end}` : `DTEND:${t.end}`,
    `SUMMARY:${esc(ev.title || 'Gig')}`,
  ];
  const loc = locationOf(ev);
  if (loc) lines.push(`LOCATION:${esc(loc)}`);
  lines.push(`DESCRIPTION:${esc(describe(ev))}`);
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

export function googleCalendarUrl(ev) {
  const t = eventTimes(ev);
  if (!t) return null;
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: ev.title || 'Gig',
    dates: `${t.start}/${t.end}`,
    details: describe(ev),
    location: locationOf(ev),
  });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

export function downloadIcs(ev) {
  const blob = new Blob([buildIcs(ev)], { type: 'text/calendar;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  const safe = (ev.title || 'gig').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'gig';
  a.download = `${safe}-${ev.date || 'event'}.ics`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
