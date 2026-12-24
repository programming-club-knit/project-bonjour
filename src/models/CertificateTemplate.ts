import mongoose from "mongoose";

const { Schema } = mongoose;

const certificateFieldSchema = new Schema(
  {
    id: { type: String, required: true },
    label: { type: String, required: true },
    template: { type: String, default: "" }, // an empty text box is allowed
    x: { type: Number, required: true },
    y: { type: Number, required: true },
    width: { type: Number, required: true },
    fontSize: { type: Number, required: true },
    fontFamily: { type: String, default: "Helvetica-Bold" },
    color: { type: String, default: "#111827" },
    align: { type: String, enum: ["left", "center", "right"], default: "center" },
    transform: {
      type: String,
      enum: ["none", "uppercase", "lowercase", "titlecase"],
      default: "none",
    },
    autoFit: { type: Boolean, default: true },
    opacity: { type: Number, default: 1 },
    locked: { type: Boolean, default: false },
    hidden: { type: Boolean, default: false },
  },
  { _id: false }
);

const customFontSchema = new Schema(
  {
    key: { type: String, required: true },
    name: { type: String, required: true },
    fileName: { type: String, required: true },
    fontData: { type: Buffer, required: true },
  },
  { _id: false }
);

const certificateTemplateSchema = new Schema(
  {
    eventId: { type: Schema.Types.ObjectId, ref: "Event", default: null, index: true },
    name: { type: String, required: true },
    fileName: { type: String, required: true },
    fileSize: { type: Number, required: true },
    pageWidth: { type: Number, required: true },
    pageHeight: { type: Number, required: true },
    pdfData: { type: Buffer, required: true },
    customFonts: { type: [customFontSchema], default: [] },
    fields: { type: [certificateFieldSchema], default: [] },
    emailSubject: { type: String, default: "Your Certificate for {{eventTitle}}" },
    emailBody: {
      type: String,
      default:
        "Hi {{name}},\n\nCongratulations and thank you for being an active part of {{eventTitle}}!\n\nYour personalized certificate is attached to this email for your records.\n\nCertificate ID: {{certificateId}}\nEvent: {{eventTitle}}\nDate: {{eventDate}}\n\nWe appreciate your enthusiasm and look forward to seeing you at upcoming sessions and events.\n\nWarm regards,\nProgramming & Tech Skills Club (PTSC)",
    },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

certificateTemplateSchema.index({ eventId: 1, updatedAt: -1 });

export type CertificateTemplateDoc = mongoose.InferSchemaType<
  typeof certificateTemplateSchema
>;

export const CertificateTemplate: mongoose.Model<CertificateTemplateDoc> =
  (mongoose.models.CertificateTemplate as
    | mongoose.Model<CertificateTemplateDoc>
    | undefined) ??
  mongoose.model<CertificateTemplateDoc>(
    "CertificateTemplate",
    certificateTemplateSchema
  );
