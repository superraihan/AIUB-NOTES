document.addEventListener('DOMContentLoaded', () => {
    // Forms
    const emailForm = document.getElementById('email-form');
    const resetForm = document.getElementById('reset-form');

    // UI Elements
    const dots = [document.getElementById('dot-1'), document.getElementById('dot-2')];
    const steps = [document.getElementById('step-1'), document.getElementById('step-2')];
    const errorMsg = document.getElementById('error-msg');
    const successMsg = document.getElementById('success-msg');
    const devCodeBox = document.getElementById('dev-code-box');
    const devCodeValue = document.getElementById('dev-code-value');

    let currentEmail = '';

    // Password Toggle Helper
    function setupPasswordToggle(toggleId, inputId) {
        const toggle = document.getElementById(toggleId);
        const input = document.getElementById(inputId);
        if (toggle && input) {
            toggle.addEventListener('click', () => {
                const type = input.getAttribute('type') === 'password' ? 'text' : 'password';
                input.setAttribute('type', type);
                toggle.classList.toggle('fa-eye-slash');
                toggle.classList.toggle('fa-eye');
            });
        }
    }

    setupPasswordToggle('toggleNewPassword', 'newPassword');
    setupPasswordToggle('toggleConfirmPassword', 'confirmPassword');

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

    // Helper: Show dev fallback code (when SMTP is not configured)
    function showDevCode(code) {
        if (devCodeBox && devCodeValue) {
            devCodeValue.textContent = code;
            devCodeBox.classList.remove('hidden');
        }
    }

    function hideDevCode() {
        if (devCodeBox) devCodeBox.classList.add('hidden');
    }

    // Step 1: Send Reset Code
    if (emailForm) {
        emailForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = emailForm.querySelector('button');
            const email = document.getElementById('email').value;

            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Sending...';
            hideMessages();

            try {
                const res = await fetch('/api/forgot-password', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email })
                });
                const result = await res.json();

                if (result.success) {
                    currentEmail = email;

                    // Dev fallback: code shown in UI when email could not be sent
                    if (result.devCode) {
                        showDevCode(result.devCode);
                    } else {
                        hideDevCode();
                    }

                    showStep(1); // Go to code verification

                    setTimeout(() => document.getElementById('code').focus(), 500);
                } else {
                    showError(result.message);
                }
            } catch (err) {
                showError('Connection error occurred');
            } finally {
                btn.disabled = false;
                btn.innerHTML = 'Send Reset Code <i class="fa-solid fa-paper-plane"></i>';
            }
        });
    }

    // Step 2: Reset Password
    if (resetForm) {
        resetForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = resetForm.querySelector('button');
            const code = document.getElementById('code').value;
            const newPassword = document.getElementById('newPassword').value;
            const confirmPassword = document.getElementById('confirmPassword').value;

            if (newPassword !== confirmPassword) {
                showError('Passwords do not match');
                return;
            }

            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Resetting...';
            hideMessages();

            try {
                const res = await fetch('/api/reset-password', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email: currentEmail, code, newPassword })
                });
                const result = await res.json();

                if (result.success) {
                    hideDevCode(); // code used successfully
                    successMsg.textContent = 'Password reset successfully! Redirecting to login...';
                    successMsg.classList.remove('hidden');
                    setTimeout(() => {
                        window.location.href = '/login.html';
                    }, 2000);
                } else {
                    showError(result.message);
                }
            } catch (err) {
                showError('Connection error occurred');
            } finally {
                btn.disabled = false;
                btn.innerHTML = 'Reset Password <i class="fa-solid fa-check"></i>';
            }
        });
    }
});
