
const db = require('../config/db');

// Calendar dates stay YYYY-MM-DD. Preserve normal TIMESTAMP and DATETIME parsing.
const readProjects = (sql, values) => db.query({ sql, dateStrings: ['DATE'] }, values);

const Project = {

    getByQuoteId: async (quoteId, tenantId) => {
        const [rows] = await readProjects(
            'SELECT * FROM projects WHERE quote_id = ? AND tenant_id = ?',
            [quoteId, tenantId]
        );

        return rows[0] || null;
    },

    // Busca un proyecto asociado a cualquier versión de la misma cotización.
    // Debe ejecutarse dentro de una transacción.
    getByQuoteFamilyForUpdate: async (rootQuoteId, tenantId, connection) => {
        const [rows] = await connection.query(
            `SELECT p.id, p.quote_id
             FROM projects p
             INNER JOIN quotes q ON q.id = p.quote_id
             WHERE p.tenant_id = ?
               AND q.tenant_id = ?
               AND (q.id = ? OR q.root_quote_id = ?)
             LIMIT 2
             FOR UPDATE`,
            [tenantId, tenantId, rootQuoteId, rootQuoteId]
        );

        return rows;
    },

    // Actualiza únicamente la versión de cotización vinculada al proyecto.
    updateQuoteId: async (projectId, tenantId, quoteId, connection) => {
        const [result] = await connection.query(
            `UPDATE projects
             SET quote_id = ?
             WHERE id = ? AND tenant_id = ?`,
            [quoteId, projectId, tenantId]
        );

        return result.affectedRows === 1;
    },

    create: async (tenantId, quoteId, customerId, data, connection = db) => {
        const [result] = await connection.query(
            `INSERT INTO projects
                (tenant_id, quote_id, customer_id, project_name, start_date, estimated_end_date, notes, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'activo')`,
            [
                tenantId,
                quoteId,
                customerId,
                data.project_name,
                data.start_date || null,
                data.estimated_end_date || null,
                data.notes || null
            ]
        );

        return result.insertId;
    },

    getAllByTenant: async (tenantId) => {
        const [rows] = await readProjects(
            `
            SELECT
                p.*,
                CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
                c.phone,
                ca.full_address,
                q.quote_folio,
                q.total_amount
            FROM projects p
            INNER JOIN customers c ON p.customer_id = c.id
            LEFT JOIN customer_addresses ca ON c.id = ca.customer_id
            INNER JOIN quotes q ON p.quote_id = q.id
            WHERE p.tenant_id = ?
            ORDER BY p.created_at DESC
            `,
            [tenantId]
        );

        return rows;
    },

    getById: async (id, tenantId) => {
        const [rows] = await readProjects(
            `
            SELECT
                p.*,
                CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
                c.phone,
                ca.full_address,
                q.quote_folio,
                q.total_amount
            FROM projects p
            INNER JOIN customers c ON p.customer_id = c.id
            LEFT JOIN customer_addresses ca ON c.id = ca.customer_id
            INNER JOIN quotes q ON p.quote_id = q.id
            WHERE p.id = ? AND p.tenant_id = ?
            `,
            [id, tenantId]
        );

        return rows[0] || null;
    },

    lockDates: async (id, tenantId, connection) => {
        const [rows] = await connection.query({
            sql: 'SELECT start_date, estimated_end_date FROM projects WHERE id = ? AND tenant_id = ? FOR UPDATE',
            dateStrings: ['DATE']
        }, [id, tenantId]);
        return rows[0];
    },

    update: async (id, tenantId, changes, connection) => {
        const columns = Object.keys(changes);
        await connection.query(
            'UPDATE projects SET ' + columns.map(key => '?? = ?').join(', ') +
            ' WHERE id = ? AND tenant_id = ?',
            [...columns.flatMap(key => [key, changes[key]]), id, tenantId]
        );
        // The locked row already established existence. Unchanged values are a valid update.
    },

    getStats: async (tenantId) => {
        const [rows] = await db.query(
            `
            SELECT
                COUNT(*) AS total,
                SUM(status = 'activo') AS activo,
                SUM(status = 'pausado') AS pausado,
                SUM(status = 'finalizado') AS finalizado,
                SUM(status = 'cancelado') AS cancelado
            FROM projects
            WHERE tenant_id = ?
            `,
            [tenantId]
        );

        return rows[0];
    }

};

module.exports = Project;
