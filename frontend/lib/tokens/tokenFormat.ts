/** How a token is shown on tickets and screens. */

/**
 * The running number only: INC-261026-007 is shown as 007. Falls back to the whole value
 * for anything that is not in that format (such as the TEST-001 diagnostic slip).
 */
export function tokenSerial(tokenNumber: string): string {
  const last = (tokenNumber || '').split('-').pop() ?? '';
  return /^\d+$/.test(last) ? last : tokenNumber;
}

export const TICKET_ORG_NAME = 'SRI SAIRAM TECHNO INCUBATOR FOUNDATION';
export const TICKET_TITLE = 'INCUBATION';
