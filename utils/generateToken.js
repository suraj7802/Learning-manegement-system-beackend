const jwt = require('jsonwebtoken');

const generateToken = (payload, expiresIn = '7d') => {
  return jwt.sign(payload, process.env.JWT_SECRET || 'fallback_secret_key', {
    expiresIn,
    issuer: 'lms-backend',
    audience: 'lms-users'
  });
};

const generateAccessToken = (userId, role) => {
  return generateToken(
    { userId, role, type: 'access' },
    process.env.JWT_ACCESS_EXPIRY || '15m'
  );
};

const generateRefreshToken = (userId) => {
  return generateToken(
    { userId, type: 'refresh' },
    process.env.JWT_REFRESH_EXPIRY || '7d'
  );
};

const generateResetToken = (userId, email) => {
  return generateToken(
    { userId, email, type: 'reset' },
    '1h'
  );
};

const generateEmailVerificationToken = (userId, email) => {
  return generateToken(
    { userId, email, type: 'email_verification' },
    '24h'
  );
};

const verifyToken = (token, expectedType = null) => {
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret_key');
    
    if (expectedType && decoded.type !== expectedType) {
      throw new Error(`Invalid token type. Expected: ${expectedType}, Got: ${decoded.type}`);
    }
    
    return decoded;
  } catch (error) {
    throw new Error(`Token verification failed: ${error.message}`);
  }
};

const decodeToken = (token) => {
  try {
    return jwt.decode(token);
  } catch (error) {
    throw new Error(`Token decode failed: ${error.message}`);
  }
};

module.exports = {
  generateToken,
  generateAccessToken,
  generateRefreshToken,
  generateResetToken,
  generateEmailVerificationToken,
  verifyToken,
  decodeToken
};