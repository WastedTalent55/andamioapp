// UNIX_TIMESTAMP returns seconds for the stored instant even when the MySQL
// session and Node process use different time zones.
module.exports = function quoteTimestamps(rows) {
    for (const row of rows) {
        if (row.sent_epoch !== undefined) {
            row.sent_at = row.sent_epoch === null ? null : new Date(row.sent_epoch * 1000);
            delete row.sent_epoch;
        }
    }
    return rows;
};
