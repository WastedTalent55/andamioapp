const quoteTimestamps = require('./quoteTimestamps');
const db = require('../config/db');


const Quote = {

    // Serialize folio allocation for one existing tenant, inside the same transaction.
    lockTenant: async (tenantId, connection) => {
        const [rows] = await connection.query('SELECT id FROM tenants WHERE id = ? FOR UPDATE', [tenantId]);
        return rows[0];
    },

    // Lock only the source quote; customer/address joins are unnecessary for saving.
    getForUpdate: async (id, tenantId, connection) => {
        const [rows] = await connection.query(
            'SELECT *, id AS quote_id FROM quotes WHERE id = ? AND tenant_id = ? FOR UPDATE',
            [id, tenantId]
        );
        return rows[0];
    },

    // Bloquea la cotización raíz para serializar operaciones
    // que afecten a distintas versiones de una misma familia.
    lockRootQuote: async (rootQuoteId, tenantId, connection) => {
        const [rows] = await connection.query(
            `SELECT id
            FROM quotes
            WHERE id = ? AND tenant_id = ?
            FOR UPDATE`,
            [rootQuoteId, tenantId]
        );

        return rows[0] || null;
    },

    create: async (data, connection = db) => {

        const {
            tenant_id,
            quote_folio,
            evaluation_id,
            customer_id,
            delivery_time,
            evaluation_discount,
            total_amount,
            down_payment_percent,
            version_number,
            special_conditions
        } = data;


        const [result] = await connection.query(
            `
            INSERT INTO quotes
            (
                tenant_id,
                quote_folio,
                evaluation_id,
                customer_id,
                delivery_time,
                evaluation_discount,
                total_amount,
                down_payment_percent,
                version_number,
                special_conditions,
                status
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'borrador')
            `,
            [
                tenant_id,
                quote_folio,
                evaluation_id,
                customer_id,
                delivery_time,
                evaluation_discount || 0,
                total_amount || 0,
                down_payment_percent ?? 50,
                version_number || 1,
                special_conditions ?? null
            ]
        );


        return result.insertId;
    },


    createItems: async (quoteId, items, connection = db) => {

        if (!items || items.length === 0) {
            return;
        }


        const values = items.map(item => [
            quoteId,
            item.type,
            item.description,
            item.unit_price,
            item.quantity,
            item.unit,
            item.total_price
        ]);


        await connection.query(
            `
            INSERT INTO quote_items
            (
                quote_id,
                type,
                description,
                unit_price,
                quantity,
                unit,
                total_price
            )
            VALUES ?
            `,
            [values]
        );

    },

    getItemsByQuote: async (quoteId) => {

        const [rows] = await db.query(
        `
            SELECT *
            FROM quote_items
            WHERE quote_id = ?
            `,
            [quoteId]
        );

        return rows;
    },

    getById: async (id, tenantId) => {
    const [rows] = await db.query(
        `
        SELECT
            q.id,
            q.id AS quote_id,  
            q.evaluation_id,    
            q.quote_folio,          
            q.version_number,       
            q.tenant_id,
            q.customer_id,
            q.delivery_time,
            q.special_conditions,
            q.total_amount,
            q.down_payment_percent,
            q.evaluation_discount,
            q.status,
            q.root_quote_id,
            q.is_current,
            q.created_at,
            UNIX_TIMESTAMP(q.sent_at) AS sent_epoch,
            CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
            c.phone,
            ca.full_address
        FROM quotes q
        -- 🛠️ CAMBIO: Usamos LEFT JOIN para que no se oculte la cotización si falta el cliente
        LEFT JOIN customers c
            ON q.customer_id = c.id AND c.tenant_id = q.tenant_id
        -- Este ya estaba bien, pero asegúrate de que sea LEFT JOIN
        LEFT JOIN customer_addresses ca
            ON c.id = ca.customer_id
        WHERE q.id = ?
        AND q.tenant_id = ?;
        `,
        [id, tenantId]
    );
    // 🛠️ IMPORTANTE: rows es un array, devolvemos el primer elemento
    return quoteTimestamps(rows)[0];
},

    getAllByTenant: async (tenantId) => {

        const [rows] = await db.query(
            `
            SELECT 
                q.*,
                UNIX_TIMESTAMP(q.sent_at) AS sent_epoch,
                CONCAT(c.first_name,' ',c.last_name) AS customer_name

            FROM quotes q

            INNER JOIN customers c
            ON q.customer_id = c.id

            WHERE q.tenant_id = ?
            AND q.is_current = 1

            ORDER BY q.id DESC
            `,
            [tenantId]
        );


        return quoteTimestamps(rows);
    },

    update: async (id, tenantId, data, connection = db) => {

        const {
            delivery_time,
            evaluation_discount,
            total_amount,
            down_payment_percent,
            special_conditions
        } = data;


        const [result] = await connection.query(
            `
            UPDATE quotes
            SET 
                delivery_time = ?,
                evaluation_discount = ?,
                total_amount = ?,
                down_payment_percent = ?,
                special_conditions = ?,
                version_number = version_number + 1
            WHERE id = ?
            AND tenant_id = ?
            `,
            [
                delivery_time,
                evaluation_discount || 0,
                total_amount || 0,
                down_payment_percent ?? 50,
                special_conditions ?? null,
                id,
                tenantId
            ]
        );
        return result;
    },

    // 🆕 Marca una versión como no vigente (se usa al crear la siguiente versión)
    markNotCurrent: async (id, tenantId, connection = db) => {

        await connection.query(
            `
            UPDATE quotes
            SET is_current = 0
            WHERE id = ?
            AND tenant_id = ?
            `,
            [id, tenantId]
        );

    },

    // 🆕 Crea una fila NUEVA como siguiente versión de una cotización ya enviada/aceptada,
    // en vez de sobreescribir la existente. Preserva el folio y encadena root_quote_id.
    createVersion: async (previousQuote, tenantId, data, connection = db) => {

        const {
            delivery_time,
            evaluation_discount,
            total_amount,
            down_payment_percent,
            special_conditions
        } = data;

        const rootQuoteId = previousQuote.root_quote_id || previousQuote.quote_id;

        const [result] = await connection.query(
            `
            INSERT INTO quotes
            (
                tenant_id,
                quote_folio,
                evaluation_id,
                customer_id,
                delivery_time,
                evaluation_discount,
                total_amount,
                down_payment_percent,
                version_number,
                root_quote_id,
                special_conditions,
                is_current,
                status
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'borrador')
            `,
            [
                tenantId,
                previousQuote.quote_folio,
                previousQuote.evaluation_id,
                previousQuote.customer_id,
                delivery_time,
                evaluation_discount || 0,
                total_amount || 0,
                down_payment_percent ?? 50,
                previousQuote.version_number + 1,
                rootQuoteId,
                special_conditions ?? null
            ]
        );

        return result.insertId;
    },

    // 🆕 Devuelve todas las versiones (histórico + vigente) de una misma cotización,
    // ordenadas de la más reciente a la más antigua
    getVersionHistory: async (quoteId, tenantId) => {

        const current = await db.query(
            `SELECT root_quote_id FROM quotes WHERE id = ? AND tenant_id = ?`,
            [quoteId, tenantId]
        );

        const rootId = current[0][0]?.root_quote_id || quoteId;

        const [rows] = await db.query(
            `
            SELECT
                id AS quote_id,
                version_number,
                status,
                total_amount,
                down_payment_percent,
                is_current,
                UNIX_TIMESTAMP(sent_at) AS sent_epoch,
                created_at
            FROM quotes
            WHERE tenant_id = ?
            AND (id = ? OR root_quote_id = ?)
            ORDER BY version_number DESC
            `,
            [tenantId, rootId, rootId]
        );

        return quoteTimestamps(rows);
    },


    deleteItems: async (quoteId, connection = db) => {

        await connection.query(
            `
            DELETE FROM quote_items
            WHERE quote_id = ?
            `,
            [quoteId]
        );

    },

    // The caller holds the quote row lock and skips unchanged values.
    updateStatus: async (id, tenantId, status, connection) => {
        const stamp = status === 'enviada' ? ', sent_at = COALESCE(sent_at, CURRENT_TIMESTAMP)' : '';
        const [result] = await connection.query(
            `UPDATE quotes SET status = ?${stamp}
             WHERE id = ? AND tenant_id = ? AND is_current = 1
               AND status <> 'aceptada'`,
            [status, id, tenantId]
        );
        if (result.affectedRows !== 1) throw new Error('Quote status write failed');
    },

    getByEvaluationId: async (evaluationId, tenantId) => {

        const [rows] = await db.query(
            `
            SELECT
                q.id AS quote_id,
                q.quote_folio,       
                q.version_number, 
                q.delivery_time,
                q.down_payment_percent,
                q.special_conditions,
                q.status,
                q.total_amount,
                q.evaluation_discount,
                e.requirements
            FROM evaluations e
            LEFT JOIN quotes q
                ON q.evaluation_id = e.id
                AND q.is_current = 1
            WHERE e.id = ?
            AND e.tenant_id = ?
            ORDER BY q.id DESC
            LIMIT 1
            `,
            [evaluationId, tenantId]
        );

        return rows[0];
    },

    // 🆕 Devuelve el siguiente folio disponible para el tenant (pura consulta, sin lógica de negocio)
    getNextFolio: async (tenantId, connection = db) => {

        const [rows] = await connection.query(
            'SELECT MAX(quote_folio) as lastFolio FROM quotes WHERE tenant_id = ?',
            [tenantId]
        );

        return (rows[0].lastFolio || 0) + 1;
    },

    // 🆕 Conteo agregado en SQL para el dashboard. Solo cuenta versiones vigentes
    // (is_current = 1) — igual que getAllByTenant, para no inflar el total con
    // versiones viejas de una misma cotización.
    getStats: async (tenantId) => {

        const [rows] = await db.query(
            `
            SELECT
                COUNT(*) AS total,
                SUM(status = 'borrador') AS borrador,
                SUM(status = 'enviada') AS enviada,
                SUM(status = 'aceptada') AS aceptada,
                SUM(status = 'rechazada') AS rechazada
            FROM quotes
            WHERE tenant_id = ?
            AND is_current = 1
            `,
            [tenantId]
        );

        return rows[0];
    },

};




module.exports = Quote;
