/**
 * RoadRelief - Mechanic Portal API Connection
 * Pure Vanilla JS (uses PHP Session cookies via credentials: 'include')
 */

const IS_LOCAL_MECHANIC_HOST =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
const MECHANIC_API_BASE = IS_LOCAL_MECHANIC_HOST
    ? 'http://localhost/Web-Project/road-assistance-backend/mechanic/api/'
    : 'https://web-project-73n7.onrender.com/mechanic/api/';

document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('mechanicLoginForm');
    if (loginForm) {
        initMechanicLoginApi(loginForm);
    }

    const dashboardContainer = document.getElementById('mechanicDashboardContainer');
    if (dashboardContainer) {
        initMechanicDashboardApi();
    }

    if (document.getElementById('mechanicNavigationContainer')) {
        initNavigationApi();
    }
    if (document.getElementById('mechanicCompleteContainer')) {
        initCompleteJobApi();
    }
    if (document.getElementById('mechanicEarningsContainer')) {
        initEarningsApi();
    }

    // Dashboard "Done" tab switching
    const navDone = document.getElementById('mechNavDone');
    const navPending = document.getElementById('mechNavPending');
    const viewPending = document.getElementById('mechViewPending');
    const viewDone = document.getElementById('mechViewDone');

    if (navDone && viewPending && viewDone) {
        navDone.addEventListener('click', async (e) => {
            e.preventDefault();
            viewPending.classList.add('hidden');
            viewDone.classList.remove('hidden');
            if (navPending) navPending.classList.remove('active');
            navDone.classList.add('active');
            await loadDoneJobs();
        });
    }
    if (navPending && viewPending && viewDone) {
        navPending.addEventListener('click', (e) => {
            e.preventDefault();
            viewDone.classList.add('hidden');
            viewPending.classList.remove('hidden');
            if (navDone) navDone.classList.remove('active');
            navPending.classList.add('active');
        });
    }
});

/* ==========================================================================
   Helpers
   ========================================================================== */

function formatCnicValue(rawValue) {
    const digits = String(rawValue || '').replace(/\D/g, '').slice(0, 13);
    if (digits.length <= 5) return digits;
    if (digits.length <= 12) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
    return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
}

function normalizeCnicDigits(rawValue) {
    return String(rawValue || '').replace(/\D/g, '');
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text == null ? '' : String(text);
    return div.innerHTML;
}

async function parseJsonSafe(response) {
    const raw = await response.text();
    if (!raw) return null;
    try {
        return JSON.parse(raw);
    } catch (_) {
        return null;
    }
}

/* ==========================================================================
   Screen MEC-01: Mechanic Login & Registration Drawer
   ========================================================================== */

function initMechanicLoginApi(loginForm) {
    const cnicInput = document.getElementById('mechanicCnicInput');
    const cnicError = document.getElementById('mechanicCnicError');
    const passwordInput = document.getElementById('mechanicPasswordInput');
    const passwordError = document.getElementById('mechanicPasswordError');
    const authError = document.getElementById('mechanicAuthError');
    const authErrorText = document.getElementById('mechanicAuthErrorText');
    const loginBtn = document.getElementById('mechanicLoginBtn');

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
    const registerSubmitBtn = document.getElementById('registerMechanicSubmitBtn');

    function hideLoginErrors() {
        if (cnicError) cnicError.classList.add('hidden');
        if (passwordError) passwordError.classList.add('hidden');
        if (authError) authError.classList.add('hidden');
        if (cnicInput) cnicInput.classList.remove('input-error');
        if (passwordInput) passwordInput.classList.remove('input-error');
    }

    function hideRegisterErrors() {
        if (registerError) registerError.classList.add('hidden');
    }

    [cnicInput, regCnicInput].forEach((input) => {
        if (!input) return;
        input.addEventListener('input', () => {
            input.value = formatCnicValue(input.value);
        });
    });

    if (cnicInput) cnicInput.addEventListener('input', hideLoginErrors);
    if (passwordInput) passwordInput.addEventListener('input', hideLoginErrors);

    // Login Submit -> login.php
    loginForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        hideLoginErrors();

        const cnicDigits = cnicInput ? normalizeCnicDigits(cnicInput.value) : '';
        const passwordVal = passwordInput ? passwordInput.value : '';

        let hasError = false;
        if (cnicDigits.length !== 13) {
            if (cnicError) cnicError.classList.remove('hidden');
            if (cnicInput) {
                cnicInput.classList.add('input-error');
                cnicInput.focus();
            }
            hasError = true;
        }
        if (!passwordVal) {
            if (passwordError) passwordError.classList.remove('hidden');
            if (passwordInput) {
                passwordInput.classList.add('input-error');
                if (!hasError) passwordInput.focus();
            }
            hasError = true;
        }
        if (hasError) return;

        if (loginBtn) loginBtn.disabled = true;

        try {
            const response = await fetch(MECHANIC_API_BASE + 'login.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    cnic: cnicDigits,
                    password: passwordVal
                })
            });

            const data = await parseJsonSafe(response);

            if (!response.ok || !data || !data.ok) {
                if (authError && authErrorText) {
                    authErrorText.textContent = (data && data.error) || 'Login failed. Please try again.';
                    authError.classList.remove('hidden');
                }
                if (loginBtn) loginBtn.disabled = false;
                return;
            }

            window.location.href = 'dashboard.html';
        } catch (err) {
            if (authError && authErrorText) {
                authErrorText.textContent = 'Unable to connect to server. Please check XAMPP.';
                authError.classList.remove('hidden');
            }
            if (loginBtn) loginBtn.disabled = false;
        }
    });

    // Register Drawer Toggle
    if (toggleRegisterBtn && registerDrawer) {
        toggleRegisterBtn.addEventListener('click', () => {
            const isHidden = registerDrawer.classList.contains('hidden');
            registerDrawer.classList.toggle('hidden', !isHidden);
            toggleRegisterBtn.setAttribute('aria-expanded', String(isHidden));
            hideRegisterErrors();
            if (isHidden && regWorkshopName) {
                setTimeout(() => regWorkshopName.focus(), 40);
            }
        });
    }

    // Register Submit -> register.php
    if (registerForm) {
        registerForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            hideRegisterErrors();

            const workshopName = regWorkshopName ? regWorkshopName.value.trim() : '';
            const mechanicName = regMechanicName ? regMechanicName.value.trim() : '';
            const cnicDigits = regCnicInput ? normalizeCnicDigits(regCnicInput.value) : '';
            const passwordVal = regPasswordInput ? regPasswordInput.value : '';
            const phoneVal = regPhoneInput ? regPhoneInput.value.trim() : '';
            const addressVal = regAddressInput ? regAddressInput.value.trim() : '';

            if (!workshopName || !mechanicName || cnicDigits.length !== 13 || !passwordVal) {
                if (registerError && registerErrorText) {
                    registerErrorText.textContent = 'Please enter workshop name, mechanic name, valid 13-digit CNIC, and password.';
                    registerError.classList.remove('hidden');
                }
                return;
            }

            if (registerSubmitBtn) registerSubmitBtn.disabled = true;

            try {
                const response = await fetch(MECHANIC_API_BASE + 'register.php', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({
                        workshop_name: workshopName,
                        mechanic_name: mechanicName,
                        cnic: cnicDigits,
                        password: passwordVal,
                        phone: phoneVal,
                        address: addressVal
                    })
                });

                const data = await parseJsonSafe(response);

                if (!response.ok || !data || !data.ok) {
                    if (registerError && registerErrorText) {
                        registerErrorText.textContent = (data && data.error) || 'Registration failed. Please try again.';
                        registerError.classList.remove('hidden');
                    }
                    if (registerSubmitBtn) registerSubmitBtn.disabled = false;
                    return;
                }

                if (cnicInput) cnicInput.value = formatCnicValue(cnicDigits);
                if (passwordInput) passwordInput.value = '';
                registerForm.reset();
                if (registerDrawer) registerDrawer.classList.add('hidden');
                if (toggleRegisterBtn) toggleRegisterBtn.setAttribute('aria-expanded', 'false');
                if (registerSubmitBtn) registerSubmitBtn.disabled = false;

                if (authError && authErrorText) {
                    authErrorText.textContent = 'Registration submitted! Please wait for admin verification.';
                    authError.classList.remove('hidden');
                }
            } catch (err) {
                if (registerError && registerErrorText) {
                    const detail = err && err.message ? ` (${err.message})` : '';
                    registerErrorText.textContent = `Unable to reach registration server${detail}. Make sure Apache/MySQL is running and open the app via http://localhost.`;
                    registerError.classList.remove('hidden');
                }
                if (registerSubmitBtn) registerSubmitBtn.disabled = false;
            }
        });
    }
}

/* ==========================================================================
   Screen MEC-02: Mechanic Dashboard (Session Check, Profile, Logout, Pending)
   ========================================================================== */

async function initMechanicDashboardApi() {
    const menuBtn = document.getElementById('mechMenuBtn');
    const dropdown = document.getElementById('mechProfileDropdown');

    if (menuBtn && dropdown) {
        menuBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const isHidden = dropdown.classList.contains('hidden');
            dropdown.classList.toggle('hidden', !isHidden);
            menuBtn.setAttribute('aria-expanded', String(isHidden));
        });

        document.addEventListener('click', () => {
            dropdown.classList.add('hidden');
            menuBtn.setAttribute('aria-expanded', 'false');
        });
    }

    const logoutBtn = document.getElementById('mechLogoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', async (event) => {
            event.preventDefault();
            try {
                await fetch(MECHANIC_API_BASE + 'logout.php', {
                    method: 'POST',
                    credentials: 'include'
                });
            } catch (err) {
                // Redirect even if logout request fails
            }
            window.location.href = 'login.html';
        });
    }

    const isAuthenticated = await loadMechanicProfile();
    if (!isAuthenticated) {
        return;
    }

    await loadPendingRequests();
    setInterval(loadPendingRequests, 5000);
}

async function loadMechanicProfile() {
    const avatarInitial = document.getElementById('mechAvatarInitial');
    const dropdownName = document.getElementById('mechDropdownName');
    const dropdownWorkshop = document.getElementById('mechDropdownWorkshop');

    try {
        const response = await fetch(MECHANIC_API_BASE + 'profile.php', {
            method: 'GET',
            credentials: 'include'
        });

        if (response.status === 401) {
            window.location.href = 'login.html';
            return false;
        }

        const data = await parseJsonSafe(response);
        if (!response.ok || !data || !data.ok || !data.mechanic) {
            window.location.href = 'login.html';
            return false;
        }

        const m = data.mechanic;
        const fullName = m.full_name || 'Mechanic';
        if (avatarInitial) avatarInitial.textContent = fullName.charAt(0).toUpperCase();
        if (dropdownName) dropdownName.textContent = fullName;
        if (dropdownWorkshop) dropdownWorkshop.textContent = m.workshop_name || 'Verified Workshop';
        return true;
    } catch (err) {
        console.error('Failed to load mechanic profile:', err);
        return false;
    }
}

async function loadPendingRequests() {
    const listEl = document.getElementById('pendingRequestsList');
    const emptyEl = document.getElementById('emptyPendingState');
    const badgeEl = document.getElementById('pendingCountBadge');

    if (!listEl || !emptyEl) return;

    try {
        const response = await fetch(MECHANIC_API_BASE + 'pending-requests.php', {
            method: 'GET',
            credentials: 'include'
        });

        if (response.status === 401) {
            window.location.href = 'login.html';
            return;
        }

        const data = await parseJsonSafe(response);
        const requests = (data && data.ok && Array.isArray(data.requests)) ? data.requests : [];

        if (badgeEl) {
            badgeEl.textContent = `${requests.length} Pending`;
        }

        if (requests.length === 0) {
            listEl.innerHTML = '';
            emptyEl.classList.remove('hidden');
            return;
        }

        emptyEl.classList.add('hidden');
        listEl.innerHTML = requests.map((req) => {
            const firstName = escapeHtml(req.user_first_name || 'Customer');
            const issue = escapeHtml(req.issue || 'Roadside Assistance');
            const vehicle = escapeHtml(req.vehicle_type || 'Vehicle');
            const createdAt = escapeHtml(req.created_at || '');
            const lat = req.approx_lat != null ? Number(req.approx_lat).toFixed(4) : '—';
            const lng = req.approx_lng != null ? Number(req.approx_lng).toFixed(4) : '—';
            const recBadge = Number(req.recording_enabled) === 1
                ? '<span class="badge-pill">Audio Recording On · This session may be recorded</span>'
                : '<span class="badge-pill">This session may be recorded</span>';

            return `
                <article class="mechanic-request-card" data-request-id="${escapeHtml(req.id)}" style="border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin-bottom: 12px; background: #fff;">
                    <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap;">
                        <div>
                            <h3 style="margin: 0 0 4px; font-size: 16px;">${issue}</h3>
                            <p style="margin: 0; font-size: 13px; color: #64748b;">
                                Customer: <strong>${firstName}</strong> · Vehicle: <strong>${vehicle}</strong>
                            </p>
                            <p style="margin: 4px 0 0; font-size: 12px; color: #94a3b8;">
                                Approx Location: ${lat}, ${lng} · ${createdAt}
                            </p>
                        </div>
                        <div style="display: flex; align-items: center; gap: 8px;">
                            ${recBadge}
                            <span class="card-count-badge">#${escapeHtml(req.id)}</span>
                        </div>
                    </div>
                    <div style="margin-top: 12px;">
                        <button type="button" class="btn-primary" onclick="acceptPendingRequest(${Number(req.id)})" style="padding: 8px 16px;">ACCEPT</button>
                    </div>
                </article>
            `;
        }).join('');
    } catch (err) {
        console.error('Failed to load pending requests:', err);
    }
}

/* ==========================================================================
   Active Navigation, Complete Job, Done Tab & Earnings/Profile
   ========================================================================== */

async function acceptPendingRequest(requestId) {
    try {
        const res = await fetch(MECHANIC_API_BASE + 'accept-request.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ request_id: Number(requestId) })
        });
        const data = await parseJsonSafe(res);
        if (!res.ok || !data || !data.ok) {
            alert((data && data.error) || 'Could not accept request.');
            return;
        }
        window.location.href = 'navigation.html';
    } catch (err) {
        alert('Server error while accepting request.');
    }
}

async function loadDoneJobs() {
    const listEl = document.getElementById('doneJobsList');
    const emptyEl = document.getElementById('emptyDoneState');
    const badgeEl = document.getElementById('doneCountBadge');
    if (!listEl || !emptyEl) return;

    try {
        const res = await fetch(MECHANIC_API_BASE + 'completed-jobs.php', { credentials: 'include' });
        if (res.status === 401) { window.location.href = 'login.html'; return; }
        const data = await parseJsonSafe(res);
        const jobs = (data && data.ok && Array.isArray(data.jobs)) ? data.jobs : [];

        if (badgeEl) badgeEl.textContent = `${jobs.length} Completed`;
        if (jobs.length === 0) {
            listEl.innerHTML = '';
            emptyEl.classList.remove('hidden');
            return;
        }
        emptyEl.classList.add('hidden');
        listEl.innerHTML = jobs.map((j) => `
            <article class="mechanic-request-card" style="border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; margin-bottom: 12px; background: #fff;">
                <h3 style="margin: 0 0 4px; font-size: 16px;">${escapeHtml(j.issue || 'Service')}</h3>
                <p style="margin: 0; font-size: 13px; color: #64748b;">
                    Customer: <strong>${escapeHtml(j.customer_name || 'Customer')}</strong> · Job #${escapeHtml(j.id)} · ${escapeHtml(j.created_at || '')}
                </p>
            </article>
        `).join('');
    } catch (err) {
        console.error('Failed to load completed jobs:', err);
    }
}

async function initNavigationApi() {
    const ok = await loadMechanicProfile();
    if (!ok) return;

    const emptyEl = document.getElementById('emptyNavigationState');
    const contentEl = document.getElementById('activeNavigationContent');

    try {
        const res = await fetch(MECHANIC_API_BASE + 'active-job.php', { credentials: 'include' });
        if (res.status === 401) { window.location.href = 'login.html'; return; }
        const data = await parseJsonSafe(res);
        const job = (data && data.ok)
            ? (data.job || (Array.isArray(data.requests) ? data.requests[0] : null))
            : null;

        if (!job) {
            if (emptyEl) emptyEl.classList.remove('hidden');
            if (contentEl) contentEl.classList.add('hidden');
            return;
        }

        if (emptyEl) emptyEl.classList.add('hidden');
        if (contentEl) contentEl.classList.remove('hidden');

        const custEl = document.getElementById('navCustomerName');
        const idEl = document.getElementById('navJobIdBadge');
        const issueEl = document.getElementById('navIssueChip');
        const locEl = document.getElementById('navExactLocation');
        const mapLink = document.getElementById('navExternalMapsLink');
        const etaEl = document.getElementById('navEtaDisplay') || document.getElementById('navEta');
        const distEl = document.getElementById('navDistanceDisplay') || document.getElementById('navDistance');

        if (custEl) custEl.textContent = job.customer_name || job.user_first_name || 'Customer';
        if (idEl) idEl.textContent = `#${job.id}`;
        if (issueEl) issueEl.textContent = (job.issue || 'SERVICE').toUpperCase();

        const lat = job.exact_lat ?? job.approx_lat;
        const lng = job.exact_lng ?? job.approx_lng;
        const locationText =
            job.location_text ||
            job.location ||
            job.pickup_location ||
            job.pickupAddress ||
            job.address ||
            job.user_location ||
            localStorage.getItem('roadrelief_last_request_location') ||
            '';

        if (locEl && lat != null && lng != null) {
            const coordsText = `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`;
            locEl.textContent = locationText ? `${locationText} (${coordsText})` : coordsText;
            if (mapLink) {
                mapLink.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`;
                mapLink.classList.remove('hidden');
            }
        } else if (locEl && locationText) {
            locEl.textContent = locationText;
            if (mapLink) {
                mapLink.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(locationText)}`;
                mapLink.classList.remove('hidden');
            }
        } else if (locEl) {
            locEl.textContent = 'Location not specified';
        }

        const etaValue = job.eta_minutes ?? job.etaMinutes ?? job.eta ?? null;
        const distValue = job.distance_km ?? job.distanceKm ?? job.distance ?? null;

        if (etaEl) {
            etaEl.textContent = etaValue != null && etaValue !== ''
                ? (String(etaValue).includes('min') ? String(etaValue) : `${etaValue} mins`)
                : '~12 mins';
        }
        if (distEl) {
            const formattedDist = distValue != null && distValue !== ''
                ? (String(distValue).includes('km') ? String(distValue) : `${distValue} km`)
                : '4.2 km';
            distEl.textContent = distEl.id === 'navDistanceDisplay'
                ? `Distance remaining: ${formattedDist}`
                : formattedDist;
        }

        const arrivedBtn = document.getElementById('arrivedCompleteJobBtn');
        if (arrivedBtn) {
            arrivedBtn.addEventListener('click', () => {
                window.location.href = `complete-job.html?job_id=${encodeURIComponent(job.id)}`;
            });
        }

        const cancelBtn = document.getElementById('cancelActiveJobBtn');
        const modal = document.getElementById('cancelJobModal');
        const closeBtn = document.getElementById('closeCancelModalBtn');
        const keepBtn = document.getElementById('keepNavigatingBtn');
        const confirmCancelBtn = document.getElementById('confirmCancelJobBtn');

        if (cancelBtn && modal) {
            cancelBtn.addEventListener('click', () => modal.classList.remove('hidden'));
        }
        if (closeBtn && modal) {
            closeBtn.addEventListener('click', () => modal.classList.add('hidden'));
        }
        if (keepBtn && modal) {
            keepBtn.addEventListener('click', () => modal.classList.add('hidden'));
        }
        if (confirmCancelBtn) {
            confirmCancelBtn.addEventListener('click', async () => {
                try {
                    const cancelRes = await fetch(MECHANIC_API_BASE + 'cancel-job.php', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify({ request_id: Number(job.id) })
                    });
                    const cancelData = await parseJsonSafe(cancelRes);
                    if (!cancelRes.ok || (cancelData && cancelData.ok === false)) {
                        alert((cancelData && cancelData.error) || 'Could not cancel job.');
                        return;
                    }
                    window.location.href = 'dashboard.html';
                } catch (err) {
                    alert('Server error while cancelling job.');
                }
            });
        }
    } catch (err) {
        console.error('Navigation load error:', err);
    }
}

async function initCompleteJobApi() {
    const ok = await loadMechanicProfile();
    if (!ok) return;

    const emptyEl = document.getElementById('emptyCompleteJobState');
    const contentEl = document.getElementById('activeCompleteJobContent');

    try {
        const res = await fetch(MECHANIC_API_BASE + 'active-job.php', { credentials: 'include' });
        const data = await parseJsonSafe(res);
        const job = (data && data.ok)
            ? (data.job || (Array.isArray(data.requests) ? data.requests[0] : null))
            : null;

        if (!job) {
            if (emptyEl) emptyEl.classList.remove('hidden');
            if (contentEl) contentEl.classList.add('hidden');
            return;
        }

        if (emptyEl) emptyEl.classList.add('hidden');
        if (contentEl) contentEl.classList.remove('hidden');

        const custEl = document.getElementById('completeCustomerName');
        const idEl = document.getElementById('completeJobId');
        if (custEl) custEl.textContent = job.customer_name || job.user_first_name || 'Customer';
        if (idEl) idEl.textContent = `#${job.id}`;

        const form = document.getElementById('completeJobForm');
        if (form) {
            form.addEventListener('submit', async (e) => {
                e.preventDefault();
                const amountVal = parseFloat(document.getElementById('finalServiceAmount').value);
                const paymentRadio = document.querySelector('input[name="paymentMethod"]:checked');
                const resolved = document.getElementById('issueResolved').checked;
                const amountErr = document.getElementById('amountValidation');
                const resErr = document.getElementById('resolutionValidation');

                if (amountErr) amountErr.classList.toggle('hidden', !isNaN(amountVal) && amountVal > 0);
                if (resErr) resErr.classList.toggle('hidden', resolved);
                if (isNaN(amountVal) || amountVal <= 0 || !paymentRadio || !resolved) return;

                const compRes = await fetch(MECHANIC_API_BASE + 'complete-job.php', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include',
                    body: JSON.stringify({
                        request_id: Number(job.id),
                        amount: amountVal,
                        payment_method: paymentRadio.value,
                        resolved: true
                    })
                });
                const compData = await parseJsonSafe(compRes);
                if (!compRes.ok || !compData || !compData.ok) {
                    alert((compData && compData.error) || 'Failed to complete job.');
                    return;
                }
                window.location.href = 'earnings-profile.html';
            });
        }
    } catch (err) {
        console.error('Complete job load error:', err);
    }
}

async function initEarningsApi() {
    const ok = await loadMechanicProfile();
    if (!ok) {
        const unauth = document.getElementById('earningsUnauthenticated');
        const content = document.getElementById('earningsContent');
        if (unauth) unauth.classList.remove('hidden');
        if (content) content.classList.add('hidden');
        return;
    }

    try {
        const [profRes, jobsRes] = await Promise.all([
            fetch(MECHANIC_API_BASE + 'profile.php', { credentials: 'include' }),
            fetch(MECHANIC_API_BASE + 'completed-jobs.php', { credentials: 'include' })
        ]);
        const profData = await parseJsonSafe(profRes);
        const jobsData = await parseJsonSafe(jobsRes);

        if (profData && profData.ok && profData.mechanic) {
            const m = profData.mechanic;
            const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val || 'Not provided'; };
            setTxt('profileWorkshop', m.workshop_name);
            setTxt('profileMechanic', m.full_name);
            setTxt('profilePhone', m.phone);
        }

        const summary = (jobsData && jobsData.summary) || {};
        const jobs = (jobsData && jobsData.ok && Array.isArray(jobsData.jobs)) ? jobsData.jobs : [];

        const totalEl = document.getElementById('earningsTotal');
        const jobsCountEl = document.getElementById('earningsJobsCount');
        const cashEl = document.getElementById('earningsCashTotal');
        const onlineEl = document.getElementById('earningsOnlineTotal');
        const historyBadge = document.getElementById('historyCountBadge');
        const tbody = document.getElementById('earningsHistoryBody');
        const emptyEl = document.getElementById('earningsEmptyState');

        const formatPKR = (n) => `${Number(n || 0).toLocaleString()} PKR`;

        if (totalEl) totalEl.textContent = formatPKR(summary.total_earnings);
        if (jobsCountEl) jobsCountEl.textContent = String(summary.completed_jobs ?? jobs.length);
        if (cashEl) cashEl.textContent = formatPKR(summary.cash_total);
        if (onlineEl) onlineEl.textContent = formatPKR(summary.online_total);
        if (historyBadge) historyBadge.textContent = `${jobs.length} Completed`;

        if (jobs.length === 0) {
            if (tbody) tbody.innerHTML = '';
            if (emptyEl) emptyEl.classList.remove('hidden');
            return;
        }
        if (emptyEl) emptyEl.classList.add('hidden');
        if (tbody) {
            tbody.innerHTML = jobs.map((j) => `
                <tr>
                    <td>#${escapeHtml(j.id)}</td>
                    <td>${escapeHtml(j.issue || 'Service')}</td>
                    <td>${escapeHtml(j.payment_method || '--')}</td>
                    <td>${escapeHtml(formatPKR(j.amount))}</td>
                    <td>${escapeHtml(j.paid_at || j.created_at || '')}</td>
                </tr>
            `).join('');
        }
    } catch (err) {
        console.error('Earnings load error:', err);
    }
}