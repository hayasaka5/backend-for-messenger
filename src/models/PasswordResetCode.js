// models/PasswordResetCode.js
import mongoose from "mongoose";

const PasswordResetCodeSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  code: {
    type: String,
    required: true,
  },
  expiresAt: {
    type: Date,
    required: true,
  },
}, { timestamps: true });

export default mongoose.model("PasswordResetCode", PasswordResetCodeSchema);
