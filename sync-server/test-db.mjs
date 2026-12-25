import pg from 'pg';

const pool = new pg.Pool();

try {
    const result = await pool.query(
        'SELECT current_database(), NOW()'
    );

    console.log(result.rows);
} finally {
    await pool.end();
}