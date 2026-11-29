import mongoose from "mongoose";

const { Schema } = mongoose;

// Curated learning resources, guides, tools, and references shared with the community.
// Staff add and edit them from the dashboard.
export const RESOURCE_TYPES = ["guide", "article", "video", "tool", "doc"] as const;

const resourceSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    summary: { type: String, required: true, trim: true },
    url: { type: String, required: true, trim: true },
    category: { type: String, default: "General", trim: true },
    resourceType: { type: String, enum: RESOURCE_TYPES, default: "guide" },
    tags: { type: [String], default: [] },
    imageUrl: { type: String, default: "", trim: true },
    // Featured resources are listed first.
    featured: { type: Boolean, default: false, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

// Lists show featured resources first, then newest.
resourceSchema.index({ featured: -1, createdAt: -1 });

export type ResourceDoc = mongoose.InferSchemaType<typeof resourceSchema>;

export const Resource: mongoose.Model<ResourceDoc> =
  (mongoose.models.Resource as mongoose.Model<ResourceDoc> | undefined) ??
  mongoose.model<ResourceDoc>("Resource", resourceSchema);