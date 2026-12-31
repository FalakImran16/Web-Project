function readStorage(key, fallbackValue) {
    const fallback = arguments.length > 1 ? fallbackValue : null;
    if (typeof key !== 'string' || !key.trim()) {
        console.warn('readStorage requires a non-empty storage key.');
        return fallback;
    }

    try {
        const raw = window.localStorage.getItem(key);
        return raw === null ? fallback : JSON.parse(raw);
    } catch (error) {
        console.warn(`Unable to read localStorage key "${key}":`, error);
        return fallback;
    }
}

function writeStorage(key, value) {
    if (typeof key !== 'string' || !key.trim()) {
        console.error('writeStorage requires a non-empty storage key.');
        return false;
    }

    let serialized;
    try {
        serialized = JSON.stringify(value);
    } catch (error) {
        console.error(`Unable to serialize localStorage key "${key}":`, error);
        return false;
    }
    if (typeof serialized !== 'string') {
        console.error(`Unable to serialize a value for localStorage key "${key}".`);
        return false;
    }

    try {
        window.localStorage.setItem(key, serialized);
        return true;
    } catch (error) {
        console.error(`Unable to write localStorage key "${key}":`, error);
        return false;
    }
}

function escapeHtml(value) {
    const replacements = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    };
    return String(value === null || value === undefined ? '' : value)
        .replace(/[&<>"']/g, (character) => replacements[character]);
}

function readStorageValue(storageType, key) {
    try {
        const storage = storageType === 'session' ? window.sessionStorage : window.localStorage;
        return storage.getItem(key);
    } catch (error) {
        console.warn(`Unable to read storage key "${key}":`, error);
        return null;
    }
}

function countStoredRecords(value, collectionNames) {
    if (Array.isArray(value)) return value.length;
    if (!value || typeof value !== 'object') return 0;
    for (const name of collectionNames) {
        if (Array.isArray(value[name])) return value[name].length;
    }
    return 0;
}

function getStoredCollectionCount(keys, collectionNames) {
    for (const key of keys) {
        const value = readStorage(key, null);
        if (value !== null) return countStoredRecords(value, collectionNames);
    }
    return 0;
}

function readSessionObject(key, storageType) {
    const raw = readStorageValue(storageType, key);
    if (!raw) return null;
    try {
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (error) {
        console.warn(`Unable to parse session key "${key}":`, error);
        return null;
    }
}

function getPortalSummary() {
    const adminSession = readStorage('roadrelief_admin_session', null);
    const adminActive = Boolean(
        adminSession &&
        adminSession.authenticated === true &&
        adminSession.role === 'admin' &&
        Number.isFinite(adminSession.expiresAt) &&
        adminSession.expiresAt > Date.now()
    );

    const mechanicSession = readSessionObject('roadrelief_active_mechanic', 'session') ||
        readSessionObject('roadrelief_active_mechanic', 'local');
    const mechanicActive = Boolean(mechanicSession && mechanicSession.verified === true);
    const userActive = readStorageValue('session', 'roadRelief_verified') === 'true' ||
        Boolean(readStorageValue('session', 'roadRelief_auth_token'));

    return {
        user: { active: userActive, status: userActive ? 'Active' : 'Inactive' },
        mechanic: { active: mechanicActive, status: mechanicActive ? 'Active' : 'Inactive' },
        admin: { active: adminActive, status: adminActive ? 'Active' : 'Inactive' },
        requests: getStoredCollectionCount(
            ['roadrelief_requests', 'roadRelief_requests', 'roadrelief_bookings'],
            ['requests', 'records', 'items', 'data']
        ),
        workshops: getStoredCollectionCount(
            ['roadrelief_workshops', 'roadRelief_workshops'],
            ['workshops', 'mechanics', 'records', 'items', 'data']
        ),
        mechanics: getStoredCollectionCount(
            ['roadrelief_mechanics'],
            ['mechanics', 'records', 'items', 'data']
        )
    };
}

function getAdminPortalEntryPath() {
    return getPortalSummary().admin.active ? 'admin/dashboard.html' : 'admin/login.html';
}

function initializePortalHub() {
    const adminLink = document.getElementById('adminPortalLink');
    if (!adminLink) return;

    const summary = getPortalSummary();
    document.getElementById('userPortalStatus').textContent = summary.user.status;
    document.getElementById('mechanicPortalStatus').textContent = summary.mechanic.status;
    document.getElementById('adminPortalStatus').textContent = summary.admin.status;
    document.getElementById('portalRequestCount').textContent = String(summary.requests);
    document.getElementById('portalWorkshopCount').textContent = String(summary.workshops);
    adminLink.href = getAdminPortalEntryPath();
}

window.readStorage = readStorage;
window.writeStorage = writeStorage;
window.escapeHtml = escapeHtml;
window.getPortalSummary = getPortalSummary;
window.getAdminPortalEntryPath = getAdminPortalEntryPath;
window.RoadReliefApp = Object.freeze({
    readStorage,
    writeStorage,
    escapeHtml,
    getPortalSummary,
    getAdminPortalEntryPath
});

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializePortalHub, { once: true });
} else {
    initializePortalHub();
}
