# AIUB Online Library Management System

A premium, web-based platform for sharing and managing academic resources at AIUB. Built with modern web technologies, focusing on performance, security, and a stunning user experience.

![Project Status](https://img.shields.io/badge/Status-Production%20Ready-success)
![Tech Stack](https://img.shields.io/badge/Stack-Node.js%20%7C%20MySQL%20%7C%20Glassmorphism-blue)

## ✨ Key Features

### 🎨 User Interface
- **Glassmorphism Design:** Modern, premium UI with frosted glass effects and vibrant gradients.
- **Responsive Layout:** Fully optimized for desktop, tablet, and mobile devices.
- **Interactive Dashboard:** 3D hover effects, animated stats, and smooth transitions.

### 🚀 Core Functionality
- **Role-Based Access Control (RBAC):** Distinct panels for **Admins** and **Students**.
- **Secure Authentication:** Session-based login with bcrypt password hashing.
- **File Management:** Upload, organize, and download PDF/Word documents.
- **Advanced Search:** Filter notes by Subject, Semester, and Topic instantly.
- **Document Preview:** View PDF and Word documents directly in the browser without downloading.

### ⚡ Performance & Backend
- **Optimized MySQL Database:** Indexed for fast searching and sorting.
- **Connection Pooling:** Smart handling of database connections for high concurrency.
- **Pagination:** efficiently handles large datasets.
- **Stats Caching:** Caches dashboard statistics to reduce database load.
- **Automated Backups:** Integrated script to backup your database safely.

---

## 🛠️ Technology Stack

- **Backend:** Node.js, Express.js
- **Database:** MySQL 8.0, Sequelize ORM
- **Frontend:** HTML5, CSS3 (Custom Glassmorphism), Vanilla JavaScript
- **Security:** Helmet, Express-Rate-Limit, Bcrypt
- **Real-time:** Socket.io (for notifications)

---

## 🚀 Getting Started

### Prerequisites
- [Node.js](https://nodejs.org/) (v16 or higher)
- [MySQL Server](https://dev.mysql.com/downloads/installer/) (v8.0+)

### 1. Installation
Clone the repository and install dependencies:
```bash
git clone <repository-url>
cd "AIUB Online library management system"
npm install
```

### 2. Database Configuration
Create a `.env` file in the root directory (or update the existing one):
```env
# Server Config
PORT=3005
NODE_ENV=development
SESSION_SECRET=your_secure_random_secret_key_here

# Database Config
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=online_notes_system
DB_DIALECT=mysql

# Performance Tuning
DB_POOL_MAX=20
DB_POOL_MIN=2
STATS_CACHE_TTL=300000
```

### 3. Initialize Database
The application will automatically create the tables on the first run.
To check database health:
```bash
npm run dev
# Then visit: http://localhost:3005/api/health
```

### 4. Run the Application
Start the development server:
```bash
npm run dev
```
Access the application at: **[http://localhost:3005](http://localhost:3005)**

---

## � Default Credentials

| Role | Username | Password | Access |
|------|----------|----------|--------|
| **Admin** | `admin` | `admin123` | Full Control (Upload, Delete, Manage Users) |
| **Student** | `student` | `student123` | Read-only (View, Search, Download) |

---

## 🛡️ Database Management

### Create a Backup
Run the built-in backup script to save a snapshot of your data:
```bash
npm run backup
```
Backups are saved in the `./backups` folder.

### Restore Data
To restore from a backup file:
```bash
mysql -u root -p online_notes_system < backups/your-backup-file.sql
```

---

## 📂 Project Structure

```
├── public/             # Static files (CSS, JS, Images)
│   ├── style.css       # Premium Glassmorphism Styles
│   └── app.js          # Frontend Logic
├── src/
│   ├── config/         # Database & App Config
│   ├── controllers/    # Business Logic (MVC)
│   ├── models/         # Sequelize Database Models
│   ├── routes/         # API Routes
│   └── utils/          # Helper functions
├── scripts/            # Admin scripts (Backup, Migration)
├── uploads/            # Stored document files
├── server.js           # App Entry Point
└── package.json        # Dependencies
```

---

## � Future Roadmap (Phase 5)
- [ ] **Full-Text Search:** Search content inside PDF documents.
- [ ] **User Profiles:** Avatars and bio for students.
- **Social Features:** Comments and ratings on notes.
- **Dark Mode:** Toggle between Light and Glass-Dark themes.

---

&copy; 2026 AIUB Notes System. Built with ❤️ for Students.
