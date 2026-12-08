import 'server-only';
import { AsyncLocalStorage } from 'node:async_hooks';
import { prisma } from '../db';
import type { AuthUser } from '../auth';

/** The signed-in user for the request being handled, so shared logic can attribute lists and tokens. */
const store = new AsyncLocalStorage<AuthUser>();

export function runAsUser<T>(user: AuthUser, run: () => Promise<T>): Promise<T> {
  return store.run(user, run);
}

export function currentUser(): AuthUser | undefined {
  return store.getStore();
}

/** Display name for "added by" / "finalized by" fields. */
export function currentStaffName(fallback = 'Staff'): string {
  return currentUser()?.email || fallback;
}

/** Id of the user acting now; falls back to an admin when no request context exists (scripts). */
export async function currentStaffId(): Promise<string> {
  const user = currentUser();
  if (user) return user.id;
  const admin = await prisma.user.findFirst({ where: { role: 'ADMIN' }, orderBy: { createdAt: 'asc' } });
  if (!admin) throw new Error('No staff user available to attribute this action to.');
  return admin.id;
}
