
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

function calendarDate(value) {
    if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split('-').map(Number);
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return day >= 1 && day <= days[month - 1];
}

function validateUpdate(id, data) {
    const invalid = message => { throw createError(message, 'INVALID_PROJECT'); };
    if (!/^[1-9]\d*$/.test(String(id)) || !Number.isSafeInteger(Number(id))) {
        invalid('Identificador de proyecto inválido.');
    }
    const fields = ['project_name', 'start_date', 'estimated_end_date', 'notes', 'status'];
    if (!data || typeof data !== 'object' || Array.isArray(data) || !Object.keys(data).length ||
        Object.keys(data).some(key => !fields.includes(key))) {
        invalid('Campos de proyecto inválidos.');
    }
    const changes = {...data};
    if ('project_name' in changes && (typeof changes.project_name !== 'string' ||
        !changes.project_name.trim() || [...changes.project_name].length > 255)) {
        invalid('El nombre es obligatorio y admite hasta 255 caracteres.');
    }
    if ('notes' in changes && changes.notes !== null &&
        (typeof changes.notes !== 'string' || Buffer.byteLength(changes.notes) > 65535)) {
        invalid('Notas inválidas o demasiado largas.');
    }
    if ('status' in changes && !['activo', 'pausado', 'finalizado', 'cancelado'].includes(changes.status)) {
        invalid('Estado de proyecto inválido.');
    }
    for (const key of ['start_date', 'estimated_end_date']) {
        // Existing clients also send an empty native date input to clear a date.
        if (changes[key] === '') changes[key] = null;
        if (key in changes && changes[key] !== null && !calendarDate(changes[key])) {
            invalid('Fecha de proyecto inválida.');
        }
    }
    return changes;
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
        const changes = validateUpdate(id, data);
        return inTransaction(async connection => {
            const current = await Project.lockDates(id, tenantId, connection);
            if (!current) return false;
            const {start_date: start, estimated_end_date: end} = {...current, ...changes};
            const datesChanged = start !== current.start_date || end !== current.estimated_end_date;
            if (datesChanged && start && end && start > end) {
                throw createError('La entrega estimada no puede ser anterior al inicio.', 'INVALID_PROJECT');
            }
            await Project.update(id, tenantId, changes, connection);
            return true;
        });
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
