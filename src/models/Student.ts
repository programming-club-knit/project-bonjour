import mongoose from "mongoose";

const { Schema } = mongoose;

// Mirrors the old site's `students` collection: the people on the coding leaderboard
// and their usernames on each platform. Their fetched ratings are in `leaderboards`.
const studentSchema = new Schema(
  {
    firstName: { type: String, required: true },
    lastName: { type: String, default: "" },
    branch: { type: String, default: "" },
    rollNo: Number,
    email: String,
    phoneNo: String,
    codeforcesId: { type: String, default: "" },
    codechefId: { type: String, default: "" },
    leetcodeId: { type: String, default: "" },
    gfgId: { type: String, default: "" },
  },
  { timestamps: true }
);

export type StudentDoc = mongoose.InferSchemaType<typeof studentSchema>;

export const Student: mongoose.Model<StudentDoc> =
  (mongoose.models.Student as mongoose.Model<StudentDoc> | undefined) ??
  mongoose.model<StudentDoc>("Student", studentSchema, "students");
