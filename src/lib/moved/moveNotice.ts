export interface MoveNoticeConfig {
  movedToUrl: string | undefined;
  closesOn: string | undefined;
}

export interface MoveNoticeDetails {
  newHost: string;
  newOrigin: string;
  closesOnLabel: string;
}

export type MoveNotice =
  | { kind: 'none' }
  | ({ kind: 'banner' } & MoveNoticeDetails)
  | ({ kind: 'closed' } & MoveNoticeDetails);

export const MOVED_PAGE_PATH = '/moved';
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const NO_NOTICE: MoveNotice = { kind: 'none' };

export function moveNoticeFor(
  config: MoveNoticeConfig,
  now: Date,
  currentHost: string | null
): MoveNotice {
  const destination = parseDestination(config.movedToUrl);
  const closesAt = parseClosingInstant(config.closesOn);
  if (!destination || !closesAt) return NO_NOTICE;
  if (currentHost === destination.host) return NO_NOTICE;

  const details: MoveNoticeDetails = {
    newHost: destination.host,
    newOrigin: destination.origin,
    closesOnLabel: formatClosingDate(closesAt),
  };
  return now.getTime() < closesAt.getTime()
    ? { kind: 'banner', ...details }
    : { kind: 'closed', ...details };
}

export function currentMoveNotice(currentHost: string | null, now: Date = new Date()): MoveNotice {
  return moveNoticeFor(
    {
      movedToUrl: process.env.NEXT_PUBLIC_MOVED_TO_URL,
      closesOn: process.env.NEXT_PUBLIC_OLD_SITE_CLOSES_ON,
    },
    now,
    currentHost
  );
}

export function destinationFor(notice: MoveNoticeDetails, pathAndQuery: string): string {
  return new URL(pathAndQuery, notice.newOrigin).toString();
}

function parseDestination(raw: string | undefined): { host: string; origin: string } | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return { host: url.host, origin: url.origin };
  } catch {
    return null;
  }
}

function parseClosingInstant(raw: string | undefined): Date | null {
  if (!raw || !ISO_DATE_PATTERN.test(raw)) return null;
  const instant = new Date(`${raw}T00:00:00Z`);
  return Number.isNaN(instant.getTime()) ? null : instant;
}

export function formatClosingDate(instant: Date): string {
  return instant.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
