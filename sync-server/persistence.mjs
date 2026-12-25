
import pg from 'pg';
import * as Y from 'yjs';

const pool = new pg.Pool();

// Serialize database operations per board.
const queues = new Map();

function enqueue(boardId, action) {

    const previous =
        queues.get(boardId) ?? Promise.resolve();

    const current = previous
        .catch(() => {})
        .then(action);

    queues.set(boardId, current);

    const cleanup = () => {
        if (queues.get(boardId) === current) {
            queues.delete(boardId);
        }
    };

    current.then(cleanup, cleanup);

    return current;
}

// Verify database connectivity.
export async function initializeDatabase() {

    await pool.query('SELECT 1');

    console.log('PostgreSQL connected');
}

// Reconstruct a board from snapshot and updates.
export function loadDocument(boardId, document) {

    return enqueue(boardId, async () => {

        const client = await pool.connect();

        try {

            await client.query(
                'BEGIN ISOLATION LEVEL REPEATABLE READ'
            );

            const snapshot = await client.query(
                `SELECT snapshot
                 FROM board_snapshots
                 WHERE board_id = $1`,
                [boardId]
            );

            if (snapshot.rows.length > 0) {

                Y.applyUpdate(
                    document,
                    snapshot.rows[0].snapshot
                );
            }

            const updates = await client.query(
                `SELECT update_data
                 FROM board_updates
                 WHERE board_id = $1
                 ORDER BY id`,
                [boardId]
            );

            for (const row of updates.rows) {

                Y.applyUpdate(
                    document,
                    row.update_data
                );
            }

            await client.query('COMMIT');

            console.log(
                'Loaded board:',
                boardId,
                'Updates:',
                updates.rows.length
            );

        } catch (error) {

            await client.query('ROLLBACK');
            throw error;

        } finally {

            client.release();
        }
    });
}

// Save each incremental CRDT update.
export function saveUpdate(boardId, update) {

    const data = Buffer.from(update);

    return enqueue(boardId, async () => {

        await pool.query(
            `INSERT INTO board_updates
                (board_id, update_data)
             VALUES ($1, $2)`,
            [boardId, data]
        );
    });
}

export async function saveVersion(
    boardId, document, label
) {
    const snapshot = Buffer.from(
        Y.encodeStateAsUpdate(document)
    );

    const result = await pool.query(
        `INSERT INTO board_versions
            (board_id, snapshot, label)
         VALUES ($1, $2, $3)
         RETURNING id, label, created_at`,
        [boardId, snapshot, label]
    );

    return result.rows[0];
}

export async function getVersions(boardId) {

    const result = await pool.query(
        `SELECT id, label, created_at
         FROM board_versions
         WHERE board_id = $1
         ORDER BY id DESC`,
        [boardId]
    );

    return result.rows;
}

export async function getVersion(boardId, versionId) {

    const result = await pool.query(
        `SELECT snapshot
         FROM board_versions
         WHERE board_id = $1
         AND id = $2`,
        [boardId, versionId]
    );

    return result.rows[0]?.snapshot ?? null;
}

// Combine persisted updates into one snapshot.
export function compactDocument(boardId) {

    return enqueue(boardId, async () => {

        const client = await pool.connect();

        const document = new Y.Doc();

        try {

            await client.query('BEGIN');

            // Direct REST connections trigger store hooks even on reads.
            // Skip decoding the snapshot until a batch is ready.
            const pending = await client.query(
                'SELECT 1 FROM board_updates WHERE board_id=$1 LIMIT 1 OFFSET 99',
                [boardId]
            );
            if (!pending.rowCount) {
                await client.query('COMMIT');
                return;
            }

            const existing = await client.query(
                `SELECT snapshot
                 FROM board_snapshots
                 WHERE board_id = $1`,
                [boardId]
            );

            if (existing.rows.length > 0) {

                Y.applyUpdate(
                    document,
                    existing.rows[0].snapshot
                );
            }

            const updates = await client.query(
                `SELECT id, update_data
                 FROM board_updates
                 WHERE board_id = $1
                 ORDER BY id`,
                [boardId]
            );

            if (updates.rows.length === 0) {

                await client.query('COMMIT');
                return;
            }

            for (const row of updates.rows) {

                Y.applyUpdate(
                    document,
                    row.update_data
                );
            }

            const snapshot = Buffer.from(
                Y.encodeStateAsUpdate(document)
            );

            await client.query(
                `INSERT INTO board_snapshots
                    (board_id, snapshot, updated_at)
                 VALUES ($1, $2, NOW())
                 ON CONFLICT (board_id)
                 DO UPDATE SET
                    snapshot = EXCLUDED.snapshot,
                    updated_at = NOW()`,
                [boardId, snapshot]
            );

            const lastId =
                updates.rows[updates.rows.length - 1].id;

            await client.query(
                `DELETE FROM board_updates
                 WHERE board_id = $1
                 AND id <= $2`,
                [boardId, lastId]
            );

            await client.query('COMMIT');

            console.log(
                'Compacted board:',
                boardId,
                'Updates:',
                updates.rows.length
            );

        } catch (error) {

            await client.query('ROLLBACK');
            throw error;

        } finally {

            document.destroy();
            client.release();
        }
    });
}
