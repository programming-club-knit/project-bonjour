import "server-only";
import { z } from "zod";
import type { Types } from "mongoose";
import { text } from "@/lib/server/events";
import type {
  LeaderboardData,
  LeaderboardPlatformId,
  LeaderboardSyncFailure,
  StudentInput,
} from "@/lib/types/admin";
import { Leaderboard, type LeaderboardDoc } from "@/models/Leaderboard";
import { Student, type StudentDoc } from "@/models/Student";

// The coding leaderboard: students' ratings are read from each platform's public
// profile, stored, then turned into one score and a rank.

type StudentRecord = StudentDoc & { _id: Types.ObjectId };
type LeaderboardRecord = LeaderboardDoc & { _id: Types.ObjectId };

const username = text(60).regex(
  /^[A-Za-z0-9_.-]*$/,
  "Enter just the username, not a link."
);

export const studentInputSchema = z.object({
  firstName: text(50).min(1, "First name is required."),
  lastName: text(50).default(""),
  branch: text(60).default(""),
  codeforcesId: username.default(""),
  codechefId: username.default(""),
  leetcodeId: username.default(""),
}) satisfies z.ZodType<StudentInput, unknown>;

// ----------------------------------------------------------------- score ----

/**
 * The score, out of 100. Each part counts in full once it reaches `full`; an unrated
 * platform adds nothing. Change the weights here, then press Update on the Leaderboard tab.
 */
const SCORE_PARTS = [
  { weight: 35, full: 3000, of: (l: LeaderboardDoc) => l.ratingcf },
  { weight: 25, full: 2500, of: (l: LeaderboardDoc) => l.ratingcc },
  { weight: 25, full: 3000, of: (l: LeaderboardDoc) => l.ratinglc },
  { weight: 15, full: 1500, of: (l: LeaderboardDoc) => l.problemsCountlc + l.problemsCountgfg },
];

export function scoreOf(entry: LeaderboardDoc) {
  const score = SCORE_PARTS.reduce(
    (sum, part) => sum + part.weight * Math.min(1, Math.max(0, part.of(entry) || 0) / part.full),
    0
  );
  return Math.round(score * 100) / 100;
}

/** Recalculates every score and rank from the ratings already stored. */
export async function updateRankings() {
  const students = await Student.find({}, "_id").lean();
  const entries = await Leaderboard.find({ studentId: { $in: students.map((s) => s._id) } }).lean();
  const ranked = entries
    .map((entry) => ({ id: entry._id, score: scoreOf(entry) }))
    .sort((a, b) => b.score - a.score);
  if (ranked.length === 0) return 0;

  await Leaderboard.bulkWrite(
    ranked.map(({ id, score }) => ({
      updateOne: {
        filter: { _id: id },
        // Equal scores share a rank.
        update: { $set: { score, rank: ranked.findIndex((r) => r.score === score) + 1 } },
      },
    }))
  );
  return ranked.length;
}

/** Clears ratings that belonged to a username the student no longer has. */
export async function clearChangedRatings(id: string, before: Partial<StudentDoc>, after: StudentInput) {
  const cleared: Record<string, number> = {};
  const unset: Record<string, string> = {};
  for (const p of PLATFORMS) {
    if ((before[p.handle] ?? "").trim().toLowerCase() === after[p.handle].toLowerCase()) continue;
    Object.assign(cleared, p.none);
    unset[p.syncedAt] = "";
  }
  if (Object.keys(cleared).length === 0) return;
  await Leaderboard.updateMany({ studentId: id }, { $set: cleared, $unset: unset });
  await updateRankings();
}

// ------------------------------------------------------------- platforms ----

type Ratings = Partial<Pick<LeaderboardDoc, "ratingcf" | "ratingcc" | "ratinglc" | "problemsCountlc">>;
/** The username's ratings, or why there are none. */
type Fetched = { ratings: Ratings } | { reason: string };

const NOT_FOUND = "No account with this username.";
const TIMEOUT_MS = 12_000;
/** Requests to one platform at a time, so nobody is flooded. */
const CONCURRENCY = 4;

function reasonOf(error: unknown) {
  if ((error as Error)?.name === "TimeoutError") return "The site took too long to answer.";
  console.error("Fetching a rating failed:", error);
  return "The site couldn't be reached.";
}

/** fetch with a time limit, tried once more if the connection itself failed. */
async function request(url: string, init: RequestInit = {}) {
  const attempt = () =>
    fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
  try {
    return await attempt();
  } catch (error) {
    if ((error as Error)?.name === "TimeoutError") throw error;
    return attempt();
  }
}

/** Fetches a list of usernames one at a time each, a few in parallel. */
function eachUsername(fetchOne: (name: string) => Promise<Fetched>) {
  return async (names: string[]) => {
    const results = new Map<string, Fetched>();
    const queue = [...names];
    const worker = async () => {
      for (let name = queue.shift(); name !== undefined; name = queue.shift()) {
        results.set(name, await fetchOne(name).catch((error) => ({ reason: reasonOf(error) })));
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    return results;
  };
}

/** Codeforces answers for many usernames at once, but one unknown name fails them all. */
async function fetchCodeforces(names: string[]) {
  const results = new Map<string, Fetched>();
  let remaining = [...names];
  // Each failed try names one unknown user, who is dropped before trying again.
  for (let attempt = 0; attempt < 6 && remaining.length > 0; attempt++) {
    // Its limit is one request every two seconds.
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 2100));
    let body: { status?: string; comment?: string; result?: { handle: string; rating?: number }[] };
    try {
      const res = await request(
        `https://codeforces.com/api/user.info?checkHistoricHandles=false&handles=${remaining.map(encodeURIComponent).join(";")}`
      );
      body = await res.json();
    } catch (error) {
      remaining.forEach((name) => results.set(name, { reason: reasonOf(error) }));
      return results;
    }

    if (body.status === "OK" && body.result) {
      const byHandle = new Map(body.result.map((u) => [u.handle.toLowerCase(), u.rating ?? 0]));
      for (const name of remaining) {
        const rating = byHandle.get(name.toLowerCase());
        results.set(name, rating === undefined ? { reason: NOT_FOUND } : { ratings: { ratingcf: rating } });
      }
      return results;
    }

    const unknown = /handle (\S+) not found/i.exec(body.comment ?? "")?.[1]?.toLowerCase();
    const next = remaining.filter((name) => name.toLowerCase() !== unknown);
    if (next.length === remaining.length) break; // some other failure
    remaining.filter((name) => !next.includes(name)).forEach((name) => results.set(name, { reason: NOT_FOUND }));
    remaining = next;
  }
  remaining.forEach((name) => results.set(name, { reason: "Codeforces refused the request. Try again in a minute." }));
  return results;
}

/** CodeChef has no public API, so the rating is read from the profile page. */
const fetchCodeChef = eachUsername(async (name) => {
  const res = await request(`https://www.codechef.com/users/${encodeURIComponent(name)}`, {
    headers: { "User-Agent": "Mozilla/5.0" },
  });
  // An unknown username is sent to the home page.
  if (res.status === 404 || !new URL(res.url).pathname.startsWith("/users/")) return { reason: NOT_FOUND };
  if (!res.ok) return { reason: `CodeChef answered with an error (${res.status}).` };
  const rating = /class="rating-number"[^>]*>\s*(\d+|NA)/i.exec(await res.text())?.[1];
  // Without that part the page isn't a profile we can read. Don't store a wrong 0.
  if (rating === undefined) return { reason: "Couldn't read the rating on the profile page." };
  return { ratings: { ratingcc: Number(rating) || 0 } };
});

const LEETCODE_QUERY =
  "query($u:String!){matchedUser(username:$u){submitStatsGlobal{acSubmissionNum{difficulty count}}} userContestRanking(username:$u){rating}}";

const fetchLeetCode = eachUsername(async (name) => {
  const res = await request("https://leetcode.com/graphql", {
    method: "POST",
    headers: { "Content-Type": "application/json", Referer: "https://leetcode.com" },
    body: JSON.stringify({ query: LEETCODE_QUERY, variables: { u: name } }),
  });
  if (!res.ok) return { reason: `LeetCode answered with an error (${res.status}).` };
  const { data } = (await res.json()) as {
    data?: {
      matchedUser: { submitStatsGlobal: { acSubmissionNum: { difficulty: string; count: number }[] } } | null;
      userContestRanking: { rating: number } | null;
    };
  };
  if (!data) return { reason: "LeetCode answered with an error." };
  if (!data.matchedUser) return { reason: NOT_FOUND };
  const solved = data.matchedUser.submitStatsGlobal.acSubmissionNum.find((n) => n.difficulty === "All");
  return {
    ratings: { ratinglc: data.userContestRanking?.rating ?? 0, problemsCountlc: solved?.count ?? 0 },
  };
});

const PLATFORMS: {
  id: LeaderboardPlatformId;
  name: string;
  handle: "codeforcesId" | "codechefId" | "leetcodeId";
  syncedAt: "codeforcesSyncedAt" | "codechefSyncedAt" | "leetcodeSyncedAt";
  /** What a student without a username on this platform has. */
  none: Ratings;
  fetchAll: (names: string[]) => Promise<Map<string, Fetched>>;
}[] = [
  { id: "codeforces", name: "Codeforces", handle: "codeforcesId", syncedAt: "codeforcesSyncedAt", none: { ratingcf: 0 }, fetchAll: fetchCodeforces },
  { id: "codechef", name: "CodeChef", handle: "codechefId", syncedAt: "codechefSyncedAt", none: { ratingcc: 0 }, fetchAll: fetchCodeChef },
  { id: "leetcode", name: "LeetCode", handle: "leetcodeId", syncedAt: "leetcodeSyncedAt", none: { ratinglc: 0, problemsCountlc: 0 }, fetchAll: fetchLeetCode },
];

const nameOf = (s: StudentDoc) => `${s.firstName} ${s.lastName ?? ""}`.trim();

/**
 * Reads everyone's ratings from every platform, then recalculates the rankings. A
 * username that fails keeps its last known rating and is reported.
 */
export async function refreshRatings() {
  const students = await Student.find().lean<StudentRecord[]>();
  const now = new Date();
  const changes = new Map<string, Record<string, unknown>>(students.map((s) => [s._id.toString(), {}]));
  const failures: LeaderboardSyncFailure[] = [];

  await Promise.all(
    PLATFORMS.map(async (platform) => {
      const names = [...new Set(students.map((s) => s[platform.handle]?.trim() ?? "").filter(Boolean))];
      const fetched = await platform.fetchAll(names);
      for (const student of students) {
        const change = changes.get(student._id.toString())!;
        const name = student[platform.handle]?.trim();
        if (!name) {
          Object.assign(change, platform.none);
          continue;
        }
        const result = fetched.get(name);
        if (result && "ratings" in result) {
          Object.assign(change, result.ratings, { [platform.syncedAt]: now });
        } else {
          failures.push({
            student: nameOf(student),
            platform: platform.name,
            reason: result?.reason ?? "No answer.",
          });
        }
      }
    })
  );

  if (students.length > 0) {
    await Leaderboard.bulkWrite(
      students.map((s) => ({
        updateOne: {
          filter: { studentId: s._id },
          update: { $set: changes.get(s._id.toString())! },
          upsert: true,
        },
      }))
    );
  }
  await updateRankings();
  return { students: students.length, failures };
}

// ------------------------------------------------------------------ read ----

export async function getLeaderboard(): Promise<LeaderboardData> {
  const [students, entries] = await Promise.all([
    Student.find().lean<StudentRecord[]>(),
    Leaderboard.find().lean<LeaderboardRecord[]>(),
  ]);
  const entryOf = new Map(entries.map((e) => [e.studentId.toString(), e]));

  const rows = students
    .map((s) => {
      const entry = entryOf.get(s._id.toString());
      return {
        id: s._id.toString(),
        firstName: s.firstName,
        lastName: s.lastName ?? "",
        branch: s.branch ?? "",
        codeforcesId: s.codeforcesId ?? "",
        codechefId: s.codechefId ?? "",
        leetcodeId: s.leetcodeId ?? "",
        rank: entry?.rank || null,
        score: entry?.score ?? 0,
        codeforces: Math.round(entry?.ratingcf ?? 0),
        codechef: Math.round(entry?.ratingcc ?? 0),
        leetcode: Math.round(entry?.ratinglc ?? 0),
        problemsSolved: (entry?.problemsCountlc ?? 0) + (entry?.problemsCountgfg ?? 0),
      };
    })
    .sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || a.firstName.localeCompare(b.firstName));

  const platforms = PLATFORMS.map((p) => {
    const times = students
      .map((s) => entryOf.get(s._id.toString())?.[p.syncedAt])
      .flatMap((d) => (d ? [new Date(d).getTime()] : []));
    return {
      id: p.id,
      name: p.name,
      tracked: students.filter((s) => s[p.handle]?.trim()).length,
      lastSyncedAt: times.length ? new Date(Math.max(...times)).toISOString() : null,
    };
  });
  return { rows, platforms };
}
