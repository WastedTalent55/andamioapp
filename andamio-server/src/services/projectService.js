
const Project = require('../models/projectModel');
const Quote = require('../models/quoteModel');
const db = require('../config/db');

const inTransaction = async (callback) => {
    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const result = await callback(connection);

        await connection.commit();

        return result;
    } catch (error) {
        try {
            await connection.rollback();
        } catch (rollbackError) {
            connection.destroy();
        }

        throw error;
    } finally {
        connection.release();
    }
};

const createError = (message, code) => {
    const error = new Error(message);
    error.code = code;
    return error;
};

// Both entry points lock the same rows, including when a form was left open.
async function accept(tenantId, quoteId, projectData) {
    return inTransaction(async connection => {
        const tenant = await Quote.lockTenant(tenantId, connection);
        const quote = tenant && await Quote.getForUpdate(quoteId, tenantId, connection);
        if (!quote) throw createError('La cotización no existe', 'QUOTE_NOT_FOUND');
        if (Number(quote.is_current) !== 1) {
            throw createError('Solo se puede aceptar la versión actual', 'QUOTE_NOT_CURRENT');
        }
        if (quote.status === 'rechazada') {
            throw createError('No se puede aceptar una cotización rechazada', 'QUOTE_INVALID_STATUS');
        }

        const root = quote.root_quote_id || quote.id;
        if (quote.root_quote_id && !await Quote.lockRootQuote(root, tenantId, connection)) {
            throw createError('La cotización raíz no existe', 'QUOTE_NOT_FOUND');
        }
        const projects = await Project.getByQuoteFamilyForUpdate(root, tenantId, connection);
        if (projects.length > 1) {
            throw createError('Hay varios proyectos para esta familia de cotizaciones. Revisa los vínculos antes de continuar.', 'DUPLICATE_PROJECTS');
        }

        const existing = projects[0];
        let projectId = existing?.id;
        let outcome = 'unchanged';
        if (!existing) {
            if (projectData === undefined) return { requiresProjectData: true };
            if (typeof projectData?.project_name !== 'string' || !projectData.project_name.trim()) {
                throw createError('El nombre del proyecto es obligatorio', 'INVALID_PROJECT');
            }
            projectId = await Project.create(tenantId, quote.id, quote.customer_id, projectData, connection);
            if (!projectId) throw new Error('Project insert failed');
            outcome = 'created';
        } else if (existing.quote_id !== quote.id) {
            if (!await Project.updateQuoteId(projectId, tenantId, quote.id, connection)) {
                throw new Error('Project link write failed');
            }
            outcome = 'updated';
        }
        if (quote.status !== 'aceptada') {
            await Quote.updateStatus(quote.id, tenantId, 'aceptada', connection);
            if (existing) outcome = 'updated';
        }
        return { requiresProjectData: false, projectId, created: !existing, outcome };
    });
}

const ProjectService = {
    acceptQuote: (tenantId, quoteId) => accept(tenantId, quoteId),
    createProjectFromQuote: (tenantId, quoteId, data) => accept(tenantId, quoteId, data ?? {}),

    getProjects: async (tenantId) => {
        return Project.getAllByTenant(tenantId);
    },

    getProjectById: async (id, tenantId) => {
        return Project.getById(id, tenantId);
    },

    updateProject: async (id, tenantId, data) => {
        return Project.update(id, tenantId, data);
    },

    getStats: async (tenantId) => {

        const stats = await Project.getStats(tenantId);

        return {
            total: Number(stats.total) || 0,
            activo: Number(stats.activo) || 0,
            pausado: Number(stats.pausado) || 0,
            finalizado: Number(stats.finalizado) || 0,
            cancelado: Number(stats.cancelado) || 0
        };
    }

};

module.exports = ProjectService;
