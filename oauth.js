/**
 * TikTok Login Kit for Web, OAuth 2.0.
 *
 * Authorization URL shape follows Login Kit for Web:
 * https://developers.tiktok.com/doc/login-kit-web
 * Endpoint: https://www.tiktok.com/v2/auth/authorize/
 * Required query parameters, application/x-www-form-urlencoded:
 * client_key, response_type=code, scope, redirect_uri, state.
 *
 * PKCE S256 is sent as well. TikTok defines that method as the
 * lowercase hex SHA-256 of the code verifier (not base64url):
 * https://developers.tiktok.com/doc/login-kit-desktop
 * The verifier and the state are random, created with Web Crypto,
 * and kept in sessionStorage for this tab only.
 *
 * client_key is the public production key unless the login page is
 * opened with ?env=sandbox, which selects the public sandbox key.
 * The chosen environment is saved in sessionStorage with the state
 * and code verifier. The client secret is not used here and must
 * not be added.
 */
(function (root) {
  var PRODUCTION_CLIENT_KEY = "awmutl3stcfre1hh";
  var SANDBOX_CLIENT_KEY = "sbawi8pbim5nlt2tn1";
  var CLIENT_KEY = PRODUCTION_CLIENT_KEY;
  var REDIRECT_URI = "https://umairkhan125.github.io/whythoughhistory-site/callback.html";
  var SCOPE = "user.info.basic,video.upload,video.publish";
  var AUTHORIZE_ENDPOINT = "https://www.tiktok.com/v2/auth/authorize/";
  var STATE_KEY = "whythough_tiktok_oauth_state";
  var VERIFIER_KEY = "whythough_tiktok_code_verifier";
  var ENV_KEY = "whythough_tiktok_oauth_env";
  var VERIFIER_LENGTH = 64;
  var STATE_LENGTH = 32;
  var UNRESERVED = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";

  function randomUnreserved(length) {
    var limit = 256 - (256 % UNRESERVED.length);
    var result = "";
    while (result.length < length) {
      var bytes = new Uint8Array(length - result.length + 16);
      crypto.getRandomValues(bytes);
      for (var i = 0; i < bytes.length && result.length < length; i++) {
        if (bytes[i] < limit) {
          result += UNRESERVED.charAt(bytes[i] % UNRESERVED.length);
        }
      }
    }
    return result;
  }

  function sha256Hex(value) {
    var data = new TextEncoder().encode(value);
    return crypto.subtle.digest("SHA-256", data).then(function (digest) {
      var bytes = new Uint8Array(digest);
      var hex = "";
      for (var i = 0; i < bytes.length; i++) {
        hex += bytes[i].toString(16).padStart(2, "0");
      }
      return hex;
    });
  }

  function resolveEnv(search) {
    var query = typeof search === "string" ? search : "";
    var params = new URLSearchParams(query.charAt(0) === "?" ? query.slice(1) : query);
    return params.get("env") === "sandbox" ? "sandbox" : "production";
  }

  function clientKeyForEnv(env) {
    return env === "sandbox" ? SANDBOX_CLIENT_KEY : PRODUCTION_CLIENT_KEY;
  }

  function readStoredEnv(storage) {
    var env = storage.getItem(ENV_KEY);
    if (env !== "sandbox" && env !== "production") {
      return { env: "", clientKey: "" };
    }
    return { env: env, clientKey: clientKeyForEnv(env) };
  }

  function buildAuthorizeUrl(state, codeChallenge, clientKey) {
    var params = new URLSearchParams();
    params.set("client_key", clientKey || PRODUCTION_CLIENT_KEY);
    params.set("response_type", "code");
    params.set("scope", SCOPE);
    params.set("redirect_uri", REDIRECT_URI);
    params.set("state", state);
    params.set("code_challenge", codeChallenge);
    params.set("code_challenge_method", "S256");
    return AUTHORIZE_ENDPOINT + "?" + params.toString();
  }

  function createAuthorizeRequest(search) {
    var env = resolveEnv(search);
    var clientKey = clientKeyForEnv(env);
    var state = randomUnreserved(STATE_LENGTH);
    var codeVerifier = randomUnreserved(VERIFIER_LENGTH);
    return sha256Hex(codeVerifier).then(function (codeChallenge) {
      return {
        url: buildAuthorizeUrl(state, codeChallenge, clientKey),
        state: state,
        codeVerifier: codeVerifier,
        codeChallenge: codeChallenge,
        env: env,
        clientKey: clientKey
      };
    });
  }

  function safeEqual(left, right) {
    if (typeof left !== "string" || typeof right !== "string") {
      return false;
    }
    var length = Math.max(left.length, right.length);
    var diff = left.length === right.length ? 0 : 1;
    for (var i = 0; i < length; i++) {
      var a = i < left.length ? left.charCodeAt(i) : 0;
      var b = i < right.length ? right.charCodeAt(i) : 0;
      diff |= a ^ b;
    }
    return diff === 0;
  }

  function interpretCallback(search, storage) {
    var params = new URLSearchParams(search.charAt(0) === "?" ? search.slice(1) : search);
    var error = params.get("error");
    var errorDescription = params.get("error_description");
    var code = params.get("code");
    var state = params.get("state");
    var scopes = params.get("scopes");
    var storedState = storage.getItem(STATE_KEY);
    var codeVerifier = storage.getItem(VERIFIER_KEY);
    var storedEnv = readStoredEnv(storage);

    if (error) {
      return {
        status: "error",
        error: error,
        errorDescription: errorDescription || "",
        env: storedEnv.env,
        clientKey: storedEnv.clientKey
      };
    }

    if (!code && !state) {
      return { status: "idle", env: storedEnv.env, clientKey: storedEnv.clientKey };
    }

    if (!storedState || !state || !safeEqual(storedState, state)) {
      return { status: "state_mismatch", env: storedEnv.env, clientKey: storedEnv.clientKey };
    }

    if (!code) {
      return {
        status: "error",
        error: "missing_code",
        errorDescription: "TikTok did not return an authorization code.",
        env: storedEnv.env,
        clientKey: storedEnv.clientKey
      };
    }

    return {
      status: "success",
      code: code,
      codeVerifier: codeVerifier || "",
      verifierMissing: !codeVerifier,
      scopes: scopes || "",
      env: storedEnv.env,
      clientKey: storedEnv.clientKey
    };
  }

  function beginLogin(search) {
    var source = typeof search === "string"
      ? search
      : (typeof window !== "undefined" ? window.location.search : "");
    return createAuthorizeRequest(source).then(function (request) {
      sessionStorage.setItem(STATE_KEY, request.state);
      sessionStorage.setItem(VERIFIER_KEY, request.codeVerifier);
      sessionStorage.setItem(ENV_KEY, request.env);
      return request.url;
    });
  }

  function loginPageHref(env) {
    return env === "sandbox" ? "tiktok.html?env=sandbox" : "tiktok.html";
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) {
      node.className = className;
    }
    if (typeof text === "string") {
      node.textContent = text;
    }
    return node;
  }

  function copyButton(textarea) {
    var button = el("button", "button", "Copy");
    button.type = "button";
    button.addEventListener("click", function () {
      textarea.focus();
      textarea.select();
      var done = function () {
        button.textContent = "Copied";
        window.setTimeout(function () {
          button.textContent = "Copy";
        }, 2000);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(textarea.value).then(done).catch(function () {
          try {
            document.execCommand("copy");
            done();
          } catch (ignore) {
            button.textContent = "Select the text and copy it";
          }
        });
        return;
      }
      try {
        document.execCommand("copy");
        done();
      } catch (ignore) {
        button.textContent = "Select the text and copy it";
      }
    });
    return button;
  }

  function field(labelText, value, id) {
    var wrap = el("div", "copy-field");
    var label = el("label", null, labelText);
    label.htmlFor = id;
    var textarea = document.createElement("textarea");
    textarea.id = id;
    textarea.readOnly = true;
    textarea.spellcheck = false;
    textarea.autocomplete = "off";
    textarea.value = value;
    wrap.appendChild(label);
    wrap.appendChild(textarea);
    wrap.appendChild(copyButton(textarea));
    return wrap;
  }

  function appendEnvNote(root, result) {
    if (!result.clientKey) {
      return;
    }
    var note = el("p", "env-note");
    var name = result.env === "sandbox" ? "Sandbox" : "Production";
    note.appendChild(el("strong", null, name));
    note.appendChild(document.createTextNode(" · client key " + result.clientKey));
    root.appendChild(note);
  }

  function renderCallback(root) {
    var result = interpretCallback(window.location.search, sessionStorage);
    root.textContent = "";

    if (result.status === "idle") {
      root.appendChild(el("h1", null, "Waiting for TikTok"));
      root.appendChild(el("p", null, "This is the Login Kit redirect page. Nothing has come back from TikTok yet. Start from the TikTok login page and stay in this tab."));
      appendEnvNote(root, result);
      var link = el("a", "button primary", "Go to TikTok login");
      link.href = loginPageHref(result.env);
      root.appendChild(link);
      return;
    }

    if (result.status === "error") {
      root.appendChild(el("h1", null, "TikTok did not connect"));
      root.appendChild(el("p", null, "TikTok returned an error instead of an authorization code. Muse Uploader was not connected."));
      var errorName = el("p", "error-line");
      errorName.appendChild(el("strong", null, "error: "));
      errorName.appendChild(document.createTextNode(result.error));
      root.appendChild(errorName);
      if (result.errorDescription) {
        var errorDetail = el("p", "error-line");
        errorDetail.appendChild(el("strong", null, "error_description: "));
        errorDetail.appendChild(document.createTextNode(result.errorDescription));
        root.appendChild(errorDetail);
      }
      appendEnvNote(root, result);
      var retry = el("a", "button", "Try the TikTok login again");
      retry.href = loginPageHref(result.env);
      root.appendChild(retry);
      return;
    }

    if (result.status === "state_mismatch") {
      root.appendChild(el("h1", null, "Could not verify this login"));
      root.appendChild(el("p", null, "The state value sent back by TikTok does not match the value saved in this browser tab. The authorization code is hidden so it cannot be mixed up with a different login attempt. Go back to the TikTok login page and start again in this same tab."));
      appendEnvNote(root, result);
      var again = el("a", "button", "Back to TikTok login");
      again.href = loginPageHref(result.env);
      root.appendChild(again);
      return;
    }

    root.appendChild(el("h1", null, "Connected to TikTok, return to Muse Uploader to finish."));
    appendEnvNote(root, result);
    root.appendChild(el("p", null, "Copy the authorization code and the code verifier into Muse Uploader on the owner's computer. The local script uses both to finish Login Kit and publish our own videos. This website does not exchange the code and does not hold the client secret."));

    if (result.verifierMissing) {
      root.appendChild(el("p", "error-line", "The authorization code is below, but this tab has no code verifier. Start the login again from the TikTok login page and stay in the same tab."));
    }

    root.appendChild(field("Authorization code", result.code, "authorization-code"));
    root.appendChild(field("Code verifier", result.codeVerifier, "code-verifier"));

    if (result.scopes) {
      var scopes = el("p", "muted");
      scopes.appendChild(el("strong", null, "Scopes granted: "));
      scopes.appendChild(document.createTextNode(result.scopes));
      root.appendChild(scopes);
    }

    root.appendChild(el("p", "muted", "These values are also in this page's address. Close the tab when Muse Uploader has them. Do not send them to anyone else."));
  }

  function startLoginPage() {
    var button = document.getElementById("login-tiktok");
    if (!button) {
      return;
    }
    var env = resolveEnv(window.location.search);
    var sandboxLabel = document.getElementById("sandbox-label");
    if (sandboxLabel) {
      sandboxLabel.hidden = env !== "sandbox";
    }
    var keyNode = document.getElementById("client-key");
    if (keyNode) {
      keyNode.textContent = clientKeyForEnv(env);
    }
    var status = document.getElementById("login-status");
    button.addEventListener("click", function () {
      button.disabled = true;
      if (status) {
        status.textContent = "Opening TikTok Login Kit…";
      }
      beginLogin().then(function (url) {
        window.location.assign(url);
      }).catch(function () {
        button.disabled = false;
        if (status) {
          status.textContent = "This browser could not start the login. It needs Web Crypto and session storage, which means the page has to be opened over HTTPS or localhost.";
        }
      });
    });
  }

  function start() {
    if (document.getElementById("login-tiktok")) {
      startLoginPage();
    }
    var callbackRoot = document.getElementById("callback-root");
    if (callbackRoot) {
      renderCallback(callbackRoot);
    }
  }

  var api = {
    CLIENT_KEY: CLIENT_KEY,
    PRODUCTION_CLIENT_KEY: PRODUCTION_CLIENT_KEY,
    SANDBOX_CLIENT_KEY: SANDBOX_CLIENT_KEY,
    REDIRECT_URI: REDIRECT_URI,
    SCOPE: SCOPE,
    AUTHORIZE_ENDPOINT: AUTHORIZE_ENDPOINT,
    STATE_KEY: STATE_KEY,
    VERIFIER_KEY: VERIFIER_KEY,
    ENV_KEY: ENV_KEY,
    resolveEnv: resolveEnv,
    clientKeyForEnv: clientKeyForEnv,
    randomUnreserved: randomUnreserved,
    sha256Hex: sha256Hex,
    buildAuthorizeUrl: buildAuthorizeUrl,
    createAuthorizeRequest: createAuthorizeRequest,
    safeEqual: safeEqual,
    interpretCallback: interpretCallback,
    beginLogin: beginLogin
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.WhyThoughOAuth = api;

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", start);
    } else {
      start();
    }
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
