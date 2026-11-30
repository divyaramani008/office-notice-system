
import User from "../models/User.js";
import Notice from "../models/Notice.js";
import NoticeResponse from "../models/NoticeResponse.js";

// ======================================
// ADMIN DASHBOARD STATISTICS
// ======================================

export const getDashboardStats = async (req, res) => {
  try {
    const now = new Date();

    const totalEmployees = await User.countDocuments({
      role: "employee"
    });

    const totalAdmins = await User.countDocuments({
      role: "admin"
    });

    const totalNotices = await Notice.countDocuments();

    const activeNotices = await Notice.countDocuments({
      $or: [
        { expiresAt: null },
        { expiresAt: { $gt: now } }
      ]
    });

    const urgentNotices = await Notice.countDocuments({
      priority: "Urgent",
      $or: [
        { expiresAt: null },
        { expiresAt: { $gt: now } }
      ]
    });

    const importantNotices = await Notice.countDocuments({
      priority: "Important",
      $or: [
        { expiresAt: null },
        { expiresAt: { $gt: now } }
      ]
    });

    // Department statistics
    const departmentStats = await User.aggregate([
      { $match: { role: "employee" } },
      {
        $group: {
          _id: "$department",
          totalEmployees: { $sum: 1 }
        }
      }
    ]);

    // Recent notices
    const recentNotices = await Notice.find()
      .populate("createdBy", "name email")
      .sort({ createdAt: -1 })
      .limit(5);

    // Read and acknowledgement statistics
    const totalAcknowledgements =
      await NoticeResponse.countDocuments({
        acknowledged: true
      });

    const totalReads =
      await NoticeResponse.countDocuments({
        isRead: true
      });

    res.status(200).json({
      success: true,
      stats: {
        totalEmployees,
        totalAdmins,
        totalNotices,
        activeNotices,
        urgentNotices,
        importantNotices,
        totalAcknowledgements,
        totalReads
      },
      departmentStats,
      recentNotices
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


// ======================================
// NOTICE ACKNOWLEDGEMENT DETAILS
// ======================================

export const getNoticeAcknowledgements = async (req, res) => {
  try {
    const notice = await Notice.findById(req.params.id);

    if (!notice) {
      return res.status(404).json({
        message: "Notice not found"
      });
    }

    const responses = await NoticeResponse.find({
      noticeId: notice._id
    }).populate("userId", "name email department");

    const acknowledgedEmployees = responses
      .filter(item => item.acknowledged)
      .map(item => item.userId);

    const pendingEmployees = await User.find({
      role: "employee",
      ...(notice.targetDepartment !== "All Employees"
        ? { department: notice.targetDepartment }
        : {}),
      _id: {
        $nin: acknowledgedEmployees.map(user => user._id)
      }
    }).select("name email department");

    res.status(200).json({
      success: true,
      totalResponses: responses.length,
      totalAcknowledged: acknowledgedEmployees.length,
      acknowledgedEmployees,
      pendingEmployees
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};
