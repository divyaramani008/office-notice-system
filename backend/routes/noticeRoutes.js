
import express from "express";

import {
  createNotice,
  getAllNotices,
  getEmployeeNotices,
  updateNotice,
  deleteNotice
} from "../controllers/noticeController.js";

import {
  protect,
  adminOnly
} from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/", protect, adminOnly, createNotice);

router.get("/all", protect, adminOnly, getAllNotices);

router.get("/", protect, getEmployeeNotices);

router.put("/:id", protect, adminOnly, updateNotice);

router.delete("/:id", protect, adminOnly, deleteNotice);

export default router;
