document.addEventListener('DOMContentLoaded', () => {
    // Forms
    const initForm = document.getElementById('init-form');
    const verifyForm = document.getElementById('verify-form');
    const completeForm = document.getElementById('complete-form');

    // UI Elements
    const dots = [document.getElementById('dot-1'), document.getElementById('dot-2'), document.getElementById('dot-3')];
    const steps = [document.getElementById('step-1'), document.getElementById('step-2'), document.getElementById('step-3')];
    const errorMsg = document.getElementById('error-msg');
    const successMsg = document.getElementById('success-msg');

    let currentEmail = '';
    let currentUsername = '';

    // Helper: Show Step
    function showStep(index) {
        steps.forEach((step, i) => {
            if (i === index) step.classList.add('active');
            else step.classList.remove('active');
        });
        dots.forEach((dot, i) => {
            if (i === index) dot.classList.add('active');
            else dot.classList.remove('active');
        });
        hideMessages();
    }

    // Helper: Hide Messages
    function hideMessages() {
        if (errorMsg) errorMsg.classList.add('hidden');
        if (successMsg) successMsg.classList.add('hidden');
    }

    // Helper: Show Error
    function showError(msg) {
        if (errorMsg) {
            errorMsg.textContent = msg;
            errorMsg.classList.remove('hidden');
        }
    }

    // Step 1: Initiate
    if (initForm) {
        initForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = initForm.querySelector('button');
            const studentId = document.getElementById('studentId').value;
            const data = {
                username: document.getElementById('username').value,
                email: `${studentId}@student.aiub.edu`
            };

            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Sending...';
            hideMessages();

            try {
                const res = await fetch('/api/register/init', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(data)
                });
                const result = await res.json();

                if (result.success) {
                    currentEmail = data.email;
                    showStep(1); // Go to verification

                    // DEV HELP: Auto-fill for convenience, but remove alert
                    if (result.debugCode) {
                        console.log('DEV MODE: Verification code is:', result.debugCode);
                        document.getElementById('code').value = result.debugCode;
                    }

                    // Auto focus code input
                    setTimeout(() => document.getElementById('code').focus(), 500);
                } else {
                    console.error('Registration Error:', result);
                    showError(result.message);
                    alert('Registration Failed: ' + result.message);
                }
            } catch (err) {
                showError('Connection error occurred');
            } finally {
                btn.disabled = false;
                btn.innerHTML = 'Send Verification Code <i class="fa-solid fa-arrow-right"></i>';
            }
        });
    }

    // Step 2: Verify
    if (verifyForm) {
        verifyForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = verifyForm.querySelector('button');
            const code = document.getElementById('code').value;

            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Verifying...';
            hideMessages();

            try {
                const res = await fetch('/api/register/verify', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email: currentEmail, code })
                });
                const result = await res.json();

                if (result.success) {
                    currentUsername = result.username;
                    showStep(2); // Go to password setup
                } else {
                    showError(result.message);
                }
            } catch (err) {
                showError('Connection error occurred');
            } finally {
                btn.disabled = false;
                btn.innerHTML = 'Verify Email <i class="fa-solid fa-check"></i>';
            }
        });
    }

    // Step 3: Complete
    if (completeForm) {
        completeForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = completeForm.querySelector('button');
            const password = document.getElementById('password').value;
            const confirm = document.getElementById('confirmPassword').value;

            if (password !== confirm) {
                showError('Passwords do not match');
                return;
            }

            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Creating Account...';
            hideMessages();

            try {
                const res = await fetch('/api/register/complete', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username: currentUsername, password })
                });
                const result = await res.json();

                if (result.success) {
                    successMsg.textContent = 'Account created successfully! Redirecting...';
                    successMsg.classList.remove('hidden');
                    setTimeout(() => {
                        window.location.href = '/student'; // Redirect to dashboard
                    }, 1500);
                } else {
                    showError(result.message);
                }
            } catch (err) {
                showError('Connection error occurred');
            } finally {
                btn.disabled = false;
                btn.innerHTML = 'Complete Registration <i class="fa-solid fa-rocket"></i>';
            }
        });
    }
});
