/**
 * RoadRelief - Women Road Assistance Frontend
 * User Portal Interactivity & Validation (Pure Vanilla JS)
 */

document.addEventListener('DOMContentLoaded', () => {
    try {
        initLogin();
    } catch (err) {
        console.error('Error in initLogin:', err);
    }
    try {
        initOtp();
    } catch (err) {
        console.error('Error in initOtp:', err);
    }
    try {
        initDashboard();
    } catch (err) {
        console.error('Error in initDashboard:', err);
    }
    try {
        initProblemSelection();
    } catch (err) {
        console.error('Error in initProblemSelection:', err);
    }
    try {
        initRecordingControl();
    } catch (err) {
        console.error('Error in initRecordingControl:', err);
    }
    try {
        initWorkshopSelection();
    } catch (err) {
        console.error('Error in initWorkshopSelection:', err);
    }
    try {
        initLiveTracking();
    } catch (err) {
        console.error('Error in initLiveTracking:', err);
    }
    try {
        initReview();
    } catch (err) {
        console.error('Error in initReview:', err);
    }
});

/* ==========================================================================
   Shared Review & Escaping Helpers
   ========================================================================== */

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function isRequestAwaitingReview(r) {
    if (!r) return false;
    const status = String(r.status || '').trim().toLowerCase();
    if (status === 'cancelled') return false;
    const hasReview = typeof r.rating === 'number' && r.rating >= 1 && r.rating <= 5 && Boolean(r.reviewedAt);
    if (r.reviewPending === true || status === 'pending review' || status === 'awaiting review') {
        return !hasReview;
    }
    if ((status === 'completed' || status === 'done') && !(typeof r.rating === 'number' && r.rating >= 1) && !r.reviewedAt) {
        return true;
    }
    return false;
}

function findPendingReviewRequest(requests) {
    if (!Array.isArray(requests)) return null;
    let preferredId = '';
    try {
        preferredId = sessionStorage.getItem('roadRelief_reviewRequestId') || '';
    } catch (e) {}
    if (preferredId) {
        const matched = requests.find(r => r && r.id === preferredId && isRequestAwaitingReview(r));
        if (matched) return matched;
    }
    return requests.find(isRequestAwaitingReview) || null;
}

/* ==========================================================================
   Screen USR-01: Login Form Logic
   ========================================================================== */

function initLogin() {
    const loginForm = document.getElementById('loginForm');
    if (!loginForm) return;

    const fullNameInput = document.getElementById('nameInput') || document.getElementById('fullNameInput') || loginForm.querySelector('input[type="text"]');
    const nameError = document.getElementById('nameError') || document.getElementById('fullNameError');
    const mobileInput = document.getElementById('phoneInput') || document.getElementById('mobileInput') || loginForm.querySelector('input[type="tel"]');
    const phoneError = document.getElementById('phoneError') || document.getElementById('mobileError');
    const getOtpBtn = document.getElementById('getOtpBtn') || loginForm.querySelector('button[type="submit"]');

    try {
        const savedName = sessionStorage.getItem('roadRelief_userName') || localStorage.getItem('roadRelief_userName');
        const savedPhone = sessionStorage.getItem('roadRelief_userPhone') || localStorage.getItem('roadRelief_userPhone');
        if (savedName && fullNameInput && !fullNameInput.value) fullNameInput.value = savedName;
        if (savedPhone && mobileInput && !mobileInput.value) mobileInput.value = savedPhone;
    } catch (e) {
        console.warn('Storage unavailable:', e);
    }

    if (fullNameInput) {
        fullNameInput.addEventListener('input', () => {
            if (nameError && !nameError.classList.contains('hidden')) nameError.classList.add('hidden');
            fullNameInput.classList.remove('input-error');
        });
    }

    if (mobileInput) {
        mobileInput.addEventListener('input', () => {
            if (phoneError && !phoneError.classList.contains('hidden')) phoneError.classList.add('hidden');
            mobileInput.classList.remove('input-error');
        });
    }

    loginForm.addEventListener('submit', async (event) => {
        event.preventDefault();

        let hasError = false;

        const nameVal = fullNameInput ? fullNameInput.value.trim() : '';
        if (!nameVal) {
            if (nameError) nameError.classList.remove('hidden');
            if (fullNameInput) {
                fullNameInput.classList.add('input-error');
                fullNameInput.focus();
            }
            hasError = true;
        }

        const rawPhone = mobileInput ? mobileInput.value.replace(/[\s-]/g, '') : '';
        const pkMobileRegex = /^((\+92)|(0092)|(0))?3[0-9]{9}$/;
        const isValidPhone = pkMobileRegex.test(rawPhone);

        if (!isValidPhone) {
            if (phoneError) phoneError.classList.remove('hidden');
            if (mobileInput) {
                mobileInput.classList.add('input-error');
                if (!hasError) mobileInput.focus();
            }
            hasError = true;
        }

        if (hasError) return;

        let cleanDigits = rawPhone;
        if (cleanDigits.startsWith('+92')) {
            cleanDigits = '0' + cleanDigits.slice(3);
        } else if (cleanDigits.startsWith('0092')) {
            cleanDigits = '0' + cleanDigits.slice(4);
        } else if (cleanDigits.length === 10 && cleanDigits.startsWith('3')) {
            cleanDigits = '0' + cleanDigits;
        }

        try {
            sessionStorage.setItem('roadRelief_userName', nameVal);
            sessionStorage.setItem('roadRelief_userPhone', cleanDigits);
            localStorage.setItem('roadRelief_userName', nameVal);
            localStorage.setItem('roadRelief_userPhone', cleanDigits);
        } catch (e) {
            console.warn('Storage unavailable:', e);
        }

        if (getOtpBtn) {
            getOtpBtn.disabled = true;
            getOtpBtn.innerHTML = `
                <span>GETTING OTP...</span>
                <span class="btn-icon">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <circle cx="12" cy="12" r="10"></circle>
                        <polyline points="12 6 12 12 14 14"></polyline>
                    </svg>
                </span>
            `;
        }

        if (window.RoadReliefAPI && typeof window.RoadReliefAPI.requestOtp === 'function') {
            try {
                const apiRes = await window.RoadReliefAPI.requestOtp(nameVal, cleanDigits);
                if (apiRes && apiRes.dev_otp) {
                    sessionStorage.setItem('roadRelief_devOtp', String(apiRes.dev_otp));
                }
            } catch (err) {
                console.warn('request-otp API fallback:', err);
            }
        }

        window.location.href = 'verify-otp.html';
    });
}

/* ==========================================================================
   Screen USR-02: OTP Verification Logic
   ========================================================================== */

function initOtp() {
    const otpForm = document.getElementById('otpForm');
    const otpInputs = Array.from(document.querySelectorAll('.otp-digit'));
    const otpError = document.getElementById('otpError');
    const verifyBtn = document.getElementById('verifyBtn');
    const resendBtn = document.getElementById('resendOtpBtn') || document.getElementById('resendBtn');
    const resendTimer = document.getElementById('resendTimer');
    const resendToast = document.getElementById('resendToast');
    const targetPhoneDisplay = document.getElementById('userPhoneDisplay') || document.getElementById('targetPhoneDisplay');

    if (!otpForm || otpInputs.length === 0) return;

    let storedPhone = '';
    try {
        storedPhone = sessionStorage.getItem('roadRelief_userPhone') || localStorage.getItem('roadRelief_userPhone') || '';
    } catch (e) {
        console.warn('Storage unavailable:', e);
    }

    if (targetPhoneDisplay) {
        if (storedPhone && storedPhone.length === 11) {
            targetPhoneDisplay.textContent = `+92 ${storedPhone.slice(1, 4)} ${storedPhone.slice(4, 7)} ${storedPhone.slice(7)}`;
        } else if (storedPhone) {
            targetPhoneDisplay.textContent = storedPhone;
        } else {
            targetPhoneDisplay.textContent = 'your registered number';
        }
    }

    if (otpInputs[0]) otpInputs[0].focus();

    otpInputs.forEach((input, index) => {
        input.addEventListener('input', (event) => {
            const val = event.target.value.replace(/\D/g, '');
            input.value = val ? val[0] : '';

            if (input.value) {
                input.classList.add('filled');
                input.classList.remove('input-error');
                hideOtpError();

                if (index < otpInputs.length - 1) {
                    otpInputs[index + 1].focus();
                } else {
                    checkAndAutoVerify();
                }
            } else {
                input.classList.remove('filled');
            }
        });

        input.addEventListener('keydown', (event) => {
            if (event.key === 'Backspace') {
                if (input.value === '' && index > 0) {
                    otpInputs[index - 1].focus();
                    otpInputs[index - 1].value = '';
                    otpInputs[index - 1].classList.remove('filled');
                    event.preventDefault();
                } else {
                    input.classList.remove('filled');
                }
            } else if (event.key === 'ArrowLeft' && index > 0) {
                otpInputs[index - 1].focus();
            } else if (event.key === 'ArrowRight' && index < otpInputs.length - 1) {
                otpInputs[index + 1].focus();
            }
        });

        input.addEventListener('paste', (event) => {
            event.preventDefault();
            const clipboardData = event.clipboardData || window.clipboardData;
            const pastedText = clipboardData.getData('text') || '';
            const digits = pastedText.replace(/\D/g, '').slice(0, 4);

            if (digits.length > 0) {
                digits.split('').forEach((char, i) => {
                    if (otpInputs[i]) {
                        otpInputs[i].value = char;
                        otpInputs[i].classList.add('filled');
                        otpInputs[i].classList.remove('input-error');
                    }
                });

                hideOtpError();

                if (digits.length === 4) {
                    otpInputs[3].focus();
                    checkAndAutoVerify();
                } else {
                    const nextIndex = Math.min(digits.length, otpInputs.length - 1);
                    otpInputs[nextIndex].focus();
                }
            }
        });
    });

    otpForm.addEventListener('submit', (event) => {
        event.preventDefault();
        submitOtpVerification();
    });

    function checkAndAutoVerify() {
        const code = otpInputs.map(i => i.value.trim()).join('');
        if (code.length === 4) {
            submitOtpVerification();
        }
    }

    async function submitOtpVerification() {
        const code = otpInputs.map(i => i.value.trim()).join('');

        if (code.length !== 4) {
            showOtpError();
            return;
        }

        hideOtpError();

        if (verifyBtn) {
            verifyBtn.innerHTML = `
                <span>VERIFYING...</span>
                <span class="btn-icon">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <circle cx="12" cy="12" r="10"></circle>
                        <polyline points="12 6 12 12 14 14"></polyline>
                    </svg>
                </span>
            `;
            verifyBtn.disabled = true;
        }

        const phoneForApi = storedPhone ||
            sessionStorage.getItem('roadRelief_userPhone') ||
            localStorage.getItem('roadRelief_userPhone') || '';

        if (window.RoadReliefAPI && typeof window.RoadReliefAPI.verifyOtp === 'function' && phoneForApi) {
            try {
                const res = await window.RoadReliefAPI.verifyOtp(phoneForApi, code);
                console.log('verifyOtp response:', res);

                if (!res || !res.ok) {
                    if (verifyBtn) {
                        verifyBtn.disabled = false;
                        verifyBtn.textContent = 'VERIFY AND CONTINUE';
                    }
                    showOtpError();
                    return;
                }

                const resolvedUserId =
                    res.user?.id ??
                    res.user?.user_id ??
                    res.user_id ??
                    res.userId ??
                    res.id ??
                    res.data?.user_id ??
                    res.data?.id ??
                    null;

                if (!resolvedUserId) {
                    console.warn('OTP verified, but userId missing in response:', res);
                    if (verifyBtn) {
                        verifyBtn.disabled = false;
                        verifyBtn.textContent = 'VERIFY AND CONTINUE';
                    }
                    showOtpError();
                    return;
                }

                try {
                    localStorage.setItem('roadrelief_user_id', String(resolvedUserId));
                    sessionStorage.setItem('roadrelief_user_id', String(resolvedUserId));

                    if (res.user) {
                        localStorage.setItem('roadrelief_user', JSON.stringify(res.user));
                        if (res.user.full_name) {
                            localStorage.setItem('roadRelief_userName', res.user.full_name);
                            sessionStorage.setItem('roadRelief_userName', res.user.full_name);
                        }
                        if (res.user.phone) {
                            localStorage.setItem('roadRelief_userPhone', res.user.phone);
                            sessionStorage.setItem('roadRelief_userPhone', res.user.phone);
                        }
                    }

                    sessionStorage.setItem('roadRelief_verified', 'true');
                    sessionStorage.setItem('roadRelief_auth_token', 'verified_' + Date.now());
                } catch (e) {
                    console.warn('Storage unavailable:', e);
                }

                window.location.href = 'dashboard.html';
                return;
            } catch (err) {
                console.error('verify-otp failed:', err);
                if (verifyBtn) {
                    verifyBtn.disabled = false;
                    verifyBtn.textContent = 'VERIFY AND CONTINUE';
                }
                showOtpError();
                return;
            }
        }

        try {
            sessionStorage.setItem('roadRelief_verified', 'true');
            sessionStorage.setItem('roadRelief_auth_token', 'verified_' + Date.now());
        } catch (e) {
            console.warn('Storage unavailable:', e);
        }

        setTimeout(() => {
            window.location.href = 'dashboard.html';
        }, 350);
    }

    function showOtpError() {
        if (otpError) otpError.classList.remove('hidden');
        otpInputs.forEach(input => {
            if (!input.value.trim()) input.classList.add('input-error');
        });
        const firstEmpty = otpInputs.find(input => !input.value.trim());
        if (firstEmpty) firstEmpty.focus();
    }

    function hideOtpError() {
        if (otpError) otpError.classList.add('hidden');
        otpInputs.forEach(input => input.classList.remove('input-error'));
    }

    let countdownSeconds = 45;
    let countdownTimerId = null;

    function startTimer(duration) {
        countdownSeconds = duration;
        clearInterval(countdownTimerId);

        if (resendBtn && resendTimer) {
            resendBtn.classList.add('disabled');
            resendBtn.setAttribute('disabled', 'true');
            updateTimerDisplay();

            countdownTimerId = setInterval(() => {
                countdownSeconds--;
                if (countdownSeconds <= 0) {
                    clearInterval(countdownTimerId);
                    resendBtn.classList.remove('disabled');
                    resendBtn.removeAttribute('disabled');
                    resendTimer.textContent = '';
                } else {
                    updateTimerDisplay();
                }
            }, 1000);
        }
    }

    function updateTimerDisplay() {
        const mins = String(Math.floor(countdownSeconds / 60)).padStart(2, '0');
        const secs = String(countdownSeconds % 60).padStart(2, '0');
        if (resendTimer) resendTimer.textContent = `(${mins}:${secs})`;
    }

    startTimer(45);

    if (resendBtn) {
        resendBtn.addEventListener('click', () => {
            if (countdownSeconds > 0) return;

            otpInputs.forEach(input => {
                input.value = '';
                input.classList.remove('filled', 'input-error');
            });
            hideOtpError();
            if (otpInputs[0]) otpInputs[0].focus();

            if (resendToast) {
                resendToast.classList.add('show');
                setTimeout(() => resendToast.classList.remove('show'), 3500);
            }

            startTimer(45);
        });
    }
}

/* ==========================================================================
   Screen USR-03: Dashboard & Multi-View Hub Logic
   ========================================================================== */

function initDashboard() {
    const emergencySmsToggle = document.getElementById('emergencySmsToggle');
    const userNameGreeting = document.getElementById('userNameGreeting');
    const dropdownUserName = document.getElementById('dropdownUserName');
    const dropdownUserPhone = document.getElementById('dropdownUserPhone');
    const avatarInitial = document.getElementById('avatarInitial');
    const userLocationDisplay = document.getElementById('userLocationDisplay');
    const manualLocationInput =
        document.getElementById('manualLocationInput') ||
        document.querySelector('input[placeholder*="street"], input[placeholder*="landmark"], input[placeholder*="city"]');
    const locationStatusBadge = document.getElementById('locationStatusBadge');

    const isDashboardPage = document.getElementById('viewDashboard') ||
                            document.getElementById('userNameGreeting') ||
                            document.getElementById('sendHelpNowBtn') ||
                            document.getElementById('activeRequestBanner');
    if (!isDashboardPage) return;

    function showDashboardView(viewId) {
        const viewIds = ['viewDashboard', 'viewHistory', 'viewProfile'];
        viewIds.forEach(id => {
            const el = document.getElementById(id);
            if (!el) return;
            const isMatch = id === viewId;
            el.classList.toggle('hidden', !isMatch);
            el.style.display = isMatch ? '' : 'none';
        });
    }

    document.querySelectorAll('[data-view], [data-target-view]').forEach(el => {
        el.addEventListener('click', (e) => {
            const target = el.getAttribute('data-view') || el.getAttribute('data-target-view');
            if (target && document.getElementById(target)) {
                e.preventDefault();
                showDashboardView(target);
            }
        });
    });

    function renderUserData() {
        let storedName = '';
        let storedPhone = '';
        try {
            storedName = sessionStorage.getItem('roadRelief_userName') || localStorage.getItem('roadRelief_userName') || '';
            storedPhone = sessionStorage.getItem('roadRelief_userPhone') || localStorage.getItem('roadRelief_userPhone') || '';
        } catch (e) {}

        if (storedName && storedName.trim()) {
            const cleanName = storedName.trim();
            const upper = cleanName.toUpperCase();
            if (userNameGreeting) userNameGreeting.textContent = upper;
            if (dropdownUserName) dropdownUserName.textContent = cleanName;
            if (avatarInitial) avatarInitial.textContent = upper.charAt(0);
        } else {
            if (userNameGreeting) userNameGreeting.textContent = 'USER';
            if (dropdownUserName) dropdownUserName.textContent = 'Guest User';
            if (avatarInitial) avatarInitial.textContent = 'U';
        }

        if (dropdownUserPhone) {
            dropdownUserPhone.textContent = (storedPhone && storedPhone.trim()) ? storedPhone.trim() : 'Not registered';
        }
    }

    function loadLocationData() {
        let savedLoc = '';
        try {
            savedLoc = localStorage.getItem('roadRelief_userLocation') || sessionStorage.getItem('roadRelief_userLocation') || '';
        } catch (e) {}
        savedLoc = savedLoc.trim();

        if (savedLoc) {
            if (userLocationDisplay) userLocationDisplay.textContent = `Location: ${savedLoc}`;
            if (manualLocationInput && !manualLocationInput.value) manualLocationInput.value = savedLoc;
            if (locationStatusBadge) {
                locationStatusBadge.textContent = 'Location Set';
                locationStatusBadge.classList.add('is-set');
            }
        } else {
            if (userLocationDisplay) userLocationDisplay.textContent = 'Location not set';
            if (locationStatusBadge) {
                locationStatusBadge.textContent = 'Location Not Set';
                locationStatusBadge.classList.remove('is-set');
            }
        }
    }

    function loadEmergencyContactData() {
        const filledState = document.getElementById('filledContactState');
        const emptyState = document.getElementById('emptyContactState');
        const contactNameEl = document.getElementById('emergencyContactName');
        const contactPhoneEl = document.getElementById('emergencyContactPhone');
        const emergencyAvatar = document.getElementById('emergencyAvatar');
        const profileNameInput = document.getElementById('profileEmergencyNameInput');
        const profilePhoneInput = document.getElementById('profileEmergencyPhoneInput');

        let contactName = '';
        let contactPhone = '';
        try {
            contactName = (localStorage.getItem('roadRelief_emergencyContactName') || '').trim();
            contactPhone = (localStorage.getItem('roadRelief_emergencyContactPhone') || '').trim();
        } catch (e) {}

        if (profileNameInput && !profileNameInput.value) profileNameInput.value = contactName;
        if (profilePhoneInput && !profilePhoneInput.value) profilePhoneInput.value = contactPhone;

        if (contactName || contactPhone) {
            if (filledState) filledState.classList.remove('hidden');
            if (emptyState) emptyState.classList.add('hidden');
            if (contactNameEl) contactNameEl.textContent = contactName || 'Primary Contact';
            if (contactPhoneEl) contactPhoneEl.textContent = contactPhone || 'No phone recorded';
            if (emergencyAvatar) {
                const words = contactName.split(/\s+/).filter(Boolean);
                emergencyAvatar.textContent = words.length >= 2
                    ? (words[0][0] + words[1][0]).toUpperCase()
                    : (contactName.slice(0, 2) || 'EC').toUpperCase();
            }
        } else {
            if (filledState) filledState.classList.add('hidden');
            if (emptyState) emptyState.classList.remove('hidden');
        }
    }

    function getStoredRequests() {
        try {
            const raw = localStorage.getItem('roadrelief_requests') || localStorage.getItem('roadRelief_requests');
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) return parsed;
            }
        } catch (e) {}
        return [];
    }

    function loadRequestsData() {
        const requests = getStoredRequests();
        const recentList = document.getElementById('recentRequestsList');
        const emptyRecent = document.getElementById('emptyRecentRequests');
        const recentCount = document.getElementById('recentRequestsCount');

        if (recentCount) {
            const completed = requests.filter(r => r && ['done', 'completed'].includes(String(r.status || '').toLowerCase())).length;
            recentCount.textContent = `${completed} Completed`;
        }

        if (recentList && emptyRecent) {
            if (requests.length === 0) {
                recentList.innerHTML = '';
                emptyRecent.classList.remove('hidden');
            } else {
                emptyRecent.classList.add('hidden');
                recentList.innerHTML = requests.slice(0, 5).map(r => `
                    <div class="request-item">
                        <div class="request-info">
                            <div class="request-date-service">${escapeHtml(r.date || 'Recent')} · ${escapeHtml((r.service || 'Assistance').toUpperCase())}</div>
                            <span class="request-sub">${escapeHtml(r.location || 'Not set')}</span>
                        </div>
                        <span class="badge-status-progress">${escapeHtml((r.status || 'Requested').toUpperCase())}</span>
                    </div>
                `).join('');
            }
        }
    }

    async function syncDashboardFromBackend() {
        const apiUserId = (window.RoadReliefAPI && typeof window.RoadReliefAPI.getUserId === 'function')
            ? window.RoadReliefAPI.getUserId()
            : '';
        const storageUserId = (() => {
            try {
                return localStorage.getItem('roadrelief_user_id') || sessionStorage.getItem('roadrelief_user_id') || '';
            } catch (e) {
                return '';
            }
        })();
        const userId = apiUserId || storageUserId;
        if (!userId || !window.RoadReliefAPI || typeof window.RoadReliefAPI.getDashboard !== 'function') return;

        try {
            const data = await window.RoadReliefAPI.getDashboard();
            if (!data || !data.ok) return;

            if (data.user) {
                if (data.user.full_name) {
                    localStorage.setItem('roadRelief_userName', data.user.full_name);
                    sessionStorage.setItem('roadRelief_userName', data.user.full_name);
                }
                if (data.user.phone) {
                    localStorage.setItem('roadRelief_userPhone', data.user.phone);
                    sessionStorage.setItem('roadRelief_userPhone', data.user.phone);
                }
                if (data.user.last_address) {
                    localStorage.setItem('roadRelief_userLocation', data.user.last_address);
                    sessionStorage.setItem('roadRelief_userLocation', data.user.last_address);
                }
                renderUserData();
                loadLocationData();
            }

            if (data.emergencyContact) {
                localStorage.setItem('roadRelief_emergencyContactName', data.emergencyContact.contact_name || '');
                localStorage.setItem('roadRelief_emergencyContactPhone', data.emergencyContact.contact_phone || '');
                if (emergencySmsToggle) {
                    emergencySmsToggle.checked = Boolean(Number(data.emergencyContact.sms_enabled));
                }
                loadEmergencyContactData();
            }

            if (Array.isArray(data.requests)) {
                const mapped = data.requests.map(r => ({
                    id: String(r.id),
                    service: r.issue || 'Assistance',
                    vehicleType: r.vehicle_type || '',
                    location: r.location_text || 'Not set',
                    status: r.status || 'Requested',
                    date: r.created_at || 'Recent',
                    recordingEnabled: Boolean(Number(r.recording_enabled))
                }));
                localStorage.setItem('roadrelief_requests', JSON.stringify(mapped));
                loadRequestsData();
            }
        } catch (err) {
            console.warn('Dashboard backend sync failed:', err);
        }
    }

    async function setLocationValue(addr, lat = null, lng = null) {
        const cleanAddr = String(addr || '').trim();
        if (!cleanAddr) return;
        if (manualLocationInput) manualLocationInput.value = cleanAddr;
        try {
            localStorage.setItem('roadRelief_userLocation', cleanAddr);
            sessionStorage.setItem('roadRelief_userLocation', cleanAddr);
        } catch (e) {}
        loadLocationData();

        if (window.RoadReliefAPI && typeof window.RoadReliefAPI.saveLocation === 'function') {
            try {
                await window.RoadReliefAPI.saveLocation(cleanAddr, lat, lng);
            } catch (err) {
                console.warn('saveLocation API failed:', err);
            }
        }
    }

    // USE GPS button
    const useGpsBtn = document.getElementById('useGpsBtn');
    if (useGpsBtn) {
        useGpsBtn.addEventListener('click', () => {
            if (!navigator.geolocation) {
                alert('Geolocation is not supported by this browser.');
                return;
            }
            const oldText = useGpsBtn.textContent;
            useGpsBtn.disabled = true;
            useGpsBtn.textContent = 'LOCATING...';

            navigator.geolocation.getCurrentPosition(
                async (pos) => {
                    const { latitude, longitude } = pos.coords;
                    let label = `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;
                    try {
                        const resp = await fetch(
                            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}`
                        );
                        if (resp.ok) {
                            const json = await resp.json();
                            if (json && json.display_name) label = json.display_name;
                        }
                    } catch (e) {}
                    await setLocationValue(label, latitude, longitude);
                    useGpsBtn.disabled = false;
                    useGpsBtn.textContent = oldText;
                },
                (err) => {
                    alert('GPS error: ' + err.message);
                    useGpsBtn.disabled = false;
                    useGpsBtn.textContent = oldText;
                },
                { enableHighAccuracy: true, timeout: 10000 }
            );
        });
    }

    // SAVE LOCATION button
    const saveLocationBtn = document.getElementById('saveLocationBtn');
    if (saveLocationBtn) {
        saveLocationBtn.addEventListener('click', async () => {
            const val = manualLocationInput ? manualLocationInput.value.trim() : '';
            if (!val) {
                alert('Please enter an address or use GPS.');
                return;
            }
            await setLocationValue(val);
        });
    }

    // PICK ON MAP + Modal controls (#mapPickerModal with Leaflet fallback)
    const mapModal = document.getElementById('mapPickerModal') || document.getElementById('mapModal');
    const openMapModalBtn = document.getElementById('openMapModalBtn');
    const closeMapModalBtn = document.getElementById('closeMapModalBtn');
    const cancelMapModalBtn = document.getElementById('cancelMapModalBtn');
    const confirmMapLocationBtn = document.getElementById('confirmMapLocationBtn');
    const mapSearchBtn = document.getElementById('mapSearchBtn');
    const mapSearchInput = document.getElementById('mapSearchInput');
    const mapCanvas = document.getElementById('mapCanvas');
    const mapPinMarker = document.getElementById('mapPinMarker');
    const mapSelectedAddress = document.getElementById('mapSelectedAddress');
    const mapSelectedCoords = document.getElementById('mapSelectedCoords');
    const googleMapsExternalLink = document.getElementById('googleMapsExternalLink');

    let leafletMap = null;
    let leafletMarker = null;
    let pickedCoords = { lat: 31.5204, lng: 74.3587 }; // Default Lahore
    let pickedAddress = manualLocationInput?.value?.trim() || 'Lahore, Pakistan';

    function syncMapModalUi() {
        const coordText = `${pickedCoords.lat.toFixed(5)}, ${pickedCoords.lng.toFixed(5)}`;
        if (mapSelectedCoords) mapSelectedCoords.textContent = coordText;
        if (mapSelectedAddress) mapSelectedAddress.textContent = pickedAddress;
        if (googleMapsExternalLink) {
            googleMapsExternalLink.href = `https://www.google.com/maps?q=${pickedCoords.lat},${pickedCoords.lng}`;
        }
    }

    function ensureLeafletMap() {
        if (!window.L || !mapCanvas || leafletMap) return;

        leafletMap = window.L.map(mapCanvas).setView([pickedCoords.lat, pickedCoords.lng], 13);
        window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap'
        }).addTo(leafletMap);
        leafletMarker = window.L.marker([pickedCoords.lat, pickedCoords.lng], { draggable: true }).addTo(leafletMap);

        leafletMap.on('click', async (e) => {
            pickedCoords = { lat: e.latlng.lat, lng: e.latlng.lng };
            leafletMarker.setLatLng([pickedCoords.lat, pickedCoords.lng]);
            pickedAddress = `${pickedCoords.lat.toFixed(5)}, ${pickedCoords.lng.toFixed(5)}`;
            syncMapModalUi();
            try {
                const resp = await fetch(
                    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(pickedCoords.lat)}&lon=${encodeURIComponent(pickedCoords.lng)}`
                );
                if (resp.ok) {
                    const json = await resp.json();
                    if (json && json.display_name) {
                        pickedAddress = json.display_name;
                        syncMapModalUi();
                    }
                }
            } catch (err) {}
        });

        leafletMarker.on('dragend', () => {
            const ll = leafletMarker.getLatLng();
            pickedCoords = { lat: ll.lat, lng: ll.lng };
            syncMapModalUi();
        });
    }

    function openMapModal() {
        if (!mapModal) return;
        syncMapModalUi();
        mapModal.classList.remove('hidden', 'd-none');
        mapModal.classList.add('open', 'show', 'active');
        mapModal.style.display = 'flex';
        setTimeout(() => {
            ensureLeafletMap();
            if (leafletMap) leafletMap.invalidateSize();
        }, 120);
    }

    function closeMapModal() {
        if (!mapModal) return;
        mapModal.classList.add('hidden');
        mapModal.classList.remove('open', 'show', 'active');
        mapModal.style.display = 'none';
    }

    if (openMapModalBtn) openMapModalBtn.addEventListener('click', openMapModal);
    if (closeMapModalBtn) closeMapModalBtn.addEventListener('click', closeMapModal);
    if (cancelMapModalBtn) cancelMapModalBtn.addEventListener('click', closeMapModal);

    if (mapCanvas) {
        mapCanvas.addEventListener('click', async (e) => {
            if (window.L && leafletMap) return;
            const rect = mapCanvas.getBoundingClientRect();
            const xRatio = Math.min(1, Math.max(0, (e.clientX - rect.left) / (rect.width || 1)));
            const yRatio = Math.min(1, Math.max(0, (e.clientY - rect.top) / (rect.height || 1)));

            if (mapPinMarker) {
                mapPinMarker.style.left = `${(xRatio * 100).toFixed(1)}%`;
                mapPinMarker.style.top = `${(yRatio * 100).toFixed(1)}%`;
            }

            pickedCoords = {
                lat: 31.5204 + (0.5 - yRatio) * 0.14,
                lng: 74.3587 + (xRatio - 0.5) * 0.18
            };
            pickedAddress = `${pickedCoords.lat.toFixed(5)}, ${pickedCoords.lng.toFixed(5)}`;
            syncMapModalUi();

            try {
                const resp = await fetch(
                    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(pickedCoords.lat)}&lon=${encodeURIComponent(pickedCoords.lng)}`
                );
                if (resp.ok) {
                    const json = await resp.json();
                    if (json && json.display_name) {
                        pickedAddress = json.display_name;
                        syncMapModalUi();
                    }
                }
            } catch (err) {}
        });
    }

    if (mapSearchBtn && mapSearchInput) {
        mapSearchBtn.addEventListener('click', async () => {
            const q = mapSearchInput.value.trim();
            if (!q) return;
            try {
                const resp = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(q)}`);
                const list = await resp.json();
                if (Array.isArray(list) && list[0]) {
                    pickedCoords = { lat: parseFloat(list[0].lat), lng: parseFloat(list[0].lon) };
                    pickedAddress = list[0].display_name || q;
                    syncMapModalUi();
                    if (leafletMap && leafletMarker) {
                        leafletMap.setView([pickedCoords.lat, pickedCoords.lng], 15);
                        leafletMarker.setLatLng([pickedCoords.lat, pickedCoords.lng]);
                    }
                }
            } catch (err) {
                console.warn('Map search failed:', err);
            }
        });
    }

    if (confirmMapLocationBtn) {
        confirmMapLocationBtn.addEventListener('click', async () => {
            const finalAddress = (mapSearchInput?.value?.trim()) || pickedAddress;
            await setLocationValue(finalAddress, pickedCoords.lat, pickedCoords.lng);
            closeMapModal();
        });
    }

    // EMERGENCY CONTACT controls (Add / Edit / Dropdown Jump / SMS Toggle / Save Changes)
    const addEmergencyContactBtn = document.getElementById('addEmergencyContactBtn');
    const editEmergencyContactBtn = document.getElementById('editEmergencyContactBtn');
    const dropdownEmergencyLink = document.getElementById('dropdownEmergencyLink');
    const emergencySettingsSection = document.getElementById('emergencySettingsSection');
    const profileEmergencyNameInput = document.getElementById('profileEmergencyNameInput');
    const profileEmergencyPhoneInput = document.getElementById('profileEmergencyPhoneInput');
    const saveProfileBtn = document.getElementById('saveProfileBtn');

    async function saveEmergencyContact(nameVal, phoneVal, smsEnabled) {
        const cleanName = String(nameVal || '').trim();
        const cleanPhone = String(phoneVal || '').trim();
        const smsFlag = Boolean(smsEnabled);

        if (!cleanName || !cleanPhone) {
            return; // Avoid 400 Bad Request on incomplete inputs
        }

        try {
            localStorage.setItem('roadRelief_emergencyContactName', cleanName);
            localStorage.setItem('roadRelief_emergencyContactPhone', cleanPhone);
        } catch (e) {}

        loadEmergencyContactData();

        const api = window.RoadReliefAPI;
        if (!api || typeof api.saveEmergencyContact !== 'function') return;

        try {
            const res = await api.saveEmergencyContact(cleanName, cleanPhone, smsFlag);
            console.log('saveEmergencyContact response:', res);
        } catch (err) {
            console.warn('Emergency contact API save failed:', err);
        }
    }

    function openEmergencyContactEditor() {
        const currentName = (localStorage.getItem('roadRelief_emergencyContactName') || '').trim();
        const currentPhone = (localStorage.getItem('roadRelief_emergencyContactPhone') || '').trim();

        if (emergencySettingsSection) {
            showDashboardView('viewProfile');
            emergencySettingsSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
            if (profileEmergencyNameInput) {
                profileEmergencyNameInput.value = currentName;
                profileEmergencyNameInput.focus();
                return;
            }
        }

        const enteredName = prompt('Emergency contact name:', currentName);
        if (enteredName === null) return;
        const enteredPhone = prompt('Emergency contact phone (e.g. 03001234567):', currentPhone);
        if (enteredPhone === null) return;

        saveEmergencyContact(enteredName, enteredPhone, emergencySmsToggle ? emergencySmsToggle.checked : true);
    }

    if (addEmergencyContactBtn) addEmergencyContactBtn.addEventListener('click', openEmergencyContactEditor);
    if (editEmergencyContactBtn) editEmergencyContactBtn.addEventListener('click', openEmergencyContactEditor);
    if (dropdownEmergencyLink) {
        dropdownEmergencyLink.addEventListener('click', (e) => {
            e.preventDefault();
            openEmergencyContactEditor();
        });
    }

    if (saveProfileBtn) {
        saveProfileBtn.addEventListener('click', async () => {
            const nameVal = profileEmergencyNameInput?.value || '';
            const phoneVal = profileEmergencyPhoneInput?.value || '';
            if (!nameVal.trim() || !phoneVal.trim()) {
                alert('Please enter both emergency contact name and phone number.');
                return;
            }
            await saveEmergencyContact(nameVal, phoneVal, emergencySmsToggle ? emergencySmsToggle.checked : true);
            alert('Emergency contact saved!');
        });
    }

    if (emergencySmsToggle) {
        emergencySmsToggle.addEventListener('change', () => {
            const nameVal = profileEmergencyNameInput?.value || localStorage.getItem('roadRelief_emergencyContactName') || '';
            const phoneVal = profileEmergencyPhoneInput?.value || localStorage.getItem('roadRelief_emergencyContactPhone') || '';
            saveEmergencyContact(nameVal, phoneVal, emergencySmsToggle.checked);
        });
    }

    // SEND HELP NOW button
    const sendHelpNowBtn = document.getElementById('sendHelpNowBtn');
    if (sendHelpNowBtn) {
        sendHelpNowBtn.addEventListener('click', (e) => {
            e.preventDefault();
            window.location.href = 'problem-selection.html';
        });
    }

    renderUserData();
    loadLocationData();
    loadEmergencyContactData();
    loadRequestsData();
    syncDashboardFromBackend();
}
function initProblemSelection() {
    const cards = Array.from(document.querySelectorAll('.issue-card[data-issue], [data-issue]'));
    const nextBtn = document.getElementById('nextBtn');
    const backBtn = document.getElementById('backBtn');
    const removePhotoBtn = document.getElementById('removePhotoBtn');
    const fileInput = document.querySelector('input[type="file"]');
    const avatarBtn = document.getElementById('userMenuBtn');

    if (cards.length === 0 && !nextBtn && !backBtn) return;

    try {
        const name = (sessionStorage.getItem('roadRelief_userName') || localStorage.getItem('roadRelief_userName') || '').trim();
        if (name && avatarBtn && avatarBtn.textContent.trim().length <= 1) {
            avatarBtn.textContent = name.charAt(0).toUpperCase();
        }
    } catch (e) {}

    let selectedIssue = '';
    try {
        selectedIssue = sessionStorage.getItem('roadRelief_selectedIssue') || localStorage.getItem('roadRelief_selectedIssue') || '';
    } catch (e) {}

    function highlightIssue(issue) {
        selectedIssue = issue;
        cards.forEach(c => {
            const match = (c.dataset.issue || c.textContent || '').trim() === issue;
            c.classList.toggle('selected', match);
            c.classList.toggle('active', match);
        });
    }

    if (selectedIssue) highlightIssue(selectedIssue);

    cards.forEach(card => {
        card.addEventListener('click', () => {
            const issue = (card.dataset.issue || card.textContent || '').trim();
            if (!issue) return;
            highlightIssue(issue);
            try {
                sessionStorage.setItem('roadRelief_selectedIssue', issue);
                localStorage.setItem('roadRelief_selectedIssue', issue);
            } catch (e) {}
        });
    });

    if (removePhotoBtn) {
        removePhotoBtn.addEventListener('click', () => {
            if (fileInput) fileInput.value = '';
            try {
                sessionStorage.removeItem('roadRelief_issuePhoto');
                localStorage.removeItem('roadRelief_issuePhoto');
            } catch (e) {}
        });
    }

    if (backBtn) {
        backBtn.addEventListener('click', (e) => {
            e.preventDefault();
            window.location.href = 'dashboard.html';
        });
    }

    if (nextBtn) {
        nextBtn.addEventListener('click', (e) => {
            e.preventDefault();
            if (!selectedIssue) {
                alert('Please select an issue (TYRE, BATTERY, CHAIN, or NOT SURE).');
                return;
            }
            window.location.href = 'recording-control.html';
        });
    }
}
function initRecordingControl() {
    const isRecordingPage =
        document.getElementById('sendRequestBtn') ||
        document.getElementById('recordingOnBtn') ||
        document.getElementById('recordingOffBtn') ||
        window.location.pathname.includes('recording-control.html');
    if (!isRecordingPage) return;

    const avatarBtn = document.getElementById('userMenuBtn');
    const name = (sessionStorage.getItem('roadRelief_userName') || localStorage.getItem('roadRelief_userName') || '').trim();
    if (name && avatarBtn) avatarBtn.textContent = name.charAt(0).toUpperCase();

    const issue = (sessionStorage.getItem('roadRelief_selectedIssue') || localStorage.getItem('roadRelief_selectedIssue') || 'Not specified').trim();
    const vehicle = (sessionStorage.getItem('roadRelief_vehicleType') || localStorage.getItem('roadRelief_vehicleType') || 'Not specified').trim();
    const location = (sessionStorage.getItem('roadRelief_userLocation') || localStorage.getItem('roadRelief_userLocation') || 'Not set').trim();

    // Update summary text if IDs exist, or fallback to text scan inside summary box
    const issueEl = document.getElementById('summaryIssue') || document.getElementById('requestIssue');
    const vehicleEl = document.getElementById('summaryVehicle') || document.getElementById('requestVehicle');
    const locationEl = document.getElementById('summaryLocation') || document.getElementById('requestLocation');

    if (issueEl) issueEl.textContent = issue;
    if (vehicleEl) vehicleEl.textContent = vehicle;
    if (locationEl) locationEl.textContent = location;

    document.querySelectorAll('*').forEach(el => {
        if (el.children.length === 0 && el.textContent) {
            if (el.textContent.includes('Issue: Not specified')) el.textContent = `Issue: ${issue}`;
            if (el.textContent.includes('Vehicle: Not specified')) el.textContent = `Vehicle: ${vehicle}`;
            if (el.textContent.includes('Location: Not set')) el.textContent = `Location: ${location}`;
        }
    });

    let recordingEnabled = true;
    try {
        const savedRec = sessionStorage.getItem('roadRelief_recordingEnabled');
        if (savedRec !== null) recordingEnabled = savedRec === 'true';
    } catch (e) {}

    const onBtn = document.getElementById('recordingOnBtn') || [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'ON');
    const offBtn = document.getElementById('recordingOffBtn') || [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'OFF');

    function syncRecButtons() {
        if (onBtn) onBtn.classList.toggle('active', recordingEnabled);
        if (offBtn) offBtn.classList.toggle('active', !recordingEnabled);
        try {
            sessionStorage.setItem('roadRelief_recordingEnabled', String(recordingEnabled));
        } catch (e) {}
    }
    syncRecButtons();

    if (onBtn) onBtn.addEventListener('click', () => { recordingEnabled = true; syncRecButtons(); });
    if (offBtn) offBtn.addEventListener('click', () => { recordingEnabled = false; syncRecButtons(); });

    const cancelBtn = document.getElementById('cancelBtn') || [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'CANCEL');
    if (cancelBtn) {
        cancelBtn.addEventListener('click', (e) => {
            e.preventDefault();
            window.location.href = 'problem-selection.html';
        });
    }

    const sendBtn = document.getElementById('sendRequestBtn') || [...document.querySelectorAll('button')].find(b => b.textContent.toUpperCase().includes('SEND REQUEST'));
    if (sendBtn) {
        sendBtn.addEventListener('click', async (e) => {
            e.preventDefault();
            sendBtn.disabled = true;

            const newReq = {
                id: 'REQ-' + Date.now(),
                service: issue,
                vehicleType: vehicle,
                location,
                status: 'Requested',
                date: new Date().toLocaleDateString(),
                recordingEnabled
            };

            try {
                const existing = JSON.parse(localStorage.getItem('roadrelief_requests') || '[]');
                existing.unshift(newReq);
                localStorage.setItem('roadrelief_requests', JSON.stringify(existing));
                sessionStorage.setItem('roadRelief_activeRequest', JSON.stringify(newReq));
            } catch (err) {}

            if (window.RoadReliefAPI && typeof window.RoadReliefAPI.createRequest === 'function') {
                try {
                    const res = await window.RoadReliefAPI.createRequest({
                        issue,
                        vehicleType: vehicle,
                        locationText: location,
                        recordingEnabled
                    });
                    if (res && (res.requestId || res.id)) {
                        sessionStorage.setItem('roadRelief_requestId', String(res.requestId || res.id));
                    }
                } catch (err) {
                    console.warn('createRequest API fallback:', err);
                }
            }

            window.location.href = 'workshop-selection.html';
        });
    }
}
function initWorkshopSelection() {
    const isWorkshopPage =
        window.location.pathname.includes('workshop-selection.html') ||
        document.body.textContent.includes('NEARBY WORKSHOPS');
    if (!isWorkshopPage) return;

    const avatarBtn = document.getElementById('userMenuBtn');
    const name = (sessionStorage.getItem('roadRelief_userName') || localStorage.getItem('roadRelief_userName') || '').trim();
    if (name && avatarBtn) avatarBtn.textContent = name.charAt(0).toUpperCase();

    const rescanBtn = document.getElementById('rescanBtn') || [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase().includes('RESCAN'));
    const sendBtn = document.getElementById('sendRequestBtn') || [...document.querySelectorAll('button')].find(b => b.textContent.toUpperCase().includes('SEND REQUEST'));

    async function loadWorkshops() {
        let workshops = [];
        if (window.RoadReliefAPI && typeof window.RoadReliefAPI.getNearbyWorkshops === 'function') {
            try {
                const res = await window.RoadReliefAPI.getNearbyWorkshops();
                if (Array.isArray(res?.workshops)) workshops = res.workshops;
            } catch (err) {
                console.warn('getNearbyWorkshops failed:', err);
            }
        }

        const countText = [...document.querySelectorAll('*')].find(
            el => el.children.length === 0 && /found within 5km/i.test(el.textContent || '')
        );
        if (countText && workshops.length > 0) {
            countText.textContent = `Only verified workshops displayed · ${workshops.length} found within 5km`;
        }
    }

    if (rescanBtn) {
        rescanBtn.addEventListener('click', async (e) => {
            e.preventDefault();
            rescanBtn.disabled = true;
            await loadWorkshops();
            rescanBtn.disabled = false;
        });
    }

    if (sendBtn) {
        sendBtn.addEventListener('click', (e) => {
            e.preventDefault();
            window.location.href = 'live-tracking.html';
        });
    }

    loadWorkshops();
}
function initLiveTracking() {
    const isTrackingPage =
        window.location.pathname.includes('live-tracking.html') ||
        document.body.textContent.includes('MECHANIC ON THE WAY');
    if (!isTrackingPage) return;

    const avatarBtn = document.getElementById('userMenuBtn');
    const name = (sessionStorage.getItem('roadRelief_userName') || localStorage.getItem('roadRelief_userName') || '').trim();
    if (name && avatarBtn) avatarBtn.textContent = name.charAt(0).toUpperCase();

    const location = (sessionStorage.getItem('roadRelief_userLocation') || localStorage.getItem('roadRelief_userLocation') || 'Location not set').trim();
    const recEnabled = (sessionStorage.getItem('roadRelief_recordingEnabled') || 'true') === 'true';

    let activeReq = null;
    try {
        activeReq = JSON.parse(sessionStorage.getItem('roadRelief_activeRequest') || 'null');
    } catch (e) {}

    const reqId = sessionStorage.getItem('roadRelief_requestId') || activeReq?.id || 'LIVE-01';

    document.querySelectorAll('*').forEach(el => {
        if (el.children.length === 0 && el.textContent) {
            if (el.textContent.includes('USER PIN: Location not set')) {
                el.textContent = `USER PIN: ${location}`;
            }
            if (el.textContent.includes('ETA: Calculating')) {
                el.textContent = el.textContent
                    .replace('ETA: Calculating', 'ETA: ~12 mins')
                    .replace('Job ID: #--', `Job ID: #${reqId}`);
            }
        }
    });

    const recBadge = [...document.querySelectorAll('span, button, div')].find(
        el => el.children.length === 0 && /^(ON|OFF)$/i.test((el.textContent || '').trim())
    );
    const toggleRecBtn = [...document.querySelectorAll('button')].find(
        b => /RECORDING/i.test(b.textContent || '')
    );

    function syncRecordingUi(state) {
        if (recBadge) recBadge.textContent = state ? 'ON' : 'OFF';
        if (toggleRecBtn) {
            toggleRecBtn.textContent = state ? 'DISABLE RECORDING' : 'ENABLE RECORDING';
        }
        try {
            sessionStorage.setItem('roadRelief_recordingEnabled', String(state));
        } catch (e) {}
    }

    let currentRec = recEnabled;
    syncRecordingUi(currentRec);

    if (toggleRecBtn) {
        toggleRecBtn.addEventListener('click', (e) => {
            e.preventDefault();
            currentRec = !currentRec;
            syncRecordingUi(currentRec);
        });
    }

    const callBtn = [...document.querySelectorAll('button, a')].find(
        el => /CALL MECHANIC/i.test(el.textContent || '')
    );
    if (callBtn) {
        callBtn.addEventListener('click', (e) => {
            e.preventDefault();
            alert('Calling assigned verified mechanic...');
        });
    }

    const completeBtn = [...document.querySelectorAll('button, a')].find(
        el => /COMPLETE & REVIEW/i.test(el.textContent || '')
    );
    if (completeBtn) {
        completeBtn.addEventListener('click', (e) => {
            e.preventDefault();
            try {
                sessionStorage.setItem('roadRelief_reviewRequestId', String(reqId));
                const list = JSON.parse(localStorage.getItem('roadrelief_requests') || '[]');
                const updated = list.map(r => r && r.id === activeReq?.id ? { ...r, status: 'Pending Review', reviewPending: true } : r);
                localStorage.setItem('roadrelief_requests', JSON.stringify(updated));
            } catch (err) {}
            window.location.href = 'review.html';
        });
    }
}
function initReview() {
    const isReviewPage =
        window.location.pathname.includes('review.html') ||
        document.querySelector('[data-rating], .star, .rating-star, #ratingInput, #submitReviewBtn') ||
        /rate|review/i.test(document.title);
    if (!isReviewPage) return;

    const avatarBtn = document.getElementById('userMenuBtn');
    const name = (sessionStorage.getItem('roadRelief_userName') || localStorage.getItem('roadRelief_userName') || '').trim();
    if (name && avatarBtn) avatarBtn.textContent = name.charAt(0).toUpperCase();

    const stars = Array.from(document.querySelectorAll('[data-rating], [data-value], .star, .rating-star, button[aria-label*="star" i]'));
    const commentInput = document.querySelector('#reviewComment, #commentInput, #feedbackInput, textarea');
    const submitBtn =
        document.getElementById('submitReviewBtn') ||
        document.getElementById('submitRatingBtn') ||
        [...document.querySelectorAll('button[type="submit"], button')].find(b => /submit|review|rate|done|finish/i.test(b.textContent || ''));

    let selectedRating = 0;

    function paintStars(rating) {
        selectedRating = Number(rating);
        stars.forEach((el, idx) => {
            const val = Number(el.dataset.rating || el.dataset.value || idx + 1);
            const active = val <= selectedRating;
            el.classList.toggle('active', active);
            el.classList.toggle('selected', active);
            el.classList.toggle('filled', active);
            el.setAttribute('aria-pressed', String(active));
        });
    }

    stars.forEach((el, idx) => {
        const val = Number(el.dataset.rating || el.dataset.value || idx + 1);
        el.style.cursor = 'pointer';
        el.addEventListener('click', (e) => {
            e.preventDefault();
            paintStars(val);
        });
    });

    function getApiBases() {
        const origin = window.location.origin;
        const bases = [];
        const addBase = (val) => {
            if (!val) return;
            const clean = String(val).trim().replace(/\/+$/, '');
            if (clean && !bases.includes(clean)) bases.push(clean);
        };

        addBase(window.RoadReliefAPI?.baseUrl);
        addBase(window.ROAD_RELIEF_API_BASE);
        addBase('https://web-project-73n7.onrender.com/user/api');
        addBase(`${origin}/Web-Project/road-assistance-backend/user/api`);
        addBase(`${origin}/Web-Project/road-assistance-backend/api`);
        addBase('../api');
        addBase('../../api');
        return bases;
    }

    function resolveUserId() {
        let storedUser = null;
        try {
            storedUser = JSON.parse(
                sessionStorage.getItem('roadRelief_user') ||
                localStorage.getItem('roadRelief_user') ||
                'null'
            );
        } catch (e) {}

        const raw =
            (window.RoadReliefAPI && typeof window.RoadReliefAPI.getUserId === 'function' ? window.RoadReliefAPI.getUserId() : '') ||
            sessionStorage.getItem('roadrelief_user_id') ||
            localStorage.getItem('roadrelief_user_id') ||
            sessionStorage.getItem('roadRelief_userId') ||
            localStorage.getItem('roadRelief_userId') ||
            storedUser?.id ||
            storedUser?.user_id ||
            7;

        const digits = String(raw ?? '').trim();
        return /^\d+$/.test(digits) ? Number(digits) : 7;
    }

    async function resolveRequestId(userId) {
        const params = new URLSearchParams(window.location.search);
        const raw =
            params.get('requestId') ||
            params.get('id') ||
            sessionStorage.getItem('roadRelief_reviewRequestId') ||
            sessionStorage.getItem('roadRelief_requestId') ||
            localStorage.getItem('roadrelief_active_request_id') ||
            localStorage.getItem('roadRelief_reviewRequestId') ||
            localStorage.getItem('roadRelief_requestId') ||
            '';

        const cleaned = String(raw ?? '').trim();
        if (/^\d+$/.test(cleaned)) {
            return Number(cleaned);
        }

        for (const base of getApiBases()) {
            try {
                const url = base.endsWith('.php') ? base : `${base}/get-dashboard.php?userId=${encodeURIComponent(userId)}`;
                const res = await fetch(url);
                if (!res.ok) continue;
                const data = await res.json();
                const list = data?.requests || data?.recentRequests || data?.data?.requests || [];
                const latest = Array.isArray(list) ? list[0] : null;
                const id = latest?.id ?? latest?.requestId ?? latest?.request_id;
                if (id !== undefined && id !== null && /^\d+$/.test(String(id).trim())) {
                    return Number(String(id).trim());
                }
            } catch (err) {}
        }

        return null;
    }

    function saveLocalCompletion(requestId, comment) {
        try {
            const list = JSON.parse(localStorage.getItem('roadrelief_requests') || '[]');
            const updated = list.map((r, idx) => {
                const match = String(r.id) === String(requestId) || idx === 0;
                return match
                    ? {
                        ...r,
                        rating: selectedRating,
                        reviewComment: comment,
                        reviewedAt: new Date().toISOString(),
                        reviewPending: false,
                        status: 'Completed'
                    }
                    : r;
            });
            localStorage.setItem('roadrelief_requests', JSON.stringify(updated));
            sessionStorage.removeItem('roadRelief_reviewRequestId');
            localStorage.removeItem('roadrelief_active_request_id');
        } catch (err) {}
    }

    if (submitBtn) {
        submitBtn.addEventListener('click', async (e) => {
            e.preventDefault();
            if (!selectedRating || selectedRating < 1 || selectedRating > 5) {
                alert('Please select a rating (1 to 5 stars).');
                return;
            }

            const userId = resolveUserId();
            const requestId = await resolveRequestId(userId);
            if (!requestId) {
                alert('Request ID not found. Please open a request from Dashboard first.');
                return;
            }

            const comment = commentInput ? commentInput.value.trim() : '';
            let workshopName = '';
            try {
                const activeReq = JSON.parse(sessionStorage.getItem('roadRelief_activeRequest') || 'null');
                workshopName = activeReq?.workshopName || activeReq?.workshop_name || '';
            } catch (err) {}

            submitBtn.disabled = true;

            const payload = {
                requestId: Number(requestId),
                request_id: Number(requestId),
                userId: Number(userId),
                user_id: Number(userId),
                workshopName,
                rating: Number(selectedRating),
                comment,
                feedback: comment
            };

            let resp = null;
            let result = {};

            for (const base of getApiBases()) {
                const url = base.endsWith('.php') ? base : `${base}/submit-review.php`;
                try {
                    resp = await fetch(url, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(payload)
                    });
                    result = await resp.json().catch(() => ({}));
                    console.log('submit-review attempt:', url, resp.status, result);
                    if (resp.status !== 404) break;
                } catch (err) {}
            }

            if (!resp || resp.status === 404) {
                if (window.RoadReliefAPI && typeof window.RoadReliefAPI.submitReview === 'function') {
                    try {
                        result = await window.RoadReliefAPI.submitReview(requestId, workshopName, Number(selectedRating), comment);
                        resp = { ok: result && result.ok !== false, status: result && result.ok === false ? 400 : 200 };
                    } catch (err) {
                        console.warn('RoadReliefAPI.submitReview fallback error:', err);
                    }
                }
            }

            if (resp && resp.ok && result.ok !== false) {
                saveLocalCompletion(requestId, comment);
                window.location.href = 'dashboard.html';
                return;
            }

            alert(result.error || `Review failed (${resp ? resp.status : 'network'})`);
            submitBtn.disabled = false;
        });
    }
}