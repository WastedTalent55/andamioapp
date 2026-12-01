
const express = require('express');
const router = express.Router();

const authController = require('../controllers/authController');

router.post('/google', authController.googleLogin);

router.post('/register', authController.registerWithEmail);

router.get('/verify-email', authController.verifyEmail);

router.post('/login', authController.loginWithEmail);

module.exports = router;
