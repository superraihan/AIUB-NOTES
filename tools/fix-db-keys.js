require('dotenv').config(); // Assumes running from project root
const mysql = require('mysql2/promise');

async function fixKeys() {
    console.log('🔌 Connecting to database...');
    const connection = await mysql.createConnection({
        host: process.env.DB_HOST || 'localhost',
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME || 'online_notes_system'
    });

    try {
        const [rows] = await connection.execute("SHOW INDEX FROM sys_users");
        console.log(`🔍 Found ${rows.length} indexes on sys_users.`);

        const indexesToDrop = rows
            .filter(row => row.Key_name !== 'PRIMARY' && row.Key_name !== 'username') // Keep Primary and ONE username index if it exists correctly
            .map(row => row.Key_name);

        // De-duplicate names
        const uniqueIndexesToDrop = [...new Set(indexesToDrop)];

        if (uniqueIndexesToDrop.length === 0) {
            console.log('✅ No extra indexes to drop.');
        } else {
            console.log(`⚠️  Dropping ${uniqueIndexesToDrop.length} indexes:`, uniqueIndexesToDrop);

            for (const indexName of uniqueIndexesToDrop) {
                try {
                    await connection.execute(`ALTER TABLE sys_users DROP INDEX \`${indexName}\``);
                    console.log(`   - Dropped ${indexName}`);
                } catch (e) {
                    console.error(`   x Failed to drop ${indexName}: ${e.message}`);
                }
            }
        }
        console.log('✅ Database Cleanup Complete.');

    } catch (err) {
        console.error('Error:', err);
    } finally {
        await connection.end();
    }
}

fixKeys();
