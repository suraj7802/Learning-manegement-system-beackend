const Enrollment = require('../models/Enrollment');
const Course = require('../models/Course');
const User = require('../models/User');

// Enroll in a course
const enrollInCourse = async (req, res) => {
  try {
    const { courseId } = req.params;
    const studentId = req.user.userId;

    // Check if course exists and is published
    const course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({
        success: false,
        message: 'Course not found'
      });
    }

    if (!course.isPublished) {
      return res.status(400).json({
        success: false,
        message: 'Course is not published'
      });
    }

    // Check if enrollment is available
    if (!course.canEnroll()) {
      return res.status(400).json({
        success: false,
        message: 'Course enrollment is not available'
      });
    }

    // Check if already enrolled
    const existingEnrollment = await Enrollment.findOne({
      student: studentId,
      course: courseId
    });

    if (existingEnrollment) {
      return res.status(400).json({
        success: false,
        message: 'Already enrolled in this course'
      });
    }

    // Create enrollment
    const enrollment = new Enrollment({
      student: studentId,
      course: courseId,
      paymentStatus: course.price > 0 ? 'pending' : 'paid'
    });

    await enrollment.save();

    // Update course enrollment count
    await Course.findByIdAndUpdate(courseId, {
      $inc: { currentEnrollments: 1 }
    });

    // Add course to student's enrolled courses
    await User.findByIdAndUpdate(studentId, {
      $push: { enrolledCourses: courseId }
    });

    const populatedEnrollment = await Enrollment.findById(enrollment._id)
      .populate('course', 'title instructor startDate endDate price')
      .populate('student', 'firstName lastName email');

    res.status(201).json({
      success: true,
      message: 'Successfully enrolled in course',
      data: populatedEnrollment
    });
  } catch (error) {
    console.error('Enrollment error:', error);
    res.status(500).json({
      success: false,
      message: 'Error enrolling in course',
      error: error.message
    });
  }
};

// Get student's enrollments
const getStudentEnrollments = async (req, res) => {
  try {
    const studentId = req.user.userId;
    const { status, page = 1, limit = 10 } = req.query;

    const filter = { student: studentId };
    if (status) filter.status = status;

    const enrollments = await Enrollment.find(filter)
      .populate('course', 'title instructor startDate endDate thumbnail category level')
      .sort({ enrollmentDate: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Enrollment.countDocuments(filter);

    res.status(200).json({
      success: true,
      data: {
        enrollments,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(total / limit),
          totalEnrollments: total,
          hasNext: page < Math.ceil(total / limit),
          hasPrev: page > 1
        }
      }
    });
  } catch (error) {
    console.error('Get student enrollments error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching enrollments',
      error: error.message
    });
  }
};

// Get course enrollments (Instructor/Admin only)
const getCourseEnrollments = async (req, res) => {
  try {
    const { courseId } = req.params;
    const { status, page = 1, limit = 10 } = req.query;

    // Check if course exists
    const course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({
        success: false,
        message: 'Course not found'
      });
    }

    // Check if user owns the course or is admin
    if (course.instructor.toString() !== req.user.userId.toString() && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'You can only view enrollments for your own courses'
      });
    }

    const filter = { course: courseId };
    if (status) filter.status = status;

    const enrollments = await Enrollment.find(filter)
      .populate('student', 'firstName lastName email profileImage')
      .sort({ enrollmentDate: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Enrollment.countDocuments(filter);

    res.status(200).json({
      success: true,
      data: {
        enrollments,
        course: {
          id: course._id,
          title: course.title,
          instructor: course.instructor
        },
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(total / limit),
          totalEnrollments: total,
          hasNext: page < Math.ceil(total / limit),
          hasPrev: page > 1
        }
      }
    });
  } catch (error) {
    console.error('Get course enrollments error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching course enrollments',
      error: error.message
    });
  }
};

// Update enrollment progress
const updateEnrollmentProgress = async (req, res) => {
  try {
    const { id } = req.params;
    const { progress } = req.body;

    if (progress < 0 || progress > 100) {
      return res.status(400).json({
        success: false,
        message: 'Progress must be between 0 and 100'
      });
    }

    const enrollment = await Enrollment.findById(id);
    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message: 'Enrollment not found'
      });
    }

    // Check if user owns the enrollment or is instructor/admin
    const course = await Course.findById(enrollment.course);
    const canUpdate = enrollment.student.toString() === req.user.userId.toString() ||
                     course.instructor.toString() === req.user.userId.toString() ||
                     req.user.role === 'admin';

    if (!canUpdate) {
      return res.status(403).json({
        success: false,
        message: 'You can only update your own enrollment progress'
      });
    }

    await enrollment.updateProgress(progress);

    const updatedEnrollment = await Enrollment.findById(id)
      .populate('course', 'title')
      .populate('student', 'firstName lastName');

    res.status(200).json({
      success: true,
      message: 'Enrollment progress updated successfully',
      data: updatedEnrollment
    });
  } catch (error) {
    console.error('Update enrollment progress error:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating enrollment progress',
      error: error.message
    });
  }
};

// Drop from course
const dropFromCourse = async (req, res) => {
  try {
    const { id } = req.params;

    const enrollment = await Enrollment.findById(id);
    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message: 'Enrollment not found'
      });
    }

    // Check if user owns the enrollment
    if (enrollment.student.toString() !== req.user.userId.toString()) {
      return res.status(403).json({
        success: false,
        message: 'You can only drop from your own enrollments'
      });
    }

    if (enrollment.status === 'dropped') {
      return res.status(400).json({
        success: false,
        message: 'Already dropped from this course'
      });
    }

    if (enrollment.status === 'completed') {
      return res.status(400).json({
        success: false,
        message: 'Cannot drop from a completed course'
      });
    }

    enrollment.status = 'dropped';
    await enrollment.save();

    // Update course enrollment count
    await Course.findByIdAndUpdate(enrollment.course, {
      $inc: { currentEnrollments: -1 }
    });

    // Remove course from student's enrolled courses
    await User.findByIdAndUpdate(enrollment.student, {
      $pull: { enrolledCourses: enrollment.course }
    });

    res.status(200).json({
      success: true,
      message: 'Successfully dropped from course',
      data: enrollment
    });
  } catch (error) {
    console.error('Drop from course error:', error);
    res.status(500).json({
      success: false,
      message: 'Error dropping from course',
      error: error.message
    });
  }
};

// Update enrollment status (Instructor/Admin only)
const updateEnrollmentStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, finalScore, grade, notes } = req.body;

    const enrollment = await Enrollment.findById(id).populate('course');
    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message: 'Enrollment not found'
      });
    }

    // Check if user is instructor of the course or admin
    if (enrollment.course.instructor.toString() !== req.user.userId.toString() && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'You can only update enrollments for your own courses'
      });
    }

    // Update enrollment
    if (status) enrollment.status = status;
    if (finalScore !== undefined) enrollment.finalScore = finalScore;
    if (grade) enrollment.grade = grade;
    if (notes) enrollment.notes = notes;

    await enrollment.save();

    const updatedEnrollment = await Enrollment.findById(id)
      .populate('course', 'title')
      .populate('student', 'firstName lastName email');

    res.status(200).json({
      success: true,
      message: 'Enrollment updated successfully',
      data: updatedEnrollment
    });
  } catch (error) {
    console.error('Update enrollment status error:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating enrollment status',
      error: error.message
    });
  }
};

// Get enrollment details
const getEnrollment = async (req, res) => {
  try {
    const { id } = req.params;

    const enrollment = await Enrollment.findById(id)
      .populate('course', 'title description instructor startDate endDate')
      .populate('student', 'firstName lastName email profileImage');

    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message: 'Enrollment not found'
      });
    }

    // Check access permissions
    const canAccess = enrollment.student._id.toString() === req.user.userId.toString() ||
                     enrollment.course.instructor.toString() === req.user.userId.toString() ||
                     req.user.role === 'admin';

    if (!canAccess) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    res.status(200).json({
      success: true,
      data: enrollment
    });
  } catch (error) {
    console.error('Get enrollment error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching enrollment details',
      error: error.message
    });
  }
};

module.exports = {
  enrollInCourse,
  getStudentEnrollments,
  getCourseEnrollments,
  updateEnrollmentProgress,
  dropFromCourse,
  updateEnrollmentStatus,
  getEnrollment
};