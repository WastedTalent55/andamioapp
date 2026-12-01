
const { OAuth2Client } = require('google-auth-library');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const Auth = require('../models/authModel');
const {
    sendVerificationEmail,
    sendWelcomeEmail
} = require('../services/emailService');

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const client = new OAuth2Client(GOOGLE_CLIENT_ID);

const createJWT = (user) => {
    return jwt.sign(
        {
            userId: user.id,
            tenantId: user.tenant_id
        },
        process.env.JWT_SECRET,
        { expiresIn: '7d' }
    );
};

// REGISTRO CON CORREO
const registerWithEmail = async (req, res) => {
    try {
        const { name, email, password } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({
                success: false,
                message: 'Completa todos los campos.'
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
            return res.status(400).json({
                success: false,
                message: 'Introduce un correo válido.'
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                success: false,
                message: 'La contraseña debe tener al menos 8 caracteres.'
            });
        }

        if (name.trim().length < 2 || name.trim().length > 255) {
            return res.status(400).json({
                success: false,
                message: 'Introduce un nombre válido.'
            });
        }

        const existingUser = await Auth.findUserByEmail(normalizedEmail);

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: 'Este correo ya está registrado.'
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);
        const verificationToken = crypto.randomBytes(32).toString('hex');
        const tokenHash = crypto
            .createHash('sha256')
            .update(verificationToken)
            .digest('hex');

        const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);

        const tenantId = await Auth.createTenant(
            `Estudio de ${name.trim()}`,
            normalizedEmail
        );

        const userId = await Auth.createUser({
            tenant_id: tenantId,
            name: name.trim(),
            email: normalizedEmail,
            password: hashedPassword,
            email_verified: 0,
            verification_token: tokenHash,
            verification_expires: expires
        });

        await sendVerificationEmail(
            normalizedEmail,
            name.trim(),
            verificationToken
        );

        return res.status(201).json({
            success: true,
            message: 'Cuenta creada. Revisa tu correo para verificarla.'
        });

    } catch (error) {
        console.error('Error en registro:', error);

        return res.status(500).json({
            success: false,
            message: 'No se pudo completar el registro. Inténtalo nuevamente.'
        });
    }
};

// VERIFICAR CORREO

const verifyEmail = async (req, res) => {
    try {
        const { token } = req.query;

        if (!token || typeof token !== 'string') {
            return res.status(400).json({
                success: false,
                message: 'El enlace de verificación no es válido.'
            });
        }

        const tokenHash = crypto
            .createHash('sha256')
            .update(token)
            .digest('hex');

        const user = await Auth.verifyUserEmail(tokenHash);

        if (!user) {
            return res.status(400).json({
                success: false,
                message: 'El enlace expiró o ya fue utilizado.'
            });
        }

        try {
            await sendWelcomeEmail(user.email, user.name);
        } catch (emailError) {
            console.error(
                'No se pudo enviar el correo de bienvenida:',
                emailError.message
            );
        }

        return res.json({
            success: true,
            message: 'Tu correo fue verificado correctamente. ¡Bienvenido a Andamio!'
        });

    } catch (error) {
        console.error('Error verificando correo:', error);

        return res.status(500).json({
            success: false,
            message: 'No se pudo verificar el correo.'
        });
    }
};

// INICIAR SESIÓN CON CORREO
const loginWithEmail = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: 'Introduce tu correo y contraseña.'
            });
        }

        const user = await Auth.findUserByEmail(email.trim().toLowerCase());

        if (!user || !user.password) {
            return res.status(401).json({
                success: false,
                message: 'Correo o contraseña incorrectos.'
            });
        }

        const passwordMatches = await bcrypt.compare(password, user.password);

        if (!passwordMatches) {
            return res.status(401).json({
                success: false,
                message: 'Correo o contraseña incorrectos.'
            });
        }

        if (!user.email_verified) {
            return res.status(403).json({
                success: false,
                message: 'Primero debes verificar tu correo electrónico.'
            });
        }

        const token = createJWT(user);

        return res.json({
            success: true,
            token,
            tenant_id: user.tenant_id,
            user_name: user.name
        });

    } catch (error) {
        console.error('Error en inicio de sesión:', error);

        return res.status(500).json({
            success: false,
            message: 'No se pudo iniciar sesión.'
        });
    }
};

// GOOGLE
const googleLogin = async (req, res) => {
    try {
        const { token } = req.body;

        const ticket = await client.verifyIdToken({
            idToken: token,
            audience: GOOGLE_CLIENT_ID
        });

        const payload = ticket.getPayload();

        const {
            sub: google_id,
            email,
            email_verified,
            name,
            picture
        } = payload;

        if (!email || !email_verified) {
            return res.status(401).json({
                success: false,
                message: 'Google no pudo verificar tu correo.'
            });
        }

        let user = await Auth.findUserByGoogleId(google_id);

        if (user) {
            const tokenJWT = createJWT(user);

            return res.json({
                success: true,
                token: tokenJWT,
                tenant_id: user.tenant_id,
                user_name: user.name
            });
        }

        const existingUser = await Auth.findUserByEmail(email.toLowerCase());

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: 'Este correo ya tiene una cuenta. Inicia sesión con tu método habitual.'
            });
        }

        const tenantId = await Auth.createTenant(
            `Estudio de ${name}`,
            email
        );

        const userId = await Auth.createUser({
            tenant_id: tenantId,
            google_id,
            name,
            email: email.toLowerCase(),
            picture_url: picture,
            email_verified: 1
        });

        const tokenJWT = createJWT({
            id: userId,
            tenant_id: tenantId
        });

        try {
            await sendWelcomeEmail(email, name);
        } catch (emailError) {
            console.error('No se pudo enviar bienvenida:', emailError.message);
        }

        return res.json({
            success: true,
            message: '¡Bienvenido a Andamio!',
            token: tokenJWT,
            tenant_id: tenantId,
            user_name: name
        });

    } catch (error) {
        console.error('Error en autenticación Google:', error);

        return res.status(500).json({
            success: false,
            message: 'Error en autenticación.'
        });
    }
};

module.exports = {
    googleLogin,
    registerWithEmail,
    verifyEmail,
    loginWithEmail
};
