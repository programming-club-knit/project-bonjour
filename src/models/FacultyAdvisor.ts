import mongoose from "mongoose";

const { Schema } = mongoose;

// Mirrors the old site's `facultyadvisors` collection, so its records work unchanged.
const facultyAdvisorSchema = new Schema(
  {
    name: { type: String, required: true },
    role: { type: String, required: true },
    imageUrl: { type: String, default: "" },
    profileUrl: { type: String, default: "" },
    // Lower numbers appear first on the public Team page.
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export type FacultyAdvisorDoc = mongoose.InferSchemaType<typeof facultyAdvisorSchema>;

export const FacultyAdvisor: mongoose.Model<FacultyAdvisorDoc> =
  (mongoose.models.FacultyAdvisor as mongoose.Model<FacultyAdvisorDoc> | undefined) ??
  mongoose.model<FacultyAdvisorDoc>("FacultyAdvisor", facultyAdvisorSchema, "facultyadvisors");
