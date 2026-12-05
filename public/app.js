
// DOM Elements
const loginForm = document.getElementById('login-form');
const uploadForm = document.getElementById('upload-form');
const notesContainer = document.getElementById('notes-list');
const studentListContainer = document.getElementById('student-list');
const filterSubject = document.getElementById('filter-subject');
const filterSemester = document.getElementById('filter-semester');
const filterTopic = document.getElementById('filter-topic');

// State
let allNotes = [];
let editingNoteId = null;
let isAdminMode = false;

// Notification Toast System
function showNotification(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `notification-toast ${type}`;
    toast.innerHTML = `
        <i class="fa-solid ${type === 'success' ? 'fa-circle-check' : 'fa-circle-exclamation'}"></i>
        <span>${message}</span>
    `;

    document.body.appendChild(toast);

    // Trigger animation
    setTimeout(() => toast.classList.add('show'), 10);

    // Remove after 3 seconds
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// Socket.io Real-time Notifications
if (typeof io !== 'undefined') {
    const socket = io();

    // Targeted notification: the server emits 'new-notification' ONLY to
    // the private room (user_<id>) of students registered for the note's
    // course. Unregistered students / other courses never receive it.
    socket.on('new-notification', (data) => {
        if (!window.location.pathname.includes('admin')) {
            showNotification(`🔔 New note in ${data.courseName}: "${data.title}"`, 'success');

            // Refresh badge + panel + notes list
            if (typeof loadNotifications === 'function') loadNotifications();
            if (typeof loadNotes === 'function') loadNotes(false);
        }
    });

    // A course the student was registered for was deleted by an admin.
    // Their registration was cancelled — explain why notifications stop.
    socket.on('course-deleted', (data) => {
        if (!window.location.pathname.includes('admin')) {
            showNotification(`📚 "${data.courseName}" was removed by an admin. You will no longer receive notifications for it.`, 'error');

            // Refresh course cards + notifications panel
            if (typeof loadCourses === 'function') loadCourses();
            if (typeof loadNotifications === 'function') loadNotifications();
        }
    });
}

// Helper to format date is now in utils.js

// Login Logic
if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const username = document.getElementById('username')?.value;
        const password = document.getElementById('password')?.value;
        const errorMsg = document.getElementById('error-msg');
        const submitButton = e.target.querySelector('button[type="submit"]');

        // Show loading state (with fallback)
        if (typeof setButtonLoading === 'function') {
            setButtonLoading(submitButton);
        } else if (submitButton) {
            submitButton.disabled = true;
            submitButton.textContent = 'Logging in...';
        }

        if (errorMsg) errorMsg.classList.add('hidden');

        try {
            console.log('Sending login request...');
            const res = await fetch('/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });

            const data = await res.json();
            console.log('Login response:', data);

            if (data.success) {
                if (data.role === 'admin') window.location.href = '/admin';
                else window.location.href = '/student';
            } else {
                if (errorMsg) {
                    errorMsg.textContent = data.message || 'Login failed';
                    errorMsg.classList.remove('hidden');
                }
            }
        } catch (err) {
            console.error('Login Error:', err);
            if (errorMsg) {
                errorMsg.textContent = 'Connection Error: Cannot reach server';
                errorMsg.classList.remove('hidden');
            }
        } finally {
            // Remove loading state (with fallback)
            if (typeof removeButtonLoading === 'function') {
                removeButtonLoading(submitButton);
            } else if (submitButton) {
                submitButton.disabled = false;
                submitButton.textContent = 'Login';
            }
        }
    });
}

// Fetch and Display Notes
const loadNotes = async (isAdmin) => {
    console.log('============ loadNotes CALLED ============');
    console.log('isAdmin:', isAdmin);

    try {
        // Show loading overlay (with fallback)
        if (typeof showLoading === 'function') {
            console.log('Calling showLoading()');
            showLoading();
        } else {
            console.log('showLoading not available');
        }

        console.log('Fetching from /api/notes...');
        const res = await fetch('/api/notes');
        console.log('Response received - Status:', res.status, res.statusText);

        if (res.status === 401 || res.status === 403) {
            console.error('❌ Unauthorized! Redirecting to login...');
            window.location.href = '/';
            return;
        }

        if (!res.ok) {
            console.error('❌ API Error:', res.status, res.statusText);
            const errorText = await res.text();
            console.error('Error details:', errorText);
            alert(`API Error ${res.status}: ${errorText}`);
            return;
        }

        const responseData = await res.json();

        // Handle both new paginated response and old array response
        let notesList = [];
        if (responseData.notes && Array.isArray(responseData.notes)) {
            notesList = responseData.notes;
            console.log('✅ Received paginated notes:', notesList.length, 'Page:', responseData.pagination?.page);
        } else if (Array.isArray(responseData)) {
            notesList = responseData;
            console.log('✅ Received array notes:', notesList.length);
        } else {
            console.error('❌ Unexpected API response format:', responseData);
            notesList = [];
        }

        allNotes = notesList;
        console.log('first note:', allNotes[0]);
        isAdminMode = isAdmin;

        // Always use the table renderer now, passing isAdmin flag
        console.log('Calling renderManageNotesTable with', allNotes.length, 'notes');
        renderManageNotesTable(allNotes, isAdmin);

        console.log('Calling populateAdminFilters');
        populateAdminFilters(allNotes);

        console.log('============ loadNotes COMPLETE ============');

    } catch (err) {
        console.error('❌❌❌ CRITICAL ERROR in loadNotes:', err);
        console.error('Error stack:', err.stack);
        alert('Failed to load notes: ' + err.message);

        if (typeof showNotification === 'function') {
            showNotification('Failed to load notes. Please try again.', 'error');
        }
    } finally {
        // Hide loading overlay (with fallback)
        if (typeof hideLoading === 'function') {
            console.log('Calling hideLoading()');
            hideLoading();
        } else {
            console.log('hideLoading not available');
        }
    }
};

const renderNotes = (notes, isAdmin) => {
    if (!notesContainer) return;

    notesContainer.innerHTML = notes.map(note => `
        <div class="note-card">
            <div class="note-header">
                <div class="note-title">${note.title}</div>
                <div class="badges">
                    <span class="badge">${note.subject}</span>
                    <span class="badge">${note.semester}</span>
                    <span class="badge">${note.topic}</span>
                </div>
            </div>
            
            <div class="note-actions">
                <a href="/api/notes/file/${note.id}?download=1" class="btn btn-sm btn-primary" style="text-decoration:none;">
                    <i class="fa-solid fa-download"></i>
                </a>
                ${isAdmin ? `
                    <button onclick="editNote(${note.id})" class="btn btn-sm btn-warning">
                        <i class="fa-solid fa-pen"></i>
                    </button>
                    <button onclick="deleteNote(${note.id})" class="btn btn-sm btn-danger">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                ` : ''}
            </div>
            <div style="font-size: 0.8rem; color: var(--text-muted); margin-top: 0.5rem;">
                ${formatDate(note.uploaded_at || note.createdAt)}
            </div>
        </div>
    `).join('');

    if (notes.length === 0) {
        notesContainer.innerHTML = '<p class="text-center text-muted" style="grid-column: 1/-1;">No notes found.</p>';
    }
};

const renderManageNotesTable = (notes, isAdmin = true) => {
    const list = document.getElementById('manage-notes-list');
    if (!list) return;

    console.log('renderManageNotesTable called with:', notes.length, 'notes, isAdmin:', isAdmin);

    list.innerHTML = notes.map(note => `
        <tr>
            <td class="note-title-cell" data-label="Title"
                style="font-weight:500; color:var(--text-main);">
                ${note.title}
            </td>
            <td data-label="Subject"><span class="badge">${note.subject}</span></td>
            <td data-label="Semester"><span class="badge">${note.semester}</span></td>
            <td data-label="Topic"><span class="badge">${note.topic}</span></td>
            <td data-label="Uploaded" style="color:var(--text-muted); font-size:0.9rem;">${formatDate(note.uploaded_at || note.createdAt)}</td>
            <td data-label="Actions">
                <div class="row-actions" style="display:flex; gap:0.5rem;">
                    <button onclick="showPreview(${note.id}, '${note.filename}', '${note.title}')" class="btn btn-sm btn-primary" title="Preview">
                        <i class="fa-solid fa-eye"></i> Preview
                    </button>
                    <a href="/api/notes/file/${note.id}?download=1" class="btn btn-sm btn-primary" title="Download">
                        <i class="fa-solid fa-download"></i> Download
                    </a>
                    ${isAdmin ? `
                    <button onclick="editNote(${note.id})" class="btn btn-sm btn-warning" title="Edit">
                        <i class="fa-solid fa-pen"></i>
                    </button>
                    <button onclick="deleteNote(${note.id})" class="btn btn-sm btn-danger" title="Delete">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                    ` : ''}
                </div>
            </td>
        </tr>
    `).join('');

    if (notes.length === 0) {
        list.innerHTML = '<tr><td colspan="6" class="text-center text-muted">No notes found.</td></tr>';
    }

    // Update count
    const countEl = document.getElementById('admin-note-count');
    if (countEl) countEl.textContent = notes.length;

    // Also populate recent notes if on dashboard (student view mainly)
    const recentList = document.getElementById('recent-notes-list');
    if (recentList && !isAdmin) {
        // Show top 3 recent notes on dashboard
        const recent = notes.slice(0, 3);
        recentList.innerHTML = recent.map(note => `
        <div class="note-card">
            <div class="note-header">
                <div class="note-title">${note.title}</div>
                <div class="badges">
                    <span class="badge">${note.subject}</span>
                </div>
            </div>
            <div style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 0.5rem;">
                ${formatDate(note.uploaded_at || note.createdAt)}
            </div>
             <div class="note-actions">
                <button onclick="showPreview(${note.id}, '${note.filename}', '${note.title}')" class="btn btn-sm btn-primary">
                    <i class="fa-solid fa-eye"></i> Preview
                </button>
                <a href="/api/notes/file/${note.id}?download=1" class="btn btn-sm btn-primary" style="text-decoration: none;">
                    <i class="fa-solid fa-download"></i> Download
                </a>
            </div>
        </div>
        `).join('');
        if (recent.length === 0) recentList.innerHTML = '<p>No recent notes.</p>';

        // Update dashboard stats too
        const totalNotesEl = document.getElementById('total-notes');
        if (totalNotesEl) totalNotesEl.textContent = notes.length;
    }
};

// Preview System
const previewOverlay = document.getElementById('preview-overlay');
const previewTitle = document.getElementById('preview-title');
const previewBody = document.getElementById('preview-body');

window.showPreview = async (id, filename, title) => {
    console.log('Show Preview:', id, filename, title);
    if (!previewOverlay) return;

    previewTitle.textContent = title;
    const ext = filename.split('.').pop().toLowerCase();
    const filePath = `/api/notes/file/${id}`;

    // Clear previous content
    previewBody.innerHTML = '';
    previewBody.style.overflow = 'auto'; // Ensure scrolling is enabled

    if (ext === 'pdf') {
        previewBody.style.display = 'flex'; // Reset to flex to center PDF
        previewBody.style.alignItems = 'center';
        previewBody.innerHTML = `<iframe src="${filePath}#toolbar=0&navpanes=0"></iframe>`;
        previewBody.style.overflow = 'hidden';
    } else if (ext === 'docx') {
        // Change display to block so it renders from the absolute top instead of flex centering
        previewBody.style.display = 'block';
        
        // Create container for docx
        const docContainer = document.createElement('div');
        docContainer.style.width = '100%';
        docContainer.style.backgroundColor = 'white';
        docContainer.style.color = 'black';
        docContainer.style.padding = '40px';
        docContainer.style.minHeight = '100%';
        previewBody.appendChild(docContainer);

        // Show loading state
        docContainer.innerHTML = '<div style="text-align:center; padding:2rem; color:#666;"><i class="fa-solid fa-spinner fa-spin" style="font-size:2rem; margin-bottom:1rem;"></i><br>Loading document...</div>';

        try {
            const response = await fetch(filePath);
            if (!response.ok) {
                if (response.status === 404) {
                    throw new Error('File not found on the server. The file might have been deleted or moved.');
                }
                throw new Error(`Failed to load file (${response.status} ${response.statusText})`);
            }
            const blob = await response.blob();

            // Clear loading and render
            docContainer.innerHTML = '';

            // Render using docx-preview
            // Render using docx-preview
            if (window.docx) {
                await window.docx.renderAsync(blob, docContainer, null, {
                    className: "docx_viewer",
                    inWrapper: false,
                    ignoreWidth: false,
                    ignoreHeight: false,
                    ignoreFonts: false,
                    breakPages: true,
                    ignoreLastRenderedPageBreak: true,
                    experimental: false,
                    trimXmlDeclaration: true,
                    useBase64URL: false,
                    useMathMLPolyfill: false,
                    debug: false
                });
                
                // Force the scroll container to start at the absolute top 
                // Because sometimes the renderer leaves the scrollbar in the middle
                previewBody.scrollTop = 0;
                docContainer.scrollTop = 0;
            } else {
                console.error('docx-preview library not loaded');
                docContainer.innerHTML = `
                    <div class="doc-preview">
                        <i class="fa-solid fa-triangle-exclamation"></i>
                        <p>Preview Library Missing</p>
                        <p class="doc-hint">The document preview library failed to load.</p>
                        <p class="doc-hint">Please check your internet connection or defined paths.</p>
                        <a href="${filePath}" download class="btn btn-primary" style="margin-top:1rem;">
                            <i class="fa-solid fa-download"></i> Download to View
                        </a>
                    </div>
                `;
            }
        } catch (error) {
            console.error('Docx render error:', error);
            previewBody.innerHTML = `
                <div class="doc-preview">
                    <i class="fa-solid fa-triangle-exclamation"></i>
                    <p>Error loading document</p>
                    <p class="doc-hint">${error.message}</p>
                    <a href="${filePath}" download class="btn btn-primary" style="margin-top:1rem;">
                        <i class="fa-solid fa-download"></i> Download to View
                    </a>
                </div>
            `;
        }
    } else {
        // Other file types or .doc
        previewBody.innerHTML = `
            <div class="doc-preview">
                <i class="fa-solid fa-file${['doc', 'docx'].includes(ext) ? '-word' : ''}"></i>
                <p>${ext === 'doc' ? 'Word Document (.doc)' : 'File Preview'}</p>
                <p class="doc-hint">Preview not available for this file type</p>
                <a href="${filePath}" download class="btn btn-primary" style="margin-top:1rem;">
                    <i class="fa-solid fa-download"></i> Download to View
                </a>
            </div>
        `;
    }

    previewOverlay.classList.remove('hidden');
    document.body.style.overflow = 'hidden'; // Prevent background scroll
};

window.hidePreview = () => {
    if (previewOverlay) {
        previewOverlay.classList.add('hidden');
        previewBody.innerHTML = '';
        document.body.style.overflow = ''; // Restore scroll
    }
};

// Close preview with Escape key
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !previewOverlay.classList.contains('hidden')) {
        hidePreview();
    }
});


// Admin Filters Logic
const adminSearch = document.getElementById('admin-search');
const adminFilterSubject = document.getElementById('admin-filter-subject');
const adminFilterSemester = document.getElementById('admin-filter-semester');

const populateAdminFilters = (notes) => {
    if (!adminFilterSubject) return;

    const subjects = [...new Set(notes.map(n => n.subject))];
    const semesters = [...new Set(notes.map(n => n.semester))];

    const populate = (el, items) => {
        const current = el.value;
        el.innerHTML = '<option value="">All ' + (el.id.toLowerCase().includes('subject') ? 'Subjects' : 'Semesters') + '</option>' +
            items.map(i => `<option value="${i}">${i}</option>`).join('');
        el.value = current;
    };

    populate(adminFilterSubject, subjects);
    populate(adminFilterSemester, semesters);
};

const filterAdminNotes = () => {
    if (!adminSearch) return;

    const query = adminSearch.value.toLowerCase();
    const s = adminFilterSubject.value;
    const sem = adminFilterSemester.value;

    const filtered = allNotes.filter(n => {
        const matchesSearch = n.title.toLowerCase().includes(query);
        const matchesSubject = s === '' || n.subject === s;
        const matchesSemester = sem === '' || n.semester === sem;
        return matchesSearch && matchesSubject && matchesSemester;
    });

    renderManageNotesTable(filtered, isAdminMode);
};

if (adminSearch) {
    // Use debounced search for better performance
    const debouncedFilter = debounce(filterAdminNotes, 300);
    adminSearch.addEventListener('input', debouncedFilter);
    adminFilterSubject.addEventListener('change', filterAdminNotes);
    adminFilterSemester.addEventListener('change', filterAdminNotes);
}

// Clear Filters Function
window.clearFilters = () => {
    const adminSearch = document.getElementById('admin-search');
    const adminFilterSubject = document.getElementById('admin-filter-subject');
    const adminFilterSemester = document.getElementById('admin-filter-semester');

    if (adminSearch) adminSearch.value = '';
    if (adminFilterSubject) adminFilterSubject.value = '';
    if (adminFilterSemester) adminFilterSemester.value = '';

    // Reload all notes
    renderManageNotesTable(allNotes, isAdminMode);
};

// Populate Filters (Student View)
const populateFilters = (notes) => {
    if (!filterSubject) return;

    const subjects = [...new Set(notes.map(n => n.subject))];
    const semesters = [...new Set(notes.map(n => n.semester))];
    const topics = [...new Set(notes.map(n => n.topic))];

    const populate = (el, items) => {
        const current = el.value;
        el.innerHTML = '<option value="">All</option>' + items.map(i => `<option value="${i}">${i}</option>`).join('');
        el.value = current;
    };

    if (filterSubject.options.length <= 1) populate(filterSubject, subjects);
    if (filterSemester.options.length <= 1) populate(filterSemester, semesters);
    if (filterTopic.options.length <= 1) populate(filterTopic, topics);
};

// Filter Logic
const applyFilters = () => {
    if (!filterSubject) return;

    const s = filterSubject.value;
    const sem = filterSemester.value;
    const t = filterTopic.value;

    const filtered = allNotes.filter(n =>
        (s === '' || n.subject === s) &&
        (sem === '' || n.semester === sem) &&
        (t === '' || n.topic === t)
    );
    renderNotes(filtered, false);
};

if (filterSubject) {
    filterSubject.addEventListener('change', applyFilters);
    filterSemester.addEventListener('change', applyFilters);
    filterTopic.addEventListener('change', applyFilters);
}

// Admin Upload/Update Logic
if (uploadForm) {
    uploadForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const formData = new FormData(uploadForm);
        const submitBtn = uploadForm.querySelector('button[type="submit"]');
        const isEditing = editingNoteId !== null;

        submitBtn.disabled = true;
        submitBtn.innerHTML = isEditing ? '<i class="fa-solid fa-spinner fa-spin"></i> Updating...' : '<i class="fa-solid fa-spinner fa-spin"></i> Uploading...';

        const url = editingNoteId ? `/api/notes/${editingNoteId}` : '/api/notes';
        const method = editingNoteId ? 'PUT' : 'POST';

        try {
            const res = await fetch(url, {
                method: method,
                body: formData
            });
            const data = await res.json();

            if (data.success) {
                // Show success notification
                showNotification(
                    isEditing ? '✅ Note updated successfully!' : '✅ Note uploaded successfully!',
                    'success'
                );

                // Reset form and clear all fields
                resetUploadForm();

                // Reload data
                loadNotes(true);
                loadStats();
            } else {
                showNotification(data.message || 'Operation failed', 'error');
            }
        } catch (err) {
            showNotification('Error occurred during upload', 'error');
        } finally {
            submitBtn.disabled = false;
            submitBtn.innerHTML = isEditing ? '<i class="fa-solid fa-upload"></i> Update Note' : '<i class="fa-solid fa-upload"></i> Upload Note';
        }
    });

    // Initial Load for Admin
    loadNotes(true);
    loadStats();
    loadStudents();
}

// Edit Note (Global)
window.editNote = (id) => {
    const note = allNotes.find(n => n.id === id);
    if (!note) return;

    editingNoteId = id;
    uploadForm.title.value = note.title;

    // Preselect the note's course (falls back to a course matching the subject
    // for notes created before the course system existed)
    const courseSelect = document.getElementById('course-select');
    if (courseSelect) {
        let val = note.courseId ? String(note.courseId) : '';
        if (!val) {
            const match = myCourses.find(c => c.name === note.subject);
            if (match) val = String(match.id);
        }
        courseSelect.value = val;
    }

    uploadForm.semester.value = note.semester;
    uploadForm.topic.value = note.topic;

    // Change UI to Edit Mode
    document.querySelector('#form-title').textContent = 'Edit Note';
    uploadForm.querySelector('button[type="submit"]').textContent = 'Update Note';

    // Add Cancel Button if not exists
    if (!document.getElementById('cancel-edit')) {
        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.id = 'cancel-edit';
        cancelBtn.className = 'btn btn-secondary'; // Use class instead of inline style
        cancelBtn.textContent = 'Cancel Edit';
        cancelBtn.style.marginLeft = '1rem';
        cancelBtn.onclick = resetUploadForm;

        // Append to the flex-end container specifically
        const actionContainer = uploadForm.querySelector('.flex-end');
        if (actionContainer) actionContainer.appendChild(cancelBtn);
    }

    // Switch to Manage Notes tab (Upload/Edit Form) automatically
    if (typeof switchTab === 'function') {
        const navLinks = document.querySelectorAll('.nav-links li');
        navLinks.forEach(li => {
            if (li.innerText.includes('Manage Notes')) {
                switchTab('manage-notes', li); // Switch to the form tab
            }
        });
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
};

const resetUploadForm = () => {
    uploadForm.reset();
    editingNoteId = null;

    // Reset form title and button
    document.querySelector('#form-title').textContent = 'Upload New Note';
    uploadForm.querySelector('button[type="submit"]').innerHTML = '<i class="fa-solid fa-upload"></i> Upload Note';

    // Remove cancel button if exists
    const cancelBtn = document.getElementById('cancel-edit');
    if (cancelBtn) cancelBtn.remove();

    // Clear file input display text
    const fileInput = uploadForm.querySelector('input[type="file"]');
    if (fileInput && fileInput.previousElementSibling) {
        fileInput.previousElementSibling.textContent = 'Click to select a file';
    }
};


// Fetch Stats
async function loadStats() {
    try {
        const res = await fetch('/api/stats');
        if (res.ok) {
            const data = await res.json();
            const usersEl = document.getElementById('total-users');
            const adminsEl = document.getElementById('total-admins');
            const notesEl = document.getElementById('total-notes');
            if (usersEl) usersEl.textContent = data.students;
            if (adminsEl) adminsEl.textContent = data.admins;
            if (notesEl) notesEl.textContent = data.notes;
        }
    } catch (err) { console.error(err); }
}

// Manage Students
async function loadStudents() {
    if (!studentListContainer) return;
    try {
        const res = await fetch('/api/users');
        const students = await res.json();

        studentListContainer.innerHTML = students.map(s => `
            <tr style="border-bottom: 1px solid var(--border);">
                <td data-label="User">
                    <div style="display:flex; align-items:center; gap:1rem;">
                        <div style="width:36px; height:36px; background:linear-gradient(135deg, var(--primary), #a855f7); border-radius:10px; display:flex; align-items:center; justify-content:center; color:white; font-weight:600;">
                            ${s.username.charAt(0).toUpperCase()}
                        </div>
                        <span style="font-weight:500; color:var(--text-main);">${s.username}</span>
                    </div>
                </td>
                <td data-label="Role">
                    <span class="badge ${s.role === 'admin' ? 'badge-primary' : 'badge-secondary'}">
                        ${(s.role || 'student').toUpperCase()}
                    </span>
                </td>
                <td data-label="Status">
                    <div class="status-indicator ${s.isBlocked ? 'offline' : 'online'}">
                        <div class="dot"></div>
                        <span>${s.isBlocked ? 'Blocked' : 'Active'}</span>
                    </div>
                </td>
                <td data-label="Actions">
                    <div class="row-actions" style="display:flex; gap:0.5rem;">
                        <button onclick="toggleBlock(${s.id})" class="btn btn-sm ${s.isBlocked ? 'btn-success' : 'btn-danger'}" title="${s.isBlocked ? 'Unblock User' : 'Block User'}" style="width:auto; padding: 0.4rem 0.8rem;">
                            ${s.isBlocked ? '<i class="fa-solid fa-unlock"></i> Unblock' : '<i class="fa-solid fa-ban"></i> Block'}
                        </button>
                        ${s.role !== 'admin' ? `
                        <button onclick="deleteUser(${s.id})" class="btn btn-sm btn-danger" title="Delete User" style="width:auto; padding: 0.4rem 0.8rem;">
                            <i class="fa-solid fa-trash"></i>
                        </button>` : ''}
                    </div>
                </td>
            </tr>
        `).join('');
    } catch (err) { console.error(err); }
}

window.toggleBlock = async (id) => {
    try {
        const res = await fetch(`/api/users/${id}/block`, { method: 'POST' });
        const data = await res.json();
        if (data.success) {
            loadStudents();
        }
    } catch (err) { alert('Failed to toggle block'); }
};

// Student Initial Load
if (window.location.pathname.endsWith('/student') || window.location.pathname.includes('student.html') || filterSubject) {
    loadNotes(false);
}

// Delete Note (Global function)
let noteToDelete = null;

window.deleteNote = (id) => {
    noteToDelete = id;
    document.getElementById('delete-modal').classList.remove('hidden');
};

window.closeDeleteModal = () => {
    document.getElementById('delete-modal').classList.add('hidden');
    noteToDelete = null;
};

window.confirmDelete = async () => {
    if (!noteToDelete) return;

    try {
        const res = await fetch(`/api/notes/${noteToDelete}`, { method: 'DELETE' });
        const data = await res.json();

        if (data.success) {
            showNotification('✅ Document deleted successfully!', 'success');
            loadNotes(true);
            loadStats();
        } else {
            showNotification(data.message || 'Delete failed', 'error');
        }
    } catch (err) {
        showNotification('Error deleting document', 'error');
    } finally {
        closeDeleteModal();
    }
};

// Logout - Handled via href="/api/logout" in HTML

// ============================================
// HOME PAGE JAVASCRIPT
// ============================================

// Smooth Scrolling for Navigation Links
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function (e) {
        const hrefAttr = this.getAttribute('href');
        if (!hrefAttr || hrefAttr === '#') return; // placeholder links: sidebar nav uses switchTab instead
        e.preventDefault();
        const target = document.querySelector(hrefAttr);
        if (target) {
            target.scrollIntoView({
                behavior: 'smooth',
                block: 'start'
            });
        }
    });
});

// Animated Counter for Stats
function animateCounter(element) {
    const target = parseInt(element.getAttribute('data-target'));
    const duration = 2000; // 2 seconds
    const increment = target / (duration / 16); // 60fps
    let current = 0;

    const updateCounter = () => {
        current += increment;
        if (current < target) {
            element.textContent = Math.floor(current);
            requestAnimationFrame(updateCounter);
        } else {
            element.textContent = target;
        }
    };

    updateCounter();
}

// --- Settings Logic ---

// Change Password
const changePasswordForm = document.getElementById('change-password-form');
if (changePasswordForm) {
    changePasswordForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const formData = new FormData(changePasswordForm);
        const currentPassword = formData.get('currentPassword');
        const newPassword = formData.get('newPassword');
        const confirmPassword = formData.get('confirmPassword');

        if (newPassword !== confirmPassword) {
            showNotification('New passwords do not match', 'error');
            return;
        }

        try {
            const res = await fetch('/api/change-password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ currentPassword, newPassword })
            });
            const data = await res.json();

            if (data.success) {
                showNotification('✅ Password updated successfully', 'success');
                changePasswordForm.reset();
            } else {
                showNotification(data.message || 'Failed to update password', 'error');
            }
        } catch (err) {
            showNotification('Error updating password', 'error');
        }
    });
}

// Update Profile (Username)
const updateProfileForm = document.getElementById('update-profile-form');
if (updateProfileForm) {
    updateProfileForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const formData = new FormData(updateProfileForm);
        const username = formData.get('username');
        const submitBtn = updateProfileForm.querySelector('button[type="submit"]');

        if (username.length < 3) {
            showNotification('Username must be at least 3 characters', 'error');
            return;
        }

        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Updating...';

        try {
            const res = await fetch('/api/users/profile', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username })
            });

            const data = await res.json();
            if (data.success) {
                showNotification('✅ ' + data.message, 'success');

                // Update Session and Greeting immediately
                if (data.username) {
                    sessionStorage.setItem('username', data.username);
                    updateDashboardGreeting();
                }

                updateProfileForm.reset();
            } else {
                showNotification(data.message || 'Failed to update profile', 'error');
            }
        } catch (err) {
            showNotification('Error updating profile', 'error');
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Update Username';
        }
    });
}

// Create Admin
const createAdminForm = document.getElementById('create-admin-form');
if (createAdminForm) {
    createAdminForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const formData = new FormData(createAdminForm);
        const username = formData.get('username');
        const password = formData.get('password');
        const confirmPassword = formData.get('confirmPassword');

        if (password !== confirmPassword) {
            showNotification('Passwords do not match', 'error');
            return;
        }

        try {
            const res = await fetch('/api/create-admin', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });
            const data = await res.json();

            if (data.success) {
                showNotification('✅ New admin created successfully', 'success');
                createAdminForm.reset();
            } else {
                showNotification(data.message || 'Failed to create admin', 'error');
            }
        } catch (err) {
            showNotification('Error creating admin', 'error');
        }
    });
}

// Intersection Observer for Stats Animation
const statsObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            const statNumbers = entry.target.querySelectorAll('.stat-number');
            statNumbers.forEach(num => {
                if (num.textContent === '0') {
                    animateCounter(num);
                }
            });
            statsObserver.unobserve(entry.target);
        }
    });
}, { threshold: 0.5 });

// Observe stats section if it exists
const statsSection = document.querySelector('.stats-section');
if (statsSection) {
    statsObserver.observe(statsSection);
}

// Navbar scroll effect
let lastScroll = 0;
const navbar = document.querySelector('.navbar');

if (navbar) {
    window.addEventListener('scroll', () => {
        const currentScroll = window.pageYOffset;

        if (currentScroll > 100) {
            navbar.style.background = 'rgba(15, 23, 42, 0.95)';
            navbar.style.boxShadow = '0 4px 6px rgba(0, 0, 0, 0.1)';
        } else {
            navbar.style.background = 'rgba(15, 23, 42, 0.8)';
            navbar.style.boxShadow = 'none';
        }

        lastScroll = currentScroll;
    });
}

// Initialize Dashboard Data on Page Load
window.addEventListener('DOMContentLoaded', () => {
    console.log('Page loaded, initializing...');
    const path = window.location.pathname;

    // Check if we're on admin or student page
    if (path.includes('/admin') || path === '/admin') {
        console.log('Admin page detected, loading notes...');
        loadNotes(true); // Load as admin
        loadCourses();   // Fill the upload form course dropdown
        updateDashboardGreeting(); // Update greeting
    } else if (path.includes('/student') || path === '/student') {
        console.log('Student page detected, loading notes...');
        loadNotes(false); // Load as student
        loadCourses();    // Course registration section
        loadNotifications(); // Bell badge + panel
        updateDashboardGreeting(); // Update greeting
    }
});

// Update Dashboard Greeting
async function updateDashboardGreeting() {
    console.log('Updating Dashboard Greeting...');
    let storedUser = sessionStorage.getItem('username');

    if (!storedUser) {
        console.log('Username not in sessionStorage, fetching from /api/me...');
        try {
            const res = await fetch('/api/me');
            if (res.ok) {
                const data = await res.json();
                if (data.success && data.username) {
                    storedUser = data.username;
                    sessionStorage.setItem('username', storedUser);
                    console.log('Username fetched and stored:', storedUser);
                }
            } else {
                console.warn('/api/me failed:', res.status);
            }
        } catch (err) {
            console.error('Failed to fetch user session:', err);
        }
    }

    if (storedUser) {
        // Capitalize first letter
        const displayUser = storedUser.charAt(0).toUpperCase() + storedUser.slice(1);
        console.log('Setting display user to:', displayUser);

        // Update Top Bar
        const dashboardName = document.getElementById('dashboard-username');
        if (dashboardName) {
            dashboardName.textContent = displayUser;
            dashboardName.setAttribute('data-text', displayUser);
        }

        // Update Splash Screen
        const splashTitle = document.querySelector('.splash-title');
        if (splashTitle) {
            // Check if wave span exists, if not re-add it
            const wave = splashTitle.querySelector('.wave') ? splashTitle.querySelector('.wave').outerHTML : '<span class="wave">👋</span>';
            splashTitle.innerHTML = `Hello, ${displayUser} ${wave}`;
        }
    }
}

// Logout Logic
const logoutBtn = document.getElementById('logout-btn');
if (logoutBtn) {
    logoutBtn.addEventListener('click', (e) => {
        sessionStorage.clear(); // Clear all session data
    });
}

// Admin Management Logic
const loadAdmins = async () => {
    const list = document.getElementById('admin-list');
    if (!list) return;

    try {
        const res = await fetch('/api/admins');
        const admins = await res.json();

        list.innerHTML = admins.map(admin => `
            <tr>
                <td data-label="Admin">
                    <div style="display:flex; align-items:center; gap:0.8rem;">
                        <div style="width:32px; height:32px; background:linear-gradient(135deg, var(--primary), #818cf8); border-radius:50%; display:flex; align-items:center; justify-content:center; color:white; font-weight:600; font-size:0.9rem;">
                            ${admin.username.charAt(0).toUpperCase()}
                        </div>
                        <span style="font-weight:500; color:var(--text-main);">${admin.username}</span>
                    </div>
                </td>
                <td data-label="Email" style="color:var(--text-muted); overflow-wrap:anywhere;">${admin.email}</td>
                <td data-label="Created" style="color:var(--text-muted); font-size:0.9rem;">${formatDate(admin.createdAt)}</td>
                <td data-label="Actions">
                    <button onclick="deleteAdmin(${admin.id})" class="btn btn-sm btn-danger" title="Delete Admin" style="padding: 0.4rem 0.8rem;">
                        <i class="fa-solid fa-trash"></i> Delete
                    </button>
                </td>
            </tr>
        `).join('');
    } catch (err) {
        console.error('Error loading admins:', err);
    }
};

let deleteType = null; // 'note' or 'admin'
let itemToDelete = null;

window.deleteAdmin = (id) => {
    deleteType = 'admin';
    itemToDelete = id;
    const modal = document.getElementById('delete-modal');
    modal.querySelector('.modal-title').textContent = 'Delete Admin?';
    modal.querySelector('.modal-message').textContent = 'Are you sure you want to delete this admin? This action cannot be undone.';
    modal.classList.remove('hidden');
};

// Override deleteNote to set type
const originalDeleteNote = window.deleteNote;
window.deleteNote = (id) => {
    deleteType = 'note';
    itemToDelete = id;
    const modal = document.getElementById('delete-modal');
    modal.querySelector('.modal-title').textContent = 'Delete Document?';
    modal.querySelector('.modal-message').textContent = 'Are you sure you want to delete this document? This action cannot be undone.';
    modal.classList.remove('hidden');
};


window.deleteUser = (id) => {
    deleteType = 'student';
    itemToDelete = id;
    const modal = document.getElementById('delete-modal');
    modal.querySelector('.modal-title').textContent = 'Delete Student?';
    modal.querySelector('.modal-message').textContent = 'Are you sure you want to delete this student?';
    modal.classList.remove('hidden');
};

window.confirmDelete = async () => {
    if (!itemToDelete) return;

    try {
        let url, successMsg;
        if (deleteType === 'admin') {
            url = `/api/admins/${itemToDelete}`;
            successMsg = '✅ Admin deleted successfully!';
        } else if (deleteType === 'student') {
            url = `/api/users/${itemToDelete}`;
            successMsg = '✅ Student deleted successfully!';
        } else if (deleteType === 'course') {
            url = `/api/courses/${itemToDelete}`;
            successMsg = '✅ Course deleted successfully!';
        } else {
            url = `/api/notes/${itemToDelete}`;
            successMsg = '✅ Document deleted successfully!';
        }

        const res = await fetch(url, { method: 'DELETE' });
        const data = await res.json();

        if (data.success) {
            showNotification(data.message ? `✅ ${data.message}` : successMsg, 'success');
            if (deleteType === 'admin') {
                loadAdmins();
                loadStats();
            } else if (deleteType === 'student') {
                loadStudents();
                loadStats();
            } else if (deleteType === 'course') {
                loadCourses(); // refreshes Existing Courses table + upload dropdown
            } else {
                loadNotes(true);
                loadStats();
            }
        } else {
            showNotification(data.message || 'Delete failed', 'error');
        }
    } catch (err) {
        showNotification('Error deleting item', 'error');
    } finally {
        closeDeleteModal();
        deleteType = null;
    }
};

// Tab Switcher Logic (Global)
window.switchTab = (tabId, element) => {
    // Remove active class from all links and sections
    document.querySelectorAll('.nav-links li').forEach(li => li.classList.remove('active'));
    document.querySelectorAll('.section-content').forEach(sec => sec.classList.remove('active'));

    // Activate clicked link and target section
    if (element) element.classList.add('active');
    const target = document.getElementById(tabId + '-section');
    if (target) target.classList.add('active');

    // Load data based on tab
    if (tabId === 'settings') {
        loadAdmins();
    } else if (tabId === 'students') {
        loadStudents();
    } else if (tabId === 'courses') {
        loadCourses();
    } else if (tabId === 'dashboard') {
        // Keep notification badge fresh when returning to the dashboard
        if (typeof loadNotifications === 'function') loadNotifications();
    }

    // Close the mobile drawer after choosing a section
    const layout = document.querySelector('.admin-layout');
    if (layout) layout.classList.remove('sidebar-open');
};

// ============================================
// MOBILE NAVIGATION (Dashboard drawer + Landing menu)
// Safe to run on every page: each block activates
// only when its elements exist.
// ============================================
(function () {
    const initMobileNav = () => {
        // --- Dashboard sidebar drawer ---
        const layout = document.querySelector('.admin-layout');
        const toggle = layout ? layout.querySelector('.sidebar-toggle') : null;
        const backdrop = layout ? layout.querySelector('.sidebar-backdrop') : null;

        if (layout && toggle) {
            const closeSidebar = () => layout.classList.remove('sidebar-open');

            toggle.addEventListener('click', (e) => {
                e.stopPropagation();
                layout.classList.toggle('sidebar-open');
            });

            if (backdrop) backdrop.addEventListener('click', closeSidebar);

            // Close drawer when the Logout link is clicked (switchTab handles section links)
            layout.querySelectorAll('.sidebar a[href]:not([href="#"])').forEach((a) => {
                a.addEventListener('click', closeSidebar);
            });

            // Close on Escape key
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') closeSidebar();
            });
        }

        // --- Landing page dropdown menu ---
        const navToggle = document.getElementById('nav-toggle');
        const navMenu = document.getElementById('nav-menu');

        if (navToggle && navMenu) {
            navToggle.addEventListener('click', (e) => {
                e.stopPropagation();
                const open = navMenu.classList.toggle('open');
                navToggle.classList.toggle('open', open);
                navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
            });

            navMenu.querySelectorAll('a').forEach((a) => {
                a.addEventListener('click', () => {
                    navMenu.classList.remove('open');
                    navToggle.classList.remove('open');
                    navToggle.setAttribute('aria-expanded', 'false');
                });
            });

            document.addEventListener('click', (e) => {
                if (!navMenu.contains(e.target) && !navToggle.contains(e.target)) {
                    navMenu.classList.remove('open');
                    navToggle.classList.remove('open');
                    navToggle.setAttribute('aria-expanded', 'false');
                }
            });
        }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initMobileNav);
    } else {
        initMobileNav();
    }
})();

// ============================================
// COURSE REGISTRATION + TARGETED NOTIFICATIONS
// Students register for multiple courses on "My Courses" and get
// notified only about notes uploaded for their registered courses.
// Safe to load on every page: each function guards its elements.
// ============================================

let myCourses = [];

// --- Courses ---
const loadCourses = async () => {
    try {
        const res = await fetch('/api/courses');
        if (res.status === 401 || res.status === 403) return;
        if (!res.ok) return;
        const data = await res.json();
        myCourses = data.courses || [];
        renderCourses();          // student dashboard section (no-op on admin)
        renderAdminCourses();     // admin "Existing Courses" table (no-op on student)
        fillAdminCourseSelect();  // admin upload form dropdown (no-op on student)
    } catch (err) {
        console.error('loadCourses error:', err);
        const grid = document.getElementById('courses-grid');
        if (grid) grid.innerHTML = '<p class="text-muted">Failed to load courses. Please refresh.</p>';
    }
};

const renderCourses = () => {
    const grid = document.getElementById('courses-grid');
    if (!grid) return; // Not on the student dashboard

    const enrolledCount = myCourses.filter(c => c.enrolled).length;
    const summary = document.getElementById('courses-summary');
    if (summary) {
        summary.textContent = enrolledCount > 0
            ? `You are registered for ${enrolledCount} course${enrolledCount > 1 ? 's' : ''}. You will be notified whenever new notes are uploaded for any of them — and never for courses you are not registered for.`
            : 'You are not registered for any course yet, so you will not receive any notifications. Register below to start getting notified about new notes.';
    }

    if (myCourses.length === 0) {
        grid.innerHTML = '<p class="text-muted">No courses are available yet. Ask an admin to add courses.</p>';
        return;
    }

    grid.innerHTML = myCourses.map(c => `
        <div class="course-card ${c.enrolled ? 'enrolled' : ''}">
            <div class="course-card-head">
                ${c.code ? `<span class="course-code">${escapeHtml(c.code)}</span>` : '<span></span>'}
                ${c.enrolled ? '<span class="course-enrolled-badge"><i class="fa-solid fa-circle-check"></i> Registered</span>' : ''}
            </div>
            <h4 class="course-name">${escapeHtml(c.name)}</h4>
            ${c.description ? `<p class="course-desc">${escapeHtml(c.description)}</p>` : '<p class="course-desc" style="opacity:0.6;">No description</p>'}
            <div class="course-foot">
                <span class="course-count"><i class="fa-solid fa-users"></i> ${c.enrolledCount} registered</span>
                ${c.enrolled
                    ? `<button class="btn btn-sm btn-secondary" onclick="unregisterCourse(${c.id})" style="padding: 0.4rem 0.8rem;"><i class="fa-solid fa-bell-slash"></i> Unregister</button>`
                    : `<button class="btn btn-sm btn-primary" onclick="registerCourse(${c.id})" style="padding: 0.4rem 0.8rem;"><i class="fa-solid fa-bell"></i> Register</button>`}
            </div>
        </div>
    `).join('');
};

// --- Admin: Existing Courses table ---
const renderAdminCourses = () => {
    const tbody = document.getElementById('admin-course-list');
    if (!tbody) return; // Not on the admin dashboard

    if (myCourses.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-muted" style="text-align:center;">No courses yet. Add your first course above.</td></tr>';
        return;
    }

    tbody.innerHTML = myCourses.map(c => `
        <tr>
            <td data-label="Code">${c.code ? `<span class="course-code">${escapeHtml(c.code)}</span>` : '<span class="text-muted">—</span>'}</td>
            <td data-label="Course" style="font-weight:600;">${escapeHtml(c.name)}</td>
            <td data-label="Description" class="text-muted" style="overflow-wrap:anywhere;">${c.description ? escapeHtml(c.description) : '—'}</td>
            <td data-label="Registered"><i class="fa-solid fa-users"></i> ${c.enrolledCount}</td>
            <td data-label="Notes"><i class="fa-solid fa-file-lines"></i> ${c.noteCount}</td>
            <td data-label="Actions">
                <button onclick="deleteCourse(${c.id})" class="btn btn-sm btn-danger" title="Delete course">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </td>
        </tr>
    `).join('');
};

// --- Admin: delete course ---
// Reuses the shared confirmation modal (deleteType = 'course').
window.deleteCourse = (id) => {
    const course = myCourses.find(c => c.id === id);
    if (!course) return;

    deleteType = 'course';
    itemToDelete = id;
    const modal = document.getElementById('delete-modal');
    modal.querySelector('.modal-title').textContent = 'Delete Course?';
    const impacts = [];
    if (course.enrolledCount > 0) {
        impacts.push(`${course.enrolledCount} registered student${course.enrolledCount > 1 ? 's' : ''} will be unregistered and no longer notified for it`);
    }
    if (course.noteCount > 0) {
        impacts.push(`${course.noteCount} note${course.noteCount > 1 ? 's' : ''} will be kept but unlinked from it`);
    }
    modal.querySelector('.modal-message').textContent =
        `Are you sure you want to delete "${course.name}"?` +
        (impacts.length ? ` ${impacts.join(', and ')}.` : ' No students or notes are linked to it.') +
        ' This action cannot be undone.';
    modal.classList.remove('hidden');
};

window.registerCourse = async (id) => {
    try {
        const res = await fetch(`/api/courses/${id}/register`, { method: 'POST' });
        const data = await res.json();
        showNotification(data.message || (data.success ? 'Registered' : 'Registration failed'), data.success ? 'success' : 'error');
        if (data.success) loadCourses();
    } catch (err) {
        console.error('registerCourse error:', err);
        showNotification('Error registering for course', 'error');
    }
};

window.unregisterCourse = async (id) => {
    try {
        const res = await fetch(`/api/courses/${id}/unregister`, { method: 'POST' });
        const data = await res.json();
        showNotification(data.message || (data.success ? 'Unregistered' : 'Unregister failed'), data.success ? 'success' : 'error');
        if (data.success) loadCourses();
    } catch (err) {
        console.error('unregisterCourse error:', err);
        showNotification('Error unregistering from course', 'error');
    }
};

// --- Admin: upload form course dropdown + add-course form ---
const fillAdminCourseSelect = () => {
    const select = document.getElementById('course-select');
    if (!select || myCourses.length === 0) return;

    const current = select.value;
    select.innerHTML = '<option value="">— Select course —</option>' +
        myCourses.map(c => `<option value="${c.id}">${c.code ? escapeHtml(c.code) + ' · ' : ''}${escapeHtml(c.name)}</option>`).join('');

    // Restore selection across reloads (e.g. after adding a course)
    if (current && myCourses.some(c => String(c.id) === current)) {
        select.value = current;
    }
};

const addCourseForm = document.getElementById('add-course-form');
if (addCourseForm) {
    addCourseForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const payload = Object.fromEntries(new FormData(addCourseForm).entries());
        const submitBtn = addCourseForm.querySelector('button[type="submit"]');
        submitBtn.disabled = true;

        try {
            const res = await fetch('/api/courses', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await res.json();
            if (data.success) {
                showNotification(`✅ Course "${payload.name}" added`, 'success');
                addCourseForm.reset();
                loadCourses();
            } else {
                showNotification(data.message || 'Failed to add course', 'error');
            }
        } catch (err) {
            console.error('addCourse error:', err);
            showNotification('Error adding course', 'error');
        } finally {
            submitBtn.disabled = false;
        }
    });
}

// --- Notifications (bell + panel) ---
const loadNotifications = async () => {
    const listEl = document.getElementById('notif-list');
    const badge = document.getElementById('notif-badge');
    if (!listEl || !badge) return; // Not on the student dashboard

    try {
        const res = await fetch('/api/notifications');
        if (res.status === 401 || res.status === 403) return;
        if (!res.ok) return;
        const data = await res.json();

        // Badge
        const unread = data.unread || 0;
        if (unread > 0) {
            badge.textContent = unread > 99 ? '99+' : String(unread);
            badge.classList.remove('hidden');
        } else {
            badge.classList.add('hidden');
        }

        // Panel list
        const items = data.notifications || [];
        if (items.length === 0) {
            listEl.innerHTML = '<p class="notif-empty">No notifications yet.<br>Register for courses to get notified about new notes.</p>';
            return;
        }

        listEl.innerHTML = items.map(n => `
            <div class="notif-item ${n.isRead ? 'read' : 'unread'}" onclick="markNotifRead(${n.id}, event)">
                <div class="notif-icon"><i class="fa-solid fa-file-circle-plus"></i></div>
                <div class="notif-body">
                    <div class="notif-title">${escapeHtml(n.title)}</div>
                    <div class="notif-message">${escapeHtml(n.message)}</div>
                    <div class="notif-time">${formatDate(n.createdAt)}</div>
                </div>
                ${n.isRead ? '' : '<span class="notif-dot"></span>'}
            </div>
        `).join('');
    } catch (err) {
        console.error('loadNotifications error:', err);
    }
};

window.toggleNotifPanel = (event) => {
    if (event) event.stopPropagation();
    const panel = document.getElementById('notif-panel');
    if (!panel) return;
    panel.classList.toggle('hidden');
    if (!panel.classList.contains('hidden')) loadNotifications();
};

window.markNotifRead = async (id, event) => {
    if (event) event.stopPropagation();
    try {
        await fetch(`/api/notifications/${id}/read`, { method: 'POST' });
        loadNotifications();
    } catch (err) {
        console.error('markNotifRead error:', err);
    }
};

window.markAllNotifsRead = async (event) => {
    if (event) event.stopPropagation();
    try {
        await fetch('/api/notifications/read-all', { method: 'POST' });
        loadNotifications();
    } catch (err) {
        console.error('markAllNotifsRead error:', err);
    }
};

// Close the notification panel when clicking anywhere else
document.addEventListener('click', (e) => {
    const panel = document.getElementById('notif-panel');
    const bell = document.getElementById('notif-bell');
    if (panel && bell && !panel.classList.contains('hidden') &&
        !panel.contains(e.target) && !bell.contains(e.target)) {
        panel.classList.add('hidden');
    }
});

