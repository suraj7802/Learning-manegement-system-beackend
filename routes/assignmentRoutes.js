const express = require('express');
const {
  getCourseAssignments,
  getAssignment,
  createAssignment,
  updateAssignment,
  deleteAssignment,
  submitAssignment,
  gradeAssignment,
  getAssignmentSubmissions
} = require('../controllers/assignmentController');
const {
  authenticateToken,
  authorizeRoles,
  requireInstructor
} = require('../middleware/authMiddleware');

const router = express.Router();

// All routes require authentication
router.use(authenticateToken);

// Course assignments
router.get('/courses/:courseId', getCourseAssignments);
router.post('/courses/:courseId', requireInstructor, createAssignment);

// Individual assignment operations
router.get('/:id', getAssignment);
router.put('/:id', requireInstructor, updateAssignment);
router.delete('/:id', requireInstructor, deleteAssignment);

// Student submission routes
router.post('/:id/submit', authorizeRoles('student'), submitAssignment);

// Instructor grading routes
router.get('/:id/submissions', requireInstructor, getAssignmentSubmissions);
router.put('/:id/submissions/:submissionId/grade', requireInstructor, gradeAssignment);

module.exports = router;