const Assignment = require('../models/Assignment');
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');

// Get assignments for a course
const getCourseAssignments = async (req, res) => {
  try {
    const { courseId } = req.params;
    const { type, status } = req.query;

    // Check if course exists
    const course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({
        success: false,
        message: 'Course not found'
      });
    }

    // Build filter
    const filter = { course: courseId };
    if (type) filter.type = type;

    // For students, only show published assignments
    if (req.user.role === 'student') {
      filter.isPublished = true;
      
      // Check if student is enrolled in the course
      const enrollment = await Enrollment.findOne({
        student: req.user.userId,
        course: courseId,
        status: 'active'
      });

      if (!enrollment) {
        return res.status(403).json({
          success: false,
          message: 'You must be enrolled in this course to view assignments'
        });
      }
    }

    let assignments = await Assignment.find(filter)
      .populate('instructor', 'firstName lastName')
      .sort({ dueDate: 1 });

    // For students, add submission status
    if (req.user.role === 'student') {
      assignments = assignments.map(assignment => {
        const submission = assignment.getStudentSubmission(req.user.userId);
        return {
          ...assignment.toObject(),
          submissionStatus: submission ? 'submitted' : 'not_submitted',
          userSubmission: submission || null
        };
      });
    }

    res.status(200).json({
      success: true,
      data: assignments
    });
  } catch (error) {
    console.error('Get course assignments error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching assignments',
      error: error.message
    });
  }
};

// Get single assignment
const getAssignment = async (req, res) => {
  try {
    const { id } = req.params;

    const assignment = await Assignment.findById(id)
      .populate('course', 'title instructor')
      .populate('instructor', 'firstName lastName profileImage');

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: 'Assignment not found'
      });
    }

    // Check access permissions
    let canAccess = false;

    if (req.user.role === 'admin') {
      canAccess = true;
    } else if (req.user.role === 'instructor') {
      canAccess = assignment.instructor._id.toString() === req.user.userId.toString();
    } else if (req.user.role === 'student') {
      // Check if student is enrolled and assignment is published
      const enrollment = await Enrollment.findOne({
        student: req.user.userId,
        course: assignment.course._id,
        status: 'active'
      });
      canAccess = enrollment && assignment.isPublished;
    }

    if (!canAccess) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }

    // For students, add their submission
    let responseData = assignment.toObject();
    if (req.user.role === 'student') {
      const submission = assignment.getStudentSubmission(req.user.userId);
      responseData.userSubmission = submission || null;
      responseData.submissionStatus = submission ? 'submitted' : 'not_submitted';
      
      // Remove other students' submissions for privacy
      delete responseData.submissions;
    }

    res.status(200).json({
      success: true,
      data: responseData
    });
  } catch (error) {
    console.error('Get assignment error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching assignment',
      error: error.message
    });
  }
};

// Create new assignment (Instructor/Admin only)
const createAssignment = async (req, res) => {
  try {
    const { courseId } = req.params;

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
        message: 'You can only create assignments for your own courses'
      });
    }

    const assignment = new Assignment({
      ...req.body,
      course: courseId,
      instructor: req.user.userId
    });

    await assignment.save();

    const populatedAssignment = await Assignment.findById(assignment._id)
      .populate('course', 'title')
      .populate('instructor', 'firstName lastName');

    res.status(201).json({
      success: true,
      message: 'Assignment created successfully',
      data: populatedAssignment
    });
  } catch (error) {
    console.error('Create assignment error:', error);
    res.status(500).json({
      success: false,
      message: 'Error creating assignment',
      error: error.message
    });
  }
};

// Update assignment (Instructor/Admin only)
const updateAssignment = async (req, res) => {
  try {
    const { id } = req.params;

    const assignment = await Assignment.findById(id);
    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: 'Assignment not found'
      });
    }

    // Check if user owns the assignment or is admin
    if (assignment.instructor.toString() !== req.user.userId.toString() && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'You can only update your own assignments'
      });
    }

    const updatedAssignment = await Assignment.findByIdAndUpdate(
      id,
      req.body,
      { new: true, runValidators: true }
    ).populate('course', 'title')
     .populate('instructor', 'firstName lastName');

    res.status(200).json({
      success: true,
      message: 'Assignment updated successfully',
      data: updatedAssignment
    });
  } catch (error) {
    console.error('Update assignment error:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating assignment',
      error: error.message
    });
  }
};

// Delete assignment (Instructor/Admin only)
const deleteAssignment = async (req, res) => {
  try {
    const { id } = req.params;

    const assignment = await Assignment.findById(id);
    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: 'Assignment not found'
      });
    }

    // Check if user owns the assignment or is admin
    if (assignment.instructor.toString() !== req.user.userId.toString() && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'You can only delete your own assignments'
      });
    }

    // Check if assignment has submissions
    if (assignment.submissions && assignment.submissions.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete assignment with existing submissions'
      });
    }

    await Assignment.findByIdAndDelete(id);

    res.status(200).json({
      success: true,
      message: 'Assignment deleted successfully'
    });
  } catch (error) {
    console.error('Delete assignment error:', error);
    res.status(500).json({
      success: false,
      message: 'Error deleting assignment',
      error: error.message
    });
  }
};

// Submit assignment (Student only)
const submitAssignment = async (req, res) => {
  try {
    const { id } = req.params;
    const { content, attachments } = req.body;

    const assignment = await Assignment.findById(id);
    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: 'Assignment not found'
      });
    }

    // Check if student is enrolled
    const enrollment = await Enrollment.findOne({
      student: req.user.userId,
      course: assignment.course,
      status: 'active'
    });

    if (!enrollment) {
      return res.status(403).json({
        success: false,
        message: 'You must be enrolled in this course to submit assignments'
      });
    }

    // Check if assignment accepts submissions
    if (!assignment.acceptsSubmissions()) {
      return res.status(400).json({
        success: false,
        message: 'Assignment is not accepting submissions'
      });
    }

    // Check if student already has a submission
    const existingSubmission = assignment.getStudentSubmission(req.user.userId);
    if (existingSubmission && assignment.maxAttempts <= existingSubmission.attempts) {
      return res.status(400).json({
        success: false,
        message: 'Maximum number of attempts reached'
      });
    }

    // Create submission
    const isLate = new Date() > assignment.dueDate;
    const submission = {
      student: req.user.userId,
      content,
      attachments: attachments || [],
      isLate,
      attempts: existingSubmission ? existingSubmission.attempts + 1 : 1
    };

    if (existingSubmission) {
      // Update existing submission
      const submissionIndex = assignment.submissions.findIndex(
        sub => sub.student.toString() === req.user.userId.toString()
      );
      assignment.submissions[submissionIndex] = submission;
    } else {
      // Add new submission
      assignment.submissions.push(submission);
    }

    await assignment.save();

    res.status(200).json({
      success: true,
      message: 'Assignment submitted successfully',
      data: {
        submission,
        isLate
      }
    });
  } catch (error) {
    console.error('Submit assignment error:', error);
    res.status(500).json({
      success: false,
      message: 'Error submitting assignment',
      error: error.message
    });
  }
};

// Grade assignment (Instructor/Admin only)
const gradeAssignment = async (req, res) => {
  try {
    const { id, submissionId } = req.params;
    const { score, feedback } = req.body;

    const assignment = await Assignment.findById(id);
    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: 'Assignment not found'
      });
    }

    // Check if user owns the assignment or is admin
    if (assignment.instructor.toString() !== req.user.userId.toString() && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'You can only grade submissions for your own assignments'
      });
    }

    const submission = assignment.submissions.id(submissionId);
    if (!submission) {
      return res.status(404).json({
        success: false,
        message: 'Submission not found'
      });
    }

    // Validate score
    if (score < 0 || score > assignment.totalPoints) {
      return res.status(400).json({
        success: false,
        message: `Score must be between 0 and ${assignment.totalPoints}`
      });
    }

    // Update submission
    submission.score = score;
    submission.feedback = feedback;
    submission.gradedBy = req.user.userId;
    submission.gradedAt = new Date();

    await assignment.save();

    // Update assignment statistics
    await assignment.calculateStatistics();

    res.status(200).json({
      success: true,
      message: 'Assignment graded successfully',
      data: submission
    });
  } catch (error) {
    console.error('Grade assignment error:', error);
    res.status(500).json({
      success: false,
      message: 'Error grading assignment',
      error: error.message
    });
  }
};

// Get assignment submissions (Instructor/Admin only)
const getAssignmentSubmissions = async (req, res) => {
  try {
    const { id } = req.params;
    const { graded, page = 1, limit = 20 } = req.query;

    const assignment = await Assignment.findById(id)
      .populate('submissions.student', 'firstName lastName email profileImage');

    if (!assignment) {
      return res.status(404).json({
        success: false,
        message: 'Assignment not found'
      });
    }

    // Check if user owns the assignment or is admin
    if (assignment.instructor.toString() !== req.user.userId.toString() && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'You can only view submissions for your own assignments'
      });
    }

    let submissions = assignment.submissions;

    // Filter by graded status if specified
    if (graded === 'true') {
      submissions = submissions.filter(sub => sub.score !== null);
    } else if (graded === 'false') {
      submissions = submissions.filter(sub => sub.score === null);
    }

    // Pagination
    const total = submissions.length;
    const startIndex = (page - 1) * limit;
    const endIndex = startIndex + parseInt(limit);
    submissions = submissions.slice(startIndex, endIndex);

    res.status(200).json({
      success: true,
      data: {
        assignment: {
          id: assignment._id,
          title: assignment.title,
          totalPoints: assignment.totalPoints,
          dueDate: assignment.dueDate
        },
        submissions,
        statistics: assignment.statistics,
        pagination: {
          currentPage: parseInt(page),
          totalPages: Math.ceil(total / limit),
          totalSubmissions: total,
          hasNext: page < Math.ceil(total / limit),
          hasPrev: page > 1
        }
      }
    });
  } catch (error) {
    console.error('Get assignment submissions error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching assignment submissions',
      error: error.message
    });
  }
};

module.exports = {
  getCourseAssignments,
  getAssignment,
  createAssignment,
  updateAssignment,
  deleteAssignment,
  submitAssignment,
  gradeAssignment,
  getAssignmentSubmissions
};