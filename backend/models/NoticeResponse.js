
import mongoose from "mongoose";

const noticeResponseSchema = new mongoose.Schema(
  {
    noticeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Notice",
      required: true
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    isRead: {
      type: Boolean,
      default: false
    },

    acknowledged: {
      type: Boolean,
      default: false
    },

    readAt: {
      type: Date,
      default: null
    },

    acknowledgedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

// One response per employee per notice
noticeResponseSchema.index(
  { noticeId: 1, userId: 1 },
  { unique: true }
);

const NoticeResponse = mongoose.model(
  "NoticeResponse",
  noticeResponseSchema
);

export default NoticeResponse;
