import mongoose from "mongoose";
import Notice from "../models/Notice.js";
import NoticeResponse from "../models/NoticeResponse.js";
import User from "../models/User.js";

// Check notice access
const checkNoticeAccess = (notice, user) => {
  return (
    notice.targetDepartment === "All Employees" ||
    notice.targetDepartment === user.department
  );
};

// Calculate unread count (also used by noticeController)
export const getUnreadCount = async (user) => {
  const notices = await Notice.find({
    $and: [
      {
        $or: [
          { targetDepartment: "All Employees" },
          { targetDepartment: user.department }
        ]
      },
      {
        $or: [
          { expiresAt: null },
          { expiresAt: { $gt: new Date() } }
        ]
      }
    ]
  }).select("_id");

  const ids = notices.map(n => n._id);

  const readCount = await NoticeResponse.countDocuments({
    userId: user._id,
    noticeId: { $in: ids },
    isRead: true
  });

  return Math.max(0, ids.length - readCount);
};

// GET EMPLOYEE NOTICES
export const getEmployeeNotices = async (req, res) => {
  try {
    const now = new Date();

    const notices = await Notice.find({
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
            { expiresAt: { $gt: now } }
          ]
        }
      ]
    })
      .populate("createdBy", "name email")
      .sort({ createdAt: -1 });

    const noticeIds = notices.map(n => n._id);

    const responses = await NoticeResponse.find({
      userId: req.user._id,
      noticeId: { $in: noticeIds }
    });

    const responseMap = new Map(
      responses.map(item => [
        item.noticeId.toString(),
        item
      ])
    );

    const formattedNotices = notices.map(notice => {
      const response = responseMap.get(notice._id.toString());

      return {
        ...notice.toObject(),
        isRead: response?.isRead || false,
        acknowledged: response?.acknowledged || false,
        readAt: response?.readAt || null,
        acknowledgedAt: response?.acknowledgedAt || null
      };
    });

    res.status(200).json({
      success: true,
      total: formattedNotices.length,
      unreadCount: formattedNotices.filter(n => !n.isRead).length,
      acknowledgedCount: formattedNotices.filter(n => n.acknowledged).length,
      notices: formattedNotices
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// MARK NOTICE AS READ
export const markNoticeAsRead = async (req, res) => {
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

    if (!checkNoticeAccess(notice, req.user)) {
      return res.status(403).json({
        success: false,
        message: "Access denied"
      });
    }

    if (notice.expiresAt && notice.expiresAt <= new Date()) {
      return res.status(400).json({
        success: false,
        message: "Notice expired"
      });
    }

    // Already read → keep the first read time, don't notify admin again
    const existing = await NoticeResponse.findOne({
      noticeId: notice._id,
      userId: req.user._id
    });

    if (existing?.isRead) {
      const unreadCount = await getUnreadCount(req.user);

      return res.status(200).json({
        success: true,
        message: "Notice already marked as read",
        response: existing,
        unreadCount
      });
    }

    const response = await NoticeResponse.findOneAndUpdate(
      {
        noticeId: notice._id,
        userId: req.user._id
      },
      {
        $set: {
          isRead: true,
          readAt: new Date()
        },
        $setOnInsert: {
          acknowledged: false,
          acknowledgedAt: null
        }
      },
      {
        returnDocument: "after",
        upsert: true,
        runValidators: true
      }
    );

    const unreadCount = await getUnreadCount(req.user);
    const io = req.app.get("io");

    if (io) {
      io.to("admins").emit("notice_read", {
        noticeId: id,
        noticeTitle: notice.title,
        userId: req.user._id,
        userName: req.user.name,
        readAt: response.readAt
      });

      io.to(`user:${req.user._id}`).emit(
        "unread_count_updated",
        { unreadCount }
      );
    }

    res.status(200).json({
      success: true,
      message: "Notice marked as read",
      response,
      unreadCount
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// ACKNOWLEDGE NOTICE
export const acknowledgeNotice = async (req, res) => {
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

    if (!checkNoticeAccess(notice, req.user)) {
      return res.status(403).json({
        success: false,
        message: "Access denied"
      });
    }

    if (notice.expiresAt && notice.expiresAt <= new Date()) {
      return res.status(400).json({
        success: false,
        message: "Notice expired"
      });
    }

    if (!["Important", "Urgent"].includes(notice.priority)) {
      return res.status(400).json({
        success: false,
        message: "Acknowledgement not required"
      });
    }

    if (
      notice.acknowledgementDeadline &&
      notice.acknowledgementDeadline < new Date()
    ) {
      return res.status(400).json({
        success: false,
        message: "Acknowledgement deadline passed"
      });
    }

    // Each employee can acknowledge a notice only once
    const existing = await NoticeResponse.findOne({
      noticeId: notice._id,
      userId: req.user._id
    });

    if (existing?.acknowledged) {
      return res.status(400).json({
        success: false,
        message: "You have already acknowledged this notice"
      });
    }

    const now = new Date();

    const response = await NoticeResponse.findOneAndUpdate(
      {
        noticeId: notice._id,
        userId: req.user._id,
        acknowledged: { $ne: true }
      },
      {
        $set: {
          acknowledged: true,
          acknowledgedAt: now,
          isRead: true,
          readAt: existing?.readAt || now // keep first read time
        }
      },
      {
        returnDocument: "after",
        upsert: true,
        runValidators: true
      }
    );

    const unreadCount = await getUnreadCount(req.user);
    const io = req.app.get("io");

    if (io) {
      io.to("admins").emit("notice_acknowledged", {
        noticeId: id,
        noticeTitle: notice.title,
        userId: req.user._id,
        userName: req.user.name,
        acknowledgedAt: response.acknowledgedAt
      });

      io.to(`user:${req.user._id}`).emit(
        "unread_count_updated",
        { unreadCount }
      );
    }

    res.status(200).json({
      success: true,
      message: "Notice acknowledged successfully",
      response,
      unreadCount
    });

  } catch (error) {
    // Two clicks at the same time → unique index blocks the second one
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: "You have already acknowledged this notice"
      });
    }

    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// ADMIN: NOTICE DETAILS — who read, who acknowledged, who is pending
export const getNoticeResponses = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid notice ID"
      });
    }

    const notice = await Notice.findById(id)
      .populate("createdBy", "name email");

    if (!notice) {
      return res.status(404).json({
        success: false,
        message: "Notice not found"
      });
    }

    const departmentFilter =
      notice.targetDepartment === "All Employees"
        ? {}
        : { department: notice.targetDepartment };

    // All employees this notice is meant for
    const employees = await User.find({
      role: "employee",
      ...departmentFilter
    })
      .select("name email department")
      .sort({ name: 1 });

    const responses = await NoticeResponse.find({ noticeId: id });

    const responseMap = new Map(
      responses.map(item => [item.userId.toString(), item])
    );

    // Read / acknowledgement status of each employee
    const employeeStatus = employees.map(employee => {
      const response = responseMap.get(employee._id.toString());

      return {
        _id: employee._id,
        name: employee.name,
        email: employee.email,
        department: employee.department,
        isRead: response?.isRead || false,
        readAt: response?.readAt || null,
        acknowledged: response?.acknowledged || false,
        acknowledgedAt: response?.acknowledgedAt || null
      };
    });

    const totalEmployees = employeeStatus.length;
    const readCount = employeeStatus.filter(item => item.isRead).length;
    const acknowledgedCount = employeeStatus.filter(item => item.acknowledged).length;

    res.status(200).json({
      success: true,
      notice,
      requiresAcknowledgement: notice.priority !== "Normal",
      totalEmployees,
      readCount,
      unreadCount: totalEmployees - readCount,
      acknowledgedCount,
      pendingAcknowledgements: totalEmployees - acknowledgedCount,
      acknowledgedEmployees: employeeStatus.filter(item => item.acknowledged),
      pendingEmployees: employeeStatus.filter(item => !item.acknowledged),
      employees: employeeStatus
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};