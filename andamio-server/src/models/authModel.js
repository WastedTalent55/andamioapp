const db = require('../config/db');

const Auth = {
    findUserByGoogleId: async (googleId) => {
        const [rows] = await db.query(
            'SELECT * FROM users WHERE google_id = ?',
            [googleId]
        );
        return rows[0];
    },

    findUserByEmail: async (email) => {
        const [rows] = await db.query(
            'SELECT * FROM users WHERE email = ?',
            [email]
        );
        return rows[0];
    },

    createTenant: async (companyName, email) => {
        const [result] = await db.query(
            'INSERT INTO tenants (company_name, email) VALUES (?, ?)',
            [companyName, email]
        );
        return result.insertId;
    },

    createUser: async (data) => {
        const {
            tenant_id,
            google_id = null,
            name,
            email,
            picture_url = null,
            password = null,
            email_verified = 0,
            verification_token = null,
            verification_expires = null
        } = data;

        const [result] = await db.query(
            `INSERT INTO users
            (tenant_id, google_id, name, email, picture_url, password,
             email_verified, verification_token, verification_expires, role)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'admin')`,
            [
                tenant_id,
                google_id,
                name,
                email,
                picture_url,
                password,
                email_verified,
                verification_token,
                verification_expires
            ]
        );

        return result.insertId;
    },

    saveVerificationToken: async (userId, tokenHash, expires) => {
        await db.query(
            `UPDATE users
             SET verification_token = ?, verification_expires = ?
             WHERE id = ?`,
            [tokenHash, expires, userId]
        );
    },

    
verifyUserEmail: async (tokenHash) => {
    const [rows] = await db.query(
        `SELECT id, email, name
         FROM users
         WHERE verification_token = ?
           AND verification_expires > NOW()
           AND email_verified = 0`,
        [tokenHash]
    );

    if (rows.length === 0) {
        return null;
    }

    const user = rows[0];

    const [result] = await db.query(
        `UPDATE users
         SET email_verified = 1,
             verification_token = NULL,
             verification_expires = NULL
         WHERE id = ?`,
        [user.id]
    );

    if (result.affectedRows === 0) {
        return null;
    }

    return {
        email: user.email,
        name: user.name
    };
}

};

module.exports = Auth;
