import mongoose from "mongoose";

const { Schema } = mongoose;

const testimonialSchema = new Schema(
  {
    quote: { type: String, required: true },
    name: { type: String, required: true },
    designation: { type: String, default: "" },
    companyName: { type: String, default: "" },
    imageUrl: { type: String, default: "" },
    imageStorage: { type: String, enum: ["url", "mongodb"], default: "url" },
    imageData: Buffer,
    imageContentType: String,
    published: { type: Boolean, default: false, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

testimonialSchema.index({ published: 1, createdAt: -1 });

export type TestimonialDoc = mongoose.InferSchemaType<typeof testimonialSchema>;

const existingTestimonialModel = mongoose.models.Testimonial as
  | mongoose.Model<TestimonialDoc>
  | undefined;
if (existingTestimonialModel && !existingTestimonialModel.schema.path("companyName")) {
  delete mongoose.models.Testimonial;
}

export const Testimonial: mongoose.Model<TestimonialDoc> =
  (mongoose.models.Testimonial as mongoose.Model<TestimonialDoc> | undefined) ??
  mongoose.model<TestimonialDoc>("Testimonial", testimonialSchema);
