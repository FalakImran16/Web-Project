/**
 * RoadRelief - Women Road Assistance Frontend
 * Mechanic Portal Authentication & Workflow Logic (Pure Vanilla JS)
 */

const MECHANIC_REQUEST_KEYS = ['roadrelief_requests', 'roadRelief_requests', 'roadrelief_bookings'];
const RECORDING_TOP_LEVEL_KEYS = [
    'roadRelief_sessionRecording',
    'roadrelief_sessionRecording',
    'roadrelief_recording_enabled',
    'roadrelief_recording_status',
    'sessionRecording'
];
let mechanicToastTimer = null;

/**
 * Strictly normalizes recording preference/status values across booleans and strings.
 * Returns true (ON), false (OFF), or null (unset/unrecognized).
 */
function normalizeRecordingState(value) {
    if (value === true || value === 1) return true;
    if (value === false || value === 0) return false;
    if (typeof value === 'string') {
        const normalized = value.trim().toLowerCase();
        if (['on', 'true', '1', 'enabled', 'active', 'recording', 'yes'].includes(normalized)) {
            return true;
        }
        if (['off', 'false', '0', 'disabled', 'inactive', 'stopped', 'no'].includes(normalized)) {
            return false;
        }
    }
    return null;
}

function extractRecordingStateFromObject(obj) {
    if (!obj || typeof obj !== 'object') return null;

    const candidateFields = [
        obj.recordingEnabled,
        obj.recordingStatus,
        obj.recording,
        obj.sessionRecording,
        obj.audioVideoRecording,
        obj.recordingState,
        obj.recording_enabled,
        obj.recording_status
    ];

    for (let i = 0; i < candidateFields.length; i++) {
        const parsed = normalizeRecordingState(candidateFields[i]);
        if (parsed !== null) return parsed;
    }

    if (typeof obj.details === 'string') {
        if (/recording\s*:\s*off/i.test(obj.details)) return false;
        if (/recording\s*:\s*on/i.test(obj.details)) return true;
    }

    return null;
}

function resolveCandidateRecordingState(candidateReq, allRequests) {
    // 1. Check fresh matching record by ID in localStorage request lists
    if (candidateReq && candidateReq.id && Array.isArray(allRequests)) {
        const freshMatch = allRequests.find(r => r && r.id === String(candidateReq.id));
        const freshState = extractRecordingStateFromObject(freshMatch);
        if (freshState !== null) return freshState;
    }

    // 2. Check fields directly on the candidate object
    const directState = extractRecordingStateFromObject(candidateReq);
    if (directState !== null) return directState;

    // 3. Check active request / draft keys in storage
    try {
        const rawDraft = localStorage.getItem('roadRelief_draftRequest') || sessionStorage.getItem('roadRelief_draftRequest');
        if (rawDraft) {
            const parsedDraft = JSON.parse(rawDraft);
            if (!candidateReq || !candidateReq.id || !parsedDraft.id || String(parsedDraft.id) === String(candidateReq.id)) {
                const draftState = extractRecordingStateFromObject(parsedDraft);
                if (draftState !== null) return draftState;
            }
        }
    } catch (e) {}

    // 4. Check top-level recording keys in localStorage / sessionStorage
    for (let i = 0; i < RECORDING_TOP_LEVEL_KEYS.length; i++) {
        const key = RECORDING_TOP_LEVEL_KEYS[i];
        try {
            const localVal = localStorage.getItem(key);
            const parsedLocal = normalizeRecordingState(localVal);
            if (parsedLocal !== null) return parsedLocal;

            const sessionVal = sessionStorage.getItem(key);
            const parsedSession = normalizeRecordingState(sessionVal);
            if (parsedSession !== null) return parsedSession;
        } catch (e) {}
    }

    // 5. Fallback when completely unset (no explicit OFF present anywhere)
    return true;
}

document.addEventListener('DOMContentLoaded', () => {
    try {
        initMechanicLogin();
    } catch (err) {
        console.error('Error in initMechanicLogin:', err);
    }
    try {
        initMechanicDashboard();
    } catch (err) {
        console.error('Error in initMechanicDashboard:', err);
    }
    try {
        initMechanicAcceptRequest();
    } catch (err) {
        console.error('Error in initMechanicAcceptRequest:', err);
    }
    try {
        initMechanicNavigation();
    } catch (err) {
        console.error('Error in initMechanicNavigation:', err);
    }
    try {
        initMechanicCompleteJob();
    } catch (err) {
        console.error('Error in initMechanicCompleteJob:', err);
    }
    try {
        initMechanicEarningsProfile();
    } catch (err) {
        console.error('Error in initMechanicEarningsProfile:', err);
    }
});

/* ==========================================================================
   Shared Helpers (CNIC Formatting & Storage Access)
   ========================================================================== */

/**
 * Formats a raw string into Pakistani 13-digit CNIC pattern: XXXXX-XXXXXXX-X
 */
function formatCnicValue(rawValue) {
    const digits = String(rawValue || '').replace(/\D/g, '').slice(0, 13);
    if (digits.length <= 5) {
        return digits;
    }
    if (digits.length <= 12) {
        return `${digits.slice(0, 5)}-${digits.slice(5)}`;
    }
    return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
}

function normalizeCnic(rawValue) {
    return String(rawValue || '').replace(/\D/g, '');
}

async function postMechanicRegistration(payload) {
    if (window.location.protocol === 'file:') return;

    try {
        const response = await fetch('/api/auth/mechanic/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if ([404, 405, 501].includes(response.status)) {
            return;
        }
        if (!response.ok) {
            throw new Error(`Mechanic registration failed with status ${response.status}.`);
        }
    } catch (error) {
        if (error instanceof TypeError) {
            return;
        }
        throw error;
    }
}

function readMechanicAccounts() {
    let mechanics = [];
    try {
        const raw = localStorage.getItem('roadrelief_mechanics');
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) mechanics = parsed;
        }
    } catch (e) {
        console.warn('Error reading roadrelief_mechanics:', e);
    }
    return mechanics;
}

function readWorkshopEntries() {
    let workshops = [];
    try {
        const raw = localStorage.getItem('roadrelief_workshops');
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) workshops = parsed;
        }
    } catch (e) {
        console.warn('Error reading roadrelief_workshops:', e);
    }
    return workshops;
}

/* ==========================================================================
   Screen MEC-01: Mechanic Portal Login & Registration
   ========================================================================== */

function initMechanicLogin() {
    const container = document.getElementById('mechanicLoginContainer');
    const loginForm = document.getElementById('mechanicLoginForm');
    if (!container || !loginForm) return;

    // Login Form Elements
    const cnicInput = document.getElementById('mechanicCnicInput');
    const cnicError = document.getElementById('mechanicCnicError');
    const passwordInput = document.getElementById('mechanicPasswordInput');
    const passwordError = document.getElementById('mechanicPasswordError');
    const authError = document.getElementById('mechanicAuthError');
    const authErrorText = document.getElementById('mechanicAuthErrorText');
    const pendingBanner = document.getElementById('pendingVerificationBanner');
    const pendingSub = document.getElementById('pendingVerificationSub');
    const verifyNowTestBtn = document.getElementById('verifyNowTestBtn');
    const verifiedSuccessBanner = document.getElementById('verifiedSuccessBanner');
    const verifiedSuccessText = document.getElementById('verifiedSuccessText');
    const loginBtn = document.getElementById('mechanicLoginBtn');

    // Register Drawer Elements
    const toggleRegisterBtn = document.getElementById('toggleMechanicRegisterBtn');
    const registerDrawer = document.getElementById('mechanicRegisterDrawer');
    const registerForm = document.getElementById('mechanicRegisterForm');
    const regWorkshopName = document.getElementById('regWorkshopName');
    const regMechanicName = document.getElementById('regMechanicName');
    const regCnicInput = document.getElementById('regCnicInput');
    const regPasswordInput = document.getElementById('regPasswordInput');
    const regPhoneInput = document.getElementById('regPhoneInput');
    const regAddressInput = document.getElementById('regAddressInput');
    const registerError = document.getElementById('mechanicRegisterError');
    const registerErrorText = document.getElementById('mechanicRegisterErrorText');
    const registerSuccess = document.getElementById('mechanicRegisterSuccess');
    const registerSubmitBtn = document.getElementById('registerMechanicSubmitBtn');
    const registerFields = [
        { input: regWorkshopName, error: document.getElementById('regWorkshopNameError'), message: 'Enter a workshop name.' },
        { input: regMechanicName, error: document.getElementById('regMechanicNameError'), message: "Enter the mechanic's name." },
        { input: regCnicInput, error: document.getElementById('regCnicError'), message: 'Enter a valid 13-digit CNIC.' },
        { input: regPasswordInput, error: document.getElementById('regPasswordError'), message: 'Password must be at least 8 characters long.' },
        { input: regPhoneInput, error: document.getElementById('regPhoneError'), message: 'Enter a valid phone number (7-15 digits).' },
        { input: regAddressInput, error: document.getElementById('regAddressError'), message: 'Enter the workshop address.' }
    ];

    let pendingAccountCnicDigits = null;
    const isLocalDevVerificationEnabled =
        ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname) &&
        new URLSearchParams(window.location.search).get('devVerify') === '1';

    if (verifyNowTestBtn && isLocalDevVerificationEnabled) {
        verifyNowTestBtn.classList.remove('hidden');
    }

    function hideAllNotices() {
        if (cnicError) cnicError.classList.add('hidden');
        if (passwordError) passwordError.classList.add('hidden');
        if (authError) authError.classList.add('hidden');
        if (pendingBanner) pendingBanner.classList.add('hidden');
        if (verifiedSuccessBanner) verifiedSuccessBanner.classList.add('hidden');
        if (registerSuccess) registerSuccess.classList.add('hidden');
        if (cnicInput) cnicInput.classList.remove('input-error');
        if (passwordInput) passwordInput.classList.remove('input-error');
    }

    // Automatic CNIC dash formatting on Login & Register CNIC inputs
    [cnicInput, regCnicInput].forEach(input => {
        if (!input) return;
        input.addEventListener('input', () => {
            input.value = formatCnicValue(normalizeCnic(input.value));
        });
    });

    registerFields.forEach(({ input, error }) => {
        if (!input) return;
        input.addEventListener('input', () => {
            if (error) error.classList.add('hidden');
            input.classList.remove('input-error');
            input.setAttribute('aria-invalid', 'false');
            if (registerError) registerError.classList.add('hidden');
            if (registerSuccess) registerSuccess.classList.add('hidden');
        });
    });

    if (cnicInput) {
        cnicInput.addEventListener('input', () => {
            if (cnicError) cnicError.classList.add('hidden');
            if (authError) authError.classList.add('hidden');
            if (pendingBanner) pendingBanner.classList.add('hidden');
            if (verifiedSuccessBanner) verifiedSuccessBanner.classList.add('hidden');
            cnicInput.classList.remove('input-error');
        });
    }

    if (passwordInput) {
        passwordInput.addEventListener('input', () => {
            if (passwordError) passwordError.classList.add('hidden');
            if (authError) authError.classList.add('hidden');
            passwordInput.classList.remove('input-error');
        });
    }

    function findAccountByCnic(digits) {
        const mechanics = readMechanicAccounts();
        const foundMechanic = mechanics.find(m => m && normalizeCnic(m.cnic) === digits);
        if (foundMechanic) {
            return { source: 'mechanics', record: foundMechanic };
        }

        const workshops = readWorkshopEntries();
        const foundWorkshop = workshops.find(w => w && w.cnic && normalizeCnic(w.cnic) === digits);
        if (foundWorkshop) {
            return { source: 'workshops', record: foundWorkshop };
        }
        return null;
    }

    function isAccountPending(record) {
        if (!record) return false;
        const statusLower = String(record.status || '').trim().toLowerCase();
        return record.verified === false || statusLower === 'pending';
    }

    // 1. Login Form Validation & Authentication
    loginForm.addEventListener('submit', (event) => {
        event.preventDefault();
        hideAllNotices();

        const cnicDigits = cnicInput ? normalizeCnic(cnicInput.value) : '';
        const passwordVal = passwordInput ? passwordInput.value : '';

        let hasFieldError = false;

        if (cnicDigits.length !== 13) {
            if (cnicError) cnicError.classList.remove('hidden');
            if (cnicInput) {
                cnicInput.classList.add('input-error');
                cnicInput.focus();
            }
            hasFieldError = true;
        }

        if (!passwordVal) {
            if (passwordError) passwordError.classList.remove('hidden');
            if (passwordInput) {
                passwordInput.classList.add('input-error');
                if (!hasFieldError) passwordInput.focus();
            }
            hasFieldError = true;
        }

        if (hasFieldError) return;

        // Look up real registered mechanic account in localStorage
        const match = findAccountByCnic(cnicDigits);
        if (!match) {
            if (authError && authErrorText) {
                authErrorText.textContent = 'Invalid CNIC or password.';
                authError.classList.remove('hidden');
            }
            return;
        }

        const account = match.record;

        // Verify password if stored on record
        if (account.password !== passwordVal) {
            if (authError && authErrorText) {
                authErrorText.textContent = 'Invalid CNIC or password.';
                authError.classList.remove('hidden');
            }
            return;
        }

        // Check verification status
        if (isAccountPending(account)) {
            pendingAccountCnicDigits = cnicDigits;
            if (pendingSub) {
                const label = account.workshopName || account.name || 'Your workshop';
                pendingSub.textContent = `${label} is awaiting admin verification before login is permitted.`;
            }
            if (pendingBanner) pendingBanner.classList.remove('hidden');
            return;
        }

        // Verified: save active mechanic session & redirect cleanly to mechanic/dashboard.html
        const activeSession = {
            id: account.id || ('MEC-' + Date.now()),
            cnic: formatCnicValue(cnicDigits),
            mechanicName: account.mechanicName || account.name || 'Verified Mechanic',
            workshopName: account.workshopName || account.name || 'Verified Workshop',
            workshopId: account.workshopId || account.id || '',
            verified: true,
            loggedInAt: new Date().toISOString()
        };

        try {
            sessionStorage.setItem('roadrelief_active_mechanic', JSON.stringify(activeSession));
            localStorage.setItem('roadrelief_active_mechanic', JSON.stringify(activeSession));
        } catch (err) {
            console.warn('Unable to save mechanic session:', err);
        }

        if (loginBtn) {
            loginBtn.disabled = true;
            loginBtn.innerHTML = `
                <span>SIGNING IN...</span>
                <span class="btn-icon">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <circle cx="12" cy="12" r="10"></circle>
                        <polyline points="12 6 12 12 14 14"></polyline>
                    </svg>
                </span>
            `;
        }

        setTimeout(() => {
            window.location.href = 'dashboard.html';
        }, 250);
    });

    // 2. "Verify Now (Test Flow)" Helper Action
    if (verifyNowTestBtn && isLocalDevVerificationEnabled) {
        verifyNowTestBtn.addEventListener('click', () => {
            const targetDigits = pendingAccountCnicDigits || (cnicInput ? normalizeCnic(cnicInput.value) : '');
            if (targetDigits.length !== 13) return;

            let updatedWorkshopName = 'Account';
            try {
                const mechanics = readMechanicAccounts();
                let changedMech = false;
                mechanics.forEach(m => {
                    if (m && normalizeCnic(m.cnic) === targetDigits) {
                        m.verified = true;
                        m.status = 'verified';
                        m.verifiedAt = new Date().toISOString();
                        updatedWorkshopName = m.workshopName || m.mechanicName || 'Account';
                        changedMech = true;
                    }
                });
                if (changedMech) {
                    localStorage.setItem('roadrelief_mechanics', JSON.stringify(mechanics));
                }

                const workshops = readWorkshopEntries();
                let changedWs = false;
                workshops.forEach(w => {
                    if (w && w.cnic && normalizeCnic(w.cnic) === targetDigits) {
                        w.verified = true;
                        w.status = 'verified';
                        updatedWorkshopName = w.name || updatedWorkshopName;
                        changedWs = true;
                    }
                });
                if (changedWs) {
                    localStorage.setItem('roadrelief_workshops', JSON.stringify(workshops));
                }
            } catch (err) {
                console.warn('Unable to update verification state:', err);
            }

            if (pendingBanner) pendingBanner.classList.add('hidden');
            if (verifiedSuccessBanner && verifiedSuccessText) {
                verifiedSuccessText.textContent = `${updatedWorkshopName} is now verified! Click LOGIN to access the Mechanic Dashboard.`;
                verifiedSuccessBanner.classList.remove('hidden');
            }
        });
    }

    // 3. Toggle & Registration Drawer ("New Workshop? Register Mechanic Account")
    if (toggleRegisterBtn && registerDrawer) {
        toggleRegisterBtn.addEventListener('click', () => {
            const isHidden = registerDrawer.classList.contains('hidden');
            registerDrawer.classList.toggle('hidden', !isHidden);
            toggleRegisterBtn.setAttribute('aria-expanded', String(isHidden));
            if (isHidden && regWorkshopName) {
                setTimeout(() => regWorkshopName.focus(), 40);
            }
        });
    }

    if (registerForm) {
        registerForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (registerError) registerError.classList.add('hidden');
            if (registerSuccess) registerSuccess.classList.add('hidden');

            const workshopName = regWorkshopName ? regWorkshopName.value.trim() : '';
            const mechanicName = regMechanicName ? regMechanicName.value.trim() : '';
            const cnicDigits = regCnicInput ? normalizeCnic(regCnicInput.value) : '';
            const passwordVal = regPasswordInput ? regPasswordInput.value : '';
            const phone = regPhoneInput ? regPhoneInput.value.trim() : '';
            const phoneDigits = phone.replace(/\D/g, '');
            const address = regAddressInput ? regAddressInput.value.trim() : '';

            const values = [
                workshopName,
                mechanicName,
                cnicDigits.length === 13 ? cnicDigits : '',
                passwordVal.length >= 8 ? passwordVal : '',
                phoneDigits.length >= 7 && phoneDigits.length <= 15 ? phone : '',
                address
            ];
            let firstInvalidInput = null;
            registerFields.forEach(({ input, error, message }, index) => {
                const isInvalid = !values[index];
                if (error) {
                    error.textContent = message;
                    error.classList.toggle('hidden', !isInvalid);
                }
                if (input) {
                    input.classList.toggle('input-error', isInvalid);
                    input.setAttribute('aria-invalid', String(isInvalid));
                }
                if (isInvalid && !firstInvalidInput) firstInvalidInput = input;
            });

            if (firstInvalidInput) {
                firstInvalidInput.focus();
                return;
            }

            // Prevent duplicate CNIC registration
            if (findAccountByCnic(cnicDigits)) {
                if (registerError && registerErrorText) {
                    registerErrorText.textContent = 'An account with this CNIC already exists. Please log in above.';
                    registerError.classList.remove('hidden');
                }
                return;
            }

            const now = Date.now();
            const formattedCnic = formatCnicValue(cnicDigits);
            const workshopId = 'WS-' + now;
            const registrationPayload = {
                workshopName,
                mechanicName,
                cnic: cnicDigits,
                password: passwordVal,
                phone,
                address
            };

            const newMechanicRecord = {
                id: 'MEC-' + now,
                workshopId: workshopId,
                workshopName: workshopName,
                mechanicName: mechanicName,
                cnic: formattedCnic,
                password: passwordVal,
                phone: phone,
                address: address,
                status: 'pending',
                verified: false,
                createdAt: new Date().toISOString()
            };

            const newWorkshopRecord = {
                id: workshopId,
                name: workshopName,
                mechanicName: mechanicName,
                cnic: formattedCnic,
                phone: phone,
                address: address,
                status: 'pending',
                verified: false,
                createdAt: new Date().toISOString()
            };

            if (registerSubmitBtn) registerSubmitBtn.disabled = true;
            try {
                await postMechanicRegistration(registrationPayload);
                const mechanics = readMechanicAccounts();
                mechanics.push(newMechanicRecord);
                localStorage.setItem('roadrelief_mechanics', JSON.stringify(mechanics));

                const workshops = readWorkshopEntries();
                workshops.push(newWorkshopRecord);
                localStorage.setItem('roadrelief_workshops', JSON.stringify(workshops));
            } catch (err) {
                console.error('Unable to submit mechanic registration:', err);
                if (registerError && registerErrorText) {
                    registerErrorText.textContent = 'Registration could not be completed. Please try again.';
                    registerError.classList.remove('hidden');
                }
                if (registerSubmitBtn) registerSubmitBtn.disabled = false;
                return;
            }
            if (registerSubmitBtn) registerSubmitBtn.disabled = false;

            // Pre-fill the login form; pending status is shown only after credential verification.
            if (cnicInput) cnicInput.value = formattedCnic;
            if (passwordInput) passwordInput.value = passwordVal;

            registerForm.reset();
            registerFields.forEach(({ input, error }) => {
                if (error) error.classList.add('hidden');
                if (input) input.classList.remove('input-error');
            });
            if (registerDrawer) registerDrawer.classList.add('hidden');
            if (toggleRegisterBtn) toggleRegisterBtn.setAttribute('aria-expanded', 'false');

            hideAllNotices();
            if (registerSuccess) registerSuccess.classList.remove('hidden');
        });
    }
}

/* ==========================================================================
   Shared Mechanic Portal Helpers (Session, Menu, Requests, Route Guards)
   ========================================================================== */

function escapeMechanicHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function getActiveMechanicSession() {
    let activeMechanic = null;
    try {
        const rawMech = sessionStorage.getItem('roadrelief_active_mechanic') || localStorage.getItem('roadrelief_active_mechanic');
        if (rawMech) {
            const parsed = JSON.parse(rawMech);
            if (parsed && typeof parsed === 'object') activeMechanic = parsed;
        }
    } catch (e) {
        console.warn('Unable to read active mechanic session:', e);
    }

    const mechanicKey = (activeMechanic && (activeMechanic.id || normalizeCnic(activeMechanic.cnic) || activeMechanic.workshopName)) || 'default_mechanic';
    const mechanicDisplayName = (activeMechanic && (activeMechanic.mechanicName || activeMechanic.name)) || 'Workshop Staff';
    const workshopDisplayName = (activeMechanic && activeMechanic.workshopName) || 'Verified Workshop';

    return { activeMechanic, mechanicKey, mechanicDisplayName, workshopDisplayName };
}

function initMechanicMenu(sessionInfo) {
    const mechMenuBtn = document.getElementById('mechMenuBtn');
    const mechProfileDropdown = document.getElementById('mechProfileDropdown');
    const mechAvatarInitial = document.getElementById('mechAvatarInitial');
    const mechDropdownName = document.getElementById('mechDropdownName');
    const mechDropdownWorkshop = document.getElementById('mechDropdownWorkshop');
    const mechLogoutBtn = document.getElementById('mechLogoutBtn');

    if (mechAvatarInitial) {
        mechAvatarInitial.textContent = sessionInfo.mechanicDisplayName.trim().charAt(0).toUpperCase() || 'M';
    }
    if (mechDropdownName) mechDropdownName.textContent = sessionInfo.mechanicDisplayName;
    if (mechDropdownWorkshop) {
        mechDropdownWorkshop.textContent = sessionInfo.activeMechanic ? sessionInfo.workshopDisplayName : 'Not signed in';
    }

    if (mechMenuBtn && mechProfileDropdown) {
        mechMenuBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const isHidden = mechProfileDropdown.classList.contains('hidden');
            mechProfileDropdown.classList.toggle('hidden', !isHidden);
            mechMenuBtn.setAttribute('aria-expanded', String(isHidden));
        });

        document.addEventListener('click', (e) => {
            if (!e || !e.target) return;
            if (!mechProfileDropdown.classList.contains('hidden')) {
                if (mechProfileDropdown.contains && mechMenuBtn.contains && !mechProfileDropdown.contains(e.target) && !mechMenuBtn.contains(e.target)) {
                    mechProfileDropdown.classList.add('hidden');
                    mechMenuBtn.setAttribute('aria-expanded', 'false');
                }
            }
        });

        document.addEventListener('keydown', (e) => {
            if (e && e.key === 'Escape' && !mechProfileDropdown.classList.contains('hidden')) {
                mechProfileDropdown.classList.add('hidden');
                mechMenuBtn.setAttribute('aria-expanded', 'false');
            }
        });
    }

    if (mechLogoutBtn) {
        mechLogoutBtn.addEventListener('click', (e) => {
            e.preventDefault();
            try {
                sessionStorage.removeItem('roadrelief_active_mechanic');
                localStorage.removeItem('roadrelief_active_mechanic');
            } catch (err) {}
            window.location.href = 'login.html';
        });
    }
}

function showMechanicToast(message) {
    const toast = document.getElementById('mechanicToast');
    const msgEl = document.getElementById('mechanicToastMessage');
    if (!toast) return;
    if (msgEl) msgEl.textContent = message;
    toast.classList.add('show');
    clearTimeout(mechanicToastTimer);
    mechanicToastTimer = setTimeout(() => {
        toast.classList.remove('show');
    }, 3200);
}

function readAllStoredRequests() {
    const combined = [];
    const seenIds = new Set();

    MECHANIC_REQUEST_KEYS.forEach(storageKey => {
        try {
            const raw = localStorage.getItem(storageKey);
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) return;

            parsed.forEach((item, idx) => {
                if (!item || typeof item !== 'object') return;
                const reqId = item.id ? String(item.id) : `${storageKey}_${idx}`;
                if (seenIds.has(reqId)) return;
                seenIds.add(reqId);
                combined.push({
                    ...item,
                    id: reqId,
                    _storageKey: storageKey
                });
            });
        } catch (e) {
            console.warn(`Unable to parse ${storageKey}:`, e);
        }
    });

    return combined;
}

function mutateRequestInStorage(reqId, mutator) {
    let updatedRecord = null;

    MECHANIC_REQUEST_KEYS.forEach(storageKey => {
        try {
            const raw = localStorage.getItem(storageKey);
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) return;

            let touched = false;
            const updatedList = parsed.map((item, idx) => {
                if (!item || typeof item !== 'object') return item;
                const itemId = item.id ? String(item.id) : `${storageKey}_${idx}`;
                if (itemId === String(reqId)) {
                    const clone = { ...item, id: itemId };
                    mutator(clone);
                    updatedRecord = clone;
                    touched = true;
                    return clone;
                }
                return item;
            });

            if (touched) {
                localStorage.setItem(storageKey, JSON.stringify(updatedList));
            }
        } catch (e) {
            console.warn(`Unable to update ${storageKey}:`, e);
        }
    });

    return updatedRecord;
}

function resolveCustomerLabel(req) {
    return ((req && (req.userName || req.customerName || req.name)) || 'Customer').trim();
}

function resolveProblemLabel(req) {
    const raw = ((req && (req.problemType || req.service || req.issue)) || 'Assistance').trim();
    return raw.toUpperCase();
}

function resolveDistanceLabel(req) {
    const rawDist = req ? (req.distance ?? (req.workshop && req.workshop.distance)) : '';
    if (rawDist === undefined || rawDist === null || rawDist === '') return '';
    const str = String(rawDist).trim();
    return /km$/i.test(str) ? str : `${str} KM`;
}

/* ==========================================================================
   Screen MEC-02: Mechanic Pending Requests Dashboard
   ========================================================================== */

function initMechanicDashboard() {
    const container = document.getElementById('mechanicDashboardContainer');
    if (!container) return;

    const sessionInfo = getActiveMechanicSession();
    const { activeMechanic, mechanicKey, mechanicDisplayName } = sessionInfo;
    initMechanicMenu(sessionInfo);

    function getStatusLower(req) {
        return String((req && req.status) || '').trim().toLowerCase();
    }

    function isPendingForMechanic(req) {
        if (!req) return false;
        const st = getStatusLower(req);
        const isPendingStatus = st === 'pending' || st === 'requested' || st === 'searching mechanic' || st === 'awaiting mechanic';
        if (!isPendingStatus) return false;
        if (req.acceptedByMechanicId || req.acceptedAt) return false;

        const rejectedBy = Array.isArray(req.rejectedBy) ? req.rejectedBy : [];
        if (rejectedBy.includes(mechanicKey)) return false;

        return true;
    }

    function isActiveForMechanic(req) {
        if (!req) return false;
        const st = getStatusLower(req);
        if (['done', 'completed', 'cancelled', 'pending review', 'awaiting review'].includes(st)) return false;
        return st === 'pending acceptance' || st === 'accepted' || st === 'en route' || st === 'in progress' || Boolean(req.acceptedByMechanicId);
    }

    function isDoneForMechanic(req) {
        if (!req) return false;
        const st = getStatusLower(req);
        return st === 'done' || st === 'completed';
    }

    const pendingRequestsList = document.getElementById('pendingRequestsList');
    const emptyPendingState = document.getElementById('emptyPendingState');
    const pendingCountBadge = document.getElementById('pendingCountBadge');

    const activeJobsList = document.getElementById('activeJobsList');
    const emptyActiveState = document.getElementById('emptyActiveState');
    const activeCountBadge = document.getElementById('activeCountBadge');

    const doneJobsList = document.getElementById('doneJobsList');
    const emptyDoneState = document.getElementById('emptyDoneState');
    const doneCountBadge = document.getElementById('doneCountBadge');

    const mechNavPending = document.getElementById('mechNavPending');
    const mechNavActive = document.getElementById('mechNavActive');
    const mechNavDone = document.getElementById('mechNavDone');
    const mechNavEarnings = document.getElementById('mechNavEarnings');

    const mechViewPending = document.getElementById('mechViewPending');
    const mechViewActive = document.getElementById('mechViewActive');
    const mechViewDone = document.getElementById('mechViewDone');
    const mechanicRouteNotice = document.getElementById('mechanicRouteNotice');

    let lastPendingSignature = null;

    function renderQueues(skipIfUnchanged = false) {
        const allRequests = readAllStoredRequests();
        const pendingReqs = allRequests.filter(isPendingForMechanic);
        const activeReqs = allRequests.filter(isActiveForMechanic);
        const doneReqs = allRequests.filter(isDoneForMechanic);

        const nextSignature = JSON.stringify({
            p: pendingReqs.map(r => [r.id, r.status, r.location, r.service, r.problemType, r.rejectedBy]),
            a: activeReqs.map(r => [r.id, r.status]),
            d: doneReqs.map(r => [r.id, r.status, r.rating])
        });

        if (skipIfUnchanged && nextSignature === lastPendingSignature) {
            return;
        }
        lastPendingSignature = nextSignature;

        if (pendingCountBadge) {
            pendingCountBadge.textContent = `${pendingReqs.length} Pending`;
        }

        if (pendingRequestsList && emptyPendingState) {
            if (pendingReqs.length === 0) {
                pendingRequestsList.innerHTML = '';
                pendingRequestsList.classList.add('hidden');
                emptyPendingState.classList.remove('hidden');
            } else {
                emptyPendingState.classList.add('hidden');
                pendingRequestsList.classList.remove('hidden');
                pendingRequestsList.innerHTML = pendingReqs.map(req => {
                    const customerName = escapeMechanicHtml(resolveCustomerLabel(req));
                    const problemType = escapeMechanicHtml(resolveProblemLabel(req));
                    const locationText = escapeMechanicHtml((req.location || 'Location not set').trim());
                    const distLabel = resolveDistanceLabel(req);
                    const distanceSegment = distLabel
                        ? `<span aria-hidden="true">·</span><span>Distance: <strong>${escapeMechanicHtml(distLabel)}</strong></span>`
                        : '';

                    return `
                        <article class="mechanic-request-card" data-request-id="${escapeMechanicHtml(req.id)}">
                            <div class="mechanic-request-info">
                                <div class="mechanic-request-top">
                                    <span class="mechanic-customer-name">${customerName}</span>
                                    <span class="mechanic-issue-sep" aria-hidden="true">·</span>
                                    <span class="mechanic-issue-tag">${problemType}</span>
                                </div>
                                <div class="mechanic-request-meta">
                                    <span>Location: <strong>${locationText}</strong></span>
                                    ${distanceSegment}
                                </div>
                            </div>
                            <div class="mechanic-request-actions">
                                <button type="button" class="btn-mech-reject" data-action="reject" data-request-id="${escapeMechanicHtml(req.id)}">
                                    REJECT
                                </button>
                                <button type="button" class="btn-mech-accept" data-action="accept" data-request-id="${escapeMechanicHtml(req.id)}">
                                    ACCEPT
                                </button>
                            </div>
                        </article>
                    `;
                }).join('');
            }
        }

        if (activeCountBadge) {
            activeCountBadge.textContent = `${activeReqs.length} Active`;
        }
        if (activeJobsList && emptyActiveState) {
            if (activeReqs.length === 0) {
                activeJobsList.innerHTML = '';
                emptyActiveState.classList.remove('hidden');
            } else {
                emptyActiveState.classList.add('hidden');
                activeJobsList.innerHTML = activeReqs.map(req => `
                    <article class="mechanic-request-card">
                        <div class="mechanic-request-info">
                            <div class="mechanic-request-top">
                                <span class="mechanic-customer-name">${escapeMechanicHtml(resolveCustomerLabel(req))}</span>
                                <span class="mechanic-issue-sep" aria-hidden="true">·</span>
                                <span class="mechanic-issue-tag">${escapeMechanicHtml(resolveProblemLabel(req))}</span>
                            </div>
                            <div class="mechanic-request-meta">
                                <span>Location: <strong>${escapeMechanicHtml(req.location || 'Not set')}</strong></span>
                                <span aria-hidden="true">·</span>
                                <span>Status: <strong>${escapeMechanicHtml(req.status || 'Active')}</strong></span>
                            </div>
                        </div>
                        <span class="badge-status-progress">${escapeMechanicHtml((req.status || 'ACTIVE').toUpperCase())}</span>
                    </article>
                `).join('');
            }
        }

        if (doneCountBadge) {
            doneCountBadge.textContent = `${doneReqs.length} Completed`;
        }
        if (doneJobsList && emptyDoneState) {
            if (doneReqs.length === 0) {
                doneJobsList.innerHTML = '';
                emptyDoneState.classList.remove('hidden');
            } else {
                emptyDoneState.classList.add('hidden');
                doneJobsList.innerHTML = doneReqs.map(req => {
                    const ratingPart = req.rating >= 1 ? `<span aria-hidden="true">·</span><span>Rating: <strong>&#9733; ${escapeMechanicHtml(req.rating)}/5</strong></span>` : '';
                    return `
                        <article class="mechanic-request-card" style="border-left-color: var(--color-status-green);">
                            <div class="mechanic-request-info">
                                <div class="mechanic-request-top">
                                    <span class="mechanic-customer-name">${escapeMechanicHtml(resolveCustomerLabel(req))}</span>
                                    <span class="mechanic-issue-sep" aria-hidden="true">·</span>
                                    <span class="mechanic-issue-tag">${escapeMechanicHtml(resolveProblemLabel(req))}</span>
                                </div>
                                <div class="mechanic-request-meta">
                                    <span>Date: <strong>${escapeMechanicHtml(req.date || 'Completed')}</strong></span>
                                    <span aria-hidden="true">·</span>
                                    <span>Location: <strong>${escapeMechanicHtml(req.location || 'Not set')}</strong></span>
                                    ${ratingPart}
                                </div>
                            </div>
                            <span class="badge-done">DONE</span>
                        </article>
                    `;
                }).join('');
            }
        }
    }

    renderQueues(false);

    if (pendingRequestsList) {
        pendingRequestsList.addEventListener('click', (e) => {
            const btn = e.target && e.target.closest ? e.target.closest('button[data-action]') : null;
            if (!btn) return;

            const action = btn.getAttribute('data-action');
            const reqId = btn.getAttribute('data-request-id');
            if (!reqId) return;

            if (action === 'reject') {
                mutateRequestInStorage(reqId, (req) => {
                    const rejected = Array.isArray(req.rejectedBy) ? req.rejectedBy.slice() : [];
                    if (!rejected.includes(mechanicKey)) {
                        rejected.push(mechanicKey);
                    }
                    req.rejectedBy = rejected;
                });

                lastPendingSignature = null;
                renderQueues(false);
                showMechanicToast('Request rejected and removed from your pending list.');
            } else if (action === 'accept') {
                const updated = mutateRequestInStorage(reqId, (req) => {
                    req.status = 'Pending Acceptance';
                    req.acceptedByMechanicId = mechanicKey;
                    req.acceptedByMechanicName = mechanicDisplayName;
                    req.mechanic = mechanicDisplayName;
                    if (activeMechanic && activeMechanic.workshopName) {
                        req.workshopName = req.workshopName || activeMechanic.workshopName;
                    }
                    req.acceptedAt = new Date().toISOString();
                });

                const selectedJob = updated || readAllStoredRequests().find(r => r.id === reqId);
                if (selectedJob) {
                    try {
                        localStorage.setItem('roadrelief_active_mechanic_request', JSON.stringify(selectedJob));
                        sessionStorage.setItem('roadrelief_active_mechanic_request', JSON.stringify(selectedJob));
                    } catch (err) {
                        console.warn('Unable to store active mechanic request:', err);
                    }
                }

                btn.disabled = true;
                btn.textContent = 'ACCEPTING...';
                window.location.href = 'accept-request.html';
            }
        });
    }

    function switchMechanicTab(tabName) {
        if (mechanicRouteNotice) mechanicRouteNotice.classList.add('hidden');

        if (mechNavPending) mechNavPending.classList.toggle('active', tabName === 'pending');
        if (mechNavActive) mechNavActive.classList.toggle('active', tabName === 'active');
        if (mechNavDone) mechNavDone.classList.toggle('active', tabName === 'done');
        if (mechNavEarnings) mechNavEarnings.classList.toggle('active', tabName === 'earnings');

        if (mechViewPending) mechViewPending.classList.toggle('hidden', tabName !== 'pending');
        if (mechViewActive) mechViewActive.classList.toggle('hidden', tabName !== 'active');
        if (mechViewDone) mechViewDone.classList.toggle('hidden', tabName !== 'done');
    }

    function applyDashboardHash() {
        const hash = (window.location.hash || '').replace('#', '').toLowerCase();
        if (hash === 'active') {
            switchMechanicTab('active');
        } else if (hash === 'done') {
            switchMechanicTab('done');
        } else {
            switchMechanicTab('pending');
        }
    }
    applyDashboardHash();
    window.addEventListener('hashchange', applyDashboardHash);

    if (mechNavPending) {
        mechNavPending.addEventListener('click', (e) => {
            e.preventDefault();
            switchMechanicTab('pending');
            renderQueues(false);
        });
    }

    if (mechNavActive) {
        mechNavActive.addEventListener('click', (e) => {
            e.preventDefault();
            window.location.href = 'navigation.html';
        });
    }

    if (mechNavDone) {
        mechNavDone.addEventListener('click', (e) => {
            e.preventDefault();
            switchMechanicTab('done');
            renderQueues(false);
        });
    }

    if (mechNavEarnings) {
        mechNavEarnings.addEventListener('click', (e) => {
            e.preventDefault();
            window.location.href = 'earnings-profile.html';
        });
    }

    window.addEventListener('storage', (e) => {
        if (!e || e.key === null || MECHANIC_REQUEST_KEYS.includes(e.key) || e.key === 'roadrelief_active_mechanic') {
            renderQueues(false);
        }
    });

    setInterval(() => {
        renderQueues(true);
    }, 5000);
}

/* ==========================================================================
   Screen MEC-03: Accept Request & Session Recording Confirmation
   ========================================================================== */

function initMechanicAcceptRequest() {
    const container = document.getElementById('acceptRequestContainer');
    if (!container) return;

    const sessionInfo = getActiveMechanicSession();
    const { mechanicKey, mechanicDisplayName, workshopDisplayName } = sessionInfo;
    initMechanicMenu(sessionInfo);

    // Wire guarded navigation tabs (Active links directly to navigation.html)
    const mechNavEarnings = document.getElementById('mechNavEarnings');
    if (mechNavEarnings) {
        mechNavEarnings.addEventListener('click', (e) => {
            e.preventDefault();
            window.location.href = 'earnings-profile.html';
        });
    }

    // Resolve candidate request dynamically (Query Param ?id=... -> roadrelief_active_mechanic_request -> storage lookup)
    const emptyState = document.getElementById('emptyAcceptRequestState');
    const activeContent = document.getElementById('activeAcceptContent');
    const customerNameEl = document.getElementById('acceptCustomerName');
    const problemTypeEl = document.getElementById('acceptProblemType');
    const distanceEl = document.getElementById('acceptDistance');
    const distanceRowEl = document.getElementById('acceptDistanceRow');
    const locationEl = document.getElementById('acceptLocation');
    const recordingCardEl = document.getElementById('acceptRecordingCard');
    const recordingBadgeTextEl = document.getElementById('acceptRecordingBadgeText');
    const recordingStatusTextEl = document.getElementById('acceptRecordingStatusText');
    const recordingNoticeTextEl = document.getElementById('acceptRecordingNoticeText');
    const rejectCandidateBtn = document.getElementById('rejectCandidateBtn');
    const acceptAndNavigateBtn = document.getElementById('acceptAndNavigateBtn');

    function isCandidateEligible(req) {
        if (!req) return false;
        const statusLower = String(req.status || '').trim().toLowerCase();
        if (['done', 'completed', 'cancelled'].includes(statusLower)) return false;

        const rejectedBy = Array.isArray(req.rejectedBy) ? req.rejectedBy : [];
        if (rejectedBy.includes(mechanicKey)) return false;

        return true;
    }

    function resolveCandidateRequest() {
        const allRequests = readAllStoredRequests();
        let queryId = '';
        try {
            if (window.location && window.location.search) {
                queryId = new URLSearchParams(window.location.search).get('id') || '';
            }
        } catch (e) {}

        // 1. Check ?id= query param
        if (queryId) {
            const byId = allRequests.find(r => r && r.id === queryId && isCandidateEligible(r));
            if (byId) return byId;
        }

        // 2. Check candidate key set by MEC-02 (roadrelief_active_mechanic_request)
        try {
            const rawActive = localStorage.getItem('roadrelief_active_mechanic_request') || sessionStorage.getItem('roadrelief_active_mechanic_request');
            if (rawActive) {
                const parsed = JSON.parse(rawActive);
                if (parsed && typeof parsed === 'object') {
                    const matched = parsed.id ? allRequests.find(r => r && r.id === String(parsed.id)) : null;
                    const candidate = matched || parsed;
                    if (isCandidateEligible(candidate)) return candidate;
                }
            }
        } catch (e) {
            console.warn('Unable to read pending request candidate:', e);
        }

        // 3. Fallback: match an awaiting/pending request in storage for this mechanic
        const pendingMatch = allRequests.find(r => {
            if (!isCandidateEligible(r)) return false;
            const st = String(r.status || '').trim().toLowerCase();
            if (st === 'pending acceptance' && (!r.acceptedByMechanicId || r.acceptedByMechanicId === mechanicKey)) {
                return true;
            }
            return (st === 'pending' || st === 'requested' || st === 'searching mechanic' || st === 'awaiting mechanic') && !r.acceptedByMechanicId;
        });

        return pendingMatch || null;
    }

    let candidateReq = null;

    function lockComplianceRecordingCard() {
        if (recordingCardEl) {
            recordingCardEl.classList.remove('is-off');
        }
        if (recordingBadgeTextEl) {
            recordingBadgeTextEl.textContent = 'COMPLIANCE';
        }
        if (recordingStatusTextEl) {
            recordingStatusTextEl.textContent = 'ON';
        }
        if (recordingNoticeTextEl) {
            const allRequests = readAllStoredRequests();
            const userRecordingState = resolveCandidateRecordingState(candidateReq, allRequests);
            recordingNoticeTextEl.textContent = userRecordingState === false
                ? 'User toggle off · Mandatory compliance recording active'
                : 'This entire job session will be recorded for dispute verification.';
        }
    }

    function renderCandidateView() {
        candidateReq = resolveCandidateRequest();

        if (!candidateReq) {
            if (emptyState) emptyState.classList.remove('hidden');
            if (activeContent) activeContent.classList.add('hidden');
            return;
        }

        if (emptyState) emptyState.classList.add('hidden');
        if (activeContent) activeContent.classList.remove('hidden');

        if (customerNameEl) {
            customerNameEl.textContent = resolveCustomerLabel(candidateReq);
        }
        if (problemTypeEl) {
            problemTypeEl.textContent = resolveProblemLabel(candidateReq);
        }

        const distLabel = resolveDistanceLabel(candidateReq);
        if (distanceRowEl && distanceEl) {
            if (distLabel) {
                distanceRowEl.classList.remove('hidden');
                distanceEl.textContent = /\baway$/i.test(distLabel) ? distLabel : `${distLabel} away`;
            } else {
                distanceRowEl.classList.add('hidden');
            }
        }

        if (locationEl) {
            locationEl.textContent = (candidateReq.location && String(candidateReq.location).trim()) || 'Not specified';
        }

        lockComplianceRecordingCard();
    }

    renderCandidateView();

    // Sync view dynamically on cross-tab storage updates or returning tab focus
    window.addEventListener('storage', (e) => {
        if (
            !e ||
            e.key === null ||
            MECHANIC_REQUEST_KEYS.includes(e.key) ||
            RECORDING_TOP_LEVEL_KEYS.includes(e.key) ||
            e.key === 'roadrelief_active_mechanic_request' ||
            e.key === 'roadrelief_active_job' ||
            e.key === 'roadRelief_draftRequest'
        ) {
            renderCandidateView();
        }
    });

    window.addEventListener('focus', renderCandidateView);
    if (document && typeof document.addEventListener === 'function') {
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) renderCandidateView();
        });
    }

    // Action Bar Left: REJECT
    if (rejectCandidateBtn) {
        rejectCandidateBtn.addEventListener('click', () => {
            if (!candidateReq) return;
            if (candidateReq.id) {
                mutateRequestInStorage(candidateReq.id, (req) => {
                    const rejected = Array.isArray(req.rejectedBy) ? req.rejectedBy.slice() : [];
                    if (!rejected.includes(mechanicKey)) {
                        rejected.push(mechanicKey);
                    }
                    req.rejectedBy = rejected;

                    // If this request was only held in Pending Acceptance by this mechanic, restore to pending for other workshops
                    if (String(req.status || '').toLowerCase() === 'pending acceptance' && req.acceptedByMechanicId === mechanicKey) {
                        req.status = 'pending';
                        delete req.acceptedByMechanicId;
                        delete req.acceptedByMechanicName;
                        delete req.acceptedAt;
                    }
                });
            }

            try {
                localStorage.removeItem('roadrelief_active_mechanic_request');
                sessionStorage.removeItem('roadrelief_active_mechanic_request');
            } catch (err) {}

            rejectCandidateBtn.disabled = true;
            rejectCandidateBtn.textContent = 'REJECTING...';
            window.location.href = 'dashboard.html';
        });
    }

    // Action Bar Right: ACCEPT AND NAVIGATE
    if (acceptAndNavigateBtn) {
        acceptAndNavigateBtn.addEventListener('click', () => {
            if (!candidateReq) return;
            const nowIso = new Date().toISOString();
            const targetWorkshop = candidateReq.workshopName || workshopDisplayName;

            let lockedJob = null;
            if (candidateReq.id) {
                lockedJob = mutateRequestInStorage(candidateReq.id, (req) => {
                    req.status = 'accepted';
                    req.acceptedByMechanicId = mechanicKey;
                    req.acceptedByMechanicName = mechanicDisplayName;
                    req.mechanic = mechanicDisplayName;
                    req.workshopName = req.workshopName || targetWorkshop;
                    req.acceptedAt = req.acceptedAt || nowIso;
                    req.recordingEnabled = true;
                    req.recordingStartedAt = req.recordingStartedAt || nowIso;
                });
            }

            const finalActiveJob = lockedJob || {
                ...candidateReq,
                status: 'accepted',
                acceptedByMechanicId: mechanicKey,
                acceptedByMechanicName: mechanicDisplayName,
                mechanic: mechanicDisplayName,
                workshopName: targetWorkshop,
                acceptedAt: candidateReq.acceptedAt || nowIso,
                recordingEnabled: true,
                recordingStartedAt: candidateReq.recordingStartedAt || nowIso
            };

            try {
                localStorage.setItem('roadrelief_active_job', JSON.stringify(finalActiveJob));
                sessionStorage.setItem('roadrelief_active_job', JSON.stringify(finalActiveJob));
                localStorage.setItem('roadrelief_active_mechanic_request', JSON.stringify(finalActiveJob));
                sessionStorage.setItem('roadrelief_active_mechanic_request', JSON.stringify(finalActiveJob));
                localStorage.setItem('roadRelief_sessionRecording', 'true');
                sessionStorage.setItem('roadRelief_sessionRecording', 'true');
            } catch (err) {
                console.warn('Unable to persist accepted job:', err);
            }

            acceptAndNavigateBtn.disabled = true;
            acceptAndNavigateBtn.innerHTML = '<span>STARTING NAVIGATION...</span>';
            showMechanicToast('Job accepted. Safety recording locked ON.');

            window.location.href = 'navigation.html';
        });
    }
}

/* ==========================================================================
   Screen MEC-04: Active Turn-by-Turn Navigation Logic
   ========================================================================== */

function initMechanicNavigation() {
    const container = document.getElementById('mechanicNavigationContainer');
    if (!container) return;

    const sessionInfo = getActiveMechanicSession();
    const { mechanicKey } = sessionInfo;
    initMechanicMenu(sessionInfo);

    // Wire guarded Earnings tab
    const mechNavEarnings = document.getElementById('mechNavEarnings');
    if (mechNavEarnings) {
        mechNavEarnings.addEventListener('click', (e) => {
            e.preventDefault();
            window.location.href = 'earnings-profile.html';
        });
    }

    // DOM Elements
    const emptyState = document.getElementById('emptyNavigationState');
    const activeContent = document.getElementById('activeNavigationContent');
    const navCustomerName = document.getElementById('navCustomerName');
    const navJobIdBadge = document.getElementById('navJobIdBadge');
    const navLiveChipText = document.getElementById('navLiveChipText');
    const navExternalMapsLink = document.getElementById('navExternalMapsLink');
    const mechNavRoutePath = document.getElementById('mechNavRoutePath');
    const mechNavPin = document.getElementById('mechNavPin');
    const navMechanicStepLabel = document.getElementById('navMechanicStepLabel');
    const navExactLocation = document.getElementById('navExactLocation');
    const navTurnDirection = document.getElementById('navTurnDirection');
    const navIssueChip = document.getElementById('navIssueChip');
    const navEtaDisplay = document.getElementById('navEtaDisplay');
    const navDistanceDisplay = document.getElementById('navDistanceDisplay');
    const arrivedCompleteJobBtn = document.getElementById('arrivedCompleteJobBtn');

    const navRecordingCard = document.getElementById('navRecordingCard');
    const navRecordingBadgeLabel = document.getElementById('navRecordingBadgeLabel');
    const navRecordingStatePill = document.getElementById('navRecordingStatePill');
    const navRecordingSubtext = document.getElementById('navRecordingSubtext');

    const navCallStatusBanner = document.getElementById('navCallStatusBanner');
    const navCallStatusText = document.getElementById('navCallStatusText');
    const cancelActiveJobBtn = document.getElementById('cancelActiveJobBtn');
    const callCustomerBtn = document.getElementById('callCustomerBtn');

    const cancelJobModal = document.getElementById('cancelJobModal');
    const closeCancelModalBtn = document.getElementById('closeCancelModalBtn');
    const keepNavigatingBtn = document.getElementById('keepNavigatingBtn');
    const confirmCancelJobBtn = document.getElementById('confirmCancelJobBtn');

    const ACTIVE_JOB_STATUSES = ['accepted', 'en_route', 'en route', 'in progress', 'in_progress', 'arrived'];

    function isAcceptedActiveStatus(statusVal) {
        return ACTIVE_JOB_STATUSES.includes(String(statusVal || '').trim().toLowerCase());
    }

    function findAcceptedActiveJob() {
        const allRequests = readAllStoredRequests();

        // 1. Check roadrelief_active_job in localStorage / sessionStorage
        try {
            const rawActiveJob = localStorage.getItem('roadrelief_active_job') || sessionStorage.getItem('roadrelief_active_job');
            if (rawActiveJob) {
                const parsed = JSON.parse(rawActiveJob);
                if (parsed && typeof parsed === 'object') {
                    const freshMatch = parsed.id ? allRequests.find(r => r && r.id === String(parsed.id)) : null;
                    const resolved = freshMatch || parsed;
                    if (isAcceptedActiveStatus(resolved.status)) {
                        return { job: resolved, allRequests };
                    }
                }
            }
        } catch (e) {
            console.warn('Unable to read roadrelief_active_job:', e);
        }

        // 2. Fallback: look for an accepted/en_route job in requests assigned to this mechanic or open active
        const matchedReq = allRequests.find(r => {
            if (!r || !isAcceptedActiveStatus(r.status)) return false;
            return !r.acceptedByMechanicId || r.acceptedByMechanicId === mechanicKey;
        });

        return matchedReq ? { job: matchedReq, allRequests } : { job: null, allRequests };
    }

    let currentJob = null;
    let routeStep = 0;
    let routeTimerId = null;

    function parseNumericKm(job) {
        if (!job) return NaN;
        const rawDist = job.distance ?? (job.workshop && job.workshop.distance);
        if (rawDist === undefined || rawDist === null || rawDist === '') return NaN;
        const num = parseFloat(String(rawDist));
        return (!isNaN(num) && num >= 0) ? num : NaN;
    }

    function deriveTurnInstruction(locationText, arrived) {
        if (arrived) return 'ARRIVED AT CUSTOMER LOCATION';
        const loc = (locationText || '').trim();
        if (!loc || loc.toLowerCase() === 'not specified' || loc.toLowerCase() === 'not set') {
            return 'PROCEED VIA LIVE GPS TO CUSTOMER PIN';
        }
        return `HEAD TOWARDS ${loc.toUpperCase()}`;
    }

    function updateRouteAndEtaUI() {
        if (!currentJob) return;

        const isArrived = String(currentJob.status || '').trim().toLowerCase() === 'arrived';
        const waypoints = [
            { left: '66%', top: '30%', dashOffset: 70, label: 'DISPATCHED' },
            { left: '56%', top: '37%', dashOffset: 54, label: 'EN ROUTE' },
            { left: '46%', top: '45%', dashOffset: 38, label: 'APPROACHING' },
            { left: '36%', top: '54%', dashOffset: 22, label: 'NEARBY' },
            { left: '24%', top: '66%', dashOffset: 0, label: 'ARRIVED' }
        ];

        const idx = isArrived ? 4 : Math.min(routeStep, 3);
        const point = waypoints[idx];

        if (mechNavPin) {
            mechNavPin.style.left = point.left;
            mechNavPin.style.top = point.top;
        }
        if (mechNavRoutePath) {
            mechNavRoutePath.setAttribute('stroke-dashoffset', String(point.dashOffset));
        }
        if (navMechanicStepLabel) {
            navMechanicStepLabel.textContent = point.label;
        }
        if (navLiveChipText) {
            navLiveChipText.textContent = isArrived ? 'ARRIVED AT SCENE' : 'EN ROUTE TO CUSTOMER';
        }

        const locStr = (currentJob.location && String(currentJob.location).trim()) || '';
        if (navTurnDirection) {
            navTurnDirection.textContent = deriveTurnInstruction(locStr, isArrived);
        }

        const baseKm = parseNumericKm(currentJob);
        const storedEta = Number(currentJob.etaMinutes || currentJob.eta);
        const baseEta = (!isNaN(storedEta) && storedEta > 0)
            ? storedEta
            : (!isNaN(baseKm) && baseKm > 0 ? Math.max(2, Math.round(baseKm * 4)) : null);

        if (isArrived) {
            if (navEtaDisplay) navEtaDisplay.textContent = 'ARRIVED';
            if (navDistanceDisplay) {
                navDistanceDisplay.textContent = 'Distance remaining: 0.0 KM';
            }
            if (arrivedCompleteJobBtn) {
                arrivedCompleteJobBtn.textContent = 'COMPLETE JOB (NEXT STEP)';
            }
            return;
        }

        if (baseEta !== null) {
            const remMins = Math.max(1, Math.round(baseEta * (1 - idx * 0.22)));
            if (navEtaDisplay) navEtaDisplay.textContent = `${remMins} ${remMins === 1 ? 'MIN' : 'MINS'}`;
        } else {
            if (navEtaDisplay) navEtaDisplay.textContent = 'EN ROUTE';
        }

        if (navDistanceDisplay) {
            if (!isNaN(baseKm)) {
                const remKm = Math.max(0.1, baseKm * (1 - idx * 0.22)).toFixed(1);
                navDistanceDisplay.textContent = `Distance remaining: ${remKm} KM`;
            } else {
                navDistanceDisplay.textContent = 'Distance remaining: Live GPS tracking';
            }
        }
    }

    function renderNavigationScreen() {
        const { job } = findAcceptedActiveJob();
        currentJob = job;

        if (!currentJob) {
            if (emptyState) emptyState.classList.remove('hidden');
            if (activeContent) activeContent.classList.add('hidden');
            if (routeTimerId) {
                clearInterval(routeTimerId);
                routeTimerId = null;
            }
            return;
        }

        if (emptyState) emptyState.classList.add('hidden');
        if (activeContent) activeContent.classList.remove('hidden');

        if (navCustomerName) {
            navCustomerName.textContent = resolveCustomerLabel(currentJob).toUpperCase();
        }
        if (navJobIdBadge) {
            const idStr = String(currentJob.id || 'ACTIVE');
            navJobIdBadge.textContent = idStr.startsWith('#') ? idStr : `#${idStr}`;
        }
        if (navIssueChip) {
            navIssueChip.textContent = resolveProblemLabel(currentJob);
        }

        // Exact location pin & optional GPS coordinates link
        const rawLoc = (currentJob.location && String(currentJob.location).trim()) || '';
        const coords = currentJob.coords;
        let pinDisplay = rawLoc;
        if (coords && typeof coords.lat === 'number' && typeof coords.lng === 'number') {
            const coordStr = `${coords.lat.toFixed(5)}° N, ${coords.lng.toFixed(5)}° E`;
            pinDisplay = rawLoc ? `${rawLoc} (${coordStr})` : coordStr;
        }
        if (navExactLocation) {
            navExactLocation.textContent = pinDisplay || 'Location not specified';
        }

        if (navExternalMapsLink) {
            if (coords && typeof coords.lat === 'number' && typeof coords.lng === 'number') {
                navExternalMapsLink.href = `https://www.google.com/maps/dir/?api=1&destination=${coords.lat},${coords.lng}`;
                navExternalMapsLink.classList.remove('hidden');
            } else if (rawLoc && rawLoc.toLowerCase() !== 'not set') {
                navExternalMapsLink.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(rawLoc)}`;
                navExternalMapsLink.classList.remove('hidden');
            } else {
                navExternalMapsLink.classList.add('hidden');
            }
        }

        // Recording Status Card (Locked to ON for mandatory mechanic compliance)
        if (navRecordingCard) {
            navRecordingCard.classList.remove('is-off');
        }
        if (navRecordingBadgeLabel) {
            navRecordingBadgeLabel.textContent = 'COMPLIANCE';
        }
        if (navRecordingStatePill) {
            navRecordingStatePill.textContent = 'ON';
        }
        if (navRecordingSubtext) {
            navRecordingSubtext.textContent = 'Live upload in progress';
        }

        updateRouteAndEtaUI();
    }

    renderNavigationScreen();

    if (currentJob && String(currentJob.status || '').toLowerCase() !== 'arrived') {
        routeTimerId = setInterval(() => {
            if (!currentJob || String(currentJob.status || '').toLowerCase() === 'arrived') return;
            if (routeStep < 3) {
                routeStep += 1;
                updateRouteAndEtaUI();
            }
        }, 7000);
    }

    // ARRIVED / COMPLETE JOB trigger (prepares MEC-05 transition)
    if (arrivedCompleteJobBtn) {
        arrivedCompleteJobBtn.addEventListener('click', () => {
            const activeJob = findAcceptedActiveJob().job;
            if (!activeJob) {
                window.location.href = 'dashboard.html';
                return;
            }
            currentJob = activeJob;

            if (routeTimerId) {
                clearInterval(routeTimerId);
                routeTimerId = null;
            }

            const arrivedAt = new Date().toISOString();
            if (currentJob.id) {
                const updated = mutateRequestInStorage(currentJob.id, (req) => {
                    req.status = 'arrived';
                    req.arrivedAt = arrivedAt;
                    req.recordingEnabled = true;
                    req.recordingLocked = true;
                });
                if (updated) currentJob = updated;
            }
            currentJob.status = 'arrived';
            currentJob.arrivedAt = arrivedAt;
            currentJob.recordingEnabled = true;
            currentJob.recordingLocked = true;

            try {
                localStorage.setItem('roadrelief_active_job', JSON.stringify(currentJob));
                sessionStorage.setItem('roadrelief_active_job', JSON.stringify(currentJob));
                localStorage.setItem('roadrelief_active_mechanic_request', JSON.stringify(currentJob));
                sessionStorage.setItem('roadrelief_active_mechanic_request', JSON.stringify(currentJob));
                localStorage.setItem('roadRelief_sessionRecording', 'true');
                sessionStorage.setItem('roadRelief_sessionRecording', 'true');
            } catch (err) {}

            updateRouteAndEtaUI();
            window.location.href = 'complete-job.html';
        });
    }

    // CALL USER Action (Dynamic phone lookup; zero dummy numbers)
    if (callCustomerBtn) {
        callCustomerBtn.addEventListener('click', () => {
            if (!currentJob) return;

            const customerName = resolveCustomerLabel(currentJob);
            const rawPhone = (
                currentJob.userPhone ||
                currentJob.customerPhone ||
                currentJob.phone ||
                currentJob.contactPhone ||
                ''
            ).trim();

            if (navCallStatusBanner && navCallStatusText) {
                navCallStatusBanner.classList.remove('hidden');
                if (rawPhone) {
                    navCallStatusText.textContent = `Calling ${customerName} at ${rawPhone}...`;
                } else {
                    navCallStatusText.textContent = `Phone number was not provided on ${customerName}'s request.`;
                }
            }

            if (rawPhone) {
                showMechanicToast(`Calling ${customerName} (${rawPhone})...`);
                window.location.href = `tel:${rawPhone.replace(/\s+/g, '')}`;
            } else {
                showMechanicToast('Customer phone number not available on this job.');
            }
        });
    }

    // CANCEL JOB Action & Confirmation Modal
    function openCancelModal() {
        if (!currentJob || !cancelJobModal) return;
        cancelJobModal.classList.remove('hidden');
    }

    function closeCancelModal() {
        if (cancelJobModal) cancelJobModal.classList.add('hidden');
    }

    if (cancelActiveJobBtn) {
        cancelActiveJobBtn.addEventListener('click', openCancelModal);
    }
    if (closeCancelModalBtn) {
        closeCancelModalBtn.addEventListener('click', closeCancelModal);
    }
    if (keepNavigatingBtn) {
        keepNavigatingBtn.addEventListener('click', closeCancelModal);
    }
    if (cancelJobModal) {
        cancelJobModal.addEventListener('click', (e) => {
            if (e.target === cancelJobModal) closeCancelModal();
        });
        document.addEventListener('keydown', (e) => {
            if (e && e.key === 'Escape' && !cancelJobModal.classList.contains('hidden')) {
                closeCancelModal();
            }
        });
    }

    if (confirmCancelJobBtn) {
        confirmCancelJobBtn.addEventListener('click', () => {
            if (!currentJob) return;

            if (routeTimerId) {
                clearInterval(routeTimerId);
                routeTimerId = null;
            }

            const cancelledAt = new Date().toISOString();
            if (currentJob.id) {
                mutateRequestInStorage(currentJob.id, (req) => {
                    req.status = 'cancelled';
                    req.cancelledAt = cancelledAt;
                    req.cancelledBy = mechanicKey;
                });
            }

            try {
                localStorage.removeItem('roadrelief_active_job');
                sessionStorage.removeItem('roadrelief_active_job');
                localStorage.removeItem('roadrelief_active_mechanic_request');
                sessionStorage.removeItem('roadrelief_active_mechanic_request');
            } catch (err) {
                console.warn('Unable to clear active job lock:', err);
            }

            closeCancelModal();
            showMechanicToast('Job cancelled. Returning to Pending Requests...');
            window.location.href = 'dashboard.html';
        });
    }

    // Real-time cross-tab sync (e.g. recording toggled or cancelled in User Portal)
    window.addEventListener('storage', (e) => {
        if (
            !e ||
            e.key === null ||
            MECHANIC_REQUEST_KEYS.includes(e.key) ||
            RECORDING_TOP_LEVEL_KEYS.includes(e.key) ||
            e.key === 'roadrelief_active_job'
        ) {
            renderNavigationScreen();
        }
    });

    window.addEventListener('focus', renderNavigationScreen);
}

/* ==========================================================================
   Screen MEC-06: Mechanic Earnings & Profile
   ========================================================================== */

function initMechanicEarningsProfile() {
    const container = document.getElementById('mechanicEarningsContainer');
    if (!container) return;

    const sessionInfo = getActiveMechanicSession();
    initMechanicMenu(sessionInfo);

    const unauthenticated = document.getElementById('earningsUnauthenticated');
    const earningsContent = document.getElementById('earningsContent');

    function parseAmount(job) {
        if (!job) return 0;
        const candidates = [
            job.finalAmount,
            job.amount,
            job.paymentAmount,
            job.estimatedAmount,
            job.estimateAmount
        ];
        for (const candidate of candidates) {
            if (candidate === undefined || candidate === null || candidate === '') continue;
            const match = String(candidate).match(/([0-9][0-9,]*(?:\.[0-9]+)?)/);
            if (match) {
                const value = Number(match[1].replace(/,/g, ''));
                if (Number.isFinite(value) && value > 0) return value;
            }
        }
        return 0;
    }

    function formatPkr(amount) {
        return `${new Intl.NumberFormat('en-PK', {
            maximumFractionDigits: 2,
            minimumFractionDigits: 0
        }).format(amount)} PKR`;
    }

    function belongsToMechanic(job) {
        if (!sessionInfo.activeMechanic) return false;
        const ownerId = job.acceptedByMechanicId || job.mechanicId || job.mechanicKey;
        if (ownerId) return String(ownerId) === String(sessionInfo.mechanicKey);
        const jobMechanic = job.acceptedByMechanicName || job.mechanic;
        if (jobMechanic) return String(jobMechanic).trim().toLowerCase() === String(sessionInfo.mechanicDisplayName).trim().toLowerCase();
        const jobWorkshop = job.workshopName;
        if (jobWorkshop) return String(jobWorkshop).trim().toLowerCase() === String(sessionInfo.workshopDisplayName).trim().toLowerCase();
        return false;
    }

    function readCompletedJobs() {
        const combined = [];
        const seen = new Set();

        const keys = ['roadrelief_completed_jobs', 'roadrelief_mechanic_completed_jobs'];
        keys.forEach((key) => {
            try {
                const parsed = JSON.parse(localStorage.getItem(key) || '[]');
                if (Array.isArray(parsed)) parsed.forEach((job) => combined.push(job));
            } catch (err) {}
        });

        MECHANIC_REQUEST_KEYS.forEach((key) => {
            try {
                const parsed = JSON.parse(localStorage.getItem(key) || '[]');
                if (Array.isArray(parsed)) {
                    parsed.forEach((job) => {
                        const status = String(job && job.status || '').trim().toLowerCase();
                        if (status === 'done' || status === 'completed') combined.push(job);
                    });
                }
            } catch (err) {}
        });

        return combined.filter((job) => {
            if (!job || typeof job !== 'object') return false;
            const status = String(job.status || '').trim().toLowerCase();
            if (status && status !== 'done' && status !== 'completed') return false;
            if (!belongsToMechanic(job)) return false;
            const id = job.id ? String(job.id) : '';
            const dedupeKey = id || `${job.completedAt || ''}_${parseAmount(job)}_${job.paymentMethod || ''}`;
            if (seen.has(dedupeKey)) return false;
            seen.add(dedupeKey);
            return true;
        });
    }

    function resolveRegisteredProfile() {
        const active = sessionInfo.activeMechanic || {};
        let profile = { ...active };
        const cnic = normalizeCnic(active.cnic);
        try {
            const mechanics = JSON.parse(localStorage.getItem('roadrelief_mechanics') || '[]');
            if (Array.isArray(mechanics)) {
                const match = mechanics.find((item) =>
                    item &&
                    (normalizeCnic(item.cnic) === cnic ||
                     item.id && active.id && String(item.id) === String(active.id))
                );
                if (match) profile = { ...match, ...active };
            }
        } catch (err) {}
        return profile;
    }

    function renderProfile() {
        const profile = resolveRegisteredProfile();
        const active = sessionInfo.activeMechanic;
        document.getElementById('profileWorkshop').textContent =
            profile.workshopName || profile.workshop || (active && active.workshopName) || 'Not available';
        document.getElementById('profileMechanic').textContent =
            profile.mechanicName || profile.name || (active && (active.mechanicName || active.name)) || 'Not available';
        document.getElementById('profileCnic').textContent =
            profile.cnic ? formatCnicValue(profile.cnic) : 'Not available';
        document.getElementById('profilePhone').textContent =
            profile.phone || profile.phoneNumber || 'Not provided';
        document.getElementById('profileAddress').textContent =
            profile.address || profile.workshopAddress || 'Not provided';
    }

    function renderEarnings() {
        if (!sessionInfo.activeMechanic) {
            if (unauthenticated) unauthenticated.classList.remove('hidden');
            if (earningsContent) earningsContent.classList.add('hidden');
            return;
        }

        if (unauthenticated) unauthenticated.classList.add('hidden');
        if (earningsContent) earningsContent.classList.remove('hidden');
        renderProfile();

        const jobs = readCompletedJobs().sort((a, b) =>
            new Date(b.completedAt || b.completedDate || b.updatedAt || 0).getTime() -
            new Date(a.completedAt || a.completedDate || a.updatedAt || 0).getTime()
        );

        let total = 0;
        let cashTotal = 0;
        let onlineTotal = 0;

        jobs.forEach((job) => {
            const amount = parseAmount(job);
            total += amount;
            const method = String(job.paymentMethod || job.payment_method || '').trim().toUpperCase();
            if (method === 'CASH') cashTotal += amount;
            if (method === 'ONLINE') onlineTotal += amount;
        });

        document.getElementById('earningsTotal').textContent = formatPkr(total);
        document.getElementById('earningsJobsCount').textContent = String(jobs.length);
        document.getElementById('earningsCashTotal').textContent = formatPkr(cashTotal);
        document.getElementById('earningsOnlineTotal').textContent = formatPkr(onlineTotal);
        document.getElementById('historyCountBadge').textContent =
            `${jobs.length} ${jobs.length === 1 ? 'Completed' : 'Completed'}`;

        const body = document.getElementById('earningsHistoryBody');
        const emptyState = document.getElementById('earningsEmptyState');
        if (!body) return;

        if (jobs.length === 0) {
            body.innerHTML = '';
            if (emptyState) emptyState.classList.remove('hidden');
            return;
        }
        if (emptyState) emptyState.classList.add('hidden');

        body.innerHTML = jobs.map((job) => {
            const jobId = escapeMechanicHtml(job.id || '--');
            const issue = escapeMechanicHtml(resolveProblemLabel(job));
            const method = String(job.paymentMethod || job.payment_method || '--').trim().toUpperCase();
            const amount = parseAmount(job);
            const dateRaw = job.completedAt || job.completedDate || job.updatedAt;
            let dateText = '--';
            if (dateRaw) {
                const date = new Date(dateRaw);
                if (!isNaN(date.getTime())) {
                    dateText = date.toLocaleString('en-PK', {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                    });
                }
            }
            return `
                <tr>
                    <td>#${jobId}</td>
                    <td>${issue}</td>
                    <td><span class="earnings-payment-chip">${escapeMechanicHtml(method || '--')}</span></td>
                    <td>${escapeMechanicHtml(formatPkr(amount))}</td>
                    <td>${escapeMechanicHtml(dateText)}</td>
                </tr>
            `;
        }).join('');
    }

    renderEarnings();
    window.addEventListener('storage', (e) => {
        if (
            !e ||
            e.key === null ||
            e.key === 'roadrelief_active_mechanic' ||
            e.key === 'roadrelief_completed_jobs' ||
            e.key === 'roadrelief_mechanic_completed_jobs' ||
            MECHANIC_REQUEST_KEYS.includes(e.key)
        ) {
            renderEarnings();
        }
    });
    window.addEventListener('focus', renderEarnings);
}

/* ==========================================================================
   Screen MEC-05: Mark Active Job Complete
   ========================================================================== */

function initMechanicCompleteJob() {
    const container = document.getElementById('mechanicCompleteContainer');
    if (!container) return;

    const sessionInfo = getActiveMechanicSession();
    const { mechanicKey, mechanicDisplayName, workshopDisplayName } = sessionInfo;
    initMechanicMenu(sessionInfo);

    const mechNavEarnings = document.getElementById('mechNavEarnings');
    if (mechNavEarnings) {
        mechNavEarnings.addEventListener('click', (e) => {
            e.preventDefault();
            window.location.href = 'earnings-profile.html';
        });
    }

    const emptyState = document.getElementById('emptyCompleteJobState');
    const activeContent = document.getElementById('activeCompleteJobContent');
    const customerNameEl = document.getElementById('completeCustomerName');
    const jobIdEl = document.getElementById('completeJobId');
    const form = document.getElementById('completeJobForm');
    const amountInput = document.getElementById('finalServiceAmount');
    const amountValidation = document.getElementById('amountValidation');
    const resolutionInput = document.getElementById('issueResolved');
    const resolutionValidation = document.getElementById('resolutionValidation');

    const ACTIVE_STATUSES = ['accepted', 'en_route', 'en route', 'in progress', 'in_progress', 'arrived'];

    function isActiveStatus(statusValue) {
        return ACTIVE_STATUSES.includes(String(statusValue || '').trim().toLowerCase());
    }

    function findActiveJob() {
        const allRequests = readAllStoredRequests();

        try {
            const rawActive = localStorage.getItem('roadrelief_active_job') || sessionStorage.getItem('roadrelief_active_job');
            if (rawActive) {
                const parsed = JSON.parse(rawActive);
                if (parsed && typeof parsed === 'object') {
                    const freshMatch = parsed.id ? allRequests.find(r => r && r.id === String(parsed.id)) : null;
                    const resolved = freshMatch || parsed;
                    if (ACTIVE_STATUSES.includes(String(resolved.status || '').trim().toLowerCase())) {
                        return { job: resolved, allRequests };
                    }
                }
            }
        } catch (err) {
            console.warn('Unable to read complete-job active lock:', err);
        }

        try {
            const rawCandidate = localStorage.getItem('roadrelief_active_mechanic_request') ||
                                 sessionStorage.getItem('roadrelief_active_mechanic_request');
            if (rawCandidate) {
                const parsed = JSON.parse(rawCandidate);
                if (parsed && typeof parsed === 'object') {
                    const freshMatch = parsed.id ? allRequests.find(r => r && r.id === String(parsed.id)) : null;
                    const resolved = freshMatch || parsed;
                    if (ACTIVE_STATUSES.includes(String(resolved.status || '').trim().toLowerCase())) {
                        return { job: resolved, allRequests };
                    }
                }
            }
        } catch (err) {
            console.warn('Unable to read complete-job candidate:', err);
        }

        const matched = allRequests.find(r =>
            r &&
            ACTIVE_STATUSES.includes(String(r.status || '').trim().toLowerCase())
        );
        return matched ? { job: matched, allRequests } : { job: null, allRequests };
    }

    function parsePositiveAmount(job) {
        if (!job) return null;
        const candidates = [
            job.finalAmount,
            job.estimatedAmount,
            job.estimateAmount,
            job.amount,
            job.estCharge,
            job.estimate,
            job.workshop && job.workshop.estCharge,
            job.workshop && job.workshop.estimatedCharge,
            job.workshop && job.workshop.estimatedAmount
        ];

        for (let i = 0; i < candidates.length; i++) {
            if (candidates[i] === undefined || candidates[i] === null || candidates[i] === '') continue;
            const matches = String(candidates[i]).match(/([0-9][0-9,]*(?:\.[0-9]+)?)/);
            if (!matches) continue;
            const parsed = Number(matches[1].replace(/,/g, ''));
            if (parsed > 0) return parsed;
        }
        return null;
    }

    let currentJob = null;

    function renderCompleteScreen() {
        const result = findActiveJob();
        currentJob = result.job;

        if (!currentJob) {
            if (emptyState) emptyState.classList.remove('hidden');
            if (activeContent) activeContent.classList.add('hidden');
            return;
        }

        if (emptyState) emptyState.classList.add('hidden');
        if (activeContent) activeContent.classList.remove('hidden');

        if (customerNameEl) customerNameEl.textContent = resolveCustomerLabel(currentJob);
        if (jobIdEl) jobIdEl.textContent = currentJob.id || '--';

        if (amountInput && amountInput.value === '') {
            const storedAmount = parsePositiveAmount(currentJob);
            if (storedAmount !== null) amountInput.value = String(storedAmount);
        }

        const storedMethod = String(
            currentJob.paymentMethod ||
            currentJob.payment_method ||
            ''
        ).trim().toUpperCase();
        if (storedMethod === 'ONLINE') {
            const online = document.getElementById('paymentOnline');
            if (online) online.checked = true;
        } else if (storedMethod === 'CASH') {
            const cash = document.getElementById('paymentCash');
            if (cash) cash.checked = true;
        }
    }

    renderCompleteScreen();

    if (amountInput) {
        amountInput.addEventListener('input', () => {
            if (amountValidation) amountValidation.classList.add('hidden');
            amountInput.classList.remove('input-error');
        });
    }
    if (resolutionInput) {
        resolutionInput.addEventListener('change', () => {
            if (resolutionValidation) resolutionValidation.classList.add('hidden');
        });
    }

    if (form) {
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            if (!currentJob) return;

            const amount = Number(amountInput ? amountInput.value : 0);
            const amountValid = Number.isFinite(amount) && amount > 0;
            if (!amountValid) {
                if (amountValidation) amountValidation.classList.remove('hidden');
                if (amountInput) {
                    amountInput.classList.add('input-error');
                    amountInput.focus();
                }
                return;
            }
            if (amountValidation) amountValidation.classList.add('hidden');
            if (amountInput) amountInput.classList.remove('input-error');

            if (!resolutionInput || !resolutionInput.checked) {
                if (resolutionValidation) resolutionValidation.classList.remove('hidden');
                if (resolutionInput) resolutionInput.focus();
                return;
            }
            if (resolutionValidation) resolutionValidation.classList.add('hidden');

            const selectedMethod = form.querySelector('input[name="paymentMethod"]:checked');
            const paymentMethod = selectedMethod ? selectedMethod.value : '';
            if (!paymentMethod) {
                showMechanicToast('Select a payment method before completing the job.');
                const cash = document.getElementById('paymentCash');
                if (cash) cash.focus();
                return;
            }
            const completedAt = new Date().toISOString();

            const completedJob = {
                ...currentJob,
                status: 'completed',
                finalAmount: amount,
                paymentMethod: paymentMethod,
                issueResolved: true,
                completedAt: completedAt,
                mechanicId: mechanicKey,
                mechanicKey: mechanicKey,
                acceptedByMechanicId: mechanicKey,
                acceptedByMechanicName: mechanicDisplayName,
                mechanic: mechanicDisplayName,
                workshopName: currentJob.workshopName || workshopDisplayName,
                recordingEnabled: true,
                recordingLocked: true
            };

            if (currentJob.id) {
                mutateRequestInStorage(currentJob.id, (req) => {
                    req.status = 'completed';
                    req.finalAmount = amount;
                    req.paymentMethod = paymentMethod;
                    req.issueResolved = true;
                    req.completedAt = completedAt;
                    req.mechanicId = mechanicKey;
                    req.mechanicKey = mechanicKey;
                    req.acceptedByMechanicId = mechanicKey;
                    req.acceptedByMechanicName = mechanicDisplayName;
                    req.mechanic = mechanicDisplayName;
                    req.workshopName = req.workshopName || workshopDisplayName;
                    req.recordingEnabled = true;
                    req.recordingLocked = true;
                });
            }

            try {
                localStorage.setItem('roadrelief_active_mechanic_request', JSON.stringify(completedJob));
                sessionStorage.setItem('roadrelief_active_mechanic_request', JSON.stringify(completedJob));

                const completedLogKeys = ['roadrelief_completed_jobs', 'roadrelief_mechanic_completed_jobs'];
                completedLogKeys.forEach((key) => {
                    let log = [];
                    try {
                        const parsed = JSON.parse(localStorage.getItem(key) || '[]');
                        if (Array.isArray(parsed)) log = parsed;
                    } catch (err) {}
                    const withoutDuplicate = log.filter(entry => entry && entry.id !== completedJob.id);
                    localStorage.setItem(key, JSON.stringify([completedJob, ...withoutDuplicate]));
                });

                localStorage.removeItem('roadrelief_active_job');
                sessionStorage.removeItem('roadrelief_active_job');
            } catch (err) {
                console.warn('Unable to persist completed job:', err);
            }

            const markCompleteBtn = document.getElementById('markCompleteBtn');
            if (markCompleteBtn) {
                markCompleteBtn.disabled = true;
                markCompleteBtn.innerHTML = '<span>JOB COMPLETED</span>';
            }
            showMechanicToast('Job completed and moved to Done.');
            window.location.href = 'dashboard.html#done';
        });
    }

    window.addEventListener('storage', (e) => {
        if (
            !e ||
            e.key === null ||
            MECHANIC_REQUEST_KEYS.includes(e.key) ||
            e.key === 'roadrelief_active_job' ||
            e.key === 'roadrelief_active_mechanic_request'
        ) {
            renderCompleteScreen();
        }
    });
    window.addEventListener('focus', renderCompleteScreen);
}
