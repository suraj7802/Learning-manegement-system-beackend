const express = require('express');
const {
  registerUser,
  loginUser,
  refreshToken,
  getProfile,
  updateProfile,
  changePassword,
  getDashboard,
  getAllUsers,
  updateUserStatus
} = require('../controllers/userController');
const {
  authenticateToken,
  requireAdmin,
  requireAuthenticated,
  userRateLimit
} = require('../middleware/authMiddleware');

const router = express.Router();

// Public routes
router.post('/register', userRateLimit(5, 15 * 60 * 1000), registerUser);
router.post('/login', userRateLimit(10, 15 * 60 * 1000), loginUser);
router.post('/refresh-token', refreshToken);

// Protected routes (require authentication)
router.use(authenticateToken);

// User profile routes
router.get('/profile', requireAuthenticated, getProfile);
router.put('/profile', requireAuthenticated, updateProfile);
router.put('/change-password', requireAuthenticated, changePassword);
router.get('/dashboard', requireAuthenticated, getDashboard);

// Admin routes
router.get('/all', requireAdmin, getAllUsers);
router.put('/:userId/status', requireAdmin, updateUserStatus);

module.exports = router;