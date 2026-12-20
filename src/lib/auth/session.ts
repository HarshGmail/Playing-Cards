import { cookies } from 'next/headers';
import { ObjectId } from 'mongodb';
import { verifyJwt } from '@/lib/auth/jwt';
import { getUsers } from '@/lib/db/collections';

const AUTH_COOKIE_NAME = 'auth';

export async function signedInUserId(): Promise<string | null> {
  const token = cookies().get(AUTH_COOKIE_NAME)?.value;
  if (!token) return null;

  const payload = await verifyJwt(token);
  if (!payload || !ObjectId.isValid(payload.userId)) return null;

  const users = await getUsers();
  const user = await users.findOne({ _id: new ObjectId(payload.userId) }, { projection: { _id: 1 } });
  return user ? user._id!.toString() : null;
}
