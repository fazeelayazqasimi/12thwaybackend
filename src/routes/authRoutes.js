const express = require('express');
const rateLimit = require('express-rate-limit');
const authController = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const {
  loginValidator,
  changePasswordValidator,
} = require('../validators/authValidator');

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many authentication attempts, please try again later.' },
});

router.post('/register', authLimiter, (req, res) => {
  res.status(403).json({ success: false, message: 'Public registration is disabled. Contact your Super Admin.' });
});
router.post('/login', authLimiter, loginValidator, validate, authController.login);

router.use(authenticate);
router.get('/me', authController.me);
router.patch('/profile', authController.updateProfile);
router.patch('/change-password', changePasswordValidator, validate, authController.changePassword);

module.exports = router;
