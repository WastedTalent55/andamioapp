
const ProjectService = require('../services/projectService');

const messages = {
    created: 'Proyecto creado correctamente',
    updated: 'Cotización aceptada y proyecto actualizado',
    unchanged: 'La cotización ya estaba aceptada y vinculada al proyecto'
};

const handleAcceptance = (withForm) => async (req, res) => {
    try {
        const { tenantId } = req.user;
        const { quoteId } = req.params;
        const result = withForm
            ? await ProjectService.createProjectFromQuote(tenantId, quoteId, req.body)
            : await ProjectService.acceptQuote(tenantId, quoteId);
        const { requiresProjectData, ...data } = result;
        if (requiresProjectData) return res.json({ success: true, requiresProjectData });
        return res.json({ success: true, requiresProjectData, message: messages[data.outcome], data });
    } catch (error) {
        const status = {
            QUOTE_NOT_FOUND: 404, INVALID_PROJECT: 400, QUOTE_NOT_CURRENT: 409,
            QUOTE_INVALID_STATUS: 409, DUPLICATE_PROJECTS: 409
        }[error.code];
        if (status) return res.status(status).json({ success: false, code: error.code, message: error.message });
        return res.status(500).json({ success: false, message: 'No se pudo vincular la cotización al proyecto.' });
    }
};

const createProjectFromQuote = handleAcceptance(true);
const acceptQuote = handleAcceptance(false);

const getProjects = async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const projects = await ProjectService.getProjects(tenantId);

        res.json({
            success: true,
            data: projects
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
};

const getProjectById = async (req, res) => {
    try {
        const { id } = req.params;
        const tenantId = req.user.tenantId;

        const project = await ProjectService.getProjectById(id, tenantId);

        if (!project) {
            return res.status(404).json({
                success: false,
                message: 'Proyecto no encontrado'
            });
        }

        res.json({
            success: true,
            data: project
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
};

const updateProject = async (req, res) => {
    try {
        const { id } = req.params;
        const tenantId = req.user.tenantId;

        const updated = await ProjectService.updateProject(id, tenantId, req.body);

        if (!updated) {
            return res.status(404).json({
                success: false,
                message: 'Proyecto no encontrado'
            });
        }

        res.json({
            success: true,
            message: 'Proyecto actualizado correctamente'
        });

    } catch (error) {
        if (error.code === 'INVALID_PROJECT') {
            return res.status(400).json({success: false, message: error.message});
        }
        res.status(500).json({success: false, message: 'No se pudo actualizar el proyecto.'});
    }
};

const getProjectStats = async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        const stats = await ProjectService.getStats(tenantId);

        res.json({
            success: true,
            data: stats
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
};

module.exports = {
    createProjectFromQuote,
    acceptQuote,
    getProjects,
    getProjectById,
    getProjectStats,
    updateProject
};
