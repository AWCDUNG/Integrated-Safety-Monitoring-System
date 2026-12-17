const jwt = require('jsonwebtoken');

const ALGORITHM = 'HS256';

const getSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET chưa cấu hình hoặc quá ngắn (tối thiểu 32 ký tự)');
  }
  return secret;
};

const generateToken = (userId, roleId, tokenVersion = 0) => {
  return jwt.sign(
    { id: String(userId), role: String(roleId), tv: Number(tokenVersion) || 0 },
    getSecret(),
    { algorithm: ALGORITHM, expiresIn: process.env.JWT_EXPIRES_IN || '1h' }
  );
};

// Dùng chung cho REST middleware và Socket.IO
const verifyJwt = (token) =>
  jwt.verify(token, getSecret(), { algorithms: [ALGORITHM] });

module.exports = { generateToken, verifyJwt };