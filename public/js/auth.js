/* ============================================================
   Login + OTP-based Signup (3 steps)
   ============================================================ */
(() => {
  const tabsWrap = document.querySelector(".tabs");
  const tabLogin = document.getElementById("tab-login");
  const tabSignup = document.getElementById("tab-signup");
  const loginForm = document.getElementById("login-form");
  const signupForm = document.getElementById("signup-form");
  const alertBox = document.getElementById("alert");
  const subtitle = document.getElementById("subtitle");
  const cardTitle = document.getElementById("card-title");

  // Already logged in → dashboard
  if (getToken()) {
    window.location.href = "/dashboard.html";
    return;
  }

  /* ================= shared helpers ================= */
  const showAlert = (message, type = "error") => {
    alertBox.textContent = message;
    alertBox.className = `alert ${type}`;
    alertBox.hidden = false;
    alertBox.style.animation = "none";
    void alertBox.offsetWidth;
    alertBox.style.animation = "";
  };

  const hideAlert = () => {
    alertBox.hidden = true;
  };

  const setLoading = (btn, loading) => {
    const label = btn.querySelector(".btn-label");
    btn.disabled = loading;
    if (loading) {
      btn.dataset.label = label.textContent;
      label.innerHTML =
        `<span class="spinner" style="display:inline-block;vertical-align:-3px;margin-right:8px;"></span>Please wait…`;
    } else {
      label.textContent = btn.dataset.label || label.textContent;
    }
  };

  const markInvalid = (input, invalid) => {
    input.classList.toggle("is-invalid", invalid);
  };

  document.querySelectorAll(".field input").forEach((input) => {
    input.addEventListener("input", () => input.classList.remove("is-invalid"));
  });

  /* ================= tabs ================= */
  const switchTab = (tab) => {
    const isLogin = tab === "login";

    tabsWrap.classList.toggle("signup", !isLogin);
    tabLogin.classList.toggle("is-active", isLogin);
    tabSignup.classList.toggle("is-active", !isLogin);
    tabLogin.setAttribute("aria-selected", String(isLogin));
    tabSignup.setAttribute("aria-selected", String(!isLogin));

    loginForm.hidden = !isLogin;
    signupForm.hidden = isLogin;

    cardTitle.textContent = isLogin ? "Welcome back" : "Create your account";
    subtitle.textContent = isLogin
      ? "Sign in to continue to NovaLearn"
      : "Verify your email, then set a password";
    hideAlert();

    const active = isLogin ? loginForm : signupForm;
    active.style.animation = "none";
    void active.offsetWidth;
    active.style.animation = "cardIn .45s cubic-bezier(.22,1,.36,1) both";
  };

  tabLogin.addEventListener("click", () => switchTab("login"));
  tabSignup.addEventListener("click", () => switchTab("signup"));

  /* ================= password peek ================= */
  document.querySelectorAll(".peek").forEach((btn) => {
    btn.addEventListener("click", () => {
      const input = document.getElementById(btn.dataset.target);
      const showing = input.type === "text";
      input.type = showing ? "password" : "text";
      btn.textContent = showing ? "👁" : "🙈";
      input.focus();
    });
  });

  /* ================= password strength ================= */
  const strengthBar = document.getElementById("strength-bar");
  const strengthText = document.getElementById("strength-text");
  const meter = strengthBar.parentElement;

  const passwordScore = (pwd) => {
    let score = 0;
    if (pwd.length >= 6) score++;
    if (pwd.length >= 10) score++;
    if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score++;
    if (/\d/.test(pwd)) score++;
    if (/[^A-Za-z0-9]/.test(pwd)) score++;
    return score;
  };

  document.getElementById("signup-password").addEventListener("input", (e) => {
    const pwd = e.target.value;
    const score = passwordScore(pwd);
    meter.className = "meter";
    if (!pwd) {
      strengthText.textContent = "Use 6+ characters with letters & numbers";
      return;
    }
    if (score <= 2) {
      meter.classList.add("weak");
      strengthText.textContent = "Weak password";
    } else if (score <= 3) {
      meter.classList.add("fair");
      strengthText.textContent = "Fair password";
    } else {
      meter.classList.add("strong");
      strengthText.textContent = "Strong password 💪";
    }
  });

  /* ============================================================
     SIGNUP — 3 step machine
     ============================================================ */
  const OTP_TTL = 30; // server se aata hai, default 30s
  const RESEND_AFTER = 15; // resend button 15s baad enable

  const stepEls = [...document.querySelectorAll(".step")];
  const panels = {
    1: document.getElementById("panel-1"),
    2: document.getElementById("panel-2"),
    3: document.getElementById("panel-3"),
  };

  const signupState = { step: 1, email: "", signupToken: "" };

  const goToStep = (n) => {
    signupState.step = n;
    Object.entries(panels).forEach(([k, el]) => (el.hidden = Number(k) !== n));
    stepEls.forEach((el) => {
      const s = Number(el.dataset.step);
      el.classList.toggle("is-active", s === n);
      el.classList.toggle("is-done", s < n);
    });
    hideAlert();
  };

  /* ---------- OTP boxes: auto-advance, paste, backspace ---------- */
  const boxes = [...document.querySelectorAll("#otp-boxes input")];
  const otpBoxWrap = document.getElementById("otp-boxes");

  const otpValue = () => boxes.map((b) => b.value).join("");

  const clearBoxes = () => {
    boxes.forEach((b) => {
      b.value = "";
      b.classList.remove("filled");
    });
  };

  boxes.forEach((box, i) => {
    box.addEventListener("input", () => {
      box.value = box.value.replace(/\D/g, "").slice(0, 1);
      box.classList.toggle("filled", box.value !== "");
      if (box.value && i < boxes.length - 1) boxes[i + 1].focus();

      // Auto-verify jab 6 digit bhar jayein
      if (otpValue().length === 6) verifyOtp();
    });

    box.addEventListener("keydown", (e) => {
      if (e.key === "Backspace" && !box.value && i > 0) {
        boxes[i - 1].focus();
        boxes[i - 1].value = "";
        boxes[i - 1].classList.remove("filled");
      }
      if (e.key === "ArrowLeft" && i > 0) boxes[i - 1].focus();
      if (e.key === "ArrowRight" && i < boxes.length - 1) boxes[i + 1].focus();
    });

    box.addEventListener("paste", (e) => {
      e.preventDefault();
      const digits = (e.clipboardData.getData("text") || "").replace(/\D/g, "").slice(0, 6);
      digits.split("").forEach((d, idx) => {
        if (boxes[idx]) {
          boxes[idx].value = d;
          boxes[idx].classList.add("filled");
        }
      });
      boxes[Math.min(digits.length, 5)].focus();
      if (digits.length === 6) verifyOtp();
    });
  });

  const shakeOtp = () => {
    otpBoxWrap.classList.remove("shake");
    void otpBoxWrap.offsetWidth;
    otpBoxWrap.classList.add("shake");
  };

  /* ---------- timers (expiry + resend) ---------- */
  let expiryTimer = null;
  let resendTimer = null;
  let resendLeft = 0;
  let expired = false;

  const timerText = document.getElementById("timer-text");
  const timerLine = document.getElementById("timer-line");
  const timerRing = document.getElementById("timer-ring");
  const resendBtn = document.getElementById("resend-btn");
  const resendCount = document.getElementById("resend-count");

  const stopTimers = () => {
    clearInterval(expiryTimer);
    clearInterval(resendTimer);
    expiryTimer = resendTimer = null;
  };

  const startTimers = (ttl = OTP_TTL) => {
    stopTimers();
    expired = false;

    let left = ttl;
    timerLine.classList.remove("expired");
    timerRing.classList.remove("expired");
    timerText.textContent = `Code expires in ${left}s`;

    expiryTimer = setInterval(() => {
      left -= 1;
      if (left <= 0) {
        clearInterval(expiryTimer);
        expired = true;
        timerLine.classList.add("expired");
        timerRing.classList.add("expired");
        timerText.textContent = "Code expired — resend below";
        return;
      }
      timerText.textContent = `Code expires in ${left}s`;
    }, 1000);

    // resend countdown
    resendLeft = RESEND_AFTER;
    resendBtn.disabled = true;
    resendCount.textContent = `(${resendLeft}s)`;

    resendTimer = setInterval(() => {
      resendLeft -= 1;
      if (resendLeft <= 0) {
        clearInterval(resendTimer);
        resendBtn.disabled = false;
        resendCount.textContent = "";
        return;
      }
      resendCount.textContent = `(${resendLeft}s)`;
    }, 1000);
  };

  /* ---------- STEP 1: send OTP ---------- */
  const sendOtpBtn = document.getElementById("send-otp-btn");

  const sendOtp = async () => {
    const emailInput = document.getElementById("signup-email");
    const email = emailInput.value.trim().toLowerCase();

    if (!emailInput.checkValidity()) {
      markInvalid(emailInput, true);
      showAlert("Please enter a valid email address.");
      return;
    }

    setLoading(sendOtpBtn, true);

    try {
      const res = await api("/auth/otp/request", {
        method: "POST",
        body: { email },
      });

      signupState.email = email;
      document.getElementById("masked-email").textContent = res.data.maskedEmail;

      clearBoxes();
      goToStep(2);
      startTimers(res.data.expiresIn || OTP_TTL);

      showAlert(res.message, "success");
      if (res.data.devMode) {
        showAlert(
          "Dev mode: SMTP not configured — OTP is printed on the server console.",
          "success"
        );
      }
      setTimeout(() => boxes[0].focus(), 250);
    } catch (err) {
      showAlert(err.message);
    } finally {
      setLoading(sendOtpBtn, false);
    }
  };

  /* ---------- STEP 2: verify OTP ---------- */
  const verifyBtn = document.getElementById("verify-btn");

  const verifyOtp = async () => {
    const code = otpValue();
    if (code.length !== 6) {
      showAlert("Enter the 6-digit code.");
      shakeOtp();
      return;
    }
    if (expired) {
      showAlert("Code expired — please resend a new one.");
      shakeOtp();
      return;
    }

    setLoading(verifyBtn, true);

    try {
      const res = await api("/auth/otp/verify", {
        method: "POST",
        body: { email: signupState.email, code },
      });

      signupState.signupToken = res.data.signupToken;
      stopTimers();
      goToStep(3);
      setTimeout(() => document.getElementById("signup-name").focus(), 250);
    } catch (err) {
      showAlert(err.message);
      shakeOtp();

      if (err.status === 400 && /expired|resend/i.test(err.message)) {
        expired = true;
        clearInterval(expiryTimer);
        timerLine.classList.add("expired");
        timerRing.classList.add("expired");
        timerText.textContent = "Code expired — resend below";
      }
      clearBoxes();
      boxes[0].focus();
    } finally {
      setLoading(verifyBtn, false);
    }
  };

  /* ---------- resend ---------- */
  resendBtn.addEventListener("click", async () => {
    if (resendBtn.disabled) return;
    resendBtn.disabled = true;

    try {
      const res = await api("/auth/otp/request", {
        method: "POST",
        body: { email: signupState.email },
      });
      clearBoxes();
      startTimers(res.data.expiresIn || OTP_TTL);
      showAlert("New code sent!", "success");
      boxes[0].focus();
    } catch (err) {
      showAlert(err.message);
      resendBtn.disabled = false;
    }
  });

  /* ---------- change email (wapas step 1) ---------- */
  document.getElementById("change-email").addEventListener("click", () => {
    stopTimers();
    clearBoxes();
    signupState.signupToken = "";
    goToStep(1);
    document.getElementById("signup-email").focus();
  });

  /* ---------- STEP 3: create account ---------- */
  const signupBtn = document.getElementById("signup-btn");

  const createAccount = async () => {
    const name = document.getElementById("signup-name");
    const password = document.getElementById("signup-password");

    const nameOk = name.value.trim().length >= 2;
    const pwdOk = password.value.length >= 6;

    markInvalid(name, !nameOk);
    markInvalid(password, !pwdOk);

    if (!nameOk || !pwdOk) {
      showAlert("Enter your name and a password of at least 6 characters.");
      return;
    }

    setLoading(signupBtn, true);

    try {
      const res = await api("/auth/signup", {
        method: "POST",
        body: {
          name: name.value.trim(),
          password: password.value,
          signupToken: signupState.signupToken,
        },
      });

      setSession(res.data.token, res.data.user);
      showAlert("Account created! Redirecting…", "success");
      setTimeout(() => (window.location.href = "/dashboard.html"), 650);
    } catch (err) {
      showAlert(err.message);
      if (err.status === 401) {
        // token expired → OTP step par wapas
        goToStep(1);
        document.getElementById("signup-email").value = signupState.email;
      }
      setLoading(signupBtn, false);
    }
  };

  /* ---------- form submit routing ---------- */
  signupForm.addEventListener("submit", (e) => {
    e.preventDefault();
    hideAlert();
    if (signupState.step === 1) sendOtp();
    else if (signupState.step === 2) verifyOtp();
    else createAccount();
  });

  /* ============================================================
     LOGIN
     ============================================================ */
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideAlert();

    const email = document.getElementById("login-email");
    const password = document.getElementById("login-password");

    const emailOk = email.checkValidity();
    const pwdOk = password.value.length >= 6;

    markInvalid(email, !emailOk);
    markInvalid(password, !pwdOk);

    if (!emailOk || !pwdOk) {
      showAlert("Enter a valid email and password.");
      return;
    }

    const btn = document.getElementById("login-btn");
    setLoading(btn, true);

    try {
      const res = await api("/auth/login", {
        method: "POST",
        body: { email: email.value.trim(), password: password.value },
      });

      setSession(res.data.token, res.data.user);
      showAlert("Login successful! Redirecting…", "success");
      setTimeout(() => (window.location.href = "/dashboard.html"), 550);
    } catch (err) {
      showAlert(err.message);
      setLoading(btn, false);
    }
  });
})();
