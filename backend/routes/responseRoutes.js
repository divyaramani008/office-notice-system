
import express from "express";

import {
  markNoticeAsRead,
  acknowledgeNotice,
  getNoticeResponses,
  getEmployeeNotices
} from "../controllers/responseController.js";

import {
  protect,
  adminOnly
} from "../middleware/authMiddleware.js";

const router = express.Router();

// Employee APIs
router.get("/notices", protect, getEmployeeNotices);

router.put("/:id/read", protect, markNoticeAsRead);

router.put("/:id/acknowledge", protect, acknowledgeNotice);

// Admin API
router.get("/:id/responses", protect, adminOnly, getNoticeResponses);


export default router;
