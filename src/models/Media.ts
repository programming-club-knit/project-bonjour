import mongoose from "mongoose";

const { Schema } = mongoose;

// Photos in the dashboard's media library. The image itself is stored on Cloudinary.
const mediaSchema = new Schema(
  {
    title: { type: String, required: true },
    description: { type: String, default: "" },
    imageUrl: { type: String, required: true },
    uploadedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

// The library lists newest first.
mediaSchema.index({ createdAt: -1 });

export type MediaDoc = mongoose.InferSchemaType<typeof mediaSchema>;

export const Media: mongoose.Model<MediaDoc> =
  (mongoose.models.Media as mongoose.Model<MediaDoc> | undefined) ??
  mongoose.model<MediaDoc>("Media", mediaSchema, "media");
