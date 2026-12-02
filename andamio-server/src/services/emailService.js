
const { sendEmail } = require('../config/mailer');

// Identidad visual de Andamio
const BRAND = {
    navy: '#0F172A',
    surface: '#1E293B',
    yellow: '#FFB800',
    blue: '#38BDF8',
    green: '#34D399',
    text: '#1E293B',
    muted: '#64748B',
    light: '#F8FAFC'
};

// Evita que nombres introducidos por usuarios rompan el HTML.
const escapeHtml = (value = '') =>
    String(value).replace(/[&<>"']/g, (char) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[char]);

const getAppUrl = () =>
    (process.env.FRONTEND_URL || '').replace(/\/+$/, '');

const getLogoUrl = () =>
    'https://wastedtalent55.github.io/andamioapp/assets/icons/andamio-isotipo.png';

const emailLayout = ({ preheader, eyebrow, content }) => `
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="color-scheme" content="light">
    <title>Andamio</title>
</head>

<body style="
    margin: 0;
    padding: 0;
    background-color: #F1F5F9;
    font-family: Arial, Helvetica, sans-serif;
    color: ${BRAND.text};
">

    <div style="
        display: none;
        max-height: 0;
        overflow: hidden;
        opacity: 0;
        color: transparent;
    ">
        ${preheader}
    </div>

    <table role="presentation" width="100%" cellspacing="0"
        cellpadding="0" border="0"
        style="background-color: #F1F5F9;">

        <tr>
            <td align="center" style="padding: 24px 12px;">

                <table role="presentation" width="100%" cellspacing="0"
                    cellpadding="0" border="0"
                    style="max-width: 720px; background-color: #FFFFFF;
                    border-radius: 16px; overflow: hidden;">

                    <!-- Cabecera de marca -->
                    <tr>
                        <td style="
                            background-color: ${BRAND.navy};
                            padding: 30px 36px;
                            border-bottom: 4px solid ${BRAND.yellow};
                        ">
                            <table role="presentation" width="100%"
                                cellspacing="0" cellpadding="0">
                                <tr>
                                    <td width="46" valign="middle">
                                        <img
                                            src="${getLogoUrl()}"
                                            alt="Andamio"
                                            width="56"
                                            height="56"
                                            style="display:block;width:56px;height:56px;border-radius:9px;background-color:#F8FAFC;"
                                        />
                                    </td>

                                    <td style="padding-left: 12px;"
                                        valign="middle">
                                        <div style="
                                            color: #F8FAFC;
                                            font-size: 24px;
                                            font-weight: 800;
                                            letter-spacing: 2px;
                                        ">ANDAMIO</div>

                                        <div style="
                                            color: #94A3B8;
                                            font-size: 9px;
                                            letter-spacing: 2px;
                                            margin-top: 3px;
                                        ">ESTRUCTURA PARA TU TRABAJO</div>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>

                    <!-- Contenido -->
                    <tr>
                        <td style="padding: 44px 48px 40px;">
                            <div style="
                                color: #B77900;
                                font-size: 13px;
                                font-weight: bold;
                                letter-spacing: 2px;
                                margin-bottom: 16px;
                            ">
                                ${eyebrow}
                            </div>

                            ${content}
                        </td>
                    </tr>

                    <!-- Pie -->
                    <tr>
                        <td style="
                            background-color: ${BRAND.navy};
                            padding: 25px 36px;
                        ">
                            <div style="
                                color: #F8FAFC;
                                font-size: 16px;
                                font-weight: bold;
                                letter-spacing: 1px;
                            ">ANDAMIO</div>

                            <p style="
                                color: #94A3B8;
                                font-size: 16px;
                                line-height: 1.7;
                                margin: 10px 0 16px;
                            ">
                                Menos desorden. Más control sobre tu trabajo.
                            </p>

                            <div style="
                                border-top: 1px solid #334155;
                                padding-top: 16px;
                                color: #64748B;
                                font-size: 13px;
                                line-height: 1.6;
                            ">
                                © ${new Date().getFullYear()} Andamio.
                                Todos los derechos reservados.
                            </div>
                        </td>
                    </tr>

                </table>

                <div style="
                    max-width: 540px;
                    padding: 18px 10px 0;
                    color: #94A3B8;
                    font-size: 13px;
                    line-height: 1.6;
                    text-align: center;
                ">
                    Este correo fue enviado automáticamente por Andamio.
                    Por favor, no respondas directamente a este mensaje.
                </div>

            </td>
        </tr>
    </table>
</body>
</html>
`;


const sendVerificationEmail = async (email, name, token) => {
    const safeName = escapeHtml(name || 'profesional');
    const verificationUrl =
        `${getAppUrl()}/verify-email?token=${encodeURIComponent(token)}`;

    const content = `
        <h1 style="
            margin: 0 0 16px;
            color: ${BRAND.navy};
            font-size: 34px;
            line-height: 1.2;
            letter-spacing: -1px;
        ">
            Tu siguiente paso empieza aquí.
        </h1>

        <p style="
            color: #475569;
            font-size: 22px;
            line-height: 1.8;
            margin: 0 0 18px;
        ">
            ¡Hola, ${safeName}!
        </p>

        <p style="
            color: #475569;
            font-size: 22px;
            line-height: 1.8;
            margin: 0 0 25px;
        ">
            Gracias por crear tu cuenta en Andamio.
            Estamos aquí para ayudarte a organizar tus clientes,
            evaluaciones y cotizaciones desde un solo lugar.
        </p>

        <div style="
            background-color: #FFFBEB;
            border-left: 4px solid ${BRAND.yellow};
            padding: 17px 19px;
            margin: 0 0 28px;
        ">
            <div style="
                color: ${BRAND.navy};
                font-size: 16px;
                font-weight: bold;
                margin-bottom: 5px;
            ">
                Primero, confirma tu correo.
            </div>

            <div style="
                color: #64748B;
                font-size: 16px;
                line-height: 1.6;
            ">
                Solo necesitamos comprobar que esta dirección te pertenece.
            </div>
        </div>

        <table role="presentation" cellspacing="0" cellpadding="0"
            border="0" style="margin: 0 0 24px;">
            <tr>
                <td align="center" bgcolor="${BRAND.yellow}"
                    style="border-radius: 9px;">
                    <a href="${verificationUrl}"
                        style="
                            display: inline-block;
                            padding: 16px 27px;
                            color: ${BRAND.navy};
                            font-size: 16px;
                            font-weight: bold;
                            text-decoration: none;
                            border-radius: 9px;
                        ">
                        CONFIRMAR MI CORREO →
                    </a>
                </td>
            </tr>
        </table>

        <p style="
            color: #64748B;
            font-size: 16px;
            line-height: 1.7;
            margin: 0 0 20px;
        ">
            Este enlace estará disponible durante 24 horas.
        </p>

        <p style="
            color: #64748B;
            font-size: 16px;
            line-height: 1.7;
            margin: 0 0 8px;
        ">
            Si el botón no funciona, copia y pega este enlace en tu navegador:
        </p>

        <p style="
            font-size: 13px;
            line-height: 1.7;
            word-break: break-all;
            margin: 0 0 25px;
        ">
            <a href="${verificationUrl}"
                style="color: #0284C7;">
                ${verificationUrl}
            </a>
        </p>

        <p style="
            color: #64748B;
            font-size: 16px;
            line-height: 1.7;
            margin: 0;
        ">
            Si no creaste esta cuenta, puedes ignorar este mensaje.
        </p>
    `;

    await sendEmail({
        to: email,
        subject: 'Confirma tu correo y comienza con Andamio',
        html: emailLayout({
            preheader: 'Un último paso para comenzar a organizar tu trabajo.',
            eyebrow: 'BIENVENIDO A UNA NUEVA FORMA DE TRABAJAR',
            content
        })
    });
};


const sendWelcomeEmail = async (email, name) => {
    const safeName = escapeHtml(name || 'profesional');
    const appUrl = getAppUrl();

    const content = `
        <h1 style="
            margin: 0 0 17px;
            color: ${BRAND.navy};
            font-size: 34px;
            line-height: 1.2;
            letter-spacing: -1px;
        ">
            ¡Qué bueno tenerte aquí, ${safeName}!
        </h1>

        <p style="
            color: #475569;
            font-size: 22px;
            line-height: 1.8;
            margin: 0 0 18px;
        ">
            Tu cuenta está lista. Ahora tienes un espacio para llevar
            el control de tu trabajo sin depender de conversaciones
            dispersas, notas sueltas o documentos por separado.
        </p>

        <div style="
            background-color: ${BRAND.navy};
            border-radius: 12px;
            padding: 24px;
            margin: 27px 0;
        ">
            <div style="
                color: ${BRAND.yellow};
                font-size: 13px;
                font-weight: bold;
                letter-spacing: 2px;
                margin-bottom: 10px;
            ">
                MENOS DESORDEN. MÁS CONTROL.
            </div>

            <div style="
                color: #F8FAFC;
                font-size: 24px;
                font-weight: bold;
                line-height: 1.35;
            ">
                Tu trabajo tiene un proceso.
                Ahora también tiene un lugar.
            </div>

            <p style="
                color: #CBD5E1;
                font-size: 16px;
                line-height: 1.7;
                margin: 12px 0 0;
            ">
                Andamio conecta las etapas de tu trabajo para que
                puedas concentrarte en lo que realmente importa.
            </p>
        </div>

        <h2 style="
            color: ${BRAND.navy};
            font-size: 22px;
            margin: 30px 0 17px;
        ">
            Todo comienza con tres pasos.
        </h2>

        <table role="presentation" width="100%" cellspacing="0"
            cellpadding="0" border="0">

            <tr>
                <td width="43" valign="top" style="padding: 0 0 18px;">
                    <div style="
                        width: 32px;
                        height: 32px;
                        line-height: 32px;
                        text-align: center;
                        background-color: #E0F2FE;
                        color: #0284C7;
                        border-radius: 8px;
                        font-weight: bold;
                    ">01</div>
                </td>
                <td valign="top" style="padding: 0 0 18px;">
                    <div style="color: ${BRAND.navy}; font-weight: bold;
                        font-size: 16px; margin-bottom: 4px;">
                        Organiza tus clientes
                    </div>
                    <div style="color: #64748B; font-size: 16px;
                        line-height: 1.6;">
                        Guarda sus datos y mantén su información a mano.
                    </div>
                </td>
            </tr>

            <tr>
                <td width="43" valign="top" style="padding: 0 0 18px;">
                    <div style="
                        width: 32px;
                        height: 32px;
                        line-height: 32px;
                        text-align: center;
                        background-color: #FEF3C7;
                        color: #A16207;
                        border-radius: 8px;
                        font-weight: bold;
                    ">02</div>
                </td>
                <td valign="top" style="padding: 0 0 18px;">
                    <div style="color: ${BRAND.navy}; font-weight: bold;
                        font-size: 16px; margin-bottom: 4px;">
                        Registra tus evaluaciones
                    </div>
                    <div style="color: #64748B; font-size: 16px;
                        line-height: 1.6;">
                        Documenta necesidades, observaciones y detalles
                        de cada visita.
                    </div>
                </td>
            </tr>

            <tr>
                <td width="43" valign="top" style="padding: 0 0 5px;">
                    <div style="
                        width: 32px;
                        height: 32px;
                        line-height: 32px;
                        text-align: center;
                        background-color: #DCFCE7;
                        color: #15803D;
                        border-radius: 8px;
                        font-weight: bold;
                    ">03</div>
                </td>
                <td valign="top" style="padding: 0 0 5px;">
                    <div style="color: ${BRAND.navy}; font-weight: bold;
                        font-size: 16px; margin-bottom: 4px;">
                        Prepara tus cotizaciones
                    </div>
                    <div style="color: #64748B; font-size: 16px;
                        line-height: 1.6;">
                        Construye propuestas profesionales y sigue
                        su estado desde un mismo lugar.
                    </div>
                </td>
            </tr>

        </table>

        <div style="
            background-color: #F1F5F9;
            border-radius: 10px;
            padding: 19px;
            margin: 29px 0;
        ">
            <p style="
                color: ${BRAND.navy};
                font-size: 16px;
                font-weight: bold;
                margin: 0 0 7px;
            ">
                Un espacio construido para tu trabajo.
            </p>

            <p style="
                color: #64748B;
                font-size: 16px;
                line-height: 1.7;
                margin: 0;
            ">
                Desde una visita en obra hasta una cotización lista
                para tu cliente, Andamio te ayuda a mantener cada
                etapa conectada y organizada.
            </p>
        </div>

        <table role="presentation" cellspacing="0" cellpadding="0"
            border="0" style="margin: 0 0 25px;">
            <tr>
                <td align="center" bgcolor="${BRAND.yellow}"
                    style="border-radius: 9px;">
                    <a href="${appUrl}"
                        style="
                            display: inline-block;
                            padding: 16px 27px;
                            color: ${BRAND.navy};
                            font-size: 16px;
                            font-weight: bold;
                            text-decoration: none;
                            border-radius: 9px;
                        ">
                        ENTRAR A ANDAMIO →
                    </a>
                </td>
            </tr>
        </table>

        <p style="
            color: #475569;
            font-size: 16px;
            line-height: 1.8;
            margin: 0;
        ">
            Gracias por formar parte de Andamio.
            <br>
            <strong style="color: ${BRAND.navy};">
                Construyamos una mejor forma de trabajar.
            </strong>
        </p>
    `;

    await sendEmail({
        to: email,
        subject: 'Tu espacio de trabajo está listo | Andamio',
        html: emailLayout({
            preheader: 'Tu cuenta está lista. Descubre cómo Andamio puede ayudarte a organizar tu trabajo.',
            eyebrow: 'TU CUENTA YA ESTÁ ACTIVA',
            content
        })
    });
};


module.exports = {
    sendVerificationEmail,
    sendWelcomeEmail
};
