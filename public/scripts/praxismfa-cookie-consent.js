(() => {
  "use strict";

  if (window.__praxismfaCookieConsentInitialized) return;
  window.__praxismfaCookieConsentInitialized = true;

  const MEASUREMENT_ID = "G-3V3MTPJ46C";
  const CONSENT_KEY = "praxismfa_cookie_consent";
  const CONSENT_VERSION = 1;
  const CONSENT_DURATION =
    180 * 24 * 60 * 60 * 1000;

  const DISABLE_KEY =
    "ga-disable-" + MEASUREMENT_ID;

  const pathname =
    window.location.pathname.replace(/\/+$/, "") || "/";

  const productionHost =
    window.location.protocol === "https:" &&
    window.location.hostname === "www.praxismfa.de";

  function isPublicPage(path) {
    const normalized = path.replace(/\/+$/, "") || "/";

    if (["/", "/premium"].includes(normalized)) {
      return true;
    }

    return /^\/(lernen|praxis|praxisfaelle|pruefung|lernkarten)(\/[a-z0-9-]+)*$/.test(
      normalized
    );
  }

  function analyticsAllowed() {
    return (
      productionHost &&
      isPublicPage(window.location.pathname) &&
      !window.location.search &&
      !window.location.hash
    );
  }

  let analyticsStarted = false;
  let consentBlocked = false;
  let expiryTimer = null;

  window[DISABLE_KEY] = true;

  function readConsent() {
    try {
      const raw = localStorage.getItem(CONSENT_KEY);

      if (!raw) return null;

      const consent = JSON.parse(raw);

      if (
        consent.version !== CONSENT_VERSION ||
        !["accepted", "rejected"].includes(consent.choice) ||
        !Number.isFinite(consent.savedAt) ||
        !Number.isFinite(consent.expiresAt) ||
        consent.savedAt > Date.now() ||
        consent.expiresAt <= consent.savedAt ||
        consent.expiresAt - consent.savedAt > CONSENT_DURATION ||
        consent.expiresAt <= Date.now()
      ) {
        return null;
      }

      return consent.choice;

    } catch {
      return null;
    }
  }

  function saveConsent(choice) {
    try {
      localStorage.setItem(
        CONSENT_KEY,
        JSON.stringify({
          version: CONSENT_VERSION,
          choice,
          savedAt: Date.now(),
          expiresAt: Date.now() + CONSENT_DURATION,
        })
      );

      return true;

    } catch {
      return false;
    }
  }

  function hasStoredConsent() {
    return (
      !consentBlocked &&
      readConsent() === "accepted"
    );
  }

  function hasConsent() {
    return (
      analyticsAllowed() &&
      hasStoredConsent()
    );
  }

  window.hasPraxisMFAAnalyticsConsent =
    hasConsent;

  function checkConsentExpiry() {
    if (expiryTimer !== null) {
      window.clearTimeout(expiryTimer);
      expiryTimer = null;
    }

    if (!hasConsent()) {
      if (analyticsStarted) {
        stopAnalytics();

        if (!consentBlocked) {
          window.location.reload();
        }
      }
      return;
    }

    try {
      const consent = JSON.parse(
        localStorage.getItem(CONSENT_KEY)
      );

      const remaining =
        consent.expiresAt - Date.now();

      expiryTimer = window.setTimeout(
        checkConsentExpiry,
        Math.min(
          Math.max(remaining, 0),
          60000
        )
      );

    } catch {
      consentBlocked = true;
      stopAnalytics();
    }
  }

  function cleanPageLocation() {
    return (
      window.location.origin +
      window.location.pathname
    );
  }

  function cleanReferrer() {
    try {
      if (!document.referrer) return "";

      const url = new URL(document.referrer);

      if (url.origin === window.location.origin) {
        return isPublicPage(url.pathname)
          ? url.origin + url.pathname
          : url.origin;
      }

      return url.origin;

    } catch {
      return "";
    }
  }

  function startAnalytics() {
    if (
      analyticsStarted ||
      !hasConsent()
    ) {
      return;
    }

    analyticsStarted = true;
    window[DISABLE_KEY] = false;
    checkConsentExpiry();

    window.dataLayer =
      window.dataLayer || [];

    window.gtag = function () {
      if (!hasConsent()) return;

      window.dataLayer.push(arguments);
    };

    window.gtag("consent", "default", {
      analytics_storage: "denied",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });

    window.gtag("consent", "update", {
      analytics_storage: "granted",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });

    window.gtag("set", "cookie_expires", 180 * 24 * 60 * 60);
    window.gtag("set", "cookie_update", false);
    window.gtag("set", "cookie_flags", "SameSite=Lax;Secure");

    window.gtag("js", new Date());

    window.gtag("config", MEASUREMENT_ID, {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      page_location: cleanPageLocation(),
      page_referrer: cleanReferrer(),
    });

    const script = document.createElement("script");

    script.async = true;

    script.src =
      "https://www.googletagmanager.com/gtag/js?id=" +
      MEASUREMENT_ID;

    script.referrerPolicy = "no-referrer";

    script.onload = function () {
      if (!hasConsent()) {
        stopAnalytics();
        return;
      }

    };

    script.onerror = function () {
      analyticsStarted = false;
      window[DISABLE_KEY] = true;
      window.dataLayer = [];
      script.remove();
    };

    document.head.appendChild(script);

    window.gtag("event", "page_view", {
      page_location: cleanPageLocation(),
      page_referrer: cleanReferrer(),
    });
  }

  function clearAnalyticsStorage() {
    if (!productionHost) return;

    try {
      const cookies = document.cookie.split(";");

      const domains = [
        "",
        window.location.hostname,
      ];

      if (
        window.location.hostname === "praxismfa.de" ||
        window.location.hostname.endsWith(".praxismfa.de")
      ) {
        domains.push("praxismfa.de");
        domains.push(".praxismfa.de");
      }

      const paths = new Set(["/"]);

      let currentPath = "";

      for (const part of pathname.split("/").filter(Boolean)) {
        currentPath += "/" + part;
        paths.add(currentPath);
        paths.add(currentPath + "/");
      }

      for (const cookie of cookies) {
        const name = cookie.split("=")[0].trim();

        if (
          name !== "_ga" &&
          !name.startsWith("_ga_") &&
          name !== "_gid" &&
          !name.startsWith("_gat")
        ) {
          continue;
        }

        for (const domain of domains) {
          for (const path of paths) {
            document.cookie =
              name +
              "=; Max-Age=0; Path=" +
              path +
              (domain ? "; Domain=" + domain : "");
          }
        }
      }


    } catch {
      // Analytics-Speicherfehler duerfen
      // keine Websitefunktion beeintraechtigen.
    }
  }

  function stopAnalytics() {
    window[DISABLE_KEY] = true;

    if (expiryTimer !== null) {
      window.clearTimeout(expiryTimer);
      expiryTimer = null;
    }

    if (!hasStoredConsent()) {
      clearAnalyticsStorage();
    }
  }

  function showSettings() {
    const banner = document.getElementById(
      "praxismfa-cookie-consent"
    );

    if (banner) {
      banner.hidden = false;
    }
  }

  function hideSettings() {
    const banner = document.getElementById(
      "praxismfa-cookie-consent"
    );

    if (banner) {
      banner.hidden = true;
    }
  }

  window.openPraxisMFACookieSettings =
    showSettings;

  function chooseConsent(choice) {
    const wasStarted = analyticsStarted;

    const saved = saveConsent(choice);

    if (!saved) {
      consentBlocked = true;
      stopAnalytics();

      try {
        localStorage.removeItem(CONSENT_KEY);
      } catch {
        // Browserspeicher nicht verfuegbar.
      }

      hideSettings();

      window.alert(
        "Deine Einstellung konnte nicht dauerhaft gespeichert werden. " +
        "Analytics bleibt auf dieser Seite deaktiviert. " +
        "Bitte pruefe gegebenenfalls deine Browsereinstellungen."
      );

      return;
    }

    consentBlocked = false;
    hideSettings();

    if (choice === "accepted") {
      startAnalytics();

    } else {
      stopAnalytics();

      if (wasStarted) {
        window.location.reload();
      }
    }
  }

  function initializeInterface() {
    const accept = document.getElementById(
      "cookie-consent-accept"
    );

    const reject = document.getElementById(
      "cookie-consent-reject"
    );

    if (accept) {
      accept.addEventListener("click", () => {
        chooseConsent("accepted");
      });
    }

    if (reject) {
      reject.addEventListener("click", () => {
        chooseConsent("rejected");
      });
    }

    document.addEventListener("click", (event) => {
      if (!(event.target instanceof Element)) {
        return;
      }

      const settings = event.target.closest(
        "[data-cookie-settings]"
      );

      if (settings) {
        event.preventDefault();
        showSettings();
        return;
      }


    });

    if (
      !readConsent() &&
      isPublicPage(pathname) &&
      !window.location.search &&
      !window.location.hash
    ) {
      showSettings();
    }
  }

  window.addEventListener("hashchange", checkConsentExpiry);
  window.addEventListener("popstate", checkConsentExpiry);

  window.addEventListener("pageshow", () => {
    checkConsentExpiry();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      checkConsentExpiry();
    }
  });

  window.addEventListener("storage", (event) => {
    if (
      event.key !== CONSENT_KEY &&
      event.key !== null
    ) {
      return;
    }

    if (!hasConsent()) {
      stopAnalytics();

      if (analyticsStarted) {
        window.location.reload();
      }

    } else {
      hideSettings();
      startAnalytics();
    }
  });

  if (hasConsent()) {
    startAnalytics();
  } else {
    stopAnalytics();
  }

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      initializeInterface,
      { once: true }
    );
  } else {
    initializeInterface();
  }

})();
