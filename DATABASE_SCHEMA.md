# Database Schema Documentation

This document visualizes the database structure for the AIUB Online Library Management System.

## Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    User ||--o{ Note : "uploads"
    
    User {
        int id PK
        string username "Unique, Indexed"
        string password "Hashed"
        enum role "admin, student"
        boolean isBlocked "Default: false"
        datetime createdAt
        datetime updatedAt
    }

    Note {
        int id PK
        string title
        string filename
        string original_name
        string subject "Indexed"
        string semester "Indexed"
        string topic "Indexed"
        int uploadedBy FK "Ref: User.id"
        int fileSize
        string mimeType
        datetime createdAt "Indexed"
        datetime updatedAt
    }
```

## Table Details

### `sys_users` (Users)
Stores authentication details for both Admins and Students.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | INT | PK, Auto Inc | Unique User ID |
| `username` | VARCHAR(255) | Unique, Not Null | Login username |
| `password` | VARCHAR(255) | Not Null | Bcrypt hashed password |
| `role` | ENUM | Not Null | 'admin' or 'student' |
| `isBlocked` | BOOLEAN | Default: 0 | Account status |

### `sys_notes` (Notes)
Stores metadata for uploaded learning materials.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | INT | PK, Auto Inc | Unique Note ID |
| `title` | VARCHAR(255) | Not Null | Display title of the note |
| `filename` | VARCHAR(255) | Not Null | Stored filename on disk |
| `original_name`| VARCHAR(255) | Not Null | Original upload filename |
| `subject` | VARCHAR(100) | Indexed | Subject/Course name |
| `semester` | VARCHAR(50) | Indexed | e.g. "Spring 2026" |
| `topic` | VARCHAR(100) | Indexed | Specific topic |
| `uploadedBy` | INT | FK | ID of Uploader (Admin) |
| `fileSize` | INT | | Size in bytes |
| `createdAt` | DATETIME | Indexed | Upload timestamp |

## Indexes & Optimization

The database is optimized with the following indexes for high-performance filtering:

1.  **Search Filters**:
    *   `idx_subject` on `subject`
    *   `idx_semester` on `semester`
    *   `idx_topic` on `topic`
    *   **Composite**: `idx_subject_semester` (`subject`, `semester`)

2.  **Sorting**:
    *   `idx_created_at` on `createdAt` (for "Newest First" display)

3.  **User Lookups**:
    *   `idx_username` on `username` (for fast login)
