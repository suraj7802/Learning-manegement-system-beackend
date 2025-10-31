const express = require('express');
const {
  enrollInCourse,
  getStudentEnrollments,
  getCourseEnrollments,
  updateEnrollmentProgress,
  dropFromCourse,
  updateEnrollmentStatus,
  getEnrollment
} = require('../controllers/enrollmentController');
const {
  authenticateToken,
  authorizeRoles,
  requireAuthenticated,
  requireInstructor
} = require('../middleware/authMiddleware');

const router = express.Router();

// All routes require authentication
router.use(authenticateToken);

// Student routes
router.post('/courses/:courseId/enroll', authorizeRoles('student'), enrollInCourse);
router.get('/my-enrollments', requireAuthenticated, getStudentEnrollments);
router.put('/:id/progress', requireAuthenticated, updateEnrollmentProgress);
router.put('/:id/drop', authorizeRoles('student'), dropFromCourse);

// Instructor/Admin routes
router.get('/courses/:courseId', requireInstructor, getCourseEnrollments);
router.put('/:id/status', requireInstructor, updateEnrollmentStatus);

// General routes
router.get('/:id', requireAuthenticated, getEnrollment);

module.exports = router;