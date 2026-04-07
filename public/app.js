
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
    socket.on('new-note', (data) => {
        // Only show notification for students or if on dashboard
        if (!window.location.pathname.includes('admin')) {
            showNotification(`🔔 New Note Uploaded: ${data.title} (${data.subject})`, 'success');

            // Refresh list if function exists
            if (typeof loadNotes === 'function') {
                loadNotes(false);
            }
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
                <a href="/uploads/${note.filename}" download="${note.original_name}" class="btn btn-sm btn-primary" style="text-decoration:none;">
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
                ${formatDate(note.uploaded_at)}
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
            <td class="note-title-cell" 
                style="font-weight:500; color:var(--text-main);">
                ${note.title}
            </td>
            <td><span class="badge">${note.subject}</span></td>
            <td><span class="badge">${note.semester}</span></td>
            <td><span class="badge">${note.topic}</span></td>
            <td style="color:var(--text-muted); font-size:0.9rem;">${formatDate(note.uploaded_at)}</td>
            <td>
                <div style="display:flex; gap:0.5rem;">
                    <button onclick="showPreview('${note.filename}', '${note.title}')" class="btn btn-sm btn-primary" title="Preview">
                        <i class="fa-solid fa-eye"></i> Preview
                    </button>
                    <a href="/uploads/${note.filename}" download="${note.original_name}" class="btn btn-sm btn-primary" title="Download">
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
        list.innerHTML = '<tr><td colspan="6" class="text-center">No notes found.</td></tr>';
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
                ${formatDate(note.uploaded_at)}
            </div>
             <div class="note-actions">
                <button onclick="showPreview('${note.filename}', '${note.title}')" class="btn btn-sm btn-primary">
                    <i class="fa-solid fa-eye"></i> Preview
                </button>
                <a href="/uploads/${note.filename}" download="${note.original_name}" class="btn btn-sm btn-primary" style="text-decoration: none;">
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

window.showPreview = async (filename, title) => {
    console.log('Show Preview:', filename, title);
    if (!previewOverlay) return;

    previewTitle.textContent = title;
    const ext = filename.split('.').pop().toLowerCase();
    const filePath = `/uploads/${filename}`;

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
    uploadForm.subject.value = note.subject;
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
                <td>
                    <div style="display:flex; align-items:center; gap:1rem;">
                        <div style="width:36px; height:36px; background:linear-gradient(135deg, var(--primary), #a855f7); border-radius:10px; display:flex; align-items:center; justify-content:center; color:white; font-weight:600;">
                            ${s.username.charAt(0).toUpperCase()}
                        </div>
                        <span style="font-weight:500; color:var(--text-main);">${s.username}</span>
                    </div>
                </td>
                <td>
                    <span class="badge ${s.role === 'admin' ? 'badge-primary' : 'badge-secondary'}">
                        ${(s.role || 'student').toUpperCase()}
                    </span>
                </td>
                <td>
                    <div class="status-indicator ${s.isBlocked ? 'offline' : 'online'}">
                        <div class="dot"></div>
                        <span>${s.isBlocked ? 'Blocked' : 'Active'}</span>
                    </div>
                </td>
                <td>
                    <button onclick="toggleBlock(${s.id})" class="btn btn-sm ${s.isBlocked ? 'btn-success' : 'btn-danger'}" title="${s.isBlocked ? 'Unblock User' : 'Block User'}" style="width:auto; padding: 0.4rem 0.8rem;">
                        ${s.isBlocked ? '<i class="fa-solid fa-unlock"></i> Unblock' : '<i class="fa-solid fa-ban"></i> Block'}
                    </button>
                    ${s.role !== 'admin' ? `
                    <button onclick="deleteUser(${s.id})" class="btn btn-sm btn-danger" title="Delete User" style="margin-left:0.5rem; width:auto; padding: 0.4rem 0.8rem;">
                        <i class="fa-solid fa-trash"></i>
                    </button>` : ''}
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
        e.preventDefault();
        const target = document.querySelector(this.getAttribute('href'));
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
        updateDashboardGreeting(); // Update greeting
    } else if (path.includes('/student') || path === '/student') {
        console.log('Student page detected, loading notes...');
        loadNotes(false); // Load as student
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
                <td>
                    <div style="display:flex; align-items:center; gap:0.8rem;">
                        <div style="width:32px; height:32px; background:linear-gradient(135deg, var(--primary), #818cf8); border-radius:50%; display:flex; align-items:center; justify-content:center; color:white; font-weight:600; font-size:0.9rem;">
                            ${admin.username.charAt(0).toUpperCase()}
                        </div>
                        <span style="font-weight:500; color:var(--text-main);">${admin.username}</span>
                    </div>
                </td>
                <td style="color:var(--text-muted);">${admin.email}</td>
                <td style="color:var(--text-muted); font-size:0.9rem;">${formatDate(admin.createdAt)}</td>
                <td>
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
        } else {
            url = `/api/notes/${itemToDelete}`;
            successMsg = '✅ Document deleted successfully!';
        }

        const res = await fetch(url, { method: 'DELETE' });
        const data = await res.json();

        if (data.success) {
            showNotification(successMsg, 'success');
            if (deleteType === 'admin') {
                loadAdmins();
                loadStats();
            } else if (deleteType === 'student') {
                loadStudents();
                loadStats();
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
    }
};

