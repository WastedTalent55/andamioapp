
const { sendEmail } = require('../config/mailer');

const sendVerificationEmail = async (email, name, token) => {
    const verificationUrl =
        `${process.env.FRONTEND_URL}/verify-email?token=${encodeURIComponent(token)}`;

    await sendEmail({
        to: email,
        subject: 'Verifica tu correo electrónico - Andamio',
        html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; color: #1e293b;">
                <h1 style="color: #0f172a;">¡Bienvenido a Andamio, ${name}!</h1>
                <p>Gracias por crear tu cuenta. Para comenzar, confirma tu dirección de correo electrónico.</p>
                <p style="margin: 30px 0;">
                    <a href="${verificationUrl}"
                       style="background: #22D3EE; color: #0f172a; padding: 14px 24px; text-decoration: none; border-radius: 8px; font-weight: bold;">
                        Verificar mi correo
                    </a>
                </p>
                <p>Este enlace caduca en 24 horas.</p>
                <p>Si no creaste esta cuenta, puedes ignorar este mensaje.</p>
                <p>El equipo de Andamio</p>
            </div>
        `
    });
};

const sendWelcomeEmail = async (email, name) => {
    await sendEmail({
        to: email,
        subject: '¡Tu infraestructura está lista! - Andamio',
        html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; color: #1e293b;">
                <h1>¡Hola, ${name}!</h1>
                <p>Tu cuenta de Andamio está lista.</p>
                <p>Ahora puedes organizar tus clientes, evaluaciones y cotizaciones desde un solo lugar.</p>
                <p>¡Gracias por confiar en Andamio!</p>
            </div>
        `
    });
};

module.exports = {
    sendVerificationEmail,
    sendWelcomeEmail
};
