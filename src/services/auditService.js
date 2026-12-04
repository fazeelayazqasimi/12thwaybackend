const { ActivityLog, Notification } = require('../models');

async function logActivity(req, { action, module, entityType, entityId, description, metadata } = {}) {
  try {
    if (!req || !req.companyId) return null;
    return await ActivityLog.create({
      companyId: req.companyId,
      userId: req.user?._id,
      userName: req.user?.name,
      action,
      module,
      entityType,
      entityId,
      description,
      metadata,
      ip: req.ip,
      userAgent: req.headers?.['user-agent'],
    });
  } catch (err) {
    // Logging must never break the main request.
    // eslint-disable-next-line no-console
    console.warn('[activity] failed to log:', err.message);
    return null;
  }
}

async function notify(req, { userId, title, message, type = 'info', module, link } = {}) {
  try {
    if (!req || !req.companyId) return null;
    return await Notification.create({
      companyId: req.companyId,
      userId,
      title,
      message,
      type,
      module,
      link,
    });
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn('[notification] failed to create:', err.message);
    return null;
  }
}

module.exports = { logActivity, notify };
