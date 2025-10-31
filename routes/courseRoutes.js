const express = require('express');
const {
  getAllCourses,
  getCourse,
  createCourse,
  updateCourse,
  deleteCourse,
  togglePublishCourse,
  getInstructorCourses,
  getCategories,
  getCourseStats
} = require('../controllers/courseController');
const {
  authenticateToken,
  requireInstructor,
  optionalAuth
} = require('../middleware/authMiddleware');

const router = express.Router();

// Public/Optional auth routes
router.get('/', optionalAuth, getAllCourses);
router.get('/categories', getCategories);
router.get('/:id', optionalAuth, getCourse);

// Protected routes (require authentication)
router.use(authenticateToken);

// Instructor routes
router.post('/', requireInstructor, createCourse);
router.get('/instructor/my-courses', requireInstructor, getInstructorCourses);
router.put('/:id', requireInstructor, updateCourse);
router.delete('/:id', requireInstructor, deleteCourse);
router.patch('/:id/publish', requireInstructor, togglePublishCourse);
router.get('/:id/stats', requireInstructor, getCourseStats);

module.exports = router;