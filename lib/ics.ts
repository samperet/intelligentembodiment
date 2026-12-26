import { site } from "./site";

function toICSDate(d: Date): string {
  // UTC basic format: YYYYMMDDTHHMMSSZ
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

function escapeICS(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

/** A name next to an address, which has its own rules: in quotes, and without any. */
const quoted = (name: string) => `"${name.replace(/"/g, "'").replace(/\s+/g, " ")}"`;

export function buildICS(opts: {
  uid: string;
  summary: string;
  description: string;
  location: string;
  start: Date;
  end: Date;
  organizerEmail: string;
  attendeeName: string;
  /** Every address of theirs it may arrive at: a calendar only takes an invite that names one of its own. */
  attendeeEmails: string[];
}): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${site.name}//Booking//EN`,
    "CALSCALE:GREGORIAN",
    "METHOD:REQUEST",
    "BEGIN:VEVENT",
    `UID:${opts.uid}`,
    `DTSTAMP:${toICSDate(new Date())}`,
    `DTSTART:${toICSDate(opts.start)}`,
    `DTEND:${toICSDate(opts.end)}`,
    `SUMMARY:${escapeICS(opts.summary)}`,
    `DESCRIPTION:${escapeICS(opts.description)}`,
    `LOCATION:${escapeICS(opts.location)}`,
    `ORGANIZER;CN=${quoted(site.name)}:mailto:${opts.organizerEmail}`,
    ...opts.attendeeEmails.map(
      (email) => `ATTENDEE;CN=${quoted(opts.attendeeName)};RSVP=TRUE:mailto:${email}`,
    ),
    "STATUS:CONFIRMED",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  // ICS wants CRLF line endings.
  return lines.join("\r\n");
}
