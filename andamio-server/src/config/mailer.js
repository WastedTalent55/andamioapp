
const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
    host: process.env.BREVO_SMTP_HOST,
    port: Number(process.env.BREVO_SMTP_PORT || 587),
    secure: false,
    auth: {
        user: process.env.BREVO_SMTP_USER,
        pass: process.env.BREVO_SMTP_PASS
    }
});

const sendEmail = async ({ to, subject, html }) => {
    return transporter.sendMail({
        from: {
            name: process.env.BREVO_FROM_NAME || 'Andamio',
            address: process.env.BREVO_FROM_EMAIL
        },
        to,
        subject,
        html
    });
};

module.exports = { transporter, sendEmail };
