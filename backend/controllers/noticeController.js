import mongoose from "mongoose";
import Notice from "../models/Notice.js";
import NoticeResponse from "../models/NoticeResponse.js";
import User from "../models/User.js";
import { getUnreadCount } from "./responseController.js";

// Helper: Department room name
const getRoomName = (department) => {
  return department === "All Employees"
    ? "all-employees"
    : `department:${department}`;
};

// Helper: send fresh unread count to every affected employee (runs in background)
const notifyUnreadCounts = (io, departments) => {
  const filter = { role: "employee" };

  if (!departments.includes("All Employees")) {
    filter.department = { $in: departments };
  }

  User.find(filter)
    .select("_id department")
    .then(employees =>
      Promise.all(
        employees.map(async employee => {
          const unreadCount = await getUnreadCount(employee);

          io.to(`user:${employee._id}`).emit("unread_count_updated", {
            unreadCount
          });
        })
      )
    )
    .catch(error => {
      console.error("Unread count update failed:", error.message);
    });
};

// CREATE NOTICE (Admin)
export const createNotice = async (req, res) => {
  try {
    const {
      title,
      description,
      priority,
      targetDepartment,
      expiresAt,
      acknowledgementDeadline
    } = req.body;

    if (!title?.trim() || !description?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Title and description are required"
      });
    }

    const notice = await Notice.create({
      title: title.trim(),
      description: description.trim(),
      priority: priority || "Normal",
      targetDepartment: targetDepartment || "All Employees",
      createdBy: req.user._id,
      expiresAt: expiresAt || null,
      acknowledgementDeadline:
        acknowledgementDeadline || null
    });

    // Send creator name along with the live notice
    await notice.populate("createdBy", "name email");

    // Socket.IO notification
    const io = req.app.get("io");

    const room = getRoomName(notice.targetDepartment);

    io.to(room).emit("new_notice", notice);

    notifyUnreadCounts(io, [notice.targetDepartment]);

    res.status(201).json({
      success: true,
      message: "Notice created successfully",
      notice
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


// GET ALL NOTICES (Admin) — with read / acknowledgement counts
export const getAllNotices = async (req, res) => {
  try {
    const notices = await Notice.find()
      .populate("createdBy", "name email")
      .sort({ createdAt: -1 });

    // Employees per department
    const departmentCounts = await User.aggregate([
      { $match: { role: "employee" } },
      { $group: { _id: "$department", count: { $sum: 1 } } }
    ]);

    const employeesByDepartment = new Map(
      departmentCounts.map(item => [item._id, item.count])
    );

    const totalEmployees = departmentCounts.reduce(
      (sum, item) => sum + item.count,
      0
    );

    // Read / acknowledged counts per notice
    const responseCounts = await NoticeResponse.aggregate([
      {
        $group: {
          _id: "$noticeId",
          readCount: { $sum: { $cond: ["$isRead", 1, 0] } },
          acknowledgedCount: { $sum: { $cond: ["$acknowledged", 1, 0] } }
        }
      }
    ]);

    const countsByNotice = new Map(
      responseCounts.map(item => [item._id.toString(), item])
    );

    const noticesWithCounts = notices.map(notice => {
      const counts = countsByNotice.get(notice._id.toString());

      return {
        ...notice.toObject(),
        totalEmployees:
          notice.targetDepartment === "All Employees"
            ? totalEmployees
            : employeesByDepartment.get(notice.targetDepartment) || 0,
        readCount: counts?.readCount || 0,
        acknowledgedCount: counts?.acknowledgedCount || 0
      };
    });

    res.status(200).json({
      success: true,
      count: noticesWithCounts.length,
      notices: noticesWithCounts
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


// GET EMPLOYEE NOTICES
export const getEmployeeNotices = async (req, res) => {
  try {
    const { priority } = req.query;

    const filter = {
      $and: [
        {
          $or: [
            { targetDepartment: "All Employees" },
            { targetDepartment: req.user.department }
          ]
        },
        {
          $or: [
            { expiresAt: null },
            { expiresAt: { $gt: new Date() } }
          ]
        }
      ]
    };

    if (priority) {
      const allowedPriorities = [
        "Normal",
        "Important",
        "Urgent"
      ];

      if (!allowedPriorities.includes(priority)) {
        return res.status(400).json({
          success: false,
          message: "Invalid priority"
        });
      }

      filter.priority = priority;
    }

    const notices = await Notice.find(filter)
      .populate("createdBy", "name")
      .sort({ createdAt: -1 });

    // Attach employee read/acknowledgement status
    const responses = await NoticeResponse.find({
      userId: req.user._id,
      noticeId: { $in: notices.map(n => n._id) }
    });

    const responseMap = new Map(
      responses.map(response => [
        response.noticeId.toString(),
        response
      ])
    );

    const formattedNotices = notices.map(notice => {
      const response = responseMap.get(
        notice._id.toString()
      );

      return {
        ...notice.toObject(),
        isRead: response?.isRead || false,
        acknowledged: response?.acknowledged || false,
        readAt: response?.readAt || null,
        acknowledgedAt:
          response?.acknowledgedAt || null
      };
    });

    res.status(200).json({
      success: true,
      count: formattedNotices.length,
      notices: formattedNotices
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


// UPDATE NOTICE (Admin)
export const updateNotice = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid notice ID"
      });
    }

    const allowedFields = [
      "title",
      "description",
      "priority",
      "targetDepartment",
      "expiresAt",
      "acknowledgementDeadline"
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    if (
      updates.priority &&
      !["Normal", "Important", "Urgent"].includes(
        updates.priority
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid notice priority"
      });
    }

    if (
      updates.title !== undefined &&
      !updates.title.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Title cannot be empty"
      });
    }

    if (
      updates.description !== undefined &&
      !updates.description.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Description cannot be empty"
      });
    }

    const notice = await Notice.findById(id);

    if (!notice) {
      return res.status(404).json({
        success: false,
        message: "Notice not found"
      });
    }

    const oldDepartment = notice.targetDepartment;
    const oldRoom = getRoomName(oldDepartment);

    Object.assign(notice, updates);

    await notice.save();

    await notice.populate("createdBy", "name email");

    const newRoom = getRoomName(notice.targetDepartment);

    const io = req.app.get("io");

    // Chained rooms → each employee gets the event only once
    io.to(oldRoom).to(newRoom).emit("notice_updated", notice);

    notifyUnreadCounts(io, [oldDepartment, notice.targetDepartment]);

    res.status(200).json({
      success: true,
      message: "Notice updated successfully",
      notice
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


// DELETE NOTICE (Admin)
export const deleteNotice = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid notice ID"
      });
    }

    const notice = await Notice.findById(id);

    if (!notice) {
      return res.status(404).json({
        success: false,
        message: "Notice not found"
      });
    }

    const room = getRoomName(notice.targetDepartment);

    await NoticeResponse.deleteMany({
      noticeId: notice._id
    });

    await Notice.findByIdAndDelete(id);

    const io = req.app.get("io");

    io.to(room).emit("notice_deleted", {
      noticeId: notice._id
    });

    notifyUnreadCounts(io, [notice.targetDepartment]);

    res.status(200).json({
      success: true,
      message: "Notice deleted successfully"
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};