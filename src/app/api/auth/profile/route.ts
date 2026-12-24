import { NextResponse, connection } from "next/server";
import { revalidateTag } from "next/cache";
import { cookies } from "next/headers";
import { connectDB } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { requireRole, serverError } from "@/lib/auth/require-admin";
import {
  SESSION_COOKIE,
  SESSION_TTL,
  createSessionToken,
  sessionCookieOptions,
  verifySessionToken,
} from "@/lib/auth/session";
import { forgetCachedUser, toSessionUser } from "@/lib/auth/user";
import { profileSchema } from "@/lib/auth/validation";
import { badRequest, noStore, notFound, parseBody } from "@/lib/server/query";
import { TEAM_TAG } from "@/lib/server/public-team";
import { rateLimit } from "@/lib/server/rate-limit";
import type { OwnProfile } from "@/lib/types/admin";
import { User } from "@/models/User";

const signedIn = () => requireRole(["admin", "member", "normal"]);

// GET /api/auth/profile — your own account details.
export async function GET() {
  await connection();

  try {
    const auth = await signedIn();
    if ("response" in auth) return auth.response;

    await connectDB();
    const user = await User.findById(auth.user.id, "firstName lastName email mobile").lean();
    if (!user) return notFound("Account not found.");
    const profile: OwnProfile = {
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      mobile: user.mobile != null ? String(user.mobile) : "",
    };
    return NextResponse.json({ success: true, profile }, noStore);
  } catch (error) {
    return serverError("Loading profile failed", error);
  }
}

// PATCH /api/auth/profile — change your own details. Role, batch and post are an
// admin's to change, so they aren't accepted here.
export async function PATCH(request: Request) {
  try {
    const auth = await signedIn();
    if ("response" in auth) return auth.response;

    const body = await parseBody(request, profileSchema, "Please fix the highlighted fields.");
    if ("response" in body) return body.response;
    const { currentPassword, newPassword, ...details } = body.data;

    await connectDB();
    const user = await User.findById(auth.user.id, "email password").lean();
    if (!user) return notFound("Account not found.");

    // The email is what you sign in with, so changing it needs the same proof as
    // changing the password: a borrowed laptop shouldn't be enough to take an account.
    const emailChanged = details.email !== user.email.toLowerCase();
    if (emailChanged || newPassword) {
      const limited = await rateLimit(request, {
        name: "profile-password",
        limit: 10,
        windowSeconds: 15 * 60,
        by: auth.user.id,
      });
      if (limited) return limited;
      if (!currentPassword || !(await verifyPassword(currentPassword, user.password))) {
        const message = currentPassword
          ? "That isn't your current password."
          : "Enter your current password to change your email or password.";
        return badRequest(message, { currentPassword: message });
      }
    }
    if (emailChanged) {
      const taken = await User.exists({ email: details.email, _id: { $ne: auth.user.id } }).collation({
        locale: "en",
        strength: 2,
      });
      if (taken) return emailTaken();
    }

    // Session times are in whole seconds, so round down or the new one below would
    // look older than this change.
    const changedAt = new Date(Math.floor(Date.now() / 1000) * 1000);
    const updated = await User.findByIdAndUpdate(
      auth.user.id,
      {
        $set: {
          firstName: details.firstName,
          lastName: details.lastName,
          mobile: details.mobile,
          ...(emailChanged ? { email: details.email } : {}),
          ...(newPassword
            ? { password: await hashPassword(newPassword), passwordChangedAt: changedAt }
            : {}),
        },
      },
      { returnDocument: "after", runValidators: true }
    ).lean();
    if (!updated) return notFound("Account not found.");

    forgetCachedUser(auth.user.id);
    revalidateTag(TEAM_TAG, { expire: 0 }); // names show on the public Team page

    const response = NextResponse.json({
      success: true,
      message: newPassword ? "Saved. Other devices have been signed out." : "Profile saved.",
      user: toSessionUser(updated),
    });
    if (newPassword) {
      // The change signs out every earlier session, so this browser gets a new one of
      // the same kind ("remember me" or not).
      const token = (await cookies()).get(SESSION_COOKIE)?.value;
      const session = token ? await verifySessionToken(token) : null;
      const remember =
        session !== null && session.expiresAt - session.issuedAt > SESSION_TTL.short * 1000;
      const ttl = remember ? SESSION_TTL.remember : SESSION_TTL.short;
      response.cookies.set(
        SESSION_COOKIE,
        await createSessionToken(auth.user.id, ttl),
        sessionCookieOptions(remember ? ttl : undefined)
      );
    }
    return response;
  } catch (error) {
    // Two people saving the same email at once: the unique index decides.
    if ((error as { code?: number })?.code === 11000) return emailTaken();
    return serverError("Saving profile failed", error);
  }
}

function emailTaken() {
  const message = "Another account already uses this email.";
  return NextResponse.json({ success: false, message, errors: { email: message } }, { status: 409 });
}
