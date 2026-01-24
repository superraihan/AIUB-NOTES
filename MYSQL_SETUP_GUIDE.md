# MySQL Database Setup Guide

## Prerequisites
- MySQL Server installed and running
- Node.js and npm installed
- Project dependencies installed (`npm install`)

## Step-by-Step Setup Instructions

### 1. Start MySQL Service

**On Windows:**
- Open Services (Win + R, type `services.msc`)
- Find "MySQL" or "MySQL80" service
- Right-click and select "Start" if not running

**Or use Command Prompt (as Administrator):**
```cmd
net start MySQL80
```

### 2. Access MySQL Command Line

**Option A: Using MySQL Command Line Client**
- Open "MySQL 8.0 Command Line Client" from Start Menu
- Enter your root password when prompted

**Option B: Using Command Prompt**
```cmd
mysql -u root -p
```
Enter your password when prompted.

### 3. Create the Database

Run the provided SQL script:
```cmd
mysql -u root -p < setup-database.sql
```

**Or manually in MySQL:**
```sql
CREATE DATABASE IF NOT EXISTS online_notes_system CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### 4. Configure Database Connection

The database configuration is in `src/config/database.js`:

```javascript
const sequelize = new Sequelize('online_notes_system', 'root', '', {
    host: 'localhost',
    dialect: 'mysql',
    // ... other settings
});
```

**Update these values if needed:**
- **Database name:** `online_notes_system` (default)
- **Username:** `root` (default)
- **Password:** `''` (empty by default, change if you set a password)
- **Host:** `localhost` (default)

### 5. Initialize Database Tables

The Sequelize ORM will automatically create tables when you start the server. Just run:

```bash
npm start
```

Or if you have a different start command:
```bash
node server.js
```

### 6. Verify Database Setup

**Check if tables were created:**
```sql
USE online_notes_system;
SHOW TABLES;
```

You should see tables like:
- `users`
- `notes`
- `subjects`
- `semesters`
- etc.

## Common Issues & Solutions

### Issue 1: "Access denied for user 'root'@'localhost'"
**Solution:** Update the password in `src/config/database.js`:
```javascript
const sequelize = new Sequelize('online_notes_system', 'root', 'your_password', {
    // ...
});
```

### Issue 2: "Can't connect to MySQL server"
**Solution:** 
- Ensure MySQL service is running
- Check if MySQL is running on port 3306 (default)
- Verify firewall settings

### Issue 3: "Unknown database 'online_notes_system'"
**Solution:** Run the setup script again or manually create the database:
```sql
CREATE DATABASE online_notes_system;
```

### Issue 4: Connection timeout
**Solution:** Increase the acquire timeout in `database.js`:
```javascript
pool: {
    acquire: 60000, // Increase to 60 seconds
}
```

## Testing the Connection

Create a test script to verify the connection:

```javascript
// test-db-connection.js
const sequelize = require('./src/config/database');

async function testConnection() {
    try {
        await sequelize.authenticate();
        console.log('✅ Database connection successful!');
        await sequelize.close();
    } catch (error) {
        console.error('❌ Unable to connect to database:', error);
    }
}

testConnection();
```

Run it:
```bash
node test-db-connection.js
```

## Next Steps

1. ✅ MySQL installed and running
2. ✅ Database created
3. ✅ Configuration updated
4. ✅ Tables initialized
5. 🎯 Start developing your application!

## Useful MySQL Commands

```sql
-- Show all databases
SHOW DATABASES;

-- Use your database
USE online_notes_system;

-- Show all tables
SHOW TABLES;

-- Describe a table structure
DESCRIBE users;

-- View data in a table
SELECT * FROM users;

-- Drop database (careful!)
DROP DATABASE online_notes_system;
```

## Additional Resources

- [MySQL Documentation](https://dev.mysql.com/doc/)
- [Sequelize Documentation](https://sequelize.org/docs/v6/)
- [Node.js MySQL2 Driver](https://github.com/sidorares/node-mysql2)
