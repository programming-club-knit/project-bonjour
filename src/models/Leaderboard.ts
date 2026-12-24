import mongoose from "mongoose";

const { Schema } = mongoose;

// Mirrors the old site's `leaderboards` collection (one document per student), plus
// when each platform last answered. A rating of 0 means unrated or not fetched yet.
const leaderboardSchema = new Schema(
  {
    studentId: { type: Schema.Types.ObjectId, ref: "Student", required: true, index: true },
    ratingcf: { type: Number, default: 0 },
    ratingcc: { type: Number, default: 0 },
    ratinglc: { type: Number, default: 0 },
    problemsCountlc: { type: Number, default: 0 },
    problemsCountgfg: { type: Number, default: 0 },
    score: { type: Number, default: 0 },
    rank: { type: Number, default: 0 },
    codeforcesSyncedAt: Date,
    codechefSyncedAt: Date,
    leetcodeSyncedAt: Date,
  },
  { timestamps: true }
);

export type LeaderboardDoc = mongoose.InferSchemaType<typeof leaderboardSchema>;

export const Leaderboard: mongoose.Model<LeaderboardDoc> =
  (mongoose.models.Leaderboard as mongoose.Model<LeaderboardDoc> | undefined) ??
  mongoose.model<LeaderboardDoc>("Leaderboard", leaderboardSchema, "leaderboards");
