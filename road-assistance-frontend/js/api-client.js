const RoadReliefAPI = (() => {
  const IS_LOCAL_HOST =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");
  const BASE_URL = IS_LOCAL_HOST
    ? "http://localhost/Web-Project/road-assistance-backend/user/api"
    : "https://web-project-73n7.onrender.com/user/api";

  function setUserSession(user) {
    const uid = user?.id ?? user?.user_id ?? user?.userId ?? null;
    if (uid !== null && uid !== undefined && String(uid).trim() !== "") {
      localStorage.setItem("roadrelief_user_id", String(uid));
      sessionStorage.setItem("roadrelief_user_id", String(uid));
    }
    if (user && typeof user === "object") {
      localStorage.setItem("roadrelief_user", JSON.stringify(user));
    }
  }

  function getUserId() {
    const raw =
      localStorage.getItem("roadrelief_user_id") ||
      sessionStorage.getItem("roadrelief_user_id") ||
      "0";
    return Number(raw || 0);
  }

  function clearUserSession() {
    localStorage.removeItem("roadrelief_user_id");
    sessionStorage.removeItem("roadrelief_user_id");
    localStorage.removeItem("roadrelief_user");
    localStorage.removeItem("roadrelief_active_request_id");
  }

  async function postJson(endpoint, payload, timeoutMs = 8000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch(`${BASE_URL}/${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal
      });

      const text = await res.text();
      let data = {};
      if (text) {
        try {
          data = JSON.parse(text);
        } catch {
          data = { ok: false, error: text };
        }
      }

      if (!res.ok && data.ok === undefined) {
        data.ok = false;
      }
      if (!res.ok && !data.error && !data.message) {
        data.error = `HTTP ${res.status}`;
      }
      return data;
    } catch (err) {
      const isTimeout = err && err.name === "AbortError";
      return {
        ok: false,
        timeout: isTimeout,
        error: isTimeout ? "Request timed out" : (err?.message || "Network error")
      };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    baseUrl: BASE_URL,
    apiBase: BASE_URL,
    getUserId,

    requestOtp: (fullName, phoneNumber) =>
      postJson("request-otp.php", { fullName, phoneNumber }),

    verifyOtp: async (phoneNumber, otp) => {
      const data = await postJson("verify-otp.php", { phoneNumber, otp });
      if (data && data.ok) {
        if (data.user) {
          setUserSession(data.user);
        } else {
          const fallbackId = data.user_id ?? data.userId ?? data.id ?? null;
          if (fallbackId !== null && fallbackId !== undefined && String(fallbackId).trim() !== "") {
            localStorage.setItem("roadrelief_user_id", String(fallbackId));
            sessionStorage.setItem("roadrelief_user_id", String(fallbackId));
          }
        }
      }
      return data;
    },

    saveLocation: (address, lat = null, lng = null) =>
      postJson("save-location.php", { userId: getUserId(), address, lat, lng }),

    saveEmergencyContact: (contactName, contactPhone, smsEnabled = true) =>
      postJson("save-emergency-contact.php", {
        userId: getUserId(),
        contactName,
        contactPhone,
        smsEnabled: smsEnabled ? 1 : 0
      }),

    createRequest: async ({ issue, vehicleType, locationText, recordingEnabled, photoFile }) => {
      const fd = new FormData();
      fd.append("userId", String(getUserId()));
      fd.append("issue", issue);
      fd.append("vehicleType", vehicleType || "Not specified");
      fd.append("locationText", locationText || "");
      fd.append("recordingEnabled", recordingEnabled ? "1" : "0");
      if (photoFile) fd.append("photo", photoFile);

      const res = await fetch(`${BASE_URL}/create-request.php`, {
        method: "POST",
        body: fd
      });
      const data = await res.json();
      if (data.ok && data.requestId) {
        localStorage.setItem("roadrelief_active_request_id", String(data.requestId));
      }
      return data;
    },

    toggleRecording: (requestId, recordingEnabled) =>
      postJson("toggle-recording.php", {
        requestId: Number(requestId || localStorage.getItem("roadrelief_active_request_id") || 0),
        recordingEnabled: recordingEnabled ? 1 : 0
      }),

    getDashboard: async () => {
      const userId = getUserId();
      const res = await fetch(`${BASE_URL}/get-dashboard.php?userId=${userId}`);
      return res.json();
    },

    submitReview: (requestIdOrObj, workshopName, rating, comment) => {
      const isObj = requestIdOrObj && typeof requestIdOrObj === "object";
      const reqId = isObj
        ? (requestIdOrObj.requestId ?? requestIdOrObj.request_id)
        : requestIdOrObj;
      const wsName = isObj
        ? (requestIdOrObj.workshopName ?? requestIdOrObj.workshop_name ?? "")
        : (workshopName || "");
      const rate = isObj ? requestIdOrObj.rating : rating;
      const text = isObj
        ? (requestIdOrObj.comment ?? requestIdOrObj.feedback ?? "")
        : (comment || "");

      const finalReqId = Number(reqId || localStorage.getItem("roadrelief_active_request_id") || 0);
      const finalUserId = Number((isObj && (isObj.userId ?? isObj.user_id)) || getUserId() || 0);

      return postJson("submit-review.php", {
        requestId: finalReqId,
        request_id: finalReqId,
        userId: finalUserId,
        user_id: finalUserId,
        workshopName: wsName,
        rating: Number(rate),
        comment: text,
        feedback: text
      });
    },

    clearUserSession
  };
})();

window.RoadReliefAPI = RoadReliefAPI;