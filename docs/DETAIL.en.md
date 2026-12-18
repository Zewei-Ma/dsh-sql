# Maze SQL

Check database connectivity, inspect tables and columns, and run parameterized queries in DSH. Supports SQLite, MySQL, and PostgreSQL, with a visual connection manager built into DSH.

## Getting started

Select **Database management** beside its database icon in the main navigation on the left, or choose the same entry in the right sidebar’s list, to open the management page. Then select **Add connection**. The component’s **Configure** view in the plugin details provides the same connection manager. An alias may start with a Chinese character or another letter, followed by up to 47 more letters, digits, underscores or hyphens; for example, `本地MySQL数据库`. For SQLite, enter the absolute path to an existing database on the DSH host. For MySQL/PostgreSQL, enter the host, username, and database name, with an optional password.

In the Web composer, type `@` and pick `inventory` from **Database management** at the top of the list, then ask “List the tables on this connection.” Type `@db:inv` to filter by alias. Picking a connection inserts a reference without running SQL; saving settings does not verify connectivity.

Select **Test connection** in the add/edit form to check the current draft before saving. An alias is not required for the test. It always uses a read-only connection to run `SELECT 1 AS ok`, returning at most one row and respecting the configured timeout. It does not save draft passwords, invoke write tools, or modify data. Passwords are masked in the form and saved in DSH credential storage; they are never returned to the form, connection list, tool output, or error messages. Editing a saved connection uses its saved credential for testing; if that record is missing, testing does not fall back to another environment variable. Leave the password field blank to keep the saved value, enter a new value to replace it, or select removal to delete it and use the optional `passwordEnv` environment-variable fallback. The test request does not set environment variables. Raw driver diagnostics are not shown. Success means only that the read-only probe query completed.

DSH's local credential storage is limited to the current operating-system user, but it is not an encrypted vault: someone who can read that user's DSH data directory or access the user's desktop session may still read the original credential. Restrict access to your data directory, use a least-privilege database account, and rotate database passwords when the local account or backups are no longer trustworthy.

## Writes and limits

Connections are read-only by default. With `allowWrite` enabled, every `INSERT`, `UPDATE`, or `DELETE` still requires DSH approval. Reads accept a single plain `SELECT`, without CTEs, comments, statement batches, or locking reads. Use narrowly privileged accounts, including restrictions on functions with external effects. Query results may appear in DSH session history; do not query data that must not appear there.
