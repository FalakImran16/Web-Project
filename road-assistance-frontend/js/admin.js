const ADMIN_SESSION_KEY = 'roadrelief_admin_session';

const ADMIN_RECORDS_KEY = 'roadrelief_admins';
const ADMIN_SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password.';
const ADMIN_REQUEST_KEYS = ['roadrelief_requests', 'roadRelief_requests', 'roadrelief_bookings'];
const ADMIN_MECHANIC_KEYS = ['roadrelief_mechanics'];
const ADMIN_WORKSHOP_KEYS = ['roadrelief_workshops', 'roadRelief_workshops'];
const ADMIN_RECORDING_KEYS = [
    'roadrelief_recordings',
    'roadRelief_recordings',
    'roadrelief_recording_sessions',
    'roadRelief_recording_sessions',
    'roadrelief_sessionRecording',
    'roadRelief_sessionRecording'
];
const ADMIN_RECORDING_ACCESS_LOGS_KEY = 'roadrelief_recording_access_logs';
const ADMIN_BADGE_RULES_KEY = 'roadrelief_badge_rules';

const IS_LOCAL_ADMIN_HOST =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
const ADMIN_API_BASE = IS_LOCAL_ADMIN_HOST
    ? '/Web-Project/road-assistance-backend/admin/api'
    : 'https://web-project-73n7.onrender.com/admin/api';

async function adminApi(endpoint, options = {}) {
  const res = await fetch(`${ADMIN_API_BASE}/${endpoint}`, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !endpoint.startsWith('login.php')) {
    window.location.href = 'login.html';
    throw new Error('Unauthorized');
  }
  return { status: res.status, data };
}

function isAdminLoginRoute() {
    return /\/admin\/login\.html$/i.test(window.location.pathname);
}

function readAdminSession() {
    let rawSession;
    try {
        rawSession = localStorage.getItem(ADMIN_SESSION_KEY);
    } catch (error) {
        console.warn('Unable to read the admin session from localStorage:', error);
        return null;
    }
    if (!rawSession) return null;

    let session;
    try {
        session = JSON.parse(rawSession);
    } catch (error) {
        console.warn('Unable to parse the stored admin session:', error);
        return null;
    }

    if (
        !session ||
        session.authenticated !== true ||
        session.role !== 'admin' ||
        !Number.isFinite(session.expiresAt) ||
        session.expiresAt <= Date.now()
    ) {
        return null;
    }
    return session;
}

function isLocalDevelopmentEnvironment() {
    return ['localhost', '127.0.0.1'].includes(window.location.hostname) ||
        window.location.protocol === 'file:';
}

function normalizeAdminEmail(email) {
    return String(email || '').trim().toLowerCase();
}

function readLocalAdminRecords() {
    const rawRecords = localStorage.getItem(ADMIN_RECORDS_KEY);
    if (!rawRecords) return [];

    const parsedRecords = JSON.parse(rawRecords);
    if (Array.isArray(parsedRecords)) return parsedRecords;
    if (parsedRecords && Array.isArray(parsedRecords.admins)) return parsedRecords.admins;
    throw new Error(`Stored ${ADMIN_RECORDS_KEY} value is not an admin record list.`);
}

function findLocalAdminSession(email, password) {
    if (!isLocalDevelopmentEnvironment()) return null;

    let admins;
    try {
        admins = readLocalAdminRecords();
    } catch (error) {
        console.warn('Unable to read local admin records:', error);
        return null;
    }

    const normalizedEmail = normalizeAdminEmail(email);
    const matchingAdmin = admins.find((admin) => {
        if (!admin || typeof admin !== 'object') return false;
        const recordRole = String(admin.role || 'admin').trim().toLowerCase();
        return recordRole === 'admin' &&
            normalizeAdminEmail(admin.email) === normalizedEmail &&
            typeof admin.password === 'string' &&
            admin.password === password;
    });

    if (!matchingAdmin) return null;
    return {
        authenticated: true,
        role: 'admin',
        email: normalizeAdminEmail(matchingAdmin.email),
        name: matchingAdmin.name || '',
        localFallback: true,
        expiresAt: Date.now() + ADMIN_SESSION_TTL_MS
    };
}

if (isLocalDevelopmentEnvironment()) {
    window.seedDevAdmin = function (email, password) {
        const normalizedEmail = normalizeAdminEmail(email);
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
            throw new TypeError('Provide a valid admin email address.');
        }
        if (typeof password !== 'string' || password.length < 8) {
            throw new TypeError('Admin password must be at least 8 characters.');
        }

        const admins = readLocalAdminRecords();
        const existingIndex = admins.findIndex((admin) =>
            admin && normalizeAdminEmail(admin.email) === normalizedEmail
        );
        const previousRecord = existingIndex >= 0 ? admins[existingIndex] : {};
        const record = {
            ...previousRecord,
            email: normalizedEmail,
            name: previousRecord.name || normalizedEmail.split('@')[0],
            password,
            role: 'admin',
            createdAt: previousRecord.createdAt || new Date().toISOString()
        };

        if (existingIndex >= 0) {
            admins[existingIndex] = record;
        } else {
            admins.push(record);
        }

        try {
            localStorage.setItem(ADMIN_RECORDS_KEY, JSON.stringify(admins));
        } catch (error) {
            console.error('Unable to save the local admin record:', error);
            throw new Error('Unable to save the local admin record.');
        }

        return 'Local admin record saved.';
    };
}

function resolveSessionExpiry(payload) {
    const sessionPayload = payload && payload.session && typeof payload.session === 'object'
        ? payload.session
        : payload;
    const rawExpiry = sessionPayload && sessionPayload.expiresAt;

    if (typeof rawExpiry === 'number' && Number.isFinite(rawExpiry)) {
        const expiry = rawExpiry < 1e12 ? rawExpiry * 1000 : rawExpiry;
        if (expiry > Date.now()) return expiry;
    } else if (typeof rawExpiry === 'string') {
        const expiry = Date.parse(rawExpiry);
        if (Number.isFinite(expiry) && expiry > Date.now()) return expiry;
    }

    return Date.now() + ADMIN_SESSION_TTL_MS;
}

function createApiSession(email, payload) {
    if (!payload || typeof payload !== 'object' || payload.success === false || payload.authenticated === false) {
        throw new Error('invalid_credentials');
    }

    const sessionPayload = payload.session && typeof payload.session === 'object'
        ? payload.session
        : payload;
    const account = payload.user && typeof payload.user === 'object' ? payload.user : {};
    const role = sessionPayload.role || account.role;
    if (role && String(role).toLowerCase() !== 'admin') {
        throw new Error('invalid_credentials');
    }
    const token = sessionPayload.accessToken || sessionPayload.token;
    const session = {
        authenticated: true,
        role: 'admin',
        email: sessionPayload.email || account.email || email,
        expiresAt: resolveSessionExpiry(payload)
    };

    if (typeof token === 'string' && token) session.token = token;
    return session;
}

async function authenticateAdmin(email, password) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const rawPassword = String(password || '');

  const { status, data } = await adminApi('login.php', {
    method: 'POST',
    body: JSON.stringify({
      email: normalizedEmail,
      password: rawPassword
    })
  });

  if (status !== 200 || !data.success) {
    throw new Error('invalid_credentials');
  }

  return {
    authenticated: true,
    role: data.role || 'admin',
    email: data.email || normalizedEmail,
    name: data.name || 'Admin',
    expiresAt: data.expiresAt || (Date.now() + ADMIN_SESSION_TTL_MS)
  };
}

function saveAdminSession(session) {
    try {
        localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(session));
    } catch (error) {
        console.error('Unable to save the admin session:', error);
        throw new Error('session_storage');
    }
}

function initializeAdminLogin() {
    const form = document.getElementById('adminLoginForm');
    if (!form) return;

    if (readAdminSession()) {
        window.location.replace('dashboard.html');
        return;
    }

    const emailInput = document.getElementById('adminEmail');
    const passwordInput = document.getElementById('adminPassword');
    const emailError = document.getElementById('adminEmailError');
    const passwordError = document.getElementById('adminPasswordError');
    const authError = document.getElementById('adminAuthError');
    const submitButton = document.getElementById('adminLoginButton');
    if (!emailInput || !passwordInput || !emailError || !passwordError || !authError || !submitButton) return;

    function setFieldError(input, errorElement, message) {
        errorElement.textContent = message;
        input.setAttribute('aria-invalid', String(Boolean(message)));
    }

    function clearAuthError() {
        authError.textContent = '';
        authError.classList.add('hidden');
    }

    emailInput.addEventListener('input', () => {
        setFieldError(emailInput, emailError, '');
        clearAuthError();
    });
    passwordInput.addEventListener('input', () => {
        setFieldError(passwordInput, passwordError, '');
        clearAuthError();
    });

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        clearAuthError();

        const email = emailInput.value.trim();
        const password = passwordInput.value;
        const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
        const validPassword = password.length >= 8;

        setFieldError(emailInput, emailError, validEmail ? '' : 'Enter a valid email address.');
        setFieldError(passwordInput, passwordError, validPassword ? '' : 'Password must be at least 8 characters.');
        if (!validEmail || !validPassword) return;

        submitButton.disabled = true;
        submitButton.textContent = 'SIGNING IN...';
        try {
            const session = await authenticateAdmin(email, password);
            saveAdminSession(session);
            window.location.assign('dashboard.html');
        } catch (error) {
            if (error.message === 'invalid_credentials') {
                authError.textContent = INVALID_CREDENTIALS_MESSAGE;
            } else if (error.message === 'session_storage') {
                authError.textContent = 'Unable to save your session. Please try again.';
            } else {
                authError.textContent = 'Sign-in is temporarily unavailable. Please try again.';
            }
            authError.classList.remove('hidden');
        } finally {
            submitButton.disabled = false;
            submitButton.textContent = 'LOGIN';
        }
    });
}

function readLocalRecords(keys) {
    const records = [];
    const failedKeys = [];

    keys.forEach((key) => {
        let rawValue;
        try {
            rawValue = localStorage.getItem(key);
        } catch (error) {
            console.warn(`Unable to read ${key} from localStorage:`, error);
            failedKeys.push(key);
            return;
        }
        if (rawValue === null) return;

        let parsedValue;
        try {
            parsedValue = JSON.parse(rawValue);
        } catch (error) {
            console.warn(`Unable to parse ${key} from localStorage:`, error);
            failedKeys.push(key);
            return;
        }

        let collection;
        if (Array.isArray(parsedValue)) {
            collection = parsedValue;
        } else if (parsedValue && typeof parsedValue === 'object') {
            const arrayProperty = ['items', 'records', 'data', 'requests', 'complaints', 'disputes', 'mechanics', 'workshops']
                .find((property) => Array.isArray(parsedValue[property]));
            if (arrayProperty) {
                collection = parsedValue[arrayProperty];
            } else {
                console.warn(`The stored value for ${key} is not a record list.`);
                failedKeys.push(key);
                return;
            }
        } else if (parsedValue === null) {
            return;
        } else {
            console.warn(`The stored value for ${key} is not a record list.`);
            failedKeys.push(key);
            return;
        }

        let invalidRecordFound = false;
        collection.forEach((record) => {
            if (record && typeof record === 'object' && !Array.isArray(record)) {
                records.push(record);
            } else {
                invalidRecordFound = true;
            }
        });
        if (invalidRecordFound) {
            console.warn(`The stored collection ${key} contains invalid records.`);
            failedKeys.push(key);
        }
    });

    return { records: deduplicateRecords(records), failedKeys };
}

function getRecordIdentity(record) {
    const id = record.id || record.requestId || record.complaintId || record.disputeId;
    if (id !== undefined && id !== null && String(id).trim()) {
        return `id:${String(id).trim()}`;
    }

    try {
        return `record:${JSON.stringify(record)}`;
    } catch (error) {
        console.warn('Unable to identify a stored admin record:', error);
        return null;
    }
}

function deduplicateRecords(records) {
    const uniqueRecords = [];
    const seen = new Set();

    records.forEach((record) => {
        const identity = getRecordIdentity(record);
        if (!identity || seen.has(identity)) return;
        seen.add(identity);
        uniqueRecords.push(record);
    });

    return uniqueRecords;
}

function readMatchingComplaintRecords(word, failedKeys) {
    let keys = [];
    try {
        for (let index = 0; index < localStorage.length; index += 1) {
            const key = localStorage.key(index);
            if (key && key.toLowerCase().includes(word)) keys.push(key);
        }
    } catch (error) {
        console.warn(`Unable to enumerate ${word} data in localStorage:`, error);
        failedKeys.push(`${word} data`);
    }
    return readLocalRecords(keys);
}

function normalizeAdminCnic(value) {
    return String(value || '').replace(/\D/g, '');
}

function formatAdminCnic(value) {
    const digits = normalizeAdminCnic(value);
    if (digits.length === 13) {
        return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
    }
    return digits;
}

function firstRecordText() {
    for (let index = 0; index < arguments.length; index += 1) {
        const value = arguments[index];
        if (typeof value === 'string' && value.trim()) return value.trim();
        if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    }
    return '';
}

function mergePendingMechanics(mechanicRecords, workshopRecords) {
    const pendingByIdentity = new Map();
    const sources = [
        { records: mechanicRecords, kind: 'mechanic' },
        { records: workshopRecords, kind: 'workshop' }
    ];

    sources.forEach((source) => {
        source.records.forEach((record) => {
            if (String(record.status || '').trim().toLowerCase() !== 'pending') return;

            const cnicDigits = normalizeAdminCnic(record.cnic || record.cnicNumber);
            const identity = cnicDigits
                ? `cnic:${cnicDigits}`
                : `record:${firstRecordText(record.id, record.workshopId) || getRecordIdentity(record)}`;
            const current = pendingByIdentity.get(identity) || {};
            const workshop = record.workshop && typeof record.workshop === 'object' ? record.workshop : {};
            const workshopName = firstRecordText(
                record.workshopName,
                typeof record.workshop === 'string' ? record.workshop : '',
                workshop.name,
                record.workshopLabel,
                source.kind === 'workshop' ? record.name : '',
                current.workshopName
            );
            const mechanicName = firstRecordText(
                record.mechanicName,
                record.mechanic,
                record.fullName,
                source.kind === 'mechanic' ? record.name : '',
                current.mechanicName
            );
            const address = firstRecordText(record.address, record.location, current.address);
            const city = firstRecordText(record.city, current.city);
            const phone = firstRecordText(record.phone, record.phoneNumber, current.phone);

            pendingByIdentity.set(identity, {
                id: firstRecordText(record.id, record.workshopId, current.id),
                cnicDigits: cnicDigits || current.cnicDigits || '',
                workshopName,
                mechanicName,
                address,
                city,
                phone
            });
        });
    });

    return Array.from(pendingByIdentity.values());
}

function isActiveAdminRequest(record) {
    const status = String(record.status || '').trim().toLowerCase();
    return [
        'active',
        'accepted',
        'en route',
        'en_route',
        'in progress',
        'in_progress',
        'arrived'
    ].includes(status);
}

function isOpenAdminComplaint(record) {
    if (record.closed === true || record.resolved === true || record.isResolved === true) return false;
    const status = String(record.status || '').trim().toLowerCase();
    return [
        'open',
        'pending',
        'new',
        'in progress',
        'in_progress',
        'pending review',
        'under review',
        'awaiting response',
        'unresolved'
    ].includes(status);
}

function getAdminDashboardData() {
    const failedKeys = [];
    const requestResult = readLocalRecords(ADMIN_REQUEST_KEYS);
    const mechanicResult = readLocalRecords(ADMIN_MECHANIC_KEYS);
    const workshopResult = readLocalRecords(ADMIN_WORKSHOP_KEYS);
    const complaintResult = readMatchingComplaintRecords('complaint', failedKeys);
    const disputeResult = readMatchingComplaintRecords('dispute', failedKeys);

    failedKeys.push(
        ...requestResult.failedKeys,
        ...mechanicResult.failedKeys,
        ...workshopResult.failedKeys,
        ...complaintResult.failedKeys,
        ...disputeResult.failedKeys
    );

    const pendingMechanics = mergePendingMechanics(mechanicResult.records, workshopResult.records);
    const dataErrors = Array.from(new Set(failedKeys));

    return {
        totalRequests: requestResult.records.length,
        activeNow: requestResult.records.filter(isActiveAdminRequest).length,
        openComplaints: mergeComplaintRecords().filter((record) => record.status === 'open').length,
        pendingMechanics,
        pendingSourceFailed: mechanicResult.failedKeys.length > 0 || workshopResult.failedKeys.length > 0,
        dataErrors
    };
}

function formatAdminCount(value) {
    return value.toLocaleString('en-US');
}

function setAdminSystemStatus(hasErrors, customMessage) {
    const status = document.getElementById('adminSystemStatus');
    const message = document.getElementById('adminSystemStatusMessage');
    if (!status || !message) return;

    status.classList.toggle('is-warning', hasErrors);
    message.textContent = customMessage || (hasErrors
        ? 'System Status: Some local data could not be read.'
        : 'System Status: All Services Operational');
}

function createPendingField(label, value, className, valueClassName) {
    const wrapper = document.createElement('div');
    wrapper.className = className;

    const heading = document.createElement('p');
    heading.className = 'admin-pending-meta';
    heading.textContent = label;

    const content = document.createElement('p');
    content.className = valueClassName;
    content.textContent = value || 'Not provided';

    wrapper.append(heading, content);
    return wrapper;
}

function renderPendingMechanics(records, sourceFailed) {
    const list = document.getElementById('pendingWorkshopList');
    const count = document.getElementById('pendingWorkshopCount');
    if (!list || !count) return;

    list.replaceChildren();
    count.textContent = `${records.length} pending`;

    if (records.length === 0) {
        const emptyState = document.createElement('li');
        emptyState.className = sourceFailed
            ? 'admin-pending-empty admin-pending-error'
            : 'admin-pending-empty';
        emptyState.textContent = sourceFailed
            ? 'Pending workshop verification data could not be read.'
            : 'No pending workshop verification requests.';
        list.append(emptyState);
        return;
    }

    records.forEach((record) => {
        const row = document.createElement('li');
        row.className = 'admin-pending-row';

        const workshop = createPendingField(
            'Workshop',
            record.workshopName,
            'admin-pending-workshop',
            'admin-pending-workshop-name'
        );
        const mechanic = document.createElement('div');
        mechanic.className = 'admin-pending-mechanic';
        mechanic.append(createPendingField('Mechanic', record.mechanicName, '', 'admin-pending-mechanic-name'));

        const contact = document.createElement('p');
        contact.className = 'admin-pending-meta';
        const cnic = formatAdminCnic(record.cnicDigits) || 'Not provided';
        const phone = record.phone || 'Not provided';
        contact.textContent = `CNIC: ${cnic} · Phone: ${phone}`;
        mechanic.append(contact);

        const location = document.createElement('div');
        location.className = 'admin-pending-location';
        const address = record.address || '';
        const city = record.city && !address.toLowerCase().includes(record.city.toLowerCase())
            ? record.city
            : '';
        const locationText = [address, city].filter(Boolean).join(' · ');
        location.append(createPendingField('City / Address', locationText, '', 'admin-pending-location-value'));

        const reviewButton = document.createElement('button');
        reviewButton.className = 'admin-review-button';
        reviewButton.type = 'button';
        reviewButton.textContent = 'REVIEW';
        reviewButton.addEventListener('click', () => {
            const params = new URLSearchParams();
            if (record.cnicDigits) {
                params.set('cnic', record.cnicDigits);
            } else if (record.id) {
                params.set('id', record.id);
            }
            window.location.href = `workshops.html?${params.toString()}`;
        });

        row.append(workshop, mechanic, location, reviewButton);
        list.append(row);
    });
}

async function renderAdminDashboard() {
    const localData = getAdminDashboardData();
    const totalRequests = document.getElementById('totalRequestsMetric');
    const activeNow = document.getElementById('activeNowMetric');
    const openComplaints = document.getElementById('openComplaintsMetric');
    const exportButton = document.getElementById('exportMetricsButton');

    let stats = null;
    try {
        const { status, data } = await adminApi('dashboard.php');
        if (status === 200 && data && data.success && data.stats) {
            stats = data.stats;
            window.__rrAdminDashboardStats = stats;
        }
    } catch (_) {
        // adminApi already redirects on 401
    }

    const totalVal = stats ? Number(stats.totalRequests ?? 0) : localData.totalRequests;
    const activeVal = stats ? Number(stats.activeRequests ?? 0) : localData.activeNow;
    const complaintsVal = stats ? Number(stats.openComplaints ?? 0) : localData.openComplaints;

    if (totalRequests) totalRequests.textContent = formatAdminCount(totalVal);
    if (activeNow) activeNow.textContent = formatAdminCount(activeVal);
    if (openComplaints) openComplaints.textContent = formatAdminCount(complaintsVal);

    renderPendingMechanics(localData.pendingMechanics, localData.pendingSourceFailed);
    setAdminSystemStatus(false);
    if (exportButton) exportButton.disabled = false;
}
function exportAdminMetrics() {
    const data = getAdminDashboardData();
    if (data.dataErrors.length > 0) {
        setAdminSystemStatus(true);
        return;
    }

    const rows = [
        ['Metric', 'Value'],
        ['Total Requests', data.totalRequests],
        ['Active Now', data.activeNow],
        ['Open Complaints', data.openComplaints],
        ['Pending Workshop Verification', data.pendingMechanics.length]
    ];
    let url;
    try {
        const csv = rows.map((row) => row.join(',')).join('\r\n');
        url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `roadrelief-admin-metrics-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.append(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (error) {
        console.error('Unable to export admin metrics:', error);
        setAdminSystemStatus(true, 'System Status: Metrics export failed.');
    }
}

function initializeAdminDashboard() {
    const dashboard = document.getElementById('adminDashboard');
    if (!dashboard) return;

    const logoutButton = document.getElementById('adminLogoutButton');
    const exportButton = document.getElementById('exportMetricsButton');
    const complaintsCard = document.getElementById('openComplaintsCard');
    if (complaintsCard) {
        const openComplaints = () => { window.location.href = 'complaints.html'; };
        complaintsCard.addEventListener('click', openComplaints);
        complaintsCard.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                openComplaints();
            }
        });
    }

    if (logoutButton) {
        logoutButton.addEventListener('click', () => {
            try {
                localStorage.removeItem(ADMIN_SESSION_KEY);
            } catch (error) {
                console.error('Unable to clear the admin session:', error);
                setAdminSystemStatus(true, 'System Status: Unable to clear the admin session.');
                return;
            }
            window.location.replace('login.html');
        });
    }

    if (exportButton) {
        exportButton.addEventListener('click', exportAdminMetrics);
    }

    renderAdminDashboard();
    window.addEventListener('storage', renderAdminDashboard);
}

function readWorkshopStore(key) {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
        if (parsed && typeof parsed === 'object') {
            for (const property of ['workshops', 'mechanics', 'records', 'items', 'data']) {
                if (Array.isArray(parsed[property])) return parsed[property];
            }
        }
    } catch (error) {
        console.warn(`Unable to read ${key}:`, error);
    }
    return [];
}

function normalizeWorkshopStatus(record) {
    const status = String(record && (record.status || record.verificationStatus) || '').trim().toLowerCase();
    if (['verified', 'approved', 'active', 'enabled'].includes(status)) return 'verified';
    if (['suspended', 'rejected', 'banned', 'disabled'].includes(status)) return 'suspended';
    return 'pending';
}

function workshopRecordIdentity(record) {
    if (!record || typeof record !== 'object') return '';
    const cnic = normalizeAdminCnic(record.cnic || record.cnicNumber || record.nationalId);
    if (cnic) return `cnic:${cnic}`;
    return firstRecordText(
        record.workshopId,
        record.id,
        record.registrationId,
        record.name
    );
}

function mergeWorkshopRecords() {
    const mechanics = readWorkshopStore('roadrelief_mechanics');
    const workshops = readWorkshopStore('roadrelief_workshops');
    const records = new Map();

    [workshops, mechanics].forEach((collection, sourceIndex) => {
        collection.forEach((record) => {
            if (!record || typeof record !== 'object') return;
            let identity = workshopRecordIdentity(record);
            if (!identity) return;
            if (sourceIndex === 1 && identity && !identity.startsWith('cnic:') && record.cnic) {
                identity = `cnic:${normalizeAdminCnic(record.cnic)}`;
            }
            const current = records.get(identity) || {
                identity,
                workshopRecord: null,
                mechanicRecords: [],
                mechanicRecord: null
            };
            if (sourceIndex === 0) current.workshopRecord = { ...record };
            if (sourceIndex === 1) {
                current.mechanicRecord = { ...(current.mechanicRecord || {}), ...record };
                current.mechanicRecords.push(record);
            }
            records.set(identity, current);
        });
    });

    return Array.from(records.values()).map((entry) => {
        const workshop = entry.workshopRecord || {};
        const mechanic = entry.mechanicRecord || {};
        const combined = { ...mechanic, ...workshop };
        const cnic = normalizeAdminCnic(combined.cnic || combined.cnicNumber);
        const status = normalizeWorkshopStatus(combined.status ? combined : (
            workshop.status || mechanic.status ? { status: workshop.status || mechanic.status } : {}
        ));
        return {
            identity: entry.identity,
            id: firstRecordText(combined.id, combined.workshopId, entry.identity),
            workshopId: firstRecordText(combined.workshopId, combined.id),
            workshopName: firstRecordText(combined.workshopName, combined.name, combined.workshopLabel, 'Unnamed workshop'),
            mechanicName: firstRecordText(combined.mechanicName, combined.fullName, combined.name, 'Not provided'),
            cnic,
            city: firstRecordText(combined.city),
            address: firstRecordText(combined.address, combined.location),
            phone: firstRecordText(combined.phone, combined.phoneNumber),
            status,
            rejectionReason: firstRecordText(combined.rejectionReason, combined.suspensionReason),
            mechanicCount: entry.mechanicRecords.length || (mechanic.mechanicName || mechanic.name ? 1 : 0),
            documents: collectWorkshopDocuments(combined),
            workshopRecord: entry.workshopRecord,
            mechanicRecord: entry.mechanicRecord,
            mechanicRecords: entry.mechanicRecords
        };
    });
}

function collectWorkshopDocuments(record) {
    const documents = [];
    const seen = new Set();
    const directNames = [
        'document', 'documentFile', 'documentData', 'documentUrl',
        'cnicDocument', 'registrationDocument', 'licenseDocument',
        'certificate', 'certificateFile', 'attachment', 'file'
    ];

    directNames.forEach((key) => {
        const value = record[key];
        if (typeof value === 'string' && value.trim() && !seen.has(value)) {
            seen.add(value);
            documents.push({
                name: record.documentName || record[`${key}Name`] || key,
                type: record.documentType || record[`${key}Type`] || '',
                data: value
            });
        } else if (value && typeof value === 'object' && !Array.isArray(value)) {
            const name = firstRecordText(value.name, value.fileName, key);
            const data = firstRecordText(value.data, value.base64, value.url, value.preview);
            if (name && !seen.has(name)) {
                seen.add(name);
                documents.push({ name, type: firstRecordText(value.type, value.mimeType), data });
            }
        }
    });

    const collectionNames = ['documents', 'attachments', 'files', 'uploads'];
    collectionNames.forEach((key) => {
        if (!Array.isArray(record[key])) return;
        record[key].forEach((value, index) => {
            if (typeof value === 'string' && value && !seen.has(value)) {
                seen.add(value);
                documents.push({ name: `Document ${index + 1}`, type: '', data: value });
            } else if (value && typeof value === 'object') {
                const name = firstRecordText(value.name, value.fileName, `Document ${index + 1}`);
                const data = firstRecordText(value.data, value.base64, value.url, value.preview);
                if (!seen.has(name)) {
                    seen.add(name);
                    documents.push({ name, type: firstRecordText(value.type, value.mimeType), data });
                }
            }
        });
    });
    return documents;
}

let activeWorkshopStatus = 'pending';
const selectedWorkshopIds = new Set();
let workshopToastTimer = null;

function showAdminWorkshopToast(message) {
    const toast = document.getElementById('adminWorkshopToast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('visible');
    window.clearTimeout(workshopToastTimer);
    workshopToastTimer = window.setTimeout(() => toast.classList.remove('visible'), 2600);
}

function updateWorkshopSelectionStatus() {
    const status = document.getElementById('adminWorkshopSelectionStatus');
    if (status) status.textContent = `${selectedWorkshopIds.size} selected`;
}

function renderWorkshopList() {
    const list = document.getElementById('adminWorkshopList');
    if (!list) return;
    const rejectButton = document.getElementById('rejectWorkshopButton');
    if (rejectButton) {
        rejectButton.textContent = activeWorkshopStatus === 'verified' ? 'Suspend' : 'Reject';
    }
    const workshops = mergeWorkshopRecords();
    const counts = {
        pending: workshops.filter((record) => record.status === 'pending').length,
        verified: workshops.filter((record) => record.status === 'verified').length,
        suspended: workshops.filter((record) => record.status === 'suspended').length
    };
    document.getElementById('pendingWorkshopTabCount').textContent = counts.pending;
    document.getElementById('verifiedWorkshopTabCount').textContent = counts.verified;
    document.getElementById('suspendedWorkshopTabCount').textContent = counts.suspended;

    const filtered = workshops.filter((record) => record.status === activeWorkshopStatus);
    list.replaceChildren();
    if (filtered.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'admin-workshop-empty';
        empty.textContent = `No workshops in ${activeWorkshopStatus === 'pending'
            ? 'Pending verification'
            : activeWorkshopStatus === 'verified'
                ? 'Verified'
                : 'Suspended'} queue.`;
        list.append(empty);
        updateWorkshopSelectionStatus();
        return;
    }

    filtered.forEach((record) => {
        const card = document.createElement('article');
        card.className = 'admin-workshop-card';
        card.dataset.identity = record.identity;
        card.dataset.cnic = record.cnic;
        card.dataset.id = record.id;
        if (selectedWorkshopIds.has(record.identity)) card.classList.add('selected');

        const select = document.createElement('input');
        select.type = 'checkbox';
        select.className = 'admin-workshop-select';
        select.checked = selectedWorkshopIds.has(record.identity);
        select.setAttribute('aria-label', `Select ${record.workshopName}`);
        select.addEventListener('change', () => {
            if (select.checked) selectedWorkshopIds.add(record.identity);
            else selectedWorkshopIds.delete(record.identity);
            card.classList.toggle('selected', select.checked);
            updateWorkshopSelectionStatus();
        });

        const identity = document.createElement('div');
        const name = document.createElement('p');
        name.className = 'admin-workshop-name';
        name.textContent = record.workshopName;
        const lead = document.createElement('p');
        lead.className = 'admin-workshop-lead';
        const cityOrAddress = firstRecordText(record.city, record.address);
        lead.textContent = `${record.mechanicName} · ${cityOrAddress || 'Location not provided'} · CNIC ${formatAdminCnic(record.cnic) || 'Not provided'}`;
        identity.append(name, lead);

        const mechanics = document.createElement('p');
        mechanics.className = 'admin-workshop-count';
        mechanics.textContent = `Mechanics: ${record.mechanicCount || 1}`;

        const side = document.createElement('div');
        side.className = 'admin-workshop-card-side';
        const documentsButton = document.createElement('button');
        documentsButton.type = 'button';
        documentsButton.className = 'admin-workshop-documents';
        documentsButton.textContent = 'VIEW DOCUMENTS';
        documentsButton.addEventListener('click', () => openWorkshopDocuments(record));

        const reasonWrap = document.createElement('div');
        const reason = document.createElement('input');
        reason.type = 'text';
        reason.className = 'admin-workshop-reason';
        reason.placeholder = 'Rejection reason if applicable';
        reason.value = record.rejectionReason || '';
        reason.dataset.identity = record.identity;
        const reasonError = document.createElement('p');
        reasonError.className = 'admin-workshop-inline-error';
        reason.addEventListener('input', () => {
            reason.classList.remove('is-invalid');
            reasonError.textContent = '';
        });
        reasonWrap.append(reason, reasonError);
        side.append(documentsButton, reasonWrap);

        card.append(select, identity, mechanics, side);
        list.append(card);
    });
    updateWorkshopSelectionStatus();
    applyWorkshopDeepLink();
}

function openWorkshopDocuments(record) {
    const backdrop = document.getElementById('workshopDocumentModal');
    const title = document.getElementById('workshopDocumentModalTitle');
    const body = document.getElementById('workshopDocumentModalBody');
    if (!backdrop || !title || !body) return;
    title.textContent = record.workshopName;
    body.replaceChildren();

    const details = document.createElement('dl');
    details.className = 'admin-workshop-detail-grid';
    [
        ['Lead mechanic', record.mechanicName],
        ['CNIC', formatAdminCnic(record.cnic) || 'Not provided'],
        ['Phone', record.phone || 'Not provided'],
        ['City', record.city || 'Not provided'],
        ['Address', record.address || 'Not provided'],
        ['Status', record.status],
        ['Workshop ID', record.workshopId || record.id || 'Not provided']
    ].forEach(([label, value]) => {
        const term = document.createElement('dt');
        term.textContent = label;
        const description = document.createElement('dd');
        description.textContent = value || 'Not provided';
        details.append(term, description);
    });
    body.append(details);

    if (record.documents.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'admin-workshop-document-empty';
        empty.textContent = 'No document file uploaded';
        body.append(empty);
    } else {
        record.documents.forEach((documentRecord) => {
            const item = document.createElement('section');
            item.className = 'admin-workshop-document-empty';
            const heading = document.createElement('strong');
            heading.textContent = documentRecord.name;
            item.append(heading);
            if (documentRecord.type && documentRecord.type.toLowerCase().includes('image')) {
                const image = document.createElement('img');
                image.className = 'admin-workshop-document-preview';
                image.alt = documentRecord.name;
                image.src = documentRecord.data;
                item.append(document.createElement('br'), image);
            } else if (documentRecord.data && /^data:|^https?:/.test(documentRecord.data)) {
                const link = document.createElement('a');
                link.href = documentRecord.data;
                link.target = '_blank';
                link.rel = 'noopener';
                link.textContent = documentRecord.type ? `Open ${documentRecord.type}` : 'Open document';
                item.append(document.createElement('br'), link);
            } else {
                const meta = document.createElement('p');
                meta.textContent = documentRecord.type || 'Stored document metadata';
                item.append(document.createElement('br'), meta);
            }
            body.append(item);
        });
    }
    backdrop.classList.remove('hidden');
}

function closeWorkshopDocuments() {
    const backdrop = document.getElementById('workshopDocumentModal');
    if (backdrop) backdrop.classList.add('hidden');
}

function applyWorkshopDeepLink() {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('id');
    const cnic = normalizeAdminCnic(params.get('cnic'));
    if (!id && !cnic) return;
    const card = Array.from(document.querySelectorAll('.admin-workshop-card')).find((element) =>
        (id && (element.dataset.id === id || element.dataset.identity === id)) ||
        (cnic && normalizeAdminCnic(element.dataset.cnic) === cnic)
    );
    if (!card) return;
    card.classList.add('highlighted');
    selectedWorkshopIds.add(card.dataset.identity);
    const checkbox = card.querySelector('.admin-workshop-select');
    if (checkbox) checkbox.checked = true;
    card.classList.add('selected');
    updateWorkshopSelectionStatus();
    window.setTimeout(() => card.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
    params.delete('id');
    params.delete('cnic');
    const nextUrl = `${window.location.pathname}${params.toString() ? `?${params}` : ''}`;
    window.history.replaceState({}, '', nextUrl);
}

function setWorkshopStoreStatus(recordIdentity, nextStatus, rejectionReason) {
    const workshopId = recordIdentity;
    ['roadrelief_workshops', 'roadRelief_workshops'].forEach((key) => {
        let collection = readWorkshopStore(key);
        if (!collection.length) return;
        collection = collection.map((record) => {
            const recordCnic = normalizeAdminCnic(record.cnic || record.cnicNumber);
            const recordId = firstRecordText(record.id, record.workshopId);
            const matches = (recordCnic && `cnic:${recordCnic}` === workshopId) ||
                (recordId && (recordId === workshopId || `record:${recordId}` === workshopId)) ||
                (workshopId && firstRecordText(record.name, record.workshopName) === workshopId);
            if (!matches) return record;
            const updated = { ...record, status: nextStatus, verified: nextStatus === 'verified' };
            if (rejectionReason) updated.rejectionReason = rejectionReason;
            else delete updated.rejectionReason;
            return updated;
        });
        try {
            localStorage.setItem(key, JSON.stringify(collection));
        } catch (error) {
            console.error(`Unable to update ${key}:`, error);
        }
    });

    let mechanics = readWorkshopStore('roadrelief_mechanics');
    mechanics = mechanics.map((record) => {
        const recordCnic = normalizeAdminCnic(record.cnic || record.cnicNumber);
        const recordId = firstRecordText(record.id, record.workshopId);
        const matches = (recordCnic && `cnic:${recordCnic}` === workshopId) ||
            (recordId && (recordId === workshopId || `record:${recordId}` === workshopId)) ||
            (workshopId && firstRecordText(record.name, record.workshopName, record.mechanicName) === workshopId);
        if (!matches) return record;
        const updated = { ...record, status: nextStatus === 'verified' ? 'approved' : 'rejected', verified: nextStatus === 'verified' };
        if (rejectionReason) updated.rejectionReason = rejectionReason;
        else delete updated.rejectionReason;
        return updated;
    });
    try {
        localStorage.setItem('roadrelief_mechanics', JSON.stringify(mechanics));
    } catch (error) {
        console.error('Unable to update roadrelief_mechanics:', error);
    }
}

function getSelectedWorkshopRecords() {
    return mergeWorkshopRecords().filter((record) => selectedWorkshopIds.has(record.identity));
}

function approveSelectedWorkshops() {
    const records = getSelectedWorkshopRecords();
    if (records.length === 0) {
        showAdminWorkshopToast('Select at least one workshop.');
        return;
    }
    records.forEach((record) => setWorkshopStoreStatus(record.identity, 'verified'));
    selectedWorkshopIds.clear();
    renderWorkshopList();
    showAdminWorkshopToast(`${records.length} workshop${records.length === 1 ? '' : 's'} approved.`);
}

function rejectSelectedWorkshops() {
    const records = getSelectedWorkshopRecords();
    if (records.length === 0) {
        showAdminWorkshopToast('Select at least one workshop.');
        return;
    }
    let invalid = false;
    records.forEach((record) => {
        const reason = document.querySelector(`.admin-workshop-reason[data-identity="${CSS.escape(record.identity)}"]`);
        const message = reason && reason.parentElement.querySelector('.admin-workshop-inline-error');
        const value = reason ? reason.value.trim() : '';
        if (!value) {
            invalid = true;
            if (reason) {
                reason.classList.add('is-invalid');
                reason.setAttribute('aria-invalid', 'true');
            }
            if (message) message.textContent = 'Rejection reason is required.';
        }
    });
    if (invalid) return;

    records.forEach((record) => {
        const reason = document.querySelector(`.admin-workshop-reason[data-identity="${CSS.escape(record.identity)}"]`);
        setWorkshopStoreStatus(record.identity, 'suspended', reason ? reason.value.trim() : '');
    });
    selectedWorkshopIds.clear();
    renderWorkshopList();
    showAdminWorkshopToast(`${records.length} workshop${records.length === 1 ? '' : 's'} suspended.`);
}

async function syncWorkshopsFromApi() {
    try {
        const { status, data } = await adminApi('workshops.php');
        if (status !== 200 || !data || !data.success || !Array.isArray(data.workshops)) {
            return;
        }

        const mapped = data.workshops.map((w) => {
            const rawStatus = String(w.status || '').trim().toLowerCase();
            const normalizedStatus =
                w.verified || ['verified', 'approved', 'active', 'enabled'].includes(rawStatus)
                    ? 'verified'
                    : ['suspended', 'rejected', 'banned', 'disabled'].includes(rawStatus)
                        ? 'suspended'
                        : 'pending';

            return {
                id: String(w.id ?? ''),
                workshopId: String(w.id ?? ''),
                workshopName: w.workshop_name || w.workshopName || 'Unnamed workshop',
                mechanicName: w.mechanic_name || w.mechanicName || 'Not provided',
                cnic: String(w.cnic || ''),
                phone: String(w.phone || ''),
                city: String(w.city || ''),
                status: normalizedStatus,
                verified: normalizedStatus === 'verified',
                rating: w.rating ?? null,
                disputes: w.disputes ?? 0,
                completionRate: w.completion_rate ?? null
            };
        });

        localStorage.setItem('roadrelief_workshops', JSON.stringify(mapped));
    } catch (_) {
        // Keep localStorage fallback if API is unreachable
    }
}

function initializeAdminWorkshops() {
    const page = document.getElementById('adminWorkshops');
    if (!page) return;

    const logoutButton = document.getElementById('adminLogoutButton');
    if (logoutButton) {
        logoutButton.addEventListener('click', () => {
            localStorage.removeItem(ADMIN_SESSION_KEY);
            window.location.replace('login.html');
        });
    }

    const params = new URLSearchParams(window.location.search);
    const cnic = normalizeAdminCnic(params.get('cnic'));
    const id = params.get('id');
    const target = mergeWorkshopRecords().find((record) =>
        (cnic && record.cnic === cnic) ||
        (id && (record.id === id || record.workshopId === id || record.identity === id))
    );
    activeWorkshopStatus = target ? target.status : 'pending';

    document.querySelectorAll('.admin-workshop-tab').forEach((tab) => {
        const status = tab.dataset.status;
        tab.classList.toggle('active', status === activeWorkshopStatus);
        tab.setAttribute('aria-pressed', String(status === activeWorkshopStatus));
        tab.addEventListener('click', () => {
            activeWorkshopStatus = status;
            selectedWorkshopIds.clear();
            document.querySelectorAll('.admin-workshop-tab').forEach((item) => {
                const active = item === tab;
                item.classList.toggle('active', active);
                item.setAttribute('aria-pressed', String(active));
            });
            renderWorkshopList();
        });
    });

    const approveBtn = document.getElementById('approveWorkshopButton');
    const rejectBtn = document.getElementById('rejectWorkshopButton');

    if (approveBtn) {
        approveBtn.addEventListener('click', async () => {
            const records = getSelectedWorkshopRecords();
            approveSelectedWorkshops();
            const ids = records.map((r) => r.id || r.cnic).filter(Boolean);
            if (ids.length && typeof window.rrSyncWorkshopStatus === 'function') {
                await window.rrSyncWorkshopStatus(ids, 'verified', '');
                await syncWorkshopsFromApi();
                renderWorkshopList();
            }
        });
    }

    if (rejectBtn) {
        rejectBtn.addEventListener('click', async () => {
            const records = getSelectedWorkshopRecords();
            const nextStatus = activeWorkshopStatus === 'verified' ? 'suspended' : 'rejected';
            const reasonsById = {};
            records.forEach((r) => {
                const el = document.querySelector(`.admin-workshop-reason[data-identity="${CSS.escape(r.identity)}"]`);
                reasonsById[r.id || r.cnic] = el ? el.value.trim() : '';
            });
            rejectSelectedWorkshops();
            for (const r of records) {
                const key = r.id || r.cnic;
                if (!key) continue;
                const reason = reasonsById[key] || '';
                if (nextStatus === 'rejected' && !reason) continue;
                if (typeof window.rrSyncWorkshopStatus === 'function') {
                    await window.rrSyncWorkshopStatus([key], nextStatus, reason);
                }
            }
            await syncWorkshopsFromApi();
            renderWorkshopList();
        });
    }

    document.getElementById('closeWorkshopDocumentModal').addEventListener('click', closeWorkshopDocuments);
    document.getElementById('workshopDocumentModal').addEventListener('click', (event) => {
        if (event.target.id === 'workshopDocumentModal') closeWorkshopDocuments();
    });
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') closeWorkshopDocuments();
    });
    window.addEventListener('storage', renderWorkshopList);

    (async () => {
        await syncWorkshopsFromApi();
        const refreshedParams = new URLSearchParams(window.location.search);
        const rCnic = normalizeAdminCnic(refreshedParams.get('cnic'));
        const rId = refreshedParams.get('id');
        const refreshedTarget = mergeWorkshopRecords().find((record) =>
            (rCnic && record.cnic === rCnic) ||
            (rId && (record.id === rId || record.workshopId === rId || record.identity === rId))
        );
        if (refreshedTarget) activeWorkshopStatus = refreshedTarget.status;
        document.querySelectorAll('.admin-workshop-tab').forEach((tab) => {
            const active = tab.dataset.status === activeWorkshopStatus;
            tab.classList.toggle('active', active);
            tab.setAttribute('aria-pressed', String(active));
        });
        renderWorkshopList();
    })();
}

function readComplaintCollection(key) {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
        if (parsed && typeof parsed === 'object') {
            for (const property of ['complaints', 'disputes', 'requests', 'records', 'items', 'data']) {
                if (Array.isArray(parsed[property])) return parsed[property];
            }
        }
    } catch (error) {
        console.warn(`Unable to read ${key}:`, error);
    }
    return [];
}

function normalizeComplaintStatus(record) {
    const status = String(record.status || record.disputeStatus || record.complaintStatus || '').trim().toLowerCase();
    if (['resolved', 'closed', 'completed', 'done'].includes(status) || record.resolved === true || record.closed === true) {
        return 'resolved';
    }
    if (['in review', 'in_review', 'review', 'under review', 'pending review', 'assigned'].includes(status)) {
        return 'in_review';
    }
    return 'open';
}

function complaintRecordIdentity(record) {
    const id = firstRecordText(
        record.id,
        record.complaintId,
        record.disputeId,
        record.requestId,
        record.jobId
    );
    return id ? `id:${id}` : `record:${getRecordIdentity(record) || JSON.stringify(record)}`;
}

function isFlaggedRequestComplaint(record) {
    return record.isComplaint === true ||
        record.isDispute === true ||
        record.complaint === true ||
        record.dispute === true ||
        record.flagged === true ||
        ['complaint', 'dispute'].includes(String(record.type || record.category || '').trim().toLowerCase());
}

function mergeComplaintRecords() {
    const collections = [
        ...['roadrelief_complaints', 'roadRelief_complaints', 'roadrelief_disputes', 'roadRelief_disputes']
            .map((key) => readComplaintCollection(key).map((record) => ({ record, key }))),
        ...['roadrelief_requests', 'roadRelief_requests', 'roadrelief_bookings']
            .flatMap((key) => readComplaintCollection(key)
                .filter(isFlaggedRequestComplaint)
                .map((record) => ({ record, key })))
    ];
    const merged = new Map();

    collections.forEach(({ record, key }) => {
        if (!record || typeof record !== 'object') return;
        const identity = complaintRecordIdentity(record);
        const partiesObject = record.parties && typeof record.parties === 'object' ? record.parties : {};
        const customer = firstRecordText(
            record.customerName,
            record.userName,
            record.complainantName,
            partiesObject.customer,
            partiesObject.complainant,
            record.user
        );
        const mechanic = firstRecordText(
            record.mechanicName,
            record.workshopName,
            record.respondentName,
            partiesObject.mechanic,
            partiesObject.respondent,
            record.mechanic
        );
        const current = merged.get(identity) || {};
        merged.set(identity, {
            ...current,
            ...record,
            identity,
            sourceKey: key,
            customerName: customer || current.customerName || 'Not provided',
            mechanicName: mechanic || current.mechanicName || 'Not provided',
            status: normalizeComplaintStatus(record),
            date: firstRecordText(record.date, record.createdAt, record.updatedAt, record.timestamp),
            requestReference: firstRecordText(
                record.requestId,
                record.jobId,
                record.requestReference,
                record.jobReference,
                record.reference
            ),
            description: firstRecordText(record.description, record.complaintDescription, record.details, record.message),
            assignedAdmin: firstRecordText(record.assignedAdmin, record.assignedTo, record.reviewer, record.adminName),
            resolutionNotes: firstRecordText(record.resolutionNotes, record.resolutionNote, record.notes, record.adminNotes)
        });
    });

    return Array.from(merged.values());
}

let activeComplaintStatus = 'open';
const selectedComplaintIds = new Set();

function formatComplaintDate(value) {
    if (!value) return 'Not provided';
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
        return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    }
    return String(value);
}

function renderComplaintStatus(countKey, count) {
    const element = document.getElementById(countKey);
    if (element) element.textContent = count;
}

function renderComplaintTable() {
    const tableBody = document.getElementById('adminComplaintTableBody');
    const summary = document.getElementById('adminComplaintSummary');
    if (!tableBody) return;
    const complaints = mergeComplaintRecords();
    const counts = {
        open: complaints.filter((record) => record.status === 'open').length,
        in_review: complaints.filter((record) => record.status === 'in_review').length,
        resolved: complaints.filter((record) => record.status === 'resolved').length
    };
    renderComplaintStatus('openComplaintTabCount', counts.open);
    renderComplaintStatus('inReviewComplaintTabCount', counts.in_review);
    renderComplaintStatus('resolvedComplaintTabCount', counts.resolved);

    const filtered = complaints.filter((record) => record.status === activeComplaintStatus);
    tableBody.replaceChildren();
    if (filtered.length === 0) {
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.colSpan = 5;
        cell.className = 'admin-complaint-empty';
        const label = activeComplaintStatus === 'open'
            ? 'Open'
            : activeComplaintStatus === 'in_review'
                ? 'In Review'
                : 'Resolved';
        cell.textContent = `No complaints in ${label} queue.`;
        row.append(cell);
        tableBody.append(row);
    } else {
        filtered.forEach((record) => {
            const row = document.createElement('tr');
            row.dataset.identity = record.identity;
            if (selectedComplaintIds.has(record.identity)) row.classList.add('selected');

            const selectCell = document.createElement('td');
            const select = document.createElement('input');
            select.type = 'checkbox';
            select.className = 'admin-complaint-select';
            select.checked = selectedComplaintIds.has(record.identity);
            select.setAttribute('aria-label', `Select complaint ${record.requestReference || record.identity}`);
            select.addEventListener('change', () => {
                if (select.checked) selectedComplaintIds.add(record.identity);
                else selectedComplaintIds.delete(record.identity);
                row.classList.toggle('selected', select.checked);
            });
            selectCell.append(select);

            const partiesCell = document.createElement('td');
            const parties = document.createElement('p');
            parties.className = 'admin-complaint-parties';
            parties.textContent = `${record.customerName} / ${record.mechanicName}`;
            partiesCell.append(parties);

            const dateCell = document.createElement('td');
            dateCell.className = 'admin-complaint-date';
            dateCell.textContent = formatComplaintDate(record.date);

            const statusCell = document.createElement('td');
            const status = document.createElement('span');
            status.className = `admin-complaint-status ${record.status === 'in_review' ? 'in-review' : record.status}`;
            status.textContent = record.status === 'in_review' ? 'IN REVIEW' : record.status.toUpperCase();
            statusCell.append(status);

            const actionCell = document.createElement('td');
            const viewButton = document.createElement('button');
            viewButton.type = 'button';
            viewButton.className = 'admin-complaint-view';
            viewButton.textContent = 'VIEW';
            viewButton.addEventListener('click', () => openComplaintDetail(record));
            actionCell.append(viewButton);

            row.append(selectCell, partiesCell, dateCell, statusCell, actionCell);
            tableBody.append(row);
        });
    }
    if (summary) summary.textContent = `Showing ${filtered.length} active dispute case${filtered.length === 1 ? '' : 's'}`;
}

function openComplaintDetail(record) {
    const backdrop = document.getElementById('complaintDetailModal');
    const title = document.getElementById('complaintDetailModalTitle');
    const body = document.getElementById('complaintDetailModalBody');
    if (!backdrop || !title || !body) return;
    title.textContent = record.requestReference ? `Complaint ${record.requestReference}` : 'Complaint details';
    body.replaceChildren();

    const details = document.createElement('dl');
    details.className = 'admin-complaint-detail-grid';
    [
        ['Customer / complainant', record.customerName],
        ['Mechanic / workshop', record.mechanicName],
        ['Request / job', record.requestReference || 'Not provided'],
        ['Date', formatComplaintDate(record.date)],
        ['Assigned admin', record.assignedAdmin || 'Unassigned'],
        ['Status', record.status === 'in_review' ? 'In Review' : record.status]
    ].forEach(([label, value]) => {
        const term = document.createElement('dt');
        term.textContent = label;
        const description = document.createElement('dd');
        description.textContent = value || 'Not provided';
        details.append(term, description);
    });
    body.append(details);

    const description = document.createElement('p');
    description.className = 'admin-complaint-description';
    description.textContent = record.description || 'No complaint description provided.';
    body.append(description);

    const statusActions = document.createElement('div');
    statusActions.className = 'admin-complaint-status-actions';
    [
        ['open', 'Open'],
        ['in_review', 'In Review'],
        ['resolved', 'Resolved']
    ].forEach(([status, label]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.classList.toggle('active', record.status === status);
        button.addEventListener('click', () => {
            statusActions.querySelectorAll('button').forEach((item) => item.classList.remove('active'));
            button.classList.add('active');
            statusActions.dataset.status = status;
        });
        statusActions.append(button);
    });
    statusActions.dataset.status = record.status;
    body.append(statusActions);

    const notes = document.createElement('div');
    notes.className = 'admin-complaint-notes';
    const label = document.createElement('label');
    label.htmlFor = 'adminComplaintResolutionNotes';
    label.textContent = 'Resolution notes';
    const textarea = document.createElement('textarea');
    textarea.id = 'adminComplaintResolutionNotes';
    textarea.value = record.resolutionNotes || '';
    const save = document.createElement('button');
    save.type = 'button';
    save.className = 'admin-complaint-action-button';
    save.textContent = 'Save Changes';
    save.addEventListener('click', () => {
        updateComplaintRecord(record.identity, {
            status: statusActions.dataset.status,
            resolutionNotes: textarea.value.trim()
        });
        closeComplaintDetail();
        renderComplaintTable();
    });
    notes.append(label, textarea, save);
    body.append(notes);
    backdrop.classList.remove('hidden');
}

function closeComplaintDetail() {
    const backdrop = document.getElementById('complaintDetailModal');
    if (backdrop) backdrop.classList.add('hidden');
}

function updateComplaintRecord(identity, updates) {
    const keys = [
        'roadrelief_complaints',
        'roadRelief_complaints',
        'roadrelief_disputes',
        'roadRelief_disputes',
        'roadrelief_requests',
        'roadRelief_requests',
        'roadrelief_bookings'
    ];
    keys.forEach((key) => {
        const rawCollection = readComplaintCollection(key);
        if (rawCollection.length === 0) return;
        const updatedCollection = rawCollection.map((record) => {
            if (complaintRecordIdentity(record) !== identity) return record;
            const updated = { ...record };
            if (updates.status) {
                updated.status = updates.status === 'in_review' ? 'in_review' : updates.status;
                updated.complaintStatus = updates.status;
                updated.disputeStatus = updates.status;
                if (updates.status === 'resolved') {
                    updated.resolved = true;
                    updated.closed = true;
                } else {
                    updated.resolved = false;
                    updated.closed = false;
                }
            }
            if (Object.prototype.hasOwnProperty.call(updates, 'resolutionNotes')) {
                updated.resolutionNotes = updates.resolutionNotes;
                updated.notes = updates.resolutionNotes;
            }
            if (updates.assignedAdmin) {
                updated.assignedAdmin = updates.assignedAdmin;
                updated.assignedTo = updates.assignedAdmin;
            }
            return updated;
        });

        try {
            const raw = localStorage.getItem(key);
            const parsed = raw ? JSON.parse(raw) : null;
            if (Array.isArray(parsed)) {
                localStorage.setItem(key, JSON.stringify(updatedCollection));
            } else if (parsed && typeof parsed === 'object') {
                let replaced = false;
                for (const property of ['complaints', 'disputes', 'requests', 'records', 'items', 'data']) {
                    if (Array.isArray(parsed[property])) {
                        parsed[property] = updatedCollection;
                        replaced = true;
                        break;
                    }
                }
                if (replaced) localStorage.setItem(key, JSON.stringify(parsed));
            }
        } catch (error) {
            console.warn(`Unable to persist updates to ${key}:`, error);
        }
    });
}

let complaintAssignmentIdentity = '';

function openComplaintAssignment() {
    const selected = mergeComplaintRecords().filter((record) => selectedComplaintIds.has(record.identity));
    const fallback = mergeComplaintRecords().find((record) => record.status === 'open');
    const target = selected[0] || fallback;
    if (!target) return;
    complaintAssignmentIdentity = target.identity;
    const modal = document.getElementById('complaintAssignModal');
    const input = document.getElementById('complaintAdminName');
    const error = document.getElementById('complaintAssignmentError');
    if (!modal || !input || !error) return;
    input.value = target.assignedAdmin || '';
    error.textContent = '';
    modal.classList.remove('hidden');
    window.setTimeout(() => input.focus(), 30);
}

function closeComplaintAssignment() {
    const modal = document.getElementById('complaintAssignModal');
    if (modal) modal.classList.add('hidden');
}

function initializeAdminComplaints() {
    const page = document.getElementById('adminComplaints');
    if (!page) return;

    const logoutButton = document.getElementById('adminLogoutButton');
    if (logoutButton) {
        logoutButton.addEventListener('click', () => {
            localStorage.removeItem(ADMIN_SESSION_KEY);
            window.location.replace('login.html');
        });
    }

    document.querySelectorAll('.admin-complaint-tab').forEach((tab) => {
        tab.addEventListener('click', () => {
            activeComplaintStatus = tab.dataset.status;
            selectedComplaintIds.clear();
            document.querySelectorAll('.admin-complaint-tab').forEach((item) => {
                const active = item === tab;
                item.classList.toggle('active', active);
                item.setAttribute('aria-pressed', String(active));
            });
            renderComplaintTable();
        });
    });

    document.getElementById('closeComplaintDetailModal').addEventListener('click', closeComplaintDetail);
    document.getElementById('complaintDetailModal').addEventListener('click', (event) => {
        if (event.target.id === 'complaintDetailModal') closeComplaintDetail();
    });
    document.getElementById('closeComplaintAssignModal').addEventListener('click', closeComplaintAssignment);
    document.getElementById('complaintAssignModal').addEventListener('click', (event) => {
        if (event.target.id === 'complaintAssignModal') closeComplaintAssignment();
    });
    document.getElementById('assignComplaintTicketButton').addEventListener('click', openComplaintAssignment);

    document.getElementById('complaintAssignmentForm').addEventListener('submit', (event) => {
        event.preventDefault();
        const input = document.getElementById('complaintAdminName');
        const error = document.getElementById('complaintAssignmentError');
        const name = input.value.trim();
        if (!name) {
            error.textContent = 'Enter an admin or reviewer name.';
            input.focus();
            return;
        }
        updateComplaintRecord(complaintAssignmentIdentity, {
            status: 'in_review',
            assignedAdmin: name
        });
        selectedComplaintIds.clear();
        closeComplaintAssignment();
        activeComplaintStatus = 'in_review';
        document.querySelectorAll('.admin-complaint-tab').forEach((tab) => {
            const active = tab.dataset.status === 'in_review';
            tab.classList.toggle('active', active);
            tab.setAttribute('aria-pressed', String(active));
        });
        renderComplaintTable();
    });

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            closeComplaintDetail();
            closeComplaintAssignment();
        }
    });
    window.addEventListener('storage', renderComplaintTable);
    renderComplaintTable();
}

function readAdminRecordingCollection(key) {
    let raw;
    try {
        raw = localStorage.getItem(key);
    } catch (error) {
        console.warn(`Unable to read ${key}:`, error);
        return [];
    }
    if (!raw || ['true', 'false', 'on', 'off', '1', '0'].includes(raw.trim().toLowerCase())) return [];

    let parsed;
    try {
        parsed = JSON.parse(raw);
    } catch (error) {
        console.warn(`Unable to parse ${key}:`, error);
        return [];
    }
    if (Array.isArray(parsed)) return parsed.filter((record) => record && typeof record === 'object');
    if (!parsed || typeof parsed !== 'object') return [];
    if (Array.isArray(parsed.recordings)) return parsed.recordings.filter((record) => record && typeof record === 'object');
    if (Array.isArray(parsed.sessions)) return parsed.sessions.filter((record) => record && typeof record === 'object');
    return [parsed];
}

function hasAdminRecordingData(record) {
    if (!record || typeof record !== 'object') return false;
    const nestedRecording = record.recording && typeof record.recording === 'object'
        ? record.recording
        : record.sessionRecording && typeof record.sessionRecording === 'object'
            ? record.sessionRecording
            : null;
    return Boolean(
        nestedRecording ||
        record.audioUrl ||
        record.audioSrc ||
        record.src ||
        record.audioBlob ||
        record.recordingBlob ||
        record.blob ||
        record.recordingData ||
        (typeof record.sessionRecording === 'string' && /^data:audio\//i.test(record.sessionRecording)) ||
        record.recordingEnabled === true ||
        record.recordingStartedAt ||
        record.recordingEndedAt ||
        record.recordingSessionId
    );
}

function getAdminRecordingRecords() {
    const byIdentity = new Map();
    ADMIN_REQUEST_KEYS.forEach((key) => {
        readLocalRecords([key]).records.forEach((record) => {
            if (!hasAdminRecordingData(record)) return;
            const requestId = firstRecordText(record.requestId, record.request && record.request.id, record.id, record.jobId, record.reference);
            if (!requestId) return;
            const identity = firstRecordText(record.sessionId, record.recordingSessionId, record.recordingId, requestId);
            byIdentity.set(identity, { ...(byIdentity.get(identity) || {}), ...record });
        });
    });

    ADMIN_RECORDING_KEYS.forEach((key) => {
        readAdminRecordingCollection(key).forEach((record) => {
            const requestId = firstRecordText(record.requestId, record.request && record.request.id, record.id, record.jobId);
            if (!requestId) return;
            const identity = firstRecordText(record.sessionId, record.recordingSessionId, record.recordingId, requestId);
            byIdentity.set(identity, { ...(byIdentity.get(identity) || {}), ...record });
        });
    });

    return Array.from(byIdentity.values()).map((record) => {
        const user = record.user && typeof record.user === 'object' ? record.user : {};
        const customer = record.customer && typeof record.customer === 'object' ? record.customer : {};
        const mechanic = record.mechanic && typeof record.mechanic === 'object' ? record.mechanic : {};
        const recording = record.recording && typeof record.recording === 'object'
            ? record.recording
            : record.sessionRecording && typeof record.sessionRecording === 'object'
                ? record.sessionRecording
                : {};
        const requestId = firstRecordText(record.requestId, record.request && record.request.id, record.id, record.jobId, record.reference);
        return {
            requestId,
            sessionId: firstRecordText(record.sessionId, record.recordingSessionId, record.recordingId, requestId),
            userName: firstRecordText(record.userName, record.customerName, record.clientName, user.name, user.fullName, customer.name, customer.fullName, typeof record.user === 'string' ? record.user : ''),
            mechanicName: firstRecordText(record.mechanicName, record.workshopName, mechanic.name, mechanic.fullName, typeof record.mechanic === 'string' ? record.mechanic : ''),
            date: firstRecordText(record.recordingStartedAt, record.createdAt, record.date, record.timestamp),
            duration: firstRecordText(record.duration, record.durationText, record.recordingDuration, recording.duration, recording.durationText),
            durationSeconds: record.durationSeconds !== undefined ? record.durationSeconds : recording.durationSeconds,
            media: recording.audioUrl || recording.audioSrc || recording.src || recording.dataUrl || recording.audioBlob || recording.blob ||
                record.audioUrl || record.audioSrc || record.src || record.dataUrl || record.audioBlob || record.recordingBlob ||
                record.recordingData || record.blob ||
                (typeof record.sessionRecording === 'string' && /^data:audio\//i.test(record.sessionRecording) ? record.sessionRecording : null) ||
                null
        };
    });
}

function formatAdminRecordingDuration(record) {
    if (record.duration) {
        if (/^\d+(?:\.\d+)?$/.test(record.duration)) {
            const seconds = Math.floor(Number(record.duration));
            return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;
        }
        return record.duration;
    }
    const secondsValue = Number(record.durationSeconds);
    if (!Number.isFinite(secondsValue) || secondsValue < 0) return 'Not provided';
    const seconds = Math.floor(secondsValue);
    return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;
}

function formatAdminRecordingDate(value) {
    if (!value) return 'Not provided';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? value
        : date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function setAdminRecordingModalVisible(modal, visible) {
    modal.classList.toggle('hidden', !visible);
    const anotherModalIsOpen = Array.from(document.querySelectorAll('.admin-recordings-modal-backdrop'))
        .some((candidate) => candidate !== modal && !candidate.classList.contains('hidden'));
    document.body.classList.toggle('modal-open', visible || anotherModalIsOpen);
}

let activeRecordingObjectUrl = null;
let lastRecordingModalTrigger = null;
let lastRecordingAuditTrigger = null;

function closeAdminRecordingPlayback() {
    const modal = document.getElementById('recordingPlaybackModal');
    const body = document.getElementById('recordingPlaybackBody');
    if (!modal || !body) return;
    const audio = body.querySelector('audio');
    if (audio) audio.pause();
    body.replaceChildren();
    if (activeRecordingObjectUrl) {
        URL.revokeObjectURL(activeRecordingObjectUrl);
        activeRecordingObjectUrl = null;
    }
    setAdminRecordingModalVisible(modal, false);
    if (lastRecordingModalTrigger) lastRecordingModalTrigger.focus();
}

function buildAdminRecordingAudioSource(media) {
    if (typeof Blob !== 'undefined' && media instanceof Blob) {
        activeRecordingObjectUrl = URL.createObjectURL(media);
        return activeRecordingObjectUrl;
    }
    if (typeof media === 'string' && media.trim()) return media.trim();
    if (media && typeof media === 'object') {
        const candidate = firstRecordText(media.dataUrl, media.audioUrl, media.src, media.url);
        if (candidate) return candidate;
    }
    return '';
}

function appendAdminRecordingAccessLog(record) {
    let logs = [];
    const raw = localStorage.getItem(ADMIN_RECORDING_ACCESS_LOGS_KEY);
    if (raw) {
        try {
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) throw new TypeError('Recording access logs are not a list.');
            logs = parsed;
        } catch (error) {
            console.error('Unable to read recording access logs:', error);
            throw new Error('The recording access log could not be read. Playback was not started.');
        }
    }
    const session = readAdminSession();
    logs.push({
        requestId: record.requestId,
        adminEmail: session ? session.email : '',
        playedAt: new Date().toISOString(),
        sessionId: record.sessionId
    });
    try {
        localStorage.setItem(ADMIN_RECORDING_ACCESS_LOGS_KEY, JSON.stringify(logs));
    } catch (error) {
        console.error('Unable to save the recording access log:', error);
        throw new Error('The playback could not be logged, so it was not started.');
    }
}

function openAdminRecordingPlayback(record, trigger) {
    const modal = document.getElementById('recordingPlaybackModal');
    const requestText = document.getElementById('recordingPlaybackRequest');
    const body = document.getElementById('recordingPlaybackBody');
    if (!modal || !requestText || !body) return;

    let accessLogged = true;
    try {
        appendAdminRecordingAccessLog(record);
    } catch (error) {
        accessLogged = false;
        body.replaceChildren();
        const message = document.createElement('p');
        message.className = 'admin-recordings-error';
        message.textContent = error.message;
        body.append(message);
    }

    lastRecordingModalTrigger = trigger;
    document.getElementById('recordingPlaybackTitle').textContent = 'Session playback';
    requestText.textContent = `Request ${record.requestId}`;
    if (!accessLogged) {
        setAdminRecordingModalVisible(modal, true);
        document.getElementById('closeRecordingPlayback').focus();
        return;
    }
    const mediaSource = buildAdminRecordingAudioSource(record.media);
    if (mediaSource) {
        const audio = document.createElement('audio');
        audio.controls = true;
        audio.preload = 'metadata';
        audio.src = mediaSource;
        audio.setAttribute('aria-label', `Audio recording for request ${record.requestId}`);
        body.replaceChildren(audio);
    } else if (!body.querySelector('.admin-recordings-error')) {
        const empty = document.createElement('p');
        empty.className = 'admin-recordings-no-media';
        empty.textContent = 'No audio stream attached for this archived session.';
        body.replaceChildren(empty);
    }
    setAdminRecordingModalVisible(modal, true);
    document.getElementById('closeRecordingPlayback').focus();
}

function renderAdminRecordingAudit() {
    const body = document.getElementById('recordingAuditBody');
    if (!body) return;
    body.replaceChildren();
    let logs = [];
    try {
        const raw = localStorage.getItem(ADMIN_RECORDING_ACCESS_LOGS_KEY);
        if (raw) {
            logs = JSON.parse(raw);
            if (!Array.isArray(logs)) throw new TypeError('Recording access logs are not a list.');
        }
    } catch (error) {
        console.error('Unable to display recording access logs:', error);
        const message = document.createElement('p');
        message.className = 'admin-recordings-error';
        message.textContent = 'Saved recording access logs could not be read.';
        body.append(message);
        return;
    }
    if (!logs.length) {
        const empty = document.createElement('p');
        empty.className = 'admin-recordings-no-media';
        empty.textContent = 'No playback access logs have been saved.';
        body.append(empty);
        return;
    }
    const list = document.createElement('ol');
    list.className = 'admin-recordings-audit-list';
    logs.slice().reverse().forEach((entry) => {
        if (!entry || typeof entry !== 'object') return;
        const item = document.createElement('li');
        const request = document.createElement('strong');
        request.textContent = entry.requestId || 'Unknown request';
        const details = document.createElement('span');
        details.textContent = `${entry.adminEmail || 'Unknown admin'} · ${formatAdminRecordingDateTime(entry.playedAt)} · Session ${entry.sessionId || 'Not provided'}`;
        item.append(request, details);
        list.append(item);
    });
    body.append(list);
}

function formatAdminRecordingDateTime(value) {
    if (!value) return 'Time not provided';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function renderAdminRecordings() {
    const tableBody = document.getElementById('adminRecordingsTableBody');
    const emptyState = document.getElementById('adminRecordingsEmpty');
    const search = document.getElementById('recordingSearch');
    if (!tableBody || !emptyState) return;

    const query = search ? search.value.trim().toLowerCase() : '';
    const records = getAdminRecordingRecords().filter((record) =>
        record.requestId.toLowerCase().includes(query)
    );
    tableBody.replaceChildren();
    records.forEach((record) => {
        const row = document.createElement('tr');
        [
            record.requestId,
            record.userName || 'Not provided',
            record.mechanicName || 'Not provided',
            formatAdminRecordingDate(record.date),
            formatAdminRecordingDuration(record)
        ].forEach((value) => {
            const cell = document.createElement('td');
            cell.textContent = value;
            row.append(cell);
        });
        const actionCell = document.createElement('td');
        const playButton = document.createElement('button');
        playButton.className = 'admin-recordings-play-button';
        playButton.type = 'button';
        playButton.textContent = 'PLAY';
        playButton.setAttribute('aria-label', `Play archived session for request ${record.requestId}`);
        playButton.addEventListener('click', () => openAdminRecordingPlayback(record, playButton));
        actionCell.append(playButton);
        row.append(actionCell);
        tableBody.append(row);
    });
    emptyState.classList.toggle('hidden', records.length > 0);
}

function initializeAdminRecordings() {
    const page = document.getElementById('adminRecordings');
    if (!page) return;

    const logoutButton = document.getElementById('adminLogoutButton');
    if (logoutButton) {
        logoutButton.addEventListener('click', () => {
            try {
                localStorage.removeItem(ADMIN_SESSION_KEY);
            } catch (error) {
                console.error('Unable to clear the admin session:', error);
                return;
            }
            window.location.replace('login.html');
        });
    }
    document.getElementById('recordingSearch').addEventListener('input', renderAdminRecordings);
    document.getElementById('openRecordingAudit').addEventListener('click', () => {
        renderAdminRecordingAudit();
        const modal = document.getElementById('recordingAuditModal');
        lastRecordingAuditTrigger = document.getElementById('openRecordingAudit');
        setAdminRecordingModalVisible(modal, true);
        document.getElementById('closeRecordingAudit').focus();
    });
    document.getElementById('closeRecordingPlayback').addEventListener('click', closeAdminRecordingPlayback);
    document.getElementById('closeRecordingAudit').addEventListener('click', () => {
        setAdminRecordingModalVisible(document.getElementById('recordingAuditModal'), false);
        if (lastRecordingAuditTrigger) lastRecordingAuditTrigger.focus();
    });
    document.querySelectorAll('.admin-recordings-modal-backdrop').forEach((modal) => {
        modal.addEventListener('click', (event) => {
            if (event.target !== modal) return;
            if (modal.id === 'recordingPlaybackModal') closeAdminRecordingPlayback();
            else {
                setAdminRecordingModalVisible(modal, false);
                if (lastRecordingAuditTrigger) lastRecordingAuditTrigger.focus();
            }
        });
    });
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            closeAdminRecordingPlayback();
            setAdminRecordingModalVisible(document.getElementById('recordingAuditModal'), false);
            if (lastRecordingAuditTrigger) lastRecordingAuditTrigger.focus();
        }
    });
    window.addEventListener('storage', (event) => {
        if (!event.key || ADMIN_RECORDING_KEYS.includes(event.key) ||
            ADMIN_REQUEST_KEYS.includes(event.key) || event.key === ADMIN_RECORDING_ACCESS_LOGS_KEY) {
            renderAdminRecordings();
        }
    });
    renderAdminRecordings();
}

function validateAdminBadgeRules(rules) {
    if (!rules || !rules.active || !rules.warning || !rules.suspended) {
        return 'All three badge rule sets are required.';
    }
    const fields = [
        ['Active minimum rating', rules.active.minRating, 0, 5, false],
        ['Active maximum disputes', rules.active.maxDisputes, 0, Infinity, true],
        ['Active threshold', rules.active.threshold, 0, 100, true],
        ['Warning minimum rating', rules.warning.minRating, 0, 5, false],
        ['Warning maximum disputes', rules.warning.maxDisputes, 0, Infinity, true],
        ['Warning threshold', rules.warning.threshold, 0, 100, true],
        ['Suspended rating cutoff', rules.suspended.ratingBelow, 0, 5, false],
        ['Suspended dispute cutoff', rules.suspended.disputesAbove, 0, Infinity, true]
    ];
    for (const [label, value, minimum, maximum, integerOnly] of fields) {
        if (!Number.isFinite(value) || value < minimum || value > maximum ||
            (integerOnly && !Number.isInteger(value)) ||
            (!integerOnly && Math.abs(value * 10 - Math.round(value * 10)) > 0.000001)) {
            return `${label} must be ${integerOnly ? 'a valid non-negative whole number' : 'between 0 and 5 in increments of 0.1'}.`;
        }
    }
    if (rules.active.minRating < rules.warning.minRating) {
        return 'Active Min Rating must be greater than or equal to Warning Min Rating.';
    }
    if (rules.active.maxDisputes > rules.warning.maxDisputes) {
        return 'Active Max Disputes must be less than or equal to Warning Max Disputes.';
    }
    if (rules.active.threshold < rules.warning.threshold) {
        return 'Active Threshold must be greater than or equal to Warning Threshold.';
    }
    if (rules.suspended.ratingBelow > rules.warning.minRating) {
        return 'Suspended Rating cutoff must not exceed Warning Min Rating.';
    }
    if (rules.suspended.disputesAbove < rules.warning.maxDisputes) {
        return 'Suspended Dispute cutoff must be greater than or equal to Warning Max Disputes.';
    }
    return '';
}

function setAdminBadgeRuleInputs(rules) {
    document.getElementById('activeMinRating').value = rules.active.minRating;
    document.getElementById('activeMaxDisputes').value = rules.active.maxDisputes;
    document.getElementById('activeThreshold').value = rules.active.threshold;
    document.getElementById('warningMinRating').value = rules.warning.minRating;
    document.getElementById('warningMaxDisputes').value = rules.warning.maxDisputes;
    document.getElementById('warningThreshold').value = rules.warning.threshold;
    document.getElementById('suspendedRating').value = rules.suspended.ratingBelow;
    document.getElementById('suspendedDisputes').value = rules.suspended.disputesAbove;
}

function clearAdminBadgeRuleInputs() {
    document.getElementById('adminBadgeRulesForm').querySelectorAll('input').forEach((input) => {
        input.value = '';
    });
}

function readAdminBadgeRuleInputs() {
    const value = (id) => {
        const raw = document.getElementById(id).value.trim();
        return raw === '' ? NaN : Number(raw);
    };
    return {
        active: {
            minRating: value('activeMinRating'),
            maxDisputes: value('activeMaxDisputes'),
            threshold: value('activeThreshold')
        },
        warning: {
            minRating: value('warningMinRating'),
            maxDisputes: value('warningMaxDisputes'),
            threshold: value('warningThreshold')
        },
        suspended: {
            ratingBelow: value('suspendedRating'),
            disputesAbove: value('suspendedDisputes')
        }
    };
}

function readSavedAdminBadgeRules() {
    let raw;
    try {
        raw = localStorage.getItem(ADMIN_BADGE_RULES_KEY);
    } catch (error) {
        console.error('Unable to read saved badge rules:', error);
        throw new Error('Saved badge rules could not be read. Reset defaults to enter new rules.');
    }
    if (raw === null) return { rules: null, savedAt: '', isDefault: true };

    let saved;
    try {
        saved = JSON.parse(raw);
    } catch (error) {
        console.error('Unable to parse saved badge rules:', error);
        throw new Error('Saved badge rules are unreadable. Reset defaults to replace them.');
    }
    const rules = saved && saved.rules ? saved.rules : saved;
    const validationError = validateAdminBadgeRules(rules);
    if (validationError) {
        console.error('Stored badge rules are invalid:', validationError);
        throw new Error('Saved badge rules are invalid. Reset defaults to replace them.');
    }
    return { rules, savedAt: saved.savedAt || '', isDefault: false };
}

function readBadgeNumber(record, fields, minimum, maximum) {
    for (const field of fields) {
        const value = record && record[field];
        if (typeof value === 'number' && Number.isFinite(value) && value >= minimum && value <= maximum) {
            return value;
        }
        if (typeof value === 'string' && value.trim() && /^-?\d+(?:\.\d+)?$/.test(value.trim())) {
            const parsed = Number(value);
            if (Number.isFinite(parsed) && parsed >= minimum && parsed <= maximum) return parsed;
        }
    }
    return null;
}

function readBadgePercent(record) {
    const directPercentFields = ['completionRatePercent', 'completionPercentage', 'completionRate', 'successRate', 'n'];
    for (const field of directPercentFields) {
        const value = record && record[field];
        if (typeof value !== 'number' && typeof value !== 'string') continue;
        const text = String(value).trim();
        const percentText = text.endsWith('%') ? text.slice(0, -1).trim() : text;
        if (!/^\d+(?:\.\d+)?$/.test(percentText)) continue;
        let percent = Number(percentText);
        if (['completionRate', 'successRate'].includes(field) &&
            !text.endsWith('%') && percent >= 0 && percent <= 1) {
            percent *= 100;
        }
        if (percent >= 0 && percent <= 100) return percent;
    }

    const completed = readBadgeNumber(record, ['completedJobs', 'jobsCompleted', 'completedRequests', 'completedCount'], 0, Infinity);
    const total = readBadgeNumber(record, ['totalJobs', 'jobsTotal', 'totalRequests', 'requestCount', 'totalCount'], 0, Infinity);
    if (completed !== null && total !== null && total > 0 && completed <= total) {
        return (completed / total) * 100;
    }
    return null;
}

function readBadgeCollection(key, arrayProperties, allowSingleRecord) {
    let raw;
    try {
        raw = localStorage.getItem(key);
    } catch (error) {
        console.error(`Unable to read ${key}:`, error);
        throw new Error(`Unable to read ${key}; badge rules were not saved.`);
    }
    if (raw === null) return { exists: false, records: [] };

    let parsed;
    try {
        parsed = JSON.parse(raw);
    } catch (error) {
        console.error(`Unable to parse ${key}:`, error);
        throw new Error(`Stored ${key} data is invalid; badge rules were not saved.`);
    }

    let records = Array.isArray(parsed) ? parsed : null;
    if (!records && parsed && typeof parsed === 'object') {
        const property = arrayProperties.find((name) => Array.isArray(parsed[name]));
        if (property) records = parsed[property];
        else if (allowSingleRecord) records = [parsed];
    }
    if (!records) throw new Error(`Stored ${key} value is not a record list; badge rules were not saved.`);
    if (records.some((record) => !record || typeof record !== 'object' || Array.isArray(record))) {
        throw new Error(`Stored ${key} contains invalid records; badge rules were not saved.`);
    }
    return { exists: true, records, parsed, isArray: Array.isArray(parsed) };
}

function getBadgeRecordIdentity(record) {
    return firstRecordText(
        record.id,
        record.requestId,
        record.complaintId,
        record.disputeId,
        record.jobId
    ) || `record:${JSON.stringify(record)}`;
}

function getBadgeWorkshopMatchValues(workshop) {
    const ids = [
        workshop.id, workshop.workshopId, workshop.mechanicId,
        workshop.providerId, workshop.shopId, workshop.cnic, workshop.cnicNumber
    ].map((value) => String(value || '').trim().toLowerCase()).filter(Boolean);
    const names = [
        workshop.name, workshop.workshopName, workshop.mechanicName, workshop.businessName
    ].map((value) => String(value || '').trim().toLowerCase()).filter(Boolean);
    return { ids: new Set(ids), names: new Set(names) };
}

function badgeRecordMatchesWorkshop(record, matchValues) {
    const workshop = record.workshop && typeof record.workshop === 'object' ? record.workshop : {};
    const mechanic = record.mechanic && typeof record.mechanic === 'object' ? record.mechanic : {};
    const parties = record.parties && typeof record.parties === 'object' ? record.parties : {};
    const partyMechanic = parties.mechanic && typeof parties.mechanic === 'object' ? parties.mechanic : {};
    const ids = [
        record.workshopId, record.mechanicId, record.providerId, record.shopId,
        record.serviceProviderId, record.assignedWorkshopId, workshop.id, workshop.workshopId,
        mechanic.id, mechanic.workshopId, partyMechanic.id, partyMechanic.workshopId,
        record.cnic, record.cnicNumber
    ].map((value) => String(value || '').trim().toLowerCase()).filter(Boolean);
    if (ids.some((id) => matchValues.ids.has(id))) return true;
    const names = [
        record.workshopName, record.mechanicName, record.providerName, record.shopName,
        record.respondentName, typeof record.mechanic === 'string' ? record.mechanic : '',
        typeof record.workshop === 'string' ? record.workshop : '',
        workshop.name, workshop.workshopName, mechanic.name, mechanic.workshopName,
        partyMechanic.name, typeof parties.mechanic === 'string' ? parties.mechanic : ''
    ].map((value) => String(value || '').trim().toLowerCase()).filter(Boolean);
    return names.some((name) => matchValues.names.has(name));
}

function getBadgeRequestRecords() {
    const keys = ['roadrelief_requests', 'roadRelief_requests', 'roadrelief_bookings'];
    const records = [];
    let exists = false;
    keys.forEach((key) => {
        const collection = readBadgeCollection(key, ['requests', 'records', 'items', 'data'], true);
        exists = exists || collection.exists;
        records.push(...collection.records);
    });
    const unique = new Map();
    records.forEach((record, index) => unique.set(getBadgeRecordIdentity(record, index), record));
    return { exists, records: Array.from(unique.values()) };
}

function getBadgeDisputeRecords(requestRecords) {
    const keys = [
        'roadrelief_complaints', 'roadRelief_complaints',
        'roadrelief_disputes', 'roadRelief_disputes'
    ];
    const records = [];
    let sourceExists = false;
    let flaggedRequestExists = false;
    keys.forEach((key) => {
        const collection = readBadgeCollection(key, ['complaints', 'disputes', 'records', 'items', 'data'], true);
        sourceExists = sourceExists || collection.exists;
        records.push(...collection.records);
    });
    requestRecords.forEach((record) => {
        if (isFlaggedRequestComplaint(record)) {
            records.push(record);
            flaggedRequestExists = true;
        }
    });
    const unique = new Map();
    records.forEach((record, index) => unique.set(getBadgeRecordIdentity(record, index), record));
    return {
        exists: sourceExists || flaggedRequestExists,
        records: Array.from(unique.values())
    };
}

function getBadgeWorkshopRating(workshop, matchingRequests) {
    const directRating = readBadgeNumber(workshop, ['rating', 'averageRating', 'avgRating', 'ratingAverage'], 0, 5);
    if (directRating !== null) return directRating;
    const ratings = matchingRequests
        .map((request) => readBadgeNumber(request, ['rating', 'userRating', 'reviewRating'], 0, 5))
        .filter((rating) => rating !== null);
    if (!ratings.length) return null;
    return ratings.reduce((total, rating) => total + rating, 0) / ratings.length;
}

function getBadgeWorkshopDisputeCount(workshop, matchingDisputes, hasDisputeSource) {
    const directCount = readBadgeNumber(
        workshop,
        ['disputeCount', 'complaintCount', 'disputes', 'complaints', 'numberOfDisputes', 'numberOfComplaints'],
        0,
        Infinity
    );
    if (directCount !== null && Number.isInteger(directCount)) return directCount;
    if (Array.isArray(workshop.disputes)) return workshop.disputes.length;
    if (Array.isArray(workshop.complaints)) return workshop.complaints.length;
    return hasDisputeSource ? matchingDisputes.length : null;
}

function getBadgeWorkshopCompletionRate(workshop, matchingRequests) {
    const directRate = readBadgePercent(workshop);
    if (directRate !== null) return directRate;
    if (!matchingRequests.length) return null;
    const completed = matchingRequests.filter((request) =>
        ['completed', 'complete', 'done'].includes(String(request.status || '').trim().toLowerCase())
    ).length;
    return (completed / matchingRequests.length) * 100;
}

function evaluateAdminWorkshopBadge(workshop, matchingRequests, matchingDisputes, hasDisputeSource, rules, evaluatedAt) {
    const rating = getBadgeWorkshopRating(workshop, matchingRequests);
    const disputeCount = getBadgeWorkshopDisputeCount(workshop, matchingDisputes, hasDisputeSource);
    const completionRate = getBadgeWorkshopCompletionRate(workshop, matchingRequests);
    let status = 'outside_rules';
    let badge = 'UNCLASSIFIED';

    if ((rating !== null && rating < rules.suspended.ratingBelow) ||
        (disputeCount !== null && disputeCount > rules.suspended.disputesAbove)) {
        status = 'suspended';
        badge = 'SUSPENDED';
    } else if (rating !== null && disputeCount !== null && completionRate !== null &&
        rating >= rules.active.minRating &&
        disputeCount <= rules.active.maxDisputes &&
        completionRate >= rules.active.threshold) {
        status = 'active_verified';
        badge = 'ACTIVE / VERIFIED';
    } else if (rating !== null && disputeCount !== null && completionRate !== null &&
        rating >= rules.warning.minRating &&
        disputeCount <= rules.warning.maxDisputes &&
        completionRate >= rules.warning.threshold) {
        status = 'warning';
        badge = 'WARNING';
    } else if (rating === null || disputeCount === null || completionRate === null) {
        status = 'insufficient_data';
    }

    return {
        ...workshop,
        computedBadge: badge,
        computedBadgeStatus: status,
        badgeEvaluatedAt: evaluatedAt,
        badgeEvaluation: { rating, disputeCount, completionRate }
    };
}

function prepareAdminBadgeWorkshopUpdates(rules, evaluatedAt) {
    const workshopStore = readBadgeCollection(
        'roadrelief_workshops',
        ['workshops', 'mechanics', 'records', 'items', 'data'],
        true
    );
    if (!workshopStore.exists || workshopStore.records.length === 0) {
        return { workshopStore, updates: [], counts: { active_verified: 0, warning: 0, suspended: 0, other: 0 } };
    }
    const requestStore = getBadgeRequestRecords();
    const disputeStore = getBadgeDisputeRecords(requestStore.records);

    const updates = workshopStore.records.map((workshop) => {
        const matchValues = getBadgeWorkshopMatchValues(workshop);
        const matchingRequests = requestStore.records.filter((record) => badgeRecordMatchesWorkshop(record, matchValues));
        const matchingDisputes = disputeStore.records.filter((record) => badgeRecordMatchesWorkshop(record, matchValues));
        return evaluateAdminWorkshopBadge(
            workshop,
            matchingRequests,
            matchingDisputes,
            disputeStore.exists,
            rules,
            evaluatedAt
        );
    });
    const counts = { active_verified: 0, warning: 0, suspended: 0, other: 0 };
    updates.forEach((workshop) => {
        const status = workshop.computedBadgeStatus;
        if (Object.prototype.hasOwnProperty.call(counts, status)) counts[status] += 1;
        else counts.other += 1;
    });
    return { workshopStore, updates, counts };
}

function initializeAdminBadges() {
    const page = document.getElementById('adminBadges');
    if (!page) return;

    const feedback = document.getElementById('adminBadgeRuleFeedback');
    const saveStatus = document.getElementById('adminBadgeSaveStatus');
    const logoutButton = document.getElementById('adminLogoutButton');
    if (logoutButton) {
        logoutButton.addEventListener('click', () => {
            try {
                localStorage.removeItem(ADMIN_SESSION_KEY);
            } catch (error) {
                console.error('Unable to clear the admin session:', error);
                feedback.textContent = 'Unable to clear the admin session.';
                return;
            }
            window.location.replace('login.html');
        });
    }

    try {
        const saved = readSavedAdminBadgeRules();
        if (saved.rules) setAdminBadgeRuleInputs(saved.rules);
        if (saved.savedAt) {
            saveStatus.textContent = `Last saved ${formatAdminRecordingDateTime(saved.savedAt)}.`;
        } else if (saved.isDefault) {
            saveStatus.textContent = 'No saved rules. Enter all thresholds before saving.';
        }
    } catch (error) {
        clearAdminBadgeRuleInputs();
        feedback.textContent = error.message;
    }

    document.getElementById('resetBadgeRules').addEventListener('click', () => {
        try {
            localStorage.removeItem(ADMIN_BADGE_RULES_KEY);
            clearAdminBadgeRuleInputs();
            feedback.textContent = '';
            saveStatus.textContent = 'Saved rules cleared. Enter all thresholds before saving.';
        } catch (error) {
            console.error('Unable to clear saved badge rules:', error);
            clearAdminBadgeRuleInputs();
            feedback.textContent = 'Inputs were cleared, but saved rules could not be removed from localStorage.';
            saveStatus.textContent = '';
        }
    });

    document.getElementById('adminBadgeRulesForm').addEventListener('submit', (event) => {
        event.preventDefault();
        feedback.textContent = '';
        saveStatus.textContent = '';
        const rules = readAdminBadgeRuleInputs();
        const validationError = validateAdminBadgeRules(rules);
        if (validationError) {
            feedback.textContent = validationError;
            return;
        }

        const savedAt = new Date().toISOString();
        const savedRules = { ...rules, savedAt };
        let prepared;
        try {
            prepared = prepareAdminBadgeWorkshopUpdates(rules, savedAt);
        } catch (error) {
            console.error('Unable to evaluate workshop badge rules:', error);
            feedback.textContent = error.message || 'Workshop data could not be evaluated. Rules were not saved.';
            return;
        }

        try {
            localStorage.setItem(ADMIN_BADGE_RULES_KEY, JSON.stringify(savedRules));
        } catch (error) {
            console.error('Unable to save badge rules:', error);
            feedback.textContent = 'Badge rules could not be saved to localStorage.';
            return;
        }

        if (prepared.workshopStore.exists && prepared.updates.length) {
            let updatedStore;
            if (prepared.workshopStore.isArray) {
                updatedStore = prepared.updates;
            } else {
                updatedStore = { ...prepared.workshopStore.parsed };
                const property = ['workshops', 'mechanics', 'records', 'items', 'data']
                    .find((name) => Array.isArray(updatedStore[name]));
                if (property) updatedStore[property] = prepared.updates;
                else updatedStore = prepared.updates[0];
            }
            try {
                localStorage.setItem('roadrelief_workshops', JSON.stringify(updatedStore));
            } catch (error) {
                console.error('Rules were saved, but workshop badge metadata could not be updated:', error);
                feedback.textContent = 'Rules were saved, but workshop badge metadata could not be updated.';
                return;
            }
        }

        const counts = prepared.counts;
        const evaluatedCount = prepared.updates.length;
        const savedTime = formatAdminRecordingDateTime(savedAt);
        const summary = evaluatedCount
            ? ` Evaluated ${evaluatedCount} stored workshop${evaluatedCount === 1 ? '' : 's'}: ${counts.active_verified} active/verified, ${counts.warning} warning, ${counts.suspended} suspended, ${counts.other} unclassified.`
            : ' No stored workshops were available to evaluate.';
        saveStatus.textContent = `Rules saved at ${savedTime}.${summary}`;
    });
}

function initializeAdminRouteGuard() {
    if (isAdminLoginRoute()) {
        initializeAdminLogin();
        return;
    }
    if (!readAdminSession()) {
        window.location.replace('login.html');
        return;
    }
    if (document.getElementById('adminBadges')) initializeAdminBadges();
    else if (document.getElementById('adminRecordings')) initializeAdminRecordings();
    else if (document.getElementById('adminWorkshops')) initializeAdminWorkshops();
    else if (document.getElementById('adminComplaints')) initializeAdminComplaints();
    else initializeAdminDashboard();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeAdminRouteGuard, { once: true });
} else {
    initializeAdminRouteGuard();
}
(function wireAdminDashboardAndLogout() {
  const path = window.location.pathname.toLowerCase();

  // Logout button wire
  document.addEventListener('click', async (event) => {
    const logoutBtn = event.target.closest('#logoutBtn, [data-action="logout"], .logout-btn, button');
    if (!logoutBtn) return;
    const label = (logoutBtn.textContent || '').trim().toLowerCase();
    const isLogout =
      logoutBtn.id === 'logoutBtn' ||
      logoutBtn.dataset.action === 'logout' ||
      logoutBtn.classList.contains('logout-btn') ||
      label === 'logout';
    if (!isLogout) return;

    event.preventDefault();
    try {
      await adminApi('logout.php', { method: 'POST' });
    } catch (_) {
      // ignore network error on logout
    }
    window.location.href = 'login.html';
  });

  // Dashboard stats wire
  if (!path.endsWith('/admin/dashboard.html') && !path.endsWith('dashboard.html')) {
    return;
  }

  window.addEventListener('DOMContentLoaded', async () => {
    try {
      const { status, data } = await adminApi('dashboard.php');
      if (status !== 200 || !data.success || !data.stats) return;

      const stats = data.stats;
      const setCardNumber = (matchers, value) => {
        const cards = document.querySelectorAll('.card, .stat-card, .metric-card, [class*="stat"], [class*="card"]');
        for (const card of cards) {
          const text = (card.textContent || '').toLowerCase();
          if (!matchers.some((m) => text.includes(m))) continue;

          const candidates = Array.from(card.querySelectorAll('*')).filter((el) => {
            if (el.children.length > 0) return false;
            const t = (el.textContent || '').trim();
            return /^\d+$/.test(t);
          });

          if (candidates.length > 0) {
            candidates.sort((a, b) => {
              const sa = parseFloat(getComputedStyle(a).fontSize) || 0;
              const sb = parseFloat(getComputedStyle(b).fontSize) || 0;
              return sb - sa;
            });
            candidates[0].textContent = String(value);
            return;
          }
        }
      };

      setCardNumber(['total requests', 'requests'], stats.totalRequests ?? 0);
      setCardNumber(['active now', 'active'], stats.activeRequests ?? 0);
      setCardNumber(['open complaints', 'complaints'], stats.openComplaints ?? 0);
    } catch (_) {
      // adminApi already redirects on 401
    }
  });
})();
(function wireAdminComplaints() {
  const path = window.location.pathname.toLowerCase();
  if (!path.endsWith('/admin/complaints.html') && !path.endsWith('complaints.html')) {
    return;
  }

  let latestComplaints = [];

  async function loadComplaints() {
    try {
      const { status, data } = await adminApi('complaints.php');
      if (status !== 200 || !data.success) return;
      latestComplaints = Array.isArray(data.complaints) ? data.complaints : [];
      window.__rrAdminComplaints = latestComplaints;
      document.dispatchEvent(
        new CustomEvent('rr:complaints-loaded', { detail: { complaints: latestComplaints } })
      );
    } catch (_) {}
  }

  async function syncComplaintUpdate(payload) {
    if (!payload || !payload.id) return;
    try {
      await adminApi('complaints.php', {
        method: 'POST',
        body: JSON.stringify({
          action: 'update',
          id: String(payload.id),
          status: payload.status,
          resolutionNotes: payload.resolutionNotes ?? '',
          assignedAdmin: payload.assignedAdmin ?? ''
        })
      });
      await loadComplaints();
    } catch (_) {}
  }

  window.rrSyncComplaintUpdate = syncComplaintUpdate;

  // Save/Update buttons par hook taake backend JSON file bhi update ho
  document.addEventListener('click', async (event) => {
    const btn = event.target.closest('button, [role="button"]');
    if (!btn) return;
    const text = (btn.textContent || '').trim().toLowerCase();
    if (!['save', 'update', 'resolve', 'close', 'mark resolved', 'save changes'].includes(text)) {
      return;
    }

    const row = btn.closest('tr, .complaint-card, .card, [data-complaint-id], [data-id]');
    if (!row) return;

    const id =
      row.dataset.complaintId ||
      row.dataset.id ||
      row.querySelector('[data-complaint-id], [data-id]')?.dataset?.complaintId ||
      row.querySelector('[data-complaint-id], [data-id]')?.dataset?.id ||
      '';
    if (!id) return;

    const statusEl = row.querySelector('select[name*="status" i], select');
    const notesEl = row.querySelector('textarea, input[name*="note" i], input[name*="resolution" i]');

    await syncComplaintUpdate({
      id,
      status: statusEl ? statusEl.value : 'resolved',
      resolutionNotes: notesEl ? notesEl.value : ''
    });
  });

  window.addEventListener('DOMContentLoaded', loadComplaints);
})();
(function wireAdminWorkshops() {
  const path = window.location.pathname.toLowerCase();
  if (!path.endsWith('/admin/workshops.html') && !path.endsWith('workshops.html')) {
    return;
  }

  let latestWorkshops = [];

  async function loadWorkshops() {
    try {
      const { status, data } = await adminApi('workshops.php');
      if (status !== 200 || !data.success) return;
      latestWorkshops = Array.isArray(data.workshops) ? data.workshops : [];
      window.__rrAdminWorkshops = latestWorkshops;
      document.dispatchEvent(
        new CustomEvent('rr:workshops-loaded', { detail: { workshops: latestWorkshops } })
      );
    } catch (_) {}
  }

  async function syncWorkshopStatus(ids, status, rejectionReason = '') {
    const cleanIds = (Array.isArray(ids) ? ids : [ids]).map((x) => String(x || '').trim()).filter(Boolean);
    if (!cleanIds.length) return;
    try {
      await adminApi('workshops.php', {
        method: 'POST',
        body: JSON.stringify({
          action: 'status',
          ids: cleanIds,
          status,
          rejectionReason
        })
      });
      await loadWorkshops();
    } catch (_) {}
  }

  window.rrSyncWorkshopStatus = syncWorkshopStatus;

  document.addEventListener('click', async (event) => {
    const btn = event.target.closest('button, [role="button"]');
    if (!btn) return;
    const label = (btn.textContent || '').trim().toLowerCase();

    let nextStatus = '';
    if (['approve', 'verify', 'approve workshop', 'verify workshop'].includes(label)) {
      nextStatus = 'verified';
    } else if (['reject', 'reject workshop', 'confirm reject'].includes(label)) {
      nextStatus = 'rejected';
    } else if (['suspend', 'suspend workshop'].includes(label)) {
      nextStatus = 'suspended';
    }
    if (!nextStatus) return;

    const row = btn.closest('tr, .workshop-card, .card, [data-workshop-id], [data-id]');
    const id =
      row?.dataset?.workshopId ||
      row?.dataset?.id ||
      row?.querySelector('[data-workshop-id], [data-id]')?.dataset?.workshopId ||
      row?.querySelector('[data-workshop-id], [data-id]')?.dataset?.id ||
      '';
    if (!id) return;

    const reasonInput = document.querySelector('textarea[name*="reason" i], input[name*="reason" i], #rejectionReason');
    const reason = nextStatus === 'rejected' ? (reasonInput?.value || '').trim() : '';

    await syncWorkshopStatus([id], nextStatus, reason);
  });

  window.addEventListener('DOMContentLoaded', loadWorkshops);
})();
(function wireAdminRecordings() {
  const path = window.location.pathname.toLowerCase();
  if (!path.endsWith('/admin/recordings.html') && !path.endsWith('recordings.html')) {
    return;
  }

  let latestRecordings = [];
  let latestAccessLogs = [];

  async function loadRecordings() {
    try {
      const { status, data } = await adminApi('recordings.php');
      if (status !== 200 || !data.success) return;
      latestRecordings = Array.isArray(data.recordings) ? data.recordings : [];
      latestAccessLogs = Array.isArray(data.accessLogs) ? data.accessLogs : [];
      window.__rrAdminRecordings = latestRecordings;
      window.__rrAdminRecordingLogs = latestAccessLogs;
      document.dispatchEvent(
        new CustomEvent('rr:recordings-loaded', {
          detail: { recordings: latestRecordings, accessLogs: latestAccessLogs }
        })
      );
    } catch (_) {}
  }

  async function logRecordingAccess(requestId = '', sessionId = '') {
    if (!requestId && !sessionId) return;
    try {
      const { status, data } = await adminApi('recordings.php', {
        method: 'POST',
        body: JSON.stringify({
          action: 'log_access',
          requestId: String(requestId),
          sessionId: String(sessionId)
        })
      });
      if (status === 200 && Array.isArray(data.accessLogs)) {
        latestAccessLogs = data.accessLogs;
        window.__rrAdminRecordingLogs = latestAccessLogs;
      }
    } catch (_) {}
  }

  window.rrLogRecordingAccess = logRecordingAccess;

  document.addEventListener('click', async (event) => {
    const btn = event.target.closest('button, [role="button"], a');
    if (!btn) return;
    const label = (btn.textContent || '').trim().toLowerCase();
    if (!['play', 'listen', 'view log', 'audit', 'open recording'].includes(label)) {
      return;
    }

    const row = btn.closest('tr, .recording-card, .card, [data-request-id], [data-session-id], [data-id]');
    if (!row) return;

    const requestId =
      row.dataset.requestId ||
      row.querySelector('[data-request-id]')?.dataset?.requestId ||
      '';
    const sessionId =
      row.dataset.sessionId ||
      row.dataset.id ||
      row.querySelector('[data-session-id], [data-id]')?.dataset?.sessionId ||
      row.querySelector('[data-session-id], [data-id]')?.dataset?.id ||
      '';

    await logRecordingAccess(requestId, sessionId);
  });

  window.addEventListener('DOMContentLoaded', loadRecordings);
})();
(function wireAdminBadges() {
  const path = window.location.pathname.toLowerCase();
  if (!path.endsWith('/admin/badges.html') && !path.endsWith('badges.html')) {
    return;
  }

  let latestRules = null;

  async function loadBadgeRules() {
    try {
      const { status, data } = await adminApi('badge-rules.php');
      if (status !== 200 || !data.success) return;
      latestRules = data.rules || data.badgeRules || null;
      window.__rrAdminBadgeRules = latestRules;
      document.dispatchEvent(
        new CustomEvent('rr:badge-rules-loaded', { detail: { rules: latestRules } })
      );
    } catch (_) {}
  }

  async function saveBadgeRules(rulesPayload) {
    if (!rulesPayload || typeof rulesPayload !== 'object') return;
    try {
      const { status, data } = await adminApi('badge-rules.php', {
        method: 'POST',
        body: JSON.stringify({
          action: 'save',
          rules: rulesPayload
        })
      });
      if (status === 200 && data.success) {
        latestRules = data.rules || rulesPayload;
        window.__rrAdminBadgeRules = latestRules;
      }
    } catch (_) {}
  }

  window.rrSaveBadgeRules = saveBadgeRules;

  document.addEventListener('click', async (event) => {
    const btn = event.target.closest('button, [role="button"]');
    if (!btn) return;
    const label = (btn.textContent || '').trim().toLowerCase();
    if (!['save', 'save rules', 'save changes', 'update rules', 'apply'].includes(label)) {
      return;
    }

    const inputs = Array.from(document.querySelectorAll('input, select, textarea'));
    if (!inputs.length) return;

    const rules = Object.assign({}, latestRules || {});
    for (const input of inputs) {
      const key = (input.name || input.id || input.dataset.ruleKey || '').trim();
      if (!key) continue;
      if (input.type === 'checkbox') {
        rules[key] = input.checked;
      } else if (input.type === 'number') {
        rules[key] = Number(input.value);
      } else {
        rules[key] = input.value;
      }
    }

    await saveBadgeRules(rules);
  });

  window.addEventListener('DOMContentLoaded', loadBadgeRules);
})();