// Dedicated login page script - ensures login works independently
console.log('Login script loaded');

document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('login-form');

    // Password Toggle
    const togglePassword = document.querySelector('#togglePassword');
    const password = document.querySelector('#password');

    if (togglePassword && password) {
        togglePassword.addEventListener('click', function (e) {
            // toggle the type attribute
            const type = password.getAttribute('type') === 'password' ? 'text' : 'password';
            password.setAttribute('type', type);
            // toggle the eye slash icon
            this.classList.toggle('fa-eye-slash');
            this.classList.toggle('fa-eye');
        });
    }

    if (!loginForm) {
        console.error('Login form not found!');
        return;
    }

    console.log('Login form found, attaching handler');

    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        console.log('Form submitted, prevented default');

        const usernameInput = document.getElementById('username');
        const passwordInput = document.getElementById('password');
        const errorMsg = document.getElementById('error-msg');
        const submitButton = loginForm.querySelector('button[type="submit"]');

        if (!usernameInput || !passwordInput) {
            console.error('Input fields not found!');
            if (errorMsg) {
                errorMsg.textContent = 'Form error: Input fields missing';
                errorMsg.classList.remove('hidden');
            }
            return;
        }

        const username = usernameInput.value.trim();
        const password = passwordInput.value;

        console.log('Username:', username);

        // Disable button
        if (submitButton) {
            submitButton.disabled = true;
            submitButton.textContent = 'Logging in...';
        }

        // Hide previous errors
        if (errorMsg) {
            errorMsg.classList.add('hidden');
        }

        try {
            console.log('Sending POST request to /api/login');
            const response = await fetch('/api/login', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ username, password })
            });

            console.log('Response status:', response.status);
            const data = await response.json();
            console.log('Response data:', data);

            if (data.success) {
                console.log('Login successful! Role:', data.role);
                // Store username for dashboard greeting
                if (data.username) {
                    sessionStorage.setItem('username', data.username);
                }

                // Redirect based on role
                if (data.role === 'admin') {
                    window.location.href = '/admin';
                } else {
                    window.location.href = '/student';
                }
            } else {
                console.log('Login failed:', data.message);
                if (errorMsg) {
                    errorMsg.textContent = data.message || 'Login failed';
                    errorMsg.classList.remove('hidden');
                }

                // Re-enable button
                if (submitButton) {
                    submitButton.disabled = false;
                    submitButton.textContent = 'Login';
                }
            }
        } catch (error) {
            console.error('Login error:', error);
            if (errorMsg) {
                errorMsg.textContent = 'Connection error. Please try again.';
                errorMsg.classList.remove('hidden');
            }

            // Re-enable button
            if (submitButton) {
                submitButton.disabled = false;
                submitButton.textContent = 'Login';
            }
        }
    });
});
